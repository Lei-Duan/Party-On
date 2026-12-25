const $=s=>document.querySelector(s);
const nav=(n,a,selected=false,action='step')=>`<button type="button" data-a="${action}" data-i="${n}" class="${selected?'selected':''}">${a}</button>`;
const list=(items,cls='')=>'<div class="proposals '+cls+'">'+items.map(([a,b],j)=>`<article><h3><em>0${j+1}</em>${a}</h3><p>${b}</p></article>`).join('')+'</div>';
const sub=(a,b)=>'<div class="subhead"><h2>'+a+'</h2><p>'+b+'</p></div>';
const context=(a,b)=>'<aside><b>'+a+'</b><span>'+b+'</span></aside>';
const lead=(a,b)=>'<div class="lead"><h1>'+a+'</h1><p>'+b+'</p></div>';
