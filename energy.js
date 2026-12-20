"use strict";

const paces = [-0.4,-0.3,-0.2,-0.1,0,0.1,0.2,0.3];
const energyPerKg = 7700;

// Aamupaino edeltää oman päivän syömisiä. Tasoitettujen painojen väliin
// kohdistetaan täsmälleen samojen aamujen väliset kumulatiiviset kalorit.
function expenditure(data,end) {
  const block = [];
  let gap;
  for (let i=1;i<=21;i++) {
    const key = shift(end,-i), day = data.days[key];
    const log = day && totals(day);
    if (!log?.complete || log.eaten[0]<=0) {
      gap = key;
      break;
    }
    block.unshift({key,kcal:log.eaten[0],train:day.base.train});
  }
  const n = block.length;
  const mornings = [...block.map(d=>d.key),end].map((key,i)=>({key,i,kg:data.days[key]?.weight}));
  const weighed = mornings.filter(m=>m.kg!=null);
  const first = mornings.slice(0,7).filter(m=>m.kg!=null);
  const last = mornings.slice(-7).filter(m=>m.kg!=null);
  const coverage = {n,gap,weights:weighed.length,first:first.length,last:last.length};
  if (n<14 || first.length<4 || last.length<4 || weighed.length<Math.ceil(n*0.55)) return coverage;
  const avg = (items,prop)=>mean(items.map(e=>e[prop]));
  const span = avg(last,"i")-avg(first,"i");
  const rate = (avg(last,"kg")-avg(first,"kg"))*7/span;
  let intake = 0, trainShare = 0;
  for (const [i,d] of block.entries()) {
    const fraction = first.filter(m=>m.i<=i).length/first.length-last.filter(m=>m.i<=i).length/last.length;
    intake += d.kcal*fraction/span;
    if (d.train) trainShare += fraction/span;
  }
  const residuals = weighed.map(m=>m.kg-rate*m.i/7);
  const center = mean(residuals);
  const noise = Math.sqrt(mean(residuals.map(x=>(x-center)**2)));
  const deficit = -rate*energyPerKg/7;
  const tdee = intake+deficit;
  const uncertain = noise>0.65 || Math.abs(rate)>1 || tdee<1000 || tdee>7000;
  return {...coverage,rate,intake,trainShare,deficit,tdee,uncertain,
    start:first[0].key,end:last.at(-1).key,confidence:uncertain?"Suuri":n>=20 && noise<0.3 && weighed.length>=16?"Pienempi":"Kohtalainen"};
}

function weeklyReview(data,asOf,now) {
  const report = expenditure(data,asOf);
  const previous = expenditure(data,shift(asOf,-7));
  const configs = ["train","rest"].map(id=>targetConfig(newDay(data,id)));
  const targets = configs.map(c=>c.goals[0]);
  const mode = data.preferences.mode;
  const budget = mode==="collaborative"?weekDates(shift(now,7)).reduce((n,k)=>
    n+Math.round(totals(data.days[k]??newDay(data)).target[0]),0):null;
  const result = {report,previous,configs,budget,change:0};
  if (!report.end) return result;
  const last = data.checkIn;
  if (mode==="manual") result.reason = "Manual: päätät tavoitteistasi itse.";
  else if (asOf!==now) result.reason = "Viikkotarkistus on käytettävissä tämän päivän näkymässä.";
  else if (last && (now<shift(last.date,7) || report.end<shift(last.end,7)))
    result.reason = `Tarkistus tehty ${shortDate(last.date)} (${last.change?`${last.change>0?"+":""}${last.change} kcal`:"tavoite säilytettiin"}). Seuraava aikaisintaan ${dateLabel(shift(last.date,7))}, kun on kertynyt viikko uutta tietoa.`;
  else if (report.uncertain) result.reason = "Painon vaihtelu tai tulos on poikkeuksellinen. Jatka kirjaamista ennen säätöä.";
  else if (data.pace===null) result.reason = "Valitse tavoitevauhti nähdäksesi ehdotuksen.";
  else {
    const current = budget!==null?budget/7:targets[0]*report.trainShare+targets[1]*(1-report.trainShare);
    const desired = report.tdee+data.pace*energyPerKg/7;
    const diff = desired-current;
    const change = Math.abs(diff)<50?0:Math.min(100,Math.max(-100,Math.round(diff/25)*25));
    if ((mode==="collaborative"?[current]:targets).some(n=>n+change<1500 || n+change>7000) || Math.abs(diff)>700)
      result.reason = "Tavoitteet ja arvio ovat liian kaukana toisistaan tai säätö olisi laskentarajojen ulkopuolella. Tarkista pohjat ja kirjaukset.";
    else {
      result.change = change;
      if (mode==="coached" && change) {
        result.proposals = configs.map(c=>calculateMacros([c.goals[0]+change,...c.goals.slice(1)],c.rules??[null,null,null]));
        const invalid = result.proposals.find(p=>p.error);
        if (invalid) result.reason = invalid.error;
      }
    }
  }
  return result;
}

function energyReview() {
  if (date>dayKey()) return `<section class="card"><h3>Kulutusarvio</h3><p>Tulevalle päivälle ei lasketa kulutusarviota.</p></section>`;
  const review = weeklyReview(state,date,dayKey());
  const {report:r,previous} = review;
  const signed = (v,d=0)=>Math.abs(v)<0.5*10**-d?"0":(v>0?"+":"")+fmt(v,d);
  const coverage = `<small>${r.n} / 21 täyttä ruokapäivää · ${r.weights} aamupainoa</small>`;
  if (!r.end) {
    return `<section class="card"><h3>Kulutusarvio · TDEE</h3><p>Tarvitaan lisää kirjauksia</p>${coverage}
      <p class="hint">Tarvitset vähintään 14 peräkkäistä kokonaan kuitattua päivää ennen valittua aamua.
      ${r.n<14?`Puuttuu ${14-r.n} päivää. Tarkista ensin ${dateLabel(r.gap)}.`:""}
      Kirjaa vähintään ${Math.ceil(Math.max(14,r.n)*0.55)} aamupainoa, joista vähintään neljä jakson alussa ja lopussa (7 päivän ikkunat).
      ${r.n>=14?`Nyt alussa ${r.first}/7 ja lopussa ${r.last}/7.`:""}</p>
      <small>Suunnitelmaa tai osittaista päivää ei lasketa syödyksi.</small></section>`;
  }
  const delta = previous.end?r.tdee-previous.tdee:null;
  return `<section class="card"><div class="caps">Keskikulutus · TDEE</div>
    <div class="kcal"><b>${fmt(r.tdee)}</b> <span>kcal / vrk</span></div>
    <small>${shortDate(r.start)}–${shortDate(r.end)} aamujen välillä · ${delta===null?"viikkovertailua ei vielä ole":`viikossa ${signed(delta)} kcal/vrk`}</small>
    <div class="pair metric energyMetrics">
      <div><small>Syöty / vrk</small><b>${fmt(r.intake)} kcal</b></div>
      <div><small>Arvioitu ${r.deficit>=0?"vaje":"ylijäämä"} / vrk</small><b>${fmt(Math.abs(r.deficit))} kcal</b></div>
      <div><small>Painotrendi / vko</small><b>${signed(r.rate,2)} kg</b></div>
      <div><small>Epävarmuus</small><b>${r.confidence}</b></div>
    </div>${coverage}
    <details><summary>Miten arvio lasketaan?</summary><p class="hint">Vertaamme jakson ensimmäisen ja viimeisen seitsemän aamun keskipainoja ja painotamme toteutunutta energiansaantia samalle aikavälille. Painokilon muutosta vastaa laskennassa noin 7 700 kcal. Epävarmuuteen vaikuttavat seurannan pituus, mittausten määrä ja painon vaihtelu. Nesteet ja kirjausvirheet voivat vääristää tulosta. Tämä ei ole mitattu kulutus.</p></details></section>
    <section class="card"><h3>Viikkotarkistus</h3>
    <div class="line spread"><span class="grow">${modes[state.preferences.mode][0]}
    <small>${state.pace===null?"Ei tavoitevauhtia":signed(state.pace,1)+" kg / viikko"}</small></span>
    <button class="soft" data-view="goals">Tavoitteet</button></div>${reviewPanel(review)}</section>`;
}
function reviewPanel({reason,change,configs,proposals,budget}) {
  if (reason) return `<p class="hint">${reason}</p>`;
  const collaborative = state.preferences.mode==="collaborative";
  return `<p class="hint">Muutos enintään 100 kcal/vrk viikossa.</p>
    ${collaborative?`<b>Ensi viikko ${shortDate(nextMonday())} alkaen</b>
      <p>${fmt(budget)} → ${fmt(budget+change*7)} kcal</p>
      <small>Voit lukita päiviä ja jakaa budjetin ennen hyväksyntää. Pysyvät tavoitteet eivät muutu.</small>`:
    configs.map((c,i)=>`<div class="log"><b>${escapeText(state.templates[i?"rest":"train"].name)}</b>
      <small>Nyt: ${summary(c.goals)}</small>${change?`<p class="mint">Ehdotus: ${summary(proposals[i].goals)}</p>`:""}</div>`).join("")+
      `<small>Uusille treeni- ja lepopäiville huomisesta alkaen. Makrot jaetaan nykyisessä suhteessa lukot säilyttäen. Tallennetut päivät ja annokset eivät muutu.</small>`}
    ${change?`<button class="btn" id="acceptEnergy">${collaborative?"Esikatsele ja jaa budjetti":"Hyväksy ehdotus"}</button>`:"<p>Nykyinen tavoite sopii arvioon.</p>"}
    <button class="btn alt" id="keepEnergy">Pidä nykyiset tavoitteet</button>`;
}
document.addEventListener("click",event=>{
  const id = event.target.closest("button")?.id;
  if (!["acceptEnergy","keepEnergy"].includes(id)) return;
  const now = dayKey(), review = weeklyReview(state,date,now);
  if (!review.report.end || review.reason || locked) return;
  const change = id==="acceptEnergy"?review.change:0;
  if (change) {
    if (state.preferences.mode==="collaborative") return budgetDialog(nextMonday(),true);
    state.days[now] ??= newDay(state);
    ["train","rest"].forEach((key,i)=>setTemplateTargets(key,review.proposals[i],null));
  }
  state.checkIn = {date:now,end:review.report.end,change};
  save();
  $("#trends").innerHTML = progressStats();
});
