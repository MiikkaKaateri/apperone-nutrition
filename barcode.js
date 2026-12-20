"use strict";

function normalizeCode(value) {
  const code = value.trim().replace(/[\s-]/g,"");
  if (!/^(?:\d{8}|\d{12}|\d{13})$/.test(code) || /^0+$/.test(code)) return null;
  const sum = [...code].reverse().reduce((n,d,i)=>n+Number(d)*(i%2?3:1),0);
  if (sum%10) return null;
  return code.length===12?"0"+code:code;
}
function expandUPC(code) {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [ns,a,b,c,d,e,f,check] = code;
  const middle = f<"3"?`${a}${b}${f}0000${c}${d}${e}`:f==="3"?`${a}${b}${c}00000${d}${e}`:
    f==="4"?`${a}${b}${c}${d}00000${e}`:`${a}${b}${c}${d}${e}0000${f}`;
  return normalizeCode(ns+middle+check);
}

// EAN-numeron neljän viivan/välin leveydet moduuleina. G-koodaus
// kääntää leveydet; vasemman puolen pariteetti ilmaisee etunumeron.
const widths = ["3211","2221","2122","1411","1132","1231","1114","1312","1213","3112"];
const parity = ["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"];
const patterns = [...widths,...widths.map(w=>[...w].reverse().join(""))].map(w=>[...w].map(Number));
function readDigit(runs,start,allowG) {
  const group = runs.slice(start,start+4);
  const unit = group.reduce((a,b)=>a+b,0)/7;
  let best = 1.15, digit = -1;
  for (let i=0;i<(allowG?20:10);i++) {
    const err = group.reduce((n,w,j)=>n+(w/unit-patterns[i][j])**2,0);
    if (err<best) {
      best = err;
      digit = i;
    }
  }
  return digit;
}
function decodeRuns(runs) {
  for (const half of [6,4]) {
    const size = 11+8*half;
    for (let start=1;start+size<runs.length;start+=2) {
      const unit = (runs[start]+runs[start+1]+runs[start+2])/3;
      if (unit<1 || runs[start-1]<unit*2.5 || runs[start+size]<unit*2.5) continue;
      const center = start+3+half*4;
      const guards = [...runs.slice(start,start+3),...runs.slice(center,center+5),...runs.slice(start+size-3,start+size)];
      if (guards.some(w=>w<unit*0.4 || w>unit*1.8)) continue;
      let digits = "", left = "";
      for (let i=0;i<2*half;i++) {
        const digit = readDigit(runs,start+3+i*4+(i>=half?5:0),i<half && half===6);
        if (digit<0) break;
        if (i<half) left += digit<10?"L":"G";
        digits += digit%10;
      }
      if (digits.length!==half*2) continue;
      if (half===6) {
        const first = parity.indexOf(left);
        if (first===-1) continue;
        digits = first+digits;
      }
      const code = normalizeCode(digits);
      if (code) return code;
    }
  }
  return null;
}
function readBarcodeFrame(ctx) {
  const {width,height} = ctx.canvas;
  const hits = new Map();
  for (const offset of [0,-0.05,0.05,-0.1,0.1,-0.17,0.17,-0.24,0.24]) {
    const pixels = ctx.getImageData(0,Math.floor(height*(0.5+offset)),width,1).data;
    const gray = new Uint8Array(width);
    for (let i=0;i<width;i++) gray[i]=(pixels[i*4]+pixels[i*4+1]*2+pixels[i*4+2])/4;
    const low = Math.min(...gray), high = Math.max(...gray);
    if (high-low<40) continue;
    for (const fraction of [0.5,0.38,0.62]) {
      const threshold = low+(high-low)*fraction;
      const runs = [0];
      for (const value of gray) {
        const dark = value<threshold;
        if (dark !== (runs.length%2===0)) runs.push(0);
        runs[runs.length-1]++;
      }
      if (runs.length%2===0) runs.push(0);
      const code = decodeRuns(runs) || decodeRuns(runs.reverse());
      if (!code) continue;
      if (hits.has(code)) return code;
      hits.set(code,true);
      break;
    }
  }
  return null;
}

function productCode(id) {
  return Object.keys(state.barcodes).find(code=>state.barcodes[code]===id)??"";
}
function linkProduct(id,input) {
  const code = normalizeCode(input);
  if (input.trim() && !code) return "Tarkista viivakoodin numerot ja tarkistusnumero.";
  if (code && state.barcodes[code] && state.barcodes[code]!==id) return "Koodi on jo käytössä toisella tuotteella.";
  delete state.barcodes[productCode(id)];
  if (code) state.barcodes[code] = id;
}
function offValues(product) {
  const name = [product.product_name_fi,product.product_name].find(s=>typeof s==="string" && s.trim());
  const values = ["energy-kcal","proteins","carbohydrates","fat"].map((key,i)=>{
    const raw = product.nutriments?.[`${key}_100g`];
    if (typeof raw!=="number" && !(typeof raw==="string" && /^\d+(\.\d+)?$/.test(raw))) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n>=0 && n<=(i?100:1000)?Math.round(n*100)/100:null;
  });
  return [name?.trim().slice(0,80)??"",...values];
}
const attribution = `<a href="https://world.openfoodfacts.org/" rel="noreferrer" target="_blank">Open Food Facts</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noreferrer" target="_blank">ODbL</a> / <a href="https://opendatacommons.org/licenses/dbcl/1-0/" rel="noreferrer" target="_blank">DbCL</a>`;
function scannerPanel() {
  return `<div id="scanner" hidden>
    <div class="line spread"><h3>Viivakoodi</h3><button type="button" class="soft" id="backToSearch">Takaisin</button></div>
    <video id="camera" muted playsinline hidden></video>
    <button type="button" class="btn alt" id="startCamera">Avaa kamera</button>
    <label for="code">EAN-13, EAN-8 tai UPC-A</label>
    <div class="line"><input class="grow" id="code" aria-label="Viivakoodin numerot" inputmode="numeric" maxlength="20" autocomplete="off">
    <button type="button" class="soft" id="checkCode">Tarkista</button></div>
    <p id="scanStatus" role="status" class="hint">Kohdista viivakoodi vaakasuoraan kuvan keskelle tai kirjoita numerot.</p>
    <div id="unknown" hidden>
      <button type="button" class="btn" id="lookup">Hae Open Food Factsista</button>
      <button type="button" class="btn alt" id="manual">Syötä tuotetiedot itse</button>
      <label id="existingLabel">Tai liitä omaan ruokaan<select id="existing"></select></label>
    </div>
    <p class="hint">Kuva käsitellään laitteella. Vain verkkohaku lähettää tuotekoodin Open Food Factsille. Tarkista arvot pakkauksesta.</p>
    <small>${attribution}</small></div>`;
}
function attachScanner(onProduct) {
  const dialog = $("#editor"), panel = $("#scanner"), video = $("#camera");
  const status = $("#scanStatus"), input = $("#code"), lookup = $("#lookup"), start = $("#startCamera");
  let stream, frameTimer, generation=0, request;
  function stop() {
    generation++;
    clearTimeout(frameTimer);
    stream?.getTracks().forEach(track=>track.stop());
    stream = null;
    video.srcObject = null;
    video.hidden = true;
    start.setAttribute("aria-pressed","false");
    start.textContent = "Avaa kamera";
    request?.abort();
    request = null;
    lookup.disabled = false;
  }
  function hide() {
    stop();
    panel.hidden = true;
  }
  function choose(code,id,values,message) {
    hide();
    onProduct(code,id,values,message);
  }
  function check() {
    stop();
    const code = normalizeCode(input.value);
    $("#unknown").hidden = true;
    if (!code) {
      status.textContent = "Koodi ei kelpaa. Tarkista numerot ja pituus.";
      return;
    }
    input.value = code;
    const id = state.barcodes[code];
    if (id) return choose(code,id,state.products[id],"Oma tuote · tarkista arvot ennen tallennusta.");
    $("#unknown").hidden = false;
    const products = Object.entries(state.products).filter(([key])=>!productCode(key));
    $("#existingLabel").hidden = !products.length;
    $("#existing").innerHTML = `<option value="">Valitse oma ruoka</option>`+products.map(([key,p])=>`<option value="${key}">${escapeText(p[0])}</option>`).join("");
    status.textContent = navigator.onLine?"Ei löydy omista ruoista. Hae verkosta tai täytä tiedot itse.":"Ei verkkoyhteyttä. Voit syöttää tiedot itse.";
  }
  async function startReading() {
    stop();
    const token = generation;
    $("#unknown").hidden = true;
    start.setAttribute("aria-pressed","true");
    start.textContent = "Pysäytä kamera";
    status.textContent = "Salli kameran käyttö. Pidä viivat pystysuorina kuvan keskellä.";
    try {
      const camera = await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1280}}});
      if (generation!==token || !dialog.open || panel.hidden) {
        camera.getTracks().forEach(t=>t.stop());
        return;
      }
      stream = camera;
      video.srcObject = camera;
      video.hidden = false;
      await video.play();
    } catch (e) {
      if (generation!==token) return;
      stop();
      status.textContent = "Kameraa ei voitu avata. Tarkista selainlupa tai syötä koodi käsin.";
      return;
    }
    let detector;
    if ("BarcodeDetector" in window) {
      try {
        const supported = await BarcodeDetector.getSupportedFormats();
        const formats = ["ean_13","ean_8","upc_a","upc_e"].filter(f=>supported.includes(f));
        if (formats.length) detector = new BarcodeDetector({formats});
      } catch (e) {
        status.textContent = "Käytetään paikallista EAN-lukijaa.";
      }
    }
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d",{willReadFrequently:true});
    async function scan() {
      if (generation!==token || !dialog.open) return;
      let code;
      if (video.readyState>=2) {
        if (detector) {
          try {
            const hits = await detector.detect(video);
            code = hits.map(hit=>hit.format==="upc_e"?expandUPC(hit.rawValue):normalizeCode(hit.rawValue)).find(Boolean);
          } catch (e) {
            detector = null;
            status.textContent = "Käytetään paikallista EAN-lukijaa.";
          }
        }
        if (generation!==token || !dialog.open) return;
        if (!code) {
          try {
            canvas.width = Math.min(1280,video.videoWidth);
            canvas.height = Math.round(canvas.width*video.videoHeight/video.videoWidth);
            ctx.drawImage(video,0,0,canvas.width,canvas.height);
            code = readBarcodeFrame(ctx);
          } catch (e) {
            stop();
            status.textContent = "Kuvan luku epäonnistui. Kokeile uudelleen tai syötä koodi käsin.";
            return;
          }
        }
      }
      if (code) {
        input.value = code;
        check();
      } else frameTimer = setTimeout(scan,180);
    }
    scan();
  }
  function pause() {
    if (!panel.hidden) {
      stop();
      status.textContent = "Luku keskeytetty. Voit jatkaa avaamalla kameran uudelleen.";
    }
  }
  function onVisibility() { if (document.hidden) pause(); }
  window.addEventListener("pagehide",pause);
  document.addEventListener("visibilitychange",onVisibility);
  function cleanup() {
    stop();
    window.removeEventListener("pagehide",pause);
    document.removeEventListener("visibilitychange",onVisibility);
    dialog.removeEventListener("close",onClose);
    if (dialog.stopScanner===cleanup) delete dialog.stopScanner;
  }
  function onClose() {
    // Sulkemistapahtuma voi saapua vasta seuraavan lomakkeen avaamisen jälkeen.
    if (!dialog.open || !panel.isConnected) cleanup();
  }
  dialog.stopScanner = cleanup;
  dialog.addEventListener("close",onClose);
  $("#barcode").onclick = ()=>{
    $("#searchPanel").hidden = true;
    panel.hidden = false;
    input.value = "";
    $("#unknown").hidden = true;
    status.textContent = "Avaa kamera tai syötä numerot käsin.";
    dialog.scrollTop = 0;
  };
  $("#backToSearch").onclick = ()=>{hide();$("#searchPanel").hidden = false;};
  start.onclick = ()=>start.getAttribute("aria-pressed")==="true"?pause():startReading();
  input.oninput = ()=>{
    stop();
    $("#unknown").hidden = true;
    status.textContent = "Paina Tarkista hakeaksesi omista ruoista.";
  };
  input.onkeydown = e=>{if (e.key==="Enter") {e.preventDefault();check();}};
  $("#checkCode").onclick = check;
  $("#manual").onclick = ()=>choose(input.value,null,[],"Täytä tiedot pakkauksen mukaan.");
  $("#existing").onchange = event=>{
    const id = event.target.value;
    if (id) choose(input.value,id,state.products[id],"Koodi liitetään omaan ruokaan, kun tallennat.");
  };
  lookup.onclick = async()=>{
    const code = normalizeCode(input.value);
    if (!code || state.barcodes[code]) return check();
    if (!navigator.onLine) {
      status.textContent = "Ei verkkoyhteyttä. Voit syöttää tiedot itse.";
      return;
    }
    const token = generation;
    const controller = new AbortController();
    request = controller;
    const timer = setTimeout(()=>controller.abort(),10000);
    lookup.disabled = true;
    status.textContent = "Haetaan tuotetta…";
    try {
      const fields = "code,product_name_fi,product_name,nutriments,nutrition_data_per";
      const response = await fetch(`https://world.openfoodfacts.org/api/v3/product/${code}?fields=${fields}`,{
        signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"
      });
      if (token!==generation) return;
      if (response.status===404) {
        status.textContent = "Tuotetta ei löytynyt. Voit syöttää tiedot itse.";
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const {product} = await response.json();
      if (token!==generation) return;
      if (!product || normalizeCode(String(product.code))!==code) {
        status.textContent = "Vastaavaa tuotetta ei löytynyt. Voit syöttää tiedot itse.";
        return;
      }
      const values = offValues(product);
      if (product.nutrition_data_per==="100ml") values.fill(null,1);
      choose(code,null,values,`Open Food Facts · ${values.includes(null) || !values[0]?"Täydennä puuttuvat arvot / 100 g.":"Tarkista tiedot pakkauksesta."}`);
    } catch (e) {
      if (token===generation) status.textContent = "Verkkohaku ei onnistunut. Voit syöttää arvot itse tai yrittää myöhemmin.";
    } finally {
      clearTimeout(timer);
      if (token===generation) {lookup.disabled = false;request = null;}
    }
  };
}
