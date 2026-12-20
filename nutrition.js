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
const slots = meals.flatMap(([name,icon,rows],meal) => rows.map(([base,train,rest=train],i) =>
  ({id:`${meal}-${i}`,meal,base,train,rest,options:[base,...(swaps[base] || [])]})));

function freshState() {
  return {version:2, days:{}, goal:null, products:{}, batches:{}, shop:{train:4,rest:3,checked:[]}};
}
function factor(state, food) {
  const batch = state.batches[food];
  return batch ? batch.cooked / batch.raw : yields[food];
}
function newDay(state, train=true) {
  return {train, rice:factor(state,"rice"), weight:null, entries:{}};
}
function portion(food,qty,rice,snapshot) {
  const [name,...per100] = snapshot ?? foods[food];
  const grams = qty * (pieces[food] || 1);
  const values = per100.map(n => n * grams / 100 / (food==="rice" ? rice : 1));
  return {food,name,qty,grams,values,snapshot};
}
function portions(day) {
  const rows = slots.filter(s => (day.train || s.rest) && !day.entries[s.id]?.removed).map(s => {
    const entry = day.entries[s.id];
    const food = entry?.food ?? s.base;
    const qty = entry?.qty ?? (day.train ? s.train : s.rest);
    return {...s,...portion(food,qty,day.rice,entry?.snapshot),done:entry?.done ?? false};
  });
  for (const [id,e] of Object.entries(day.entries)) {
    if (id.startsWith("extra-")) rows.push({id,meal:e.meal,done:e.done,...portion(e.food,e.qty,day.rice,e.snapshot)});
  }
  return rows;
}
function sum(rows) {
  return [0,1,2,3].map(i => rows.reduce((n,row) => n + row.values[i],0));
}
function totals(day) {
  const rows = portions(day);
  return {plan:sum(portions({...day,entries:{}})), eaten:sum(rows.filter(r => r.done)),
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
function shopping(state,selected) {
  const list = {};
  for (const type of ["train","rest"]) {
    const count = state.shop[type];
    if (!count) continue;
    const train = type==="train";
    const day = selected?.train===train ? selected : newDay(state,train);
    for (const row of portions(day)) {
      if (!row.qty) continue;
      const item = list[row.food] ??= {food:row.food,name:row.name,qty:0};
      item.qty += count*row.qty;
    }
  }
  return Object.values(list).map(({food,name,qty})=>({
    food,name,qty,raw:yields[food] ? qty/factor(state,food) : null
  }));
}
function mean(values) {
  return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
}
function history(state,end) {
  const series = Array.from({length:34},(_,i)=>{
    const key = shift(end,i-33), day = state.days[key];
    const totalsForDay = day && totals(day);
    return {key,weight:day?.weight ?? null,energy:totalsForDay?.complete ? totalsForDay.eaten[0] : null,
      plan:totalsForDay?.plan[0] ?? null};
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
  assert(data?.version===2 && weight(data.goal) && record(data.days) && record(data.batches) && record(data.products));
  for (const [id,p] of Object.entries(data.products)) assert(customId(id) && product(p));
  assert(count(data.shop?.train) && count(data.shop.rest) && Array.isArray(data.shop.checked)
    && data.shop.checked.every(f=>typeof f==="string" && (Object.hasOwn(foods,f) || customId(f))));
  for (const [f,b] of Object.entries(data.batches)) {
    assert(Object.hasOwn(yields,f) && range(b.raw,1,100000) && range(b.cooked,1,100000)
      && range(b.cooked/b.raw,0.1,10));
  }
  for (const [key,day] of Object.entries(data.days)) {
    assert(/^\d{4}-\d\d-\d\d$/.test(key) && shift(key,0)===key && typeof day.train==="boolean"
      && weight(day.weight) && range(day.rice,0.1,10) && record(day.entries));
    for (const [id,e] of Object.entries(day.entries)) {
      const slot = slots.find(s=>s.id===id);
      assert(record(e) && typeof e.done==="boolean");
      if (!slot) assert(/^extra-[a-f0-9-]{36}$/.test(id) && Number.isInteger(e.meal) && range(e.meal,0,meals.length));
      assert(e.removed===undefined || (slot && e.removed===true));
      const food = e.food===undefined ? slot?.base : e.food;
      assert(typeof food==="string" && (customId(food) ? product(e.snapshot)
        : Object.hasOwn(foods,food) && e.snapshot===undefined));
      assert((slot && e.qty===undefined) || range(e.qty,0,pieces[food]?100:10000));
    }
  }
  return data;
}
