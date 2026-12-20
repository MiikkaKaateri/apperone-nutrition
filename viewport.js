"use strict";

// iOS voi siirtää näkyvää aluetta muuttamatta sivun tai 100dvh:n korkeutta.
const editorViewport = (()=>{
  const root = document.documentElement, dialog = document.querySelector("#editor");
  const viewport = window.visualViewport;
  const fields = 'input:not([type="checkbox"],[type="file"],[readonly]),select';
  let session, background, frame, focusTimer;

  function restorePage(position) {
    if (position && position.view===view && position.date===date && Math.abs(scrollY-position.y)>1)
      window.scrollTo(0,position.y);
  }
  function finish() {
    clearTimeout(focusTimer);
    root.classList.remove("keyboard");
    if (session?.open && !session.moved) {
      if (!session.modal) restorePage(session);
      else if (dialog.open && session.form===dialog.firstElementChild) dialog.scrollTop = session.top;
    }
    session = null;
  }
  function reveal(field,top,bottom) {
    const rect = field.getBoundingClientRect();
    if (!rect.height) return;
    const margin = field.id==="foodSearch"?Math.min(90,(bottom-top)/3):16;
    const delta = rect.top<top+26?rect.top-top-26:Math.max(0,rect.bottom+margin-bottom);
    if (Math.abs(delta)<1) return;
    if (dialog.open) dialog.scrollTop += delta;
    else window.scrollBy(0,delta);
  }
  function update() {
    frame = null;
    const field = document.activeElement;
    const editing = field?.matches(fields);
    if (!session && editing) begin();
    if (!session) return;
    const height = viewport?.height??innerHeight;
    const top = viewport?.offsetTop??0;
    const gap = Math.max(0,innerHeight-height);
    if (session.view!==view || session.date!==date || viewport?.scale>1.05) return finish();
    if (session.width!==innerWidth) {
      session.width = innerWidth;
      session.height = innerHeight;
    }
    if (Math.max(innerHeight,session.height)-height<100) {
      if (session.open || !editing) finish();
      return;
    }
    session.open = true;
    root.style.setProperty("--visible-top",`${top+4}px`);
    root.style.setProperty("--visible-height",`${Math.max(0,height-8)}px`);
    root.style.setProperty("--keyboard-gap",`${gap}px`);
    root.classList.add("keyboard");
    if (editing && !session.moved) reveal(field,top+4,top+height-4);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function begin() {
    if (!session || session.modal!==dialog.open || (dialog.open && session.form!==dialog.firstElementChild)) {
      session = {view,date,y:scrollY,modal:dialog.open,top:dialog.scrollTop,form:dialog.firstElementChild,
        width:innerWidth,height:session?.height??innerHeight,open:session?.open};
    } else if (session.moved) {
      session.y = scrollY;
      session.top = dialog.scrollTop;
    }
    session.moved = false;
  }
  document.addEventListener("focusin",event=>{
    if (!event.target.matches(fields)) return;
    clearTimeout(focusTimer);
    begin();
    schedule();
    // WebKit saattaa ilmoittaa lopulliset mitat vasta näppäimistöanimaation jälkeen.
    focusTimer = setTimeout(schedule,450);
  });
  document.addEventListener("focusout",event=>{
    if (!event.target.matches(fields)) return;
    // Kentän vaihdon aikana näppäimistö voi pysyä auki ilman resize-tapahtumaa.
    clearTimeout(focusTimer);
    focusTimer = setTimeout(finish,450);
    schedule();
  });
  function manualScroll() {
    if (session) session.moved = true;
  }
  document.addEventListener("touchmove",manualScroll,{passive:true});
  document.addEventListener("wheel",manualScroll,{passive:true});
  document.addEventListener("input",()=>{
    if (session?.open) schedule();
  });
  viewport?.addEventListener("resize",schedule);
  viewport?.addEventListener("scroll",schedule);
  window.addEventListener("resize",schedule);
  dialog.addEventListener("close",()=>{
    if (dialog.open) return;
    finish();
    restorePage(background);
    background = null;
  });
  return {
    show() {
      if (!dialog.open) {
        background = {view,date,y:session?.open && !session.moved?session.y:scrollY};
        dialog.showModal();
      }
      dialog.scrollTop = 0;
    }
  };
})();
