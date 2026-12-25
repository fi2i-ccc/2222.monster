"use strict";
/* The effect library: every effect is a piece of GLSL plus the settings it exposes. The engine compiles one the first time it is used. */
// param: [key,label,type,(min,max,step,default) | (options[],default) | default]
const R=(k,l,min,max,step,v)=>({k,l,t:'range',min,max,step,v});
const S=(k,l,opts,v=0)=>({k,l,t:'select',opts,v});
const T=(k,l,v=0)=>({k,l,t:'toggle',v});
const C=(k,l,v)=>({k,l,t:'color',v});
const XY=(k,l,v=[0,0],xl='',yl='')=>({k,l,t:'xy',v,xl,yl});

const EFFECTS=[
/* ---------- COLOR ---------- */
{id:'adjust',name:'Adjust',cat:'Color',params:[R('brightness','Brightness',-1,1,.01,0),R('contrast','Contrast',0,3,.01,1),R('saturation','Saturation',0,3,.01,1),R('exposure','Exposure',-2,2,.01,0),R('temperature','Temperature',-1,1,.01,0),R('tint','Tint',-1,1,.01,0),R('highlights','Highlights',-1,1,.01,0),R('shadows','Shadows',-1,1,.01,0),R('sharpness','Sharpness',0,1,.01,0),R('grain','Grain',0,1,.01,0),R('hue','Hue',-180,180,1,0),R('gamma','Gamma',.2,3,.01,1)],
glsl:`vec4 effect(vec2 uv){vec4 c=tex(uv);vec3 r=c.rgb;
if(P_sharpness>0.){vec2 d=max(.75,1.1*uPx)/uRes;vec3 b=(tex(uv+vec2(d.x,0)).rgb+tex(uv-vec2(d.x,0)).rgb+tex(uv+vec2(0,d.y)).rgb+tex(uv-vec2(0,d.y)).rgb)*.25;r=clamp(r+(r-b)*P_sharpness*3.,0.,1.);}
r*=exp2(P_exposure);r=pow(max(r,0.),vec3(1./P_gamma));
if(P_highlights!=0.||P_shadows!=0.){float l=clamp(luma(r),0.,1.);float hi=smoothstep(.35,1.,l),lo=1.-smoothstep(0.,.6,l);float n=l+P_highlights*hi*.32*(P_highlights>0.?1.3-l*.6:l)+P_shadows*lo*(P_shadows>0.?.34*(l+.25):.8*l);r*=max(n,0.)/max(l,.004);r=mix(r,vec3(max(n,0.)),clamp((n-l)*(1.-smoothstep(0.,.08,l)),0.,1.));}
r+=P_brightness;r=(r-.5)*P_contrast+.5;r=clamp(r,0.,1.);
if(P_hue!=0.){vec3 h=rgb2hsv(r);h.x=fract(h.x+P_hue/360.);r=hsv2rgb(h);}r=mix(vec3(luma(r)),r,P_saturation);
r+=vec3(P_temperature,P_temperature*.2,-P_temperature)*.12+vec3(.5,-1.,.5)*P_tint*.1;
if(P_grain>0.){vec2 gp=floor(uv*uRes/max(.6,1.3*uPx));float n=hash12(gp+floor(uTime*24.)*uLive*17.)+hash12(gp*1.37+3.)-1.;r+=n*P_grain*.24*max(1.-abs(luma(r)-.45)*1.2,.25);}
return vec4(clamp(r,0.,1.),c.a);}`},
/* one compact colour grade: most colour filters are this effect with different settings */
{id:'grade',name:'Color Grade',cat:'Color',params:[R('exposure','Exposure',-1,1,.01,0),R('contrast','Contrast',0,2,.01,1),R('sat','Saturation',0,2,.01,1),R('warmth','Warmth',-1,1,.01,0),R('fade','Faded blacks',0,1,.01,0),R('samt','Shadow tint',0,1,.01,0),C('shadow','Shadow color','#123a4a'),R('hamt','Highlight tint',0,1,.01,0),C('high','Highlight color','#ffd9a0')],
glsl:`vec4 effect(vec2 uv){vec3 c=clamp(tex(uv).rgb*exp2(P_exposure),0.,1.);vec3 s=c*c*(3.-2.*c);c=P_contrast>1.?mix(c,s,P_contrast-1.):mix(vec3(.5),c,.4+.6*P_contrast);float l=luma(c);c=mix(vec3(l),c,P_sat);
c+=vec3(.12,.025,-.12)*P_warmth*(.35+.65*l);vec3 sh=C_shadow-luma(C_shadow),hi=C_high-luma(C_high);c+=sh*P_samt*(1.-l)*(1.-l)*1.1;c+=hi*P_hamt*l*1.1;c=c*(1.-P_fade*.22)+(vec3(.5)+sh*P_samt)*P_fade*.2;return vec4(clamp(c,0.,1.),1);}`},
{id:'bw',name:'Black & White',cat:'Color',params:[S('mix','Lens filter',['None','Red','Green','Blue'],0),R('contrast','Contrast',0,2,.01,1),R('bright','Brightness',-.5,.5,.01,0),R('fade','Faded blacks',0,1,.01,0),R('tone','Toning',0,1,.01,0),C('color','Tone color','#8a6a45')],
glsl:`vec4 effect(vec2 uv){vec3 c=tex(uv).rgb;int m=int(P_mix);vec3 w=m==1?vec3(.82,.22,-.04):m==2?vec3(.1,.8,.1):m==3?vec3(.08,.22,.7):vec3(.2126,.7152,.0722);float l=clamp(dot(c,w)+P_bright,0.,1.);float s=l*l*(3.-2.*l);l=P_contrast>1.?mix(l,s*s*(3.-2.*s)*.5+s*.5,P_contrast-1.):mix(.5,l,.4+.6*P_contrast);l=l*(1.-P_fade*.24)+P_fade*.13;
float tl=luma(C_color);vec3 t=l<tl?C_color*l/max(tl,.01):mix(C_color,vec3(1),(l-tl)/max(1.-tl,.01));return vec4(mix(vec3(l),t,P_tone),1);}`},
{id:'gradmap',name:'Gradient Map',cat:'Color',params:[C('shadow','Shadows','#1b0b3a'),C('mid','Midtones','#ff3d7f'),C('high','Highlights','#ffe86b'),T('usemid','Use midtones',1),R('contrast','Contrast',0,3,.01,1),R('offset','Offset',-1,1,.01,0)],
glsl:`vec4 effect(vec2 uv){float l=clamp((luma(tex(uv).rgb)-.5)*P_contrast+.5+P_offset,0.,1.);vec3 r=P_usemid>.5?(l<.5?mix(C_shadow,C_mid,l*2.):mix(C_mid,C_high,l*2.-1.)):mix(C_shadow,C_high,l);return vec4(r,1);}`},
{id:'posterize',name:'Posterize',cat:'Color',params:[R('levels','Levels',2,16,1,5),R('gamma','Gamma',.3,3,.01,1)],
glsl:`vec4 effect(vec2 uv){vec3 c=pow(tex(uv).rgb,vec3(P_gamma));float L=P_levels-1.;c=floor(c*L+.5)/L;return vec4(pow(c,vec3(1./P_gamma)),1);}`},
{id:'threshold',name:'Threshold',cat:'Color',params:[R('level','Level',0,1,.01,.5),R('soft','Softness',0,.5,.01,.02),R('noise','Noise',0,1,.01,0),C('dark','Dark','#0d0d0d'),C('light','Light','#f4f1ea')],
glsl:`vec4 effect(vec2 uv){float l=luma(tex(uv).rgb)+(hash12(uv*uRes)-.5)*P_noise*.5;float m=smoothstep(P_level-P_soft-.0001,P_level+P_soft,l);return vec4(mix(C_dark,C_light,m),1);}`},
{id:'invert',name:'Invert',cat:'Color',params:[S('mode','Mode',['RGB','Lightness only','Hue rotate 180°'])],
glsl:`vec4 effect(vec2 uv){vec3 c=tex(uv).rgb;int m=int(P_mode);if(m==0)c=1.-c;else if(m==1){vec3 h=rgb2hsv(c);h.z=1.-h.z;c=hsv2rgb(h);}else{vec3 h=rgb2hsv(c);h.x=fract(h.x+.5);c=hsv2rgb(h);}return vec4(c,1);}`},
/* ---------- FILM ---------- */
{id:'kodak',name:'Kodak Film',cat:'Film',anim:p=>p.ganim>.5&&p.grain>0,params:[S('stock','Film stock',['Portra 400','Gold 200','Ektar 100','UltraMax 400','Kodachrome 64','Tri-X 400 (B&W)','Disposable','Portra 160'],0),R('strength','Strength',0,1,.01,1),R('exposure','Exposure',-1,1,.01,0),R('fade','Faded blacks',0,1,.01,.3),R('warmth','Warmth',-1,1,.01,0),R('halation','Halation',0,1,.01,.35),R('hradius','Halation size',2,60,.5,14),R('grain','Grain',0,1,.01,.35),R('gsize','Grain size',.5,6,.1,1.3),T('ganim','Animated grain',1),R('vignette','Vignette',0,1,.01,.3)],
glsl:`
const vec3 KLIFT[8]=vec3[8](vec3(.03,.015,0.),vec3(.03,.02,-.01),vec3(-.01,0.,.02),vec3(0.,.025,0.),vec3(-.01,-.01,.025),vec3(0.),vec3(0.,.03,.02),vec3(.01,.01,.015));
const vec3 KGAIN[8]=vec3[8](vec3(1.04,1.,.93),vec3(1.08,1.02,.82),vec3(1.02,1.,.97),vec3(1.06,1.,.86),vec3(1.05,.98,.9),vec3(1.),vec3(1.1,1.03,.85),vec3(1.02,1.,.96));
const float KCON[8]=float[8](.15,.35,.5,.3,.65,.7,.4,.1);
const float KSAT[8]=float[8](.88,1.15,1.4,1.1,1.3,0.,1.15,.82);
vec4 effect(vec2 uv){int s=int(P_stock);vec3 c=tex(uv).rgb;
if(P_halation>0.){vec3 h=vec3(0);float R=P_hradius*uPx;for(int i=0;i<24;i++){float a=float(i)*2.39996;float r=sqrt((float(i)+.5)/24.)*R;vec3 q=tex(uv+vec2(cos(a),sin(a))*r/uRes).rgb;h+=q*smoothstep(.6,.95,luma(q));}h/=24.;c+=h*vec3(1.,.32,.1)*P_halation*1.6;}
c*=exp2(P_exposure);vec3 o=clamp(c,0.,1.);c=o;
c=mix(c,c*c*(3.-2.*c),KCON[s]);float l=luma(c);
c+=KLIFT[s]*(1.-l)*(1.-l)*2.;c*=mix(vec3(1),KGAIN[s],l);
if(s==4){c.r=mix(c.r,c.r*1.08,smoothstep(.3,.7,c.r-max(c.g,c.b)+.4));}
c=mix(vec3(luma(c)),c,KSAT[s]);
c=mix(o,c,P_strength);
c=c*(1.-P_fade*.18)+P_fade*.07;c+=vec3(.045,.01,-.045)*P_warmth;
vec2 d=(uv-.5)*vec2(uRes.x/uRes.y,1.);c*=1.-P_vignette*smoothstep(.3,.95,length(d)*.9);
vec2 gp=floor(uv*uRes/max(.5,P_gsize*uPx));float t=floor(uTime*24.)*P_ganim;float n=hash12(gp+t*17.)+hash12(gp*1.37+t*5.3)-1.;float lw=1.-abs(luma(c)-.45)*1.2;c+=n*P_grain*(s==5?.3:.22)*max(lw,.25);
return vec4(clamp(c,0.,1.),1);}`},
/* ---------- INSTANT ---------- */
{id:'instant',name:'Instant Film',cat:'Film',opacity:.92,anim:p=>p.ganim>.5&&p.grain>0,params:[S('stock','Type',['Fuji FP-100C Warm','Fuji FP-100C','Instax Mini Deep','Instax Mini','Polaroid 690','Polaroid 669'],0),XY('amount','Amount',[0,0],'cool ← → warm','↑ brighter'),R('soft','Softness',0,3,.01,.6),R('vignette','Vignette',0,1,.01,.3),R('grain','Grain',0,1,.01,.22),R('gsize','Grain size',.5,6,.1,1.2),T('ganim','Animated grain',0)],
glsl:`
const vec3 ILIFT[6]=vec3[6](vec3(.035,.02,0.),vec3(0.,.02,.03),vec3(-.01,.012,.035),vec3(0.,.015,.03),vec3(.035,.0,.025),vec3(-.01,.02,.045));
const vec3 IGAIN[6]=vec3[6](vec3(1.08,1.,.86),vec3(.98,1.,1.),vec3(1.,.99,.97),vec3(1.02,1.01,.98),vec3(1.03,.93,.9),vec3(1.06,.97,.88));
const float ICON[6]=float[6](.25,.2,.55,.4,.15,.35);
const float ISAT[6]=float[6](1.05,.82,1.,.95,.7,.95);
const float IEXP[6]=float[6](0.,-.1,-.22,.08,-.3,-.05);
const float IFADE[6]=float[6](.04,.06,.02,.03,.09,.03);
vec4 effect(vec2 uv){int s=int(P_stock);vec2 d=max(.0,P_soft)*1.5*uPx/uRes;
vec3 c=(tex(uv).rgb*4.+tex(uv+vec2(d.x,0)).rgb+tex(uv-vec2(d.x,0)).rgb+tex(uv+vec2(0,d.y)).rgb+tex(uv-vec2(0,d.y)).rgb)/8.;
c=clamp(c*exp2(IEXP[s]+P_amount.y*.6),0.,1.);
c=mix(c,c*c*(3.-2.*c),ICON[s]);float l=luma(c);
c+=ILIFT[s]*(1.-l)*(1.-l)*2.;c*=mix(vec3(1),IGAIN[s],l);
c=mix(vec3(luma(c)),c,ISAT[s]);
c+=vec3(.06,.012,-.06)*P_amount.x;
vec3 ft=s==4?vec3(1.,.72,.9):s==1?vec3(.75,.9,1.):s==2||s==5?vec3(.7,.9,1.):vec3(1.,.93,.85);c=c*(1.-IFADE[s])+ft*IFADE[s];
vec2 q=(uv-.5)*vec2(uRes.x/uRes.y,1.);c*=1.-P_vignette*smoothstep(.3,1.,length(q)*1.05);
vec2 gp=floor(uv*uRes/max(.5,P_gsize*uPx));float t=floor(uTime*24.)*P_ganim;float n=hash12(gp+t*17.)+hash12(gp*1.37+t*5.3)-1.;c+=n*P_grain*.2*max(1.-abs(luma(c)-.45)*1.2,.25);
return vec4(clamp(c,0.,1.),1);}`},
/* ---------- BLUR ---------- */
{id:'blur',name:'Blur',cat:'Blur',passes:2,params:[R('radius','Radius',0,150,.5,12)],
glsl:`vec4 effect(vec2 uv){return gblur(uv,uPass==0?vec2(1,0):vec2(0,1),P_radius*uPx);}`},
{id:'motion',name:'Motion Blur',cat:'Blur',params:[R('angle','Angle',0,360,1,0),R('length','Length',0,300,1,40)],
glsl:`vec4 effect(vec2 uv){float a=radians(P_angle);vec2 d=vec2(cos(a),sin(a))*P_length*uPx/uRes;vec4 s=vec4(0);for(int i=0;i<64;i++){float t=float(i)/63.-.5;s+=tex(uv+d*t);}return s/64.;}`},
{id:'zoomblur',name:'Zoom Blur',cat:'Blur',params:[R('strength','Strength',0,1,.01,.25),R('cx','Center X',0,1,.01,.5),R('cy','Center Y',0,1,.01,.5)],
glsl:`vec4 effect(vec2 uv){vec2 c=vec2(P_cx,1.-P_cy);vec4 s=vec4(0);for(int i=0;i<64;i++){float t=float(i)/63.;s+=tex(c+(uv-c)*(1.-P_strength*t*.5));}return s/64.;}`},
{id:'bloom',name:'Bloom / Glow',cat:'Light',passes:2,params:[R('threshold','Threshold',0,1,.01,.55),R('intensity','Intensity',0,4,.01,1.2),R('radius','Radius',1,150,.5,30),C('tint','Tint','#ffffff')],
glsl:`vec4 effect(vec2 uv){float R=P_radius*uPx;if(uPass==0){vec4 a=vec4(0);float w=0.;for(int i=-24;i<=24;i++){float x=float(i)/24.;float k=exp(-x*x*4.5);vec4 c=tex(uv+vec2(x*R/uRes.x,0));c.rgb*=smoothstep(P_threshold,P_threshold+.15,luma(c.rgb));a+=c*k;w+=k;}return a/w;}
vec4 b=gblur(uv,vec2(0,1),R);vec4 o=texture(uIn,uv);return vec4(o.rgb+b.rgb*P_intensity*C_tint,1);}`},
/* direct flash: lights the subject, lets the room fall dark. uMask comes from subject.js; without one the light falls off from the middle */
{id:'flash',name:'Flash',cat:'Light',subject:true,stages:['a0','a1','a2','a3','a1','full'],params:[R('power','Flash power',-1,1,.01,0),R('dark','Darken background',0,1,.01,.7),R('clean','Remove colored light',0,1,.01,.7),R('crisp','Crispness',0,1,.01,.25),R('spill','Light around subject',0,1,.01,.25)],
glsl:`uniform sampler2D uA0,uA1,uA2,uA3,uMask;uniform vec4 uMCrop;uniform int uMRot;uniform float uMOn;
vec2 toMask(vec2 u){vec2 p=uMCrop.xy+vec2(u.x,1.-u.y)*uMCrop.zw;return uMRot==1?vec2(p.y,1.-p.x):uMRot==2?1.-p:uMRot==3?vec2(1.-p.y,p.x):p;}
float middle(vec2 u){vec2 d=(u-vec2(.5,.48))*vec2(1.5,1.15);return 1.-smoothstep(.2,.85,length(d));}
float rawMask(vec2 u){return uMOn>.5?textureLod(uMask,toMask(u),0.).r:middle(u);}
float firm(float m){return uMOn>.5?smoothstep(.1,.8,m):m;}
// the mask is small: near its edge, compare each pixel with the subject and room colors around it, so the edge follows the picture and hair stays clean
vec3 pure; // the pixel's own color with the room behind it taken out, for hair and soft edges
float subjectAt(vec2 u,vec3 c){pure=c;float m=rawMask(u);if(uMOn<.5)return m;vec2 st=vec2(uMRot%2==1?uMCrop.wz:uMCrop.zw);vec2 d=1./(320.*st);
float lo=m,hi=m;for(int i=0;i<4;i++){float a=float(i)*1.5708+.785;float q=rawMask(u+vec2(cos(a),sin(a))*d*2.5);lo=min(lo,q);hi=max(hi,q);}if(hi-lo<.04)return firm(m);
float s=0.,w=0.,wf=0.,wb=0.;vec3 F=vec3(0),B=vec3(0);for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){vec2 o=u+vec2(x,y)*d;vec3 t=textureLod(uTex,o,0.).rgb,e=t-c;float r2=float(x*x+y*y),q=firm(rawMask(o)),k=exp(-r2*.13-dot(e,e)*55.);s+=q*k;w+=k;
float f=q*q*q,b=(1.-q)*(1.-q)*(1.-q);F+=t*f;wf+=f;B+=t*b;wb+=b;}m=smoothstep(.12,.88,s/w);
if(wf<.8||wb<.8)return m;F/=wf;B/=wb;vec3 v=F-B;float dd=dot(v,v),sure=smoothstep(.02,.12,dd),a=clamp(dot(c-B,v)/max(dd,.0001),0.,1.);pure=mix(c,clamp((c-(1.-a)*B)/max(a,.3),0.,1.),sure);return mix(m,smoothstep(.08,.95,a),sure*.95);}
vec4 soft(sampler2D t,vec2 u,vec2 dir){float R=.075*min(uRes.x,uRes.y);vec4 a=vec4(0);float w=0.;for(int i=-14;i<=14;i++){float x=float(i)/14.;float k=exp(-x*x*4.);a+=textureLod(t,u+dir*x*R/uRes,0.)*k;w+=k;}return a/w;}
vec4 effect(vec2 uv){
if(uPass==0){vec2 d=.25/vec2(textureSize(uA0,0));vec3 c=(tex(uv+d).rgb+tex(uv-d).rgb+tex(uv+vec2(d.x,-d.y)).rgb+tex(uv+vec2(-d.x,d.y)).rgb)*.25;float m=firm(rawMask(uv));return vec4(c*m,m);}
if(uPass==1)return soft(uA0,uv,vec2(1,0));
if(uPass==2)return soft(uA1,uv,vec2(0,1));
// pixel 0: average subject color. pixel 1: how much of the subject is pink and how much is blue; both together mean colored lamps, not colored clothes
if(uPass==3){if(gl_FragCoord.x>2.||gl_FragCoord.y>1.)return vec4(0);vec4 a=vec4(0);vec2 n=vec2(0);for(int y=0;y<24;y++)for(int x=0;x<24;x++){vec4 v=textureLod(uA0,(vec2(x,y)+.5)/24.,0.);a+=v;vec3 e=v.rgb/max(v.a,.05);float b=v.a*smoothstep(.15,.3,e.g);n+=b*vec2(smoothstep(.12,.3,(e.r-e.g)/max(e.r,.05))*smoothstep(-.02,.03,e.b-e.g),smoothstep(.05,.16,(e.b-e.r)/max(e.b,.05)));}
return gl_FragCoord.x<1.?vec4(a.rgb/max(a.a,.01),a.a/576.):vec4(clamp(n/max(a.a,.01)*4.,0.,1.),0,1);}
// the light on each part of the subject: an average of nearby pixels of similar brightness, so cloth, skin and hair stay apart
if(uPass==4){vec4 c=textureLod(uA0,uv,0.);if(c.a<.02)return vec4(0);float l=luma(c.rgb/c.a);vec4 a=vec4(0);vec2 st=.0095*min(uRes.x,uRes.y)/uRes;for(int y=-5;y<=5;y++)for(int x=-5;x<=5;x++){vec4 v=textureLod(uA0,uv+vec2(x,y)*st,0.);float d=luma(v.rgb/max(v.a,.02))-l;float w=exp(-float(x*x+y*y)*.07-d*d*38.);a+=v*w;}return a.a>.0?vec4(a.rgb/a.a,1):vec4(0);}
vec3 c=tex(uv).rgb;float m=subjectAt(uv,c);vec4 nb=textureLod(uA2,uv,0.),av=texelFetch(uA3,ivec2(0),0);vec2 lamps=texelFetch(uA3,ivec2(1,0),0).rg;
if(P_crisp>0.){vec2 d=max(.75,1.3*uPx)/uRes;vec3 b=(tex(uv+vec2(d.x,0)).rgb+tex(uv-vec2(d.x,0)).rgb+tex(uv+vec2(0,d.y)).rgb+tex(uv-vec2(0,d.y)).rgb)*.25;c=clamp(c+(c-b)*P_crisp*1.5*smoothstep(.8,1.,m),0.,1.);pure=mix(pure,c,smoothstep(.8,1.,m));}
vec3 lin=pow(c,vec3(2.2));
vec4 near=textureLod(uA1,uv,0.);vec2 nd=1.5/vec2(textureSize(uA1,0));near+=textureLod(uA1,uv+nd,0.)+textureLod(uA1,uv-nd,0.)+textureLod(uA1,uv+vec2(nd.x,-nd.y),0.)+textureLod(uA1,uv+vec2(-nd.x,nd.y),0.);
vec3 zone=near.a>.5?near.rgb/near.a:pure;float zl=clamp(luma(zone),.02,1.);
// colored lamps: work out what this part would look like in white light, and shift the whole part there. Lips, blush and patterns keep their difference
vec3 own=pow(pure,vec3(2.2)),k=pow(max(zone,.004),vec3(2.2));k/=max(luma(k),.0002);float rg=k.r/max(k.g,.02),bg=k.b/max(k.g,.02);
float dim=1.-smoothstep(.3,.45,zl),skin=smoothstep(1.75,2.25,rg-max(0.,bg-1.05)*1.6);
vec3 aim=mix(vec3(.985,1.,1.045),vec3(1.58,.86,.735),skin);aim=mix(aim,mix(vec3(1),vec3(1.5,.86,.88),smoothstep(1.1,1.6,rg)),dim);
float plain=smoothstep(1.25,1.5,rg)*(1.-smoothstep(.88,1.,bg));aim=mix(aim,k,plain); // warm but not pink: that is the cloth's own color
float mixed=smoothstep(.1,.45,sqrt(lamps.x*lamps.y))*min(1.,P_clean*1.4);vec3 q=own*pow(clamp(aim/max(k,.05),.3,3.),vec3(mixed*.94));q*=luma(own)/max(luma(q),.0005);
float pr=pure.r/max(pure.g,.02);q=mix(q,aim*luma(own),mixed*(1.-skin)*(1.-dim)*(1.-plain)*(1.-smoothstep(1.4,1.7,pr))*.88);
float lips=smoothstep(1.35,1.9,(q.r/max(q.g,.0005))/(aim.r/aim.g));q=mix(q,aim*luma(own)*vec3(1.03,.99,.99),mixed*skin*(1.-lips)*.7); // even skin, lips left alone
// the flash: set the exposure, then even out the shading of each part while its fine detail stays
float mean=clamp(luma(av.rgb),.12,.9);float g=clamp(pow(.5/mean,1.1),.8,3.)*exp2(P_power*1.3+.1);
float zb=1.-exp(-pow(zl,2.2)*g*1.25)*1.;zb=pow(clamp(zb/(1.-exp(-1.25*max(g,1.))),0.,1.),1./2.2);
float zt=1.-pow(1.-zb,mix(1.,1.45,smoothstep(.36,.55,zb)));zt*=mix(.45,1.,smoothstep(0.,.27,zb));zt=min(zt,.95);
float warm=max(skin*mixed,smoothstep(1.08,1.28,rg)*(1.-smoothstep(.95,1.1,bg)));float cap=mix(.3,.21,mixed);zt=mix(zt,zt<.58?zt:.58+cap*(1.-exp(-(zt-.58)/cap)),warm*mix(.8,1.,mixed));zt=mix(zt,min(zt,zl),plain*mixed*.75); // skin stops short of white, so the face keeps its color
vec3 s=pow(max(q,0.),vec3(1./2.2));float dl=luma(s),dt=dl/zl;float o=zt*pow(max(dt,.001),mix(1.12,.8,smoothstep(.2,.6,zt)));o=o<.85?o:.85+.15*(1.-exp(-(o-.85)/.15));s*=o/max(dl,.003);float over=max(s.r,max(s.g,s.b));s=mix(s,vec3(o),clamp((over-1.)/max(over-o,.001),0.,1.)*step(1.,over));s=clamp(s,0.,1.);
// the room: too far away for the flash; only lamps and lit surfaces stay visible
float l=luma(c);float keep=smoothstep(.5,.92,l);float dk=exp2(-P_dark*mix(4.6,.3,keep)+P_spill*2.2*smoothstep(.0,.6,nb.a)*P_dark);
vec3 r=pow(lin*dk,vec3(1./2.2));r=mix(r,r*r*(3.-2.*r),P_dark);r=mix(vec3(luma(r)),r,1.-.2*P_dark);r=max(r-.028*P_dark*(1.-smoothstep(.0,.3,luma(r))),0.);
return vec4(clamp(mix(r,s,m),0.,1.),1);}`},
{id:'sharpen',name:'Sharpen',cat:'Color',params:[R('amount','Amount',0,5,.01,1),R('radius','Radius',.3,10,.1,1.2)],
glsl:`vec4 effect(vec2 uv){vec2 d=max(.5,P_radius*uPx)/uRes;vec4 c=tex(uv);vec4 b=(tex(uv+vec2(d.x,0))+tex(uv-vec2(d.x,0))+tex(uv+vec2(0,d.y))+tex(uv-vec2(0,d.y)))*.25;return vec4(clamp(c.rgb+(c.rgb-b.rgb)*P_amount,0.,1.),1);}`},
{id:'vignette',name:'Vignette',cat:'Light',params:[R('amount','Amount',0,1,.01,.6),R('size','Size',0,1,.01,.35),R('soft','Softness',.01,1.5,.01,.7),R('round','Roundness',0,1,.01,1),C('color','Color','#000000')],
glsl:`vec4 effect(vec2 uv){vec4 c=tex(uv);vec2 d=uv-.5;d.x*=mix(1.,uRes.x/uRes.y,P_round);float r=length(d)*1.4142/mix(1.,max(1.,uRes.x/uRes.y),P_round*.5);float v=smoothstep(P_size,P_size+P_soft,r);return vec4(mix(c.rgb,C_color,v*P_amount),1);}`},
/* ---------- STYLIZE ---------- */
{id:'halftone',name:'Halftone',cat:'Print & pixel',params:[R('size','Dot size',2,120,.5,10),R('angle','Angle',0,90,1,45),S('mode','Mode',['Mono','CMYK','Color dots'],0),R('scale','Dot scale',.2,2,.01,1),R('smooth','Softness',0,1,.01,.15),R('contrast','Contrast',0,3,.01,1),C('ink','Ink','#111111'),C('paper','Paper','#f3efe6')],
glsl:`
vec2 htCenter(vec2 px,float a,float cs){mat2 m=rot(a);vec2 q=m*px;vec2 c=(floor(q/cs)+.5)*cs;return transpose(m)*c;}
float htDot(vec2 px,float a,float cs,float cover){mat2 m=rot(a);vec2 q=m*px;vec2 c=(floor(q/cs)+.5)*cs;float d=length(q-c)/cs;float r=sqrt(clamp(cover,0.,1.))*.7071*P_scale;float aa=max(1./cs,P_smooth*.25);return 1.-smoothstep(r-aa,r+aa,d);}
vec3 htSample(vec2 px){vec3 c=tex(px/uRes).rgb;return clamp((c-.5)*P_contrast+.5,0.,1.);}
vec4 effect(vec2 uv){float cs=max(2.,P_size*uPx);vec2 px=uv*uRes;float a=radians(P_angle);int m=int(P_mode);
if(m==0){vec3 c=htSample(htCenter(px,a,cs));float k=htDot(px,a,cs,1.-luma(c));return vec4(mix(C_paper,C_ink,k),1);}
if(m==2){vec2 cc=htCenter(px,a,cs);vec3 c=htSample(cc);float k=htDot(px,a,cs,max(max(c.r,c.g),c.b)*.9+.1);return vec4(mix(C_paper,c,k),1);}
vec4 cov;vec3 s;float aC=a+radians(-30.),aM=a+radians(30.),aY=a+radians(-45.),aK=a;
s=htSample(htCenter(px,aC,cs));float kC=1.-max(max(s.r,s.g),s.b);float c1=(1.-s.r-kC)/max(1.-kC,.001);
s=htSample(htCenter(px,aM,cs));float kM=1.-max(max(s.r,s.g),s.b);float m1=(1.-s.g-kM)/max(1.-kM,.001);
s=htSample(htCenter(px,aY,cs));float kY=1.-max(max(s.r,s.g),s.b);float y1=(1.-s.b-kY)/max(1.-kY,.001);
s=htSample(htCenter(px,aK,cs));float kK=1.-max(max(s.r,s.g),s.b);
float dc=htDot(px,aC,cs,c1),dm=htDot(px,aM,cs,m1),dy=htDot(px,aY,cs,y1),dk=htDot(px,aK,cs,kK*.85);
vec3 r=C_paper;r*=mix(vec3(1),vec3(0.,.68,.94),dc);r*=mix(vec3(1),vec3(.93,0.,.55),dm);r*=mix(vec3(1),vec3(1.,.95,0.),dy);r*=mix(vec3(1),C_ink,dk);return vec4(r,1);}`},
{id:'dither',name:'Dither',cat:'Print & pixel',params:[R('pixel','Pixel size',1,32,.5,2.5),S('pattern','Pattern',['Bayer 8×8','Bayer 4×4','Noise','Lines'],0),S('palette','Palette',['Duotone','Original colors','Game Boy','CGA'],0),R('levels','Levels',2,8,1,2),R('contrast','Contrast',0,3,.01,1.1),R('bright','Brightness',-.5,.5,.01,0),C('dark','Dark','#14121c'),C('light','Light','#e9f3ff')],
glsl:`
float bayer8(vec2 p){ivec2 i=ivec2(mod(p,8.));int x=i.x,y=i.y,xc=x^y;int v=((xc&1)<<5)|((x&1)<<4)|((xc&2)<<2)|((x&2)<<1)|((xc&4)>>1)|((x&4)>>2);return (float(v)+.5)/64.;}
float bayer4(vec2 p){ivec2 i=ivec2(mod(p,4.));int x=i.x,y=i.y,xc=x^y;int v=((xc&1)<<3)|((x&1)<<2)|(xc&2)|((x&2)>>1);return (float(v)+.5)/16.;}
vec4 effect(vec2 uv){float ps=max(1.,P_pixel*uPx);vec2 cell=floor(uv*uRes/ps);vec3 c=tex((cell+.5)*ps/uRes).rgb;c=clamp((c-.5)*P_contrast+.5+P_bright,0.,1.);
int pt=int(P_pattern);float t=pt==0?bayer8(cell):pt==1?bayer4(cell):pt==2?hash12(cell):(mod(cell.y,4.)+.5)/4.;
int pl=int(P_palette);float L=P_levels-1.;
if(pl==1){return vec4(floor(c*L+t)/L,1);}
float l=luma(c);
if(pl==2){float q=clamp(floor(l*3.+t),0.,3.);vec3 g0=vec3(.059,.22,.059),g1=vec3(.188,.384,.188),g2=vec3(.545,.675,.059),g3=vec3(.608,.737,.059);return vec4(q<.5?g0:q<1.5?g1:q<2.5?g2:g3,1);}
if(pl==3){float q=clamp(floor(l*3.+t),0.,3.);return vec4(q<.5?vec3(0):q<1.5?vec3(.333,1,1):q<2.5?vec3(1,.333,1):vec3(1),1);}
float q=floor(l*L+t)/L;return vec4(mix(C_dark,C_light,clamp(q,0.,1.)),1);}`},
{id:'ascii',name:'ASCII',cat:'Print & pixel',atlas:true,params:[R('cell','Cell size',4,80,.5,11),S('set','Characters',['Classic',' Blocks','Binary','Dense'],0),S('color','Color',['Single color','Original colors'],0),R('contrast','Contrast',0,3,.01,1.2),R('bright','Brightness',-.5,.8,.01,.15),T('invert','Invert',0),C('fg','Text','#c8ff3d'),C('bg','Background','#0a0a0a')],
glsl:`vec4 effect(vec2 uv){float cs=max(3.,P_cell*uPx);vec2 px=uv*uRes;vec2 cell=floor(px/cs);vec2 f=fract(px/cs);vec3 c=tex((cell+.5)*cs/uRes).rgb;
float l=clamp((luma(c)-.5)*P_contrast+.5+P_bright,0.,1.);if(P_invert>.5)l=1.-l;int set=int(P_set);float N=set==0?10.:set==1?5.:set==2?3.:16.;
float idx=min(floor(l*N),N-1.);vec2 a=vec2((idx+f.x)/16.,(float(set)+1.-f.y)/4.);float g=texture(uAtlas,a).r;
vec3 fg=P_color>.5?c*1.25:C_fg;return vec4(mix(C_bg,fg,g),1);}`},
{id:'pixelate',name:'Pixelate',cat:'Print & pixel',params:[R('size','Pixel size',1,200,.5,14),S('shape','Shape',['Square','Round','Diamond'],0),R('gap','Gap',0,.8,.01,0),C('bg','Gap color','#000000')],
glsl:`vec4 effect(vec2 uv){float s=max(1.,P_size*uPx);vec2 px=uv*uRes;vec2 cell=floor(px/s);vec2 f=fract(px/s)-.5;vec4 c=tex((cell+.5)*s/uRes);int sh=int(P_shape);
float d=sh==0?max(abs(f.x),abs(f.y)):sh==1?length(f):(abs(f.x)+abs(f.y))*.7071;float r=(.5-P_gap*.5)*(sh==1?1.:1.);float aa=1./s;float m=sh==0&&P_gap==0.?1.:1.-smoothstep(r-aa,r+aa,d);return vec4(mix(C_bg,c.rgb,m),1);}`},
{id:'led',name:'LED Screen',cat:'Print & pixel',params:[R('cell','Cell size',3,60,.5,9),R('gap','Gap',0,.9,.01,.25),S('shape','Shape',['Round','Square','RGB subpixel'],0),R('boost','Brightness',.5,3,.01,1.4),R('glow','Glow',0,1,.01,.35),C('bg','Background','#050505')],
glsl:`vec4 effect(vec2 uv){float s=max(2.,P_cell*uPx);vec2 px=uv*uRes;vec2 cell=floor(px/s);vec2 f=fract(px/s)-.5;vec3 c=tex((cell+.5)*s/uRes).rgb*P_boost;int sh=int(P_shape);float aa=1.5/s;float r=.5-P_gap*.5;
if(sh==2){float sub=floor(fract(px.x/s)*3.);vec3 m=sub<.5?vec3(1,0,0):sub<1.5?vec3(0,1,0):vec3(0,0,1);float fx=fract(fract(px.x/s)*3.)-.5;float d=max(abs(fx)*.33*2.,abs(f.y));float k=1.-smoothstep(r-aa,r+aa,d);return vec4(mix(C_bg,c*m*1.6,k)+c*P_glow*.15,1);}
float d=sh==0?length(f):max(abs(f.x),abs(f.y));float k=1.-smoothstep(r-aa,r+aa,d);float g=exp(-d*d*8.)*P_glow;return vec4(C_bg+c*k+c*g*.5,1);}`},
{id:'edges',name:'Edges',cat:'Surface',params:[S('mode','Style',['Neon on black','Ink on paper','Overlay'],0),R('strength','Strength',.2,10,.01,2.5),R('thickness','Thickness',.5,8,.1,1),R('threshold','Threshold',0,1,.01,.08),C('color','Line color','#3dffd2'),C('paper','Paper','#f2eee6')],
glsl:`vec4 effect(vec2 uv){vec2 d=max(.5,P_thickness*uPx)/uRes;float tl=luma(tex(uv+vec2(-d.x,d.y)).rgb),t=luma(tex(uv+vec2(0,d.y)).rgb),tr=luma(tex(uv+d).rgb),l=luma(tex(uv-vec2(d.x,0)).rgb),r=luma(tex(uv+vec2(d.x,0)).rgb),bl=luma(tex(uv-d).rgb),b=luma(tex(uv-vec2(0,d.y)).rgb),br=luma(tex(uv+vec2(d.x,-d.y)).rgb);
float gx=-tl-2.*l-bl+tr+2.*r+br,gy=-tl-2.*t-tr+bl+2.*b+br;float e=smoothstep(P_threshold,P_threshold+.2,length(vec2(gx,gy))*P_strength*.25);int m=int(P_mode);vec3 o=tex(uv).rgb;
if(m==0)return vec4(C_color*e,1);if(m==1)return vec4(mix(C_paper,C_color*.15,e),1);return vec4(mix(o,C_color,e),1);}`},
{id:'codeholo',name:'Code Hologram',cat:'Surface',code:true,anim:p=>p.speed>0,stages:['a0','a1','full','a0','a1','a2','a1','a3','full'],params:[S('style','Style',['Crystal','City Lights','Keep Color'],0),R('lines','Glowing lines',0,3,.01,1.2),R('body','Subject light',0,2,.01,.8),R('dots','Dots',0,1,.01,.5),R('hide','Hide background',0,1,.01,.85),R('text','Code & formulas',0,2,.01,1),R('tsize','Code size',.4,2.5,.01,1),R('blur','Blurred foreground',0,2,.01,.7),R('floor','Floor rings',0,2,.01,.6),R('glow','Glow',0,3,.01,1),R('glint','Star glints',0,2,.01,1),R('rainbow','Rainbow',0,2,.01,1),R('speed','Speed',0,3,.01,.3),R('seed','Layout',0,50,1,7),C('tint','Light color','#e4ebff')],
glsl:`uniform sampler2D uCode,uA0,uA1,uA2,uA3;
vec4 T0(sampler2D s,vec2 u){return textureLod(s,u,0.);}
#define tex(u) textureLod(uTex,u,0.)
float M(){return min(uRes.x,uRes.y);}
float avl(vec3 c){return dot(c,vec3(.333));}
// one floating sheet of code: q in screen units, foot = size of one sample in those units
vec3 sheet(vec2 q,float sc,float yaw,float sd,float dens,float foot){
float w=1.+yaw*q.x;if(w<.25)return vec3(0);vec2 p=q/w/sc+vec2(uTime*P_speed*.012*(hash12(vec2(sd,3.))-.5)*4.,uTime*P_speed*.02)/max(sc,.3)+vec2(sd*7.31,sd*3.17)+P_seed*vec2(5.3,2.9);
p.x+=hash12(vec2(floor(p.y),sd+.5));vec2 c=floor(p),f=fract(p);float h=hash12(c+sd*13.7);if(h>dens)return vec3(0);
float s=mix(.62,.98,hash12(c+sd*5.1+40.));vec2 o=vec2(hash12(c+91.+sd),hash12(c+17.+sd))*(1.-s);vec2 l=(f-o)/s;if(l.x<0.||l.y<0.||l.x>1.||l.y>1.)return vec3(0);
float t=floor(hash12(c+sd*2.3+7.)*15.99);l=l*.98+.01;l.y=1.-l.y;float ts=float(textureSize(uCode,0).x)*.25;
float lod=log2(max(1.,foot*ts/(sc*s*w)));vec3 g=textureLod(uCode,(vec2(mod(t,4.),floor(t/4.))+l)*.25,lod).rgb;
float m=max(max(g.r,g.g),g.b);float keep=int(P_style)==1?1.:.08*P_rainbow;return mix(vec3(m)*C_tint,g*1.15,clamp(keep,0.,1.))*mix(.35,1.1,hash12(c+sd*9.+3.));}
// the same sheets far out of focus: every bright spot opens into a round disc
vec3 bokeh(vec2 q,float sc,float yaw,float sd,float dens,float gs){vec2 g=q/gs;vec2 b=floor(g);vec3 a=vec3(0);
for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=b+vec2(x,y);float h=hash12(c+sd);vec2 ce=c+.5+(vec2(h,hash12(c+sd+31.))-.5)*.5;float r=mix(.55,.95,hash12(c+sd+57.));float d=length(g-ce)/r;float aa=1.5/(gs*M()*r);
float k=(1.-smoothstep(1.-aa-.12,1.+aa,d))*(.65+.35*d*d);if(k<=0.)continue;vec3 s=sheet(ce*gs,sc,yaw,sd,dens,gs*.7);float v=smoothstep(.035,.26,max(s.r,max(s.g,s.b)));
vec3 col=int(P_style)==1?s/max(.001,max(s.r,max(s.g,s.b))):C_tint;if(h>(int(P_style)==1?.55:.84))col=mix(col,hsv2rgb(vec3(fract(h*37.),.85,1.)),min(1.,P_rainbow*.8));a+=col*k*v*mix(.25,1.,h*h);}return a;}
vec3 dust(vec2 q,float gs,float rad,float dens,float sd){vec2 g=q/gs+vec2(sd,uTime*P_speed*.05+sd+P_seed);vec2 c=floor(g);float h=hash12(c+sd*3.);if(h>dens)return vec3(0);vec2 o=vec2(hash12(c+5.+sd),hash12(c+9.+sd))*.6+.2;float r=rad*mix(.4,1.,hash12(c+77.));float d=length(fract(g)-o)*gs/r;float aa=1.2/(M()*r);
float k=1.-smoothstep(1.-aa-.25,1.+aa,d);float hu=hash12(c+21.);float cs=int(P_style)==1?.55:.18;vec3 col=hu<cs*min(1.5,P_rainbow)?hsv2rgb(vec3(fract(hu*61.),.8,1.)):C_tint;return col*k*mix(.25,1.,hash12(c+63.));}
vec3 rings(vec2 q){float H=uRes.y/M();vec2 v=(q-vec2(0.,-.27*H))*vec2(1.,3.3);float r=length(v);if(r>.95)return vec3(0);float a=atan(v.y,v.x);float R=r/.0135;float id=floor(R);float n=floor(24.+id*6.6);float f=(a/6.28318+.5+hash12(vec2(id,4.))+uTime*P_speed*.004)*n;
vec2 d=vec2((fract(f)-.5)*6.28318*r/n,(fract(R)-.5)*.0135);float px=1.5*3.3/M();float dt=1.-smoothstep(.0022,.0026+px,length(d));float ln=1.-smoothstep(.0008,.001+px,abs(d.y));
float sw=fbm(vec2(cos(a),sin(a))*1.5+vec2(r*4.,r*7.-uTime*P_speed*.05)+P_seed);float sh=smoothstep(.45,.75,sw);return C_tint*(dt*.7+ln*sh*.35)*(.22+sh*1.5)*(1.-smoothstep(.55,.95,r))*smoothstep(.02,.12,r);}
float sob(vec2 uv,float t){vec2 d=max(.75,t*uPx)/uRes;float a=luma(tex(uv+vec2(-d.x,d.y)).rgb),b=luma(tex(uv+vec2(0,d.y)).rgb),c=luma(tex(uv+d).rgb),e=luma(tex(uv-vec2(d.x,0)).rgb),f=luma(tex(uv+vec2(d.x,0)).rgb),g=luma(tex(uv-d).rgb),h=luma(tex(uv-vec2(0,d.y)).rgb),i=luma(tex(uv+vec2(d.x,-d.y)).rgb);
return length(vec2(c+2.*f+i-a-2.*e-g,a+2.*b+c-g-2.*h-i))*.25;}
float bgLike(vec3 c){float m=1.;vec2 P[6]=vec2[6](vec2(.03,.97),vec2(.97,.97),vec2(.03,.82),vec2(.97,.82),vec2(.3,.98),vec2(.7,.98));for(int i=0;i<6;i++){vec3 d=c-T0(uA0,P[i]).rgb;float l=avl(d);m=min(m,length(d-l)*1.8+abs(l)*.9);}return m;}
vec4 effect(vec2 uv){vec2 q=(uv-.5)*uRes/M();vec2 ax=1./vec2(textureSize(uA0,0));int st=int(P_style);
if(uPass==0||uPass==3){vec4 a=vec4(0);for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec4 c=tex(uv+(vec2(x,y)-1.5)*.25*ax);a+=c;}a/=16.;if(uPass==0)return a;return vec4(a.rgb*smoothstep(.12,.7,max(a.r,max(a.g,a.b))),a.a);}
if(uPass==1){float m=0.,l=0.,w=0.;for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){vec3 c=T0(uA0,uv+vec2(x,y)*uPx*2.6/uRes).rgb;float k=exp(-float(x*x+y*y)*.18);m+=smoothstep(.05,.17,bgLike(c))*k;l+=luma(c)*k;w+=k;}m/=w;
vec2 e=(uv-vec2(.5,.47))*vec2(1.,.85);float ce=1.-smoothstep(.34,.62,length(e));return vec4(m*mix(.45,1.,ce),l/w,ce,1);}
if(uPass==2){vec4 A=T0(uA1,uv);float mk=mix(1.,A.r,P_hide);vec3 o=tex(uv).rgb;float l=luma(o);float lo=A.g;
float nrm=1./(lo*.9+.16);float e1=sob(uv,1.1)*nrm,e2=sob(uv,2.6)*nrm;vec2 bd2=min(uv,1.-uv)*uRes/uPx;float ed=smoothstep(4.,9.,min(bd2.x,bd2.y));float ln=(smoothstep(.09,.55,e1)*.8+smoothstep(.12,.75,e2)*.32)*ed;float hi=max(0.,l-lo-.01)*nrm*ed;
mat2 gr=rot(.52);float gz=max(2.5,4.4*uPx);vec2 gp=gr*(uv*uRes)/gz;vec2 gc=transpose(gr)*((floor(gp)+.5)*gz)/uRes;float gl=luma(tex(gc).rgb);float gm=mix(1.,T0(uA1,gc).r,P_hide);float rd=sqrt(clamp(gl,0.,1.))*.42;float dt=(1.-smoothstep(rd-.12,rd+.16,length(fract(gp)-.5)))*(.25+gl);
float tone=st==0?pow(clamp(l*1.12,0.,1.),2.6)*1.5:pow(clamp(l*1.05,0.,1.),1.9);float bd=st==0?.62:st==1?.2:.8;
float sat=(max(o.r,max(o.g,o.b))-min(o.r,min(o.g,o.b)))/(max(o.r,max(o.g,o.b))+.05);vec3 own=st==2?mix(C_tint*l,pow(o,vec3(1.18))*1.35,smoothstep(.03,.15,sat)):C_tint*tone;
float bead=mix(1.,.45+.9*(1.-smoothstep(.2,.6,length(fract(gp)-.5))),P_dots*(st==1?1.:.6));
vec3 s=own*bd*P_body*mix(1.,smoothstep(.06,.42,lo),P_hide*(st==2?.9:.5))*mix(1.,.35+dt*1.6,P_dots*(st==2?.3:1.))*mk;s+=C_tint*dt*P_dots*P_body*gm*(st==2?.12:.22);
vec3 lc=C_tint;if(st==2)lc=mix(C_tint,o/max(.05,max(o.r,max(o.g,o.b))),.45);
s+=lc*(ln*(st==2?.36:.8)*bead+hi*(st==2?.28:1.1))*P_lines*mix(mk,1.,.12*(1.-P_hide));
if(st!=1){vec2 fc=floor(uv*uRes/(7.*uPx));float fh=hash12(fc+3.);float sp=step(st==0?.68:.95,fh)*smoothstep(.12,.5,ln+hi)*mk;s+=hsv2rgb(vec3(fract(fh*83.+l*2.),.85,1.))*sp*P_rainbow*P_lines*(st==0?1.5:.75)*(1.-smoothstep(.25,.6,length(fract(uv*uRes/(7.*uPx))-.5)));}
float occ=mk*smoothstep(.10,.38,lo),beh=1.-occ*(st==2?.95:.85);vec3 t=vec3(0);float z=P_tsize,fp=1./M();
t+=sheet(q,.30*z,.55,1.,.5,fp)*.55;t+=sheet(q,.46*z,-.45,2.,.42,fp)*.8;t+=sheet(q,.62*z,.3,3.,.34,fp)*1.;t*=beh;t+=sheet(q,.4*z,-.2,4.,.16,fp)*.6*mix(1.,.1,occ);
t+=bokeh(q,.55*z,.35,5.,.26,.0075)*.8*beh*P_blur;t+=bokeh(q+3.,.8*z,-.3,8.,.34,.0125)*.6*beh*P_blur;
vec3 fg=bokeh(q,1.05*z,-.35,6.,.5,.022)*.85;fg*=(1.-.88*smoothstep(.0,.8,A.b)*smoothstep(-.35,.0,q.y+.25*uRes.y/M()))*mix(1.,.45,occ)*P_blur;
s+=rings(q)*P_floor*(1.-mk*.9);s+=dust(q,.045,.0016,.5,1.)*.8*beh+dust(q,.11,.0045,.35,2.)*.8*beh+dust(q,.24,.013,st==1?.4:.16,3.)*.55*P_blur;
s+=t*P_text*1.5+fg*P_text;
float gs=smoothstep(.75,1.5,(ln+hi*1.2)*P_lines)*mk;return vec4(s,clamp(gs,0.,1.));}
if(uPass==4||uPass==5){vec4 a=vec4(0);float w=0.;vec2 d=uPass==4?vec2(1,0):vec2(0,1);for(int i=-20;i<=20;i++){float x=float(i)/20.;float k=exp(-x*x*30.)*1.2+exp(-x*x*4.)*.28;vec2 u=uv+d*x*60.*uPx/uRes;a+=(uPass==4?T0(uA0,u):T0(uA1,u))*k;w+=k;}return a/w;}
float cs=.058;vec2 org=.5*uRes/M();
if(uPass==6){vec2 c=floor((q+org)/cs);float b=0.;vec2 at=vec2(.5);for(int y=0;y<7;y++)for(int x=0;x<7;x++){vec2 f=(vec2(x,y)+.5)/7.;vec4 v=T0(uA0,((c+f)*cs)*M()/uRes);float k=v.a*.7+max(v.r,max(v.g,v.b))*.5*step(.05,v.a);if(k>b){b=k;at=f;}}return vec4(at,b,1);}
if(uPass==7){vec2 g=(q+org)/cs;vec2 c0=floor(g);vec3 a=vec3(0);for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 c=c0+vec2(x,y);float h=hash12(c+P_seed+11.);if(h<.45)continue;vec2 cu=(c+.5)*cs*M()/uRes;if(cu.x<0.||cu.y<0.||cu.x>1.||cu.y>1.)continue;vec4 p=T0(uA1,cu);float b=smoothstep(.3,.85,p.b)*mix(.2,1.,pow((h-.45)/.55,3.));b*=.8+.2*sin(uTime*P_speed*5.+h*50.);if(b<.02)continue;
vec2 d=(g-c-p.xy)*cs;float L=.115*b;float r=length(d);float t=1.7*uPx/M()*1000./1000.;t=.0011;float hx=exp(-abs(d.y)/t)*pow(max(0.,1.-abs(d.x)/L),2.5);float vy=exp(-abs(d.x)/t)*pow(max(0.,1.-abs(d.y)/(L*.75)),2.5);vec2 e=vec2(d.x+d.y,d.x-d.y)*.7071;float dg=(exp(-abs(e.x)/t)*pow(max(0.,1.-abs(e.y)/(L*.35)),2.)+exp(-abs(e.y)/t)*pow(max(0.,1.-abs(e.x)/(L*.35)),2.))*.5;
float co=exp(-r*r/(.0000200*(.3+b*2.)));float ha=exp(-r/(.012*b+.002))*.22;vec3 rb=hsv2rgb(vec3(fract(r/L*1.1+h*7.),.7*min(1.,P_rainbow),1.));a+=(C_tint*(co*1.3+(hx+vy)*.55)+rb*((hx+vy+dg)*.6+ha))*b;}return vec4(a*.7,1);}
vec2 cd=(uv-.5)*length(q)*.0065*P_rainbow;vec4 S=tex(uv);vec3 s=vec3(tex(uv+cd).r,S.g,tex(uv-cd).b);vec3 gw=T0(uA2,uv).rgb;vec3 stt=vec3(T0(uA3,uv+cd).r,T0(uA3,uv).g,T0(uA3,uv-cd).b);
s+=gw*P_glow*(st==2?.7:1.15)*mix(vec3(1),vec3(.8,.9,1.25),.6)+stt*P_glint*2.4;s*=1.-smoothstep(.55,1.25,length(uv-.5)*1.5)*.55;s=s*(1.+s*.35)/(1.+s*.42);s+=vec3(.006,.007,.011)+(hash12(uv*uRes+fract(uTime*P_speed)*61.)-.5)*.018;return vec4(clamp(s,0.,1.),1);}`},
/* ---------- DISTORT ---------- */
{id:'wave',name:'Wave',cat:'Distort',anim:p=>p.speed>0,params:[R('amp','Amplitude',0,200,.5,18),R('wl','Wavelength',5,1000,1,140),R('speed','Speed',0,10,.01,1.5),S('dir','Direction',['Horizontal','Vertical','Both'],0),R('phase','Phase',0,360,1,0)],
glsl:`vec4 effect(vec2 uv){float A=P_amp*uPx;float L=max(1.,P_wl*uPx);vec2 p=uv*uRes;float t=uTime*P_speed+radians(P_phase);int d=int(P_dir);vec2 o=vec2(0);if(d!=1)o.x+=sin(p.y/L*6.2832+t)*A;if(d!=0)o.y+=sin(p.x/L*6.2832+t*1.13)*A;return tex(mirror((p+o)/uRes));}`},
{id:'liquify',name:'Liquify',cat:'Distort',anim:p=>p.speed>0,params:[R('amount','Amount',0,300,.5,45),R('scale','Scale',10,1500,1,260),R('speed','Speed',0,3,.01,.25),R('seed','Seed',0,100,1,0)],
glsl:`vec4 effect(vec2 uv){vec2 p=uv*uRes;float s=max(1.,P_scale*uPx);vec2 q=p/s+P_seed*1.7;float t=uTime*P_speed;vec2 d=vec2(fbm(q+vec2(t,0.)),fbm(q+vec2(5.2,1.3)-vec2(0.,t)))-.5;return tex(mirror((p+d*2.*P_amount*uPx)/uRes));}`},
{id:'twirl',name:'Twirl',cat:'Distort',params:[R('angle','Angle',-1080,1080,1,240),R('radius','Radius',0,1.5,.01,.55),R('cx','Center X',0,1,.01,.5),R('cy','Center Y',0,1,.01,.5)],
glsl:`vec4 effect(vec2 uv){vec2 asp=vec2(uRes.x/uRes.y,1.);vec2 c=vec2(P_cx,1.-P_cy);vec2 d=(uv-c)*asp;float r=length(d);if(r<P_radius){float f=1.-r/P_radius;d=rot(radians(P_angle)*f*f)*d;}return tex(d/asp+c);}`},
{id:'bulge',name:'Bulge / Pinch',cat:'Distort',params:[R('strength','Strength',-.9,2,.01,.6),R('radius','Radius',.05,1.5,.01,.5),R('cx','Center X',0,1,.01,.5),R('cy','Center Y',0,1,.01,.5)],
glsl:`vec4 effect(vec2 uv){vec2 asp=vec2(uRes.x/uRes.y,1.);vec2 c=vec2(P_cx,1.-P_cy);vec2 d=(uv-c)*asp;float r=length(d);if(r<P_radius&&r>0.){float nr=P_radius*pow(r/P_radius,1.+P_strength);d=d/r*nr;}return tex(d/asp+c);}`},
{id:'kaleido',name:'Kaleidoscope',cat:'Distort',anim:p=>p.spin!==0,params:[R('segments','Segments',2,24,1,6),R('rotation','Rotation',0,360,1,0),R('zoom','Zoom',.2,4,.01,1),R('spin','Spin speed',-2,2,.01,0),R('cx','Center X',0,1,.01,.5),R('cy','Center Y',0,1,.01,.5)],
glsl:`vec4 effect(vec2 uv){vec2 asp=vec2(uRes.x/uRes.y,1.);vec2 c=vec2(P_cx,1.-P_cy);vec2 d=(uv-c)*asp;d=rot(radians(P_rotation)+uTime*P_spin)*d;float a=atan(d.y,d.x);float r=length(d)/P_zoom;float seg=6.28318/P_segments;a=mod(a,seg);a=abs(a-seg*.5);vec2 q=vec2(cos(a),sin(a))*r;return tex(mirror(q/asp+c));}`},
{id:'mirror',name:'Mirror',cat:'Distort',params:[S('mode','Mode',['Left → Right','Right → Left','Top → Bottom','Bottom → Top','Quad'],0)],
glsl:`vec4 effect(vec2 uv){int m=int(P_mode);vec2 u=uv;if(m==0||m==4)u.x=u.x>.5?1.-u.x:u.x;if(m==1)u.x=u.x<.5?1.-u.x:u.x;if(m==2||m==4)u.y=u.y<.5?1.-u.y:u.y;if(m==3)u.y=u.y>.5?1.-u.y:u.y;return tex(u);}`},
/* ---------- RETRO ---------- */
{id:'rgbsplit',name:'Chromatic',cat:'Glitch',params:[R('amount','Amount',0,100,.5,10),R('angle','Angle',0,360,1,0),S('mode','Mode',['Linear','Radial'],0)],
glsl:`vec4 effect(vec2 uv){vec2 o;if(int(P_mode)==0){float a=radians(P_angle);o=vec2(cos(a),sin(a))*P_amount*uPx/uRes;}else{o=(uv-.5)*P_amount*.01;}return vec4(tex(uv+o).r,tex(uv).g,tex(uv-o).b,1);}`},
{id:'vhs',name:'VHS',cat:'Glitch',anim:()=>true,params:[R('jitter','Jitter',0,1,.01,.35),R('bleed','Color bleed',0,30,.1,5),R('noise','Noise',0,1,.01,.3),R('tracking','Tracking',0,1,.01,.35),R('lines','Scanlines',0,1,.01,.35),R('speed','Speed',0,3,.01,1)],
glsl:`vec4 effect(vec2 uv){float t=uTime*P_speed;vec2 u=uv;float line=floor(uv.y*uRes.y/max(1.,2.*uPx));u.x+=(hash12(vec2(line,floor(t*30.)))-.5)*P_jitter*.004;
float band=fract(t*.13+.3);float bm=smoothstep(.06,0.,abs(uv.y-band))*P_tracking;u.x+=bm*(vnoise(vec2(uv.y*220.,t*25.))-.5)*.06;
float b=P_bleed*uPx/uRes.x;vec3 c=vec3(tex(u+vec2(b,0)).r,tex(u).g,tex(u-vec2(b,0)).b);c=mix(c,(tex(u+vec2(b*2.,0)).rgb+tex(u-vec2(b*2.,0)).rgb)*.5,.3);
float n=hash12(floor(uv*uRes/max(1.,uPx))+fract(t)*100.);c+=(n-.5)*P_noise*.3+bm*n*.6;c*=1.-P_lines*.25*(.5+.5*sin(uv.y*uRes.y/max(1.,uPx)*1.6));c=mix(vec3(luma(c)),c,1.15);return vec4(clamp(c,0.,1.),1);}`},
{id:'crt',name:'CRT',cat:'Glitch',anim:p=>p.flicker>0,params:[R('curve','Curvature',0,1,.01,.35),R('lines','Scanline size',1,20,.1,3.5),R('strength','Scanline strength',0,1,.01,.55),S('mask','Mask',['None','Aperture grille','Shadow mask'],1),R('maskamt','Mask strength',0,1,.01,.35),R('vig','Vignette',0,1,.01,.45),R('glow','Glow',0,1,.01,.25),T('flicker','Flicker',0)],
glsl:`vec4 effect(vec2 uv){vec2 cc=uv-.5;float k=P_curve*.6;vec2 u=cc*(1.+k*dot(cc,cc)*2.)/(1.+k*.5)+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec4(0,0,0,1);
vec3 c=tex(u).rgb;vec2 g=2.*uPx/uRes;c+=(tex(u+vec2(g.x,0)).rgb+tex(u-vec2(g.x,0)).rgb+tex(u+vec2(0,g.y)).rgb+tex(u-vec2(0,g.y)).rgb)*.25*P_glow*.6;
float ss=max(1.,P_lines*uPx);float s=.5+.5*cos(u.y*uRes.y/ss*6.2832);c*=1.-P_strength*(1.-s);c*=1.+P_strength*.35;
int mm=int(P_mask);if(mm>0){vec2 q=uv*uRes/max(1.,uPx*1.3);float col=mod(floor(q.x+(mm==2?mod(floor(q.y/2.),2.)*1.5:0.)),3.);vec3 mk=col<.5?vec3(1,.25,.25):col<1.5?vec3(.25,1,.25):vec3(.25,.25,1);c*=mix(vec3(1),mk*1.45,P_maskamt);}
float v=16.*u.x*u.y*(1.-u.x)*(1.-u.y);c*=mix(1.,pow(v,.3),P_vig);c*=1.+P_flicker*.04*sin(uTime*55.);return vec4(clamp(c,0.,1.),1);}`},
{id:'grain',name:'Film Grain',cat:'Surface',anim:p=>p.anim>.5,params:[R('amount','Amount',0,1,.01,.25),R('size','Grain size',.5,10,.1,1.4),T('mono','Monochrome',1),T('anim','Animated',1)],
glsl:`vec4 effect(vec2 uv){vec2 p=floor(uv*uRes/max(.5,P_size*uPx));float t=P_anim>.5?floor(uTime*24.):0.;vec3 n=P_mono>.5?vec3(hash12(p+t*17.13)):vec3(hash12(p+t*17.13),hash12(p+t*17.13+5.1),hash12(p+t*17.13+9.7));vec3 c=tex(uv).rgb;c+=(n-.5)*P_amount*(1.2-abs(luma(c)-.5));return vec4(clamp(c,0.,1.),1);}`},
/* ---------- GLITCH, LIGHT AND SURFACE ---------- */
{id:'glitch',name:'Glitch',cat:'Glitch',live:{speed:1},anim:p=>p.speed>0,params:[R('amount','Amount',0,1,.01,.5),R('size','Block size',4,240,1,46),R('split','Color split',0,80,.5,14),R('lines','Fine lines',0,1,.01,.4),R('speed','Speed',0,4,.01,0),R('seed','Seed',0,100,1,8)],
glsl:`vec4 effect(vec2 uv){float t=floor(uTime*P_speed*9.)+P_seed*13.;vec2 px=uv*uRes;float bs=max(2.,P_size*uPx);float row=floor(px.y/bs+hash12(vec2(t,2.))*3.);float r=hash12(vec2(row,t));vec2 u=uv;float on=step(1.-P_amount*.55,r);
float sh=on*(hash12(vec2(row,t+7.))-.5)*.34*P_amount;float r2=floor(px.y/(bs*.17));sh+=step(1.-P_lines*.3,hash12(vec2(r2,t+3.)))*(hash12(vec2(r2,t+5.))-.5)*.05*P_amount*2.;u.x+=sh;
vec2 bc=floor(px/vec2(bs*2.6,bs*.7));float bh=hash12(bc+t);if(bh<P_amount*.11)u+=(vec2(hash12(bc+t+1.),hash12(bc+t+2.))-.5)*vec2(.4,.2);
float o=P_split*uPx/uRes.x*(.35+on*1.8);u=mirror(u);vec3 c=vec3(tex(mirror(u+vec2(o,0))).r,tex(u).g,tex(mirror(u-vec2(o,0))).b);if(bh<P_amount*.025)c=c.brg;return vec4(c,1);}`},
{id:'slices',name:'Slices',cat:'Glitch',params:[R('shift','Shift',0,1,.01,.22),R('count','Slices',2,80,1,16),S('dir','Direction',['Vertical','Horizontal'],0),S('order','Order',['Random','Alternate','Steps'],0),R('seed','Seed',0,100,1,3)],
glsl:`vec4 effect(vec2 uv){bool v=int(P_dir)==0;float a=v?uv.x:uv.y;float i=floor(a*P_count);int o=int(P_order);float k=o==0?hash12(vec2(i,P_seed))-.5:o==1?(mod(i,2.)-.5):(i+.5)/P_count-.5;vec2 u=uv;if(v)u.y+=k*P_shift;else u.x+=k*P_shift;return tex(mirror(u));}`},
{id:'leak',name:'Light Leak',cat:'Light',params:[R('amount','Amount',0,2,.01,.9),S('style','Style',['Edge','Corner','Prism'],0),R('angle','Angle',0,360,1,20),R('size','Size',.1,1.5,.01,.6),R('seed','Shape',0,50,1,4),C('a','Outer color','#ff3d14'),C('b','Inner color','#ffc36b')],
glsl:`vec4 effect(vec2 uv){vec3 c=tex(uv).rgb;vec2 asp=vec2(uRes.x,uRes.y)/min(uRes.x,uRes.y);vec2 p=(uv-.5)*asp;float an=radians(P_angle);vec2 d=vec2(cos(an),sin(an));vec2 q=vec2(dot(p,d),dot(p,vec2(-d.y,d.x)));float ext=dot(abs(d),asp)*.5;int st=int(P_style);
float n=fbm(vec2(q.y*1.6+P_seed*3.1,q.x*.8+P_seed));float n2=fbm(q*2.3+P_seed*7.7);float x=st==1?length(p-d*ext*1.25)/1.1:ext-q.x;x=x/P_size+(n-.5)*.85;
float g=pow(clamp(1.-x,0.,1.),1.8);vec3 l=mix(C_a,C_b,smoothstep(.25,.95,g+n2*.25-.1))*g*(.75+n2*.5);if(st==2){float b=smoothstep(.0,.5,g)*(1.-smoothstep(.55,1.,g));l=hsv2rgb(vec3(fract(g*1.15+n2*.15),.75,1.))*b*.85+C_b*pow(g,3.)*.8;}
l*=P_amount;return vec4(1.-(1.-c)*(1.-clamp(l,0.,1.)),1);}`},
{id:'tilt',name:'Tilt Focus',cat:'Blur',passes:2,params:[R('radius','Blur',0,120,.5,34),R('pos','Focus position',0,1,.01,.5),R('width','Focus width',0,1,.01,.22),S('shape','Shape',['Band','Circle'],0),R('angle','Angle',-90,90,1,0)],
glsl:`vec4 effect(vec2 uv){vec2 asp=vec2(uRes.x/uRes.y,1.);vec2 p=(uv-vec2(.5,1.-P_pos))*asp;float a=radians(P_angle);float d=int(P_shape)==1?length(p)*.8:abs(dot(p,vec2(-sin(a),cos(a))));float k=smoothstep(P_width*.5,P_width*.5+.38,d);return gblur(uv,uPass==0?vec2(1,0):vec2(0,1),P_radius*uPx*k);}`},
{id:'echo',name:'Echo',cat:'Blur',params:[R('spread','Spread',0,300,1,60),R('copies','Copies',2,9,1,4),R('angle','Angle',0,360,1,0),R('zoom','Zoom',-.3,.5,.01,.06),S('mode','Mix',['Lighten','Average','Difference'],0)],
glsl:`vec4 effect(vec2 uv){float a=radians(P_angle);vec2 d=vec2(cos(a),sin(a))*P_spread*uPx/uRes;int n=int(P_copies),m=int(P_mode);vec3 c=tex(uv).rgb;float w=1.;for(int i=1;i<9;i++){if(i>=n)break;float f=float(i);float s=mod(f,2.)<.5?-1.:1.;float k=ceil(f*.5);vec2 u=(uv-.5)/(1.+P_zoom*f)+.5+d*s*k;vec3 e=tex(mirror(u)).rgb;float g=1.-f/float(n)*.75;if(m==0)c=max(c,e*g);else if(m==1){c+=e*g;w+=g;}else c=abs(c-e*g);}return vec4(clamp(c/w,0.,1.),1);}`},
{id:'chrome',name:'Liquid Chrome',cat:'Surface',anim:p=>p.flow>0,passes:3,params:[R('bands','Reflections',.5,8,.01,2.6),R('smooth','Smoothness',2,80,.5,16),R('relief','Relief',0,3,.01,1.1),R('detail','Photo detail',0,1,.01,.35),R('irid','Iridescence',0,1,.01,.12),R('flow','Flow speed',0,2,.01,0),C('tint','Metal color','#eef3fa')],
glsl:`vec4 effect(vec2 uv){float R=P_smooth*uPx;if(uPass<2)return gblur(uv,uPass==0?vec2(1,0):vec2(0,1),R);vec2 d=max(1.,R*.45)/uRes;float h=luma(tex(uv).rgb);vec2 n=vec2(luma(tex(uv+vec2(d.x,0)).rgb)-luma(tex(uv-vec2(d.x,0)).rgb),luma(tex(uv+vec2(0,d.y)).rgb)-luma(tex(uv-vec2(0,d.y)).rgb))*P_relief*3.;vec3 o=texture(uIn,uv).rgb;float ol=luma(o);
float e=h*P_bands+n.y*.9+n.x*.45+uv.y*.35+uTime*P_flow*.12;float g=.5+.5*sin(e*6.28318);g=smoothstep(.04,.96,g);g=g*g*(1.2-.2*g);float rim=pow(clamp(length(n)*1.1,0.,1.),1.5);float sp=pow(clamp(.5+n.y*1.6-n.x*.7,0.,1.),6.);
float v=clamp(g*.82+rim*.22+sp*.5,0.,1.25);v=mix(v,v*(.35+1.1*ol),P_detail);v+=(ol-h)*P_detail*1.6;v*=mix(.28,1.,smoothstep(0.,.28,h+rim*.6));vec3 c=v*C_tint;vec3 ir=hsv2rgb(vec3(fract(e*.8+rim*.4),.65,1.));c=mix(c,c*ir*1.5,P_irid*(.4+.6*g));return vec4(clamp(c,0.,1.),1);}`},
];
const EFX=Object.fromEntries(EFFECTS.map(e=>[e.id,e]));
const FX_CATS=['Distort','Glitch','Blur','Light','Print & pixel','Surface'];
