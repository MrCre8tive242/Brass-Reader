// Profile illustrations for the 1320 × 580 instrument area. The three moving
// piston stems are painted separately, at the casing coordinates below.
export const valveX = {
  trumpet: [565,657,749], mellophone: [490,552,614],
  baritone: [523,595,667], sousaphone: [412,650,888],
};

const brass = ['#73400e','#d69736','#fff1ac','#fffdf0','#f7cc60','#bf761f','#71320c','#331506','#b56814','#f7c84c','#fff3b1','#975411'];
const chrome = ['#566376','#98a7b8','#f6fbff','#ffffff','#c6d4e1','#828c98','#394253','#131f2c','#75818e','#e4edf7','#ffffff','#657282'];
const black = ['#080b0e','#212732','#424951','#66717c','#2c3036','#101418','#070809','#070809','#12161b','#313941','#41454c','#0a0d0f'];
function gradient(name: string, colors: string[], vertical=false) {
  return `<linearGradient id="${name}" x2="${vertical?0:1}" y2="${vertical?1:0}">${colors.map((c,i)=>`<stop offset="${[0,8,18,23,28,42,53,60,72,85,92,100][i]}%" stop-color="${c}"/>`).join('')}</linearGradient>`;
}
const defs = [brass,chrome,black].map((a,i)=>gradient('gsb'[i],a,true)+gradient('GSB'[i],a)).join('');
const box = (x:number,y:number,w:number,h:number,f='G',r=2) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#${f})" stroke="#161007" stroke-opacity=".55"/>`;
const form = (d:string,f='g') => `<path d="${d}" fill="url(#${f})" stroke="#21170d" stroke-width="1"/>`;
const oval = (x:number,y:number,w:number,h:number,f='g',rim='G',sw=2) =>
  `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="url(#${f})" stroke="url(#${rim})" stroke-width="${sw}"/>`;
function pipe(d:string,w:number,metal='g') {
  const palette = metal==='s'?chrome:brass;
  return [0,1,2,3,4,5,6,7,8,9].map((i) =>
    `<path d="${d}" transform="translate(0 ${-w*i*.029})" stroke="${palette[[6,9,10,8,7,6,5,4,2,3][i]]}" stroke-width="${w*(1-i*.102)}" stroke-linejoin="round" fill="none"/>`).join('');
}
function barrel(x:number,y:number,w:number,h:number,m:string) {
  const a=m.toUpperCase();
  let s=box(x-w/2,y,w,h,a,6);
  s+=box(x-w/2,y+h*.11,w,h*.32,'S');
  for (const [offset,size] of [[0,.068],[.08,.02],[.415,.026],[.46,.012],[.90,.02],[.94,.07]]) {
    s+=box(x-w*.55,y+h*offset,w*1.1,h*size,a,4);
  }
  for(let j=-8;j<=8;j++)s+=box(x+w*j/16,y+3,1,h*.042,'S',0);
  return s+box(x-w*.31,y+h*1.01,w*.62,h*.023,'S');
}
function mouth(x:number,y:number,k:number) {
  return `<g transform="translate(${x},${y}) scale(${k})">`+
    form('M0 -26 Q34 -27 47 -16 T122 -10 V10 Q60 10 47 16 T0 26 Z','s')+
    box(-5,-29,13,58,'s',6)+box(13,-27,6,54,'s')+box(90,-13,41,26,'s')+'</g>';
}
// A flared bell has reflections that follow its taper.
function bell(x:number,y:number,len:number,r:number,end:number,m='g') {
  const colors=m==='g'?brass:chrome;
  let s='';
  const curve=(k:number,back=false)=>{
    const a=[x,y+r*k],b=[x+len*.74,y+(r+10)*k],c=[x+len*.95,y+end*.32*k],d=[x+len,y+end*k];
    return back?`L${d}C${c} ${b} ${a}`:`M${a}C${b} ${c} ${d}`;
  };
  // Follow the expanding flare with small interpolated bands of reflected light.
  const steps = (colors.length - 1) * 8;
  for (let i = 0; i <= steps; i++) {
    const k = 1 - i * 2 / (steps + 1);
    const t = (steps - i) / 8;
    const index = Math.floor(t);
    const rgb = [1, 3, 5].map(offset => {
      const channel = (n: number) => parseInt(colors[n].slice(offset, offset + 2), 16);
      return Math.round(channel(index) + (channel(Math.ceil(t)) - channel(index)) * (t - index));
    });
    s += `<path d="${curve(-k)} ${curve(1,true)} Z" fill="rgb(${rgb})"/>`;
  }
  return s+oval(x+len,y,end*.088,end,m,m.toUpperCase(),8);
}
function sousa() {
  let s=pipe('M440 307H225a99 99 0 0 0 0 198H415',76)+pipe('M872 247H1050a129 129 0 0 1 0 258H874',83);
  s+=pipe('M427 382H282a35 35 0 0 0 0 70H428',48,'s')+pipe('M875 350H1024a42 42 0 0 1 0 84H875',59,'s');
  for(const x of [250,280,983,1016])s+=box(x,x<400?264:200,21,92,'s',6)+box(x,457,22,94,'s',6);
  s+=box(400,256,500,62,'g')+box(400,403,500,74,'g');
  for(const x of valveX.sousaphone)s+=barrel(x,219,143,320,'g');
  s+=pipe('M656 360H724a58 58 0 0 1 0 116H656',46);
  return s+box(657,332,20,55,'s')+box(657,448,20,55,'s');
}
function marching(low:boolean) {
  const m=low?'g':'s',a=m.toUpperCase();
  const x=valveX[low?'baritone':'mellophone'];
  let s=low?
    pipe('M745 301H290a118 118 0 0 0 0 236H913a82 82 0 0 0 0-164H668',51,m)+
    pipe('M510 353H335a65 65 0 0 0 0 130H834a38 38 0 0 0 0-76H680',36,m):
    pipe('M752 277H308a126 126 0 0 0 0 252H640a108 108 0 0 0 0-216H490',36,m)+
    pipe('M490 318H387a62 62 0 0 0 0 124H641',24,m);
  s+=bell(390,low?301:277,low?867:790,low?28:20,low?220:252,m);
  s+=pipe(low?'M527 378H358a27 27 0 0 0 0 54H660':'M496 415H300a25 25 0 0 0 0 50H617',low?29:23,m);
  s+=pipe(low?'M645 359H895a56 56 0 0 1 0 112H650':'M605 394H860a64 64 0 0 1 0 128H808a18 18 0 0 1 0-36H852a24 24 0 0 0 0-48H625',low?32:24,m);
  for(const xx of x)s+=barrel(xx,low?246:221,low?57:48,low?238:251,m);
  s+=pipe(low?'M80 272H723a113 113 0 0 1 0 226H438a53 53 0 0 1 0-106H573a28 28 0 0 1 28 28':'M136 318H618a88 88 0 0 1 0 176H450a56 56 0 0 1 0-112H580a31 31 0 0 1 31 31',low?31:24,m);
  s+=mouth(low?44:116,low?272:318,low?1.22:1);
  for(const xx of [low?177:228,low?292:315])s+=box(xx,low?253:302,12,low?38:32,m);
  for(const xx of [low?735:771,low?761:825])s+=box(xx,low?339:378,12,low?40:32,m);
  s+=box(465,low?390:381,9,110,a)+box(473,low?390:381,5,110,a);
  s+=pipe(low?'M715 270q-32-56 32-45':'M674 317q-29-49 30-39',10,m);
  return s;
}

function keywork(centres:number[],y:number,metal:string,reed:boolean) {
  let s='';
  for(const dy of [38,49,-45])s+=box(centres[0]-64,y+dy,centres[5]-centres[0]+111,7,metal);
  for(const x of centres) {
    s+=box(x-18,y-46,8,91,metal.toUpperCase())+oval(x-14,y-46,8,8,metal)+oval(x-14,y+46,8,8,metal);
    s+=box(x-6,y,12,43,metal.toUpperCase())+oval(x,y,22,22,metal,'G',2);
    s+=oval(x,y,14,14,reed?'b':'s',metal.toUpperCase(),4);
  }
  return s;
}
function clarinet() {
  let s=form('M46 265 Q116 259 166 259 L198 259 V318 H153 L46 281Z','b');
  s+=box(53,258,128,5,'g')+box(117,253,43,69,'s',5);
  for (const x of [125,151])s+=box(x,307,7,29,'S')+box(x-4,331,15,7,'s');
  s+=box(181,256,835,65,'b')+box(190,249,133,80,'b',18);
  for(const x of [186,200,309,325,627,644,992,1008])s+=box(x,247,10,83,'s');
  s+=form('M1016 256 Q1179 251 1247 177 V401 Q1179 326 1016 321Z','b');
  s+=oval(1247,289,20,112,'b','S',8);
  s+=keywork([410,482,554,724,796,868],289,'s',true);
  for(const x of [357,381,588,619,674,893,922,952])s+=box(x,244,9,79,'S')+oval(x+6,251,17,10,'s','S');
  for(const y of [218,232,346,360])s+=box(520,y,215,8,'s')+oval(516,y,22,9,'s','S');
  s+=box(337,277,58,12,'s')+oval(343,283,21,13,'s','S');
  for (const x of [603,644,901,941])s+=oval(x,319,23,10,'s','S');
  return s;
}
function sax(tenor:boolean) {
  // Mouthpiece at left, bell up, with a deeper S-neck on the tenor.
  const neck=tenor?'M161 416C246 374 209 275 281 260S344 377 430 377':'M164 478Q228 337 349 377';
  const root=tenor?430:349;
  let s=pipe(neck,36);
  s+=`<g transform="translate(${tenor?'46 452) rotate(-19':'111 550) rotate(-55'})">`+
    form('M0 -18 L104 -26 L139 -23 V22H72L0 0Z','b')+box(63,-28,39,56,'g')+box(71,22,8,17)+box(90,22,8,17)+'</g>';
  s+=form(`M${root} 348 L1073 315V439L${root} 406Z`);
  s+=pipe('M1066 377H1110C1275 377 1276 212 1106 212H1066',125);
  s+=box(root-6,337,24,82,'g')+box(1050,307,20,138,'g');
  for(const x of [865,950,1030,1100])s+=oval(x,375,39,39,'g','G',5);
  s+=keywork(tenor?[480,536,592,727,788,846]:[421,484,547,693,757,821],377,'g',false);
  for(const y of [302,315,430,446])s+=box(root+24,y,968-root,7)+oval(root+47,y,15,9);
  for(const x of [607,642,672])s+=box(x,310,15,81)+oval(x,310,13,25);
  s+=pipe('M1040 331L976 206',23)+box(1015,205,22,93);
  s+=`<g transform="translate(1080 212) rotate(198)">`+bell(0,0,282,60,136)+'</g>';
  for(const x of [966,1052])s+=oval(x,184,35,35,'g','G',8)+pipe(`M${x-43} 217V162Q${x} 97 ${x+43} 162V217`,7);
  s+=pipe('M1128 427Q1287 387 1248 251',8);
  return '<g transform="translate(0 32) scale(1 .95)">'+s+'</g>';
}
export type Wind = 'altoSax' | 'tenorSax' | 'clarinet';
// Fixed bell section, tuning bow, mouthpiece and chrome inner slide tubes.
// The outer slide moves independently in the canvas, in the same coordinates.
function trombone() {
  return pipe('M451 287H174C29 287 29 175 174 175H318',32)
    + bell(267,175,485,16,139)
    + pipe('M130 375H818M370 468H818',19,'s')
    + pipe('M413 285Q460 285 460 330V467',26)
    + pipe('M379 376V468',20)
    + pipe('M223 175V287',15,'s')
    + [175,245].map(x=>box(x,155,13,40,'S')+box(x,267,13,40,'S')).join('')
    + [375,468].map(y=>box(361,y-16,36,32)+box(435,y-17,49,34)).join('')
    + form('M55 345L100 354L130 365H167V385H130L100 396L55 405Z','s')
    + box(50,344,13,62,'S',5)+box(158,358,60,34,'G');
}

export type Body = 'trombone' | Exclude<keyof typeof valveX,'trumpet'> | Wind;
export function instrumentSvg(id: Body) {
  const body=id==='trombone'?trombone():id==='sousaphone'?sousa():id==='baritone'||id==='mellophone'?marching(id==='baritone'):
    id==='clarinet'?clarinet():sax(id==='tenorSax');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="2640" height="1160" viewBox="0 0 1320 580"><defs>${defs}</defs>${body}</svg>`;
}
