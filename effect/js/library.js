"use strict";
/* The five sections (Photo, Video, Presets, Effects, Explore) and everything on them outside the editor itself. */
const VIEWS=['photo','video','presets','effects','explore'];
let view='',libStale=true;
const libDirty=()=>{libStale=true};
/* go('presets') opens a section. In Photo and Video the editor opens if a file is there; start=true shows the opening screen instead */
function go(v,edit,start){
  if(!VIEWS.includes(v))v='photo';
  if(exporting)return;
  if(v==='photo'||v==='video')setMode(v);
  view=v;body.dataset.view=v;const inEditor=v===mode&&!!media&&!start;body.classList.toggle('working',inEditor);
  if(!inEditor){vid.pause();if(has('cropping'))setCropping(false);body.classList.remove('tuning')}
  $$('[data-go]').forEach(a=>a.toggleAttribute('aria-current',a.dataset.go===v));
  for(const p of['start','presetsPage','effectsPage','explorePage'])$('#'+p).hidden=inEditor||p!==({photo:'start',video:'start'}[v]||v+'Page');
  if(!inEditor){if(v===mode)renderStart();else{renderLibrary();sharpen($('#'+v+'Page h1'))}}
  flyOn(!inEditor&&v===mode);
  document.title={photo:'Photo editor',video:'Video editor',presets:'Presets',effects:'Effects',explore:'Explore'}[v]+' | 2222';
  if(location.hash.slice(1)!==v&&(location.hash||v!=='photo'))location.hash=v;
  dirty=true;if(inEditor){dirty=videoDirty=true;requestAnimationFrame(()=>{const on=$('#picks .on');on&&on.scrollIntoView({block:'nearest',inline:'center'})})}
}
addEventListener('hashchange',()=>{const h=location.hash.slice(1)||'photo';if(h!==view)go(h)});
$$('[data-go]').forEach(a=>a.onclick=e=>{e.preventDefault();go(a.dataset.go)});
$('#back').onclick=()=>{if(has('cropping'))return setCropping(false);if(has('tuning'))return $('#tuneDone').click();go(mode,false,true)};
$('#resumeBtn').onclick=()=>go(mode);

/* use a look from a library page: on the open file if there is one, otherwise on the sample photo */
function useLook(look){
  if(!media&&otherMedia())setMode(other(mode));
  tab={p:'presets',f:'filters',e:'effects',c:'effects'}[look.kind];if(tab==='presets')pickCat.presets=look.own?'All':look.cat;else pickCat[tab]='All';
  if(media){applyLook(look);setTab(tab);go(mode);return}
  mode==='video'&&setMode('photo');pending=look.id;
  openSample().then(()=>{if(media)toast(`${look.name}, on the sample photo`,{label:'Use my photo',run:()=>chooseFile('image/*,video/*')})});
}

/* ---- end of the opening screen: one photo, four looks side by side (fly.js does the way there) ---- */
const START={photo:['f-cyanotype','p-risograph','p-mercury','p-night-city'],video:['e-vhs','e-crt','p-signal-lost','p-terminal']};
function renderStart(){
  const isV=mode==='video',box=$('#four'),names=$('#fourNames'),key=mode;
  $('#startTitle').textContent=isV?'Open a video':'Open a photo';
  $('#startText').textContent=isV?'Choose a clip, or drop it anywhere on this page. It stays on your device.':'Choose a picture, drop it anywhere on this page, or paste it. It stays on your device.';
  $('#openBtn').textContent=isV?'Choose video':'Choose photo';$('#trySample').hidden=isV||!!media;$('#resumeBtn').hidden=!media;$('#openBtn').classList.toggle('primary',!media);
  flyBuild();if(box._key===key)return;box._key=key;dropThumbs(box);box.querySelectorAll('canvas,button').forEach(n=>n.remove());names.innerHTML='';
  const r=box.getBoundingClientRect(),k=Math.min(1,900/Math.max(r.width,r.height,1)),w=Math.max(2,Math.round(r.width*k)),h=Math.max(2,Math.round(r.height*k));
  START[mode].map(lookById).forEach((look,i)=>{
    const cv=watchThumb(el('canvas'),()=>lookLayers(look.layers),w,h);cv.style.setProperty('--i',i);box.append(cv);
    const b=el('button');b.style.setProperty('--i',i);b.setAttribute('aria-label',isV?`Choose a video and apply ${look.name}`:`Open the sample photo with ${look.name}`);
    const show=on=>{box.classList.toggle('peek',on);cv.classList.toggle('full',on);names.children[i].classList.toggle('on',on)};
    b.onpointerenter=e=>{if(e.pointerType==='mouse')show(true)};b.onpointerleave=()=>show(false);b.onfocus=()=>{if(b.matches(':focus-visible'))show(true)};b.onblur=()=>show(false);
    b.onclick=()=>{show(false);tab=look.kind==='e'?'effects':look.kind==='f'?'filters':'presets';pending=look.id;if(isV)chooseFile('video/*,.mkv');else openSample()};
    box.append(b);names.append(el('span','',look.name))});
}
let startT=0;new ResizeObserver(()=>{clearTimeout(startT);startT=setTimeout(()=>{if(!$('#start').hidden){$('#four')._key='';renderStart()}},300)}).observe($('#four'));
$('#trySample').onclick=()=>openSample();

/* ---- cards ---- */
const VIEW_MIX=[{zoom:1,x:.5,y:.36},{zoom:2.2,x:.5,y:.33},{zoom:1.4,x:.6,y:.3},{zoom:1.1,x:.45,y:.5},{zoom:2.6,x:.42,y:.32},{zoom:1.7,x:.35,y:.42}]; // different crops of the sample, so a page of it reads as many pictures
function heartBtn(look){const b=el('button','ib heart');b.innerHTML=icon('heart');paintHeart(b,look.id);
  b.onclick=()=>{const on=toggleFav(look.id);paintHeart(b,look.id);toast(on?`${look.name} added to Favourites`:`${look.name} removed from Favourites`);if(view==='presets'&&libCat==='Favourites')renderPresetsPage()};return b}
function card(look,{w=360,h=450,apply=true,heart=look.kind==='p',vary=-1,cls=''}={}){
  const c=el('article','card '+cls),pic=el('button','shot');pic.setAttribute('aria-label','Apply '+look.name);pic.style.aspectRatio=w+'/'+h;pic.onclick=()=>useLook(look);
  const mix=vary>=0&&!media&&!otherMedia()?VIEW_MIX[vary%VIEW_MIX.length]:0;
  pic.append(watchThumb(el('canvas'),()=>lookLayers(look.layers),w,h,mix));
  const row=el('div','crow');row.append(el('h3','',look.name));
  if(heart)row.append(heartBtn(look));
  c.append(pic,row,el('p','',look.desc));
  if(apply){const act=el('div','cact'),b=el('button','btn sm','Apply');b.setAttribute('aria-label','Apply '+look.name);b.onclick=()=>useLook(look);act.append(b);
    if(look.own){const d=el('button','btn sm ghost','Delete');d.setAttribute('aria-label','Delete '+look.name);d.onclick=()=>deletePreset(look);act.append(d)}c.append(act)}
  return c}
function chips(box,list,cur,pick){box.innerHTML='';list.forEach(c=>{const b=el('button',c===cur?'on':'',c);b.setAttribute('aria-pressed',c===cur);b.onclick=()=>pick(c);box.append(b)});const on=box.querySelector('.on');on&&on.scrollIntoView({block:'nearest',inline:'center'})}
function shelf(title,text,cards,cls=''){const s=el('section','shelf '+cls),hd=el('div','shd');hd.append(el('h2','',title));if(text)hd.append(el('p','',text));const g=el('div','cards');g.append(...cards);s.append(hd,g);return s}

/* ---- pages ---- */
let libCat='All',fxCat='All',libBuilt='';
function renderLibrary(){if(view==='presets')renderPresetsPage();else if(view==='effects')renderEffectsPage();else if(view==='explore')renderExplore()}
function renderPresetsPage(){
  const cats=presetCats();if(!cats.includes(libCat))libCat='All';
  const box=$('#presetsBody');dropThumbs(box);box.innerHTML='';
  chips($('#presetChips'),cats,libCat,c=>{libCat=c;renderPresetsPage();$('#presetsPage').scrollTop=0});
  if(['Favourites','Recent','Yours'].includes(libCat)){box.append(shelf(libCat,{Favourites:'Presets you marked with a heart.',Recent:'The last ones you used.',Yours:'Saved in this browser, with every setting still editable.'}[libCat],presetSet(libCat).map(l=>card(l)),'grid4'));return}
  if(libCat==='All'&&ownLooks().length)box.append(shelf('Yours','Saved in this browser, with every setting still editable.',ownLooks().map(l=>card(l)),'grid4'));
  COLLECTIONS.filter(([c])=>libCat==='All'||c===libCat).forEach(([c,text])=>box.append(shelf(c,text,PRESETS.filter(p=>p.cat===c).map(l=>card(l)),'grid4')));
}
function renderEffectsPage(){
  const box=$('#effectsBody');dropThumbs(box);box.innerHTML='';
  chips($('#fxChips'),['All','Filters','Effects',],fxCat,c=>{fxCat=c;renderEffectsPage();$('#effectsPage').scrollTop=0});
  const put=(cats,list)=>cats.forEach(c=>box.append(shelf(c,'',list.filter(l=>l.cat===c).map(l=>card(l,{w:280,h:280,apply:false})),'grid6')));
  if(fxCat!=='Filters')put(FX_CATS,EFFECT_LOOKS);
  if(fxCat!=='Effects')put(FILTER_CATS,FILTERS);
}
function renderExplore(){
  const box=$('#exploreBody');dropThumbs(box);box.innerHTML='';
  const day=Math.floor(Date.now()/864e5),lead=lookById(FEATURED[day%FEATURED.length]),rest=FEATURED.filter(i=>i!==lead.id).map(lookById);
  const f=el('section','feature');f.append(card(lead,{w:760,h:790,cls:'lead',vary:0}),...rest.map((l,i)=>card(l,{w:380,h:400,apply:false,vary:i+1})));box.append(f);
  box.append(shelf('Combinations','A filter and an effect that work well together. Each part stays editable.',COMBOS.map((l,i)=>card(l,{w:480,h:360,apply:false,vary:i})),'grid3'));
  box.append(shelf('Effects to try first','Chosen by hand.',PICKED_EFFECTS.map(lookById).map((l,i)=>card(l,{w:300,h:380,apply:false,vary:i+1})),'grid4 swipe'));
  const fresh=PRESETS.filter(p=>p.fresh&&!FEATURED.includes(p.id));
  box.append(shelf('Recently added','New in this version.',fresh.filter((p,i)=>i%4===0).slice(0,8).map((l,i)=>card(l,{w:300,h:380,apply:false,vary:i+2})),'grid4 swipe'));
  EXPERIMENTAL_COLLECTIONS.forEach((c,n)=>{const s=shelf(c,COLLECTIONS.find(x=>x[0]===c)[1],PRESETS.filter(p=>p.cat===c).map((l,i)=>card(l,{w:300,h:300,apply:false,vary:i+n})),'grid4 swipe');
    const b=el('button','btn sm','See the collection');b.onclick=()=>{libCat=c;go('presets')};s.querySelector('.shd').append(b);box.append(s)});
}
