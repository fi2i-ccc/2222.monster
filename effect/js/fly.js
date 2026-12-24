"use strict";
/* The opening screen. Scrolling moves a camera through the sample photo (or the open one) in every preset, while short
   lines sharpen out of a blur letter by letter. The last line opens through its own "o" onto four looks side by side.
   Positions on the timeline are in screens scrolled: 1 = one full height of the opening screen. */
const FLY={len:7.6,words:[.75,1.15],num:[1.5,2.1,3.6,4],last:[4.3,4.8,5.3],zoom:[5.7,7.2],end:[7.1,7.5],camEnd:5.7,gap:.5,far:6.2,intro:2600};
const flyStill=matchMedia('(prefers-reduced-motion:reduce)');
const span=(v,a,b)=>clamp((v-a)/(b-a),0,1),ease=t=>t*t*(3-2*t);
const SHAPES=[[4,5],[3,2],[1,1],[3,4],[16,10]]; // width : height, mixed so the flight does not look like a grid
let fly={cards:[],says:[],on:false,pos:0,t0:0,raf:0,W:0,H:0,mode:''};

/* ---- letters ---- */
function letters(node,text){node.textContent='';node._l=[...text].map(c=>{const i=el('i','',c);node.append(i);return i});return node}
function sharpenTo(node,p){ // 0 = nothing yet, 1 = every letter sharp
  if(node._p===p)return;node._p=p;const L=node._l,soft=4;
  L.forEach((s,i)=>{const t=clamp(p*(L.length+soft)-i,0,soft)/soft;s.style.opacity=t;s.style.filter=t>0&&t<1?`blur(${((1-t)*.28).toFixed(3)}em)`:''});
}
/* the same effect on a page title, once, when the page opens */
function sharpen(node){
  if(flyStill.matches)return;const text=node.textContent;node.setAttribute('aria-label',text);cancelAnimationFrame(node._raf);
  letters(node,text);node._l.forEach(i=>i.style.cssText='display:inline-block;white-space:pre;font-style:normal');const t0=performance.now();
  const step=()=>{const p=span(performance.now()-t0,0,300+text.length*45);sharpenTo(node,p);if(p<1)node._raf=requestAnimationFrame(step);else{node.textContent=text;node._p=undefined}};step();
}

/* ---- build ---- */
function flyBuild(){
  if(fly.mode===mode+!!media)return;fly.mode=mode+!!media;
  const thing=mode==='video'?'video':'photo',box=$('#says');box.innerHTML='';
  const say=(...lines)=>{const s=el('div','say');lines.forEach(([t,cls])=>s.append(letters(el('div',cls||''),t)));box.append(s);return s};
  fly.says=[say(['Your '+thing],['in another light']),say(['0','num'],['presets on '+(media?'your ':'one ')+thing,'sub']),say(['The looks are ready'],['the '+thing+' is yours'])];
  if(!fly.cards.length&&!flyStill.matches)flyCards();flySize();
}
function flyCards(){
  const box=$('#field'),k=Math.min(devicePixelRatio||1,2),long=Math.round(Math.min(720,Math.max(innerWidth,innerHeight)*.34*k));
  // strong colors first, then one preset from each collection in turn, so neighbours never look alike
  const first=['p-night-city','p-code-hologram','p-red-room','p-mercury','p-duotone','p-acid','p-1-bit','p-arcade','p-corner-store','p-risograph'];
  const order=[...first.map(lookById),...PRESETS.map((p,i)=>[(i+1)%4*10+Math.floor(i/4)*7%10,p]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]).filter(p=>!first.includes(p.id))];
  fly.cards=order.map((look,i)=>{
    const[a,b]=SHAPES[i%SHAPES.length],w=Math.round(a>b?long:long*a/b),h=Math.round(a>b?long*b/a:long),c=el('div','fly');
    c.append(watchThumb(el('canvas'),()=>lookLayers(look.layers),w,h,{zoom:[1,1.5,1.15,2.1,1.25][i*3%5],x:[.5,.42,.58][i%3],y:.36}));
    c.onclick=()=>useLook(look);c.title=look.name;box.append(c);
    return{c,shape:[a,b],z:1.35+i*FLY.gap,ang:i*2.39996+.6,rad:.86+(i*.618%1)*.3};
  });
}
function flySize(){
  const sky=$('#sky'),W=fly.W=sky.clientWidth,H=fly.H=sky.clientHeight;if(!W)return;
  fly.fs=Math.min(W*.088,H*.15,104);
  const big=Math.min(Math.max(W,H)*.34,Math.min(W,H)*.62);
  fly.cards.forEach(o=>{const[a,b]=o.shape;o.w=a>b?big:big*a/b;o.h=a>b?big*b/a:big;
    o.c.style.width=o.w+'px';o.c.style.height=o.h+'px';o.c.style.marginLeft=-o.w/2+'px';o.c.style.marginTop=-o.h/2+'px';
    // a rounded rectangle around the words: near photos leave past the edges instead of crossing the middle
    const cx=Math.cos(o.ang),cy=Math.sin(o.ang),r=o.rad/Math.pow(cx**4+cy**4,.25);o.x=cx*r*(W/2+o.w*.35);o.y=cy*r*(H/2+o.h*.35)});
  // where the hole of the "o" sits inside the last line, in em
  const s=fly.says[2],line=s.lastChild;s.style.fontSize='100px';s.style.transform='none';const o=line._l[line._l.map(x=>x.textContent).lastIndexOf('o')];
  const A=s.getBoundingClientRect(),B=o.getBoundingClientRect(),g=document.createElement('canvas').getContext('2d');g.font='500 100px '+getComputedStyle(s).fontFamily;
  const m=g.measureText('o'),asc=m.fontBoundingBoxAscent,desc=m.fontBoundingBoxDescent;
  const base=B.top-A.top+(B.height-(asc+desc))/2+asc,mw=m.actualBoundingBoxRight+m.actualBoundingBoxLeft,mh=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
  fly.o={x:(B.left-A.left+(m.actualBoundingBoxRight-m.actualBoundingBoxLeft)/2)/100,y:(base-(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)/100,rx:mw/200-.05,ry:mh/200-.05,w:A.width/100,h:A.height/100};
  fly.says.forEach(q=>{q.style.fontSize=fly.fs+'px';q._w=q.offsetWidth;q._h=q.offsetHeight});
  flyDraw(true);
}

/* ---- draw one moment ---- */
function flyDraw(force){
  const{W,H,fs}=fly;if(!W)return;const s=flyStill.matches?FLY.len:fly.pos,since=flyStill.matches?1e5:performance.now()-fly.t0;
  const cam=(1-Math.pow(1-span(since,0,FLY.intro),3)-1)*5+span(s,0,FLY.camEnd)*(fly.cards.length*FLY.gap+1.2);
  fly.cards.forEach(o=>{const d=o.z-cam,st=o.c.style,k=1/d;
    const x=o.x*k,y=o.y*k,gone=d<.45||d>FLY.far||Math.abs(x)-o.w*k/2>W/2||Math.abs(y)-o.h*k/2>H/2;
    if(gone){if(o.v!==0){st.visibility='hidden';o.v=0}return}
    const op=ease(span(d,FLY.far,3.4))*span(d,.45,.75);
    if(o.v!==1){st.visibility='visible';o.v=1;st.zIndex=100-Math.round(o.z*2)}
    st.opacity=op.toFixed(3);st.transform=`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${k.toFixed(4)})`;
  });
  const[a,b,c]=fly.says,show=(n,on)=>{n.style.visibility=on?'visible':'hidden'},mid=n=>{n.style.transform=`translate(${(W-n._w)/2}px,${(H*.94-n._h)/2}px)`};
  // first words: come in by themselves, leave with the scroll
  const out=1-span(s,...FLY.words),two=span(since,1100,2300);show(a,out>0);if(out>0){mid(a);sharpenTo(a.firstChild,Math.min(span(since,150,1150),out));sharpenTo(a.lastChild,Math.min(two,out));a.firstChild.classList.toggle('past',two>.05)}
  // the number of presets, counting up
  const[n0,n1,n2,n3]=FLY.num,nIn=span(s,n0,n1),nOut=1-span(s,n2,n3),nOn=nIn>0&&nOut>0;show(b,nOn);
  if(nOn){const v=String(Math.round(ease(span(s,n0,n0+1.4))*PRESETS.length)),num=b.firstChild;if(num.textContent!==v){letters(num,v);num._p=undefined}
    b._w=b.offsetWidth;mid(b);sharpenTo(num,Math.min(span(nIn,0,.4),nOut));sharpenTo(b.lastChild,Math.min(span(nIn,.3,1),nOut))}
  // the last line, then through its "o"
  const[l0,l1,l2]=FLY.last,z=span(s,...FLY.zoom),four=$('#four');show(c,s>l0&&z<1);
  sharpenTo(c.firstChild,span(s,l0,l1));sharpenTo(c.lastChild,span(s,l1,l2));c.firstChild.classList.toggle('past',s>l1+.05);
  const o=fly.o,size=fs*Math.pow(Math.hypot(W/2/o.rx,H/2/o.ry)*1.04/fs,Math.pow(z,1.25)),g=ease(z);
  const ox=(1-g)*((W-o.w*fs)/2+o.x*fs)+g*W/2,oy=(1-g)*((H*.94-o.h*fs)/2+o.y*fs)+g*H/2;
  if(z<1){c.style.fontSize=size+'px';c.style.transform=`translate(${ox-o.x*size}px,${oy-o.y*size}px)`}
  // hidden but not clipped until the zoom starts, so the four looks are drawn ahead of time
  four.style.visibility=z>0?'visible':'hidden';four.style.clipPath=z>0&&z<1?`ellipse(${o.rx*size}px ${o.ry*size}px at ${ox}px ${oy}px)`:'none';
  const e=ease(span(s,...FLY.end));four.style.setProperty('--shade',e);four.inert=e<1;$('#startEnd').style.opacity=e;$('#cue').style.opacity=span(since,2300,2900)*(1-span(s,.05,.4));
}
function flyTick(now){
  fly.raf=0;if(!fly.on)return;const goal=$('#start').scrollTop/(fly.H||1),d=goal-fly.pos,dt=Math.min(60,now-(fly.last||now-16));fly.last=now;
  fly.pos=Math.abs(d)<.0006?goal:fly.pos+d*(1-Math.exp(-dt/85));flyDraw();
  if(fly.pos!==goal||now-fly.t0<3000)fly.raf=requestAnimationFrame(flyTick);else fly.last=0;
}
const flyWake=()=>{if(fly.on&&!fly.raf&&!flyStill.matches)fly.raf=requestAnimationFrame(flyTick)};
function flyOn(on){
  if(on===fly.on)return;fly.on=on;if(!on)return;
  $('#start').scrollTop=0;fly.pos=0;fly.last=0;fly.t0=performance.now();flySize();flyWake();
}
function flyMotion(){$('#start').style.setProperty('--len',flyStill.matches?1:FLY.len+1);if(!fly.on)return;if(!fly.cards.length&&!flyStill.matches)flyCards();flySize();flyWake()}
flyStill.addEventListener('change',flyMotion);flyMotion();
$('#start').addEventListener('scroll',flyWake,{passive:true});
new ResizeObserver(()=>{if(fly.on)flySize()}).observe($('#sky'));
document.fonts&&document.fonts.ready.then(()=>{if(fly.on)flySize()});
