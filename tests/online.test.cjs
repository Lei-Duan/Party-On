'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {once}=require('node:events'),crypto=require('node:crypto'),{WebSocket}=require('ws');
const {createParty}=require('../server.cjs');
const {optionsFromEnv}=require('../online.cjs');
const origin='https://party.example.org';
const secret=crypto.randomBytes(32).toString('hex');
const env={PUBLIC_ORIGIN:origin,CLIP_BUCKET:'test-only',GM_DIGEST:crypto.createHash('sha256').update(secret).digest('hex'),INVITE:crypto.randomBytes(18).toString('hex'),ROOM_HOST:crypto.randomBytes(20).toString('hex')};
test('No unsafe online defaults when Cloud Run configuration is incomplete',()=>{
 assert.equal(optionsFromEnv({}),null);
 assert.throws(()=>optionsFromEnv({K_SERVICE:'sample'}));
 for(const key of Object.keys(env))assert.throws(()=>optionsFromEnv({...env,[key]:''}));
 assert.throws(()=>optionsFromEnv({...env,PUBLIC_ORIGIN:'http://bad.example.org'}));
});
test('Online host exchange, invite, guest isolation, distinct sockets and protected catalog',async t=>{
 const online=optionsFromEnv(env);
 let offline=false;
 const store={catalog:async()=>{if(offline)throw Error('private exception');return [{id:'GN001',url:'https://example.org/ticket'}]},inventory:async()=>({entries:[]}),close(){}};
 const room=createParty({port:0,bind:'127.0.0.1',online,onlineStore:store});
 await room.start();const base='http://127.0.0.1:'+room.server.address().port;
 const sockets=[];t.after(()=>{for(const s of sockets)s.terminate();room.close()});
 const request=(url,headers={},method='GET')=>fetch(base+url,{method,headers});
 for(const url of ['/setup','/library','/inventory','/index.html','/ready.html','/host.js','/scorebook.js','/voices.js','/levels.js','/convoy-engine.js','/convoy.js','/convoy-art.js','/manifest.json','/media/inventory.json','/Songbook-Player.html','/Songbook.csv']){
  assert([403,404].includes((await request(url)).status),url);
 }
 const show=await request('/host');assert.equal(show.status,200);
 assert(!(await show.text()).includes(secret));
 assert.equal((await request('/join')).status,200);
 for(const asset of ['/convoy-phone.js','/convoy-phone.css'])assert.equal((await request(asset)).status,200);
 const claim=(value,source=origin)=>request('/claim',{origin:source,authorization:'Bearer '+value},'POST');
 assert.equal((await claim('invalid')).status,403);
 assert.equal((await claim(secret,'https://other.example.org')).status,403);
 const ok=await claim(secret);
 assert.equal(ok.status,204);
 const cookie=ok.headers.get('set-cookie');
 for(const attr of ['HttpOnly','Secure','SameSite=Strict','Path=/'])assert(cookie.includes(attr));
 const owner={cookie:cookie.split(';')[0]};
 const {codes,join,host,cloud}=await(await request('/setup',owner)).json();
 assert(cloud);assert.equal(join,env.INVITE);assert.equal(host,env.ROOM_HOST);
 assert.equal(codes.length,1);assert.equal(codes[0].link,origin+'/join#'+join);
 assert(codes[0].qr.startsWith('data:image/png'));assert(!codes[0].link.includes(host));
 assert((await (await request('/host',owner)).text()).includes('host.js'));
 assert.equal((await request('/ready.html',owner)).status,200);
 assert.deepEqual(await(await request('/inventory',owner)).json(),{entries:[]});
 assert.equal((await(await request('/library',owner)).json())[0].id,'GN001');
 offline=true;
 const bad=await request('/library',owner);assert.equal(bad.status,503);
 assert(!(await bad.text()).includes('private exception'));
 const connect=async(headers={},source=origin)=>{
  const s=new WebSocket(base.replace('http','ws')+'/room',{origin:source,headers});sockets.push(s);
  await once(s,'open');return s;
 };
 const auth=async(s,data)=>{const event=once(s,'message');s.send(JSON.stringify(data));return JSON.parse((await event)[0])};
 await assert.rejects(connect(owner,'https://other.example.org'));
 assert.equal((await auth(await connect(),{type:'host',token:host})).type,'denied');
 assert.equal((await auth(await connect(),{type:'join',name:'A',token:'invalid'})).type,'denied');
 assert.equal((await auth(await connect(owner),{type:'host',token:host})).type,'ready');
 assert.equal((await auth(await connect(),{type:'join',name:'A',token:join})).type,'welcome');
});
