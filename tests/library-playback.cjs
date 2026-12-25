'use strict';

// Opt in to a specific private library. Never load an online room or emit ticket URLs or lyrics.
const fs = require('node:fs');
const path = require('node:path');
const {isDeepStrictEqual: same} = require('node:util');
const {chromium} = require('playwright');
const {createParty} = require('../server.cjs');

let stage = 'set GNMEDIA to an authorized local media directory';
function check(ok, label) {
  if (!ok) {
    stage = label;
    throw new Error(label);
  }
}

async function run() {
  if (!process.env.GNMEDIA) throw new Error(stage);
  const mediaDir = fs.realpathSync(process.env.GNMEDIA);
  const read = name => JSON.parse(fs.readFileSync(path.join(mediaDir, name), 'utf8'));
  stage = 'read private inventory and manifest';
  const tracks = read('manifest.json'), inventory = read('inventory.json');
  const count = tracks.length;
  const entries = new Map(inventory.entries.map(e => [e.id,e]));
  check(count > 0 && new Set(tracks.map(t => t.id)).size === count &&
    new Set(tracks.map(t => t.blob)).size === count, 'empty or duplicate tracks');
  check(entries.size === inventory.entries.length &&
    inventory.entries.filter(e => ['ready','cached'].includes(e.status)).length === count,
    'inventory totals');
  for (const t of tracks) {
    check(/^GN\d+$/.test(t.id) && /^[a-f0-9]{32}$/.test(t.blob), 'invalid identifiers');
    const entry = entries.get(t.id);
    check(entry && ['ready','cached'].includes(entry.status) && entry.title === t.title &&
      entry.artist === t.artist, t.id+' inventory metadata');
    check(t.duration >= 30 && t.duration <= 60 && t.lines.length >= 3 &&
      Buffer.byteLength(JSON.stringify(t.lines)) <= 26500 &&
      t.lines.every((line,i) => Number.isFinite(line.time) && line.time >= 0 &&
        line.time < t.duration && (!i || line.time > t.lines[i-1].time) && line.content.trim()),
      t.id+' invalid timing data');
  }

  stage = 'start isolated loopback room';
  const room = createParty({port:0,bind:'127.0.0.1',media:true,mediaDir});
  let browser;
  try {
    await room.start();
    const origin = 'http://127.0.0.1:'+room.server.address().port;
    stage = 'launch Google Chrome';
    browser = await chromium.launch({channel:'chrome', args:['--mute-audio','--disable-background-networking']});
    const page = await browser.newPage({serviceWorkers:'block',viewport:{width:1280,height:820}});
    page.setDefaultTimeout(8000);
    let blocked = 0, errors = 0;
    page.on('pageerror',()=>errors++);
    const localClip = u => u.protocol === 'http:' && u.hostname === '127.0.0.1' &&
      /^\/clip\/[a-f0-9]{48}$/.test(u.pathname);
    await page.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin === origin || localClip(u)) return route.continue();
      blocked++;
      return route.abort();
    });
    stage = 'load ready.html and API responses';
    const response = pathname => page.waitForResponse(r => new URL(r.url()).pathname === pathname);
    const [lib,info] = await Promise.all([response('/library'),response('/inventory'),page.goto(origin+'/ready.html')]);
    const catalog = await lib.json();
    check(lib.ok() && info.ok() && same(await info.json(),inventory), 'inventory API mismatch');
    check(catalog.length === count, 'library API count');
    const byId = new Map(catalog.map(t => [t.id,t]));
    for (const track of tracks) {
      const item = byId.get(track.id);
      check(item && localClip(new URL(item.url)) &&
        ['title','artist','duration','lines','source','method','confidence','flags'].every(
          key => same(item[key],track[key])), track.id+' library API mismatch');
    }
    await page.locator('#audio').evaluate(el => { el.muted = true; });
    const total = new Set([...entries.keys(),...byId.keys()]).size;
    check(await page.locator('[data-key=all]').textContent() === '全部 '+total, 'all filter count');
    check(await page.locator('[data-key=ready]').textContent() === '已就绪 '+count, 'ready filter count');
    await page.locator('[data-key=ready]').click();
    const shown = await page.locator('#list .track').evaluateAll(rows => rows.map(r => r.dataset.id));
    check(same(shown.sort(),[...byId.keys()].sort()), 'ready filter mismatch');

    let played = 0;
    for (const {id,title,duration,lines,url} of catalog) {
      stage = id+' play';
      await page.locator('.track[data-id="'+id+'"]').click();
      await page.waitForFunction(({title,url,duration}) => {
        const a = document.querySelector('#audio');
        return a.muted && a.currentSrc === url && !a.paused && a.readyState >= 2 &&
          a.currentTime > 0.04 && Math.abs(a.duration-duration) < 0.2 &&
          document.querySelector('#title').textContent === title;
      }, {title,url,duration});
      // Pause after confirmed playback so even short cues cannot change between seek and comparison.
      stage = id+' seek and highlight';
      await page.locator('#toggle').click();
      const index = Math.floor(lines.length / 2);
      const target = (lines[index].time + lines[index+1].time) / 2;
      await page.locator('#seek').evaluate((slider,value) => {
        slider.value = value;
        slider.dispatchEvent(new Event('input',{bubbles:true}));
      },target);
      await page.waitForFunction(({index,target,text}) => {
        const a = document.querySelector('#audio'), row = document.querySelectorAll('#lines p')[index];
        return a.paused && !a.seeking && a.readyState >= 2 && Math.abs(a.currentTime-target) < 0.05 &&
          row?.classList.contains('on') && row.textContent === text &&
          document.querySelectorAll('#lines .on').length === 1;
      },{index,target,text:lines[index].content});
      played++;
    }
    check(!errors && !blocked, 'page error or unexpected network request');
    console.log(JSON.stringify({inventory:entries.size,tracks:count,played,seekAndHighlight:played,blocked,errors}));
  } finally {
    await browser?.close();
    room.close();
  }
}

run().catch(() => {
  console.error('Library playback check failed at '+stage);
  process.exitCode = 1;
});
