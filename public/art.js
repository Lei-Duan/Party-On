const ink='#1c1917',paper='#ebe5d6',white='#fcf8ef',blueC='#2353a3',redC='#d63b26',gold='#f1bf2c',sky='#97c8dc',light='#e5f2fa';
const loops=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const svg=(w,h,html)=>'<svg viewBox="0 0 '+w+' '+h+'" width="100%" height="100%" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">'+html+'</svg>';
const gr=(x,y,k,body,r=0)=>'<g transform="translate('+x+' '+y+') rotate('+r+') scale('+k+')">'+body+'</g>';
const rr=(x,y,w,h,c,rd=0,stroke='none',sw=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${rd}" stroke="${stroke}" stroke-width="${sw}"/>`;
const circ=(x,y,r,c,s='none',sw=0)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${s}" stroke-width="${sw}"/>`;
const path=(d,c='none',s='none',sw=0)=>`<path d="${d}" fill="${c}" stroke="${s}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
const st=(x,y,r,c=white)=>gr(x,y,r/20,path('M0-24Q1-3 20 0Q1 2 0 24Q-1 2-20 0Q-1-2 0-24',c));
const snow=(n,w,h,col=white)=>loops(n,i=>{let x=(i*97+i*i*13+21)%w,y=(i*43+i*i*7+7)%h;return i%8?circ(x,y,1.1+i%3*.7,col):st(x,y,5+i%9,col)});
function present(x,y,k,c,b,r){return gr(x,y,k,path('M0 -23C-38 -56 -33 -11 0 -22C36 -57 35 -11 0 -22','none',ink,9)+path('M0 -23C-38 -56 -33 -11 0 -22C36 -57 35 -11 0 -22','none',b,5)+rr(-26,-18,52,46,c,2,ink,3)+rr(-30,-23,60,14,c,2,ink,3)+rr(-5,-21,10,47,b),r)}
function skier(red=true){let c=red?redC:blueC;
return path('M-43 40L-35 53M30 38L35 53','none',ink,5)+path('M-60 55H59Q80 55 83 39','none',ink,6)+path('M-57 55H59Q80 55 83 39','none',gold,2.3)+
present(-47,1,.89,gold,red?blueC:redC,-10)+
path('M-17 4Q-64 -17 -69 -3L-93 -19L-81 -21L-86 -33Q-60 -31 -40 -23L-9 -12Z',c,ink,3)+
path('M-32 26Q-30 -28 9 -18Q31 -15 33 25',white,ink,3.7)+
circ(0,-33,29,white,ink,3.6)+path('M-18 -14Q0 -8 19 -19L24 -7 Q2 2 -25 -5Z',c,ink,3)+
path('M-30 -43Q-29 -81 -69 -64Q-35 -107 -5 -77Q11 -69 17 -48Z',c,ink,3.5)+circ(-68,-64,10,white,ink,3)+rr(-35,-54,62,14,white,6,ink,3)+
circ(11,-31,3.6,ink)+path('M24 -33L49 -26L25 -23Z','#e88927',ink,2.6)+circ(0,-21,4,'#ed9177')+
path('M-5 -14L30 -1L46 -6','none',ink,4)+circ(44,-6,7,c,ink,2.5)+
path('M-83 6H-39L-31 14H49L62 -6H80L67 24Q62 44 40 44H-44Q-64 43 -71 28Z',c,ink,3.5)+
path('M-67 20L-64 27M-55 20L-52 27','none',white,3)+st(20,28,11,gold)+st(-10,29,6,white)}
function mountain(w,h){
return rr(0,0,w,h,'#80b4cf')+circ(w*.72,h*.32,h*.24,'#f8d371')+
path('M0 260L127 125L183 174L253 83L368 215L468 125L700 289V410H0Z','#355490')+
path('M93 161L127 125L183 174L161 167L144 180L126 148L113 165ZM193 161L253 83L327 168L284 148L269 161L248 126L225 161L223 144Z',white)+
path('M0 222Q110 151 234 239Q397 158 600 226V400H0Z','#dee8df')+
loops(11,i=>gr(i*60-5,241+Math.sin(i)*28,.52+(i*33%6)/8,path('M0-72L-22-28H-13L-33 2H-6V14H6V2H33L13-28H22Z','#254e52')))+
path('M0 265Q124 208 248 268T612 252V400H0Z',white)+
path('M0 310Q171 322 300 295T611 277V400H0Z','#accfda')+snow(60,560,300)}
const artBack=['', '#edbd86','#96c7cb','#ece2c6','#86b7d7','#f6c559','#b8b1d0'];
function art(i){
let a=rr(0,0,560,332,artBack[i]);
if(i===4) a=mountain(560,332)+gr(434,128,1.02,skier(false),-9)+gr(239,219,1.54,skier(true),-12)+path('M11 310Q104 296 161 251Q133 291 24 319M346 199L492 165L407 194Z',white)+st(113,163,16)+st(475,47,14);
if(i===1) a+=circ(324,159,139,redC)+loops(6,k=>circ(324,159,68+k*11,'none','#2c2524',7))+circ(324,159,63,ink)+circ(324,159,42,gold)+circ(324,159,8,white)+gr(195,154,1.17,rr(-12,54,24,88,ink,11)+rr(-6,45,12,80,blueC,8)+rr(-52,-90,104,162,white,50,ink,6)+rr(-44,-80,88,112,sky,41)+loops(5,j=>rr(-29,-63+j*17,58,8,ink,5))+path('M-65-6V21A65 65 0 0 0 65 21V-6','none',ink,11)+rr(-27,127,54,16,gold,7,ink,5),-20)+st(104,55,25)+st(410,286,23)+path('M447 72V28L495 17V62','none',ink,7)+circ(436,73,13,ink)+circ(484,64,13,ink);
if(i===2)a+=loops(3,k=>gr(161+k*113,157+(k===1?-21:20),.98,rr(-72,-94,144,188,[gold,white,redC][k],13,ink,5)+circ(-25,-28,7,ink)+circ(25,-28,7,ink)+`<ellipse cx="0" cy="23" rx="${k===2?32:21}" ry="${k===0?18:38}" fill="${ink}"/>`+path('M-11 31Q0 20 11 31Q6 38 -11 33',k===2?gold:redC),k*13-12))+st(389,43,23)+path('M40 173L15 157M46 155L33 128M504 96L518 77M512 117L541 111','none',ink,7);
if(i===3)a+=loops(13,k=>path('M'+(k*45)+' 0v332','none','#d8ceb2',1.5))+loops(8,k=>path('M0 '+(k*45)+'H560','none','#d8ceb2',1.5))+path('M38 263C185 116 117 315 51 165C27 108 181 63 166 178Q164 236 237 212C351 158 382 285 229 278','none',blueC,8)+gr(321,163,1,rr(-34,-151,68,248,gold,4,ink,5)+rr(-34,-151,68,42,redC,4,ink,5)+rr(-34,-113,68,19,white,1,ink,5)+path('M-34 95L0 160L34 95L17 87L0 98L-18 87Z',white,ink,5)+path('M-11 137L0 158L11 137Z',ink)+path('M-17-88V83M17-88V83','none',ink,3),43)+st(466,190,34,redC)+st(233,70,28,blueC);
if(i===5)a+=gr(237,130,1,rr(-176,-90,352,156,blueC,40,ink,5)+path('M-113 58L-148 103L-76 65',blueC,ink,5)+loops(3,k=>circ(-75+k*61,-13,15,white)),-7)+gr(343,213,.94,rr(-155,-80,310,140,white,40,ink,5)+path('M74 57L138 98L123 50',white,ink,5)+path('M0 34 C-110-26 -20-78 0-39 C20-78 110-26 0 34',redC),6)+st(474,65,29)+st(125,285,26);
if(i===6)a+=gr(280,166,1,rr(-171,-99,342,202,redC,20,ink,6)+rr(-153,-78,306,136,white,9,ink,6)+rr(-120,-51,240,83,ink,40)+loops(2,k=>circ(-80+k*160,-10,29,gold)+circ(-80+k*160,-10,12,ink))+path('M-106 100L-86 67H86L106 100Z',sky,ink,5),8)+gr(251,79,1,path('M0 0L-58-44V44ZM58 0L0-44V44Z',blueC,ink,5),-8)+st(461,263,24)+st(68,137,24);
return svg(560,332,a)}
const gift=svg(84,84,gr(43,47,1.15,present(0,0,1,blueC,gold,-9))+st(71,12,8,'#e34233'));
const symbol=(i=0)=>'<i class="shape '+(i?'bl':'')+'">'+(i?'▲':'●')+'</i>';
const logo=()=>'<div class="logo">'+gift+'<strong>party-on</strong><small>今晚开局</small></div>';
const qr=()=>svg(25,25,rr(0,0,25,25,white)+loops(21,a=>loops(21,b=>{if((a<8&&(b<8||b>12))||(a>12&&b<8))return '';return (a*a*3+b*43+a*b*7+Math.floor(b/2)+a)%13<6?rr(a+2,b+2,1,1,ink):''}))+[[2,2],[16,2],[2,16]].map(([a,b])=>rr(a,b,7,7,ink)+rr(a+1,b+1,5,5,white)+rr(a+2,b+2,3,3,ink)).join(''));
