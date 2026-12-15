'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../src/app/workout-model.js'),'utf8');
const lib=src.slice(src.indexOf("const P50_KEY='wt_program50_v1'"));
function fixture(programId='plus50',nextWorkoutId='p50_w14',block,log=[]){
  const key='wt_program50_v1',data={},it={id:'squat',p50:{lift:'sq'}},lists={0:[it],1:[it]};
  const storage={getItem:k=>data[k]??null,setItem:(k,v)=>data[k]=v};
  const c=vm.createContext({localStorage:storage,getDayLists:()=>lists,getGym:()=>({plates:[1.25,2.5,5,10,20]}),getExtraSets:()=>0});
  vm.runInContext(lib,c);vm.runInContext(src.slice(src.indexOf('function exerciseTargetSetsV19('),src.indexOf('function nsf(')),c);
  const x={name:'Squat',oneRm:100,trainingMax:90,category:'lower',increment:5,programId,nextWorkoutId,block};
  const a=c.p50NormalizeV42({version:1,lifts:{sq:x,other:{...x,name:'Bench press'}},log});
  c.p50SaveV42(a);
  const plan=()=>c.p50PlanV42(it),lift=()=>c.p50GetV42().lifts.sq;
  let n=0;
  function session(count,custom={}){
    const p=plan();
    const sets=p.sets.map((s,i)=>({kg:s.kg,reps:s.reps||5,type:'work',done:i<(count??p.sets.length)}));
    return {id:'r'+(++n),dayIdx:n%2,exercises:[{key:'k',name:'Squat',rosterId:'squat',sets}],...custom};
  }
  function finish(r=session()){
    const stage=new Map();c.stageProgramV21(r,stage);
    for(const [k,v] of stage)data[k]=v;
    return r.programChanges;
  }
  function undo(){const x=c.p50CloneV42();c.p50UndoLastV42(x,'sq');c.p50SaveV42(x);}
  return {c,it,session,plan,lift,finish,undo,data,key};
}
test('+50 · 14th workout, four weeks of two sessions, first day again, with undo',()=>{
 const {c,it,session,plan,lift,finish,undo,data,key}=fixture();
 const r=session();finish(r);
 assert.equal(plan().total,8);assert.equal(plan().base.week,1);
 assert.equal(c.p50GetV42().lifts.other.nextWorkoutId,'p50_w14');
 assert.equal(c.exerciseTargetSetsV19(it,{dl:true},'k'),4);
 assert.equal(finish({...r,programChanges:undefined}),undefined);assert.equal(plan().index,0);
 undo();assert.equal(lift().nextWorkoutId,'p50_w14');assert.equal(plan().base,undefined);
 finish();
 for(let i=0;i<8;i++){
   const p=plan();
   assert.equal(p.index,i);assert.equal(p.base.week,1+Math.floor(i/2));
   assert.equal(p.basis,100);assert.equal(p.sets.length,4);
   assert.ok(p.sets.every(x=>x.type==='normal'&&x.kg===[70,72.5,75,75][p.base.week-1]&&x.repsText==='8–10'));
   const state=c.p50NormalizeV42(JSON.parse(data[key]));assert.equal(state.lifts.sq.block.done,i);
   finish();
 }
 assert.equal(lift().nextWorkoutId,'p50_w1');assert.equal(plan().total,14);
 assert.equal(lift().oneRm,95);assert.equal(lift().trainingMax,90);
 undo();assert.equal(plan().index,7);assert.equal(plan().base.week,4);
});
test('5/3/1 · three four-week cycles then two sessions from 1RM without changing TM twice',()=>{
 const {plan,lift,finish,undo,c}=fixture('w531','w531_1');
 for(let cycle=0;cycle<3;cycle++){
   for(let week=0;week<4;week++){
     assert.equal(plan().index,week);assert.equal(plan().basis,90+5*cycle);assert.equal(lift().block.cycles,cycle);
     assert.equal(plan().base,undefined);finish();
   }
 }
 assert.equal(plan().base.week,1);assert.equal(lift().trainingMax,105);assert.equal(lift().block.cycles,3);
 undo();assert.equal(lift().block.cycles,2);assert.equal(plan().index,3);assert.equal(lift().trainingMax,100);
 finish();
 for(const target of [70,75]){
   const p=plan();assert.equal(p.total,2);assert.equal(p.basis,100);assert.equal(p.sets.length,4);
   assert.ok(p.sets.every(x=>x.kg===target&&x.repsText==='6–8'&&x.type==='normal'));finish();
 }
 assert.equal(lift().trainingMax,105);assert.equal(plan().basis,105);assert.equal(plan().index,0);assert.equal(lift().block.cycles,0);
 assert.equal(c.p50GetV42().log.filter(e=>e.cycleCompleted).length,3);
 undo();assert.equal(plan().base.week,2);assert.equal(lift().trainingMax,105);
});
test('One completed working session per lift, no advancement for partial, skipped or warm-ups',()=>{
 const {session,plan,lift,finish,data}=fixture();
 const partial=session(2);partial.exercises[0].sets.unshift({warm:true,done:true});finish(partial);
 assert.equal(lift().nextWorkoutId,'p50_w14');finish();
 const r=session();r.exercises.push({...r.exercises[0]});finish(r);assert.equal(plan().index,1);
 finish(session(3));assert.equal(plan().index,1);
 data.wt_p50_skip_v1='{"k":true}';finish();assert.equal(plan().index,1);
 assert.equal(data.wt_p50_skip_v1,'{}');
 const warm=session();warm.exercises[0].sets.forEach(x=>x.type='warmup');finish(warm);assert.equal(plan().index,1);
});
test('Frequency and manual percentage survive. Coarse plates respect the range or leave it blank',()=>{
 const {plan,finish,c}=fixture('plus50','p50_w14',{perWeek:1,override:80});
 finish();assert.equal(plan().total,4);assert.equal(plan().sets[0].kg,80);
 const l={oneRm:120,barWeight:20,loadMode:'barbell'};
 assert.equal(c.baseWeightV21(l,80,[5]),90);
 assert.equal(c.baseWeightV21(l,70,[5]),90);
 assert.equal(c.baseWeightV21(l,70,[20]),null);
 assert.equal(c.baseWeightV21({...l,oneRm:0},70,[5]),null);
});
test('Older counters use actual completed 5/3/1 cycles only. Other programs continue normally',()=>{
 const log=[{liftId:'sq',programId:'w531',cycleCompleted:true},{liftId:'other',programId:'w531',cycleCompleted:true},{liftId:'sq',programId:'w531',cycleCompleted:true}];
 const f=fixture('w531','w531_4',undefined,log);assert.equal(f.lift().block.cycles,2);f.finish();assert.equal(f.plan().base.week,1);
 const g=fixture('linear5','l5_w8');g.finish();assert.equal(g.lift().nextWorkoutId,'l5_w1');assert.equal(g.plan().base,undefined);
});



test('Baza off persists and skips the interlude for both main programs',()=>{
 for(const id of ['plus50','w531']){
   const {plan,lift,finish,undo}=fixture(id,id==='plus50'?'p50_w14':'w531_4',{cycles:2,enabled:false,weeks:6,perWeek:3});
   finish();
   assert.equal(plan().index,0);assert.equal(plan().base,undefined);
   assert.equal(lift().block.cycles,0);assert.equal(lift().block.enabled,false);
   assert.equal(lift().trainingMax,id==='w531'?95:90);
   undo();assert.equal(lift().block.enabled,false);assert.equal(lift().block.weeks,6);
 }
});
test('Custom base lengths count workouts, maintenance load stays in range, max and settings persist',()=>{
 for(const [weeks,perWeek] of [[1,1],[3,2],[6,3],[8,1]]){
   const f=fixture('plus50','p50_w14',{weeks,perWeek});
   f.finish();
   for(let i=0;i<weeks*perWeek;i++){
     const {base,sets,index,total}=f.plan();
     assert.equal(total,weeks*perWeek);assert.equal(index,i);assert.equal(base.week,1+Math.floor(i/perWeek));
     assert.ok(sets.every(r=>r.kg>=70&&r.kg<=80&&r.repsText==='8–10'));
     f.finish();
   }
   assert.equal(f.plan().base,undefined);assert.equal(f.lift().block.weeks,weeks);
 }
 const w=fixture('w531','w531_4',{cycles:2,weeks:3,perWeek:2,override:77.5});w.finish();
 for(let i=0;i<6;i++){assert.equal(w.plan().sets[0].kg,77.5);w.finish();}
 assert.equal(w.plan().basis,95);assert.equal(w.lift().block.override,77.5);
});
test('Weeks are bounded. Invalid values never select an out-of-range week',()=>{
 const f=fixture('plus50','p50_w14',{weeks:52,perWeek:4,done:207});
 assert.equal(f.plan().total,208);assert.equal(f.plan().base.week,52);
 assert.equal(f.plan().sets[0].kg,75);
 for(const n of [null,0,-1,'abc',3.3,1e9]){
   assert.equal(f.c.normalizeBlockV21('plus50',{weeks:n}).weeks,4);
 }
});

function manualV22(f,done,dropKg){
 const previous=f.lift(),copy=f.c.p50CloneV42(),lift=copy.lifts.sq;
 lift.block=f.c.normalizeBlockV21(lift.programId,{...lift.block,enabled:true,done,dropKg});
 const label=f.c.recordPhaseChangeV22(copy,previous,lift);
 f.c.p50SaveV42(copy);
 return label;
}
test('Start the base from workout 10, exit after 2/8, and undo both transitions',()=>{
 const f=fixture('plus50','p50_w10');
 const other=JSON.stringify(f.c.p50GetV42().lifts.other);
 assert.match(manualV22(f,0,7.5),/Prehod v bazo/);
 assert.equal(f.plan().base.done,0);assert.equal(f.lift().oneRm,100);
 f.finish();f.finish();
 assert.equal(f.lift().block.done,2);
 const log=f.c.p50GetV42().log;
 assert.equal(log.filter(e=>!e.manualPhase).length,2);
 assert.match(manualV22(f,null,7.5),/100 → 92,5 kg/);
 assert.equal(f.lift().oneRm,92.5);assert.equal(f.lift().trainingMax,90);
 assert.equal(f.lift().nextWorkoutId,'p50_w1');assert.equal(f.plan().basis,92.5);
 assert.equal(f.plan().sets[0].kg,72.5);
 assert.equal(f.c.p50GetV42().log.at(-1).oneRmAfter,92.5);
 assert.equal(f.c.p50GetV42().history.at(-1).sets.length,0);
 assert.equal(JSON.stringify(f.c.p50GetV42().lifts.other),other);
 assert.equal(manualV22(f,null,7.5),false);
 assert.equal(f.lift().oneRm,92.5);
 f.undo();assert.equal(f.lift().oneRm,100);assert.equal(f.lift().block.done,2);
 f.undo();f.undo();f.undo();
 assert.equal(f.lift().nextWorkoutId,'p50_w10');assert.equal(f.lift().block.done,null);
 assert.equal(f.c.p50GetV42().history.length,0);
});
test('Normal end and disabled base both subtract the chosen amount once, including after reload',()=>{
 for(const enabled of [true,false])for(const dropKg of [5,7.5]){
   const f=fixture('plus50','p50_w14',{enabled,perWeek:1,weeks:1,dropKg});
   const r=f.session();
   f.finish(r);
   if(enabled){
     assert.equal(f.plan().base.pct,70);assert.equal(f.lift().oneRm,100);
     assert.equal(f.lift().block.peakRm,100);f.finish();
   }
   assert.equal(f.lift().oneRm,100-dropKg);
   assert.equal(f.c.p50GetV42().log.at(-1).oneRmAfter,100-dropKg);
   assert.equal(f.c.p50GetV42().log.at(-1).oneRmBefore,100);
   const reloaded=f.c.p50NormalizeV42(JSON.parse(f.data[f.key]));
   assert.equal(reloaded.lifts.sq.oneRm,100-dropKg);
   f.finish(r);assert.equal(f.lift().oneRm,100-dropKg);
   f.finish();assert.equal(f.lift().oneRm,100-dropKg);
   f.undo();f.undo();assert.equal(f.lift().oneRm,100);
 }
});
test('Base edits and migration keep the end-of-cycle reference for the next +50 start',()=>{
 const f=fixture('plus50','p50_w14',{weeks:1,perWeek:1,dropKg:7.5});
 f.finish();const state=f.c.p50CloneV42();state.lifts.sq.oneRm=105;f.c.p50SaveV42(state);
 assert.equal(f.plan().basis,105);assert.equal(f.c.cycleReferenceV22(f.lift()),100);
 f.finish();assert.equal(f.lift().oneRm,92.5);
 const old=fixture('plus50','p50_w1',{weeks:4,perWeek:2,done:3});
 assert.equal(old.lift().block.dropKg,5);assert.equal(old.c.cycleReferenceV22(old.lift()),100);
 manualV22(old,null,5);assert.equal(old.lift().oneRm,95);
});
test('5/3/1 never subtracts the +50 reduction, including early exit',()=>{
 const f=fixture('w531','w531_2',{cycles:1,dropKg:7.5});
 manualV22(f,0,7.5);assert.equal(f.lift().block.dropKg,0);
 manualV22(f,null,7.5);assert.equal(f.plan().basis,90);
 assert.equal(f.lift().oneRm,100);assert.equal(f.lift().trainingMax,90);
 f.undo();assert.equal(f.lift().block.done,0);
 f.undo();assert.equal(f.lift().block.cycles,1);assert.equal(f.lift().nextWorkoutId,'w531_2');
});
test('A small reference cannot silently produce a negative or impossible programming max',()=>{
 const f=fixture('plus50','p50_w14',{enabled:false,dropKg:7.5});
 const state=f.c.p50CloneV42();state.lifts.sq.oneRm=25;f.c.p50SaveV42(state);
 assert.equal(f.c.restartPlanV22(f.lift(),7.5).valid,false);
 f.finish();assert.equal(f.lift().oneRm,25);
 assert.equal(f.c.restartPlanV22(f.lift(),5).after,20);
});
