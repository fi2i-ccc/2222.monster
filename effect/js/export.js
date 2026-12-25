"use strict";
/* Exporting: the choices, the progress, the result. Rendering uses the same engine as the preview, at the chosen size. */
const exOpts={type:'image',fmt:'png',q:92,scale:1,vfmt:'mp4',vres:'orig',dur:5,fps:0,vq:'high',audio:true};
function setSeg(sel,v){$$(sel+' button').forEach(b=>{const on=b.dataset.v===String(v);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});$(sel).onseg&&$(sel).onseg(v)}
function bindSeg(sel,fn){const box=$(sel);box.onseg=fn;$$(sel+' button').forEach(b=>{b.setAttribute('aria-pressed',b.classList.contains('on'));b.onclick=()=>setSeg(sel,b.dataset.v)})}
bindSeg('#exType',v=>{exOpts.type=v;$('#exImage').hidden=v!=='image';$('#exVideo').hidden=v!=='video';$('#advImage').hidden=v!=='image'||exOpts.fmt==='png';$('#advVideo').hidden=v!=='video';updDims()});
bindSeg('#exFmt',v=>{exOpts.fmt=v;$('#exQRow').hidden=v==='png';$('#advImage').hidden=v==='png';$('#pngNote').hidden=v!=='png';updDims()});
bindSeg('#exScale',v=>{exOpts.scale=+v;updDims()});
bindSeg('#exQ',v=>setQ(+v));
bindSeg('#vFmt',v=>{exOpts.vfmt=v;updDims()});
bindSeg('#vDur',v=>{exOpts.dur=+v;updDims()});
bindSeg('#vFps',v=>{exOpts.fps=+v;updDims()});
bindSeg('#vQ',v=>{exOpts.vq=v});
function setQ(q){exOpts.q=q;const r=$('#exQn');r.value=q;r.style.setProperty('--p',((q-50)/50*100)+'%');$('#exQv').textContent=q;$$('#exQ button').forEach(b=>{const on=+b.dataset.v===q;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)})}
$('#exQn').oninput=()=>setQ(+$('#exQn').value);setQ(92);
$('#vRes').onchange=()=>{exOpts.vres=$('#vRes').value;updDims()};
$('#vAudio').onclick=()=>{exOpts.audio=!exOpts.audio;$('#vAudio').classList.toggle('on',exOpts.audio);$('#vAudio').setAttribute('aria-pressed',exOpts.audio)};

/* called when the open file changes: a video exports as video, a photo as an image, and each can also do the other */
function setupExport(){
  const isV=media.kind==='video';
  $('#exType [data-v=image]').textContent=isV?'Still frame':'Image';$('#exType [data-v=video]').textContent=isV?'Video':'Video loop';
  $('#vDurRow').hidden=isV;$('#vTrimRow').hidden=!isV;$('#vAudioRow').hidden=!isV;$('#fpsOrig').hidden=!isV;$('#exName').value='';
  if(!isV&&exOpts.fps===0)setSeg('#vFps','30');if(isV)setSeg('#vFps','0');
  setSeg('#exType',isV&&canEncode!==false?'video':'image');
}

/* which video formats this browser can write; asked once, without loading the encoder */
let canEncode=null;
const encP=(async()=>{
  if(typeof VideoEncoder==='undefined'){canEncode=false;return}
  const ok=async c=>{for(const codec of c)try{if((await VideoEncoder.isConfigSupported({codec,width:640,height:360,bitrate:1e6,framerate:30})).supported)return true}catch(e){}return false};
  const[mp4,webm]=await Promise.all([ok(['avc1.42001f','hvc1.1.6.L93.B0','av01.0.04M.08','vp09.00.31.08']),ok(['vp09.00.31.08','av01.0.04M.08','vp8'])]);
  canEncode={mp4,webm};
})().then(()=>{
  if(!canEncode||(!canEncode.mp4&&!canEncode.webm)){canEncode=false;$('#exType [data-v=video]').disabled=true;$('#vidNote').hidden=false;if(exOpts.type==='video')setSeg('#exType','image');return}
  for(const f of['mp4','webm'])if(!canEncode[f]){const b=$(`#vFmt [data-v=${f}]`);b.disabled=true;b.title='This browser can’t write '+f.toUpperCase();$('#fmtNote').hidden=false;$('#fmtNote').textContent=b.title+'.'}
  if(!canEncode.mp4)setSeg('#vFmt','webm');
});

function capDims(w,h){let s=1;if(Math.max(w,h)>MAXDIM)s=MAXDIM/Math.max(w,h);if(w*h*s*s>MAXAREA)s=Math.min(s,Math.sqrt(MAXAREA/(w*h)));return[Math.round(w*s),Math.round(h*s),s<1]}
function imageExportDims(){const[w,h]=baseDims();return capDims(w*exOpts.scale,h*exOpts.scale)}
function videoExportDims(){
  const[w,h]=baseDims();let s=1;const v=exOpts.vres;
  if(v!=='orig'){s=(+v)/Math.min(w,h)}
  let W=w*s,H=h*s;const cap=Math.min(MAXDIM,8192);if(Math.max(W,H)>cap){const k=cap/Math.max(W,H);W*=k;H*=k}
  return[even(W),even(H)];
}
function fillResOptions(){
  const[w,h]=baseDims(),sel=$('#vRes'),cur=exOpts.vres;sel.innerHTML='';
  const opts=[['orig',`Original (${even(w)}×${even(h)})`],['720','720p'],['1080','1080p (Full HD)'],['1440','1440p (2K)'],['2160','2160p (4K)'],['4320','4320p (8K, if supported)']];
  opts.forEach(([v,l])=>{const o=el('option','',l);o.value=v;sel.appendChild(o)});
  sel.value=opts.some(o=>o[0]===cur)?cur:'orig';exOpts.vres=sel.value;
}
function updDims(){
  if(!media){$('#exDims').textContent='';return}
  fillResOptions();const[bw,bh]=baseDims();
  $$('#exScale button').forEach(b=>{const k=+b.dataset.v;b.disabled=k>1&&capDims(bw*k,bh*k)[2]});
  if($('#exScale .on').disabled)return setSeg('#exScale','1');
  const img=exOpts.type==='image',[w,h,capped]=img?imageExportDims():videoExportDims();$('#exName').placeholder=`${baseName()}-${w}x${h}`;
  const big=$$('#exScale button').some(b=>b.disabled);$('#scaleNote').hidden=!big;
  if(img)$('#exDims').textContent=`${w} × ${h} px, ${(w*h/1e6).toFixed(1)} megapixels`+(capped?', the most this device can hold':'');
  else{const len=media.kind==='video'?trim.b-trim.a:exOpts.dur;$('#exDims').textContent=`${w} × ${h} px, ${len.toFixed(1)} seconds, ${exOpts.fps?exOpts.fps+' fps':'original frame rate'}`}
  $('#exportBtn').textContent=img?'Export image':'Export video';
}

/* ---- progress ---- */
let cancelExport=null;
function showProg(title,canCancel){$('#progTitle').textContent=title;$('#progBar').style.width='0';$('#progPct').textContent='0%';$('#progTxt').textContent='Preparing';$('#progCancel').hidden=!canCancel;openModal('#progModal')}
function setProg(p,txt){const n=Math.round(clamp(p,0,1)*100);$('#progBar').style.width=n+'%';$('#progPct').textContent=n+'%';$('#progBox').setAttribute('aria-valuenow',n);$('#progTxt').textContent=txt}
$('#progCancel').onclick=()=>{cancelExport&&cancelExport();$('#progTxt').textContent='Stopping'};

/* ---- where files go ---- */
const hasHost=!!(window.claude&&window.claude.use);
const dlP=hasHost?Promise.resolve(window.claude.use('downloads')).catch(()=>null):Promise.resolve(null);
const canPick=typeof window.showSaveFilePicker==='function';
const MIMES={png:'image/png',jpg:'image/jpeg',webp:'image/webp',mp4:'video/mp4',webm:'video/webm'};
const UA=navigator.userAgent||'';
const isMobile=/iPhone|iPad|iPod|Android/i.test(UA)||(navigator.maxTouchPoints>1&&/Macintosh/.test(UA));
const isIOS=/iPhone|iPad|iPod/i.test(UA)||(navigator.maxTouchPoints>1&&/Macintosh/.test(UA));
const inApp=/Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|Twitter|Snapchat|WhatsApp/i.test(UA);
function curExt(){return exOpts.type==='image'?(exOpts.fmt==='jpeg'?'jpg':exOpts.fmt):exOpts.vfmt}
function baseName(){return(media&&media.name?media.name.replace(/\.[^.]+$/,''):'2222')+'-2222'}
function outName(w,h,ext){const n=$('#exName').value.trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g,'-').replace(/\.(png|jpe?g|webp|mp4|webm)$/i,'');return(n||`${baseName()}-${w}x${h}`)+'.'+ext}
async function pickTarget(name,ext){
  if(!canPick||isMobile)return null;
  try{return await window.showSaveFilePicker({suggestedName:name,types:[{description:ext.toUpperCase()+' file',accept:{[MIMES[ext]]:['.'+ext]}}]})}
  catch(e){if(e&&e.name==='AbortError')throw e;return null}
}
function openExternal(){const u=location.href.replace(/#.*$/,'');
  if(/Android/i.test(UA))location.href='intent://'+u.replace(/^https?:\/\//,'')+'#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(u)+';end';
  else location.href='x-safari-'+u}
if(inApp&&isMobile&&!hasHost){$('#iabBar').hidden=false;$('#iabOpen').textContent=/Android/i.test(UA)?'Open in Chrome':'Open in Safari';$('#iabOpen').onclick=openExternal;$('#iabX').onclick=()=>$('#iabBar').hidden=true}
function linkSave(url,name){const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove()}
/* save the finished file; returns a sentence about where it went, or '' if the person still has to save it */
async function deliver(blob,name,handle,url){
  if(handle){try{const w=await handle.createWritable();await w.write(blob);await w.close();return`Saved as ${handle.name}.`}catch(e){toast('The file could not be written to that folder, so it is downloading instead.',true)}}
  if(hasHost){const ns=await Promise.race([dlP,new Promise(r=>setTimeout(()=>r(null),4000))]);
    if(ns){try{await ns.save({filename:name,data:blob});return'Saved to your downloads.'}catch(e){return''}}}
  if(isMobile)return'';
  linkSave(url,name);return'Saved to your downloads.';
}

/* ---- the result: a preview, where the file went, and a way to save it again ---- */
let saveUrl=null;
async function finish(blob,name,w,h,handle){
  if(saveUrl)URL.revokeObjectURL(saveUrl);saveUrl=URL.createObjectURL(blob);
  const file=new File([blob],name,{type:blob.type||MIMES[name.split('.').pop()]||'application/octet-stream'}),isVid=/^video/.test(file.type);
  setProg(1,'Saving');const where=await deliver(blob,name,handle,saveUrl);
  const pv=$('#savePrev');pv.innerHTML='';
  if(isMobile||w*h<4e7){const m=el(isVid?'video':'img');m.src=saveUrl;if(isVid){m.controls=m.playsInline=m.muted=m.loop=m.autoplay=true}else m.alt='The exported image';pv.append(m)}
  else{const c=el('canvas'),k=900/Math.max(w,h);renderThumb(c,Math.round(w*k),Math.round(h*k),state.layers);pv.append(c)}
  $('#saveTitle').textContent=where?'Export finished':'Ready to save';
  $('#saveName').textContent=`${name}, ${w} × ${h} px, ${(blob.size/1e6).toFixed(1)} MB. ${where}`;
  const canShare=!hasHost&&!!(navigator.canShare&&navigator.share&&(()=>{try{return navigator.canShare({files:[file]})}catch(e){return false}})());
  const sh=$('#saveShare'),dl=$('#saveDl');sh.hidden=!canShare;sh.textContent=isIOS?(isVid?'Save video to Photos or Files':'Save image to Photos or Files'):'Share';
  sh.onclick=async()=>{try{await navigator.share({files:[file]})}catch(e){if(e&&e.name!=='AbortError')toast('The share menu would not open. Use Download instead.',true)}};
  dl.textContent=where?'Download again':'Download file';dl.classList.toggle('primary',!where&&!canShare);sh.classList.toggle('primary',!where);
  dl.onclick=async()=>{if(hasHost){const r=await deliver(blob,name,null,saveUrl);r&&toast(r)}else linkSave(saveUrl,name)};
  let hint='';
  if(isMobile&&!isVid)hint+='You can also press and hold the image and choose “Save to Photos”. ';
  if(isMobile&&inApp)hint+='You are in another app’s browser, which can block saving.';
  else if(isMobile&&!canShare&&isVid)hint+='After downloading, open the video from your downloads to add it to Photos.';
  if(inApp&&isMobile){dl.textContent=/Android/i.test(UA)?'Open in Chrome to save':'Open in Safari to save';dl.onclick=openExternal}
  $('#saveHint').textContent=hint;openModal('#saveModal');
}
$('#saveClose').onclick=()=>{const v=$('#savePrev video');if(v)v.pause();closeModal('#saveModal')};
function failed(msg){$('#errTxt').textContent=msg;openModal('#errModal')}
$('#errRetry').onclick=()=>{updDims();openModal('#exModal')};

/* ---- images ---- */
async function exportImage(handle){
  const[w,h]=imageExportDims();exporting=true;showProg('Exporting image');setProg(.15,`Drawing ${w} × ${h} px`);
  await new Promise(r=>setTimeout(r,60));
  try{
    if(needsSubject(state.layers))await settleSubject(media);
    if(media.kind==='video'&&media.el.readyState>=2)uploadSource(media.el,media.w,media.h);
    while(gl.getError());render(w,h,curTime(),state.layers);
    if(gl.isContextLost()||gl.getError()===gl.OUT_OF_MEMORY)throw new Error('This device ran out of graphics memory at that size. Choose a smaller resolution.');
    setProg(.6,'Writing the '+(exOpts.fmt==='webp'?'WebP':exOpts.fmt.toUpperCase())+' file');
    const blob=await new Promise(r=>canvas.toBlob(r,'image/'+exOpts.fmt,exOpts.q/100));
    if(!blob)throw new Error('The browser could not write an image this large. Choose a smaller resolution.');
    if(exOpts.fmt==='webp'&&blob.type!=='image/webp')toast('This browser can’t write WebP, so the image was saved as PNG.',true);
    const ext=blob.type.split('/')[1].replace('jpeg','jpg');await finish(blob,outName(w,h,ext),w,h,ext===curExt()?handle:null);
  }catch(e){console.error(e);failed(e.message||String(e))}
  finally{exporting=false;dirty=true;videoDirty=true}
}

/* ---- video ---- */
let MB=null;
async function loadMB(){if(MB)return MB;const emb=document.getElementById('mbsrc');
  if(emb){const u=URL.createObjectURL(new Blob([emb.textContent],{type:'text/javascript'}));MB=await import(u)}else MB=await import(new URL('mediabunny.min.mjs',document.baseURI).href);return MB}
async function exportVideo(handle){
  if(typeof VideoEncoder==='undefined')return failed('This browser can’t write video. Use a recent Chrome, Edge, Safari or Firefox.');
  exporting=true;showProg('Exporting video',true);const fmtName=exOpts.vfmt==='mp4'?'MP4':'WebM';
  let canceled=false,wasPlaying=media.kind==='video'&&!media.el.paused;cancelExport=()=>{canceled=true};
  const started=performance.now(),eta=p=>{if(p<.02)return'';const s=(performance.now()-started)/1000;const r=Math.ceil(s/p-s);return r>90?`, about ${Math.round(r/60)} minutes left`:`, about ${r} seconds left`};
  let blob=null,w,h;
  try{
    let mb;try{mb=await loadMB()}catch(e){throw new Error('The video encoder could not be loaded. Check your connection and try again.')}
    [w,h]=videoExportDims();const isMp4=exOpts.vfmt==='mp4';
    const format=isMp4?new mb.Mp4OutputFormat({fastStart:'in-memory'}):new mb.WebMOutputFormat();
    const pref=isMp4?['avc','hevc','av1','vp9']:['vp9','av1','vp8'],codecs=format.getSupportedVideoCodecs();
    const codec=await mb.getFirstEncodableVideoCodec(pref.filter(c=>codecs.includes(c)),{width:w,height:h});
    if(!codec)throw new Error(`This browser can’t write ${fmtName} at ${w} × ${h}. Choose a lower resolution or the other format.`);
    const quality=new mb.Quality(exOpts.vq),output=new mb.Output({format,target:new mb.BufferTarget()}),layers=JSON.parse(JSON.stringify(state.layers));
    if(media.kind==='video'){
      media.el.pause();const lit=needsSubject(layers);let maskT=-1; // follow the subject about ten times a second
      const input=new mb.Input({source:new mb.BlobSource(media.file),formats:mb.ALL_FORMATS}),{a:st,b:en}=trim;
      const conv=await mb.Conversion.init({input,output,
        video:{codec,quality,frameRate:exOpts.fps||undefined,forceTranscode:true,allowTransformationMetadata:false,processedWidth:w,processedHeight:h,
          process:async(sample)=>{const vf=sample.toVideoFrame();
            try{if(lit&&!media.subjectOff&&!(sample.timestamp-maskT<.09)){try{media.subject=easeMask(maskT<0?null:media.subject,await findSubject(vf),.75);maskT=sample.timestamp}catch(e){media.subjectOff=true;subjectFailed(e)}}
              uploadSource(vf,vf.displayWidth,vf.displayHeight)}finally{vf.close()}render(w,h,sample.timestamp,layers);
            return new mb.VideoSample(canvas,{timestamp:sample.timestamp,duration:sample.duration})}},
        audio:exOpts.audio?{}:{discard:true},
        trim:{start:st,end:en}});
      if(!conv.isValid)throw new Error('This video could not be converted: '+conv.discardedTracks.map(d=>d.reason).join(', '));
      cancelExport=()=>{canceled=true;conv.cancel()};if(canceled)conv.cancel();
      conv.onProgress=p=>setProg(p,'Writing '+fmtName+eta(p));
      await conv.execute();
    }else{
      const fps=exOpts.fps||30,n=Math.round(exOpts.dur*fps);
      if(needsSubject(layers))await settleSubject(media);
      render(w,h,0,layers);
      const src=new mb.CanvasSource(canvas,{codec,quality});
      output.addVideoTrack(src,{frameRate:fps});
      await output.start();
      for(let i=0;i<n;i++){
        if(canceled){await output.cancel();break}
        render(w,h,i/fps,layers);await src.add(i/fps,1/fps);
        if(i%5===0)setProg(i/n,`Frame ${i+1} of ${n}${eta(i/n)}`);
      }
      if(!canceled)await output.finalize();
    }
    if(gl.isContextLost())throw new Error('This device ran out of graphics memory at that size. Choose a lower resolution.');
    if(!canceled)blob=new Blob([output.target.buffer],{type:isMp4?'video/mp4':'video/webm'});
  }catch(e){if(!canceled){console.error(e);failed(e.message||String(e))}}
  finally{cancelExport=null;if(media.kind==='image')uploadSource(media.el,media.w,media.h);else srcW=media.w,srcH=media.h}
  try{if(blob)await finish(blob,outName(w,h,exOpts.vfmt),w,h,handle);else if(canceled){closeModal();toast('Export stopped. Nothing was saved.');if(wasPlaying)vid.play().catch(()=>{})}}
  finally{exporting=false;dirty=true;videoDirty=true}
}
$('#exportBtn').onclick=async()=>{if(!media||exporting)return;
  const[w,h]=exOpts.type==='image'?imageExportDims():videoExportDims(),ext=curExt();let handle=null;
  try{handle=await pickTarget(outName(w,h,ext),ext)}catch(e){return}
  exOpts.type==='image'?exportImage(handle):exportVideo(handle)};
$('#exportTop').onclick=()=>{updDims();openModal('#exModal')};
$('#exWhere').textContent=isMobile?'':canPick&&!hasHost?'You choose the folder and name next.':'The file goes to your downloads folder.';
