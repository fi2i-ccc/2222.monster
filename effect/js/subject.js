"use strict";
/* Finds the main subject of a picture, so an effect can light it separately from the background.
   U2-Net (small version) runs in a worker through ONNX Runtime, on the visitor's device; the picture is never sent anywhere.
   The files (about 6 MB to download) load the first time an effect that needs them is used.
   A mask is 320 x 320 bytes, 0 background to 255 subject, stretched over the uncropped, unrotated picture. */
const SUBJECT_BASE=location.protocol==='file:'?'https://2222.monster/effect/':document.baseURI; // the offline copy borrows the files from the site when it can
const SUBJECT_N=320;
const needsSubject=layers=>layers.some(l=>l.enabled&&EFX[l.type]&&EFX[l.type].subject&&l.opacity*(l.str??1)>0);

/* ---- the worker ---- */
let subjectW=null,subjectJobs=new Map(),subjectId=0;
function subjectWorker(){
  if(subjectW)return subjectW;
  const at=f=>new URL('subject/'+f,SUBJECT_BASE).href;
  const src=`import * as ort from ${JSON.stringify(at('ort.wasm.bundle.min.mjs'))};
ort.env.wasm.numThreads=1;let ready;const N=${SUBJECT_N};
onmessage=async({data:{id,px,wasm,model}})=>{if(model){ort.env.wasm.wasmBinary=wasm;ready=ort.InferenceSession.create(model,{executionProviders:['wasm']});ready.catch(()=>{});return}
try{const s=await ready,n=N*N,x=new Float32Array(n*3);let top=1;for(let i=0;i<n*4;i++)if(i%4<3&&px[i]>top)top=px[i];
for(let i=0;i<n;i++){x[i]=(px[i*4]/top-.485)/.229;x[i+n]=(px[i*4+1]/top-.456)/.224;x[i+n*2]=(px[i*4+2]/top-.406)/.225}
const out=(await s.run({[s.inputNames[0]]:new ort.Tensor('float32',x,[1,3,N,N])}))[s.outputNames[0]].data,m=new Uint8Array(n);for(let i=0;i<n;i++)m[i]=out[i]*255;postMessage({id,m},[m.buffer])}
catch(e){postMessage({id,err:String(e&&e.message||e)})}};`;
  const u=URL.createObjectURL(new Blob([src],{type:'text/javascript'})),w=new Worker(u,{type:'module'});
  w.onmessage=({data})=>{const j=subjectJobs.get(data.id);subjectJobs.delete(data.id);if(!j)return;if(!data.err)return j.res(data.m);j.rej(new Error(data.err));stopSubject(new Error(data.err))}; // a fresh worker next time, in case the download failed
  w.onerror=e=>{e.preventDefault&&e.preventDefault();stopSubject(new Error(e.message||'The subject finder could not start'))};
  // the page fetches the two big files and hands them over; the model is base64 in JSON because claude.ai does not serve .onnx files
  const get=async f=>{const a=await fetch(at(f));if(!a.ok)throw new Error(f+' did not load ('+a.status+')');return a};
  w.ready=Promise.all([get('ort-wasm-simd-threaded.wasm').then(a=>a.arrayBuffer()),get('model.json').then(a=>a.json())]).then(([wasm,{onnx}])=>{const model=Uint8Array.from(atob(onnx),c=>c.charCodeAt(0));w.postMessage({wasm,model},[wasm,model.buffer])});
  return subjectW=w;
}
function stopSubject(err){if(subjectW)subjectW.terminate();subjectW=null;const js=[...subjectJobs.values()];subjectJobs.clear();js.forEach(j=>j.rej(err))}
let subjectCv=null;
function findSubject(pic){ // any drawable picture or video frame -> Promise of a mask
  if(!subjectCv){subjectCv=document.createElement('canvas');subjectCv.width=subjectCv.height=SUBJECT_N}
  const x=subjectCv.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(pic,0,0,SUBJECT_N,SUBJECT_N);
  const px=x.getImageData(0,0,SUBJECT_N,SUBJECT_N).data,w=subjectWorker(),id=++subjectId;
  return new Promise((res,rej)=>{subjectJobs.set(id,{res,rej});w.ready.then(()=>w.postMessage({id,px},[px.buffer]),e=>{if(subjectW===w)stopSubject(e);rej(e)})});
}

/* ---- masks per open file: m.subject holds the current one ---- */
let sampleSubject=null;
function loadSampleSubject(){ // the sample photo ships with its mask, so its thumbnails need no download
  return sampleSubject=sampleSubject||(async()=>{const im=new Image();im.src=SAMPLE_MASK;await im.decode();const c=document.createElement('canvas');c.width=c.height=SUBJECT_N;const x=c.getContext('2d');x.drawImage(im,0,0);
    const d=x.getImageData(0,0,SUBJECT_N,SUBJECT_N).data,m=new Uint8Array(SUBJECT_N*SUBJECT_N);for(let i=0;i<m.length;i++)m[i]=d[i*4];return m})().catch(()=>null);
}
const SAMPLE_MASK='subject/sample-mask.png'; // the standalone file has this picture inlined
/* video: ease from one mask to the next, so the light does not flicker */
function easeMask(old,next,k){if(!old)return next;const m=new Uint8Array(next.length);for(let i=0;i<m.length;i++)m[i]=old[i]+(next[i]-old[i])*k+.5;return m}

let subjectSaid=false;
const subjectFailed=e=>{console.error(e);if(!subjectSaid){subjectSaid=true;toast('The subject could not be found on this device, so the flash lights the middle of the picture.',true)}};
/* called by the preview for every frame it draws; asks for a mask when the open file has none, or its video has moved on */
function followSubject(m,t){
  if(m.subjectBusy||m.subjectOff)return;const isV=m.kind==='video';
  if(isV?m.el.readyState<2||(m.subject&&m.subjectT===t):m.subject)return;
  m.subjectBusy=true;let said=0;
  if(!m.subject&&!m.sample)said=setTimeout(()=>toast('Finding the subject…'),250);
  (m.sample?loadSampleSubject().then(s=>s||findSubject(m.el)):findSubject(m.el)).then(s=>{
    const first=!m.subject,jump=isV&&Math.abs(t-(m.subjectT??t))>1;m.subject=easeMask(isV&&!jump?m.subject:null,s,.65);m.subjectT=t;
    if(first&&m===media)subjectThumbs();if(m===media)dirty=true;
  }).catch(e=>{m.subjectOff=true;subjectFailed(e)}).finally(()=>{clearTimeout(said);m.subjectBusy=false;if($('#toast').textContent==='Finding the subject…')$('#toast').classList.remove('on')});
}
/* before an image export: wait for the mask that belongs to exactly this picture */
async function settleSubject(m){
  if(m.subjectOff||(m.kind!=='video'&&m.subject))return;
  try{m.subject=m.sample&&await loadSampleSubject()||await findSubject(m.el);m.subjectT=m.kind==='video'?m.el.currentTime:0}catch(e){m.subjectOff=true;subjectFailed(e)}
}
/* redraw only the thumbnails that light the subject */
function subjectThumbs(){seen.forEach(cv=>{if(needsSubject(cv._ls())){cv._key=-1;wantThumb(cv)}})}
