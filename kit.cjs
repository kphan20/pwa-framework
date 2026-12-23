const fs = require('node:fs');
const {join, resolve} = require('node:path');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');
const base = resolve(process.cwd());
const tmp = fs.mkdtempSync(join(base,'kit-test-'));
const app = join(tmp,'test-app');
const npm=process.env.npm_lifecycle_event==='test' && process.env.npm_execpath;
function runNpm(cwd,...args){
  const result=spawnSync(process.execPath,[npm,...args],{cwd,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr+result.stdout);
}
function run(status,...args) {
  const result = spawnSync(process.execPath,[join(__dirname,'kit.mjs'),...args],{encoding:'utf8'});
  assert.equal(result.status,status,result.stderr+result.stdout);
}
try {
  if(npm)runNpm(__dirname,'run','create','--',app);
  else run(0,'create',app);
  run(1,'create',app);
  run(0,'check',app);
  assert(fs.existsSync(join(app,'framework','.git')));
  for(const file of ['.github/workflows/pages.yml','.github/workflows/framework-update.yml',
    '.github/actions/test-app/action.yml','.github/scripts/setup-github.mjs','tests/smoke.cjs',
    'package.json','package-lock.json']){
    assert(fs.existsSync(join(app,file)),file);
  }
  const git=(...args)=>spawnSync('git',args,{cwd:app,encoding:'utf8'});
  assert.equal(git('check-ignore','pwa-release.js').status,0);
  assert.equal(git('check-ignore','node_modules/playwright/index.js').status,0);
  assert(!fs.existsSync(join(app,'node_modules')));
  const remote=git('-C',__dirname,'remote','get-url','origin').stdout.trim();
  if(remote.includes('github.com')){
    const url=git('config','--file','.gitmodules','--get','submodule.framework.url').stdout.trim();
    assert.match(url,/^https:\/\/github\.com\/[^/]+\/[^/]+\.git$/);
    assert.equal(git('-C','framework','remote','get-url','origin').stdout.trim(),url);
  }
  // npm test in the standalone checkout provides Playwright in the parent tree.
  // Keep the original node kit.cjs check usable without npm dependencies.
  if(npm){
    runNpm(app,'test');
    console.log('Generated app npm test passed');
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
