"use strict";

function escapeText(text) {
  return text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
function productList() {
  return `<section class="card"><h3>Omat ruoat</h3>
    <p class="hint">Muutokset koskevat ruokaluetteloa. Vanhat kirjaukset säilyttävät nimensä ja ravintoarvonsa.</p>
    ${Object.entries(state.products).map(([id,p])=>`<div class="line log">
      <div class="grow"><b>${escapeText(p[0])}</b><small>${fmt(p[1],2)} kcal / 100 g</small><small>${productCode(id)}</small></div>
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
  dialog.stopScanner?.();
  dialog.innerHTML = `<form><div class="line spread"><h2 id="editTitle">${title}</h2>
    <button type="button" class="soft" id="cancel">Peru</button></div>
    ${body}<p id="editWarning" role="alert"></p>
    <button type="submit" class="btn" id="saveEdit">Tallenna</button>
    ${onRemove?`<button type="button" class="btn alt" id="remove">${removeLabel}</button>`:""}</form>`;
  const close = ()=>{
    dialog.stopScanner?.();
    dialog.close();
    save();
    render();
  };
  $("#cancel").onclick = ()=>{
    dialog.stopScanner?.();
    dialog.close();
  };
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
  const codeField = `<label>Viivakoodi (valinnainen)<input inputmode="numeric" maxlength="20" id="productCode" value="${productCode(id)}"></label>`;
  openEditor(product?"Muokkaa omaa ruokaa":"Uusi oma ruoka",productFields(product)+codeField,()=>{
    const values = readProduct();
    if (!values) return productError;
    const key = product?id:uid("own");
    const error = linkProduct(key,$("#productCode").value);
    if (error) return error;
    state.products[key] = values;
  },product?()=>{
    delete state.barcodes[productCode(id)];
    delete state.products[id];
  }:null,"Poista ruokaluettelosta");
}
function storedFood({food,qty,snapshot,recipe}) {
  const item = {food,qty};
  if (snapshot) item.snapshot = [...snapshot];
  if (recipe) item.recipe = copy(recipe);
  return item;
}
function amountLabel(row) {
  return `${fmt(row.qty,2)} ${pieces[row.food]?"kpl":"g"}`;
}
function mealOptions(day,selected) {
  return [...day.base.meals,{name:"Muut syömiset"}].map((m,i)=>
    `<option value="${i}" ${i===Math.min(selected,day.base.meals.length)?"selected":""}>${escapeText(m.name)}</option>`).join("");
}
function favorite(id) {
  return state.favorites.includes(id);
}
function toggleFavorite(id) {
  state.favorites = favorite(id)?state.favorites.filter(f=>f!==id):[id,...state.favorites];
  save();
}
function star(id) {
  return `<button type="button" class="star" data-star="${id}" aria-pressed="${favorite(id)}" aria-label="Suosikki">${favorite(id)?"★":"☆"}</button>`;
}
function remember(item) {
  state.recent = [{food:item.food,qty:item.qty},...state.recent.filter(r=>r.food!==item.food)].slice(0,15);
}
let lastMeal = null;
function quickEntry(index) {
  const day = current(), previous = day.quick?.[index];
  openEditor("Pikakirjaus",`<p class="hint">${dateLabel(date)} · Vain syötyihin. Jätä energia tyhjäksi, jos lasket sen makroista (4 / 4 / 9 kcal/g).</p>
    <label>Nimi (valinnainen)<input id="quickName" maxlength="80" placeholder="Pikakirjaus" value="${escapeText(previous?.name??"")}"></label>
    <div class="pair">${labels.map((l,i)=>`<label>${l}<input id="quick${i}" inputmode="decimal" value="${decimal(previous?.values[i])}"></label>`).join("")}</div>
    <p id="quickPreview" class="mint"></p>`,()=>{
    const item = read();
    if (!item) return "Anna positiivinen energiamäärä tai makroja. Enintään 30 000 kcal ja 5 000 g / makro.";
    day.quick ??= [];
    day.quick[index??day.quick.length] = item;
    state.days[date] = day;
    notify(`Kirjattu ${fmt(quickValues(item)[0])} kcal päivälle ${shortDate(date)}.`);
  },previous?()=>day.quick.splice(index,1):null,"Poista pikakirjaus");
  function read() {
    const values = labels.map((_,i)=>{
      const input = $(`#quick${i}`);
      return input.value===""?null:number(input,0,i?5000:30000)??NaN;
    });
    const item = {name:$("#quickName").value.trim()||"Pikakirjaus",values};
    const kcal = quickValues(item)[0];
    return !values.some(Number.isNaN) && kcal>=0.01 && kcal<=30000?item:null;
  }
  function preview() {
    const item = read();
    $("#quickPreview").textContent = item?`Syötyihin: ${summary(quickValues(item))}`:"Anna kalorit ja/tai makrot.";
  }
  $("#editor form").oninput = preview;
  preview();
  $("#quick0").focus();
}
function editPortion(meal,row,mode="day",initial) {
  const day = current(), daily = mode==="day", ingredient = mode==="ingredient";
  const rice = daily ? day.rice : factor(state,"rice");
  const choices = [...Object.keys(foods),...Object.keys(state.products),...ingredient?[]:Object.keys(state.recipes)];
  const title = id=>foods[id]?.[0]??state.products[id]?.[0]??state.recipes[id].name;
  function choice(id) {
    const recipe = state.recipes[id];
    const qty = state.recent.find(r=>r.food===id)?.qty ?? (recipe?recipe.mass/recipe.servings:pieces[id]?1:100);
    return storedFood({food:id,qty,snapshot:state.products[id],recipe});
  }
  const html = `${daily && !row?`<div class="line destination"><b>${shortDate(date)}</b><select class="grow" id="destination" aria-label="Ateria">${mealOptions(day,meal)}</select></div>`:
    `<p class="hint">${ingredient?"Reseptin ainesosa":daily?shortDate(date)+" · "+escapeText(mealName(day,meal)):"Pohja · "+escapeText(draftPlan.base.meals[meal].name)}</p>`}
    ${scannerPanel()}
    <div id="searchPanel">
      ${daily && !row?`<button type="button" id="addQuick" class="soft">Pikakirjaus · kcal / makrot</button>`:""}
      <div class="line"><input id="foodSearch" class="grow" aria-label="Hae ruokaa" placeholder="Hae nimellä" type="search" autocomplete="off">
      <button type="button" id="barcode" class="soft"><span aria-hidden="true"></span>Viivakoodi</button></div>
      <div id="results"></div>
      <button type="button" class="mint" id="createFood">+ Luo oma ruoka</button></div>
    <div id="selection" hidden>
      <div class="line"><b id="picked" class="grow"></b><span id="pickedStar"></span><button type="button" id="pickAgain" class="soft">Vaihda</button></div>
      <div id="codeInfo" hidden><p id="codeMessage" class="hint"></p><small>${attribution}</small></div>
      ${productFields()}
      <div class="line"><label class="grow"><span id="amountLabel">Määrä (g)</span><input inputmode="decimal" id="editQty"></label>
        <label class="grow" id="unitBox">Yksikkö<select id="unit"></select></label></div>
      <p id="previewValues" class="mint"></p>
      ${daily?`<label class="option"><input type="checkbox" id="eaten" ${row&&!row.done?"":"checked"}>Merkitse syödyksi</label>`:""}
    </div>`;
  let selected = row?storedFood(row):initial?choice(initial):null;
  let barcode = "", linkedId = null;
  if (initial && selected.recipe) selected.qty = selected.recipe.mass/selected.recipe.servings;
  function getItem() {
    if (!selected) return null;
    const item = {...selected};
    if (item.food==="new") item.snapshot = readProduct();
    const n = number($("#editQty"),0,pieces[item.food]?100:10000);
    const unit = $("#unit").value;
    item.qty = unit==="serving" ? n*item.recipe.mass/item.recipe.servings : n;
    if (ingredient) {
      item.raw = unit==="raw";
      item.ratio = row?.food===item.food?row.ratio:factor(state,item.food)??1;
    }
    return item;
  }
  const editorTitle = row?"Muokkaa":ingredient?"Lisää ainesosa":"Lisää ruoka";
  openEditor(editorTitle,html,()=>{
    const item = getItem();
    if (!item) return "Valitse ruoka.";
    if (item.food==="new" && !item.snapshot) return productError;
    if (!item.qty || item.qty>10000) return "Anna positiivinen määrä (enintään 100 kpl tai 10 000 g).";
    if (item.food==="new") {
      item.food = linkedId??uid("own");
      if (barcode) {
        const error = linkProduct(item.food,barcode);
        if (error) return error;
      }
      state.products[item.food] = [...item.snapshot];
    }
    if (!daily) {
      const list = ingredient?draftRecipe.recipe.items:draftPlan.base.meals[meal].items;
      if (row) list[row.index] = item;
      else list.push(item);
      return;
    }
    const dest = row ? meal : +$("#destination").value;
    item.done = $("#eaten").checked;
    if (!row || row.id.startsWith("extra-")) item.meal = dest;
    day.entries[row?.id??uid("extra")] = item;
    state.days[date] = day;
    remember(item);
    lastMeal = dest;
    if (view==="diary") expanded.add(dest);
    notify(`${shortDate(date)} ${mealName(day,dest)} · ${amountLabel(item)} tallennettu`);
  },row?()=>{
    if (ingredient) draftRecipe.recipe.items.splice(row.index,1);
    else if (!daily) draftPlan.base.meals[meal].items.splice(row.index,1);
    else {
      if (row.id.startsWith("extra-")) delete day.entries[row.id];
      else day.entries[row.id] = {removed:true,done:false};
      state.days[date] = day;
    }
  }:null,daily?"Poista kirjaus":"Poista ruoka");
  function search() {
    const term = $("#foodSearch").value.trim().toLocaleLowerCase("fi");
    const matched = choices.filter(id=>title(id).toLocaleLowerCase("fi").includes(term));
    const recent = state.recent.map(r=>r.food).filter(id=>matched.includes(id));
    const favorites = matched.filter(favorite);
    const rest = matched.filter(id=>!favorite(id)&&!recent.includes(id)).sort((a,b)=>title(a).localeCompare(title(b),"fi"));
    function group(label,ids) {
      if (!ids.length) return "";
      return `<div class="caps">${label}</div>`+ids.map(id=>{
        const item = choice(id);
        return `<div class="line result">${star(id)}<button type="button" class="grow textleft" data-pick="${id}">${escapeText(title(id))}
          <small>${item.recipe?"Resepti · ":""}${amountLabel(item)} · ${fmt(itemRow(item,rice).values[0])} kcal</small></button>
          ${daily&&!row?`<button type="button" class="soft" aria-label="Kirjaa ${escapeText(title(id))} heti" data-instant="${id}">＋</button>`:""}</div>`;
      }).join("");
    }
    $("#results").innerHTML = group("Suosikit",favorites)+group("Viimeksi käytetyt",recent.filter(id=>!favorite(id)))+
      group(term?"Tulokset":"Kaikki ruoat",rest) || "<p>Ei osumia.</p>";
  }
  function preview() {
    const item = getItem();
    $("#editWarning").textContent = "";
    const valid = item?.qty && (item.food!=="new" || item.snapshot);
    const details = valid && (ingredient?ingredientRow(item):itemRow(item,rice));
    $("#previewValues").textContent = valid ? `${item.recipe?amountLabel(item)+" · ":""}${foodStats(details)}` : "";
  }
  function show() {
    $("#searchPanel").hidden = !!selected;
    $("#codeInfo").hidden = !barcode;
    $("#saveEdit").textContent = barcode && daily?"Tallenna tuote ja kirjaus":"Tallenna";
    $("#selection").hidden = $("#saveEdit").hidden = !selected;
    if ($("#remove")) $("#remove").hidden = !selected;
    $("#editWarning").textContent = "";
    $("#editor").scrollTop = 0;
    if (!selected) {
      search();
      return;
    }
    const {food,recipe,snapshot,qty} = selected;
    $("#productFields").hidden = food!=="new";
    $("#picked").textContent = barcode || (food==="new"?"Uusi oma ruoka":snapshot?.[0]??recipe?.name??title(food));
    $("#pickedStar").innerHTML = choices.includes(food)?star(food):"";
    const convertible = ingredient && yields[food];
    $("#unitBox").hidden = !recipe && !convertible;
    $("#unit").innerHTML = recipe?`<option value="g">Grammaa</option><option value="serving">Annosta</option>`:
      convertible?`<option value="g">Kypsä (g)</option><option value="raw">${food==="rice"?"Kuiva":"Raaka"} (g)</option>`:"";
    $("#amountLabel").textContent = recipe||convertible?"Määrä":pieces[food]?"Määrä (kpl)":"Määrä (g)";
    const servings = recipe && qty*recipe.servings/recipe.mass;
    const useServings = recipe && Math.abs(servings-Math.round(servings*100)/100)<1e-7;
    if (useServings) $("#unit").value = "serving";
    if (row?.raw && food===row.food) $("#unit").value = "raw";
    $("#editQty").value = String(Math.round((useServings?servings:qty)*100)/100).replace(".",",");
    preview();
  }
  function fillProduct(values) {
    $("#productName").value = values[0]??"";
    for (let i=0;i<4;i++) $(`#nutrient${i}`).value = String(values[i+1]??"").replace(".",",");
  }
  attachScanner((code,id,values,message)=>{
    barcode = code;
    linkedId = id;
    selected = {food:"new",qty:state.recent.find(r=>r.food===id)?.qty||100};
    fillProduct(values);
    $("#codeMessage").textContent = message+" Tallennus päivittää myös omat ruoat.";
    show();
  });
  $("#foodSearch").oninput = search;
  $("#foodSearch").onkeydown = e=>{if (e.key==="Enter") {e.preventDefault();$("#results [data-pick]")?.click();}};
  $("#editor form").oninput = preview;
  $("#editor form").onclick = event=>{
    const button = event.target.closest("button");
    if (!button) return;
    const {pick,star:id,instant} = button.dataset;
    if (button.id==="addQuick") {
      $("#editor").close();
      quickEntry();
    } else if (id) {
      toggleFavorite(id);
      if (selected) $("#pickedStar").innerHTML = star(id);
      else search();
    } else if (pick || instant) {
      selected = choice(pick||instant);
      show();
      if (instant) $("#saveEdit").click();
    } else if (button.id==="createFood") {
      selected = {food:"new",qty:100};
      fillProduct([]);
      show();
      $("#productName").focus();
    } else if (button.id==="pickAgain") {
      selected = null;
      barcode = "";
      linkedId = null;
      $("#foodSearch").value = "";
      show();
    }
  };
  show();
}
document.addEventListener("click",event=>{
  const quick = event.target.closest("[data-quick]");
  if (quick) return quickEntry(+quick.dataset.quick);
  if (!event.target.closest("#quick")) return;
  if (draftPlan || draftRecipe) return notify("Tallenna tai sulje muokkaus ennen päiväkirjaan lisäämistä.");
  const day = current();
  const next = portions(day).find(r=>!r.done)?.meal;
  editPortion(lastMeal??next??day.base.meals.length);
});
