'use strict';
// 1.8.0 Program +50: import of a Program +50 backup (schema 3), prescribed sets
// rounded to the gym's plates, the +50 / 5×5 / 5/3/1 progression rules, moving on
// after a finished workout (idempotent), undo, set counts and backups. Synthetic data only.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const model=read('src/app/workout-model.js'),shell=read('js/compact-shell.js'),backup=read('js/core/backup.js'),v6=read('src/app/v6-core.js');
const core=model.slice(model.indexOf("const P50_KEY='wt_program50_v1';"));
const J=x=>JSON.parse(JSON.stringify(x));
function ctx(store={},extra={}){const c=vm.createContext({localStorage:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v);}},commitStorageBatch:pairs=>{for(const [k,v] of pairs)store[k]=v;},getGym:()=>({bar:20,plates:[1.25,2.5,5,10,20,25]}),...extra});vm.runInContext(core,c);c.store=store;return c;}
function p50Backup(over={}){
  return {app:'Program +50',schemaVersion:3,unit:'kg',exerciseOrder:['bench','deadlift','dips'],
    exercises:{
      bench:{name:'Bench press',oneRm:100,trainingMax:90,loadMode:'barbell',barWeight:20,increment:2.5,category:'upper',programId:'plus50',nextWorkoutId:'p50_w1',maxLog:[{at:1,oneRm:100,note:'Začetni max'}]},
      deadlift:{name:'Mrtvi dvig',oneRm:180,trainingMax:162.5,loadMode:'barbell',barWeight:20,increment:5,category:'lower',programId:'w531',nextWorkoutId:'w531_3'},
      dips:{name:'Dips',oneRm:40,trainingMax:35,loadMode:'bodyweight',increment:2.5,category:'upper',programId:'moj',nextWorkoutId:'moj_w2'}},
    programs:{moj:{name:'Moj program',kind:'custom',basis:'oneRm',workouts:[{id:'moj_w1',name:'A',sets:[{pct:50,reps:'8',type:'normal'}]},{id:'moj_w2',name:'B',sets:[{pct:60,reps:'6',type:'normal'},{pct:70,reps:'4+',type:'test'}]}]}},
    sessions:[{exerciseId:'bench',status:'complete',completedAt:1700000000000,workoutName:'Trening 14',programName:'Program +50',outcome:'1RM ostane enak',sets:[{actualWeight:97.5,actualReps:3,done:true,type:'normal'}]},{exerciseId:'bench',status:'void',sets:[]}],
    settings:{plates:[25,20,10,5,2.5,1.25]},...over};
}

test('a Program +50 backup imports lifts, own programs and finished workouts; wrong files are refused with a clear reason',()=>{
  const c=ctx();const s=c.p50NormalizeV42(p50Backup());
  assert.equal(JSON.stringify(s.order),'["bench","deadlift","dips"]');
  assert.equal(s.lifts.bench.oneRm,100);assert.equal(s.lifts.deadlift.programId,'w531');assert.equal(s.lifts.deadlift.nextWorkoutId,'w531_3');
  assert.equal(s.lifts.dips.loadMode,'bodyweight');assert.equal(s.lifts.dips.barWeight,0);assert.equal(s.programs.moj.workouts[1].sets[1].type,'test');
  assert.equal(s.history.length,1,'only completed workouts');assert.equal(s.history[0].sets[0].kg,97.5);
  assert.equal(Object.keys(s.programs).filter(k=>['plus50','linear5','w531'].includes(k)).length,3,'built-ins always present');
  assert.equal(s.programs.plus50.workouts.length,14);assert.equal(s.programs.plus50.workouts[4].sets[3].type,'test');
  assert.throws(()=>c.p50NormalizeV42(p50Backup({unit:'lb'})),/samo kilograme/);
  assert.throws(()=>c.p50NormalizeV42({lifts:{a:{}}}),/stara varnostna kopija \(V2\)/);
  assert.throws(()=>c.p50NormalizeV42({schemaVersion:7,sets:{}}),/ni varnostna kopija Program \+50/);
  assert.throws(()=>c.p50NormalizeV42({schemaVersion:3,exercises:{}}),/nima nobene vaje/);
  const again=c.p50NormalizeV42(J(s));assert.equal(JSON.stringify(again.lifts),JSON.stringify(s.lifts),'our own stored state round-trips');
});

test('prescribed sets: % of 1RM (or TM) rounded to loads buildable with the gym plates; test reps are left to the user',()=>{
  const c=ctx({wt_program50_v1:JSON.stringify(ctx().p50NormalizeV42(p50Backup()))});
  const bench=c.p50PlanV42({p50:{lift:'bench'}});
  assert.equal(bench.total,14);assert.equal(bench.index,0);assert.equal(bench.workout.name,'Trening 1');
  assert.equal(JSON.stringify(bench.sets.map(s=>[s.kg,s.reps,s.type])),'[[77.5,"6","normal"],[82.5,"5","normal"],[82.5,"5","normal"],[85,"4","normal"],[85,"4","normal"]]');
  const dl=c.p50PlanV42({p50:{lift:'deadlift'}});assert.equal(dl.basis,162.5,'5/3/1 works from the training max');
  assert.equal(JSON.stringify(dl.sets.map(s=>[s.kg,s.reps,s.type])),'[[122.5,"5","normal"],[137.5,"3","normal"],[155,"","test"]]');
  const dips=c.p50PlanV42({p50:{lift:'dips'}});assert.equal(JSON.stringify(dips.sets.map(s=>s.kg)),'[23.75,27.5]','belt load: no bar, one side, nearest 1,25 kg step (24 → 23,75)');
  const lift={loadMode:'barbell',barWeight:20};
  assert.equal(c.p50RoundAvailableV42(79.825,lift,[1.25,2.5,5,10,20,25]),80);
  assert.equal(c.p50RoundAvailableV42(79.825,lift,[2.5,5,10,20,25]),80);
  assert.equal(c.p50RoundAvailableV42(81,lift,[2.5,5,10,20,25]),80,'nearest buildable with 2,5 kg as the smallest plate');
  assert.equal(c.p50RoundAvailableV42(15,lift,[1.25]),20,'never below the empty bar');
  assert.equal(c.p50PlanV42({p50:{lift:'nope'}}),null);assert.equal(c.p50PlanV42({}),null);
});

test('progression rules match Program +50: +50 test set, 5×5 at the end of the cycle, 5/3/1 TM after week 4',()=>{
  const c=ctx();const s=c.p50NormalizeV42(p50Backup()),plates=[1.25,2.5,5,10,20,25];
  const p=s.programs.plus50,b=s.lifts.bench,row=(reps,done=true)=>({kg:'90',reps:String(reps),done});
  const t5=i=>[row(6),row(5),row(5),i];
  assert.equal(c.p50ProgressionV42(b,p,4,t5(row(7)),s,plates).oneRm,105);
  assert.equal(c.p50ProgressionV42(b,p,4,t5(row(5)),s,plates).oneRm,102.5);
  assert.equal(c.p50ProgressionV42(b,p,4,t5(row(3)),s,plates).oneRm,100);
  assert.equal(c.p50ProgressionV42(b,p,4,t5(row(1)),s,plates).oneRm,97.5);
  const skipped=c.p50ProgressionV42(b,p,4,t5(row(8,false)),s,plates);assert.equal(skipped.oneRm,100);assert.match(skipped.label,/Test serija ni opravljena/);
  assert.equal(c.p50ProgressionV42(b,p,0,[row(6),row(5)],s,plates).label,'Brez spremembe maxa','no test set, no change');
  const l5=s.programs.linear5,ok=Array.from({length:5},()=>row(5)),fail=[row(5),row(5),row(4),row(5),row(5)];
  assert.equal(c.p50ProgressionV42(b,l5,7,ok,s,plates).oneRm,102.5);assert.equal(c.p50ProgressionV42(b,l5,7,fail,s,plates).oneRm,100);assert.equal(c.p50ProgressionV42(b,l5,3,ok,s,plates).oneRm,100,'only after the last workout');
  const w=s.programs.w531,d=s.lifts.deadlift;
  const week4=c.p50ProgressionV42(d,w,3,[row(5),row(5),row(5)],s,plates);assert.equal(week4.trainingMax,167.5,'lower body +5');assert.equal(week4.cycleCompleted,true);
  const missed={...s,log:[{liftId:'deadlift',programId:'w531',amrap:[{weight:150,reps:2,min:5}]}]};
  assert.equal(c.p50ProgressionV42(d,w,3,[row(5),row(5),row(5)],missed,plates).trainingMax,147.5,'an AMRAP below its minimum: TM −10 % (146,25 → 147,5 in 2,5 kg steps)');
  assert.equal(c.p50ProgressionV42(d,w,1,[row(3),row(3),row(6)],s,plates).trainingMax,162.5,'TM moves only after week 4');
});

function record(over={}){return {id:'sess_1',dayIdx:0,exercises:[{name:'Barbell bench press',rosterId:'r_bench',sets:[{kg:'77.5',reps:'6',done:true,type:'work'},{kg:'82.5',reps:'5',done:true,type:'work'}]},{name:'Curl',rosterId:'r_curl',sets:[{kg:'20',reps:'10',done:true}]}],...over};}
test('finishing a workout moves each linked lift one workout on, once per session, and undo restores it',()=>{
  const store={wt_program50_v1:JSON.stringify(ctx().p50NormalizeV42(p50Backup()))};const c=ctx(store);
  const lists={0:[{id:'r_bench',n0:'Barbell bench press',p50:{lift:'bench'}},{id:'r_curl',n0:'Curl'}]};
  const r=c.p50ApplySessionV42(record(),lists,[1.25,2.5,5,10,20,25]);
  assert.equal(r.changes.length,1);assert.equal(r.changes[0].from,'Trening 1 (1/14)');assert.equal(r.changes[0].to,'Trening 2');
  assert.equal(r.state.lifts.bench.nextWorkoutId,'p50_w2');assert.equal(r.state.log.length,1);assert.equal(r.state.history.length,2);
  assert.equal(JSON.parse(store.wt_program50_v1).lifts.bench.nextWorkoutId,'p50_w1','nothing is written until the caller saves');
  c.p50SaveV42(r.state);
  assert.equal(c.p50ApplySessionV42(record(),lists).changes.length,0,'the same session never counts twice');
  assert.equal(c.p50ApplySessionV42(record({id:'sess_2',exercises:[{name:'Barbell bench press',rosterId:'r_bench',sets:[{kg:'80',reps:'6',done:false}]}]}),lists).changes.length,0,'no done set = no move');
  const st=c.p50CloneV42();const e=c.p50UndoLastV42(st,'bench');assert.equal(e.sessionId,'sess_1');assert.equal(st.lifts.bench.nextWorkoutId,'p50_w1');assert.equal(st.log.length,0);
  assert.throws(()=>c.p50UndoLastV42(st,'bench'),/ni zabeleženega napredka/);
});

test('set count of a linked exercise = sets of its next workout; set counts follow the user roster, not the built-in day',()=>{
  const store={wt_program50_v1:JSON.stringify(ctx().p50NormalizeV42(p50Backup()))};
  const c=ctx(store,{getExtraSets:()=>0});vm.runInContext(model.slice(model.indexOf('function exerciseTargetSetsV19('),model.indexOf('function nsf(')),c);
  assert.equal(c.exerciseTargetSetsV19({p50:{lift:'bench'},targetSets:3},{sA:4}),5);
  assert.equal(c.exerciseTargetSetsV19({p50:{lift:'deadlift'}},{sA:4}),3);
  assert.equal(c.exerciseTargetSetsV19({targetSets:2},{sA:4}),2);
  assert.match(v6,/nsf=function\(di,ei,wk,exKey\)\{const roster=typeof getDayLists==='function'\?getDayLists\(\):null;const item=roster&&Array\.isArray\(roster\[di\]\)\?roster\[di\]\[ei\]:undefined;return exerciseTargetSetsV19\(item\|\|PROG\.days\[di\]\?\.ex\?\.\[ei\],wk,exKey\);\};/);
});

test('backups carry Program +50, a replace restore writes or clears it, and the workout screen uses the prescription',()=>{
  assert.match(read('src/app/analytics-tools.js'),/program50:JSON\.parse\(localStorage\.getItem\('wt_program50_v1'\)\|\|'null'\),/);
  assert.match(backup,/'platePrefsV13','program50'\]\)\{/);
  assert.match(backup,/if\(backup\.program50&&typeof backup\.program50==='object'\)\{if\(typeof p50NormalizeV42==='function'\)p50NormalizeV42\(backup\.program50\);put\('wt_program50_v1',backup\.program50\);\}/);
  assert.match(read('src/app/gym-session-core.js'),/const MANAGED_LOCAL_KEYS=\[\.\.\.Object\.values\(LS\),'wt_program50_v1','wt_p50_skip_v1',/);
  assert.match(shell,/rows:saved,pending,last,rest:restForEx\(item\.id,name,item\.r\|\|90\),p50:item\.p50&&!p50IsSkippedV45\(key\)\?p50PlanV42\(item\):null,p50Off:item\.p50&&p50IsSkippedV45\(key\)\?p50PlanV42\(item\):null\};/);
  assert.match(shell,/return row\.manual\?v:\{\.\.\.v,kg:'',reps:''\};/,'only a value the user planned by hand or typed now hides the prescription (not carried, not pre-filled)');
  assert.match(shell,/if\(el\.dataset\.field&&e\)\{const values=valuesForSetV42\(e\);draft\.set\(/,'typing one field never pulls a pre-filled value into the other');
  assert.ok(shell.includes('const p50=rec.programChanges||[];render();workoutSummaryV41(rec,p50);'));
  const runtime=read('src/app/workout-runtime.js');
  const stage=runtime.indexOf('stageProgramV21(record,updates);');
  assert.ok(stage>0&&runtime.indexOf('commitStorageBatch(updates)',stage)>stage,'program and session use the same commit');
});

test('1.8.1: a pasted Program +50 backup is accepted (BOM, spaces, text around it) and a cut-off copy gets a clear message',()=>{
  const c=vm.createContext({});vm.runInContext(shell,c);
  const json=JSON.stringify(p50Backup());
  assert.equal(c.p50ParsePastedV43('﻿  '+json+'\n').schemaVersion,3);
  assert.equal(c.p50ParsePastedV43('Program +50 varnostna kopija:\n'+json+'\nkonec').exerciseOrder.length,3);
  assert.throws(()=>c.p50ParsePastedV43('   '),/Prilepi besedilo/);
  assert.throws(()=>c.p50ParsePastedV43('hello'),/Kopiraj JSON → Kopiraj vse/);
  assert.throws(()=>c.p50ParsePastedV43(json.slice(0,json.length-40)+'}'),/morda je odrezano/);
  assert.match(shell,/const next=p50NormalizeV42\(p50ParsePastedV43\(data\.get\('json'\)\)\);\n\s*p50MappingSheetV42\(next\);/,'pasted text goes through the same validation and mapping as a file');
  assert.match(shell,/button\('p50-paste','Prilepi kopijo Program \+50','cg-action cg-full'\)/);
});

test('1.8.2: the same lift is recognised under another name on another day; similar but different lifts are not',()=>{
  const c=vm.createContext({});vm.runInContext(shell,c);const core=c.p50CoreNameV44;
  for(const [a,b] of [['Barbell Back Squat','Squat'],['Barbell squat','Squat'],['Počep','Squat'],['Mrtvi dvig','Deadlift'],['Overhead press — barbell','Military press'],['Weighted pull-ups','Pull Up'],['Triceps dips','Dips'],['Barbell bench press','Bench press'],['Incline bench press','Incline bench press']])assert.equal(core(a),core(b),a+' = '+b);
  for(const [a,b] of [['Bulgarian Split Squat','Squat'],['Hack Squat','Squat'],['Romanian deadlift','Deadlift'],['Incline bench press','Bench press'],['Leg press','Squat']])assert.notEqual(core(a),core(b),a+' ≠ '+b);
  const st={lifts:{squat:{id:'squat',name:'Squat'},hack:{id:'hack',name:'Hack Squat'}}};
  assert.equal(c.p50MatchLiftV44('Barbell Back Squat',st).id,'squat');assert.equal(c.p50MatchLiftV44('Hack Squat',st).id,'hack');assert.equal(c.p50MatchLiftV44('Bulgarian Split Squat',st),null);assert.equal(c.p50MatchLiftV44('x',null),null);
  assert.match(shell,/else if\(act==='p50-link-here'\)\{[^\n]*if\(!compactCanRemoveExerciseV34\(getSets\(\)\[ex\.key\]\)\)throw Error\('Vaja ima že potrjene serije\./,'never relinks an exercise with confirmed sets mid-workout');
});

test('1.8.3: "danes brez Program +50" — normal set count, no move at finish, reported in the summary, flag cleared',()=>{
  const plan=JSON.stringify(ctx().p50NormalizeV42(p50Backup()));
  const store={wt_program50_v1:plan,wt_p50_skip_v1:JSON.stringify({c1w0d0e0:true})};const c=ctx(store,{getExtraSets:()=>0});
  vm.runInContext(model.slice(model.indexOf('function exerciseTargetSetsV19('),model.indexOf('function nsf(')),c);
  assert.equal(c.p50IsSkippedV45('c1w0d0e0'),true);assert.equal(c.p50IsSkippedV45('c1w0d0e1'),false);
  assert.equal(c.exerciseTargetSetsV19({p50:{lift:'bench'},targetSets:3},{sA:4},'c1w0d0e0'),3,'skipped: the exercise\'s own set count');
  assert.equal(c.exerciseTargetSetsV19({p50:{lift:'bench'},targetSets:3},{sA:4},'c1w0d0e1'),5,'other workouts keep the program');
  const lists={0:[{id:'r_bench',p50:{lift:'bench'}}]};
  const r=c.p50ApplySessionV42({id:'s9',dayIdx:0,exercises:[{key:'c1w0d0e0',name:'Bench',rosterId:'r_bench',sets:[{kg:'60',reps:'10',done:true}]}]},lists);
  assert.equal(r.changes.length,1);assert.equal(r.changes[0].skipped,true);assert.match(r.changes[0].label,/Danes brez programa · program ostane/);
  assert.equal(r.state.lifts.bench.nextWorkoutId,'p50_w1','the lift does not move');assert.equal(r.state.log.length,0);
  c.getDayLists=()=>lists;const staged=new Map();c.stageProgramV21({id:'s10',dayIdx:0,exercises:[{key:'c1w0d0e0',rosterId:'r_bench',sets:[{kg:60,reps:10,done:true}]}]},staged);
  assert.equal(staged.get('wt_p50_skip_v1'),'{}','flags of a finished workout are cleared');
  assert.equal(staged.has('wt_program50_v1'),false,'skips leave the program untouched');
});

test('1.8.3: load details like Program +50 — plates per side, belt, machine, warm-ups',()=>{
  const c=ctx();const plates=[1.25,2.5,5,10,20,25];
  const bar={loadMode:'barbell',barWeight:20,increment:2.5},belt={loadMode:'bodyweight',barWeight:0,increment:2.5},machine={loadMode:'machine',barWeight:0,increment:2.5};
  assert.equal(c.p50PlateTextV45(77.5,bar,plates),'25 + 2,5 + 1,25');
  assert.equal(c.p50PlateTextV45(185,bar,plates),'3×25 + 5 + 2,5');
  assert.equal(c.p50PlateTextV45(20,bar,plates),'samo drog');assert.equal(c.p50PlateTextV45(15,bar,plates),'pod težo droga');
  assert.equal(c.p50PlateTextV45(22.5,belt,plates),'20 + 2,5','belt: one stack');assert.equal(c.p50PlateTextV45(0,belt,plates),'brez dodatne teže');
  assert.equal(c.p50PlateTextV45(50,machine,plates),'25','machine: per side, frame not counted');
  assert.equal(JSON.stringify(c.p50WarmupsV45(bar,77.5,plates).map(w=>w.kg+'x'+w.reps)),'["20x8","40x5","55x3","65x1"]');
  assert.equal(JSON.stringify(c.p50WarmupsV45(belt,20,plates).map(w=>w.kg+'x'+w.reps)),'["0x8","10x5","13.75x3","17.5x1"]');
  assert.equal(c.p50WarmupsV45(bar,20,plates).length,0,'no warm-up at bar weight');
  assert.match(shell,/\$\{pending&&!e\.p50&&window\.WTReleasePatchV13\?\.plateEnabled\(e\.key\)\?'<div class="cg-plates" aria-live="polite"><\/div>':''\}/,'1.8.7: a linked exercise shows its load only on the drawn bar');
});

test('1.8.4: the current set draws its load (bar / belt / machine) with the plate text, updated while typing',()=>{
  const a=shell.indexOf('  function loadVizV46(');const c=vm.createContext({esc:s=>String(s),fmt:n=>String(n).replace('.',','),getGym:()=>({plates:[1.25,2.5,5,10,20,25]})});
  vm.runInContext(core,c);vm.runInContext(shell.slice(a,shell.indexOf('\n  }\n',a)+4),c);
  const bar=c.loadVizV46({loadMode:'barbell',barWeight:20},'77.5');
  assert.match(bar,/<div class="cg-bar"><span class="cg-sleeve"><\/span><span class="cg-side left">(<i class="cg-disc"[^>]*><\/i>){3}<\/span><span class="cg-shaft"><\/span><span class="cg-side">(<i class="cg-disc"[^>]*><\/i>){3}<\/span>/);
  assert.match(bar,/data-w="25"[^]*data-w="2_5"[^]*data-w="1_25"/,'largest plate next to the centre on the right side');
  assert.match(bar,/Na stran: 25 \+ 2,5 \+ 1,25 · drog 20 kg/);
  assert.match(c.loadVizV46({loadMode:'bodyweight',barWeight:0},'22.5'),/class="cg-bar belt"[^]*Na pas: 20 \+ 2,5/);
  assert.match(c.loadVizV46({loadMode:'machine',barWeight:0},'50'),/class="cg-bar machine"[^]*Na stran: 25 · naprava/);
  assert.match(c.loadVizV46({loadMode:'barbell',barWeight:20},''),/Vpiši težo/);
  assert.match(shell,/\$\{e\.p50\?`<div class="cg-loadviz" data-loadviz aria-live="polite">\$\{loadVizV46\(e\.p50\.lift,blank\(v\.kg\)\?kgSug:v\.kg\)\}<\/div>`:''\}/);
  assert.match(shell,/function updatePlates\(\)\{const el=\$\('\.cg-plates'\),e=activeExercise\(\),vz=\$\('\[data-loadviz\]'\);if\(e\?\.p50&&vz\)/);
});

test('1.8.5: a day counts as finished by the same set count as the workout screen — Program +50 also in a deload week',()=>{
  const store={wt_program50_v1:JSON.stringify(ctx().p50NormalizeV42(p50Backup()))};
  let sets={};const list=[{id:'b',p50:{lift:'bench'}},{id:'c',n0:'Curl',targetSets:2},{id:'off',n0:'Off',programDisabled:true}];
  const c=ctx(store,{getExtraSets:()=>0,getHiddenEx:()=>({}),buildDayExList:()=>list,getSets:()=>sets,sdk:(cn,w,d,e)=>`c${cn}w${w}d${d}e${e}`,cw:3,PROG:{weeks:[{},{},{},{dl:true,sM:3,sA:3}]}});
  vm.runInContext(model.slice(model.indexOf('function exerciseValidForWeekV36('),model.indexOf('function activeWorkoutEntriesV19(')),c);
  vm.runInContext(model.slice(model.indexOf('function exerciseTargetSetsV19('),model.indexOf('function nsf(')),c);
  vm.runInContext(model.slice(model.indexOf('function isDayComplete('),model.indexOf('// Ali so vsi dnevi tedna dokončani?')),c);
  const done=n=>Array.from({length:n},()=>({kg:'80',reps:'5',done:true}));
  sets={c1w3d0e0:done(3),c1w3d0e1:done(2)};assert.equal(c.isDayComplete(1,3,0),false,'deload: 3 of the 5 Program +50 sets is not finished');
  sets={c1w3d0e0:done(5),c1w3d0e1:done(2)};assert.equal(c.isDayComplete(1,3,0),true,'5 program sets + the roster\'s 2 sets; the inactive exercise is ignored');
  sets={c1w3d0e0:done(5),c1w3d0e1:done(1)};assert.equal(c.isDayComplete(1,3,0),false,'the roster target (2) counts, not the deload default (3)');
  assert.doesNotMatch(model.slice(model.indexOf('function isDayComplete('),model.indexOf('// Ali so vsi dnevi tedna dokončani?')),/wk\.dl\?3/);
});

test('1.8.6: a workout that differs from the prescription (sets added/removed, sets changed by hand) is flagged with a way back',()=>{
  const c=vm.createContext({});vm.runInContext(shell,c);const dev=c.p50DeviationV47;
  const plan=[{kg:137.5,reps:'5'},{kg:152.5,reps:'3'},{kg:152.5,reps:'3'},{kg:165,reps:'2'},{kg:165,reps:'2'}];
  assert.equal(dev(plan,[],0).any,false);
  assert.equal(JSON.stringify(dev(plan,[],-1)),'{"extra":-1,"changed":[],"any":true}','one set removed: 4 instead of 5');
  const rows=[{kg:'137.5',reps:'5',done:true},{kg:'152.5',reps:'7',done:false,manual:true},{kg:'150',reps:'',done:false,manual:true},{kg:'165',reps:'2',done:false,manual:true},{kg:'99',reps:'9',done:false}];
  assert.equal(JSON.stringify(dev(plan,rows,0).changed),'[1,2]','hand-planned 7 reps and 150 kg; same values or non-manual rows are not flagged');
  assert.match(shell,/\$\{dev\.any\?`<div class="cg-p50-dev"><p>Ne po programu: \$\{devText\}\.<\/p><p class="cg-p50-presc">Predpis: \$\{n\}/,'1.8.7: the prescription only inside the warning');
  assert.match(shell,/<\/p>\$\{button\('p50-reset','Nazaj na program'/);
  const reset=shell.slice(shell.indexOf("else if(act==='p50-reset')"),shell.indexOf("\n",shell.indexOf("else if(act==='p50-reset')")));
  assert.match(reset,/rows=\(all\[ex\.key\]\|\|\[\]\)\.map\(r=>r&&r\.done\?r:\{kg:'',reps:'',done:false\}\)/,'done sets stay, the rest is cleared');
  assert.match(reset,/const counts=getSetCounts\(\);delete counts\[ex\.key\];/,'added/removed sets are undone');
});

test('1.8.7: Focus for a linked exercise is one line; warm-ups, test rule and prescription only when they matter',()=>{
  const a=shell.indexOf('  function p50LineV42(e){'),body=shell.slice(a,shell.indexOf('  function exerciseNoteV41(e){'));
  const plan={lift:{loadMode:'barbell',barWeight:20,increment:2.5},program:{name:'Program +50 · 14 treningov',kind:'plus50',basis:'oneRm'},workout:{name:'Trening 10'},index:9,total:14,basis:200,
    sets:[{kg:190,reps:'3'},{kg:190,reps:'3'},{kg:205,reps:'2'},{kg:205,reps:'2'},{kg:215,reps:'',repsText:'max',type:'test'}]};
  const c=vm.createContext({esc:s=>String(s),fmt:n=>String(n).replace('.',','),getGym:()=>({plates:[1.25,2.5,5,10,20,25]}),getExtraSets:()=>0,
    button:(act,label)=>`<button data-act="${act}">${label}</button>`});
  vm.runInContext(core,c);vm.runInContext(shell.slice(shell.indexOf('function p50DeviationV47('),shell.indexOf('\n}\n',shell.indexOf('function p50DeviationV47('))+3),c);vm.runInContext(body,c);
  const at=(i,extra={})=>c.p50LineV42({key:'k',p50:plan,rows:[],done:i,target:5,pending:{setIndex:i,complete:false},...extra});
  const first=at(0);
  assert.match(first,/^<p class="cg-p50-line"><b>Program \+50<\/b> · Trening 10 \(10\/14\) · 1RM 200 kg<\/p><p class="cg-p50-load">Ogrevanje: <span>drog×8 · 95×5 · 132,5×3 · 162,5×1<\/span><\/p>$/,'before set 1: program line + warm-ups only');
  assert.doesNotMatch(first,/Predpis|Drog 20 kg|Test serija/);
  assert.equal(at(2),'<p class="cg-p50-line"><b>Program +50</b> · Trening 10 (10/14) · 1RM 200 kg</p>','mid-workout: one line');
  assert.match(at(4),/Test serija: vpiši dosežene ponovitve/,'the rule on the test set');
  assert.match(at(2,{rows:[{},{},{kg:'205',reps:'6',manual:true}]}),/Ne po programu: ročno spremenjeno: serija 3\.<\/p><p class="cg-p50-presc">Predpis: 5 serij · 190×3 · 190×3 · 205×2 · 205×2 · 215×max T<\/p><button data-act="p50-reset">/);
  const fm=shell.slice(shell.indexOf('  function focusMeta(e){'),shell.indexOf('  function loadVizV46('));
  assert.match(fm,/if\(e\.p50\)return p50LineV42\(e\)\+exerciseNoteV41\(e\);/,'no "Cilj n serij · Zadnjič" line above a linked exercise');
  assert.doesNotMatch(shell.slice(shell.indexOf('  function updatePlates(){'),shell.indexOf('  function closeSheet(')),/p50PlateTextV45/,'no second plate text under the table');
});
