'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const base=Date.parse('2026-10-12T11:00:00Z'),minute=60_000;
const read=file=>fs.readFileSync(path.join(__dirname,'..','src','app',file+'.js'),'utf8');
function section(file,from,to){
  const source=read(file),a=source.indexOf(from),b=source.indexOf(to,a+from.length);
  assert.ok(a>=0&&b>a,from);
  return source.slice(a,b);
}
// Exercise the actual session transitions, snapshot constructor and active V6
// recovery implementation. Only the device clock, storage and UI are simulated.
const code=[
  section('workout-runtime',"const LS_SESS=",'function restoreSession(){'),
  section('gym-session-core','function buildImmutableSessionRecord(','function buildSessionSnapshot('),
  section('v6-core','function persistSessionDraftV6(){','const _svV5='),
  section('v6-core','let v6RecoveryContext=null;','async function discardSessionV6()'),
].join('\n');
function harness(store=new Map()){
  let time=base;
  class Clock extends Date{
    constructor(...args){super(...(args.length?args:[time]));}
    static now(){return time;}
  }
  const elements=new Map();
  const localStorage={
    getItem:key=>store.get(key)??null,
    setItem:(key,value)=>store.set(key,String(value)),
    removeItem:key=>store.delete(key)
  };
  const ctx=vm.createContext({
    Date:Clock,window:{},document:{getElementById(id){
      if(!elements.has(id))elements.set(id,{classList:{add(){},remove(){}}});
      return elements.get(id);
    }},
    cd:0,cw:0,stRun:false,stInt:null,stStart:null,sessStart:null,
    DAY_NAMES:['Push A'],LS:{sessions:'wt_sess6',sets:'wt_s6'},V6_KEYS:{draft:'wt_session_draft_v6'},
    localStorage,
    commitStorageBatch(changes){
      for(const [key,value] of changes)value===null?store.delete(key):store.set(key,value);
    },
    getCyc:()=>({num:1}),getActiveProfile:()=>'cut',getSets:()=>({}),
    getSessions:()=>JSON.parse(store.get('wt_sess6')||'[]'),
    buildSessionSnapshot:()=>({totals:{sets:5,doneSets:1,tonnage:600},exercises:[]}),
    pad:n=>String(n).padStart(2,'0'),safeHtml:String,
    retryPendingStorageWrites:()=>true,uiConfirm:async()=>true,autoBackupToIDB:async()=>true,
    setInterval(){},clearInterval(){},renderTodayCard(){},setGymMode(){},showDay(){},showPage(){},toast(){},restoreTimer(){}
  });
  vm.runInContext(code,ctx);
  return {ctx,store,at:minutes=>{time=base+minutes*minute;},saved:()=>JSON.parse(store.get('wt_active_sess')||'null'),clock:()=>elements.get('st-d').textContent};
}
test('Training pause freezes and resumes the clock across multiple breaks without touching the rest timer',async()=>{
  const {ctx,store,at,saved,clock}=harness();
  const rest=JSON.stringify({id:'r',endTs:base+2*minute});
  store.set('wt_active_timer',rest);
  ctx.pauseTrainingV2();
  assert.equal(saved(),null);
  assert.equal(ctx.sessionElapsedV2(),0);
  await ctx.toggleSess();
  const initial=saved();
  assert.equal(ctx.sessionElapsedV2(base-1000),0);
  at(3);ctx.pauseTrainingV2();
  assert.equal(saved().pausedAt,base+3*minute);
  assert.equal(clock(),'00:03:00');
  at(8);ctx.tickSessionClock();
  assert.equal(ctx.sessionElapsedV2(),3*minute);
  assert.equal(clock(),'00:03:00');
  ctx.pauseTrainingV2();
  assert.equal(saved().pausedAt,undefined);
  assert.equal(saved().pausedMs,5*minute);
  at(10);ctx.pauseTrainingV2();
  at(14);ctx.pauseTrainingV2();
  at(15);ctx.tickSessionClock();
  assert.equal(clock(),'00:06:00');
  assert.equal(ctx.sessionElapsedV2(),6*minute);
  assert.deepEqual(saved(),{...initial,pausedMs:9*minute});
  assert.equal(store.get('wt_active_timer'),rest);
});
test('Recovering a paused session preserves the original start, cumulative pause time and current pause',async()=>{
  const app=harness();
  await app.ctx.toggleSess();
  app.at(4);app.ctx.pauseTrainingV2();
  app.at(6);app.ctx.pauseTrainingV2();
  app.at(8);app.ctx.pauseTrainingV2();
  const old=app.saved(),restored=harness(app.store),{ctx,at,saved}=restored;
  at(19);ctx.restoreSession();
  assert.equal(ctx.window.v6RecoveryPending,true);
  ctx.resumeSessionV6();
  assert.equal(ctx.window.v6RecoveryPending,false);
  assert.equal(ctx.sessionElapsedV2(),6*minute);
  assert.equal(restored.clock(),'00:06:00');
  assert.deepEqual(saved(),old);
  ctx.pauseTrainingV2();
  assert.equal(saved().pausedMs,13*minute);
  at(21);assert.equal(ctx.sessionElapsedV2(),8*minute);
  assert.equal(await ctx.toggleSess(),true);
  const rec=ctx.getSessions()[0];
  assert.equal(rec.durationMin,8);
  assert.equal(rec.id,old.sessionId);
  assert.equal(rec.startISO,old.startISO);
  assert.equal(Date.parse(rec.endISO),base+21*minute);
  assert.equal(ctx.sessionElapsedV2(),0);
  assert.equal(saved(),null);
  assert.equal(app.store.has('wt_session_draft_v6'),false);
});
test('Finishing while paused excludes the unresumed break and a canceled finish leaves the pause intact',async()=>{
  const {ctx,at,saved}=harness();
  await ctx.toggleSess();
  at(7.5);ctx.pauseTrainingV2();
  const paused=saved();
  at(16);ctx.uiConfirm=async()=>false;
  await ctx.toggleSess();
  assert.deepEqual(saved(),paused);
  assert.equal(ctx.stRun,true);
  assert.equal(ctx.getSessions().length,0);
  at(20);ctx.uiConfirm=async()=>true;
  await ctx.toggleSess();
  assert.equal(ctx.getSessions().length,1);
  assert.equal(ctx.getSessions()[0].durationMin,7);
  assert.equal(ctx.stRun,false);
  assert.equal(saved(),null);
  assert.equal(ctx.sessionElapsedV2(),0);
});
test('A storage failure cannot leave a phantom pause in memory or lose the persisted paused state',async()=>{
  const {ctx,at,saved}=harness();
  await ctx.toggleSess();
  const commit=ctx.commitStorageBatch;
  const fail=()=>{throw Error('Storage full');};
  ctx.commitStorageBatch=fail;
  at(1);assert.throws(()=>ctx.pauseTrainingV2(),/Storage full/);
  at(3);assert.equal(ctx.sessionElapsedV2(),3*minute);
  assert.equal(saved().pausedAt,undefined);
  ctx.commitStorageBatch=commit;
  ctx.pauseTrainingV2();
  ctx.commitStorageBatch=fail;
  at(8);assert.throws(()=>ctx.pauseTrainingV2(),/Storage full/);
  at(12);assert.equal(ctx.sessionElapsedV2(),3*minute);
  assert.equal(saved().pausedAt,base+3*minute);
});
