"use strict";

// Ravintoarvot 100 grammaa kohti: kcal, proteiini, hiilihydraatti, rasva.
const foods = {
  egg: ["Kananmuna",145,12.5,0.6,10],
  yogurt: ["Kreikkalainen jogurtti 0 %",62,12,3.5,0],
  muesli: ["Mysli",354,10.3,65,3.4],
  orange: ["Appelsiini",45,0.9,9,0.2],
  chicken: ["Kananrinta",126,27.2,0,1.9],
  salmon: ["Lohi",206,22,0,12.4],
  rice: ["Basmatiriisi",355,7.5,79,0.7],
  potato: ["Keitetty peruna",76,1.9,15.5,0.1],
  cottage: ["Raejuusto",80,13,2,1.5],
  oil: ["Oliiviöljy",900,0,0,100],
  veg: ["Kasvikset",35,2,5,0.3],
  whey: ["Gold Standard Whey",377,79.7,6,4],
  banana: ["Banaani",89,1.1,19,0.3],
  cakes: ["Riisikakut",379,8,80,2.5],
  honey: ["Hunaja",315,0.3,78,0],
  beef: ["Naudan jauheliha 7 %",152,20.7,0,7.7],
  beef10: ["Naudan jauheliha 10 %",176,21,0,10.2],
  avocado: ["Avokado",180,2,1.8,17.5],
  cereal: ["Weetabix Minis Chocolate",386,10,70,5.1],
  nuts: ["Cashewpähkinät",590,18,27,45]
};
const pieces = {egg:50, cakes:7.75};
const yields = {rice:2.8, chicken:0.75, beef:0.75, beef10:0.75, salmon:0.8};
const meals = [
  ["Aamupala","sunrise", [["egg",2],["yogurt",200],["muesli",80],["orange",150]]],
  ["Lounas","sun", [["chicken",100],["rice",280,210],["cottage",100],["oil",10],["veg",150]]],
  ["Välipala","bolt", [["whey",30],["banana",120],["cakes",4,0],["honey",20,0]]],
  ["Päivällinen","dish", [["beef",100],["rice",280,210],["cottage",100],["avocado",100],["oil",10],["veg",150]]],
  ["Iltapala","moon", [["yogurt",250],["cereal",80],["nuts",30]]]
];
const swaps = {
  yogurt:["cottage"], cottage:["yogurt"], chicken:["salmon"], rice:["potato"],
  beef:["beef10","chicken","salmon"], whey:["cottage"], cakes:["cereal"], cereal:["cakes"]
};
const copy = value=>structuredClone(value);
const uid = prefix=>`${prefix}-${crypto.randomUUID()}`;
function preset(train) {
  return {name:train?"Treenipäivä":"Lepopäivä",train,goals:[null,null,null,null],
    meals:meals.map(([name,icon,rows],i)=>({name,icon,protect:train && i===2,
      items:rows.map(([food,qty,rest=qty])=>({food,qty:train?qty:rest})).filter(item=>item.qty)}))};
}

function freshState() {
  return {version:5, days:{}, goal:null, products:{}, batches:{}, shop:{train:4,rest:3,checked:[]},
    preferences:defaultPreferences(),
    barcodes:{},pace:null,checkIn:null,
    templates:{train:preset(true),rest:preset(false)},recipes:{},favorites:[],recent:[],weekChecks:{}};
}
function factor(state, food) {
  const batch = state.batches[food];
  return batch ? batch.cooked / batch.raw : yields[food];
}
function newDay(state, template="train") {
  return {template,base:copy(state.templates[template]),rice:factor(state,"rice"),weight:null,entries:{}};
}
function portion(food,qty,rice,snapshot) {
  const [name,...per100] = snapshot ?? foods[food];
  const grams = qty * (pieces[food] || 1);
  const values = per100.map(n => n * grams / 100 / (food==="rice" ? rice : 1));
  return {food,name,qty,grams,values,snapshot};
}
function ingredientRow(item) {
  const {food,qty,ratio=1,raw,snapshot} = item;
  const cooked = raw ? qty*ratio : qty;
  return {...portion(food,cooked,ratio,snapshot),ratio};
}
function recipeValues(recipe) {
  const total = sum(recipe.items.map(ingredientRow));
  return {total,per100:total.map(n=>n*100/recipe.mass),serving:total.map(n=>n/recipe.servings)};
}
function itemRow(item,rice) {
  const {food,qty,snapshot,recipe} = item;
  if (!recipe) return portion(food,qty,rice,snapshot);
  const values = recipeValues(recipe).total.map(n=>n*qty/recipe.mass);
  return {food,qty,grams:qty,recipe,name:recipe.name,values};
}
function portions(day) {
  const rows = [];
  day.base.meals.forEach((group,meal)=>group.items.forEach((base,i)=>{
    const id = `${meal}-${i}`, change = day.entries[id];
    if (change?.removed) return;
    const item = change?.food ? change : base;
    const options = [base.food,...(swaps[base.food]||[])];
    rows.push({id,meal,options,done:change?.done??false,
      ...itemRow({...item,qty:change?.qty??base.qty},day.rice)});
  }));
  for (const [id,e] of Object.entries(day.entries)) {
    if (id.startsWith("extra-")) rows.push({id,meal:e.meal,done:e.done,...itemRow(e,day.rice)});
  }
  return rows;
}
function sum(rows) {
  return [0,1,2,3].map(i => rows.reduce((n,row) => n + row.values[i],0));
}
function totals(day) {
  const rows = portions(day);
  const plan = sum(portions({...day,entries:{}}));
  const target = day.override?.goals ?? plan.map((n,i)=>day.base.goals[i]??n);
  const extras = (day.quick??[]).map(q=>({values:quickValues(q)}));
  return {plan,target,eaten:sum([...rows.filter(r => r.done),...extras]),
    projected:sum([...rows,...extras]),
    menu:sum(rows), complete:rows.some(r=>r.qty>0) && rows.every(r => r.done)};
}
function dayKey(d=new Date()) {
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
function shift(key,n) {
  const d = new Date(key+"T12:00:00");
  d.setDate(d.getDate()+n);
  return dayKey(d);
}
function weekDates(key) {
  const monday = shift(key,-((new Date(key+"T12:00:00").getDay()+6)%7));
  return Array.from({length:7},(_,i)=>shift(monday,i));
}
function copyDay(source,target) {
  const day = copy(source);
  day.weight = target?.weight ?? null;
  delete day.quick;
  delete day.override;
  delete day.budgetLocked;
  preserveDayTargets(day,target);
  for (const e of Object.values(day.entries)) e.done = false;
  return day;
}
function shopping(state,selected,dates) {
  const list = {};
  function add(row,count,ratio) {
    if (!row.qty) return;
    const item = list[row.food] ??= {food:row.food,name:row.name,qty:0,raw:yields[row.food]?0:null};
    item.qty += count*row.qty;
    if (item.raw!==null) item.raw += count*row.qty/(ratio??factor(state,row.food));
  }
  const orders = dates ? dates.map(key=>[state.days[key]??newDay(state),1]) :
    ["train","rest"].map(type=>[selected && selected.base.train===(type==="train") ? selected : newDay(state,type),state.shop[type]]);
  for (const [day,count] of orders) {
    if (!count) continue;
    for (const row of portions(day)) {
      if (!row.qty) continue;
      if (row.recipe) {
        for (const item of row.recipe.items) add(ingredientRow(item),count*row.qty/row.recipe.mass,item.ratio);
      } else add(row,count,row.food==="rice" ? day.rice : undefined);
    }
  }
  return Object.values(list);
}
// Rajattu haku käytännöllisiin annosaskeliin. Jo saavutettua proteiinia ja rasvaa
// ei lasketa tavoitteen alapuolelle, eikä treeniaterian annoksia pienennetä.
function balance(day) {
  const {target,projected:menu} = totals(day);
  const candidates = portions(day).filter(r=>!r.done && r.qty>0);
  const score = values=>values.reduce((sum,n,i)=>{
    const error = (n-target[i])/Math.max(target[i],[500,40,60,20][i]);
    return sum + error**2 * [5,2,1,1.5][i];
  },0);
  const amounts = new Map();
  let after = menu;
  for (let round=0;round<48;round++) {
    let best = score(after)-1e-8, next;
    for (const row of candidates) {
      const start = amounts.get(row.id)??row.qty;
      const step = pieces[row.food]?1:row.qty>=50?5:1;
      for (const sign of [-1,1]) {
        const qty = Math.round((start+sign*step)*100)/100;
        if (qty<row.qty*0.65 || qty>row.qty*1.35 || qty<=0 || qty>(pieces[row.food]?100:10000)) continue;
        if (day.base.train && day.base.meals[row.meal]?.protect && qty<row.qty) continue;
        const values = after.map((v,i)=>v+row.values[i]*(qty-start)/row.qty);
        if ([1,3].some(i=>values[i]+1e-6<Math.min(menu[i],target[i]))) continue;
        if (Math.abs(values[0]-target[0])>Math.abs(menu[0]-target[0])+5) continue;
        const cost = score(values);
        if (cost<best) {
          best = cost;
          next = {id:row.id,qty,values};
        }
      }
    }
    if (!next) break;
    amounts.set(next.id,next.qty);
    after = next.values;
  }
  const changes = candidates.filter(r=>amounts.has(r.id) && amounts.get(r.id)!==r.qty)
    .map(r=>({...r,next:amounts.get(r.id)}));
  return {target,before:menu,after,changes};
}
function mean(values) {
  return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
}
function history(state,end) {
  const series = Array.from({length:34},(_,i)=>{
    const key = shift(end,i-33), day = state.days[key];
    const totalsForDay = day && totals(day);
    return {key,weight:day?.weight ?? null,energy:totalsForDay?.complete ? totalsForDay.eaten[0] : null,
      plan:totalsForDay?.target[0] ?? null};
  });
  const points = series.slice(6).map((point,i)=>{
    const weights = series.slice(i,i+7).map(p=>p.weight).filter(w=>w!==null);
    return {...point,average:mean(weights),count:weights.length};
  });
  const weeks = [0,1,2,3].map(i=>{
    const week = points.slice(21-7*i,28-7*i);
    const complete = week.filter(p=>p.energy!==null);
    return {...week[6],start:week[0].key,days:complete.length,
      kcal:mean(complete.map(p=>p.energy)),goal:mean(complete.map(p=>p.plan))};
  });
  const [now,prev,older] = weeks;
  const reliable = weeks.slice(0,3).every(w=>w.count>=4);
  const delta = now.count>=4 && prev.count>=4 ? now.average-prev.average : null;
  let eta = null, suggestion = null;
  if (reliable && state.goal!==null) {
    const prior = prev.average-older.average;
    const rate = (now.average-older.average)/2;
    const remaining = state.goal-now.average;
    if (Math.abs(rate)>=0.05 && remaining/rate>0 && prior*delta>0) {
      eta = shift(end,Math.ceil(7*remaining/rate));
    }
    if (remaining<0 && weeks.slice(0,3).every(w=>w.days>=5)) {
      const losses = [delta,prior].map(d=>Math.round(-d*100)/100);
      if (losses.every(n=>n>0.6)) suggestion = "fast";
      else if (losses.every(n=>n<=0)) suggestion = "flat";
      else if (losses.every(n=>n>=0.2 && n<=0.4)) suggestion = "steady";
    }
  }
  return {points,weeks,delta,eta,suggestion};
}
function parseBackup(text) {
  const data = JSON.parse(text);
  const record = x => x && typeof x==="object" && !Array.isArray(x);
  const range = (x,min,max) => Number.isFinite(x) && x>=min && x<=max;
  const weight = x => x===null || range(x,1,999);
  const count = x => Number.isInteger(x) && range(x,0,365);
  const assert = ok => { if (!ok) throw new Error("Virheellinen Nutrition-varmuuskopio"); };
  const customId = id => typeof id==="string" && /^own-[a-f0-9-]{36}$/.test(id);
  const product = p => Array.isArray(p) && p.length===5 && typeof p[0]==="string"
    && p[0].trim().length>0 && p[0].length<=80 && range(p[1],0,1000) && p.slice(2).every(n=>range(n,0,100));
  if (data?.version===1) {
    data.version = 2;
    data.products = {};
  }
  const legacy = data?.version===2;
  assert([2,3,4,5].includes(data?.version) && weight(data.goal) && record(data.days) && record(data.batches) && record(data.products));
  if (legacy) {
    const defaults = freshState();
    data.version = 3;
    data.templates = defaults.templates;
    data.recipes = {};
    data.favorites = [];
    data.recent = [];
    data.weekChecks = {};
  }
  const recipeId = id=>typeof id==="string" && /^recipe-[a-f0-9-]{36}$/.test(id);
  const templateId = id=>typeof id==="string" && /^(train|rest|plan-[a-f0-9-]{36})$/.test(id);
  const known = id=>typeof id==="string" && (Object.hasOwn(foods,id) || customId(id) || recipeId(id));
  const name = s=>typeof s==="string" && s.trim() && s.length<=80;
  const quantity = (id,n)=>range(n,0,pieces[id]?100:10000);
  function checkItem(item,ingredient=false) {
    assert(record(item) && known(item.food) && quantity(item.food,item.qty));
    assert(customId(item.food)?product(item.snapshot):item.snapshot===undefined);
    if (ingredient) {
      assert(!recipeId(item.food) && item.qty>0 && typeof item.raw==="boolean"
        && (yields[item.food]?range(item.ratio,0.1,10):!item.raw && item.ratio===1));
    }
    if (recipeId(item.food)) checkRecipe(item.recipe);
    else assert(item.recipe===undefined);
  }
  function checkRecipe(r) {
    assert(record(r) && name(r.name) && range(r.mass,1,100000) && Number.isInteger(r.servings)
      && range(r.servings,1,1000) && Array.isArray(r.items) && r.items.length);
    for (const item of r.items) checkItem(item,true);
  }
  function checkTargets(config,base=false) {
    assert(record(config) && Array.isArray(config.goals) && config.goals.length===4
      && config.goals.every((g,i)=>(base && !config.rules && g===null) || range(g,0,i?5000:30000)));
    if (config.rules===undefined) return;
    assert(Array.isArray(config.rules) && config.rules.length===3 && config.goals[0]>0);
    for (const rule of config.rules) {
      assert(rule===null || (record(rule) && ["g","%","kg"].includes(rule.unit)
        && range(rule.amount,0,rule.unit==="%"?100:5000) && (rule.unit!=="kg" || range(rule.kg,1,999))));
    }
    const result = calculateMacros(config.goals,config.rules);
    assert(!result.error && result.goals.every((v,i)=>Math.abs(v-config.goals[i])<0.001));
  }
  function checkBase(base) {
    checkTargets(base,true);
    assert(name(base.name) && typeof base.train==="boolean"
      && Array.isArray(base.meals) && base.meals.length);
    for (const m of base.meals) {
      assert(record(m) && name(m.name) && ["sunrise","sun","bolt","dish","moon"].includes(m.icon)
        && typeof m.protect==="boolean" && Array.isArray(m.items));
      for (const item of m.items) checkItem(item);
    }
  }
  assert(record(data.templates) && data.templates.train?.train===true && data.templates.rest?.train===false
    && record(data.recipes) && Array.isArray(data.favorites) && data.favorites.every(known)
    && Array.isArray(data.recent) && data.recent.every(r=>record(r) && known(r.food) && quantity(r.food,r.qty)));
  for (const [id,b] of Object.entries(data.templates)) {
    assert(templateId(id));
    checkBase(b);
  }
  for (const [id,r] of Object.entries(data.recipes)) {
    assert(recipeId(id));
    checkRecipe(r);
  }
  for (const [id,p] of Object.entries(data.products)) assert(customId(id) && product(p));
  if (data.version===3) {
    data.version = 4;
    data.barcodes = {};
    data.pace = null;
    data.checkIn = null;
  }
  if (data.version===4) {
    data.version = 5;
    data.preferences = defaultPreferences();
    if (data.pace!==null) data.preferences.mode = "coached";
  }
  const pref = data.preferences;
  assert(record(pref) && Object.hasOwn(modes,pref.mode) && typeof pref.mode==="string");
  assert(Array.isArray(pref.ranges) && pref.ranges.length===4 && pref.ranges.every((bounds,i)=>
    Array.isArray(bounds) && bounds.length===2 && bounds.every(n=>n===null || range(n,0,i?5000:30000)) &&
    (bounds.includes(null) || bounds[0]<=bounds[1])));
  for (const group of ["home","metrics"]) {
    const keys = Object.keys(layoutLabels[group]), rows = pref[group];
    assert(Array.isArray(rows) && rows.length===keys.length &&
      rows.every(r=>record(r) && keys.includes(r.id) && typeof r.show==="boolean") &&
      new Set(rows.map(r=>r.id)).size===keys.length);
  }
  assert(record(data.barcodes) && (data.pace===null || paces.includes(data.pace)));
  const linked = new Set();
  for (const [code,id] of Object.entries(data.barcodes)) {
    assert(normalizeCode(code)===code && customId(id) && data.products[id] && !linked.has(id));
    linked.add(id);
  }
  if (data.checkIn!==null) {
    const c = data.checkIn;
    const validDate = d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) && shift(d,0)===d;
    assert(record(c) && validDate(c.date) && validDate(c.end) && c.end<=c.date && range(c.change,-100,100));
  }
  const checked = list=>Array.isArray(list) && list.every(f=>typeof f==="string" && (Object.hasOwn(foods,f) || customId(f)));
  assert(count(data.shop?.train) && count(data.shop.rest) && checked(data.shop.checked) && record(data.weekChecks));
  for (const [key,list] of Object.entries(data.weekChecks)) assert(/^\d{4}-\d\d-\d\d$/.test(key) && checked(list));
  for (const [f,b] of Object.entries(data.batches)) {
    assert(Object.hasOwn(yields,f) && range(b.raw,1,100000) && range(b.cooked,1,100000)
      && range(b.cooked/b.raw,0.1,10));
  }
  for (const [key,day] of Object.entries(data.days)) {
    assert(/^\d{4}-\d\d-\d\d$/.test(key) && shift(key,0)===key && record(day)
      && weight(day.weight) && range(day.rice,0.1,10) && record(day.entries));
    if (legacy) {
      assert(typeof day.train==="boolean");
      day.template = day.train?"train":"rest";
      day.base = preset(day.train);
      delete day.train;
    }
    assert(templateId(day.template));
    checkBase(day.base);
    if (day.override!==undefined) checkTargets(day.override);
    assert(day.budgetLocked===undefined || typeof day.budgetLocked==="boolean");
    if (day.quick!==undefined) {
      assert(Array.isArray(day.quick));
      for (const q of day.quick) {
        assert(record(q) && name(q.name) && Array.isArray(q.values) && q.values.length===4
          && q.values.every((v,i)=>v===null || range(v,0,i?5000:30000)) && range(quickValues(q)[0],0.01,30000));
      }
    }
    for (const [id,e] of Object.entries(day.entries)) {
      const [meal,index] = id.split("-");
      // Vanha päivätyypin vaihto jätti treenivälipalan lepopäivälle piiloon.
      const hidden = day.template==="rest" && ["2-2","2-3"].includes(id);
      const slot = /^\d+-\d+$/.test(id) && (day.base.meals[meal]?.items[index] ?? (hidden && preset(true).meals[2].items[index]));
      assert(record(e) && typeof e.done==="boolean");
      if (!slot) assert(/^extra-[a-f0-9-]{36}$/.test(id) && Number.isInteger(e.meal) && range(e.meal,0,day.base.meals.length));
      assert(e.removed===undefined || (slot && e.removed===true));
      if (!slot || e.food!==undefined) checkItem({...e,qty:e.qty===undefined?slot?.qty:e.qty});
      else assert(e.qty===undefined || quantity(slot.food,e.qty));
    }
  }
  return data;
}
