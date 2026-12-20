"use strict";

let draftRecipe = null;
function recipes() {
  return `<div class="line spread heading"><h2>Reseptit</h2><button class="soft" id="newRecipe">+ Uusi resepti</button></div>
    <p class="hint">Lisää resepti valitulle päivälle annoksina tai grammoina. Ainesosat siirtyvät kauppalistaan. Tallennetut kirjaukset säilyvät, vaikka resepti muuttuu.</p>
    ${Object.entries(state.recipes).map(([id,r])=>`<section class="card">
      <div class="line spread"><h3 class="grow">${escapeText(r.name)}</h3>${star(id)}</div>
      <small>${fmt(r.mass)} g · ${r.servings} annosta</small>
      <p>Annos ${fmt(r.mass/r.servings,1)} g</p><small>${summary(recipeValues(r).serving)}</small>
      <div class="pair"><button class="btn alt" data-recipe="${id}">Muokkaa</button>
        <button class="btn" data-logrecipe="${id}">+ Kirjaa ${shortDate(date)}</button></div></section>`).join("")}
    <button class="btn alt" data-view="prep">Erävalmistus ja kertoimet</button>`;
}
function recipeStats(r) {
  if (!r.items.length) return `<p class="hint">Lisää ensimmäinen ainesosa.</p>`;
  const total = sum(r.items.map(ingredientRow));
  const line = (title,values)=>`<p>${title}<small>${summary(values)}</small></p>`;
  if (!validBatch(r)) return line("Koko erä",total)+`<small>Anna valmiin erän paino ja annosmäärä.</small>`;
  const values = recipeValues(r);
  return line("Koko erä",values.total)+line("100 g",values.per100)+line(`Annos · ${fmt(r.mass/r.servings,2)} g`,values.serving);
}
function validBatch(r) {
  return Number.isFinite(r.mass) && r.mass>=1 && r.mass<=100000 &&
    Number.isInteger(r.servings) && r.servings>=1 && r.servings<=1000;
}
function recipeEditor() {
  const {id,recipe:r} = draftRecipe;
  return `<div class="line spread heading"><h2>Resepti</h2><button class="soft" data-view="recipes">Peru</button></div>
    <section class="card"><label>Reseptin nimi<input maxlength="80" id="recipeName" value="${escapeText(r.name)}"></label>
      <div class="pair measurements">
        <label>Valmis erä (g)<input inputmode="decimal" id="mass" value="${escapeText(String(r.mass))}"></label>
        <label>Annoksia<input inputmode="numeric" id="servings" value="${escapeText(String(r.servings))}"></label>
      </div><div id="recipeStats">${recipeStats(r)}</div></section>
    <section class="card"><h3>Ainesosat</h3>
      ${r.items.map((item,i)=>{
        const row = ingredientRow(item);
        const conversion = yields[item.food]?` · ${fmt(row.qty/item.ratio,2)} g ${item.food==="rice"?"kuivaa":"raakaa"} → ${fmt(row.qty,2)} g kypsää`:"";
        return `<button class="log textleft ingredient" data-part="${i}">${escapeText(row.name)} · ${amountLabel(item)}${item.raw?" (ennen kypsennystä)":""}
          <small>${fmt(row.values[0])} kcal${conversion}</small></button>`;
      }).join("")}
      <button class="btn alt" id="addPart">+ Lisää ainesosa</button>
      <p class="hint">Valitse ainesosa muokataksesi sitä. Riisin, lihan ja kalan kerroin tallentuu lisäyshetkellä.</p>
    </section>
    ${state.recipes[id]?`<button class="btn alt" id="deleteRecipe">Poista resepti</button>`:""}
    <button class="btn sticky" id="saveRecipe">Tallenna resepti</button>`;
}
document.addEventListener("input",event=>{
  const field = event.target;
  if (!draftRecipe || !["recipeName","mass","servings"].includes(field.id)) return;
  const r = draftRecipe.recipe;
  if (field.id==="recipeName") r.name = field.value;
  else r[field.id] = number(field,1,100000)??field.value;
  $("#recipeStats").innerHTML = recipeStats(r);
});
document.addEventListener("click",event=>{
  const button = event.target.closest("button");
  if (!button) return;
  const a = button.dataset;
  if (a.star && !button.closest("dialog")) {
    toggleFavorite(a.star);
    render();
    return;
  }
  if (a.logrecipe) return editPortion(current().base.meals.length,null,"day",a.logrecipe);
  if (a.recipe || button.id==="newRecipe") {
    draftRecipe = {id:a.recipe??uid("recipe"),recipe:a.recipe?copy(state.recipes[a.recipe]):{name:"",mass:"",servings:1,items:[]}};
    view = "recipeEdit";
    render();
    window.scrollTo(0,0);
    return;
  }
  if (!draftRecipe) return;
  const {id,recipe:r} = draftRecipe;
  if (button.id==="addPart") return editPortion(null,null,"ingredient");
  if (a.part) return editPortion(null,{...r.items[+a.part],index:+a.part},"ingredient");
  if (button.id==="saveRecipe") {
    if (!r.name.trim() || !r.items.length || !validBatch(r))
      return notify("Tarkista nimi, ainesosat, eräpaino (1–100 000 g) ja kokonaiset annokset (1–1 000).");
    state.recipes[id] = r;
  } else if (button.id==="deleteRecipe") {
    if (!confirm("Poistetaanko resepti? Päiväkirjan ja pohjien annokset säilyvät.")) return;
    delete state.recipes[id];
  } else return;
  draftRecipe = null;
  save();
  go("recipes");
});
