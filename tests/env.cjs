const fs=require('node:fs');
const path=require('node:path');
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// Parallel launches of desktop Chrome can hang before the first page opens on macOS.
// Prefer a matching cached headless shell for silent tests. Real AAC checks use desktop Chrome.
if(!process.env.BROWSER_PATH&&process.platform==='darwin'){
 const revision=require('playwright').chromium.executablePath().match(/^(.*)\/chromium-(\d+)\//);
 const arch=process.arch==='arm64'?'arm64':'x64';
 const shell=revision&&path.join(revision[1],'chromium_headless_shell-'+revision[2],'chrome-headless-shell-mac-'+arch,'chrome-headless-shell');
 if(shell&&fs.existsSync(shell)&&!process.argv[1]?.endsWith('local-media.cjs'))process.env.BROWSER_PATH=shell;
 else if(fs.existsSync(chrome))process.env.BROWSER_PATH=chrome;
}
