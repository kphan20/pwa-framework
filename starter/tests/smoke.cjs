const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {extname}=require('node:path');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {assets,worker='sw.js'}=require('../pwa.json');
const files=new Set([...assets,worker,'pwa-release.js']);
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
const scope='/test-app/';
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=path.slice(scope.length)||'index.html';
  if(!path.startsWith(scope)||!files.has(file)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
  res.end(readFileSync(file));
});

(async()=>{
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(15000);
    await page.goto('http://127.0.0.1:'+server.address().port+scope);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.locator('main').waitFor();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await context.setOffline(true);
    const response=await page.reload();
    assert(response.ok() && response.fromServiceWorker());
    await page.locator('main').waitFor();
    assert(await page.evaluate(()=>document.querySelector('main').childElementCount>0));
    assert.deepEqual(errors,[]);
    console.log('Mobile layout and offline reload passed under a project URL.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
