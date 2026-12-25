'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
function optionsFromEnv(env){
 if(!env.K_SERVICE&&!env.PUBLIC_ORIGIN&&!env.CLIP_BUCKET)return null;
 const {PUBLIC_ORIGIN:origin,CLIP_BUCKET:bucket,GM_DIGEST:hash,INVITE:join,ROOM_HOST:host}=env;
 if(!/^https:\/\/[a-z0-9.-]+$/i.test(origin)||!bucket||!/^[a-f0-9]{64}$/.test(hash)||
    !/^[a-f0-9]{36}$/.test(join)||!/^[a-f0-9]{40}$/.test(host))throw Error('Incomplete online room configuration');
 const valid=key=>typeof key==='string'&&/^[a-f0-9]{64}$/.test(key)&&
    timingSafeEqual(createHash('sha256').update(key).digest(),Buffer.from(hash,'hex'));
 const field='__Host-gn-control';
 function owner(req){
  const part=(req.headers.cookie||'').split(/;\s*/).find(p=>p.startsWith(field+'='));
  return valid(part?.slice(field.length+1));
 }
 function claim(req,res){
  const key=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if(req.method!=='POST'||req.headers.origin!==origin||!valid(key))return false;
  // Browser never sends the initial URL fragment to the HTTP server or as a referrer.
  res.writeHead(204,{'Cache-Control':'no-store','Set-Cookie':field+'='+key+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=43200'});
  res.end();return true;
 }
 return {origin,bucket,join,host,owner,claim};
}
module.exports={optionsFromEnv};
