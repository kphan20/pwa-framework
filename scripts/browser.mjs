import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {githubRepo} from '../starter/.github/scripts/framework-source.mjs';
import {serve} from './server.mjs';

export function pagesURL(override=process.env.PWA_LIVE_URL,origin){
  if(override){
    const url=new URL(override);
    if(!['https:','http:'].includes(url.protocol)||url.search||url.hash)throw Error('Expected an HTTP(S) app directory URL.');
    if(!url.pathname.endsWith('/'))url.pathname+='/';
    return url.href;
  }
  const remote=origin??execFileSync('git',['remote','get-url','origin'],{encoding:'utf8'});
  const [owner,repo]=githubRepo(remote).split('/');
  const host=owner.toLowerCase()+'.github.io';
  return 'https://'+host+'/'+(repo.toLowerCase()===host?'':repo+'/');
}

async function checkShell(browser,url,live){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try{
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(15000);
    if(live){
      const response=await context.request.get(url+'pwa-release.js');
      assert(response.ok(),'Could not fetch the published release');
      const version=(await response.text()).match(/"version":\s*"([a-f0-9]+)"/)?.[1];
      assert(version,'Missing release version');
      console.log('Testing published PWA',url,version);
    }
    const response=await page.goto(url);
    assert(response.ok(),'Could not load '+url);
    await page.waitForFunction(()=>!!navigator.serviceWorker?.controller);
    await page.locator('main > *').first().waitFor({state:'attached'});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await context.setOffline(true);
    const offline=await page.reload();
    assert(offline.ok() && offline.fromServiceWorker());
    await page.locator('main > *').first().waitFor({state:'attached'});
    assert.deepEqual(errors,[]);
    console.log('Mobile layout and offline reload passed.');
  }finally{await context.close();}
}

export async function runBrowser({live=process.argv.includes('--live'),scope='/test-app/',transform,run}={}){
  const {chromium}=createRequire(import.meta.url)('playwright');
  const server=live?null:await serve({scope,transform});
  let browser;
  try{
    const url=live?pagesURL():server.url;
    browser=await chromium.launch({channel:'chrome'});
    await checkShell(browser,url,live);
    if(run)await run(browser,url,live);
  }finally{
    server?.close();
    await browser?.close();
  }
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await runBrowser();
