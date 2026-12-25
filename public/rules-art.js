// Rules use examples only. Do not sample the live deck, songs or player roster.
const rulesGuide=(()=>{
  const green='#16684f',cream='#fff9e9',mint='#bbdfce',peach='#f8c69a',yellow='#ffda70',ice='#b8dcf1',lilac='#d9d1ee';
  const line=(d,w=3,c=ink)=>path(d,'none',c,w);
  const text=(x,y,t,size=18,c=ink)=>`<text x="${x}" y="${y}" text-anchor="middle" fill="${c}" font-size="${size}" font-weight="800">${t}</text>`;
  const arrow=(x,y,r=0,k=1)=>gr(x,y,k,line('M-12 0H12M3-9L12 0 3 9',5),r);
  const badge=(x,y,t,c=gold,r=16)=>circ(x,y,r,ink)+circ(x,y-2,r-1,c,ink,2.5)+text(x,y+4,t,r+1,c===gold?ink:white);
  const check=(x,y,k=1)=>gr(x,y,k,circ(0,1,16,ink)+circ(0,-1,16,green,ink,2)+line('M-8-1L-2 5 8-7',4,white));
  const tile=(x,y,w,t,c=cream,s=20)=>rr(x-w/2,y-17,w,38,ink,7)+rr(x-w/2,y-19,w,37,c,7,ink,2.4)+text(x,y+6,t,s,c===blueC||c===redC?white:ink);
  const note=(x,y,c=ink)=>gr(x,y,1,line('M-8 8V-10L11-14V5',4,c)+circ(-12,9,6,c)+circ(7,6,6,c),-8);
  const joy=(x,y)=>gr(x,y,1,circ(0,0,26,cream,ink,2.5)+circ(0,0,18,paper)+line('M0 0L9-9',10)+circ(9,-9,13,redC,ink,2)+circ(6,-13,3.5,white));
  const flag=(x,y,k=1)=>gr(x,y,k,rr(-13,20,26,6,ink,3)+line('M0 20V-35',4)+path('M1-32H38L27-17L38-2H1Z',green,ink,2)+line('M8-17L13-12L22-23',3,white)+circ(0,-36,4,gold,ink,2));
  const mic=gr(0,0,1,rr(-6,12,12,25,ink,3)+rr(-14,-32,28,46,cream,14,ink,3)+loops(4,i=>rr(-9,-22+i*7,18,3,ink,2))+line('M-21-4V2A21 21 0 0 0 21 2V-4',4)+rr(-12,32,24,6,gold,2,ink,2),-18);
  const headphones=line('M-32 5V-5A32 32 0 0 1 32-5V5',8)+loops(2,i=>rr(i?21:-38,-7,17,32,redC,6,ink,3));
  const pencil=(x,y)=>gr(x,y,1,rr(-9,-48,18,53,gold,2,ink,2.5)+rr(-9,-48,18,12,redC,2,ink,2)+line('M-9-32H9',5,cream)+path('M-9 4L0 22L9 4Z',white,ink,2)+path('M-4 15L0 23L4 15Z',ink),38);
  const heart=path('M0 15C-39-6 -11-26 0-10C11-26 39-6 0 15',redC,ink,2);
  const clock=(x,y,k,label)=>gr(x,y,k,rr(-8,-41,16,10,gold,3,ink,2)+circ(0,0,32,redC,ink,3)+circ(0,0,26,cream,ink,2)+text(0,7,label,19));
  const cake=circ(0,2,23,'#a85934',ink,2)+circ(0,0,23,white,ink,2)+circ(0,0,19,'#f3c198')+
    loops(8,i=>gr(0,0,1,circ(0,-15,5.4,white)+circ(0,-15,3.6,redC),i*45))+st(0,0,10,gold);
  const tray=rr(-49,-18,98,44,ink,10)+rr(-49,-22,98,44,redC,10,ink,2)+rr(-45,-18,90,36,cream,7,ink,2)+cake+badge(-48,1,1,redC,13)+badge(48,1,2,redC,13);
  const car=(x,y,n)=>gr(x,y,1.16,convoyCar(0,n)+text(0,5,n,13,white));
  const wheels=(x,y)=>line(`M${x} ${y}h-12m12 8h-6`,2.5);
  const key=(x,y,r,c)=>rr(x-17,y-17,34,37,ink,7)+rr(x-17,y-19,34,36,c,7,ink,2.5)+gr(x,y,1,path('M-6-9L9 0L-6 9Z',c===gold?ink:white),r);
  const face=(x,y,c,r)=>gr(x,y,.92,rr(-20,-26,40,52,c,7,ink,2.5)+circ(-7,-9,2.8,ink)+circ(7,-9,2.8,ink)+circ(0,9,8,ink)+path('M-5 12Q0 6 5 12Q0 17-5 12',redC),r);
  const diagram=[
    mini=>[
      [peach,'首棒听原曲','戴耳机，记住旋律',gr(99,53,1.04,headphones+note(0,0))+st(150,31,12)+st(45,66,8)],
      [ice,'换词不换调',mini?'猜手摘耳机听':'接棒人摘耳机听',gr(65,49,1,mic)+note(107,39)+line('M130 30Q150 48 130 68M141 20Q170 48 141 78',4,blueC)+st(41,29,9)],
      [mint,'末棒猜原曲','20 首选 1 至 3 首',loops(20,i=>rr(44+i%5*23,11+Math.floor(i/5)*20,18,16,[1,7,15].includes(i)?gold:cream,3,ink,2))+check(158,68)]
    ],
    mini=>[
      [ice,'猜手背对屏幕',mini?'另一人看两张卡':'喊手先认自己的号',mini?tile(68,51,62,'1 号')+tile(138,51,62,'2 号',gold):loops(4,i=>tile(48+i*36,i%2?56:46,31,i+1,i%2?gold:cream))],
      [yellow,mini?'按号连喊':'看指令齐喊',mini?'先喊 1 号，再喊 2 号':'只喊自己卡上的字',mini?tile(59,50,52,'嘴七')+arrow(101,50)+tile(142,50,52,'舌八'):face(60,57,gold,-11)+face(101,41,cream,0)+face(142,57,redC,11)+line('M36 35L24 28M45 24L40 12M164 36L178 30M155 24L162 12')],
      [mint,'抢答四字成语','越早猜中得分越高',tile(96,51,121,'七嘴八舌')+check(155,34)+st(38,77,10)]
    ],
    mini=>[
      [lilac,mini?'两人分方向':'分好方向',mini?'一人上下，一人左右':'留一人猜，其余人画',key(69,29,-90,gold)+key(69,71,90,gold)+key(113,50,180,blueC)+key(154,50,0,blueC)],
      [ice,'合力运笔','错开按，画出弧线',line('M36 74Q59 42 77 64C105 94 78 39 129 58',4,blueC)+pencil(142,41)+st(90,28,10)],
      [yellow,mini?'一起画完':'看图抢猜',mini?'60 秒内完成一幅画':'只能喊方向，不能写字',gr(77,53,1.55,line('M-18-3L-17-18L-7-12Q0-14 7-12L17-18L18-3Q23 17 0 17Q-23 17 -18-3Z',2)+circ(-8,0,1.8,ink)+circ(8,0,1.8,ink)+line('M-5 6Q-2 9 0 5Q3 9 5 6',1.8))+ (mini?check(140,50,1.25):tile(144,42,54,'猫？',cream,17))]
    ],
    mini=>[
      [peach,'同向合推',mini?'一人握一端':'认准自己的编号把手',gr(100,61,.97,tray)+arrow(53,22,-90,.82)+arrow(147,22,-90,.82)],
      [ice,'转弯过关','按顺序停靠任务点',gr(67,59,.65,tray,-27)+line('M107 44Q109 22 142 26V69',3)+badge(138,25,1)+badge(142,72,2)],
      [mint,'绿旗停稳','停满 1 秒算送达',gr(65,55,1,cake)+flag(112,51,1.08)+check(155,69,.8)]
    ],
    mini=>[
      [yellow,'看两个场景','一句话回应两个场景',tile(66,39,87,'看牙医',cream,18)+tile(128,65,87,'谈加薪',blueC,18)],
      [peach,'各写一句','30 秒内，最多 15 字',tile(88,57,113,'那我开口了',cream,17)+pencil(147,43)],
      [mint,mini?'互相投票':'匿名投票',mini?'选另一人的答案':'投给别人，不能投自己',tile(97,31,103,'A      · · ·',cream,17)+tile(97,71,103,'B      · · ·',gold,17)+gr(149,65,1.24,heart,-9)]
    ],
    mini=>[
      [lilac,'看原句 3 秒',mini?'裁判选句，转身看屏':'先背屏，锁题再转身',tile(100,54,145,'大家圣诞快乐',cream,20)+st(159,22,10)],
      [ice,'消失后倒念','从最后一个字念起',tile(100,58,145,'乐快诞圣家大',blueC,20)+line('M156 24H49M57 16L49 24L57 32',4)],
      [yellow,'说完就停表',mini?'裁判停表，轮流答题':'答对 3 分，最多 5 分',clock(71,54,.9,'2s')+ (mini?check(133,53,1.3):badge(136,52,'+5',green,22))]
    ],
    mini=>[
      [ice,'一人一车','推摇杆，开自己的车',joy(59,49)+arrow(101,50,0,.72)+car(146,50,1)],
      [yellow,'窄门排队过','一次只过一辆车',car(57,50,2)+car(130,50,1)+loops(2,j=>gr(104,j?86:14,1,rr(-7,-12,14,24,ink,2)+line('M-4-5L4-9M-4 6L4 2',4,gold)))+circ(80,19,8,redC,ink,2)+arrow(169,51,0,.75)],
      [mint,mini?'两车都到站':'全队到齐',mini?'等同伴一起完成':'等最后一辆到站',wheels(44,63)+car(76,31,1)+car(76,68,2)+flag(120,52)+check(155,66,.86)]
    ]
  ];
  return (game,mini)=>'<ol class="rules-guide" aria-label="三步学会">'+diagram[game](mini).map(([bg,title,detail,art],i)=>
    `<li><div style="background:${bg}">${svg(200,100,art)}</div><section><b><i>${i+1}</i>${title}</b><span>${detail}</span></section></li>`
  ).join('')+'</ol>';
})();
