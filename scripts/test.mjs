import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {release} from '../kit.mjs';

function node(...args){
  const result=spawnSync(process.execPath,args,{stdio:'inherit'});
  if(result.error)throw result.error;
  if(result.status!==0)process.exit(result.status??1);
}

const mode=process.argv[2]??'all';
if(!['all','framework','app','live'].includes(mode))throw Error('Unknown test suite: '+mode);
if(mode!=='live'){
  release(process.cwd(),false);
  release(process.cwd(),true);
  const folders=mode==='all'?['framework','tests']:[mode==='framework'?'framework':'tests'];
  const files=folders.flatMap(dir=>readdirSync(dir).filter(name=>/\.test\.[cm]?js$/.test(name)).sort().map(name=>join(dir,name)));
  if(files.length)node('--test',...files);
}
if(mode==='framework')node('framework/scripts/browser.mjs');
else node('tests/smoke.cjs',...(mode==='live'?['--live']:[]));
