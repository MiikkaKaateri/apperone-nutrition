"use strict";

const modes = {
  manual:["Manual · Oma ohjaus","Asetat tavoitteet ja viikkobudjetin itse. Kulutusarvio säilyy näkyvissä."],
  collaborative:["Collaborative · Yhteistyö","Saat seuraavan viikon budjettiehdotuksen. Valitset itse päiväjaon ja lukot."],
  coached:["Coached · Valmennus","Saat kulutukseen ja tavoitevauhtiin perustuvan ehdotuksen treeni- ja lepopäivien energiasta ja makroista."]
};
const layoutLabels = {
  home:{energy:"Energia",macros:"Makrot",menu:"Suunnitelma",meals:"Ateriat",weight:"Paino",week:"Viikon tavoite"},
  metrics:{1:"Proteiini",2:"Hiilihydraatit",3:"Rasva"}
};
function defaultPreferences() {
  const layout = group=>Object.keys(layoutLabels[group]).map(id=>({id,show:id!=="week"}));
  return {mode:"manual",ranges:Array.from({length:4},()=>[null,null]),home:layout("home"),metrics:layout("metrics")};
}
const decimal = n=>n==null?"":String(Math.round(n*100)/100).replace(".",",");
const kcalPerGram = [4,4,9];
const macroEnergy = grams=>grams.reduce((s,g,i)=>s+g*kcalPerGram[i],0);
function quickValues(q) {
  const grams = q.values.slice(1).map(n=>n??0);
  return [q.values[0]??macroEnergy(grams),...grams];
}
function preserveDayTargets(day,previous) {
  if (previous?.override) day.override = copy(previous.override);
  if (previous?.budgetLocked) {
    day.budgetLocked = true;
    day.override ??= targetConfig(previous);
  }
}
function targetConfig(day) {
  const rules = (day.override??day.base).rules;
  return {goals:[...totals(day).target],...(rules?{rules:copy(rules)}:{})};
}
function calculateMacros(values,rules) {
  const [kcal,...grams] = values;
  if (!(kcal>0 && kcal<=30000)) return {error:"Anna positiivinen energiatavoite (enintään 30 000 kcal)."};
  const valid = ()=>grams.every(g=>Number.isFinite(g) && g>=0 && g<=5000);
  const invalid = {error:"Tarkista makrot. Sallittu määrä on 0–5 000 g."};
  if (!rules) return valid()?{goals:values}:invalid;
  const free = [];
  let left = kcal;
  rules.forEach((rule,i)=>{
    if (!rule) return free.push(i);
    grams[i] = rule.unit==="%"?kcal*rule.amount/100/kcalPerGram[i]:
      rule.unit==="kg"?rule.kg*rule.amount:rule.amount;
    left -= grams[i]*kcalPerGram[i];
  });
  if (left < -1e-6) return {error:"Lukitut makrot ylittävät energiatavoitteen. Tarkista arvot tai vapauta lukko."};
  if (!free.length && left>1e-6) return {error:"Kaikki makrot on lukittu. Vapauta yksi tai täsmää kalorit."};
  // Vapaiden makrojen keskinäinen energiasuhde säilyy myös budjettimuutoksessa.
  const sum = free.reduce((n,i)=>n+grams[i]*kcalPerGram[i],0);
  for (const i of free) grams[i] = Math.max(0,left)*(sum?grams[i]/sum:1/free.length/kcalPerGram[i]);
  return valid()?{goals:[kcal,...grams],rules}:invalid;
}
function setTemplateTargets(id,config,from) {
  function update(base) {
    base.goals = [...config.goals];
    if (config.rules) base.rules = copy(config.rules);
    else delete base.rules;
  }
  update(state.templates[id]);
  if (!from) return;
  for (const [key,day] of Object.entries(state.days)) {
    if (key>=from && day.template===id && !day.budgetLocked && !day.override && !hasChecks(day)) update(day.base);
  }
}
function latestWeight() {
  const now = dayKey();
  const key = Object.keys(state.days).filter(k=>k<=now && state.days[k].weight!=null).sort().at(-1);
  return key?{key,kg:state.days[key].weight}:null;
}
function goalProfile() {
  const now = dayKey(), kg = state.days[now]?.weight;
  const mode = state.preferences.mode;
  const pace = state.pace;
  openEditor("Oma tavoite",`<label>Ohjaustapa<select id="mode">${Object.entries(modes).map(([id,[title]])=>
    `<option value="${id}" ${mode===id?"selected":""}>${title}</option>`).join("")}</select></label>
    <p id="modeInfo" class="hint"></p>
    <div class="pair"><label>Aamupaino tänään (kg)<input inputmode="decimal" id="todayKg" value="${decimal(kg)}"></label>
    <label>Tavoitepaino (kg)<input inputmode="decimal" id="targetKg" value="${decimal(state.goal)}"></label></div>
    <label>Suunta<select id="direction">${["Valitse","Pudotus","Ylläpito","Kasvatus"].map((s,i)=>
      `<option value="${i}" ${i===(pace===null?0:pace<0?1:pace===0?2:3)?"selected":""}>${s}</option>`).join("")}</select></label>
    <label>Tavoitevauhti<select id="speed"></select></label>
    <p class="hint">Paino tallennetaan tälle aamulle. Tavoitevauhti vaikuttaa ehdotuksiin, ei suoraan kaloreihin.</p>`,()=>{
    const weight = number($("#todayKg"),1,999), goal = number($("#targetKg"),1,999);
    if (($("#todayKg").value && weight===null) || ($("#targetKg").value && goal===null)) return "Anna paino väliltä 1–999 kg, enintään kaksi desimaalia.";
    const next = $("#speed").value===""?null:Number($("#speed").value);
    if (next===null && $("#mode").value!=="manual") return "Valitse suunta ja tavoitevauhti ehdotuksia varten.";
    if (weight!==(kg??null)) (state.days[now]??=newDay(state)).weight = weight;
    state.goal = goal;
    state.pace = next;
    state.preferences.mode = $("#mode").value;
  });
  const info = ()=>$("#modeInfo").textContent = modes[$("#mode").value][1];
  const speeds = ()=>{
    const direction = +$("#direction").value;
    const list = paces.filter(p=>direction===1?p<0:direction===2?p===0:direction===3 && p>0);
    $("#speed").innerHTML = list.length?list.sort((a,b)=>Math.abs(a)-Math.abs(b)).map(p=>
      `<option value="${p}" ${p===pace?"selected":""}>${decimal(Math.abs(p))} kg / viikko</option>`).join(""):`<option value="">Ei asetettu</option>`;
    $("#speed").disabled = list.length<2;
  };
  $("#direction").onchange = speeds;
  $("#mode").onchange = info;
  info();
  speeds();
}
function goalsPage() {
  const weight = latestWeight(), pace = state.pace, mode = state.preferences.mode;
  return `<div class="line spread heading"><h2>Tavoitteet</h2><button class="soft" data-view="diary">Päiväkirja</button></div>
    <section class="card"><div class="caps">${modes[mode][0]}</div>
    <h2>${pace===null?"Valitse tavoite":pace===0?"Ylläpito":`${pace<0?"Pudotus":"Kasvatus"} · ${decimal(Math.abs(pace))} kg/vko`}</h2>
    <p>${weight?`${decimal(weight.kg)} kg (${shortDate(weight.key)})`:"Ei punnituksia"} → ${state.goal===null?"Ei tavoitepainoa":decimal(state.goal)+" kg"}</p>
    <small>${modes[mode][1]}</small><button class="btn" id="goalProfile">Muokkaa painoa, vauhtia ja ohjausta</button>
    ${mode!=="manual"?`<button class="btn alt" id="reviewNow">Viikkotarkistus tänään</button>`:""}</section>
    <div class="pair"><button class="soft" id="dayTargets">Vain ${shortDate(date)}</button><button class="soft" id="weekBudget">Viikkobudjetti</button></div>
    <h2>Pysyvät tavoitteet</h2><p class="hint">Koskevat uusia ja tästä päivästä alkaen kuittaamattomia päiviä ilman omaa tavoitetta tai lukkoa. Annokset eivät muutu.</p>
    ${Object.entries(state.templates).map(([id,t])=>`<button class="card line textleft targetRow" data-targets="${id}">
      <span class="grow"><b>${escapeText(t.name)}</b><small>${summary(totals(newDay(state,id)).target)}</small></span>${icon("right")}</button>`).join("")}
    <button class="btn alt" id="ranges">Hyväksyttävät rajat</button><button class="btn alt" id="customHome">Mukauta etusivua</button>`;
}
function editTargets(id) {
  const day = id?newDay(state,id):current(), config = targetConfig(day);
  const kg = latestWeight()?.kg;
  const previous = id?day.base.goals.some(n=>n!==null):!!day.override;
  const reset = ()=>{if (id) setTemplateTargets(id,{goals:[null,null,null,null]},dayKey());
    else {delete day.override;state.days[date]=day;}};
  openEditor(id?"Pysyvä tavoite":`Vain ${dateLabel(date)}`,`
    <p>${escapeText(day.base.name)} · ${id?"Pysyvä muutos, ei aiempiin kirjauksiin.":"Pohja ja muut päivät eivät muutu."}</p>
    <label>Energia (kcal)<input id="targetEnergy" inputmode="decimal" value="${decimal(config.goals[0])}"></label>
    <label class="option"><input type="checkbox" id="automatic" ${config.rules?"checked":""}>Jaa energia automaattisesti</label>
    <p class="hint" id="manualHint">Grammojen muutos laskee kalorit uudelleen: proteiini ja hiilihydraatit 4 kcal/g, rasva 9 kcal/g. Voit myös muuttaa vain kaloreita.</p>
    <p class="hint" id="automaticHint">Kalorit pysyvät kiinteinä. Lukitse makroja grammoina, prosentteina tai g/kg. Loppuenergia jaetaan vapaiden arvojen suhteessa. ${kg?`Laskentapaino ${decimal(kg)} kg.`:"g/kg vaatii aamupainon."}</p>
    ${kcalPerGram.map((_,i)=>{
      const rule = config.rules?.[i];
      return `<div class="line macroInput"><label class="grow">${labels[i+1].split(" (")[0]}
        <input inputmode="decimal" id="macro${i}" value="${decimal(rule?.amount??config.goals[i+1])}"></label>
        <label>Lukitus<select id="unit${i}">${[["","Vapaa · g"],["g","Lukittu · g"],["%","Lukittu · %"],["kg","Lukittu · g/kg"]].map(([u,t])=>
          `<option value="${u}" ${rule?.unit===u?"selected":""}>${t}</option>`).join("")}</select></label></div>`;
    }).join("")}
    <p id="goalPreview" aria-live="polite"></p>
    ${!id && day.override?`<small>Päivän pohja: ${summary(totals({...day,override:undefined}).target)}</small>`:""}`,()=>{
    const result = read();
    if (result.error) return result.error;
    if (id) setTemplateTargets(id,result,dayKey());
    else {
      day.override = result;
      state.days[date] = day;
    }
    notify(id?"Pysyvät tavoitteet tallennettu.":"Päivän tavoite tallennettu.");
  },previous?reset:null,id?"Palauta aterioista lasketut tavoitteet":"Palauta päivän pohjan tavoitteet");
  function read(fromGrams=false) {
    const automatic = $("#automatic").checked, grams = [], rules = [];
    const units = kcalPerGram.map((_,i)=>$(`#unit${i}`).value);
    if (!automatic && units.some(Boolean)) return {error:"Vapauta lukot ennen automaattisen jaon poistamista."};
    const single = automatic && units.filter(u=>!u).length===1;
    for (let i=0;i<3;i++) {
      const unit = units[i], input = $(`#macro${i}`);
      const amount = single && !unit?0:number(input,0,unit==="%"?100:5000);
      if (amount===null) return {error:`${labels[i+1].split(" (")[0]}: anna pelkkä luku (0–${unit==="%"?"100 %":"5 000 "+(unit==="kg"?"g/kg":"g")}, enintään kaksi desimaalia).`};
      if (unit==="kg" && !kg) return {error:"Kirjaa ensin aamupaino, jotta voit käyttää g/kg-lukkoa."};
      grams.push(amount);
      rules.push(unit?{unit,amount,...(unit==="kg"?{kg}:{})}:null);
    }
    const energy = $("#targetEnergy");
    if (fromGrams && !automatic) energy.value = decimal(macroEnergy(grams));
    return calculateMacros([number(energy,0.01,30000),...grams],automatic?rules:undefined);
  }
  function preview(e) {
    if (e?.target.tagName==="SELECT" && e.target.value) $("#automatic").checked=true;
    $("#manualHint").hidden = $("#automatic").checked;
    $("#automaticHint").hidden = !$("#automatic").checked;
    const r = read(e?.target.matches(".macroInput input"));
    kcalPerGram.forEach((_,i)=>{
      const input = $(`#macro${i}`);
      input.readOnly = !r.error && r.rules?.filter(u=>!u).length===1 && !r.rules[i];
      if (input.readOnly) input.value = decimal(r.goals[i+1]);
    });
    $("#goalPreview").textContent = r.error??`Tulos: ${summary(r.goals)}`;
    $("#goalPreview").className = r.error?"warning":"mint";
    $("#saveEdit").disabled = !!r.error;
  }
  $("#editor form").oninput = preview;
  preview();
}
function weekAllocation(rows,total) {
  if (!Number.isInteger(total) || total<1 || total>210000) return {error:"Anna viikon tavoite kokonaisina kilokaloreina."};
  const values = rows.map(r=>r.fixed?r.before:r.entered??r.before);
  if (values.some(n=>!Number.isInteger(n))) return {error:"Käytä kokonaisia kilokaloreita."};
  const free = rows.flatMap((r,i)=>r.fixed || r.entered!=null?[]:[i]);
  const delta = total-values.reduce((a,b)=>a+b,0);
  if (delta && !free.length) return {error:"Eroa ei voi jakaa. Vapauta päivä tai tyhjennä jokin oma määrä."};
  // Jaa pyöristysjäämä yksi kilokalori kerrallaan alkuviikosta lähtien.
  free.forEach((i,j)=>values[i]+=Math.trunc(delta/free.length)+(j<Math.abs(delta%free.length)?Math.sign(delta):0));
  const changes = [];
  for (const [i,n] of values.entries()) {
    const r = rows[i];
    if (n===r.before) { changes.push(null); continue; }
    const config = targetConfig(r.day);
    const result = calculateMacros([n,...config.goals.slice(1)],config.rules);
    if (result.error) return {error:`${shortDate(r.key)} ${result.error}`};
    changes.push(result);
  }
  return {values,changes};
}
const nextMonday = ()=>shift(weekDates(dayKey())[0],7);
function budgetDialog(key,suggest=false) {
  const now = dayKey(), dates = weekDates(key);
  const rows = dates.map(key=>{
    const day = atDate(key);
    return {key,day,past:key<now,before:Math.round(totals(day).target[0])};
  });
  const original = rows.reduce((s,r)=>s+r.before,0);
  const collaborative = state.preferences.mode==="collaborative" && dates[0]===nextMonday();
  const review = collaborative?weeklyReview(state,now,now):null;
  const proposal = review?.report.end && !review.reason && review.change?original+7*review.change:null;
  openEditor("Viikkobudjetti",`<p>${shortDate(dates[0])}–${dateLabel(dates[6])} · ${fmt(original)} kcal</p>
    ${proposal?`<button class="btn alt" type="button" id="useProposal">Käytä ehdotusta · ${fmt(proposal)} kcal</button>`:
      collaborative?`<small>${review.reason??(review.report.end?"Nykyinen budjetti sopii arvioon.":"Ehdotus vaatii lisää täysiä ruokapäiviä ja aamupainoja.")}</small>`:""}
    <label>Viikon tavoite (kcal)<input inputmode="numeric" id="budget" value="${suggest && proposal?proposal:original}"></label>
    <p class="hint">Lukko säilyttää päivän tavoitteen. Anna uusi määrä yhdelle tai useammalle päivälle. Erotus jaetaan tyhjille vapaille päiville. Menneitä päiviä ei muuteta.</p>
    <div class="budgetRow"><small>Lukko</small><small>Päivä</small><small>Oma kcal</small><small>Ennen → uusi</small></div>
    ${rows.map((r,i)=>`<div class="budgetRow"><label class="option"><input type="checkbox" id="lock${i}" aria-label="Lukitse ${shortDate(r.key)}"
      ${r.past || r.day.budgetLocked?"checked":""} ${r.past?"disabled":""}></label>
      <b>${["Ma","Ti","Ke","To","Pe","La","Su"][i]}</b><input aria-label="Tavoite ${shortDate(r.key)}" id="daily${i}" inputmode="numeric" placeholder="${r.before}">
      <small id="after${i}"></small></div>`).join("")}
    <p id="budgetPreview" aria-live="polite"></p>
    <small>Vain muuttuneet tavoitteet tallentuvat päiväkohtaisina. Automaattinen jako noudattaa makrolukkoja. Annokset ja kirjaukset säilyvät.</small>`,()=>{
    if (dayKey()!==now) return "Päivä vaihtui. Avaa budjetti uudelleen.";
    const result = preview();
    if (result.error) return result.error;
    for (const [i,r] of rows.entries()) {
      if (r.past || (!result.changes[i] && !!r.day.budgetLocked===r.fixed)) continue;
      if (result.changes[i]) r.day.override = result.changes[i];
      r.day.budgetLocked = r.fixed;
      state.days[r.key] = r.day;
    }
    if (proposal && +$("#budget").value===proposal) state.checkIn = {date:now,end:review.report.end,change:review.change};
    notify("Viikkobudjetti tallennettu.");
  });
  function preview() {
    for (const [i,r] of rows.entries()) {
      const input = $(`#daily${i}`);
      input.disabled = r.fixed = r.past || $(`#lock${i}`).checked;
      if (r.fixed) input.value = "";
      r.entered = input.value===""?null:number(input,1,30000)??NaN;
    }
    const total = number($("#budget"),1,210000);
    const result = weekAllocation(rows,total);
    if (proposal && total===proposal && result.values?.some((n,i)=>!rows[i].fixed && (n<1500 || n>7000))) {
      result.error = "Ehdotuksen päiväjako ylittää laskentarajat. Muuta jakoa tai vapauta päiviä.";
    }
    rows.forEach((r,i)=>$(`#after${i}`).textContent = `${r.before} → ${result.values?.[i]??"–"}`);
    $("#budgetPreview").textContent = result.error??`${fmt(total)} kcal · ${fmt(total/7)} kcal / pv`;
    $("#budgetPreview").className = result.error?"warning":"mint";
    $("#saveEdit").disabled = !!result.error || rows.every(r=>r.past);
    return result;
  }
  if ($("#useProposal")) $("#useProposal").onclick = ()=>{$("#budget").value=proposal;preview();};
  $("#editor form").oninput = preview;
  $("#saveEdit").textContent = "Hyväksy budjetti";
  preview();
}
function rangeDialog() {
  const ranges = state.preferences.ranges;
  openEditor("Hyväksyttävät rajat",`<p class="hint">Rajojen sisällä syöty määrä merkitään sopivaksi. Tyhjä = ei rajaa. Rajat eivät muuta tavoitteita.</p>
    ${labels.map((title,i)=>`<h3>${title}</h3><div class="pair">${["Alaraja","Yläraja"].map((label,j)=>
      `<label>${label}<input inputmode="decimal" id="range${i}${j}" value="${decimal(ranges[i][j])}"></label>`).join("")}</div>`).join("")}`,()=>{
    const next = [];
    for (let i=0;i<4;i++) {
      const bounds = [0,1].map(j=>{
        const input = $(`#range${i}${j}`);
        return input.value===""?null:number(input,0,i?5000:30000)??NaN;
      });
      if (bounds.some(Number.isNaN) || (!bounds.includes(null) && bounds[0]>bounds[1])) return `${labels[i]}: tarkista ala- ja yläraja.`;
      next.push(bounds);
    }
    state.preferences.ranges = next;
  });
}
function rangeStatus(i,value) {
  const [low,high] = state.preferences.ranges[i];
  if (low===null && high===null) return "";
  const below = low!==null && value<low, above = high!==null && value>high;
  return `<small class="${below || above?"warning":"mint"}">${below?"Alle rajan":above?"Yli rajan":"Rajoissa"}</small>`;
}
function homeDialog() {
  const draft = {home:copy(state.preferences.home),metrics:copy(state.preferences.metrics)};
  openEditor("Mukauta etusivua",`<p class="hint">Valitse näkyvät osiot ja järjestä ne nuolilla. Piilotetut ateriat voi avata päiväkirjan lopusta.</p><div id="layoutChoices"></div>`,()=>{
    if (draft.home.find(r=>r.id==="macros").show && !draft.metrics.some(r=>r.show)) return "Valitse vähintään yksi makro tai piilota Makrot-osio.";
    Object.assign(state.preferences,draft);
  });
  function draw() {
    $("#layoutChoices").innerHTML = Object.entries(draft).map(([group,rows])=>
      `<h3>${group==="home"?"Päiväkirja":"Makromittarit"}</h3>`+rows.map(({id,show},i)=>`<div class="line order">
      <label class="grow option"><input type="checkbox" data-layout="${group}" data-index="${i}" ${show?"checked":""}>${layoutLabels[group][id]}</label>
      ${[-1,1].map(n=>`<button type="button" aria-label="${n<0?"Ylemmäs":"Alemmas"}: ${layoutLabels[group][id]}" data-layout="${group}" data-index="${i}" data-move="${n}" ${rows[i+n]?"":"disabled"}>${n<0?"↑":"↓"}</button>`).join("")}</div>`).join("")).join("");
  }
  $("#layoutChoices").onclick = e=>{
    const {layout,index,move} = e.target.dataset;
    if (!layout) return;
    const rows = draft[layout];
    if (!move) rows[index].show = e.target.checked;
    else {
      rows.splice(+index + +move,0,rows.splice(+index,1)[0]);
      draw();
    }
  };
  draw();
}
document.addEventListener("click",event=>{
  const b = event.target.closest("button");
  if (!b) return;
  if (b.id==="goalProfile") goalProfile();
  if (b.id==="dayTargets" || b.hasAttribute("data-targets")) editTargets(b.dataset.targets);
  if (b.id==="weekBudget") budgetDialog(date);
  if (b.id==="ranges") rangeDialog();
  if (b.id==="customHome") homeDialog();
  if (b.id==="reviewNow") {
    setDate(dayKey());
    go("progress");
    $("#expenditure").scrollIntoView();
  }
});
