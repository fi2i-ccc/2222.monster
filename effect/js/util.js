"use strict";
/* Small helpers shared by every other file. Loaded first. */
const icon=n=>`<svg class="ic"><use href="#i-${n}"/></svg>`;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const even=v=>Math.max(2,Math.round(v/2)*2);
function hex2rgb(h){h=h.replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]}
function fmtT(s){s=Math.max(0,s||0);const m=Math.floor(s/60);return m+':'+(s%60).toFixed(1).padStart(4,'0')}
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}};
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const wideScreen=matchMedia('(min-width:900px),(orientation:landscape) and (max-height:500px)');

/* toast(message, true) is an error; toast(message, {label, run}) offers one action, such as Undo */
function toast(msg,opt){const t=$('#toast'),err=opt===true;t.textContent=msg;t.className='toast on'+(err?' err':'');
  if(opt&&opt.run){const b=el('button','',opt.label);b.onclick=()=>{t.classList.remove('on');opt.run()};t.append(b)}
  clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('on'),err?6000:opt?5000:2600)}

/* dialogs: focus moves in, the page behind is inert, Escape and a tap outside close, focus returns */
let modalBack=null;
const modalOpen=()=>document.querySelector('.modal.on');
function openModal(sel){const m=$(sel);const cur=modalOpen();if(cur&&cur!==m)cur.classList.remove('on');else if(!cur)modalBack=document.activeElement;
  m.classList.add('on');$('.app').inert=true;const f=m.querySelector('[data-focus]')||m.querySelector('button');f&&f.focus({preventScroll:true})}
function closeModal(sel){const m=sel?$(sel):modalOpen();if(!m||!m.classList.contains('on'))return;m.classList.remove('on');$('.app').inert=false;
  if(modalBack&&modalBack.isConnected)modalBack.focus({preventScroll:true});modalBack=null}
