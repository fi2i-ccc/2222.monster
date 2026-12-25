"use strict";
/* The WebGL2 engine: turns a picture and a list of layers into pixels. Knows nothing about the interface. */
const canvas=$('#gl');
const gl=canvas.getContext('webgl2',{preserveDrawingBuffer:true,premultipliedAlpha:false,antialias:false,alpha:false});
if(!gl){document.body.innerHTML='<div style="padding:40px;font:16px sans-serif;color:#eee">This editor needs WebGL2. Please use a recent Chrome, Edge, Firefox or Safari.</div>';throw new Error('no webgl2')}
const vp=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
const MAXDIM=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),vp[0],vp[1],16384);
const MAXAREA=16384*16384; // conservative browser canvas area cap

const VS=`#version 300 es
out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
const HEAD=`#version 300 es
precision highp float;precision highp int;
in vec2 vUv;out vec4 outColor;
uniform sampler2D uTex,uIn,uAtlas;uniform vec2 uRes;uniform float uTime,uPx,uMix,uLive;uniform int uPass,uPassCount;
uniform float uP[16];uniform vec3 uC[4];
vec4 tex(vec2 uv){return texture(uTex,uv);}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*vnoise(p);p=p*2.03+17.1;a*=.5;}return v;}
vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);float e=1e-10;return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x);}
vec3 hsv2rgb(vec3 c){vec4 K=vec4(1.,2./3.,1./3.,3.);vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www);return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec2 mirror(vec2 u){return 1.-abs(1.-mod(u,2.));}
vec4 gblur(vec2 uv,vec2 dir,float R){if(R<.5)return tex(uv);vec4 a=vec4(0);float w=0.;for(int i=-24;i<=24;i++){float x=float(i)/24.;float k=exp(-x*x*4.5);a+=tex(uv+dir*x*R/uRes)*k;w+=k;}return a/w;}
`;
const TAIL=`uniform int uBlend;
vec3 blendf(vec3 b,vec3 e){if(uBlend==1)return b*e;if(uBlend==2)return 1.-(1.-b)*(1.-e);if(uBlend==3)return mix(2.*b*e,1.-2.*(1.-b)*(1.-e),step(.5,b));
if(uBlend==4)return (1.-2.*e)*b*b+2.*e*b;if(uBlend==5)return min(b,e);if(uBlend==6)return max(b,e);if(uBlend==7)return abs(b-e);
if(uBlend==8){vec3 h=rgb2hsv(e);vec3 r=hsv2rgb(h);return clamp(r+(luma(b)-luma(r)),0.,1.);}if(uBlend==9)return clamp(b+(luma(e)-luma(b)),0.,1.);return e;}
void main(){vec4 e=effect(vUv);if(uPass==uPassCount-1){vec3 b=texture(uIn,vUv).rgb;outColor=vec4(mix(b,blendf(b,e.rgb),uMix),1.);}else outColor=e;}`;
const BLENDS=['Normal','Multiply','Screen','Overlay','Soft light','Darken','Lighten','Difference','Color','Luminosity'];
function compile(fs){
  const mk=(t,s)=>{const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const log=gl.getShaderInfoLog(sh);console.error(log,s);throw new Error(log)}return sh};
  const p=gl.createProgram();gl.attachShader(p,mk(gl.VERTEX_SHADER,VS));gl.attachShader(p,mk(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
  const u={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const nm=gl.getActiveUniform(p,i).name.replace('[0]','');u[nm]=gl.getUniformLocation(p,nm)}
  return{p,u};
}
let progs={};
function getProg(fx){
  if(progs[fx.id])return progs[fx.id];
  let defs='';let ni=0,ci=0;
  fx.params.forEach(p=>{if(p.t==='color')defs+=`#define C_${p.k} uC[${ci++}]\n`;else if(p.t==='xy'){defs+=`#define P_${p.k} vec2(uP[${ni}],uP[${ni+1}])\n`;ni+=2}else defs+=`#define P_${p.k} uP[${ni++}]\n`});
  return progs[fx.id]=compile(HEAD+defs+fx.glsl+'\n'+TAIL);
}
const CROP_FS=`#version 300 es
precision highp float;in vec2 vUv;out vec4 outColor;uniform sampler2D uSrc;uniform vec4 uCrop;uniform int uRot;
void main(){vec2 iu=vec2(vUv.x,1.-vUv.y);vec2 p=uCrop.xy+iu*uCrop.zw;p=uRot==1?vec2(p.y,1.-p.x):uRot==2?1.-p:uRot==3?vec2(1.-p.y,p.x):p;outColor=vec4(texture(uSrc,p).rgb,1.);}`;
const BLIT_FS=`#version 300 es
precision highp float;in vec2 vUv;out vec4 outColor;uniform sampler2D uTex;uniform float uFlip;void main(){outColor=texture(uTex,vec2(vUv.x,mix(vUv.y,1.-vUv.y,uFlip)));}`;
const MIX_FS=`#version 300 es
precision highp float;in vec2 vUv;out vec4 outColor;uniform sampler2D uA,uB;uniform float uK;void main(){outColor=vec4(mix(texture(uA,vUv).rgb,texture(uB,vUv).rgb,uK),1.);}`;
let cropProg,blitProg,mixProg;

function mkTex(){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t}
let srcTex,proxyTex; // the loaded picture at full size, and a small copy that every thumbnail is drawn from
let srcW=1,srcH=1;
let maskTex,maskNow=null; // the subject mask on the card, uploaded again only when it changes
function bindMask(unit,m){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,maskTex);if(m===maskNow)return;maskNow=m;gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,SUBJECT_N,SUBJECT_N,0,gl.RED,gl.UNSIGNED_BYTE,m);gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)}
function uploadSource(el,w,h){gl.bindTexture(gl.TEXTURE_2D,srcTex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,el);srcW=w;srcH=h}

/* ASCII atlas: 16 cols x 4 rows, 64px cells */
let atlasTex;
function drawAtlas(){atlasTex=mkTex();const cs=64,c=document.createElement('canvas');c.width=16*cs;c.height=4*cs;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,c.width,c.height);x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';
 const sets=[' .:-=+*#%@',' ░▒▓█',' 10',' `.-:;=+*?%S#&@$'];
 sets.forEach((s,r)=>{x.font=`${r===1?62:52}px ui-monospace,Menlo,Consolas,monospace`;[...s].forEach((ch,i)=>{if(r===1){const d=[0,.25,.5,.75,1][i];if(d>0){x.globalAlpha=d;x.fillRect(i*cs,r*cs,cs,cs);x.globalAlpha=1}}else x.fillText(ch,i*cs+cs/2,r*cs+cs/2+3)})});
 gl.bindTexture(gl.TEXTURE_2D,atlasTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);}

/* sheet of code, formulas and number columns used by Code Hologram: 4 x 4 tiles, drawn once when first needed */
let codeTex=null;
function getCodeTex(){
 if(codeTex)return codeTex;
 const N=Math.min(MAXDIM,Math.min(screen.width,screen.height)<700?2048:4096),c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,N,N);
 let sd=2222;const rnd=()=>{sd=(sd*1664525+1013904223)>>>0;return sd/4294967296},pick=a=>a[Math.floor(rnd()*a.length)],W='#ffffff';
 const mono='ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace',math='"STIX Two Math","Cambria Math","Times New Roman",Georgia,serif';
 const src=['const field = new Float32Array(n * 4);','for (let i = 0; i < n; i++) {','  phase[i] += omega[i] * dt;','  if (r2 < eps) continue;','  sum += k * exp(-r2 / sigma);','}','return normalize(sum);','function transform(v, m) {','  const w = m[3]*v.x + m[7]*v.y + 1;','  return { x: v.x / w, y: v.y / w };','vec3 ray = normalize(p - eye);','float d = length(q) - 0.25;','while (t < tMax && d > 1e-4) {','  t += d; steps++;','let mesh = build(points, edges);','mesh.update({ time: 0.0166 });','while (queue.length) {','  node = queue.shift();','  visit(node.left, depth + 1);','export default render;','matrix.rotate(theta, [0, 1, 0]);','// integrate velocity','uniform sampler2D uDepth;','gl_FragColor = vec4(c, 1.0);','import { noise } from "./field";','state.push(hash(seed ^ 0x9e37));'];
 const cols=['#ff4a3d','#ffc21a','#3ddc55','#3d7bff','#c65cff','#38d6ff'];
 const code=(X,Y,w,h,fs)=>{x.font=`${fs}px ${mono}`;x.textBaseline='top';x.textAlign='left';let y=Y,ind=0;while(y+fs<Y+h){if(rnd()<.1){y+=fs*1.25;continue}
   if(rnd()<.3)ind=Math.max(0,Math.min(4,ind+(rnd()<.5?1:-1)));let px=X+ind*fs*1.3;const line=pick(src).trim();for(const tk of line.split(/(\s+|[()\[\]{};,.*+=<>/-])/)){if(!tk)continue;const tw=x.measureText(tk).width;if(px+tw>X+w)break;x.fillStyle=/^\w{3,}$/.test(tk)&&rnd()<.42?pick(cols):W;x.fillText(tk,px,y);px+=tw}y+=fs*1.25}
   if(rnd()<.6){x.fillStyle='#aaa';x.fillRect(X-fs*.6,Y,Math.max(1,fs*.08),h)}};
 const nums=(X,Y,w,h,fs,hex)=>{x.font=`${fs}px ${mono}`;x.textBaseline='top';x.textAlign='left';const cw=x.measureText('0').width;for(let y=Y;y+fs<Y+h;y+=fs*1.08){let s='';const n=Math.floor(w/cw);for(let i=0;i<n;i++)s+=i%5===4?' ':hex?'0123456789ABCDEF'[Math.floor(rnd()*16)]:rnd()<.5?'0':'1';x.fillStyle=rnd()<.06?pick(cols):W;x.globalAlpha=.55+rnd()*.45;x.fillText(s,X,y)}x.globalAlpha=1};
 const G=['α','β','γ','θ','λ','μ','σ','φ','ψ','ω','x','y','z','t','k','n','r','∂','∇'],atom=()=>pick([()=>pick(G),()=>pick(G)+pick(['²','³','ₙ','₀','₁','ᵢ']),()=>pick(['f','g','Ψ','Φ','P'])+'('+pick(G)+')',()=>String(1+Math.floor(rnd()*9)),()=>'('+pick(G)+' − '+pick(G)+')²',()=>'e'+pick(['⁻ˣ','ⁱᵗ','²'])])();
 const formula=(X,yc,w,fs)=>{x.textBaseline='middle';x.textAlign='left';x.fillStyle=W;x.strokeStyle=W;x.lineWidth=Math.max(1,fs*.06);let px=X;const F=s=>{x.font=`italic ${s}px ${math}`},put=(s,sz=fs,dy=0)=>{F(sz);x.fillText(s,px,yc+dy);px+=x.measureText(s).width+fs*.12};
   put(pick(['Ψ(x,t)','∇·E','f(x)','Z','∂u/∂t','S','H(p)','β²']));put('=');let first=true;while(px<X+w-fs*3.4){if(!first)put(pick(['+','−','·','+','=']));first=false;const k=rnd();
    if(k<.4){const a=atom()+pick([' + ',' − ',''])+atom(),b=atom()+pick(['',' + '+atom()]),s=fs*.72;F(s);const m=Math.max(x.measureText(a).width,x.measureText(b).width);x.fillText(a,px+(m-x.measureText(a).width)/2,yc-fs*.5);x.fillText(b,px+(m-x.measureText(b).width)/2,yc+fs*.55);x.beginPath();x.moveTo(px-fs*.08,yc);x.lineTo(px+m+fs*.08,yc);x.stroke();px+=m+fs*.25}
    else if(k<.6){const p0=px;put(pick(['∫','∑','∏']),fs*1.7);const p1=px;px=p0+fs*.1;put(pick(['∞','n','1']),fs*.45,-fs*1.05);px=p0+fs*.05;put(pick(['0','i=1','−∞']),fs*.45,fs*1.05);px=p1;put(atom())}
    else if(k<.72){put('√',fs*1.2);const p0=px-fs*.12;put(atom());x.beginPath();x.moveTo(p0,yc-fs*.6);x.lineTo(px,yc-fs*.6);x.stroke()}
    else put(atom())}};
 const T=N/4;for(let i=0;i<16;i++){const X=(i%4)*T,Y=Math.floor(i/4)*T,p=T*.05,w=T-2*p;x.save();x.beginPath();x.rect(X+2,Y+2,T-4,T-4);x.clip();const k=i%8;
  if(k===0||k===5)code(X+p*1.6,Y+p,w-p,w,T*.026);
  else if(k===1){for(let y=.1;y<.95;y+=.15)formula(X+p+rnd()*T*.15,Y+T*y,w*(.5+rnd()*.45),T*.05)}
  else if(k===2){code(X+p*1.6,Y+p,w*.8,w*.45,T*.034);formula(X+p,Y+T*.68,w,T*.06);formula(X+p,Y+T*.86,w*.6,T*.045)}
  else if(k===3){nums(X+p,Y+p,w*.22,w,T*.02,0);nums(X+T*.36,Y+T*.2,w*.09,w*.8,T*.024,1);formula(X+T*.5,Y+T*.3,w*.5,T*.04);formula(X+T*.5,Y+T*.62,w*.45,T*.034)}
  else if(k===4){formula(X+p,Y+T*.25,w,T*.075);formula(X+p,Y+T*.6,w*.8,T*.055);x.fillStyle=W;x.fillRect(X+p,Y+T*.8,w,T*.003)}
  else if(k===6){nums(X+p,Y+p,w*.62,w*.55,T*.017,1);code(X+T*.3,Y+T*.64,w*.62,T*.3,T*.026)}
  else{code(X+p*1.6,Y+p,w*.5,w*.6,T*.022);nums(X+T*.72,Y+p,w*.1,w,T*.022,0);formula(X+p,Y+T*.8,w*.62,T*.045)}
  x.restore()}
 codeTex=mkTex();gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);c.width=c.height=1;
 return codeTex;
}
/* A set of render targets of one size: three to ping-pong between, holds for blending a whole group, and
   small helpers (aux) for effects with stages, whose long side is capped so huge exports stay cheap. */
function mkTarget(w,h){const tex=mkTex();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);return{tex,fb}}
const freeTargets=a=>a.forEach(t=>{gl.deleteTexture(t.tex);gl.deleteFramebuffer(t.fb)});
const newSet=()=>({w:0,h:0,t:[],hold:[],aux:[],aW:0,aH:0});
let mainSet=newSet(),thumbSet=newSet();
function freeSet(S){freeTargets([...S.t,...S.hold,...S.aux]);Object.assign(S,newSet())}
function sizeSet(S,w,h){if(S.w===w&&S.h===h&&S.t.length)return;freeSet(S);S.t=[0,1,2].map(()=>mkTarget(w,h));S.w=w;S.h=h}
function ensureAux(S){const k=Math.min(1,1200/Math.max(S.w,S.h));if(S.aux.length)return;S.aW=Math.max(2,Math.round(S.w*k));S.aH=Math.max(2,Math.round(S.h*k));S.aux=[0,1,2,3].map(()=>mkTarget(S.aW,S.aH))}

/* everything the graphics card holds; runs again if the browser drops the context (phones do this in the background) */
function initGL(){
  gl.bindVertexArray(gl.createVertexArray());
  progs={};cropProg=compile(CROP_FS);blitProg=compile(BLIT_FS);mixProg=compile(MIX_FS);
  srcTex=mkTex();proxyTex=mkTex();maskTex=mkTex();maskNow=null;drawAtlas();codeTex=null;mainSet=newSet();thumbSet=newSet();
}
initGL();

function cropRect(c=state.crop,W=srcW,H=srcH){ // in pixels of the rotated source
  const turned=(c.rot||0)%2,sw=turned?H:W,sh=turned?W:H;const sa=sw/sh;
  let a=sa; if(c.aspect==='free')a=(+c.fw||1)/(+c.fh||1); else if(c.aspect!=='original'){const [x,y]=c.aspect.split(':').map(Number);a=x/y}
  let cw,ch;if(a>sa){cw=sw;ch=sw/a}else{ch=sh;cw=sh*a}
  cw/=c.zoom;ch/=c.zoom;
  const x0=(sw-cw)/2+c.x*(sw-cw)/2, y0=(sh-ch)/2+c.y*(sh-ch)/2;
  return{x0,y0,cw,ch,sw,sh};
}
function baseDims(){const r=cropRect();return[Math.max(2,Math.round(r.cw)),Math.max(2,Math.round(r.ch))]}

/* ---- strength of a group of layers ----
   A look made of one layer fades with that layer's opacity. A look made of several is blended as a whole with the
   picture underneath it, so 50% is half the look and not every step at half. L.mix carries such blends inside a saved look. */
function strengths(layers){
  const n={};layers.forEach(l=>{if(l.g)n[l.g]=(n[l.g]||0)+1});
  return layers.map(L=>{const k=L.str??1,many=n[L.g]>1;return{op:L.opacity*(many?1:k),path:[...(many&&k<1?[['g:'+L.g,k]]:[]),...(L.mix||[])]}});
}

function bindTex(unit,tex,loc){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);loc&&gl.uniform1i(loc,unit)}

/* draw the layers into set S (already sized) and return the target that holds the result */
function drawLayers(S,src,rect,rot,time,layers,px,live,mask){ // mask: where the subject is, see subject.js
  const{w,h}=S,T=S.t;gl.viewport(0,0,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,T[0].fb);gl.useProgram(cropProg.p);bindTex(0,src,cropProg.u.uSrc);
  gl.uniform4f(cropProg.u.uCrop,...rect);gl.uniform1i(cropProg.u.uRot,rot);gl.drawArrays(gl.TRIANGLES,0,3);
  let cur=0;const st=strengths(layers),open=[];
  const closeTo=n=>{while(open.length>n){const o=open.pop(),out=(cur+1)%3;gl.bindFramebuffer(gl.FRAMEBUFFER,T[out].fb);gl.useProgram(mixProg.p);
    bindTex(0,S.hold[open.length].tex,mixProg.u.uA);bindTex(1,T[cur].tex,mixProg.u.uB);gl.uniform1f(mixProg.u.uK,o[1]);gl.drawArrays(gl.TRIANGLES,0,3);cur=out}};
  layers.forEach((L,li)=>{
    const{op,path}=st[li];if(!L.enabled||op<=0)return;const fx=EFX[L.type];if(!fx)return;
    let pr;try{pr=getProg(fx)}catch(e){return}
    let same=0;while(same<open.length&&same<path.length&&open[same][0]===path[same][0])same++;closeTo(same);
    while(open.length<path.length){const i=open.length;if(!S.hold[i])S.hold[i]=mkTarget(w,h);
      gl.bindFramebuffer(gl.FRAMEBUFFER,S.hold[i].fb);gl.useProgram(blitProg.p);bindTex(0,T[cur].tex,blitProg.u.uTex);gl.uniform1f(blitProg.u.uFlip,0);gl.drawArrays(gl.TRIANGLES,0,3);open.push(path[i])}
    gl.useProgram(pr.p);const u=pr.u;
    const nums=new Float32Array(16),cols=new Float32Array(12);let ni=0,ci=0;
    fx.params.forEach(p=>{const v=L.params[p.k];if(p.t==='color'){cols.set(hex2rgb(v),ci*3);ci++}else if(p.t==='xy'){nums[ni++]=+v[0];nums[ni++]=+v[1]}else nums[ni++]=+v});
    if(u.uP)gl.uniform1fv(u.uP,nums);if(u.uC)gl.uniform3fv(u.uC,cols);
    u.uRes&&gl.uniform2f(u.uRes,w,h);u.uTime&&gl.uniform1f(u.uTime,time);u.uPx&&gl.uniform1f(u.uPx,px);u.uMix&&gl.uniform1f(u.uMix,op);u.uLive&&gl.uniform1f(u.uLive,live?1:0);
    const stages=fx.stages,passes=stages?stages.length:fx.passes||1;
    if(stages)ensureAux(S);
    if(fx.code)bindTex(3,getCodeTex(),0),u.uCode&&gl.uniform1i(u.uCode,3);
    if(fx.subject){if(mask){bindMask(3,mask);gl.uniform1i(u.uMask,3)}gl.uniform1f(u.uMOn,mask?1:0);gl.uniform4f(u.uMCrop,...rect);gl.uniform1i(u.uMRot,rot)}
    u.uPassCount&&gl.uniform1i(u.uPassCount,passes);u.uBlend&&gl.uniform1i(u.uBlend,L.blend|0);
    const layerIn=cur;let read=cur;
    for(let p=0;p<passes;p++){
      const ai=stages&&stages[p]!=='full'?+stages[p][1]:-1; // -1 = full-size target, else helper target
      const out=[0,1,2].find(i=>i!==layerIn&&i!==read);
      gl.bindFramebuffer(gl.FRAMEBUFFER,ai<0?T[out].fb:S.aux[ai].fb);
      if(stages){gl.viewport(0,0,ai<0?w:S.aW,ai<0?h:S.aH);S.aux.forEach((a,i)=>bindTex(4+i,i===ai?atlasTex:a.tex,u['uA'+i]))}
      bindTex(1,atlasTex,u.uAtlas);bindTex(2,T[layerIn].tex,u.uIn);bindTex(0,T[read].tex,u.uTex);
      u.uPass&&gl.uniform1i(u.uPass,p);
      gl.drawArrays(gl.TRIANGLES,0,3);if(ai<0)read=out;
    }
    cur=read;
  });
  closeTo(0);return T[cur];
}

/* draw to the visible canvas at w x h: the preview, and every export */
function render(w,h,time,layers){
  w=Math.round(w);h=Math.round(h);sizeSet(mainSet,w,h);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const r=cropRect();
  const out=drawLayers(mainSet,srcTex,[r.x0/r.sw,r.y0/r.sh,r.cw/r.sw,r.ch/r.sh],state.crop.rot||0,time,layers,Math.min(w,h)/1000,media&&media.kind==='video',media&&media.subject);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);gl.useProgram(blitProg.p);bindTex(0,out.tex,blitProg.u.uTex);gl.uniform1f(blitProg.u.uFlip,0);gl.drawArrays(gl.TRIANGLES,0,3);
}

/* ---- thumbnails ----
   Drawn from a small copy of the picture into their own targets, so they never resize or repaint the preview. */
let proxy=null; // {w,h,crop}
function setProxy(source,w,h,crop,focus=.5,owner=null){ // owner: the open file, whose .subject mask fits this picture
  // focus: the height to centre on when a thumbnail crops, 0 top to 1 bottom
  const k=Math.min(1,1024/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(2,Math.round(w*k));c.height=Math.max(2,Math.round(h*k));
  const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(source,0,0,c.width,c.height);
  gl.bindTexture(gl.TEXTURE_2D,proxyTex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
  proxy={w:c.width,h:c.height,crop,focus,owner};
}
let thumbPix=null;
function renderThumb(cv,w,h,layers,view=0){ // fills cv, cropping the picture to its shape
  view=view||{zoom:1,x:.5,y:proxy.focus};const r=cropRect(proxy.crop,proxy.w,proxy.h),a=w/h;let cw=r.cw,ch=r.ch;if(cw/ch>a)cw=ch*a;else ch=cw/a;cw/=view.zoom;ch/=view.zoom;
  const x0=r.x0+clamp(r.cw*view.x-cw/2,0,r.cw-cw),y0=r.y0+clamp(r.ch*view.y-ch/2,0,r.ch-ch);
  sizeSet(thumbSet,w,h);
  const px=Math.min(w,h)/1000*view.zoom*Math.max(1,Math.min(2.4,620/Math.min(w,h))); // coarser than true scale, so dots and pixels still read when small
  const out=drawLayers(thumbSet,proxyTex,[x0/r.sw,y0/r.sh,cw/r.sw,ch/r.sh],proxy.crop.rot||0,1.4,layers,px,false,proxy.owner&&proxy.owner.subject);
  const t=thumbSet.t.find(q=>q!==out);gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.viewport(0,0,w,h);gl.useProgram(blitProg.p);bindTex(0,out.tex,blitProg.u.uTex);gl.uniform1f(blitProg.u.uFlip,1);gl.drawArrays(gl.TRIANGLES,0,3);
  if(!thumbPix||thumbPix.width!==w||thumbPix.height!==h)thumbPix=new ImageData(w,h);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(thumbPix.data.buffer));gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}cv.getContext('2d').putImageData(thumbPix,0,0);
}
