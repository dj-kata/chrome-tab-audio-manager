const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

for (const mode of ['denied','enumeration error','success']) {
  test('optional microphone: '+mode,async()=>{
    let clicks, calls=0, stops=0, saves=0;
    const element={addEventListener(_,fn){clicks=fn},replaceChildren(){}};
    const box=vm.createContext({
      document:{getElementById:()=>element,addEventListener(){},createElement:()=>({})},
      navigator:{mediaDevices:{
        async getUserMedia(){
          calls++;
          if(mode==='denied')throw new Error();
          return {getTracks:()=>[1,2].map(()=>({stop(){stops++}}))};
        },
        async enumerateDevices(){
          if(mode==='enumeration error')throw new Error();
          return [];
        }
      }},
      chrome:{storage:{session:{set:async()=>{if(stops===2)saves++}}}}
    });
    vm.runInContext(fs.readFileSync('device-permission.js','utf8'),box);
    assert.equal(calls,0);
    await clicks();
    assert.equal(calls,1);
    assert.equal(stops,mode==='denied'?0:2);
    assert.equal(saves,mode==='success'?1:0);
  });
}
