// Top view. The host turns this group and draws its upright seat number separately.
const convoyCar=(team,seat)=>{
  const paint=team?blueC:redC;
  const trim=[gold,white,'#79e2c9','#ffabb1'][seat-1]||gold;
  return loops(4,i=>rr(i<2?-16:8,i%2?10:-15,9,5,ink,2))+
    rr(-21,-13,42,26,paint,7,ink,1.8)+
    rr(-22,-8,3,16,paper,1.4,ink,1)+rr(19,-8,3,16,paper,1.4,ink,1)+
    path('M-13 -9L-10 -7V7L-13 9Q-17 0 -13 -9M10 -9L14 -10Q18 0 14 10L10 9Z',sky,ink,1.3)+
    path('M-8 -10H8M-8 10H8','none',light,1.4)+
    path('M-18 -6V6','none',trim,2.4)+
    loops(2,i=>circ(18.2,i?7:-7,2.2,'#ffe590',ink,1));
};

const convoyArt=()=>{
  const truck=(paint,ribbon)=>
    // A wrapped parcel and a snowman ride together in each little pickup.
    present(-72,-39,1.28,gold,ribbon,-9)+
    path('M-10 -50Q-41 -55 -64 -78L-46 -76L-47 -90Q-32 -70 1 -68Z',paint,ink,3.5)+
    circ(4,-33,35,white,ink,4)+
    circ(6,-82,32,white,ink,4)+
    path('M-24 -95Q-29 -123 -53 -115Q-24 -150 9 -132Q30 -122 31 -97Z',paint,ink,4)+
    circ(-52,-116,10,white,ink,3.5)+rr(-29,-106,66,15,white,6,ink,3.5)+
    circ(17,-82,3.6,ink)+circ(5,-73,5,'#f4a191')+
    path('M30 -84L58 -77L30 -72Z','#ec8326',ink,3)+
    path('M13 -67Q18 -62 23 -68','none',ink,3)+
    path('M-21 -61Q0 -49 26 -57L28 -45Q-4 -36 -25 -48Z',paint,ink,3)+
    path('M59 -42L42 -17','none',ink,6)+path('M-4 -30L45 -34','none',ink,5)+
    circ(43,-35,8,paint,ink,3)+
    path('M-114 -13H53L70 -57H83L69 -14H104Q123 -14 123 8V34H-110Z',paint,ink,4)+
    rr(-115,-18,84,12,paint,4,ink,3.4)+
    rr(-119,23,248,14,paper,6,ink,4)+
    rr(108,-4,15,18,gold,6,ink,3)+
    path('M-102 5H-88M-75 5H-61','none',white,4)+st(3,7,14,gold)+
    loops(2,i=>gr(i?76:-70,31,1,circ(0,0,27,ink)+circ(0,0,16,white)+circ(0,0,9,gold,ink,3)));
  const flag=gr(462,154,.9,path('M0 0V-132','none',ink,7)+
    rr(0,-127,84,54,white,1,ink,4)+loops(12,i=>rr(i%3*28+(i%6<3?0:14),-127+Math.floor(i/3)*13.5,14,13.5,ink))+
    circ(0,-132,6,gold,ink,3),5);
  return svg(560,332,
    rr(0,0,560,332,'#89bece')+circ(346,97,72,'#ffe4a1')+
    path('M0 128L92 67L178 128L241 54L371 176L541 99L560 108V260H0Z','#427385')+
    path('M201 101L241 54L300 110L262 93L244 100L234 87Z',white)+
    snow(42,560,175)+path('M0 135Q102 101 242 153T560 120V332H0Z',white)+
    flag+path('M0 232Q140 157 298 198T560 179V332H0Z','#b2d3df')+
    path('M157 195L280 164M393 222L551 191M224 295L526 260','none',white,9)+
    gr(370,146,.74,truck(blueC,redC),-7)+
    gr(179,222,1.24,truck(redC,blueC),-7)+
    path('M9 305L65 282M10 275L38 264M347 273L439 257','none',white,7)+
    st(55,111,16)+st(310,46,13)+st(503,221,23));
};
