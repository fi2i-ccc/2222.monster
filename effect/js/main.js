"use strict";
/* Keyboard, dialogs and start-up. Loaded last. */
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(modalOpen()&&!exporting)return closeModal();if(has('cropping'))return setCropping(false);if(has('tuning'))return $('#tuneDone').click()}
  if(!working()||modalOpen()||e.target.matches('input:not([type=range]),select,textarea'))return;
  const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
  if(e.key==='\\')holdOn();
  if(mod&&k==='z'){e.preventDefault();e.shiftKey?redo():undo()}
  if(mod&&k==='y'){e.preventDefault();redo()}
  if(e.key===' '&&media.kind==='video'&&!e.target.matches('button')){e.preventDefault();$('#playBtn').click()}
  if((e.key==='Delete'||e.key==='Backspace')&&has('tuning')&&state.selected){e.preventDefault();$('#layers .layer.sel .del')?.click()}
});
document.addEventListener('keyup',e=>{if(e.key==='\\')holdOff()});
addEventListener('blur',holdOff);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){dirty=videoDirty=true}});
$$('.modal').forEach(m=>m.addEventListener('click',e=>{if(e.target===m&&!exporting)m.id==='saveModal'?$('#saveClose').click():closeModal()}));
$$('[data-close]').forEach(b=>b.onclick=()=>closeModal());
addEventListener('beforeunload',e=>{if(exporting)e.preventDefault()});

resetHistory();setTab('presets');setSplit(.5);wantSplit(true);renderLayers();renderControls();
refreshProxy();go(location.hash.slice(1)||'photo');
