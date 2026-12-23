const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const tick = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms));
const settings = { volume: 0.4, pan: -0.6, limiterEnabled: true, outputDeviceId: 'usb' };

function setup() {
  const contexts = [], tracks = [];
  const mediaDevices = new EventTarget();
  mediaDevices.ids = ['usb', 'bt'];
  mediaDevices.enumerateDevices = async () => mediaDevices.ids.map(deviceId => ({kind:'audiooutput',deviceId}));
  mediaDevices.getUserMedia = async () => {
    const track = Object.assign(new EventTarget(), {
      readyState:'live', stop() { this.readyState = 'ended'; }
    });
    tracks.push(track);
    return Object.assign(new EventTarget(), {active:true,getTracks:()=>[track],getAudioTracks:()=>[track]});
  };
  function node() {
    const param = {setTargetAtTime(v){this.value=v}};
    return {gain:param,pan:param,threshold:{},knee:{},ratio:{},attack:{},release:{},
      connect:n=>n,disconnect(){}};
  }
  class AudioContext extends EventTarget {
    state = 'running';
    sinkId = '';
    createMediaStreamSource = node;
    createGain = node;
    createStereoPanner = node;
    createDynamicsCompressor = node;
    constructor(){super(); contexts.push(this)}
    async resume(){this.state='running'}
    async close(){this.state='closed'}
    async setSinkId(id){
      if(id && !mediaDevices.ids.includes(id)) throw new DOMException('private','NotFoundError');
      if(id && mediaDevices.denied) throw new DOMException('private','NotAllowedError');
      this.sinkId=id;
    }
  }
  const box = vm.createContext({DOMException,AudioContext,navigator:{mediaDevices},AbortController,clearTimeout,
    setTimeout:(fn,ms)=>setTimeout(fn,ms/100),chrome:{runtime:{onMessage:{addListener(){}},sendMessage:async()=>{}}}});
  vm.runInContext(fs.readFileSync('offscreen.js','utf8'),box);
  const send = (type,tabId=1,data={})=>box.handleMessage({type,tabId,settings,...data});
  return {contexts,tracks,mediaDevices,send,state:(id=1)=>box.getSessionState(id).state};
}

test('resume an already started session after suspension',async()=>{
  const {contexts,send}=setup();
  await send('START_CAPTURE');
  await tick();
  contexts[0].state='suspended';
  contexts[0].dispatchEvent(new Event('statechange'));
  await tick();
  assert.equal(contexts[0].state,'running');
  assert.equal(contexts.length,1);
});

async function started(){
  const env=setup();
  await env.send('START_CAPTURE');
  await tick();
  return env;
}

for (const mode of ['closed','rejected','timeout']) {
  test('rebuild with same track and settings: '+mode,async()=>{
    const {contexts,tracks,state}=await started();
    const ctx=contexts[0];
    ctx.state=mode==='closed'?'closed':'interrupted';
    ctx.resume=()=>mode==='timeout'?new Promise(()=>{}):Promise.reject(new Error());
    ctx.dispatchEvent(new Event('statechange'));
    await tick(75);
    assert.equal(contexts.length,2);
    assert.equal(ctx.state,'closed');
    assert.equal(tracks[0].readyState,'live');
    assert.equal(state().appliedOutputDeviceId,'usb');
    for(const [k,v] of Object.entries(settings)) assert.equal(state()[k],v);
  });
}

test('mute and unmute preserve capture, ended cleans up just one tab',async()=>{
  const {send,state,tracks,contexts}=await started();
  await send('START_CAPTURE',2);
  for(const muted of [true,false]){
    tracks[0].muted=muted;
    tracks[0].dispatchEvent(new Event(muted?'mute':'unmute'));
    assert.equal(state().muted,muted);
  }
  tracks[0].readyState='ended';
  tracks[0].dispatchEvent(new Event('ended'));
  assert.equal(state(),null);
  assert.equal(contexts[0].state,'closed');
  assert.equal(state(2).active,true);
  assert.equal(contexts.length,2);
});

test('transient device loss retries before fallback',async()=>{
  const {mediaDevices,state}=await started();
  mediaDevices.ids=[];
  mediaDevices.dispatchEvent(new Event('devicechange'));
  await tick(2);
  assert.equal(state().recovering,true);
  mediaDevices.ids=['usb'];
  await tick(40);
  assert.equal(state().recovering,false);
  assert.equal(state().appliedOutputDeviceId,'usb');
});

for (const reason of ['missing','denied']) {
  test(reason+' output falls back and returns on devicechange',async()=>{
    const {mediaDevices,state}=await started();
    if(reason==='missing') mediaDevices.ids=[];
    else mediaDevices.denied=true;
    mediaDevices.dispatchEvent(new Event('devicechange'));
    await tick(100);
    assert.equal(state().appliedOutputDeviceId,'default');
    assert.equal(state().outputError,reason==='missing'?'NotFoundError':'NotAllowedError');
    assert.equal(state().outputDeviceId,'usb');
    mediaDevices.ids=['usb'];
    mediaDevices.denied=false;
    mediaDevices.dispatchEvent(new Event('devicechange'));
    await tick();
    assert.equal(state().outputError,null);
    assert.equal(state().appliedOutputDeviceId,'usb');
  });
}

for(const action of ['STOP_CAPTURE','TAB_CLOSED','SET_OUTPUT_DEVICE']){
  test('coalesce recovery and honor '+action,async()=>{
    const {contexts,tracks,state,send}=await started();
    let finish, count=0;
    const ctx=contexts[0];
    ctx.resume=()=>new Promise(resolve=>{
      count++;
      finish=()=>{if(ctx.state!=='closed')ctx.state='running';resolve()};
    });
    ctx.state='suspended';
    for(let i=0;i<5;i++)ctx.dispatchEvent(new Event('statechange'));
    assert.equal(count,1);
    await send(action,1,{outputDeviceId:'bt'});
    if(action!=='SET_OUTPUT_DEVICE') await send('START_CAPTURE');
    finish();
    await tick();
    if(action==='SET_OUTPUT_DEVICE'){
      assert.equal(state().appliedOutputDeviceId,'bt');
    }else{
      assert.equal(tracks[0].readyState,'ended');
      assert.equal(ctx.state,'closed');
      assert.equal(state().appliedOutputDeviceId,'usb');
      assert.equal(contexts.length,2);
    }
  });
}

test('a late sink change cannot retarget the audible graph',async()=>{
  const {contexts,state,send}=await started();
  let finish;
  contexts[0].setSinkId=()=>new Promise(resolve=>{finish=resolve});
  await send('SET_OUTPUT_DEVICE',1,{outputDeviceId:'default'});
  await send('SET_OUTPUT_DEVICE',1,{outputDeviceId:'bt'});
  assert.equal(contexts[0].state,'closed');
  finish();
  await tick();
  assert.equal(contexts.length,2);
  assert.equal(state().appliedOutputDeviceId,'bt');
});

test('a timed out capture releases the late stream',async()=>{
  const {mediaDevices,send,state,tracks}=setup();
  const open=mediaDevices.getUserMedia;
  let finish;
  mediaDevices.getUserMedia=()=>new Promise(resolve=>{finish=resolve});
  await assert.rejects(send('START_CAPTURE'),{name:'TimeoutError'});
  finish(await open());
  await tick();
  assert.equal(tracks[0].readyState,'ended');
  assert.equal(state(),null);
});

test('a partial offscreen list must not veto a working popup selection', async () => {
  const {mediaDevices, send, state, contexts} = await started();
  mediaDevices.enumerateDevices = async () => [];
  await send('SET_OUTPUT_DEVICE', 1, {outputDeviceId:'bt'});
  await tick(100);
  assert.equal(contexts[0].sinkId, 'bt');
  assert.equal(state().appliedOutputDeviceId, 'bt');
});

test('resume the context if switching the sink suspends it', async () => {
  const {send, state, contexts} = await started();
  const ctx = contexts[0];
  ctx.setSinkId = async id => {
    ctx.sinkId = id;
    ctx.state = 'suspended';
  };
  await send('SET_OUTPUT_DEVICE', 1, {outputDeviceId:'bt'});
  await tick(100);
  assert.equal(ctx.state, 'running');
  assert.equal(contexts.length, 1);
  assert.equal(state().appliedOutputDeviceId, 'bt');
});
