"use strict";
/* Opening photos and videos, switching between the two editors, and the video timeline.
   The person's file is only ever read: edits live in the layer list, and exports are new files. */
const vid=$('#vid');
const sess={photo:null,video:null};
const other=m=>m==='photo'?'video':'photo';
const otherMedia=()=>sess[other(mode)]&&sess[other(mode)].media;
const kindMode=k=>k==='video'?'video':'photo';

/* each editor keeps its own file, layers and undo history while you visit the other */
function setMode(m){
  if(m===mode)return;
  sess[mode]={media,snap:snap(),stack:hist.stack,i:hist.i,trim:{...trim}};vid.pause();
  mode=m;const s=sess[m];sess[m]=null;media=s?s.media:null;
  if(s){hist.stack=s.stack;hist.i=s.i;Object.assign(trim,s.trim);restore(s.snap)}
  else{state.layers=[];state.selected=null;state.crop=freshCrop();renderLayers();renderControls();renderCrop();resetHistory()}
  updUndo();beforeKey='';if(media)showMedia();
}
/* put the current media on the card and match the controls to it */
function showMedia(){
  const isV=media.kind==='video';if(!isV||media.el.readyState>=2)uploadSource(media.el,media.w,media.h);
  $('#timeline').classList.toggle('on',isV);body.classList.toggle('is-video',isV);setupExport();renderTrim();
  refreshProxy();dirty=true;videoDirty=true;t0=performance.now();updDims();
}
function dropMedia(m){if(!m)return;if(m.kind==='image'&&m.el.close)m.el.close();if(m.url)URL.revokeObjectURL(m.url)}
/* a new file goes into the editor for its kind; the look you had there stays on */
function openMedia(m){
  setMode(kindMode(m.kind));const old=media;media=m;if(old&&old!==m)dropMedia(old);
  state.crop=freshCrop();body.classList.remove('cropping','tuning');$('#cropBtn').classList.remove('on');setSplit(.5);renderCrop();
  if(m.kind==='video'){trim.a=0;trim.b=m.duration}
  if(pending){const l=lookById(pending);pending=null;if(l){putLook(l);noteRecent(l.id)}}
  state.layers.forEach(liveUp);
  layersChanged();showMedia();resetHistory();setTab(tab);go(mode,true);
  if(!store.get('2222.holdHint',false)){store.set('2222.holdHint',true);setTimeout(()=>toast('Hold the picture to see the original'),900)}
}
let pending=null; // a look chosen before a file was open

const bigFile=n=>n>1.5e9;
async function loadFile(file){
  if(!file||exporting)return;
  const isVid=file.type.startsWith('video/')||/\.(mp4|mov|webm|m4v|mkv)$/i.test(file.name);
  const isImg=file.type.startsWith('image/')||/\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(file.name);
  if(!isVid&&!isImg){toast('That file is not a photo or a video. Try a JPEG, PNG, WebP, MP4, MOV or WebM.',true);return}
  toast(isVid?'Loading video…':'Loading photo…');
  try{
    if(isVid){
      const m=await openVideo(file);if(bigFile(file.size))toast('This is a large file. Trim it before you export to save time.');openMedia(m);
      const p=vid.play();if(p&&p.catch)p.catch(()=>{});
    }else{
      let bmp;try{bmp=await createImageBitmap(file,{imageOrientation:'from-image'})}catch(e){
        const u=URL.createObjectURL(file);bmp=await new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error(/hei[cf]/i.test(file.type+file.name)?'This browser can’t read HEIC photos. Export it as JPEG first.':'This photo could not be read. The file may be damaged.'))};im.src=u})}
      setImage(bmp,file.name,file);
    }
    if(!bigFile(file.size))$('#toast').classList.remove('on');
  }catch(e){toast(e.message||String(e),true)}
}
async function openVideo(file){
  const held=mode==='video'?media:otherMedia(),prev=held&&held.kind==='video'?held:null;
  const url=URL.createObjectURL(file);vid.muted=true;vid.setAttribute('muted','');vid.src=url;vid.load();$('#muteBtn').textContent='Sound off';
  const pp=vid.play();if(pp&&pp.catch)pp.catch(()=>{}); // iPhone Safari only loads a video that is asked to play
  try{
    await new Promise((res,rej)=>{let done=false;const evs=['loadeddata','canplay','playing','timeupdate'];
      const clean=()=>{done=true;evs.forEach(e=>vid.removeEventListener(e,ok));clearTimeout(to);vid.onerror=null};
      const ok=()=>{if(done||!vid.videoWidth)return;clean();res()};evs.forEach(e=>vid.addEventListener(e,ok));
      vid.onerror=()=>{if(done)return;clean();rej(new Error('This browser can’t play that video format. MP4 (H.264) works everywhere.'))};
      const to=setTimeout(()=>{if(done)return;clean();vid.videoWidth?res():rej(new Error('The video took too long to load. Try again, or use a shorter clip.'))},30000)});
  }catch(e){URL.revokeObjectURL(url);if(prev){vid.src=prev.url;vid.load();vid.addEventListener('loadeddata',()=>{videoDirty=true;dirty=true},{once:true})}else vid.removeAttribute('src');throw e}
  if(!isFinite(vid.duration)){vid.currentTime=1e7;await new Promise(r=>{const t=setTimeout(r,3000);vid.addEventListener('durationchange',()=>{if(isFinite(vid.duration)){clearTimeout(t);r()}})})} // recordings without a length in the file
  vid.currentTime=0;
  return{kind:'video',el:vid,w:vid.videoWidth,h:vid.videoHeight,name:file.name,file,url,duration:isFinite(vid.duration)?vid.duration:0};
}
function setImage(src,name,file){
  vid.pause();let w=src.width||src.naturalWidth,h=src.height||src.naturalHeight,pix=src;
  if(Math.max(w,h)>MAXDIM){const s=MAXDIM/Math.max(w,h),c=document.createElement('canvas');c.width=Math.round(w*s);c.height=Math.round(h*s);c.getContext('2d').drawImage(src,0,0,c.width,c.height);if(src.close)src.close();pix=c;w=c.width;h=c.height;toast(`This photo is larger than your graphics card can hold, so it was scaled to ${w}×${h}`)}
  openMedia({kind:'image',el:pix,w,h,name,file});
}
const SAMPLE='sample.jpg'; // the standalone file has this picture inlined
function loadSample(){if(!samplePic){const im=new Image();im.src=SAMPLE;samplePic=im.decode().then(()=>im);samplePic.catch(()=>{samplePic=null})}return samplePic}
async function openSample(){try{setImage(await loadSample(),'sample.jpg',null);media.sample=true}catch(e){toast('The sample photo could not be loaded. Check your connection.',true)}}

/* ---- file input, drop and paste ---- */
$('#file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)loadFile(f);else pending=null};
$('#file').addEventListener('cancel',()=>{pending=null});
function chooseFile(accept){$('#file').accept=accept;$('#file').click()}
$('#openBtn').onclick=()=>chooseFile(mode==='video'?'video/*,.mkv':'image/*');
$('#replaceBtn').onclick=()=>chooseFile('image/*,video/*');
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();body.classList.add('dragging')}});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)body.classList.remove('dragging')});
document.addEventListener('drop',e=>{body.classList.remove('dragging');if(!e.dataTransfer.files.length)return;e.preventDefault();loadFile(e.dataTransfer.files[0])});
document.addEventListener('paste',e=>{const f=[...(e.clipboardData?.files||[])][0];if(f)loadFile(f)});

/* ============================ TIMELINE AND TRIM ============================ */
const trim={a:0,b:0};let scrubbing=false;
const trimmed=()=>media&&media.kind==='video'&&(trim.a>.05||trim.b<media.duration-.05);
function updTimeline(){
  const d=vid.duration||1,t=vid.currentTime;$('#tc').textContent=fmtT(t)+' / '+fmtT(d);
  if(!scrubbing)$('#scrub').value=Math.round(t/d*1000)||0;$('#scrub').style.setProperty('--p',(t/d*100||0)+'%');
  const pi=vid.paused?'play':'pause',pb=$('#playBtn');if(pb._i!==pi){pb._i=pi;pb.innerHTML=icon(pi);pb.setAttribute('aria-label',pi==='play'?'Play':'Pause')}
  if(!vid.paused&&trimmed()&&!scrubbing&&(t>=trim.b-.02||t<trim.a-.1))vid.currentTime=trim.a; // play only the kept part
}
$('#scrub').oninput=()=>{scrubbing=true;vid.currentTime=$('#scrub').value/1000*vid.duration};
$('#scrub').onchange=()=>{scrubbing=false};
vid.addEventListener('seeked',()=>{videoDirty=true;dirty=true});
vid.addEventListener('pause',()=>{dirty=true;if(media&&media.kind==='video')updTimeline()});
$('#playBtn').onclick=()=>{vid.paused?vid.play().catch(()=>{}):vid.pause();updTimeline()};
$('#muteBtn').onclick=()=>{vid.muted=!vid.muted;$('#muteBtn').textContent=vid.muted?'Sound off':'Sound on'};
const tA=$('#trimA'),tB=$('#trimB');
function renderTrim(){if(!media||media.kind!=='video')return;const d=media.duration||0;for(const r of[tA,tB]){r.min=0;r.max=d;r.step=.05}tA.value=trim.a;tB.value=trim.b;
  const box=$('#trimBar');box.style.setProperty('--a',(d?trim.a/d*100:0)+'%');box.style.setProperty('--p',(d?trim.b/d*100:100)+'%');
  $('#trimTxt').textContent=`${fmtT(trim.b-trim.a)} kept`;tA.setAttribute('aria-valuetext',fmtT(trim.a));tB.setAttribute('aria-valuetext',fmtT(trim.b));
  $('#vStart').value=+trim.a.toFixed(2);$('#vEnd').value=+trim.b.toFixed(2);$('#trimBtn').classList.toggle('on',has('trimming'));updDims()}
function setTrim(a,b,show){const d=media.duration||0,gap=Math.min(.2,d);a=clamp(a,0,d-gap);b=clamp(b,a+gap,d);trim.a=a;trim.b=b;renderTrim();if(show!==undefined){vid.pause();vid.currentTime=Math.min(show,Math.max(0,d-.05))}}
tA.oninput=()=>setTrim(Math.min(+tA.value,trim.b-.2),trim.b,Math.min(+tA.value,trim.b-.2));
tB.oninput=()=>setTrim(trim.a,Math.max(+tB.value,trim.a+.2),Math.max(+tB.value,trim.a+.2));
$('#vStart').onchange=$('#vEnd').onchange=()=>setTrim(+$('#vStart').value||0,+$('#vEnd').value||media.duration);
$('#trimBtn').onclick=()=>{body.classList.toggle('trimming');$('#trimBtn').setAttribute('aria-pressed',has('trimming'));renderTrim();dirty=true};
