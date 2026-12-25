"use strict";
/* The looks people choose from. A look is only a name plus a list of [effect, settings], so everything stays editable.
   kind: 'p' preset (a complete style), 'f' filter (one colour treatment), 'e' effect (one transformation), 'c' combination. */
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

const COLLECTIONS=[
 ['Analog','Color and grain in the manner of film stocks and labs.'],
 ['Chrome','The photo poured in metal.'],
 ['Noir','Black and white with hard light and deep shadow.'],
 ['Dream','Soft focus, glow and drifting light.'],
 ['Nostalgia','Small screens and summers you half remember.'],
 ['Editorial','Clean grades and print inks for a page layout.'],
 ['Cyber','Terminals, scanlines and signals breaking up.'],
 ['Experimental','Looks that take the picture apart.'],
 ['Monochrome','One ink, one color, nothing else.'],
 ['Vintage','Old paper, faded dyes, worn edges.'],
];
const EXPERIMENTAL_COLLECTIONS=['Experimental','Cyber','Chrome'];

/* [collection, name, description, layers, new?] */
const PRESETS=[
 ['Analog','Natural Flash','Direct flash on your subject while the room falls dark.',[['flash',{}]],1],
 ['Analog','Corner Store','Drugstore film with warm skin and a soft red halo.',[['kodak',{stock:3,strength:.95,halation:.55,grain:.4,ganim:0,vignette:.25,warmth:.15}]],1],
 ['Analog','Push Two','Underexposed and pushed: thick grain, crunchy blacks.',[['adjust',{exposure:-.15,contrast:1.18}],['kodak',{stock:6,fade:.15,halation:.5,grain:.5,gsize:1.7,ganim:0}]],1],
 ['Analog','Last Frame','The end of the roll, with light coming in at the edge.',[['kodak',{stock:1,halation:.4,grain:.4,ganim:0}],['leak',{amount:.95,size:.62,angle:12,seed:9}]],1],
 ['Analog','Pocket Flash','Instant film shot close, cool in the shadows.',[['instant',{stock:2,vignette:.3,grain:.3,soft:.4,amount:[0,.35]}],['bloom',{threshold:.72,intensity:.6,radius:22}]],1],

 ['Chrome','Mercury','Liquid silver with bright moving bands.',[['chrome',{bands:2.6,smooth:15,detail:.35,irid:0}]],1],
 ['Chrome','Oil Slick','Metal with a film of color across it.',[['chrome',{bands:2.1,smooth:18,detail:.45,irid:.85,relief:1.4}]],1],
 ['Chrome','Tin Type','Dull plate metal that keeps the photo readable.',[['bw',{contrast:1.35}],['chrome',{bands:1.15,smooth:9,detail:.85,irid:0,relief:1.6,tint:'#d9d4c8'}],['vignette',{amount:.65}]],1],
 ['Chrome','Y2K Foil','Icy blue foil with a printed sparkle.',[['chrome',{bands:3.4,smooth:22,detail:.4,irid:.3,tint:'#cfe0ff'}],['bloom',{threshold:.7,intensity:.9,radius:26}]],1],

 ['Noir','Night Desk','High contrast with a pool of light in the middle.',[['bw',{mix:1,contrast:1.7,bright:-.04}],['vignette',{amount:.85,size:.2,soft:.75}],['grain',{amount:.2,anim:0}]],1],
 ['Noir','Venetian','Cool silver blacks and a slow glow in the whites.',[['bw',{contrast:1.55,tone:.35,color:'#7d8794'}],['bloom',{threshold:.6,intensity:.7,radius:38}],['vignette',{amount:.6}]],1],
 ['Noir','Wet Street','Smeared highlights on black.',[['bw',{mix:3,contrast:1.8}],['echo',{spread:22,copies:4,angle:90,zoom:0,mode:0}],['vignette',{amount:.7}]],1],
 ['Noir','Contact Sheet','Crisp newspaper grey with heavy grain.',[['bw',{mix:2,contrast:1.4,fade:.12}],['grain',{amount:.42,size:1.9,anim:0}]],1],

 ['Dream','Dreamy','Warm haze around everything bright.',[['adjust',{temperature:.35,contrast:.92,saturation:1.1}],['bloom',{threshold:.45,intensity:1.4,radius:45}],['vignette',{amount:.4}]]],
 ['Dream','Half Awake','Edges fall away and the middle stays sharp.',[['grade',{fade:.35,sat:.85,samt:.35,shadow:'#30416e',hamt:.3,high:'#ffd9e0'}],['tilt',{shape:1,radius:46,width:.3}],['bloom',{threshold:.5,intensity:.8,radius:50}]],1],
 ['Dream','Double Take','Two moments printed on top of each other.',[['echo',{spread:46,copies:4,angle:12,zoom:.09,mode:0}],['grade',{contrast:.95,fade:.25,hamt:.35,high:'#f6c8ff'}]],1],
 ['Dream','Halo','Pale, overexposed and floating.',[['adjust',{exposure:.14,saturation:.72,highlights:-.3}],['bloom',{threshold:.5,intensity:.8,radius:70,tint:'#dfeaff'}]],1],

 ['Nostalgia','Game Boy','Four greens on a pocket screen.',[['dither',{pixel:4,palette:2,pattern:1}]]],
 ['Nostalgia','Summer 98','Sun-bleached print from a family album.',[['kodak',{stock:1,strength:.8,fade:.8,grain:.3,ganim:0,warmth:.45}],['leak',{style:1,amount:1.1,size:1,angle:38,seed:21}]],1],
 ['Nostalgia','Flip Phone','Low resolution, cold white balance, proud of it.',[['pixelate',{size:5}],['adjust',{contrast:1.25,saturation:.78,temperature:-.35,exposure:.12}],['posterize',{levels:12}]],1],
 ['Nostalgia','Arcade','Bright pixels in a home computer palette.',[['dither',{pixel:4.5,palette:3,pattern:0,contrast:1.3}]],1],

 ['Editorial','Newsprint','Black ink dots on off-white paper.',[['adjust',{contrast:1.25,saturation:0}],['halftone',{size:7,mode:0}],['grain',{amount:.12,anim:0}]]],
 ['Editorial','Duotone','Navy shadows, amber light.',[['gradmap',{shadow:'#14213d',high:'#fca311',usemid:0,contrast:1.2}],['grain',{amount:.1,anim:0}]]],
 ['Editorial','Cover Story','Clean skin tones, steel shadows, crisp detail.',[['adjust',{contrast:1.08,sharpness:.35,highlights:-.15}],['grade',{contrast:1.25,sat:.82,samt:.4,shadow:'#1c3b4d',hamt:.18,high:'#ffe2c4'}]],1],
 ['Editorial','Lookbook','Muted, matte and quiet.',[['grade',{contrast:.95,sat:.55,fade:.55,samt:.25,shadow:'#3d4a3c',hamt:.25,high:'#f3e7d3'}],['grain',{amount:.12,anim:0}]],1],

 ['Cyber','Code Hologram','A figure drawn in light among floating code.',[['codeholo',{}]]],
 ['Cyber','Terminal','The photo typed out in green characters.',[['ascii',{cell:9,fg:'#39ff6a',bg:'#03110a',bright:.3,contrast:1.4}],['crt',{curve:.25,strength:.35}]]],
 ['Cyber','Signal Lost','Bands slip sideways and the color separates.',[['grade',{contrast:1.3,sat:.8,samt:.5,shadow:'#0b2f5c'}],['glitch',{amount:.55,size:52,split:18,seed:21}]],1],
 ['Cyber','Night City','Electric blue shadows with magenta light.',[['grade',{contrast:1.5,sat:1.25,samt:.7,shadow:'#0a1c8f',hamt:.55,high:'#ff4fd0'}],['rgbsplit',{amount:7}],['bloom',{threshold:.6,intensity:.8,radius:30}]],1],

 ['Experimental','Acid','Melted shapes in ink, pink and mint.',[['liquify',{amount:60}],['gradmap',{shadow:'#0b0230',mid:'#ff2bd6',high:'#5ffbf1'}],['rgbsplit',{amount:5,mode:1}]]],
 ['Experimental','Risograph','Four offset inks with visible dots.',[['halftone',{size:9,angle:15,mode:1}],['grain',{amount:.18,anim:0}]]],
 ['Experimental','Paper Cut','Strips of the photo pushed out of line.',[['slices',{count:14,shift:.2,order:1}],['grade',{contrast:1.3,sat:.9}]],1],
 ['Experimental','Inverse Bloom','A negative that glows.',[['invert',{mode:0}],['bloom',{threshold:.5,intensity:1.3,radius:36}],['rgbsplit',{amount:9,mode:1}]],1],

 ['Monochrome','1-bit','Pure black, pure white, one pixel at a time.',[['dither',{pixel:1.5,palette:0,dark:'#000000',light:'#ffffff'}]]],
 ['Monochrome','Blueprint','White line work on drafting blue.',[['bw',{contrast:1.2}],['gradmap',{shadow:'#0a2a7a',high:'#eef5ff',usemid:0,contrast:1.25}]],1],
 ['Monochrome','Photocopy','Third copy of a copy.',[['threshold',{level:.42,soft:.12,noise:.55,dark:'#0a0a0a',light:'#f7f7f7'}]],1],
 ['Monochrome','Red Room','Seen under a darkroom safelight.',[['gradmap',{shadow:'#080000',mid:'#b3120c',high:'#ff8a70',contrast:1.25}],['vignette',{amount:.5}]],1],

 ['Vintage','Cabinet Card','Brown albumen print with darkened corners.',[['bw',{contrast:1.15,fade:.3,tone:.95,color:'#8b6238'}],['vignette',{amount:.55,color:'#2a1808'}],['grain',{amount:.16,anim:0}]],1],
 ['Vintage','Postcard','Hand-tinted color on yellowed stock.',[['grade',{contrast:1.05,sat:.7,warmth:.4,fade:.5,hamt:.6,high:'#ffe6a6',samt:.3,shadow:'#2f5a5a'}],['halftone',{size:3.6,mode:1,scale:.9,paper:'#f5ecd4'}]],1],
 ['Vintage','Matinee','Early color cinema, rich reds and teal.',[['grade',{contrast:1.35,sat:1.3,samt:.65,shadow:'#0d4a4f',hamt:.4,high:'#ffcf9a'}],['bloom',{threshold:.66,intensity:.5,radius:20}],['grain',{amount:.2,anim:0}]],1],
 ['Vintage','Attic','Water-stained, low contrast, nearly gone.',[['grade',{contrast:.7,sat:.4,fade:.7,warmth:.7}],['leak',{style:1,amount:.4,angle:215,size:.9,a:'#7a4a20',b:'#e8c98a',seed:14}],['grain',{amount:.26,size:2.2,anim:0}]],1],
].map(([cat,name,desc,layers,fresh])=>({id:'p-'+slug(name),kind:'p',cat,name,desc,layers,fresh:!!fresh}));

const FILTER_CATS=['Black & white','Film','Vintage','Warm & cool','Toned','Color'];
const FILTERS=[
 ['Black & white','Mono','Plain, even black and white.',['bw',{}]],
 ['Black & white','Silver','Bright whites, dense blacks.',['bw',{contrast:1.6}]],
 ['Black & white','Red Lens','Pale skin, dark blue skies.',['bw',{mix:1,contrast:1.3}]],
 ['Black & white','Soft Grey','Low contrast with lifted blacks.',['bw',{contrast:.75,fade:.5}]],
 ['Film','Kodak','Eight film stocks. Pick one over the photo.',['kodak',{}]],
 ['Film','Instant Film','Six instant films. Pick one over the photo.',['instant',{}]],
 ['Film','Cinema','Teal shadows against warm skin.',['grade',{contrast:1.25,samt:.6,shadow:'#0e4a5a',hamt:.45,high:'#ffc890'}]],
 ['Film','Bleach Bypass','Silver left in the film: hard and drained.',['grade',{contrast:1.7,sat:.42}]],
 ['Vintage','Faded','Washed blacks and tired color.',['grade',{contrast:.85,sat:.7,fade:.8,warmth:.12}]],
 ['Vintage','Cross Process','Green shadows, yellow light.',['grade',{contrast:1.45,sat:1.2,samt:.8,shadow:'#0c4a2c',hamt:.8,high:'#fff08a'}]],
 ['Vintage','Seventies','Brown, orange and a little dusty.',['grade',{contrast:.95,sat:.85,warmth:.6,fade:.45,samt:.4,shadow:'#5a2c14'}]],
 ['Warm & cool','Golden','Late afternoon sun.',['grade',{warmth:.55,hamt:.4,high:'#ffc56b',exposure:.05}]],
 ['Warm & cool','Ember','Deep orange with dark shadows.',['grade',{warmth:.9,contrast:1.3,samt:.4,shadow:'#4a1408'}]],
 ['Warm & cool','Nordic','Cold, clear and slightly pale.',['grade',{warmth:-.55,sat:.78,contrast:1.08}]],
 ['Warm & cool','Moonlight','Blue night over everything.',['grade',{warmth:-.75,exposure:-.28,sat:.6,samt:.7,shadow:'#122a6a',contrast:1.2}]],
 ['Toned','Sepia','Classic brown toning.',['bw',{tone:.9,color:'#91683f'}]],
 ['Toned','Cyanotype','Prussian blue print.',['bw',{tone:1,color:'#1f5a94',contrast:1.2}]],
 ['Toned','Selenium','A hint of plum in the darks.',['bw',{tone:.6,color:'#6a4a68',contrast:1.25}]],
 ['Toned','Gradient Map','Any three colors, from shadow to light.',['gradmap',{}]],
 ['Color','Vivid','More color, more punch.',['grade',{sat:1.45,contrast:1.2}]],
 ['Color','Posterize','Flat steps of color.',['posterize',{}]],
 ['Color','Threshold','Two colors split at one brightness.',['threshold',{}]],
 ['Color','Invert','A color negative.',['invert',{}]],
].map(([cat,name,desc,layer])=>({id:'f-'+slug(name),kind:'f',cat,name,desc,layers:[layer]}));

const FX_INFO={
 wave:'Ripples across or down the frame.',liquify:'Pushes the picture around like wet paint.',twirl:'Winds the center into a spiral.',bulge:'Swells the middle, or pinches it in.',kaleido:'Repeats one wedge all the way round.',mirror:'Reflects one half onto the other.',
 glitch:'Blocks jump and color channels tear.',rgbsplit:'Red and blue slide apart like a cheap lens.',slices:'Cuts strips and moves them out of line.',vhs:'Tape noise, bleed and tracking errors.',crt:'Curved glass with scanlines and a phosphor mask.',
 blur:'Even, soft blur.',motion:'Streaks in one direction.',zoomblur:'Rushes out from a point.',tilt:'Sharp in one band or circle, soft elsewhere.',echo:'Repeats the picture in overlapping copies.',
 bloom:'Bright areas spill light.',leak:'Stray light burning in from the edge.',vignette:'Darkens or colors the corners.',
 halftone:'Printed dots in one ink or four.',dither:'Few colors, arranged in patterns.',ascii:'Rebuilt from text characters.',pixelate:'Large square, round or diamond pixels.',led:'A wall of glowing dots.',
 edges:'Only the outlines remain.',chrome:'Turns light and shade into metal.',grain:'Film grain you can size and animate.',
};
// Code Hologram and Flash are complete styles, so they are offered as presets and not repeated here
const EFFECT_LOOKS=FX_CATS.flatMap(cat=>EFFECTS.filter(e=>e.cat===cat&&!['codeholo','flash'].includes(e.id)).map(e=>({id:'e-'+e.id,kind:'e',cat,name:e.name.replace(' / Glow','').replace(' / Pinch',''),desc:FX_INFO[e.id]||'',layers:[[e.id,{}]]})));

/* combinations: a filter and an effect meant for each other. `mix` is shown as the recipe */
const COMBOS=[
 ['Silver Tear','Hard black and white, pulled apart.',{f:['bw',{contrast:1.6}],e:['glitch',{amount:.6,split:0,size:64,seed:33}]},'Silver + Glitch'],
 ['Blue Print Dots','A cyanotype made with a dot screen.',{f:['bw',{tone:1,color:'#1f5a94',contrast:1.2}],e:['halftone',{size:8,paper:'#ffffff',ink:'#000000'}]},'Cyanotype + Halftone'],
 ['Golden Hour Leak','Low sun and an open film door.',{f:['grade',{warmth:.55,hamt:.4,high:'#ffc56b'}],e:['leak',{amount:1.1,angle:160,seed:12}]},'Golden + Light Leak'],
 ['Moon Echo','Three exposures by moonlight.',{f:['grade',{warmth:-.75,exposure:-.2,sat:.6,samt:.7,shadow:'#122a6a',contrast:1.2}],e:['echo',{spread:70,copies:5,angle:0,zoom:.05}]},'Moonlight + Echo'],
 ['Tri-X Slices','Press film cut into strips.',{f:['kodak',{stock:5,ganim:0}],e:['slices',{count:9,shift:.16,order:2}]},'Kodak + Slices'],
 ['Cinema Focus','One sharp line across a wide screen.',{f:['grade',{contrast:1.25,samt:.6,shadow:'#0e4a5a',hamt:.45,high:'#ffc890'}],e:['tilt',{radius:44,width:.24,pos:.42}]},'Cinema + Tilt Focus'],
].map(([name,desc,parts,mix])=>({id:'c-'+slug(name),kind:'c',cat:'Combination',name,desc:mix,note:desc,parts,layers:[parts.e,parts.f]}));

/* chosen by hand; the site keeps no usage statistics */
const FEATURED=['p-mercury','p-night-city','p-risograph','p-double-take','p-red-room'];
const PICKED_EFFECTS=['e-halftone','e-chrome','e-glitch','e-leak','e-ascii','e-kaleido','e-echo','e-dither'];

/* ---- the person's own presets, favourites and recents: kept in this browser only ---- */
const OWN_KEY='prismo.presets'; // the original key, so presets saved in earlier versions still load
const ownLooks=()=>store.get(OWN_KEY,[]).filter(p=>p&&p.name&&Array.isArray(p.layers)).map(p=>({id:'u-'+p.name,kind:'p',own:true,cat:'Yours',name:p.name,desc:p.layers.map(l=>EFX[l.type]&&EFX[l.type].name).filter(Boolean).filter((n,i,a)=>a.indexOf(n)===i).join(' + '),layers:p.layers}));
const BUILT_IN=new Map([...PRESETS,...FILTERS,...EFFECT_LOOKS,...COMBOS].map(l=>[l.id,l]));
const lookById=id=>BUILT_IN.get(id)||ownLooks().find(l=>l.id===id);
const favIds=()=>store.get('2222.favourites',[]),recentIds=()=>store.get('2222.recent',[]);
const isFav=id=>favIds().includes(id);
function toggleFav(id){const f=favIds(),on=!f.includes(id);store.set('2222.favourites',on?[id,...f]:f.filter(x=>x!==id));return on}
function noteRecent(id){store.set('2222.recent',[id,...recentIds().filter(x=>x!==id)].slice(0,12))}
