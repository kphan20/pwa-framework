import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {pagesURL} from './scripts/browser.mjs';
import {serve} from './scripts/server.mjs';

test('importing shared tools without a CLI entry point has no side effects',()=>{
  const url=new URL('./scripts/browser.mjs',import.meta.url);
  const result=spawnSync(process.execPath,['--input-type=module','-e','import '+JSON.stringify(url.href)],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,'');
});

test('Pages URLs support project, owner and custom sites',()=>{
  assert.equal(pagesURL('', 'git@github.com:Owner/My-App.git'),'https://owner.github.io/My-App/');
  assert.equal(pagesURL('', 'https://github.com/Owner/Owner.github.io.git'),'https://owner.github.io/');
  assert.equal(pagesURL('https://example.org/demo'),'https://example.org/demo/');
  assert.throws(()=>pagesURL('file:///tmp'));
  assert.throws(()=>pagesURL('', '../other'));
});

test('preview server only exposes the validated release at its scope',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'pwa-preview-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  writeFileSync(join(dir,'pwa.json'),JSON.stringify({id:'sample',assets:['index.html']}));
  writeFileSync(join(dir,'index.html'),'sample');
  writeFileSync(join(dir,'sw.js'),'// test');
  const server=await serve({scope:'/sample/',dir});
  try{
    const get=file=>fetch(new URL(file,server.url));
    assert.equal(await (await get('')).text(),'sample');
    assert.match(await (await get('pwa-release.js?check')).text(),/PWA_RELEASE/);
    assert.equal((await get('sw.js')).status,200);
    assert.equal((await get('pwa.json')).status,404);
    assert.equal((await get('/index.html')).status,404);
  }finally{server.close();}
});

test('app command names stay stable and unsafe deploy flags fail before Git runs',()=>{
  const {scripts}=JSON.parse(readFileSync(new URL('./starter/package.json',import.meta.url),'utf8'));
  for(const command of ['build','dev','test','test:app','test:live','test:framework','deploy','setup:github']){
    assert(scripts[command],command);
  }
  const path=fileURLToPath(new URL('./scripts/deploy.mjs',import.meta.url));
  const result=spawnSync(process.execPath,[path,'--force'],{encoding:'utf8'});
  assert.equal(result.status,1);
  assert.match(result.stderr,/Usage: npm run deploy/);
});
