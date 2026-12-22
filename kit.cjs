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
  const custom = '// Standalone worker\n';
  fs.writeFileSync(join(app,'sw.js'),custom);
  run(1,'check',app);
  run(0,'sync',app);
  assert.equal(fs.readFileSync(join(app,'sw.js'),'utf8'),custom);
  fs.appendFileSync(join(app,'app.js'),'/* local changes */');
  run(1,'check',app);
  run(0,'sync',app);
  run(0,'check',app);
  console.log('Starter, submodule, release and custom worker checks passed');
} finally {
  if(resolve(tmp).startsWith(join(base,'kit-test-')))fs.rmSync(tmp,{recursive:true,force:true});
}
