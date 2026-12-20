"use strict";
const key = "apperone-nutrition-v1";
const $ = selector => document.querySelector(selector);
const fmt = (n,d=0) => n.toLocaleString("fi-FI",{maximumFractionDigits:d});
const icons = {
  week:"M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m3 0h1m-9 3h1m3 0h1",
  plus:"M12 4v16M4 12h16",
  pencil:"M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4",
  diary:"M4 3h14a2 2 0 0 1 2 2v16H6a2 2 0 0 1-2-2ZM4 17h16M8 3v14M12 8h4M12 12h3",
  progress:"M3 3v18h18M6 15l5-6 4 3 6-8M16 4h5v5",
  shop:"M2 3h3l3 13h11l3-9H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0M20 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  prep:"M4 10h16v7q0 4-4 4H8q-4 0-4-4ZM2 10h20M1 13h3m16 0h3M8 6l-1-3m6 3-1-3m6 3-1-3",
  settings:"M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  left:"M15 5l-7 7 7 7",right:"M9 5l7 7-7 7",down:"M6 9l6 6 6-6",
  check:"M5 12l5 5L20 6",minus:"M6 12h12",
  train:"M2 10v4m3-8v12m3-10v8m0-4h8m0-4v8m3-10v12m3-8v4",
  moon:"M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z",
  sunrise:"M2 17h20M5 21h14M7 17a5 5 0 1 1 10 0M12 3v5m-2-3 2-2 2 2M3 9l2 2m16-2-2 2",
  sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  bolt:"M14 2 4 14h7l-1 8 10-12h-7Z",
  dish:"M2 18h20M4 15a8 8 0 0 1 16 0ZM12 7V4m-2 0h4"
};
function icon(name,size=22) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}
function warn(text) {
  $("#error").textContent = text;
  $("#error").hidden = !text;
}
let toastTimer;
function notify(text) {
  clearTimeout(toastTimer);
  $("#toast").hidden = false;
  $("#toast").textContent = text;
  toastTimer = setTimeout(()=>$("#toast").hidden=true,3500);
}
let state = freshState(), locked = false;
try {
  const raw = localStorage.getItem(key);
  if (raw !== null) state = parseBackup(raw);
} catch (e) {
  locked = true;
  warn("Tallennusta ei voitu lukea. Muutoksia ei tallenneta. Tarkista selaimen asetukset tai palauta varmuuskopio.");
}
function save() {
  if (locked) return;
  try {
    localStorage.setItem(key,JSON.stringify(state));
    warn("");
  } catch (e) {
    warn("Tallennus epäonnistui. Vie varmuuskopio asetuksista ennen sulkemista.");
  }
}
let today = dayKey(), date = today, view = "diary", expanded = new Set();
const current = () => atDate(date);
function dateBar() {
  const d = new Date(date+"T12:00:00");
  const text = d.toLocaleDateString("fi-FI",{weekday:"short",day:"numeric",month:"numeric",year:"numeric"});
  return `<div class="line date">
    <button data-step="-1" aria-label="Edellinen päivä">${icon("left")}</button>
    <label class="picker grow">${text[0].toUpperCase()+text.slice(1)} ${icon("down",16)}
    <input type="date" id="date" min="1000-01-01" max="9999-12-31" value="${date}" aria-label="Valitse päivä"></label>
    <button data-step="1" aria-label="Seuraava päivä">${icon("right")}</button>
    <button data-step="0">Tänään</button></div>`;
}
const percent = (n,total) => total>0 ? Math.round(n/total*100) : n?100:0;
function left(total,n) {
  const diff = Math.round(total) - Math.round(n);
  return `${diff<0?"Yli":"Jäljellä"} ${fmt(Math.abs(diff))}`;
}
function energy({target,eaten,menu},section) {
  const pct = percent(eaten[0],target[0]);
  const colors = ["var(--blue)","var(--ok)","var(--gold)"];
  if (section==="energy") return `<div class="line spread">
    <button type="button" class="energyTarget" data-targets="" aria-haspopup="dialog" aria-controls="editor">
      <span class="visuallyHidden">Muokkaa päivän ${dateLabel(date)} tavoitetta. </span>
      <span class="caps">Syöty / tavoite ${icon("pencil",14)}</span>
      <span class="kcal"><b>${fmt(eaten[0])}</b> <span>/ ${fmt(target[0])} kcal</span></span>
      <b class="mint">${left(target[0],eaten[0])} kcal</b>${rangeStatus(0,eaten[0])}
    </button>
    <div class="ring"><svg viewBox="0 0 100 100" fill="none" stroke-width="9">
    <circle cx="50" cy="50" r="44" stroke="#0d2241"/>
    <circle cx="50" cy="50" r="44" stroke="var(--ok)" pathLength="100" stroke-dasharray="${Math.min(100,pct)} 100" stroke-linecap="${pct?'round':'butt'}"/></svg>
    <strong>${target[0]?pct+" %":"–"}</strong></div></div>`;
  if (section==="macros") return `<div class="macros">${state.preferences.metrics.filter(m=>m.show).map(({id})=>{
      const n = eaten[id], goal = target[id];
      return `<div style="color:${colors[id-1]}">${layoutLabels.metrics[id]}<b style="color:white">${fmt(n)} / ${fmt(goal)} g</b>
        <div class="track"><i style="background:currentColor;width:${Math.min(100,percent(n,goal))}%"></i></div>
        <small>${left(goal,n)} g</small>${rangeStatus(id,n)}</div>`;
    }).join("")}</div>`;
  if (section==="week") {
    const stats = weekDates(date).map(key=>totals(atDate(key)));
    return `<button class="targetRow textleft" data-view="week">Viikko · syöty / tavoite
      <small>${fmt(stats.reduce((s,t)=>s+t.eaten[0],0))} / ${fmt(stats.reduce((s,t)=>s+Math.round(t.target[0]),0))} kcal</small></button>`;
  }
  return `<div class="line spread projection"><small>Suunnitelma · <b>${fmt(menu[0])} kcal</b><br>${macros(menu)}</small>
      <button class="soft" id="balance">Tasaa makrot</button></div>`;
}
function macros(values) {
  return `P ${fmt(values[1],1)} · H ${fmt(values[2],1)} · R ${fmt(values[3],1)} g`;
}
function check(attr,name,done,partial=false) {
  return `<button class="check ${partial?"partial":""}" ${attr} aria-label="${done?"Peru kuittaus":"Kuittaa"}: ${name}" aria-pressed="${done}"><span>${done?icon("check",19):partial?icon("minus",18):""}</span></button>`;
}
function foodStats(r) {
  return `${pieces[r.food]?fmt(r.grams,1)+" g · ":""}${fmt(r.values[0])} kcal · ${macros(r.values)}`.replaceAll(" g","\u00a0g");
}
function foodLine(r) {
  const name = escapeText(r.name);
  return `<div class="line food"><div class="grow">${!r.options?.includes(r.food) || r.options.length===1?`<b>${name}</b>`:
    `<select aria-label="Vaihda: ${name}" data-swap="${r.id}">${r.options.map(f=>`<option value="${f}" ${r.food===f?"selected":""}>${foods[f][0]}</option>`).join("")}</select>`}
    <small id="stats-${r.id}">${foodStats(r)}</small>
    <button class="editlink" data-edit="${r.id}" aria-label="Muokkaa: ${name}">Muokkaa</button></div>
    <label class="amount">${pieces[r.food]?"kpl":"g"}<input inputmode="decimal" aria-label="${name}, määrä" data-qty="${r.id}" value="${String(r.qty).replace(".",",")}"></label>
    ${check(`data-food="${r.id}"`,name,r.done)}</div>`;
}
function mealInfo(rows) {
  const values = sum(rows);
  return `<b>${fmt(values[0])} kcal</b><small>${rows.filter(r=>r.done).length}/${rows.length} kuitattu</small>`;
}
function mealCard({name,icon:symbol},i,rows,hasBase) {
  const full = rows.length>0 && rows.every(r=>r.done), open = expanded.has(i);
  return `<section class="card meal ${full?"full":""}"><div class="line mealbar">
    <button class="line grow" data-open="${i}" aria-expanded="${open}">
      <span class="symbol">${icon(symbol)}</span><span class="grow"><strong>${escapeText(name)}</strong>
      <small id="macro-${i}">${macros(sum(rows))}</small></span>
      <span id="info-${i}">${mealInfo(rows)}</span><span class="arrow">${icon("down",16)}</span></button>
    ${rows.length?check(`data-meal="${i}"`,name,full,!full&&rows.some(r=>r.done)):""}</div>
    ${open?rows.map(foodLine).join("")+`<button class="btn mealreset" data-add="${i}">+ Lisää ruoka</button>
      <div class="line mealtools">${hasBase?`<button class="grow" data-reset="${i}">Palauta annokset</button>`:""}
      ${rows.length?`<button class="grow" data-copymeal="${i}">Kopioi ateria</button>`:""}</div>`:""}</section>`;
}
function weightFields(day) {
  return `<div class="card pair"><label>Aamupaino (kg)<input id="weight" inputmode="decimal" placeholder="Ei kirjattu" value="${day.weight===null?"":fmt(day.weight,2)}"></label>
    <label>Tavoite (kg)<input id="goal" inputmode="decimal" placeholder="Ei asetettu" value="${state.goal===null?"":fmt(state.goal,2)}"></label></div>`;
}
function diary() {
  const day = current(), rows = portions(day);
  const groups = [...day.base.meals];
  if (rows.some(r=>r.meal===groups.length)) groups.push({name:"Muut syömiset",icon:"dish"});
  const completed = groups.filter((m,i)=>rows.some(r=>r.meal===i) && !rows.some(r=>r.meal===i&&!r.done)).length;
  const mealsHtml = `<div class="line spread heading"><h2>Päivän ateriat</h2><small>${completed} / ${groups.length} kuitattu</small></div>
    ${groups.map((m,i)=>mealCard(m,i,rows.filter(r=>r.meal===i),i<day.base.meals.length)).join("")}
    <button class="btn alt" data-add="${day.base.meals.length}">+ Kirjaa muu syöminen</button>
    <p class="hint">Liha, kala, riisi ja peruna punnitaan kypsinä ilman lisärasvaa, hedelmät kuorittuina. P = proteiini, H = hiilihydraatit, R = rasva.</p>`;
  const stats = totals(day), sections = state.preferences.home.filter(r=>r.show).map(r=>r.id);
  const quick = day.quick?.length?`<section class="card compact"><h3>Pikakirjaukset · syöty</h3>
    ${day.quick.map((q,i)=>`<button class="log line targetRow textleft" data-quick="${i}"><span class="grow">${escapeText(q.name)}<small>${summary(quickValues(q))}</small></span>Muokkaa</button>`).join("")}</section>`:"";
  const blocks = [];
  let metrics = "";
  function flush() {
    if (metrics) blocks.push(`<section class="card energy">${metrics}</section>`);
    metrics = "";
  }
  for (const id of sections) {
    if (id==="meals" || id==="weight") {
      flush();
      blocks.push(id==="meals"?quick+mealsHtml:weightFields(day));
    } else metrics += `<div data-summary="${id}">${energy(stats,id)}</div>`;
  }
  flush();
  return `${dateBar()}<div class="line planbar">
    ${templateSelect(date,day)}
    <button class="soft" data-view="plans">Pohjat</button>
    <button class="soft" id="copyDay">Kopioi</button></div>
    <div class="line spread goalLinks"><button data-view="goals">Tavoitteet</button>
    <button id="dayTargets">${day.override?"Oma tavoite":"Päivän tavoite"} · ${shortDate(date)}</button></div>
    ${blocks.join("")}
    ${sections.includes("meals")?"":`${quick}<details class="card" ${expanded.size?"open":""}><summary>Näytä päivän ateriat</summary>${mealsHtml}</details>`}
    ${sections.includes("menu")?"":`<button class="btn alt" id="balance">Tasaa makrot</button>`}
    <button class="btn alt" id="customHome">Mukauta etusivua</button>`;
}
function shortDate(key) {
  return new Date(key+"T12:00:00").toLocaleDateString("fi-FI",{day:"numeric",month:"numeric"});
}
function chart(points) {
  const weights = points.flatMap(p=>[p.weight,p.average]).filter(n=>n!==null);
  if (!weights.length) return `<p class="hint">Kirjaa aamupaino nähdäksesi painokäyrän.</p>`;
  const min = Math.floor(Math.min(...weights)*2)/2-0.5;
  const max = Math.ceil(Math.max(...weights)*2)/2+0.5;
  const x = i=>47+i*10;
  const y = n=>12+(max-n)*122/(max-min);
  let path = "", dots = "";
  points.forEach((p,i)=>{
    if (p.average!==null) path += `${i && points[i-1].average!==null?"L":"M"}${x(i)},${y(p.average)} `;
    if (p.weight!==null) dots += `<circle cx="${x(i)}" cy="${y(p.weight)}" r="3.4" fill="var(--blue)"><title>${shortDate(p.key)} ${fmt(p.weight,2)} kg</title></circle>`;
  });
  return `<svg class="chart" viewBox="0 0 340 163" role="img" aria-label="Aamupainot ja seitsemän päivän keskiarvo kiloina, 28 päivää">
    ${[min,(max+min)/2,max].map(n=>`<text y="${y(n)+4}">${fmt(n,2)}</text><path d="M43 ${y(n)}H325" stroke="var(--line)"/>`).join("")}
    <path d="${path}" fill="none" stroke="var(--ok)" stroke-width="2.5" stroke-linejoin="round"/>${dots}
    ${[0,7,14,21,27].map(i=>`<text text-anchor="middle" x="${x(i)}" y="157">${shortDate(points[i].key)}</text>`).join("")}</svg>
    <small><span style="color:var(--blue)">● Aamupaino</span>　<span class="mint">━ 7 päivän keskiarvo</span></small>`;
}
function progressStats() {
  const {points,weeks,delta,eta,suggestion} = history(state,date);
  const now = weeks[0];
  const tips = {
    steady:"Paino on laskenut 0,2–0,4 kg viikossa. Pidä energiamäärä ennallaan.",
    flat:"Painon keskiarvo ei ole laskenut kahteen viikkoon. Jos tavoite on edelleen laihtua, harkitse 100 kcal:n vähennystä päivässä.",
    fast:"Paino on laskenut yli 0,6 kg viikossa kahdesti peräkkäin. Harkitse 150 kcal:n lisäystä päivässä."
  };
  let forecast = "Arvio edellyttää tavoitetta ja kolmen viikon painotietoja sekä tasaista etenemistä kohti tavoitetta.";
  if (eta) forecast = `Tavoite ${fmt(state.goal,2)} kg arviolta ${new Date(eta+"T12:00:00").toLocaleDateString("fi-FI")}, jos kahden viikon muutosvauhti jatkuu.`;
  else if (state.goal!==null && now.count>=4 && Math.abs(now.average-state.goal)<0.05) forecast = "Keskiarvo on tavoitepainossa.";
  return `<section class="card">
    <div class="pair metric"><div><small>7 päivän keskiarvo</small><b>${now.count?fmt(now.average,2)+" kg":"–"}</b><small>${now.count} / 7 punnitusta</small></div>
    <div><small>Viikkomuutos</small><b>${delta===null?"–":(delta>0?"+":"")+fmt(delta,2)+" kg"}</b><small>vs. edeltävät 7 päivää</small></div></div>
    <h3>Paino · 28 päivää</h3>${chart(points)}
    <p class="hint">${forecast}</p></section>
    <div id="expenditure">${energyReview()}</div>
    <section class="card"><h3>Energia ja paino</h3><p class="hint">Päiväkeskiarvot: syöty / tavoite. Energiaan lasketaan vain kokonaan kuitatut päivät.</p>
    ${weeks.map(w=>`<div class="line spread log"><span>${shortDate(w.start)}–${shortDate(w.key)}
      <small>${w.days}/7 päivää</small></span><span><b>${w.days?`${fmt(w.kcal)} / ${fmt(w.goal)} kcal`:"–"}</b>
      <small>${w.count?`${fmt(w.average,2)} kg · ${w.count} mittausta`:"Ei punnituksia"}</small></span></div>`).join("")}</section>
    <section class="card"><h3>Energiataso</h3>${suggestion && state.pace===null?`<p class="mint">${tips[suggestion]}</p>`:""}
    <p class="hint">Viikkomuutos vaatii vähintään 4 punnitusta kummallakin viikolla. Ilman valittua vauhtia painonpudotusvinkki näkyy vain, jos tavoite on nykyistä keskiarvoa alempi, suunta on selvä ja kolmena viikkona on kullakin vähintään 4 punnitusta ja 5 kokonaan kirjattua päivää. Sovellus ei muuta annoksia automaattisesti.</p></section>`;
}
function progress() {
  return `${dateBar()}<div class="line spread heading"><h2>Kehitys</h2><button class="soft" data-view="goals">Tavoitteet</button></div>${weightFields(current())}<div id="trends">${progressStats()}</div>`;
}
let useEdits = false, shopWeek = false;
function shopChecks() {
  return shopWeek ? state.weekChecks[weekDates(date)[0]]??[] : state.shop.checked;
}
function shopList() {
  const list = shopping(state,useEdits?current():null,shopWeek?weekDates(date):null);
  const checked = shopChecks();
  const groups = [
    ["Liha ja kala",["chicken","salmon","beef","beef10"]],
    ["Maitotuotteet ja munat",["yogurt","cottage","egg"]],
    ["Hedelmät ja vihannekset",["orange","banana","avocado","veg","potato"]],
    ["Kuivatuotteet ja öljy",["rice","cakes","muesli","cereal","whey","nuts","oil","honey"]],
    ["Omat ruoat",list.filter(r=>r.food.startsWith("own-")).map(r=>r.food)]
  ];
  const amount = n => n>=1000 ? `${fmt(n/1000,3)} kg` : `${fmt(n,1)} g`;
  return `<div class="line spread heading"><b>${list.filter(item=>checked.includes(item.food)).length} / ${list.length} ostettu</b>
    <button class="soft" id="uncheck">Poista kuittaukset</button></div>
    ${groups.map(([title,ids])=>{
      const items = list.filter(r=>ids.includes(r.food));
      return !items.length?"":`<section class="card"><h3>${title}</h3>${items.map(({food,name,qty,raw})=>{
        const done = checked.includes(food);
        const desc = pieces[food]?`${fmt(qty,2)} kpl` : amount(raw??qty);
        const note = raw?`${food==="rice"?"Kuivana":"Raakana"} · ${amount(qty)} kypsänä`:
          pieces[food]?amount(qty*pieces[food]):"";
        return `<button class="line log shoprow" data-buy="${food}" aria-pressed="${done}"><span class="mark">${done?icon("check",18):""}</span>
          <span class="grow ${done?"bought":""}">${escapeText(name)}<small>${note}</small></span><b>${desc}</b></button>`;
      }).join("")}</section>`;
    }).join("")}`;
}
function kitchenTabs() {
  return `<div class="line segment heading">
    <button data-view="shop" aria-pressed="${view==="shop"}">${icon("shop",18)}Ostokset</button>
    <button data-view="prep" aria-pressed="${view==="prep"}">${icon("prep",18)}Valmistus</button></div>`;
}
function shop() {
  return `${kitchenTabs()}<h2>Kauppalista</h2><div class="line segment">
    <button data-shopmode="week" aria-pressed="${shopWeek}">Viikon ateriat</button>
    <button data-shopmode="count" aria-pressed="${!shopWeek}">Päivien määrä</button></div>
    ${shopWeek?`${weekBar()}<p class="hint">Mukana viikon ateriat, päivämuutokset ja reseptien ainekset. Valitsemattomille päiville käytetään treenipohjaa.</p>`:
    `<section class="card"><div class="pair">
    <label>Treenipäiviä<input inputmode="numeric" data-count="train" value="${state.shop.train}"></label>
    <label>Lepopäiviä<input inputmode="numeric" data-count="rest" value="${state.shop.rest}"></label></div>
    <label class="option"><input id="useEdits" type="checkbox" ${useEdits?"checked":""}>Käytä ${shortDate(date)} muutoksia kaikkina ${current().base.train?"treeni":"lepo"}päivinä</label>
    <p class="hint">Pohjana ovat treeni- ja lepopohjat. Riisi, liha ja kala muunnetaan ostomääriksi. Hedelmät ilman kuorta.</p></section>`}
    <div id="list">${shopList()}</div>`;
}
let ingredient = "rice";
function batchInfo(food,ratio) {
  const rice = food==="rice";
  return `<p>Kypsennyskerroin <b class="mint">${fmt(ratio,3)}</b></p>
    <div class="pair metric">${(rice?[280,210]:[100]).map((qty,i)=>`<div><small>${rice?(i?"Lepo":"Treeni"):"Annos"} · ${qty} g kypsää</small><b>${fmt(qty/ratio,1)} g</b><small>${rice?"kuivaa":"raakaa"}</small></div>`).join("")}</div>
    ${rice?`<p class="hint">Jos haluat säilyttää 100 / 75 g:n kuivapainon, punnitse kypsänä ${fmt(100*ratio,1)} g treeni- ja ${fmt(75*ratio,1)} g lepopäivänä.</p>`:""}`;
}
function prep() {
  const batch = state.batches[ingredient];
  const rice = ingredient==="rice";
  return `${kitchenTabs()}<div class="line spread heading"><h2>Valmistus</h2><button class="soft" data-view="recipes">Reseptit</button></div>
    <section class="card"><h3>Erävalmistus</h3><label>Raaka-aine<select id="ingredient">
    ${Object.keys(yields).map(f=>`<option value="${f}" ${f===ingredient?"selected":""}>${foods[f][0]}</option>`).join("")}
    </select></label><p class="hint">Punnitse sama erä ennen kypsennystä ja sen jälkeen ilman astiaa.</p>
    <div class="pair"><label>${rice?"Kuivana":"Raakana"} (g)<input inputmode="decimal" id="raw" value="${batch?.raw??""}"></label>
    <label>Kypsänä (g)<input inputmode="decimal" id="cooked" value="${batch?.cooked??""}"></label></div>
    <div id="estimate">${batchInfo(ingredient,factor(state,ingredient))}</div>
    <button class="btn" id="batch">Tallenna erä</button>
    ${batch?`<button class="btn alt" id="default">Palauta oletuskerroin ${fmt(yields[ingredient],2)}</button>`:""}
    <p id="notice" role="status"></p></section>
    <section class="card"><h3>Käytössä olevat kertoimet</h3>
    ${Object.keys(yields).map(f=>`<div class="line spread log"><span>${foods[f][0]}</span><span>${fmt(factor(state,f),3)} · ${state.batches[f]?"oma":"oletus"}</span></div>`).join("")}
    <p class="hint">Kerroin = kypsä paino / raakapaino. Liha- ja kalakertoimet vaikuttavat ostomääriin. Riisikerroin vaikuttaa myös uusien päivien ravintoarvoihin. Annokset säilyvät grammoina, aiempia päiviä ei muuteta.</p>
    <p>Valittu päivä ${shortDate(date)} · riisi × ${fmt(current().rice,3)}</p>
    ${current().rice!==factor(state,"rice")?`<button class="btn alt" id="applyRice">Käytä uutta kerrointa ${shortDate(date)}</button>`:""}</section>`;
}
function settings() {
  return `<h2>Asetukset</h2><div class="pair"><button class="soft" data-view="goals">Tavoitteet</button><button class="soft" id="customHome">Mukauta etusivua</button><button class="soft" data-view="plans">Ruokavaliopohjat</button><button class="soft" data-view="recipes">Reseptit</button></div>${productList()}<section class="card"><h3>Omat tiedot</h3>
    <p class="hint">Kirjaukset tallentuvat vain tähän selaimeen tai asennettuun sovellukseen. Ei käyttäjätiliä tai pilvisynkronointia. Ota kopio ennen laitteen vaihtoa tai selaintietojen poistamista.</p>
    <button id="export" class="btn">Vie varmuuskopio (JSON)</button>
    <label class="btn alt file">Palauta tiedostosta<input type="file" id="import" accept=".json,application/json"></label>
    <p id="notice" role="status"></p></section>
    <section class="card"><h3>Ruokapohja</h3>
    <p class="hint">Muuta aterioita ja tavoitteita pysyvästi kohdassa Ruokavaliopohjat. Päiväkirjan muutokset vaikuttavat vain valittuun päivään.</p>
    <p class="hint">Päiväkirja laskee suunnitelman annoksista. Kuittaa ruoka tai ateria ympyrästä. Muokkaa-painikkeella voit vaihtaa ruoan tai poistaa kirjauksen valitulta päivältä. Tavoite säilyy ennallaan. Palauta aterian oletusannokset palauttaa pohjan ruoat, mutta säilyttää lisätyt kirjaukset.</p>
    <details><summary>Ravintoarvot / 100 g</summary>
    <p class="hint">Arvioita. Riisi kuivana, lihat ja kala kypsinä. Jogurtti: 12 % proteiinia. Kananmuna 50 g, riisikakku 7,75 g. Lohi, peruna ja 10 % jauheliha ovat suuntaa antavia vaihtoehtoja.</p>
    ${Object.values(foods).map(([name,...values])=>`<div class="log">${name}<small>${fmt(values[0])} kcal · ${macros(values)}</small></div>`).join("")}</details></section>
    <section class="card"><h3>Asenna puhelimeen</h3>
    <p>iPhone: Safari → Jaa → Lisää Koti-valikkoon.</p><p>Android: Chrome → ⋮ → Lisää aloitusnäyttöön → Asenna.</p>
    <small id="offline">${offlineStatus}</small></section>`;
}
const views = {diary:["Päiväkirja",diary],progress:["Kehitys",progress],shop:["Ostokset",shop],
  goals:["Tavoitteet",goalsPage],
  prep:["Valmistus",prep],settings:["Asetukset",settings],week:["Viikko",calendar],
  plans:["Pohjat",plans],planEdit:["Muokkaa pohjaa",planEditor],
  recipes:["Reseptit",recipes],recipeEdit:["Resepti",recipeEditor]};
function render() {
  $("main").innerHTML = views[view][1]();
  if (view==="shop" || view==="prep") $("#kitchen").dataset.view = view;
  document.querySelectorAll("[data-view]").forEach(b=>{
    if (b.dataset.view===view) b.setAttribute("aria-current","page");
    else b.removeAttribute("aria-current");
  });
}
function go(next) {
  if ((draftPlan || draftRecipe) && next!==view) {
    if (!confirm("Poistutaanko tallentamatta muutoksia?")) return;
    draftPlan = draftRecipe = null;
  }
  view = next;
  render();
  window.scrollTo(0,0);
}
function setDate(value) {
  if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) {
    warn("Valitse päivämäärä vuosilta 1000–9999.");
    $("#date").value = date;
    return;
  }
  date = value;
  lastMeal = null;
  expanded.clear();
  render();
}
function entry(day,id) {
  return day.entries[id] ??= {done:false};
}
function readBatch() {
  const raw = number($("#raw"),1,100000), cooked = number($("#cooked"),1,100000);
  return raw && cooked && cooked/raw>=0.1 && cooked/raw<=10 ? {raw,cooked} : null;
}
function exportFile() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(state)],{type:"application/json"}));
  link.download = `apperone-nutrition-${dayKey()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
async function restore(file) {
  if (!file) return;
  let imported;
  try {
    imported = parseBackup(await file.text());
  } catch (e) {
    warn("Tiedostoa ei voitu lukea Nutrition-varmuuskopiona. Tietoja ei muutettu.");
    return;
  }
  if (!confirm(`Palautetaanko ${Object.keys(imported.days).length} päivää? Nykyiset Nutrition-tiedot korvataan.`)) return;
  try {
    localStorage.setItem(key,JSON.stringify(imported));
  } catch (e) {
    warn("Palautus epäonnistui. Tarkista tallennustila. Tietoja ei muutettu.");
    return;
  }
  locked = false;
  state = imported;
  useEdits = false;
  lastMeal = null;
  expanded.clear();
  warn("");
  go("settings");
  $("#notice").textContent = "Varmuuskopio palautettu.";
}
document.addEventListener("click",event=>{
  const button = event.target.closest("button");
  if (!button) return;
  const a = button.dataset;
  if (a.product) return editProduct(a.product);
  if (a.add) return editPortion(+a.add);
  if (a.edit) {
    const row = portions(current()).find(r=>r.id===a.edit);
    return editPortion(row.meal,row);
  }
  if (a.view) return go(a.view);
  if (a.step) return setDate(+a.step?shift(date,+a.step):dayKey());
  if (a.open) {
    const i = +a.open;
    if (expanded.has(i)) expanded.delete(i); else expanded.add(i);
    return render();
  }
  if (button.id==="export") return exportFile();
  if (a.buy || button.id==="uncheck") {
    const checked = shopChecks();
    const next = !a.buy?[]:checked.includes(a.buy)?checked.filter(f=>f!==a.buy):[...checked,a.buy];
    if (shopWeek) state.weekChecks[weekDates(date)[0]] = next;
    else state.shop.checked = next;
    save();
    $("#list").innerHTML = shopList();
    return;
  }
  if (["default","batch","applyRice"].includes(button.id)) {
    if (button.id==="batch") {
      const batch = readBatch();
      if (!batch) return warn("Anna molemmat eräpainot grammoina (1–100 000). Kertoimen on oltava 0,1–10.");
      state.batches[ingredient] = batch;
    } else if (button.id==="default") delete state.batches[ingredient];
    else state.days[date].rice = factor(state,"rice");
    save();
    render();
    if (!locked && $("#error").hidden) $("#notice").textContent = "Tallennettu.";
    return;
  }
  const day = current();
  if (a.reset) {
    if (!confirm("Palautetaanko pohjan ruoat ja annokset? Kuittaukset ja erikseen lisätyt ruoat säilyvät.")) return;
    day.base.meals[+a.reset].items.forEach((item,i)=>{
      const id = `${a.reset}-${i}`;
      if (day.entries[id]) day.entries[id] = {done:day.entries[id].done};
    });
  }
  else if (a.food) {
    const item = entry(day,a.food);
    item.done = !item.done;
  } else if (a.meal) {
    const rows = portions(day).filter(r=>r.meal===+a.meal);
    const done = !rows.every(r=>r.done);
    rows.forEach(r=>entry(day,r.id).done=done);
  } else return;
  state.days[date] = day;
  save();
  render();
});
function number(input,min,max) {
  const text = input.value.trim().replace(",",".");
  const value = Number(text);
  return /^\d+(\.\d{0,2})?$/.test(text) && value>=min && value<=max ? value : null;
}
document.addEventListener("input",event=>{
  const input = event.target, id = input.dataset.qty;
  if (input.id==="raw" || input.id==="cooked") {
    const batch = readBatch();
    $("#estimate").innerHTML = batch ? batchInfo(ingredient,batch.cooked/batch.raw) : `<p class="hint">Anna molemmat eräpainot grammoina.</p>`;
    $("#notice").textContent = "";
    return;
  }
  if (!id) return;
  const day = current();
  const food = portions(day).find(r=>r.id===id).food;
  const qty = number(input,0,pieces[food]?100:10000);
  input.setCustomValidity(qty===null?"Tarkista määrä.":"");
  if (qty===null) return;
  entry(day,id).qty = qty;
  state.days[date] = day;
  save();
  const rows = portions(day), row = rows.find(r=>r.id===id);
  const group = rows.filter(r=>r.meal===row.meal);
  const stats = totals(day);
  document.querySelectorAll("[data-summary]").forEach(el=>el.innerHTML=energy(stats,el.dataset.summary));
  $(`#stats-${id}`).textContent = foodStats(row);
  $(`#macro-${row.meal}`).textContent = macros(sum(group));
  $(`#info-${row.meal}`).innerHTML = mealInfo(group);
});
document.addEventListener("change",event=>{
  const input = event.target, id = input.dataset.swap, day = current();
  if (input.id==="import") {
    const file = input.files[0];
    input.value = "";
    return restore(file);
  }
  if (input.id==="ingredient") {
    ingredient = input.value;
    return render();
  }
  if (input.id==="useEdits") {
    useEdits = input.checked;
    $("#list").innerHTML = shopList();
    return;
  }
  if (input.dataset.count) {
    const count = number(input,0,365);
    if (!Number.isInteger(count)) {
      input.value = state.shop[input.dataset.count];
      return warn("Anna kokonainen päivien määrä väliltä 0–365.");
    }
    state.shop[input.dataset.count] = count;
    save();
    $("#list").innerHTML = shopList();
    return;
  }
  if (input.id==="date") return input.value ? setDate(input.value) : render();
  if (input.dataset.qty && !input.validity.valid) {
    warn("Anna 0–100 kpl tai 0–10 000 g. Käytetään edellistä arvoa.");
    input.value = portions(day).find(r=>r.id===input.dataset.qty).qty;
    return;
  }
  if (id) {
    const row = portions(day).find(r=>r.id===id), item = entry(day,id);
    const converted = Math.round(row.grams/(pieces[input.value]||1)*100)/100;
    if (converted>(pieces[input.value]?100:10000)) {
      input.value = row.food;
      return warn("Pienennä annosta ennen vaihtoa. Enimmäismäärä on 100 kpl tai 10 000 g.");
    }
    item.food = input.value;
    if (pieces[item.food]!==pieces[row.food]) item.qty = converted;
    state.days[date] = day;
    render();
  } else if (["weight","goal"].includes(input.id)) {
    const value = number(input,1,999);
    if (input.value && value===null) {
      warn("Anna paino kiloina (1–999) enintään kahdella desimaalilla.");
      input.value = (input.id==="weight"?day.weight:state.goal) ?? "";
      return;
    }
    if (input.id==="goal") state.goal = value;
    else {
      day.weight = value;
      state.days[date] = day;
    }
    if (view==="progress") $("#trends").innerHTML = progressStats();
  } else return;
  save();
});
$("#settings").innerHTML = icon("settings",24);
$("nav .line").innerHTML = ["diary","week","plus","progress","kitchen"].map(v=>v==="plus"?
  `<button id="quick" aria-label="Lisää ruoka" class="quick">${icon("plus",26)}Lisää</button>`:
  v==="kitchen"?`<button id="kitchen" data-view="shop">${icon("prep")}Keittiö</button>`:
  `<button data-view="${v}">${icon(v)}${views[v][0]}</button>`).join("");
let offlineStatus = "Offline-tuki ei ole käytössä tässä selaimessa.";
document.addEventListener("visibilitychange",()=>{
  if (document.hidden) return;
  const now = dayKey();
  if (date===today && today!==now && !$("#editor").open && (view==="diary" || view==="progress")) setDate(now);
  today = now;
});
function offline(text) {
  offlineStatus = text;
  if ($("#offline")) $("#offline").textContent = text;
}
if ("serviceWorker" in navigator && location.protocol!=="file:") {
  offline("Valmistellaan offline-käyttöä…");
  navigator.serviceWorker.addEventListener("message",e=>{
    if (e.data==="nutrition-ready") offline("Valmis offline-käyttöön.");
    if (e.data==="nutrition-failed") offline("Offline-tuki puuttuu. Avaa sovellus verkkoyhteydellä.");
  });
  function checkOffline() {
    navigator.serviceWorker.ready.then(reg=>reg.active?.postMessage("nutrition-check"));
  }
  navigator.serviceWorker.register("./sw.js",{scope:"./"}).then(reg=>{
    checkOffline();
    reg.installing?.addEventListener("statechange",event=>{
      if (event.target.state==="redundant" && !reg.active) offline("Offline-asennus epäonnistui. Lataa sivu uudelleen verkossa.");
    });
  }).catch(()=>offline("Offline-asennus epäonnistui. Tarkista selain ja verkkoyhteys."));
  window.addEventListener("online",checkOffline);
  navigator.serviceWorker.addEventListener("controllerchange",checkOffline);
  document.addEventListener("visibilitychange",()=>{if (!document.hidden) checkOffline();});
}
render();
