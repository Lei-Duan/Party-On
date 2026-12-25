'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {randomBytes}=require('node:crypto');
// Object bytes travel directly from this dedicated local store. There is no directory listing.
function createStore(dir=path.join(__dirname,'media'),starter=null){
 const tickets=new Map();
 const server=http.createServer((req,res)=>{
  const deny=(status,headers={})=>{res.writeHead(status,headers);res.end()};
  const ref=tickets.get(req.url);
  if(!['GET','HEAD'].includes(req.method)||!ref||ref.until<Date.now())return deny(404);
  const st=fs.lstatSync(ref.file,{throwIfNoEntry:false});
  if(!st?.isFile()||!st.size)return deny(404);
  let start=0,end=st.size-1;
  const headers={'Content-Type':'audio/mp4','Cache-Control':'private, no-store','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
  const range=req.headers.range;
  const fail=()=>deny(416,{'Content-Range':'bytes */'+st.size});
  if(range){
   const m=/^bytes=(\d*)-(\d*)$/.exec(range);
   if(!m||(!m[1]&&!m[2]))return fail();
   if(!m[1])start=Math.max(0,st.size-Number(m[2]));
   else {start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]))}
   if(start>end||!Number.isSafeInteger(start))return fail();
   headers['Content-Range']='bytes '+start+'-'+end+'/'+st.size
  }
  headers['Content-Length']=end-start+1;
  res.writeHead(range?206:200,headers);
  if(req.method==='HEAD')return res.end();
  const file=fs.createReadStream(ref.file,{start,end});
  file.on('error',()=>res.destroy());res.on('close',()=>file.destroy());file.pipe(res);
 });
 // Re-evaluate after import. The default library only supplements small personal libraries.
 function folders(){
  const files=folder=>{
   const index=path.join(folder,'manifest.json');
   if(!fs.existsSync(index))return [];
   return JSON.parse(fs.readFileSync(index,'utf8')).filter(({blob})=>
    /^[a-f0-9]{32}$/.test(blob)&&fs.lstatSync(path.join(folder,blob+'.m4a'),{throwIfNoEntry:false})?.isFile());
  };
  const custom=files(dir);
  return starter && custom.length<24 ? [[dir,custom],[starter,files(starter)]] : [[dir,custom]];
 }
 function inventory(){
  // Keep local import metadata (e.g. stopped) even when supplementing a short library.
  const lists=folders().map(([folder])=>{
   const index=path.join(folder,'inventory.json');
   return fs.existsSync(index)?JSON.parse(fs.readFileSync(index,'utf8')):{entries:[]};
  });
  return {...lists[0],entries:lists.flatMap(list=>list.entries||[])};
 }
 function catalog(ip){
  for(const [token,item] of tickets)if(item.until<Date.now())tickets.delete(token);
  return folders().flatMap(([folder,list])=>list.map(({id,title,artist,duration,lines,source,method,confidence,flags,blob})=>{
   const file=path.join(folder,blob+'.m4a');
   const route='/clip/'+randomBytes(24).toString('hex');
   tickets.set(route,{file,until:Date.now()+90*60*1000});
   return {id,title,artist,duration,lines,source,method,confidence,flags,url:'http://'+ip+':'+server.address().port+route}
  }));
 }
 return {catalog,inventory,start:bind=>new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,bind,ok)}),close:()=>server.close()}
}
module.exports={createStore};
