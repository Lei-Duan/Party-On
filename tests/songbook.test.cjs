'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const catalog=require('../catalog.json');
const read=file=>fs.readFileSync(path.join(__dirname,'../public',file),'utf8');
const html=read('Songbook-Player.html');

test('The batch catalog, standalone manual editor and CSV share the same 94 unique IDs and titles',()=>{
 const {songs,songCount}=catalog;
 assert.equal(songCount,94);
 assert.equal(songs.length,songCount);
 assert.equal(new Set(songs.map(s=>s.id)).size,songCount);
 assert.equal(new Set(songs.map(s=>s.title)).size,songCount);
 const inline=html.match(/const collection=([\s\S]*?);\r?\n/);
 assert.deepEqual(JSON.parse(inline[1]),catalog);
 assert.match(html,/href="Songbook\.csv"/);
 const records=read('Songbook.csv').trim().split(/\r?\n/).slice(1);
 assert.deepEqual(records.map(row=>row.split(',').slice(0,2)),songs.map(({id,title})=>[id,title]));
});

test('The editor can load older progress by ID and title without shifting later clips',async()=>{
 const {songs}=catalog;
 const handler=html.match(/\$\('readJson'\)\.onchange=async e=>\{[\s\S]*?\n\};/)[0];
 const field={};
 const context={songs,$:()=>field,say:()=>{},progress:{}};
 vm.runInNewContext(handler,context);
 const load=rows=>field.onchange({target:{files:[{text:async()=>JSON.stringify({songs:rows})}]}});
 const older=[...songs.map(({id,title},i)=>({id,title,clip:{start:i}})).reverse(),{id:'retired',title:'retired'}];
 await load(older);
 const imported=context.progress;
 assert.equal(Object.keys(imported).length,songs.length);
 songs.forEach(({id},i)=>assert.equal(imported[id].clip.start,i));
 await load(older.slice(1));
 assert.equal(context.progress,imported);
 await load([{...older[0],title:'wrong'},...older.slice(1)]);
 assert.equal(context.progress,imported);
 await load([...older,older[0]]);
 assert.equal(context.progress,imported);
});
