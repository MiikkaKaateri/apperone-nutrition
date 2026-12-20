"use strict";

function escapeText(text) {
  return text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
function productList() {
  return `<section class="card"><h3>Omat ruoat</h3>
    <p class="hint">Muutokset koskevat ruokaluetteloa. Vanhat kirjaukset säilyttävät nimensä ja ravintoarvonsa.</p>
    ${Object.entries(state.products).map(([id,p])=>`<div class="line log">
      <div class="grow"><b>${escapeText(p[0])}</b><small>${fmt(p[1],2)} kcal / 100 g</small></div>
      <button class="soft" data-product="${id}">Muokkaa</button></div>`).join("")}
    <button class="btn alt" data-product="new">+ Luo oma ruoka</button></section>`;
}
function productFields(product) {
  return `<div id="productFields">
    <label>Ruoan nimi<input id="productName" maxlength="80" value="${escapeText(product?.[0]??"")}"></label>
    <p class="hint">Ravintoarvot 100 grammaa kohti</p>
    <div class="pair">${["Energia (kcal)","Proteiini (g)","Hiilihydraatit (g)","Rasva (g)"].map((label,i)=>
      `<label>${label}<input inputmode="decimal" id="nutrient${i}" value="${String(product?.[i+1]??"").replace(".",",")}"></label>`).join("")}</div>
    </div>`;
}
function readProduct() {
  const name = $("#productName").value.trim();
  const values = [0,1,2,3].map(i=>number($(`#nutrient${i}`),0,i?100:1000));
  return name && !values.includes(null) ? [name,...values] : null;
}
function openEditor(title,body,onSave,onRemove,removeLabel) {
  const dialog = $("#editor");
  dialog.innerHTML = `<form><div class="line spread"><h2 id="editTitle">${title}</h2>
    <button type="button" class="soft" id="cancel">Peru</button></div>
    ${body}<p id="editWarning" role="alert"></p>
    <button type="submit" class="btn" id="saveEdit">Tallenna</button>
    ${onRemove?`<button type="button" class="btn alt" id="remove">${removeLabel}</button>`:""}</form>`;
  const close = ()=>{
    dialog.close();
    save();
    render();
  };
  $("#cancel").onclick = ()=>dialog.close();
  $("#editor form").onsubmit = event=>{
    event.preventDefault();
    const error = onSave();
    if (error) $("#editWarning").textContent = error;
    else close();
  };
  if (onRemove) $("#remove").onclick = ()=>{
    if (!confirm(`${removeLabel}?`)) return;
    onRemove();
    close();
  };
  dialog.showModal();
  dialog.scrollTop = 0;
}
const productError = "Anna nimi, energia (0–1 000 kcal) ja kaikki makrot (0–100 g) enintään kahdella desimaalilla.";
function editProduct(id) {
  const product = state.products[id];
  openEditor(product?"Muokkaa omaa ruokaa":"Uusi oma ruoka",productFields(product),()=>{
    const values = readProduct();
    if (!values) return productError;
    state.products[product?id:`own-${crypto.randomUUID()}`] = values;
  },product?()=>delete state.products[id]:null,"Poista ruokaluettelosta");
}
function editPortion(meal,row) {
  const day = current();
  const own = Object.entries(state.products);
  const options = entries=>entries.map(([id,p])=>`<option value="${id}">${escapeText(p[0])}</option>`).join("");
  const html = `<p class="hint">${shortDate(date)} · ${meals[meal]?.[0]??"Muut syömiset"} · vain tämä päivä</p>
    <label>Ruoka<select id="choice">
      ${row?.snapshot?`<option value="original">${escapeText(row.name)} (kirjattu)</option>`:""}
      <option value="">Valitse ruoka</option><option value="new">＋ Luo oma ruoka</option>
      ${own.length?`<optgroup label="Omat ruoat">${options(own)}</optgroup>`:""}
      <optgroup label="Valmiit ruoat">${options(Object.entries(foods).sort((a,b)=>a[1][0].localeCompare(b[1][0],"fi")))}</optgroup>
    </select></label>
    <button type="button" class="mint" id="createFood">+ Luo oma ruoka</button>
    ${productFields()}
    <label><span id="amountLabel">Määrä (g)</span><input inputmode="decimal" id="editQty" value="${String(row?.qty??100).replace(".",",")}"></label>
    <label class="option"><input type="checkbox" id="eaten" ${row&&!row.done?"":"checked"}>Merkitse syödyksi</label>
    <p id="previewValues" class="hint"></p>`;
  function selection() {
    const choice = $("#choice").value;
    const food = choice==="original" ? row.food : choice;
    const snapshot = choice==="original" ? row.snapshot : choice==="new" ? readProduct() : state.products[choice];
    const qty = number($("#editQty"),0,pieces[food]?100:10000);
    return {food,snapshot,qty};
  }
  openEditor(row?"Muokkaa kirjausta":"Lisää ruoka",html,()=>{
    const {food,snapshot,qty} = selection();
    if (!food) return "Valitse ruoka tai luo uusi.";
    if (food==="new" && !snapshot) return productError;
    if (qty===null || !qty) return pieces[food]?"Anna määrä (0,01–100 kpl).":"Anna määrä (0,01–10 000 g).";
    const item = {food,qty,done:$("#eaten").checked};
    if (food==="new") {
      item.food = `own-${crypto.randomUUID()}`;
      state.products[item.food] = snapshot;
    }
    // Oma tuote voi myöhemmin muuttua tai poistua. Kirjaus säilyttää sen alkuperäiset arvot.
    if (snapshot) item.snapshot = [...snapshot];
    if (!row || row.id.startsWith("extra-")) item.meal = meal;
    day.entries[row?.id??`extra-${crypto.randomUUID()}`] = item;
    state.days[date] = day;
    expanded.add(meal);
  },row?()=>{
    if (row.id.startsWith("extra-")) delete day.entries[row.id];
    else day.entries[row.id] = {removed:true,done:false};
    state.days[date] = day;
  }:null,"Poista kirjaus");
  const choice = $("#choice");
  choice.value = row?.snapshot?"original":row?.food??"";
  function preview() {
    const {food,qty,snapshot} = selection();
    $("#productFields").hidden = food!=="new";
    $("#createFood").hidden = food==="new";
    $("#amountLabel").textContent = pieces[food]?"Määrä (kpl)":"Määrä (g)";
    $("#previewValues").textContent = food && qty && (food!=="new" || snapshot)
      ? foodStats(portion(food,qty,day.rice,snapshot)) : "";
    $("#editWarning").textContent = "";
  }
  let prior = choice.value;
  choice.onchange = ()=>{
    const qty = number($("#editQty"),0,10000);
    if (pieces[choice.value]!==pieces[prior] && qty!==null) {
      const grams = qty*(pieces[prior]||1);
      $("#editQty").value = !prior && pieces[choice.value] ? 1 :
        String(Math.round(grams/(pieces[choice.value]||1)*100)/100).replace(".",",");
    }
    prior = choice.value;
    preview();
  };
  $("#createFood").onclick = ()=>{
    choice.value = "new";
    choice.onchange();
    $("#productName").focus();
  };
  $("#editor form").oninput = preview;
  preview();
}
