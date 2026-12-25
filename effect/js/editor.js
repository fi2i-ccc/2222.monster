"use strict";
/* The editing state, its history, the live preview and every editing control.
   Layers belong to groups, drawn in this order: 'a' Adjust, 'p' preset, 'e' effect, 'f' filter, then layers added under
   All settings (no group). Choosing in a tab replaces only that tab's group; a preset is a complete style, so it also
   clears the filter and effect. L.lk is the id of the look a layer came from, L.str the strength set by the slider. */
let uid=1;
const copyVal=v=>Array.isArray(v)?[...v]:v;
function mkLayer(type,over={}){const fx=EFX[type];const params={};fx.params.forEach(p=>params[p.k]=copyVal(p.v));Object.assign(params,over);return{id:uid++,type,enabled:true,opacity:fx.opacity??1,blend:0,params}}
const freshCrop=()=>({aspect:'original',fw:1,fh:1,zoom:1,x:0,y:0,rot:0});
const state={layers:[],selected:null,crop:freshCrop()};
let media=null; // {kind,el,w,h,name,file,url,duration}
let mode='photo'; // the photo editor and the video editor each keep their own media, layers and history
let dirty=true,videoDirty=true,compare=false,exporting=false,t0=performance.now();
const body=document.body,has=c=>body.classList.contains(c);
const working=()=>!!media&&has('working');

/* ============================ HISTORY ============================ */
const hist={stack:[],i:-1};
function snap(){return JSON.stringify({layers:state.layers,crop:state.crop,selected:state.selected})}
function commit(){const s=snap();if(hist.stack[hist.i]===s)return;hist.stack=hist.stack.slice(0,hist.i+1);hist.stack.push(s);if(hist.stack.length>100)hist.stack.shift();hist.i=hist.stack.length-1;updUndo()}
function restore(s){const o=JSON.parse(s),crop=JSON.stringify(state.crop);state.layers=o.layers;state.crop=o.crop;state.selected=o.selected;uid=Math.max(uid,...state.layers.map(l=>l.id+1),1);renderLayers();renderControls();renderCrop();updDims();dirty=true;if(crop!==JSON.stringify(state.crop))refreshProxy()}
function undo(){if(hist.i>0){hist.i--;restore(hist.stack[hist.i]);updUndo()}}
function redo(){if(hist.i<hist.stack.length-1){hist.i++;restore(hist.stack[hist.i]);updUndo()}}
function updUndo(){$('#undo').disabled=hist.i<=0;$('#redo').disabled=hist.i>=hist.stack.length-1;$('#resetBtn').disabled=!state.layers.length&&JSON.stringify(state.crop)===JSON.stringify(freshCrop())}
function resetHistory(){hist.stack=[];hist.i=-1;commit();updUndo()}
$('#undo').onclick=undo;$('#redo').onclick=redo;
$('#resetBtn').onclick=()=>{state.layers=[];state.selected=null;state.crop=freshCrop();renderLayers();renderControls();renderCrop();updDims();refreshProxy();dirty=true;commit();toast('Back to the original',{label:'Undo',run:undo})};

/* ============================ PREVIEW ============================ */
let pace=1; // drops below 1 when a playing preview can't keep up, and returns to 1 when it stops
function previewDims(){ // no more pixels than the screen shows
  const[w,h]=baseDims(),st=$('#stage'),k=Math.min(st.clientWidth/w,st.clientHeight/h)*Math.min(2,devicePixelRatio||1);
  const long=clamp(Math.ceil(Math.max(w,h)*k/160)*160,480,1600)*pace,s=Math.min(1,long/Math.max(w,h));
  return[Math.max(2,Math.round(w*s)),Math.max(2,Math.round(h*s))]}
function fitCanvas(){const st=$('#stage'),aw=st.clientWidth,ah=st.clientHeight;if(aw<=0||ah<=0)return;const k=Math.min(aw/canvas.width,ah/canvas.height);canvas.style.width=Math.floor(canvas.width*k)+'px';canvas.style.height=Math.floor(canvas.height*k)+'px'}
addEventListener('resize',()=>{dirty=true});
new ResizeObserver(()=>{dirty=true}).observe($('#stage'));
function hasAnim(){return state.layers.some(l=>l.enabled&&EFX[l.type].anim&&EFX[l.type].anim(l.params))}
function curTime(){return media&&media.kind==='video'?media.el.currentTime:(performance.now()-t0)/1000}

let lastFrame=0,slow=0,lastVideoT=-1;
function loop(now){
  requestAnimationFrame(loop);
  if(exporting||!working()||gl.isContextLost())return;
  if(media.kind!=='video')videoDirty=false; // photos only redraw when something changes
  const playing=media.kind==='video'&&!media.el.paused,anim=hasAnim();
  if(!(dirty||anim||playing||videoDirty)){slow=0;lastFrame=0;if(pace<1){pace=1;dirty=true}return}
  if(playing&&!dirty&&!anim&&!videoDirty&&media.el.currentTime===lastVideoT)return; // same video frame as last time
  if((playing||anim)&&lastFrame){slow=now-lastFrame>55?slow+1:Math.max(0,slow-1);if(slow>14&&pace>.5){pace=Math.max(.5,pace-.25);slow=0}}
  lastFrame=now;
  if(media.kind==='video'&&(playing||videoDirty)&&media.el.readyState>=2){uploadSource(media.el,media.w,media.h);videoDirty=false;lastVideoT=media.el.currentTime}
  dirty=false;if(!compare&&needsSubject(state.layers))followSubject(media,media.kind==='video'?media.el.currentTime:0);
  const[w,h]=previewDims();
  paintBefore(w,h,playing);
  render(w,h,curTime(),compare?[]:state.layers);fitCanvas();
  if(media.kind==='video')updTimeline();
}
requestAnimationFrame(loop);

canvas.addEventListener('webglcontextlost',e=>{e.preventDefault()});
canvas.addEventListener('webglcontextrestored',()=>{initGL();proxy=null;beforeKey='';if(media){uploadSource(media.el,media.w,media.h);videoDirty=true}refreshProxy();dirty=true});

/* ============================ THUMBNAILS ============================
   Any element with a _look gets its picture when it scrolls into view, one per tick so the page stays responsive. */
const FACE=.36; // where the face sits in the sample photo
let proxyKey=0,proxyT=0,samplePic=null;
const seen=new Set(),thumbQ=new Set();let thumbBusy=false;
const thumbIO=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){seen.add(e.target);wantThumb(e.target)}else{seen.delete(e.target);thumbQ.delete(e.target)}}),{rootMargin:'160px'});
function watchThumb(cv,layersOf,w,h,view){cv._ls=layersOf;cv._size=[w,h];cv._view=view;thumbIO.observe(cv);return cv}
function wantThumb(cv){if(cv._key!==proxyKey){thumbQ.add(cv);if(!thumbBusy){thumbBusy=true;setTimeout(nextThumb,0)}}}
function nextThumb(){
  if(!thumbQ.size||!proxy){thumbBusy=false;return}
  if(exporting||gl.isContextLost()){setTimeout(nextThumb,500);return}
  const cv=thumbQ.values().next().value;thumbQ.delete(cv);
  if(cv.isConnected&&cv._key!==proxyKey){renderThumb(cv,...cv._size,cv._ls(),cv._view);cv._key=proxyKey;cv.classList.add('ready')}
  setTimeout(nextThumb,8);
}
function dropThumbs(root){root.querySelectorAll('canvas').forEach(c=>{thumbIO.unobserve(c);seen.delete(c);thumbQ.delete(c)})}
/* point the thumbnails at the loaded picture, or at the sample while nothing is open */
function refreshProxy(delay=0){clearTimeout(proxyT);proxyT=setTimeout(async()=>{
  if(gl.isContextLost())return;
  const m=media||(otherMedia());
  if(m&&(m.kind==='image'||m.el.readyState>=2))setProxy(m.el,m.w,m.h,m===media?{...state.crop}:freshCrop(),m.sample?FACE:.5,m);
  else{const im=await loadSample().catch(()=>null);if(!im||media)return;setProxy(im,im.naturalWidth,im.naturalHeight,freshCrop(),FACE,{subject:await loadSampleSubject()})}
  proxyKey++;seen.forEach(wantThumb)},delay)}

/* ============================ LAYER LIST AND SETTINGS ============================ */
const layerSel=()=>state.layers.find(l=>l.id===state.selected);
function addLayer(type,over){const L=mkLayer(type,over);liveUp(L);state.layers.push(L);state.selected=L.id;renderLayers();renderControls();dirty=true;commit()}
function renderLayers(){
  const box=$('#layers');box.innerHTML='';syncPick();
  if(!state.layers.length){box.innerHTML='<div class="empty">No layers yet. Pick a preset, filter or effect, or add one here.</div>';return}
  [...state.layers].reverse().forEach(L=>{
    const fx=EFX[L.type];const d=document.createElement('div');d.className='layer'+(L.id===state.selected?' sel':'')+(L.enabled?'':' off');d.draggable=true;d.dataset.id=L.id;
    const act=(c,t,i)=>`<button class="btn ghost sm icon ${c}" title="${t}" aria-label="${t}">${icon(i)}</button>`;
    d.innerHTML=`<span class="grip">${icon('grip')}</span>${act('eye',L.enabled?'Hide':'Show',L.enabled?'eye':'eyeoff')}<span class="ln"></span><span class="acts">${act('mob up','Move forward','up')}${act('mob dn','Move back','down')}${act('dup','Duplicate','copy')}${act('del','Delete','x')}</span>`;
    d.querySelector('.ln').textContent=fx.name;d.title=fx.name+' · '+fx.cat;
    const mv=dir=>{const i=state.layers.indexOf(L),j=i+dir;if(j<0||j>=state.layers.length)return;[state.layers[i],state.layers[j]]=[state.layers[j],state.layers[i]];renderLayers();dirty=true;commit()};
    d.querySelector('.up').onclick=()=>mv(1);d.querySelector('.dn').onclick=()=>mv(-1);
    d.onclick=e=>{if(e.target.closest('button'))return;state.selected=L.id;renderLayers();renderControls()};
    d.querySelector('.eye').onclick=()=>{L.enabled=!L.enabled;renderLayers();dirty=true;commit()};
    d.querySelector('.dup').onclick=()=>{const c=JSON.parse(JSON.stringify(L));c.id=uid++;delete c.g;delete c.lk;state.layers.splice(state.layers.indexOf(L)+1,0,c);state.selected=c.id;renderLayers();renderControls();dirty=true;commit()};
    d.querySelector('.del').onclick=()=>{state.layers.splice(state.layers.indexOf(L),1);if(state.selected===L.id)state.selected=state.layers.length?state.layers[state.layers.length-1].id:null;renderLayers();renderControls();dirty=true;commit()};
    d.ondragstart=e=>{e.dataTransfer.setData('text/layer',L.id);e.dataTransfer.effectAllowed='move'};
    d.ondragover=e=>{if(e.dataTransfer.types.includes('text/layer')){e.preventDefault();d.classList.add('drag-over')}};
    d.ondragleave=()=>d.classList.remove('drag-over');
    d.ondrop=e=>{e.preventDefault();e.stopPropagation();d.classList.remove('drag-over');const id=+e.dataTransfer.getData('text/layer');if(id===L.id)return;
      const from=state.layers.findIndex(x=>x.id===id);const [m]=state.layers.splice(from,1);const to=state.layers.indexOf(L);state.layers.splice(to+1,0,m);renderLayers();dirty=true;commit()};
    box.appendChild(d);
  });
}

function rangeCtl(label,min,max,step,val,onInput,onCommit,def){
  const w=document.createElement('div');w.className='ctl';
  const lb=document.createElement('label');lb.textContent=label;const v=document.createElement('input');v.className='v';v.value=fmtNum(val,step);lb.appendChild(v);
  const r=document.createElement('input');r.type='range';r.setAttribute('aria-label',label);v.setAttribute('aria-label',label+' value');r.min=min;r.max=max;r.step=step;r.value=val;
  const at=v=>(v-min)/(max-min)*100,zero=min<0&&max>0?at(0):0,paint=()=>{r.style.setProperty('--a',Math.min(at(r.value),zero)+'%');r.style.setProperty('--p',Math.max(at(r.value),zero)+'%')};paint();
  r.oninput=()=>{v.value=fmtNum(+r.value,step);paint();onInput(+r.value)};r.onchange=()=>onCommit&&onCommit();
  r.ondblclick=()=>{if(def===undefined)return;r.value=def;r.oninput();onCommit&&onCommit()};
  v.onchange=()=>{let n=parseFloat(v.value);if(isNaN(n))n=+r.value;n=clamp(n,min,max);r.value=n;v.value=fmtNum(n,step);paint();onInput(n);onCommit&&onCommit()};
  w.append(lb,r);return w;
}
function fmtNum(n,step){const d=String(step).includes('.')?String(step).split('.')[1].length:0;return(+n).toFixed(d)}
function segCtl(label,opts,val,onSet){
  const w=document.createElement('div');w.className='ctl';if(label){const lb=document.createElement('label');lb.textContent=label;w.appendChild(lb)}
  const s=document.createElement('div');s.className='seg';
  opts.forEach((o,i)=>{const b=document.createElement('button');b.textContent=o.trim();if(i===val)b.className='on';b.onclick=()=>{s.querySelectorAll('button').forEach(x=>x.className='');b.className='on';onSet(i)};s.appendChild(b)});
  w.appendChild(s);return w;
}
function xyCtl(p,L){
  const w=document.createElement('div');w.className='ctl';
  const lb=document.createElement('label');lb.textContent=p.l;const v=document.createElement('span');v.className='v';v.style.width='auto';lb.appendChild(v);
  const pad=document.createElement('div');pad.className='xypad';pad.innerHTML='<i></i><b></b><em class="xl"></em><em class="yl"></em>';
  pad.querySelector('.xl').textContent=p.xl;pad.querySelector('.yl').textContent=p.yl;
  const dot=pad.querySelector('b');
  const show=()=>{const[x,y]=L.params[p.k];dot.style.left=((x+1)/2*100)+'%';dot.style.top=((1-y)/2*100)+'%';v.textContent=`${x.toFixed(2)}, ${y.toFixed(2)}`};show();
  const set=e=>{const r=pad.getBoundingClientRect();const x=clamp((e.clientX-r.left)/r.width*2-1,-1,1),y=clamp(1-(e.clientY-r.top)/r.height*2,-1,1);L.params[p.k]=[+x.toFixed(3),+y.toFixed(3)];show();dirty=true};
  pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);set(e);pad.onpointermove=set};
  pad.onpointerup=()=>{pad.onpointermove=null;commit()};
  pad.ondblclick=()=>{L.params[p.k]=[...p.v];show();dirty=true;commit()};
  w.append(lb,pad);return w;
}
function renderControls(){
  const box=$('#controls');box.innerHTML='';
  const L=state.layers.find(l=>l.id===state.selected);
  if(!L){box.innerHTML='';return}
  const fx=EFX[L.type];
  const head=document.createElement('div');head.className='ctlhead';
  head.innerHTML=`<b></b><button class="btn sm" id="rndBtn" title="Randomize settings">Shuffle</button><button class="btn sm" id="rstBtn">Reset</button>`;
  head.querySelector('b').textContent=fx.name;box.appendChild(head);
  head.querySelector('#rstBtn').onclick=()=>{fx.params.forEach(p=>L.params[p.k]=Array.isArray(p.v)?[...p.v]:p.v);L.opacity=fx.opacity??1;L.blend=0;delete L.str;renderControls();dirty=true;commit()};
  head.querySelector('#rndBtn').onclick=()=>{fx.params.forEach(p=>{if(p.t==='range'){const n=Math.round((p.min+Math.random()*(p.max-p.min))/p.step)*p.step;L.params[p.k]=+(p.v+(n-p.v)*.6).toFixed(4)}else if(p.t==='select'&&p.k!=='set')L.params[p.k]=Math.floor(Math.random()*p.opts.length);else if(p.t==='xy')L.params[p.k]=[+(Math.random()*1.2-.6).toFixed(2),+(Math.random()*1.2-.6).toFixed(2)];else if(p.t==='color')L.params[p.k]='#'+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,'0')});renderControls();dirty=true;commit()};
  {const w=document.createElement('div');w.className='ctl';w.innerHTML='<label>Blend</label><select class="in"></select>';const sel=w.querySelector('select');
   BLENDS.forEach((b,i)=>{const o=document.createElement('option');o.value=i;o.textContent=b;sel.appendChild(o)});sel.value=L.blend|0;sel.onchange=()=>{L.blend=+sel.value;dirty=true;commit()};box.appendChild(w)}
  box.appendChild(rangeCtl('Opacity',0,1,.01,L.opacity,v=>{L.opacity=v;dirty=true},commit,fx.opacity??1));
  fx.params.forEach(p=>{
    const val=L.params[p.k];
    if(p.t==='range')box.appendChild(rangeCtl(p.l,p.min,p.max,p.step,val,v=>{L.params[p.k]=v;dirty=true},commit,p.v));
    else if(p.t==='select')box.appendChild(segCtl(p.l,p.opts,val,i=>{L.params[p.k]=i;dirty=true;commit()}));
    else if(p.t==='toggle'){const w=document.createElement('div');w.className='ctl';w.innerHTML=`<div class="tl"><span></span><button class="toggle${val>.5?' on':''}"></button></div>`;w.querySelector('span').textContent=p.l;const b=w.querySelector('button');b.setAttribute('aria-label',p.l);b.onclick=()=>{L.params[p.k]=L.params[p.k]>.5?0:1;b.classList.toggle('on');dirty=true;commit()};box.appendChild(w)}
    else if(p.t==='xy')box.appendChild(xyCtl(p,L));
    else if(p.t==='color'){const w=document.createElement('div');w.className='ctl';w.innerHTML=`<div class="tl"><span></span><span class="sw"><span class="hex"></span><input type="color"></span></div>`;w.querySelector('span').textContent=p.l;const i=w.querySelector('input'),hx=w.querySelector('.hex');i.value=val;hx.textContent=val;i.oninput=()=>{L.params[p.k]=i.value;hx.textContent=i.value;dirty=true};i.onchange=commit;box.appendChild(w)}
  });
}

/* ============================ CROP ============================ */
const ASPECTS=['original','free','1:1','4:5','4:3','3:4','3:2','2:3','16:9','9:16'];
function renderCrop(){
  const seg=$('#aspectSeg');seg.innerHTML='';
  ASPECTS.forEach(a=>{const b=el('button','',a==='original'?'Original':a==='free'?'Free':a),on=state.crop.aspect===a;if(on)b.className='on';b.setAttribute('aria-pressed',on);b.onclick=()=>{state.crop.aspect=a;renderCrop();dirty=true;updDims();commit();refreshProxy(500)};seg.appendChild(b)});
  $('#freeRow').style.display=state.crop.aspect==='free'?'':'none';$('#freeW').value=state.crop.fw;$('#freeH').value=state.crop.fh;
  const cc=$('#cropCtl');cc.innerHTML='';const done=()=>{commit();refreshProxy(500)};
  cc.appendChild(rangeCtl('Zoom',1,5,.01,state.crop.zoom,v=>{state.crop.zoom=v;dirty=true;updDims()},done,1));
  cc.appendChild(rangeCtl('Position X',-1,1,.01,state.crop.x,v=>{state.crop.x=v;dirty=true},done,0));
  cc.appendChild(rangeCtl('Position Y',-1,1,.01,state.crop.y,v=>{state.crop.y=v;dirty=true},done,0));
}
$('#freeW').onchange=$('#freeH').onchange=()=>{state.crop.fw=Math.max(1,+$('#freeW').value||1);state.crop.fh=Math.max(1,+$('#freeH').value||1);dirty=true;updDims();commit();refreshProxy(500)};
$('#rotateBtn').onclick=$('#rotate2').onclick=()=>{state.crop.rot=((state.crop.rot||0)+1)%4;[state.crop.x,state.crop.y]=[-state.crop.y,state.crop.x];renderCrop();updDims();dirty=true;commit();refreshProxy(400)};
function setCropping(on){body.classList.toggle('cropping',on);$('#cropBtn').classList.toggle('on',on);$('#cropBtn').setAttribute('aria-pressed',on);if(on){$('#opts').innerHTML='';renderCrop()}else syncPick();dirty=true}
$('#cropBtn').onclick=()=>setCropping(!has('cropping'));
$('#cropDone').onclick=()=>setCropping(false);

/* ============================ APPLYING LOOKS ============================ */
let tab='presets',adjKey='brightness';
const ORDER={a:0,p:1,e:2,f:3},rank=l=>l.g?ORDER[l.g]:4,TAB_G={presets:'p',filters:'f',effects:'e',adjust:'a'};
const inGroup=g=>state.layers.filter(l=>l.g===g);
/* effects that only move over time start moving when they land on a video */
function liveUp(L){const lv=EFX[L.type].live;if(lv&&media&&media.kind==='video')for(const k in lv)if(!L.params[k])L.params[k]=lv[k];return L}
function lookLayers(ls){return ls.filter(l=>EFX[Array.isArray(l)?l[0]:l.type]).map(l=>liveUp(Array.isArray(l)?mkLayer(l[0],l[1]):Object.assign(mkLayer(l.type,l.params),{enabled:l.enabled!==false,opacity:l.opacity??1,blend:l.blend|0},l.mix?{mix:l.mix}:{})))}
function putGroup(g,ls,lk){ls.forEach(l=>{l.g=g;l.lk=lk});state.layers=state.layers.filter(l=>l.g!==g);let i=state.layers.findIndex(l=>rank(l)>ORDER[g]);if(i<0)i=state.layers.length;state.layers.splice(i,0,...ls)}
function layersChanged(sel){const s=sel||state.layers[state.layers.length-1];state.selected=s?s.id:null;renderLayers();renderControls();dirty=true}
function putLook(look){ // changes the layers only; the caller draws and commits
  if(look.kind==='c'){state.layers=inGroup('a');putGroup('e',lookLayers([look.parts.e]),look.id);putGroup('f',lookLayers([look.parts.f]),look.id);return}
  if(look.kind==='p'){state.layers=look.own?[]:inGroup('a');putGroup('p',lookLayers(look.layers),look.id);return}
  putGroup(look.kind,lookLayers(look.layers),look.id);
}
function applyLook(look){putLook(look);noteRecent(look.id);layersChanged();commit();if(look.kind==='p')markRecent()}
function clearGroup(g){state.layers=state.layers.filter(l=>l.g!==g);layersChanged();commit()}
const current=g=>{const l=inGroup(g)[0];return l&&l.lk};

/* Randomize: a real look, nudged. Keeps Adjust, because that corrects the photo rather than styling it. */
const pickOne=a=>a[Math.floor(Math.random()*a.length)];
function nudge(L,by){EFX[L.type].params.forEach(p=>{const v=L.params[p.k];if(p.t==='range'&&!/^(speed|spin|flow|cx|cy)$/.test(p.k)){const n=/^(seed|angle)$/.test(p.k)?p.min+Math.random()*(p.max-p.min):v*(1+(Math.random()*2-1)*by);L.params[p.k]=+clamp(Math.round(n/p.step)*p.step,p.min,p.max).toFixed(4)}
  else if(p.t==='select'&&/^(stock|style|shape|order)$/.test(p.k)&&p.opts.length>1)L.params[p.k]=Math.floor(Math.random()*p.opts.length);
  else if(p.t==='color'&&L.type==='gradmap'){const h=Math.random();L.params[p.k]=hsl(h,p.k==='shadow'?.6:.85,p.k==='shadow'?.1:p.k==='mid'?.5:.85)}})}
function hsl(h,s,l){const f=n=>{const k=(n+h*12)%12,a=s*Math.min(l,1-l);return Math.round((l-a*Math.max(-1,Math.min(k-3,9-k,1)))*255).toString(16).padStart(2,'0')};return'#'+f(0)+f(8)+f(4)}
const WILD=['e-kaleido','e-ascii','e-led','e-edges','e-twirl','e-zoomblur'];
$('#shuffleBtn').onclick=()=>{
  const was=current('p');
  if(Math.random()<.5){const look=pickOne(PRESETS.filter(p=>p.id!==was));putLook(look);inGroup('p').forEach(L=>nudge(L,.3))}
  else{state.layers=inGroup('a');const f=pickOne(FILTERS.filter(l=>!/invert|threshold/.test(l.id))),e=pickOne(EFFECT_LOOKS.filter(l=>Math.random()<.4||!WILD.includes(l.id)));
    putGroup('e',lookLayers(e.layers),e.id);putGroup('f',lookLayers(f.layers),f.id);inGroup('e').forEach(L=>nudge(L,.45));inGroup('f').forEach(L=>nudge(L,.25))}
  layersChanged();commit();const names=[...new Set(state.layers.filter(l=>l.lk).map(l=>lookById(l.lk)).filter(Boolean).map(l=>l.name))];toast(names.join(' + '));
};

/* ============================ PICKER ============================ */
/* the setting the slider moves for each effect; any effect not listed uses its strength */
const DRIVE={posterize:'levels',threshold:'level',blur:'radius',motion:'length',zoomblur:'strength',bloom:'intensity',vignette:'amount',halftone:'size',dither:'pixel',ascii:'cell',pixelate:'size',led:'cell',edges:'thickness',wave:'amp',liquify:'amount',twirl:'angle',bulge:'strength',kaleido:'segments',rgbsplit:'amount',crt:'curve',grain:'amount',glitch:'amount',slices:'shift',leak:'amount',tilt:'radius',echo:'spread',chrome:'bands'};
const paramOf=(type,k)=>EFX[type].params.find(p=>p.k===k);
/* Adjust sliders all read -100 to 100, or 0 to 100 where only one direction makes sense */
const adjFrac=(p,v)=>v>=p.v?(v-p.v)/(p.max-p.v):(v-p.v)/(p.v-p.min);
function driver(){
  if(tab==='adjust'){const p=paramOf('adjust',adjKey),one=p.min===p.v;return{l:p.l,min:one?0:-100,max:100,step:1,v:0,zero:one?0:50,get:()=>{const L=inGroup('a')[0];return Math.round(adjFrac(p,L?L.params[p.k]:p.v)*100)},
    set:n=>{const f=n/100,v=+(p.v+f*(f>=0?p.max-p.v:p.v-p.min)).toFixed(4);let L=inGroup('a')[0];if(L){L.params[p.k]=v;return}L=mkLayer('adjust',{[p.k]:v});putGroup('a',[L]);if(!state.selected)state.selected=L.id;renderLayers()}}}
  const ls=inGroup(TAB_G[tab]);if(!ls.length)return null;
  const k=tab==='effects'&&ls.length===1&&DRIVE[ls[0].type];
  if(k){const p=paramOf(ls[0].type,k);return{...p,get:()=>ls[0].params[k],set:v=>{ls[0].params[k]=v}}}
  return{l:'Intensity',min:0,max:100,step:1,v:100,get:()=>Math.round((ls[0].str??1)*100),set:v=>ls.forEach(l=>l.str=v/100)};
}
const amt=$('#amt');
function paintAmount(d){
  const x=(amt.value-d.min)/(d.max-d.min)*100,z=d.zero||0;amt.style.setProperty('--a',Math.min(x,z)+'%');amt.style.setProperty('--p',Math.max(x,z)+'%');$('#amtVal').textContent=fmtNum(+amt.value,d.step);
  if(tab==='adjust')paintDials();
}
function syncPick(){
  const d=driver(),g=TAB_G[tab],now=current(g);
  $$('#picks .th-b').forEach(b=>mark(b,tab==='adjust'?b._k===adjKey:b._id?b._id===now:b._none&&!inGroup(g).length));
  for(const s of['#amtName','#amt','#amtVal'])$(s).hidden=!d;$('#amtHint').hidden=!!d;
  $('#amtHint').textContent={presets:'Tap a preset to try it',filters:'Tap a filter to try it',effects:'Tap an effect to try it',adjust:''}[tab];
  if(d){$('#amtName').textContent=d.l;amt.setAttribute('aria-label',d.l);amt.min=d.min;amt.max=d.max;amt.step=d.step;amt.value=d.get();paintAmount(d)}
  const fav=$('#favBtn'),canFav=tab==='presets'&&now&&lookById(now);fav.hidden=!canFav;if(canFav)paintHeart(fav,now);
  $('#saveLook').disabled=!state.layers.length;
  // styles of the chosen filter or effect, e.g. film stocks, float over the photo
  const box=$('#opts'),ls=tab==='adjust'||has('cropping')?[]:inGroup(g),L=ls.length===1&&ls[0],p=L&&EFX[L.type].params.find(q=>q.t==='select');
  const sc=box.scrollLeft;box.innerHTML='';if(!p)return;
  p.opts.forEach((o,i)=>{const on=L.params[p.k]===i,b=el('button',on?'on':'',o.trim());b.setAttribute('aria-pressed',on);b.onclick=()=>{L.params[p.k]=i;renderControls();syncPick();dirty=true;commit()};box.appendChild(b)});
  box.scrollLeft=sc;
}
function mark(b,on){on=!!on;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}
function paintHeart(b,id){const on=isFav(id);b.classList.toggle('fav',on);b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',on?'Remove from favourites':'Add to favourites');b.title=b.getAttribute('aria-label')}
amt.oninput=()=>{const d=driver();if(!d)return;d.set(+amt.value);paintAmount(d);dirty=true};
amt.onchange=()=>{renderControls();commit()};
amt.ondblclick=()=>{const d=driver();if(!d)return;amt.value=d.v;amt.oninput();amt.onchange()};
$('#favBtn').onclick=()=>{const id=current('p');if(!id)return;const on=toggleFav(id);paintHeart($('#favBtn'),id);toast(on?'Added to Favourites':'Removed from Favourites');if(tab==='presets'){const c=pickCat.presets;renderPicks(c==='Favourites')}libDirty()};

const TH=176;
function thumbBtn(name,layersOf){const b=el('button','th-b'),cv=el('canvas','th');cv.width=cv.height=2;b.append(cv,el('span','pn',name));watchThumb(cv,layersOf,TH,TH);return b}
const intoView=b=>b.scrollIntoView({behavior:'smooth',block:'nearest',inline:'center'});
const pickCat={presets:'All',filters:'All',effects:'All'};
function presetSet(cat){
  if(cat==='All')return[...ownLooks(),...PRESETS];if(cat==='Yours')return ownLooks();
  if(cat==='Favourites')return favIds().map(lookById).filter(l=>l&&l.kind==='p');
  if(cat==='Recent')return recentIds().map(lookById).filter(l=>l&&l.kind==='p');
  return PRESETS.filter(p=>p.cat===cat)}
const presetCats=()=>['All',...['Favourites','Recent','Yours'].filter(c=>presetSet(c).length),...COLLECTIONS.map(c=>c[0])];
function renderPicks(keepScroll){
  const box=$('#picks'),cats=$('#cats'),sc=[box.scrollLeft,box.scrollTop],cs=cats.scrollLeft;dropThumbs(box);box.innerHTML='';cats.innerHTML='';box.classList.toggle('dials',tab==='adjust');cats.hidden=tab==='adjust';
  if(tab==='adjust'){EFX.adjust.params.forEach(p=>{const b=el('button','th-b');b._k=p.k;b.append(el('span','dial'),el('span','pn',p.l));b.onclick=()=>{adjKey=p.k;syncPick();intoView(b)};box.appendChild(b)});paintDials();syncPick();return}
  const list=tab==='presets'?presetCats():['All',...(tab==='filters'?FILTER_CATS:FX_CATS)];if(!list.includes(pickCat[tab]))pickCat[tab]='All';
  const cat=pickCat[tab],looks=tab==='presets'?presetSet(cat):(tab==='filters'?FILTERS:EFFECT_LOOKS).filter(l=>cat==='All'||l.cat===cat);
  list.forEach(c=>{const b=el('button',c===cat?'on':'',c);b.setAttribute('aria-pressed',c===cat);b.onclick=()=>{pickCat[tab]=c;renderPicks();$('#cats .on').scrollIntoView({block:'nearest',inline:'center'})};cats.appendChild(b)});
  const none=thumbBtn(tab==='presets'?'Original':'None',()=>[]);none._none=true;none.onclick=()=>{clearGroup(TAB_G[tab]);intoView(none)};box.appendChild(none);
  looks.forEach(look=>{const b=thumbBtn(look.name,()=>lookLayers(look.layers));b._id=look.id;b.title=look.desc;
    b.onclick=()=>{if(!b.classList.contains('on'))applyLook(look);intoView(b)};box.appendChild(b)});
  box.scrollTo(keepScroll?sc[0]:0,keepScroll?sc[1]:0);cats.scrollLeft=cs;syncPick();
}
function markRecent(){if(tab==='presets'&&pickCat.presets!=='Recent'&&![...$('#cats').children].some(c=>c.textContent==='Recent'))renderPicks(true);libDirty()}
function paintDials(){ // each ring fills by how far the setting is from its default
  const L=inGroup('a')[0];
  $$('#picks .th-b').forEach(b=>{const p=paramOf('adjust',b._k),f=adjFrac(p,L?L.params[p.k]:p.v),d=b.querySelector('.dial');
    d.textContent=Math.round(f*100);d.classList.toggle('neg',f<0);d.style.setProperty('--v',(f<0?100+f*100:f*100)+'%')});
}
function setTab(t){tab=t;if(has('cropping'))setCropping(false);$$('#tabs .t').forEach(b=>{b.classList.toggle('on',b.dataset.t===t);b.setAttribute('aria-pressed',b.dataset.t===t)});renderPicks()}
$$('#tabs .t').forEach(b=>b.onclick=()=>{if(tab!==b.dataset.t||has('cropping'))setTab(b.dataset.t)});

/* ---- all settings ---- */
$('#tuneBtn').onclick=()=>{const ls=inGroup(TAB_G[tab]);if(ls.length)state.selected=ls[ls.length-1].id;renderLayers();renderControls();body.classList.add('tuning');$('.tunev .body').scrollTop=0;dirty=true};
$('#tuneDone').onclick=()=>{body.classList.remove('tuning');syncPick();dirty=true};
$('#addFx').onclick=()=>{
  const box=$('#galBody');dropThumbs(box);box.innerHTML='';
  ['Color','Film',...FX_CATS].forEach(cat=>{box.append(el('h3','gcat',cat));const g=el('div','grid');
    EFFECTS.filter(e=>e.cat===cat).forEach(e=>{const b=thumbBtn(e.name,()=>[mkLayer(e.id)]);b.onclick=()=>{closeModal();addLayer(e.id)};g.append(b)});box.append(g)});
  openModal('#gallery')};

/* ---- save the current settings as a preset ---- */
$('#saveLook').onclick=$('#savePreset').onclick=()=>{if(!state.layers.length){toast('Choose a look first');return}
  const cv=$('#saveThumb');renderThumb(cv,320,320,state.layers);$('#presetName').value='';$('#presetNote').textContent='';openModal('#nameModal')};
$('#presetName').oninput=()=>{const n=$('#presetName').value.trim();$('#presetNote').textContent=ownLooks().some(p=>p.name===n)?'You already have a preset with this name. Saving replaces it.':''};
function savePreset(name){
  const st=strengths(state.layers),stamp=Date.now().toString(36);
  const list=store.get(OWN_KEY,[]).filter(p=>p.name!==name);
  list.unshift({name,layers:state.layers.map((l,i)=>({type:l.type,params:l.params,enabled:l.enabled,opacity:st[i].op,blend:l.blend|0,...(st[i].path.length?{mix:st[i].path.map(([id,k])=>[id+'.'+stamp,k])}:{})}))});
  if(!store.set(OWN_KEY,list)){toast('This browser is not letting the page store presets. Check private browsing or storage settings.',true);return}
  const look=lookById('u-'+name);putLook(look);layersChanged();commit();closeModal();body.classList.remove('tuning');pickCat.presets='All';setTab('presets');libDirty();toast('Saved to your presets')}
$('#nameForm').onsubmit=e=>{e.preventDefault();const n=$('#presetName').value.trim();if(!n){$('#presetNote').textContent='Give the preset a name first.';$('#presetName').focus();return}savePreset(n)};
function deletePreset(look){const before=store.get(OWN_KEY,[]);store.set(OWN_KEY,before.filter(p=>p.name!==look.name));const again=()=>{renderPicks(true);libDirty();if(typeof renderLibrary==='function')renderLibrary()};again();toast(`Deleted ${look.name}`,{label:'Undo',run:()=>{store.set(OWN_KEY,before);again()}})}

/* ============================ BEFORE / AFTER ============================ */
const pic=$('#pic'),beforeC=$('#before'),beforeX=beforeC.getContext('2d',{alpha:false});
let splitX=.5,splitWanted=true,beforeKey='';
const lineShown=()=>splitWanted&&!compare&&!has('cropping')&&state.layers.some(l=>l.enabled&&l.opacity*(l.str??1)>0);
function paintBefore(w,h,live){ // the untouched picture, redrawn only when the picture or crop changes
  const on=lineShown();pic.classList.toggle('cmp',on);pic.classList.toggle('orig',compare);
  if(!on||splitX<=0)return;
  const key=[media.id,JSON.stringify(state.crop),w,h].join();if(key===beforeKey&&!live)return;beforeKey=live?'':key;
  render(w,h,curTime(),[]);if(beforeC.width!==w||beforeC.height!==h){beforeC.width=w;beforeC.height=h}beforeX.drawImage(canvas,0,0);
}
function setSplit(v){splitX=clamp(v,0,1);if(splitX<.03)splitX=0;if(splitX>.97)splitX=1;pic.style.setProperty('--x',splitX*100+'%');$('#split').setAttribute('aria-valuenow',Math.round(splitX*100));dirty=true}
function wantSplit(on){splitWanted=on;const b=$('#cmpBtn');b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);dirty=true}
$('#cmpBtn').onclick=()=>{wantSplit(!splitWanted);if(splitWanted){if(splitX<.1||splitX>.9)setSplit(.5);if(!state.layers.length)toast('Choose a look first, then compare')}};
const holdOn=()=>{if(!compare){compare=true;dirty=true}},holdOff=()=>{if(compare){compare=false;dirty=true}};
let grab=null;
pic.addEventListener('pointerdown',e=>{if(e.button)return;pic.setPointerCapture(e.pointerId);const crop=has('cropping');
  grab={x:e.clientX,y:e.clientY,s:splitX,c:{...state.crop},r:cropRect(),moved:false,hold:crop?0:setTimeout(holdOn,280)}});
pic.addEventListener('pointermove',e=>{if(!grab||compare)return;const dx=e.clientX-grab.x,dy=e.clientY-grab.y;if(!grab.moved&&Math.hypot(dx,dy)<4)return;grab.moved=true;clearTimeout(grab.hold);
  const b=pic.getBoundingClientRect();
  if(has('cropping')){const r=grab.r,fx=r.sw-r.cw,fy=r.sh-r.ch; // move the photo inside the crop
    if(fx>1)state.crop.x=clamp(grab.c.x-dx/b.width*r.cw*2/fx,-1,1);if(fy>1)state.crop.y=clamp(grab.c.y-dy/b.height*r.ch*2/fy,-1,1);dirty=true}
  else if(pic.classList.contains('cmp'))setSplit(grab.s+dx/b.width)});
const drop1=()=>{if(!grab)return;clearTimeout(grab.hold);holdOff();if(grab.moved&&has('cropping')){renderCrop();commit();refreshProxy(500)}grab=null};
pic.addEventListener('pointerup',drop1);pic.addEventListener('pointercancel',drop1);pic.addEventListener('contextmenu',e=>e.preventDefault());
$('#split').onkeydown=e=>{const d={ArrowLeft:-.05,ArrowRight:.05}[e.key];if(d){e.preventDefault();setSplit(splitX+d)}};
