const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('resync from live offscreen after worker restart, require fresh ID after loss',async()=>{
  let live=false, present=false, ids=0;
  const data={};
  const event={addListener(){}};
  const chrome={
    tabs:{get:async id=>({id}),onRemoved:event,onUpdated:event},
    tabCapture:{onStatusChanged:event,getMediaStreamId:async()=>++ids},
    storage:{session:{
      get:async()=>data,set:async obj=>Object.assign(data,obj),
      remove:async k=>delete data[k]
    }},
    offscreen:{createDocument:async()=>{present=true}},
    runtime:{getURL:x=>x,onInstalled:event,onMessage:event,
      getContexts:async()=>present?[{}]:[],
      sendMessage:async msg=>{
        if(msg.type==='START_CAPTURE'){
          assert.equal(msg.streamId,ids);
          live=true;
          return {ok:true,state:msg.settings};
        }
        if(msg.type==='STOP_CAPTURE') live=false;
        return {ok:true,active:live,state:live?{volume:0.25}:null};
      }}
  };
  function restart(){
    const box=vm.createContext({chrome});
    vm.runInContext(fs.readFileSync('service-worker.js','utf8'),box);
    return type=>box.handleRuntimeMessage({type,tabId:1});
  }
  await restart()('START_CAPTURE');
  const send=restart();
  assert.equal((await send('GET_SESSION_STATE')).settings.volume,0.25);
  await send('START_CAPTURE');
  assert.equal(ids,1);
  present=live=false;
  assert.equal((await send('GET_SESSION_STATE')).reconnect,true);
  await send('START_CAPTURE');
  assert.equal(ids,2);
  await send('STOP_CAPTURE');
  assert.equal((await send('GET_SESSION_STATE')).reconnect,false);
});

test('a stale idle response cannot close a newly started tab',async()=>{
  const event={addListener(){}};
  let finish, closed=false;
  const box=vm.createContext({chrome:{
    tabs:{onRemoved:event,onUpdated:event},tabCapture:{onStatusChanged:event},
    runtime:{getURL:x=>x,onInstalled:event,onMessage:event},
    offscreen:{closeDocument:async()=>{closed=true}}
  }});
  vm.runInContext(fs.readFileSync('service-worker.js','utf8'),box);
  box.sendToOffscreen=()=>new Promise(resolve=>{finish=resolve});
  const idle=box.closeIfIdle();
  box.startCapture=async()=>({ok:true});
  box.sendToOffscreen=async()=>({idle:false});
  await box.handleRuntimeMessage({type:'START_CAPTURE',tabId:7});
  finish({idle:true});
  await idle;
  assert.equal(closed,false);
});
