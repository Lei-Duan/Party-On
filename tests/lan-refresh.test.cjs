'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {createParty}=require('../server.cjs');
const loopback='127.0.0.1';
const ipv4=address=>({address,family:'IPv4',internal:false});

async function fixture(t,bind='0.0.0.0'){
 let interfaces={};
 t.mock.method(os,'networkInterfaces',()=>interfaces);
 // Exercise LAN selection while both the room and the clip store stay on loopback.
 const listen=http.Server.prototype.listen;
 t.mock.method(http.Server.prototype,'listen',function(port,host,ready){
  assert.equal(port,0);
  return listen.call(this,0,loopback,ready);
 });
 const mediaDir=fs.mkdtempSync(path.join(os.tmpdir(),'party-lan-'));
 const blob='a'.repeat(32);
 fs.writeFileSync(path.join(mediaDir,blob+'.m4a'),'inert test bytes');
 fs.writeFileSync(path.join(mediaDir,'manifest.json'),JSON.stringify([{id:'sample',blob}]));
 const room=createParty({port:0,bind,mediaDir});
 t.after(()=>{room.close();fs.rmSync(mediaDir,{recursive:true,force:true})});
 await room.start();
 const port=room.server.address().port;
 async function get(route){
  const res=await fetch('http://'+loopback+':'+port+route);
  assert.equal(res.status,200);
  return res.json();
 }
 return {
  network:value=>{interfaces=value},
  setup:()=>get('/setup'),
  library:async ip=>new URL((await get('/library?ip='+encodeURIComponent(ip)))[0].url).hostname,
  port
 };
}

test('Local invites follow Wi-Fi changes without replacing room credentials',async t=>{
 const app=await fixture(t);
 const initial=await app.setup();
 assert.equal(initial.localOnly,true);
 const check=async ips=>{
  const next=await app.setup();
  assert.equal(next.host,initial.host);
  assert.equal(next.join,initial.join);
  assert.equal(next.localOnly,ips[0]===loopback);
  assert.deepEqual(next.codes.map(c=>c.link),ips.map(ip=>'http://'+ip+':'+app.port+'/join#'+initial.join));
  assert(next.codes.every(c=>c.qr.startsWith('data:image/png')));
  if(!next.localOnly)assert.notEqual(next.codes[0].qr,initial.codes[0].qr);
 };
 app.network({en0:[ipv4('192.168.1.2')]});
 await check(['192.168.1.2']);
 app.network({utun0:[ipv4('172.20.3.4')],en0:[ipv4('10.1.0.2')]});
 await check(['10.1.0.2','172.20.3.4']);
 app.network({});
 await check([loopback]);
});

test('Each library request validates the selected interface even without a setup refresh',async t=>{
 const app=await fixture(t);
 app.network({en0:[ipv4('192.168.1.2')]});
 assert.equal(await app.library(loopback),loopback);
 assert.equal(await app.library('192.168.1.2'),'192.168.1.2');
 app.network({en0:[ipv4('10.1.0.2')],en1:[ipv4('10.2.0.3')],other:[ipv4('203.0.113.4')]});
 assert.equal(await app.library('10.2.0.3'),'10.2.0.3');
 for(const invalid of ['192.168.1.2','203.0.113.4','10.2.0.3@example.org','']){
  assert.equal(await app.library(invalid),'10.1.0.2');
 }
 app.network({});
 assert.equal(await app.library('10.1.0.2'),loopback);
});

test('Loopback-only rooms never advertise a LAN invite or LAN clip URL',async t=>{
 const app=await fixture(t,loopback);
 app.network({en0:[ipv4('192.168.1.2')]});
 const setup=await app.setup();
 assert.equal(setup.localOnly,true);
 assert.deepEqual(setup.codes.map(c=>new URL(c.link).hostname),[loopback]);
 assert.equal(await app.library('192.168.1.2'),loopback);
});
