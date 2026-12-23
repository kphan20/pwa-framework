const fs = require('node:fs');
const {join, resolve} = require('node:path');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');
const base = resolve(process.cwd());
const tmp = fs.mkdtempSync(join(base,'kit-test-'));
const app = join(tmp,'test-app');
function run(status,...args) {
  const result = spawnSync(process.execPath,[join(__dirname,'kit.mjs'),...args],{encoding:'utf8'});
  assert.equal(result.status,status,result.stderr+result.stdout);
}
try {
  run(0,'create',app);
  run(1,'create',app);
  run(0,'check',app);
  assert(fs.existsSync(join(app,'framework','.git')));
  for(const file of ['.github/workflows/pages.yml','.github/workflows/framework-update.yml',
    '.github/actions/test-app/action.yml','.github/scripts/setup-github.mjs','tests/smoke.cjs']){
    assert(fs.existsSync(join(app,file)),file);
  }
  const git=(...args)=>spawnSync('git',args,{cwd:app,encoding:'utf8'});
  assert.equal(git('check-ignore','pwa-release.js').status,0);
  const remote=git('-C',__dirname,'remote','get-url','origin').stdout.trim();
  if(remote.includes('github.com')){
    const url=git('config','--file','.gitmodules','--get','submodule.framework.url').stdout.trim();
    assert.match(url,/^https:\/\/github\.com\/[^/]+\/[^/]+\.git$/);
    assert.equal(git('-C','framework','remote','get-url','origin').stdout.trim(),url);
  }
  const custom = '// Standalone worker\n';
  fs.writeFileSync(join(app,'sw.js'),custom);
  run(1,'check',app);
  run(0,'sync',app);
  assert.equal(fs.readFileSync(join(app,'sw.js'),'utf8'),custom);
  fs.appendFileSync(join(app,'app.js'),'/* local changes */');
  run(1,'check',app);
  run(0,'sync',app);
  run(0,'check',app);
  console.log('Starter workflows, submodule, release and custom worker checks passed');
} finally {
  if(resolve(tmp).startsWith(join(base,'kit-test-')))fs.rmSync(tmp,{recursive:true,force:true});
}
