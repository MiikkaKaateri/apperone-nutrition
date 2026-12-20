"use strict";

const labels = ["Energia (kcal)","Proteiini (g)","Hiilihydraatit (g)","Rasva (g)"];
const summary = values=>`${fmt(values[0])} kcal · ${macros(values)}`;
const atDate = key=>state.days[key]??newDay(state);
const mealName = (day,i)=>day.base.meals[i]?.name??"Muut syömiset";
const hasChecks = day=>day && (day.quick?.length || portions(day).some(r=>r.done));
const dateLabel = key=>new Date(key+"T12:00:00").toLocaleDateString("fi-FI");

function templateSelect(key,day) {
  const older = JSON.stringify(day.base)!==JSON.stringify(state.templates[day.template]);
  const options = Object.entries(state.templates).map(([id,t])=>
    `<option value="${id}" ${!older && id===day.template?"selected":""}>${escapeText(t.name)}</option>`).join("");
  return `<select class="grow" data-template="${key}" aria-label="Pohja ${dateLabel(key)}">
    ${older?`<option selected value="">${escapeText(day.base.name)} · tallennettu</option>`:""}${options}</select>`;
}
function applyPlan(key,id) {
  const previous = state.days[key];
  if (hasChecks(previous)) {
    notify("Päivällä on kuittauksia. Pohjaa ei vaihdettu.");
    return false;
  }
  if (previous && Object.keys(previous.entries).length &&
      !confirm(`Korvataanko ${dateLabel(key)} muokatut ateriat? Paino säilyy.`)) return false;
  const day = newDay(state,id);
  day.weight = previous?.weight??null;
  preserveDayTargets(day,previous);
  state.days[key] = day;
  lastMeal = null;
  expanded.clear();
  save();
  return true;
}
function plans() {
  return `<div class="line spread heading"><h2>Ruokavaliopohjat</h2><button class="soft" id="newPlan">+ Uusi</button></div>
    <p class="hint">Valitse pohja päivälle päiväkirjasta tai viikosta. Muutokset koskevat uusia päiviä. Tallennetun päivän pohja ja tavoitteet eivät päivity jälkikäteen.</p>
    ${Object.entries(state.templates).map(([id,t])=>{
      const {target,menu} = totals(newDay(state,id));
      return `<section class="card"><div class="caps">${t.train?"Treeni":"Lepo"} · ${t.meals.length} ateriaa</div>
        <h3>${escapeText(t.name)}</h3><p>Tavoite: ${summary(target)}</p><small>Ateriat: ${summary(menu)}</small>
        <div class="pair"><button class="btn" data-plan="${id}">Muokkaa</button>
        <button class="btn alt" data-clone="${id}">Kopioi</button></div>
        <button class="btn alt" data-apply="${id}">Käytä päivälle ${dateLabel(date)}</button></section>`;
    }).join("")}`;
}
let draftPlan = null;
function startPlan(id,clone=false) {
  const base = id?copy(state.templates[id]):{name:"",train:true,goals:[null,null,null,null],meals:[]};
  if (clone) base.name = base.name.slice(0,70)+" (kopio)";
  draftPlan = {id:!id||clone?uid("plan"):id,base};
  view = "planEdit";
  render();
  window.scrollTo(0,0);
}
function reorder(index,length,path) {
  return `<div class="line order">
    <button aria-label="Siirrä ylemmäs" data-up="${path}" ${index?"":"disabled"}>↑</button>
    <button aria-label="Siirrä alemmas" data-down="${path}" ${index<length-1?"":"disabled"}>↓</button>
    <button aria-label="Poista" data-drop="${path}">×</button></div>`;
}
function planEditor() {
  const {id,base} = draftPlan;
  const {plan} = totals({base,entries:{},rice:factor(state,"rice")});
  return `<div class="line spread heading"><h2>Muokkaa pohjaa</h2><button class="soft" data-view="plans">Peru</button></div>
    <section class="card"><label>Pohjan nimi<input id="planName" maxlength="80" value="${escapeText(base.name)}"></label>
    <label class="option"><input type="checkbox" id="planType" ${base.train?"checked":""} ${["train","rest"].includes(id)?"disabled":""}>Treenipäivä</label>
    <h3>Päivän tavoitteet</h3><p class="hint">${base.rules?"Automaattinen jako on käytössä. Muokkaa lukkoja Tavoitteet-näkymässä.":"Tyhjä kenttä = lasketaan pohjan annoksista."}</p>
    <div class="pair">${labels.map((l,i)=>`<label>${l}<input data-goal="${i}" ${base.rules?"disabled":""} inputmode="decimal" value="${escapeText(String(base.rules?decimal(base.goals[i]):base.goals[i]??""))}" placeholder="${fmt(plan[i],1)}"></label>`).join("")}</div>
    <p class="hint">Ateriat: ${summary(plan)}</p></section>
    ${base.meals.map((m,i)=>`<section class="card compact">
      <div class="line"><input class="grow" aria-label="Aterian nimi" data-mealname="${i}" maxlength="80" value="${escapeText(m.name)}">${reorder(i,base.meals.length,i)}</div>
      ${base.train?`<label class="option"><input type="checkbox" data-protect="${i}" ${m.protect?"checked":""}>Treenin ympärillä · suojaa vähennyksiltä</label>`:""}
      ${m.items.map((item,j)=>{
        const row = itemRow(item,factor(state,"rice"));
        return `<div class="line log"><button class="grow textleft" data-item="${i}:${j}">${escapeText(row.name)}
          <small>${amountLabel(row)} · ${fmt(row.values[0])} kcal</small></button>${reorder(j,m.items.length,`${i}:${j}`)}</div>`;
      }).join("")}
      <button class="btn alt" data-planadd="${i}">+ Lisää ruoka</button></section>`).join("")}
    <button class="btn alt" id="newMeal">+ Lisää ateria</button>
    ${state.templates[id] && !["rest","train"].includes(id)?`<button class="btn alt" id="deletePlan">Poista pohja</button>`:""}
    <button class="btn sticky" id="savePlan">Tallenna pohja</button>`;
}
function savePlan() {
  const {id,base} = draftPlan;
  if (!base.name.trim() || !base.meals.length || base.meals.some(m=>!m.name.trim() || !m.items.length))
    return notify("Anna pohjalle ja jokaiselle aterialle nimi sekä lisää aterioille ruoat.");
  if (base.goals.some((g,i)=>g!==null && (!Number.isFinite(g)||g<0||g>(i?5000:30000))))
    return notify("Tarkista tavoitteet tai jätä kenttä tyhjäksi.");
  state.templates[id] = base;
  draftPlan = null;
  save();
  go("plans");
  notify("Pohja tallennettu. Valitse se haluamallesi päivälle.");
}
function weekBar() {
  const dates = weekDates(date);
  return `<div class="line date spread"><button data-week="-7" aria-label="Edellinen viikko">${icon("left")}</button>
    <b>${shortDate(dates[0])}–${dateLabel(dates[6])}</b>
    <button data-week="7" aria-label="Seuraava viikko">${icon("right")}</button>
    <button data-week="0">Nyt</button></div>`;
}
function calendar() {
  const dates = weekDates(date);
  const days = dates.map(atDate);
  const stats = days.map(totals);
  const total = stats.reduce((n,t)=>n+t.menu[0],0);
  const budget = stats.reduce((n,t)=>n+Math.round(t.target[0]),0);
  const eaten = stats.reduce((n,t)=>n+t.eaten[0],0);
  const done = stats.filter(t=>t.complete);
  return `${weekBar()}<div class="card">
    <div class="caps">Viikon tavoite</div><h2>${fmt(budget)} kcal · ${fmt(budget/7)} / pv</h2>
    <p>Suunnitelma ${fmt(total)} kcal · ${fmt(total/7)} / pv</p>
    <small>Syöty ${fmt(eaten)} kcal · ${done.length?fmt(mean(done.map(t=>t.eaten[0])))+" kcal / valmis päivä":"Ei valmiita päiviä"}</small>
    <button class="btn" id="weekBudget">Viikkobudjetti ja lukot</button>
    </div><div class="card compact">${dates.map((key,i)=>`<div class="line weekrow ${date===key?"selected":""}">
      <button data-jump="${key}" class="textleft">${["Ma","Ti","Ke","To","Pe","La","Su"][i]} ${shortDate(key)}
      <small>${fmt(stats[i].eaten[0])} / ${fmt(stats[i].target[0])}</small></button>
      ${templateSelect(key,days[i])}<button data-jump="${key}" aria-label="Avaa ${dateLabel(key)}">${stats[i].complete?icon("check"):icon("right")}</button>
      </div>`).join("")}</div>
    <small>Syöty / tavoite (kcal). Avaa päivä sen nimestä. Oletus on treenipohja.</small>
    <button class="btn" id="weekShop">Viikon kauppalista</button>
    <button class="btn alt" id="copyWeek">Kopioi seuraavalle viikolle</button>
    <button class="btn alt" data-view="plans">Muokkaa ruokavaliopohjia</button>`;
}
function nextWeek() {
  const sources = weekDates(date).filter(key=>!state.days[shift(key,7)]);
  if (!sources.length) return notify("Seuraavan viikon kaikki päivät on jo tallennettu.");
  if (!confirm(`Kopioidaanko ${sources.length} päivää seuraavalle viikolle ilman painoja ja kuittauksia? Tallennetut päivät ohitetaan.`)) return;
  for (const key of sources) state.days[shift(key,7)] = copyDay(atDate(key));
  save();
  setDate(shift(date,7));
  notify(`Kopioitu ${sources.length} päivää. Ohitettu ${7-sources.length}.`);
}
function copyDialog(meal) {
  const whole = meal===undefined;
  const from = date;
  const initial = shift(date,1);
  const html = `${whole?`<button type="button" id="yesterday" class="btn alt">Eilisen ateriat päivälle ${shortDate(date)}</button>`:""}
    <label>Lähdepäivä<input type="date" id="fromDate" value="${from}" ${whole?"":"disabled"}></label>
    <label>Kohdepäivä<input type="date" id="toDate" value="${initial}"></label>
    ${whole?"":`<label>Lisää aterialle<select id="toMeal"></select></label>`}
    <p class="hint">${whole?"Kopioi ateriat ja pohjan tavoitteet. Kohteen paino ja päiväkohtainen tavoite säilyvät. Kuitattua päivää ei korvata.":"Ruoat lisätään nykyisten lisäksi."} Kuittauksia ja pikakirjauksia ei kopioida.</p>`;
  openEditor(whole?"Kopioi päivä":"Kopioi ateria",html,()=>{
    const source = $("#fromDate").value, dest = $("#toDate").value;
    if (![source,dest].every(s=>/^[1-9]\d{3}-\d\d-\d\d$/.test(s)) || source===dest) return "Valitse kaksi eri päivää.";
    const old = state.days[dest], day = atDate(source);
    if (whole && hasChecks(old)) return "Kohdepäivällä on jo kuittauksia. Kopioi yksittäinen ateria tai valitse muu päivä.";
    if (old && !confirm(`${whole?"Korvataanko päivän ateriat":"Lisätäänkö ruoat nykyisten lisäksi"} ${dateLabel(dest)}?`)) return "Kopiointi peruttu.";
    if (whole) state.days[dest] = copyDay(day,old);
    else {
      const target = atDate(dest);
      for (const r of portions(day).filter(r=>r.meal===meal)) {
        target.entries[uid("extra")] = {...storedFood(r),meal:+$("#toMeal").value,done:false};
      }
      state.days[dest] = target;
    }
    date = dest;
    lastMeal = null;
    expanded.clear();
    if (!whole) expanded.add(+$("#toMeal").value);
    notify(`Kopioitu päivälle ${dateLabel(date)}.`);
    window.scrollTo(0,0);
  });
  $("#saveEdit").textContent = "Kopioi";
  if (whole) $("#yesterday").onclick = ()=>{
    $("#fromDate").value = shift(from,-1);
    $("#toDate").value = from;
  };
  else {
    const update = ()=>$("#toMeal").innerHTML = mealOptions(atDate($("#toDate").value),meal);
    $("#toDate").onchange = update;
    update();
  }
}
function balanceDialog() {
  const day = current(), {before,target,after,changes} = balance(day);
  const html = `<div class="comparison">${["Tavoite","Ennen","Jälkeen"].map((name,i)=>`<p>${name}<small>${summary([target,before,after][i])}</small></p>`).join("")}</div>
    ${changes.length?changes.map(r=>`<div class="line spread log"><span class="grow">${escapeText(r.name)}<small>${escapeText(mealName(day,r.meal))}</small></span>
      <b>${fmt(r.qty,2)} → ${amountLabel({...r,qty:r.next})}</b></div>`).join(""):`<p>Ei parantavaa ehdotusta jäljellä oleville ruoille.</p>`}
    <p class="hint">Ehdotus koskee vain kuittaamattomia annoksia. Se painottaa energiaa ja proteiinia, suojaa rasvan saantia eikä pienennä treenin ympärille merkittyjä annoksia.</p>`;
  openEditor("Tasaa makrot",html,()=>{
    if (!changes.length) return;
    for (const r of changes) entry(day,r.id).qty = r.next;
    state.days[date] = day;
    notify("Päivän annokset päivitetty.");
  });
  $("#cancel").textContent = "Peruuta";
  $("#saveEdit").hidden = !changes.length;
  $("#saveEdit").textContent = "Hyväksy";
}
document.addEventListener("input",event=>{
  const input = event.target, a = input.dataset;
  if (!draftPlan) return;
  const {base} = draftPlan;
  if (input.id==="planName") base.name = input.value;
  if (a.mealname) base.meals[+a.mealname].name = input.value;
  if (a.protect) base.meals[+a.protect].protect = input.checked;
  if (a.goal) base.goals[+a.goal] = input.value==="" ? null : number(input,0,+a.goal?5000:30000)??input.value;
  if (input.id==="planType") {
    base.train = input.checked;
    render();
  }
});
document.addEventListener("change",event=>{
  const key = event.target.dataset.template;
  if (!key) return;
  if (event.target.value) applyPlan(key,event.target.value);
  render();
});
document.addEventListener("click",event=>{
  const b = event.target.closest("button");
  if (!b) return;
  const a = b.dataset;
  if (a.week) return setDate(+a.week?shift(date,+a.week):dayKey());
  if (a.jump) {
    date = a.jump;
    lastMeal = null;
    expanded.clear();
    return go("diary");
  }
  if (a.shopmode || b.id==="weekShop") {
    shopWeek = b.id==="weekShop" || a.shopmode==="week";
    return go("shop");
  }
  if (b.id==="copyWeek") return nextWeek();
  if (b.id==="copyDay") return copyDialog();
  if (a.copymeal) return copyDialog(+a.copymeal);
  if (b.id==="balance") return balanceDialog();
  if (a.apply) {
    if (applyPlan(date,a.apply)) go("diary");
    return;
  }
  if (a.plan || a.clone || b.id==="newPlan") return startPlan(a.plan||a.clone,!!a.clone);
  if (!draftPlan) return;
  const {base,id} = draftPlan;
  if (b.id==="savePlan") return savePlan();
  if (b.id==="deletePlan") {
    if (!confirm("Poistetaanko pohja? Tallennetut päivät säilyvät.")) return;
    delete state.templates[id];
    draftPlan = null;
    save();
    return go("plans");
  }
  if (a.planadd) return editPortion(+a.planadd,null,"plan");
  if (a.item) {
    const [i,j] = a.item.split(":").map(Number);
    return editPortion(i,{...base.meals[i].items[j],index:j},"plan");
  }
  if (b.id==="newMeal") {
    base.meals.push({name:"Uusi ateria",icon:"dish",protect:false,items:[]});
    render();
    const last = $(`[data-mealname="${base.meals.length-1}"]`);
    last.focus();
    last.select();
  }
  const path = a.up||a.down||a.drop;
  if (!path) return;
  const [i,j] = path.split(":").map(Number);
  const list = j===undefined?base.meals:base.meals[i].items;
  const index = j??i;
  if (a.drop) {
    if (!confirm("Poistetaanko pohjasta?")) return;
    list.splice(index,1);
  } else list.splice(index+(a.up?-1:1),0,list.splice(index,1)[0]);
  render();
});
