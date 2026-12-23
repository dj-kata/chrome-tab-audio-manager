const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');

test('ZIP excludes workspace, validates files and survives missing input',t=>{
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'router-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  for(const name of fs.readdirSync('.').filter(n=>/\.(js|html|css|json)$/.test(n)||['scripts','icons'].includes(n))){
    fs.cpSync(name,path.join(cwd,name),{recursive:true});
  }
  fs.writeFileSync(path.join(cwd,'private.js'),'excluded');
  const python=(...args)=>spawnSync('python',args,{cwd,encoding:'utf8'});
  const result=python('scripts/package.py');
  assert.equal(result.status,0,result.stderr);
  const zip=result.stdout.trim();
  const files=JSON.parse(python('-c','import sys,zipfile,json; print(json.dumps(zipfile.ZipFile(sys.argv[1]).namelist()))',zip).stdout);
  assert.equal(files.length,14);
  assert.ok(files.includes('manifest.json') && !files.includes('private.js'));
  const bytes=fs.readFileSync(zip);
  fs.unlinkSync(path.join(cwd,'offscreen.js'));
  assert.notEqual(python('scripts/package.py').status,0);
  assert.deepEqual(fs.readFileSync(zip),bytes);
});
