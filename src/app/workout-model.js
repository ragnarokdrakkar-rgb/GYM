// Get extra sets for an exercise key
function getExtraSets(exKey){const sc=getSetCounts();return sc[exKey]||0;}
function setExtraSets(exKey,val){const sc=getSetCounts();sc[exKey]=val;saveSetCounts(sc);}

// Cards, day checkmarks and saved sessions must use the same target.
function exerciseTargetSetsV19(item,wk,key){
  const manual=Number(item?.targetSets),p50=item?.p50&&typeof p50PlanV42==='function'&&!(typeof p50IsSkippedV45==='function'&&p50IsSkippedV45(key))?p50PlanV42(item):null;
  const base=p50?p50.sets.length:item?.progMode==='531'?3:manual>0
    ?(wk?.dl?Math.min(3,manual):manual)
    :wk?.dl?3:(Number(item?.m?wk?.sM:wk?.sA)||4);
  return Math.max(p50?.base?4:1,Math.round(base)+(Math.trunc(Number(getExtraSets(key)))||0));
}
function nsf(di,ei,wk,exKey){
  return exerciseTargetSetsV19(PROG.days[di]?.ex?.[ei],wk,exKey);
}
// After set `cur` is confirmed, the next set inherits its kg/reps — only then,
// never earlier. A set the user planned by hand (manual) or already finished
// keeps its values; values that were themselves carried may be replaced, and
// empty fields are filled. Drop sets do not carry. Returns the new next row or
// null when nothing changes.
function carryToNextSetV34(cur,next){
  if(!cur||cur.done!==true||cur.drop)return null;
  const base=next||{kg:'',reps:'',done:false},empty=v=>v===''||v===undefined||v===null;
  if(base.done===true||base.manual===true)return null;
  const fields=['kg','reps'].filter(f=>!empty(cur[f])&&(base.carried===true||empty(base[f]))&&String(base[f]??'')!==String(cur[f]));
  if(!fields.length)return null;
  const out={...base,carried:true};
  fields.forEach(f=>{out[f]=cur[f];});
  return out;
}
// Keep original exercise indexes: filtering must never reassign saved set keys.
// An exercise added mid-cycle carries from:{c,w}: it belongs to the program
// from that cycle+week on and is not part of earlier weeks (their workouts and
// counts stay as they were). No `from` = valid from the start.
function exerciseValidForWeekV36(item,cycle,week){
  return exerciseFromReachedV38(item,cycle,week)&&!exerciseUntilPassedV38(item,cycle,week);
}
// from:{c,w} = first cycle+week the exercise counts in; until:{c,w} = last one
// (an exercise added "samo ta trening" has from and until on the same week).
// A missing or unreadable bound never restricts anything.
function exerciseBoundV38(bound){
  if(!bound)return null;const c=Number(bound.c),w=Number(bound.w);
  return Number.isFinite(c)&&Number.isFinite(w)?{c,w}:null;
}
function exerciseFromReachedV38(item,cycle,week){
  const f=exerciseBoundV38(item&&item.from);if(!f)return true;
  return cycle>f.c||(cycle===f.c&&week>=f.w);
}
function exerciseUntilPassedV38(item,cycle,week){
  const u=exerciseBoundV38(item&&item.until);if(!u)return false;
  return cycle>u.c||(cycle===u.c&&week>u.w);
}
function exerciseOnlyOneWeekV38(item){
  const f=exerciseBoundV38(item&&item.from),u=exerciseBoundV38(item&&item.until);
  return !!(f&&u&&f.c===u.c&&f.w===u.w);
}
// Exercises that count for (cycle, week, day): active in the program and valid for that week.
function exerciseInProgramV36(item,cycle,week){return !!item&&!item.programDisabled&&exerciseValidForWeekV36(item,cycle,week);}
function activeWorkoutEntriesV19(cycle,week,dayIndex){
  const day=typeof getProgramMetaV6==='function'?getProgramMetaV6().days?.[dayIndex]:PROG.days[dayIndex];
  if(!day||day.deleted===true||day.active===false)return [];
  const list=dayListFor(dayIndex,cycle,week),hidden=getHiddenEx();
  return list.map((item,exerciseIndex)=>({item,exerciseIndex,key:sdk(cycle,week,dayIndex,exerciseIndex)}))
    .filter(({item,key})=>exerciseInProgramV36(item,cycle,week)&&!hidden[key]);
}
function completedSetLabelV19(done,target){
  return done>target?`${done} opravljenih · cilj ${target}`:`${done}/${target}`;
}
function exerciseProgressV20(key){
  const match=String(key).match(/^c(\d+)w(\d+)d(\d+)e(\d+)$/);
  if(!match)return {state:'pending',done:0,total:0};
  const week=Number(match[2]),di=Number(match[3]),ei=Number(match[4]);
  const total=nsf(di,ei,PROG.weeks[week],key);
  const rows=getSets()[key]||[];
  const done=rows.filter(row=>row?.type!=='warmup'&&row?.warm!==true).slice(0,total).filter(row=>row?.done===true).length;
  return {state:done>=total?'complete':done>0?'partial':'pending',done,total};
}
function canonicalMuscleV20(value){
  const name=String(value||'').trim();
  const aliases={chest:'Prsa',back:'Hrbet',quads:'Kvadricepsi',hamstring:'Hamstringi',hamstrings:'Hamstringi',glutes:'Gluteusi',shoulders:'Ramena','front delt':'Sprednji deltoid','rear delt':'Zadnji deltoid',biceps:'Bicepsi',triceps:'Tricepsi',calves:'Mečni',traps:'Trapezius'};
  return aliases[name.toLowerCase()]||name;
}

function sdk(c,w,d,e){return `c${c}w${w}d${d}e${e}`;}
function getPeakForExercise(cn,di,ei){
  const all=getSets();let peak=0;
  for(let w=0;w<4;w++){const key=sdk(cn,w,di,ei);if(all[key]){const sets=all[key].filter(s=>s.kg&&s.reps);if(sets.length>0)peak=Math.max(peak,...sets.map(s=>parseFloat(s.kg)||0));}}
  return peak;
}
function getWeek1Weight(cn,di,ei){
  const all=getSets(),key=sdk(cn,0,di,ei);
  if(!all[key])return 0;
  const sets=all[key].filter(s=>s.kg&&s.reps);
  return sets.length===0?0:Math.max(...sets.map(s=>parseFloat(s.kg)||0));
}
function allDone(di,ei){
  const wk=PROG.weeks[cw],exKey=sdk(getCyc().num,cw,di,ei),n=nsf(di,ei,wk,exKey),key=exKey;
  const all=getSets();if(!all[key])return false;
  return all[key].length>=n&&all[key].slice(0,n).every(s=>s&&s.done===true);
}

// Ali so v danem dnevu (cikel cn, teden w) vse VIDNE vaje dokončane? (vsaj 1 vaja z done)
// Zgradi seznam vaj dneva ENAKO kot showDay (dedup + vrstni red + extras) — brez mutacije
// Dedupe po PRIKAZANEM imenu (upošteva zamenjave) — base ima prednost pred extra (base so prvi v seznamu)
function dedupeByDisplayName(list,di,c,w){
  const refKey=sdk(c,w,di,0); // swap lookup uporablja samo dan+ime (ne pozicije), zato je e0 dovolj
  const seen=new Set();
  return list.filter(e=>{
    const disp=getSwappedName(refKey,e.n,e.extra);
    const k=(disp||'').toLowerCase();
    if(seen.has(k))return false;
    seen.add(k);
    return true;
  });
}
// ====== V16 JEDRO: EN SKUPEN SEZNAM VAJ, NEODVISEN OD CUT/BULK FAZE ======
const SHARED_DAYLIST_KEY_V16='wt_daylist_shared_v16';
const DAYLIST_MIGRATION_KEY_V16='wt_daylist_migration_v16';
function _dlKey(){return SHARED_DAYLIST_KEY_V16;}
function _newExId(n){const slug=(n||'ex').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,24);return slug+'-'+Math.random().toString(36).slice(2,7);}
function parseDayListsV16(key){try{const value=JSON.parse(localStorage.getItem(key)||'null');return value&&typeof value==='object'&&!Array.isArray(value)?value:null;}catch{return null;}}
function dayListCustomizationScoreV16(all,template){
  if(!all)return -1;
  let score=0;
  const days=template?.days||[];
  Object.keys(all).forEach(k=>{
    const di=Number(k),list=Array.isArray(all[k])?all[k]:[],base=days[di]?.ex||[];
    score+=Math.abs(list.length-base.length)*3;
    list.forEach((item,i)=>{
      if(String(item?.n0||item?.n||'')!==String(base[i]?.n||''))score+=2;
      if(item?.extra||item?.programDisabled||item?.targetSets||item?.targetReps||item?.targetRpe||item?.progMode&&item.progMode!=='auto'||Array.isArray(item?.sw)&&item.sw.length)score+=2;
    });
  });
  return score;
}
function dayListSetAlignmentScoreV16(all){
  if(!all)return -1;
  let score=0,sets={};
  try{sets=JSON.parse(localStorage.getItem('wt_s6')||'{}');}catch(e){}
  Object.entries(sets).forEach(([key,rows])=>{
    const match=key.match(/^c\d+w\d+d(\d+)e(\d+)$/);if(!match||!Array.isArray(rows))return;
    const item=all[Number(match[1])]?.[Number(match[2])];if(!item)return;
    const names=new Set([item.n0,item.n,...(Array.isArray(item.sw)?item.sw.map(s=>s?.n):[])].filter(Boolean).map(n=>String(n).toLowerCase()));
    rows.forEach(row=>{if(!row?.exName)return;score+=names.has(String(row.exName).toLowerCase())?3:-2;});
  });
  return score;
}
function migrateSharedDayListsV16(){
  const shared=parseDayListsV16(SHARED_DAYLIST_KEY_V16);if(shared)return shared;
  const cut=parseDayListsV16('wt_daylist_cut'),bulk=parseDayListsV16('wt_daylist_bulk');
  if(!cut&&!bulk)return null;
  const cutScore=dayListCustomizationScoreV16(cut,PROG_CUT);
  const bulkScore=dayListCustomizationScoreV16(bulk,PROG_BULK);
  const cutAlignment=dayListSetAlignmentScoreV16(cut),bulkAlignment=dayListSetAlignmentScoreV16(bulk);
  // Ob izenačenju ima Cut prednost: stare izdaje so Bulk pogosto samodejno
  // napolnile z BBB vajami, čeprav jih uporabnik ni izbral.
  const source=bulk&&(bulkAlignment>cutAlignment||(bulkAlignment===cutAlignment&&bulkScore>cutScore))?'bulk':'cut';
  const selected=source==='bulk'?bulk:(cut||bulk);
  if(!selected)return null;
  safeSetRaw(SHARED_DAYLIST_KEY_V16,JSON.stringify(selected));
  safeSetRaw(DAYLIST_MIGRATION_KEY_V16,JSON.stringify({version:1,date:new Date().toISOString(),source,cutScore,bulkScore,cutAlignment,bulkAlignment,legacyPreserved:true}));
  return selected;
}
function getDayLists(){return parseDayListsV16(_dlKey())||migrateSharedDayListsV16();}
function saveDayLists(all){return safeSetRaw(_dlKey(),JSON.stringify(all));}
// Prikazano ime vaje za (cikel,teden) — upošteva zgodovino preimenovanj (sw: [{n,c,w},...])
function dispNameForItem(it,c,w){
  let n=it.n0;
  if(Array.isArray(it.sw)){for(const s of it.sw){if(c>s.c||(c===s.c&&w>=s.w))n=s.n;}}
  return n;
}
// Seznam za prikaz: item + n=prikazano ime za trenutni teden
function getDayList(di){
  const all=getDayLists();
  const arr=(all&&all[di])?all[di]:null;
  if(!arr)return null;
  const c=getCyc().num;
  return arr.map(it=>({...it,n:dispNameForItem(it,c,cw)}));
}
// Seznam za POLJUBEN (cikel,teden) — za DataEditor in preglede preteklih tednov
function dayListFor(di,c,w){
  const all=getDayLists();
  const arr=all&&all[di];
  if(arr)return arr.map(it=>({...it,n:dispNameForItem(it,c,w)}));
  // legacy fallback
  const d=PROG.days[di];if(!d)return [];
  if(d._origEx===undefined)d._origEx=d.ex.slice();
  const origs=(d._origEx||d.ex).map(e=>({...e,extra:false}));
  const extras=getExtraExercises(di).map(e=>({...e,extra:true}));
  let mixed=applyExOrderByName(di,[...origs,...extras]);
  return dedupeByDisplayName(mixed,di,c,w);
}
// ENKRATNA migracija iz starih plasti (program+extras+vrstni red+zamenjave) v en seznam
function ensureDayLists(){
  if(getDayLists())return;
  const all={};
  const c=getCyc().num;
  const swaps=getExSwaps();
  for(let di=0;di<PROG.days.length;di++){
    const d=PROG.days[di];if(!d){all[di]=[];continue;}
    if(d._origEx===undefined)d._origEx=d.ex.slice();
    const origs=(d._origEx||[]).map(e=>({...e,extra:false}));
    const extras=getExtraExercises(di).map(e=>({...e,extra:true}));
    let mixed=[...origs,...extras];
    mixed=dedupeByDisplayName(mixed,di,c,cw);
    mixed=applyExOrderByName(di,mixed);
    all[di]=mixed.map(e=>{
      const it={id:_newExId(e.n),n0:e.n,m:!!e.m,r:e.r||90,rl:e.rl||'90s',d:e.d||'',tip:e.tip||'',extra:!!e.extra,progMode:e.progMode||'auto'};
      if(e.targetSets)it.targetSets=e.targetSets;if(e.targetReps)it.targetReps=e.targetReps;if(e.targetRpe)it.targetRpe=e.targetRpe;
      if(e.fl){it.progMode='531';it.lift531=e.fl;}
      const sw=swaps['d'+di+'|'+e.n];
      if(sw)it.sw=[typeof sw==='string'?{n:sw,c:1,w:0}:sw];
      return it;
    });
  }
  saveDayLists(all);
  // Počisti duhove: pozicijski ključi za dolžino seznama (nedosegljivi) — vsi cikli/tedni
  try{
    const allSets=getSets(),sc=getSetCounts(),hid=getHiddenEx(),pain=getPainData();let ch=false;
    for(let di=0;di<PROG.days.length;di++){
      const len=(all[di]||[]).length;
      for(let cc=1;cc<=c;cc++)for(let w=0;w<4;w++)for(let i=len;i<len+25;i++){
        const k=sdk(cc,w,di,i);
        if(allSets[k]!==undefined){delete allSets[k];ch=true;}
        if(sc[k]!==undefined){delete sc[k];ch=true;}
        if(hid[k]!==undefined){delete hid[k];ch=true;}
        if(pain[k]!==undefined){delete pain[k];ch=true;}
      }
    }
    if(ch){saveSets(allSets);saveSetCounts(sc);saveHiddenEx(hid);savePainData(pain);}
  }catch(e){}
  // Stare plasti so vgrajene v seznam — odstrani (da ne ustvarjajo duhov)
  localStorage.removeItem('wt_extra_ex');
  localStorage.removeItem('wt_ex_ordernames');
  localStorage.removeItem('wt_exswap');
}
// CENTRALNA PORAVNAVA: ob VSAKI spremembi seznama preslika pozicijske podatke (seti,
// dodatne serije, skrite oznake, bolečina, PR-ji) iz starega vrstnega reda ID-jev v novega.
// Deluje za poljubno permutacijo, vstavljanje in brisanje — brez izjem, brez duhov.
function reconcilePositions(di,oldIds,newIds){
  const cyc=getCyc();
  const allSets=getSets(),sc=getSetCounts(),hid=getHiddenEx(),pain=getPainData();
  for(let c=1;c<=cyc.num;c++){
    for(let w=0;w<4;w++){
      const bag={};
      oldIds.forEach((id,i)=>{const k=sdk(c,w,di,i);bag[id]={s:allSets[k],c:sc[k],h:hid[k],p:pain[k]};delete allSets[k];delete sc[k];delete hid[k];delete pain[k];});
      newIds.forEach((id,i)=>{const k=sdk(c,w,di,i);const b=bag[id];if(!b)return;
        if(b.s!==undefined)allSets[k]=b.s;
        if(b.c!==undefined)sc[k]=b.c;
        if(b.h!==undefined)hid[k]=b.h;
        if(b.p!==undefined)pain[k]=b.p;});
    }
  }
  saveSets(allSets);saveSetCounts(sc);saveHiddenEx(hid);savePainData(pain);
  const prs=getPRs();const pb={};
  oldIds.forEach((id,i)=>{const k='pr'+di+i;pb[id]=prs[k];delete prs[k];});
  newIds.forEach((id,i)=>{const k='pr'+di+i;if(pb[id]!==undefined)prs[k]=pb[id];});
  savePRs(prs);
}
// Edina pot za spremembo seznama: mutiraj + shrani + poravnaj podatke
function mutateDayList(di,fn){
  const all=getDayLists()||{};
  const arr=all[di]||[];
  const oldIds=arr.map(x=>x.id);
  fn(arr);
  all[di]=arr;
  saveDayLists(all);
  reconcilePositions(di,oldIds,arr.map(x=>x.id));
}
function buildDayExList(di){
  const L=getDayList(di);
  if(L)return L;
  // fallback (pred migracijo)
  const d=PROG.days[di];
  if(!d)return [];
  if(d._origEx===undefined)d._origEx=d.ex.slice();
  const origs=(d._origEx||d.ex).map(e=>({...e,extra:false}));
  const extras=getExtraExercises(di).map(e=>({...e,extra:true}));
  let mixed=[...origs,...extras];
  mixed=dedupeByDisplayName(mixed,di,getCyc().num,cw);
  mixed=applyExOrderByName(di,mixed);
  return mixed;
}

function isDayComplete(cn,w,di){
  const list=buildDayExList(di);
  if(list.length===0)return false;
  const all=getSets();
  const wk=PROG.weeks[w]||PROG.weeks[cw];
  let anyDone=false;
  for(let ei=0;ei<list.length;ei++){
    const k=sdk(cn,w,di,ei);
    if(getHiddenEx()[k])continue; // skrite ne štejejo
    if(typeof exerciseInProgramV36==='function'&&!exerciseInProgramV36(list[ei],cn,w))continue; // neaktivne / ne velja ta teden
    const sets=all[k];
    if(!sets||sets.length===0)return false;
    // 1.8.5: same count as the workout screen (roster sets, Program +50 workout — also in a deload week)
    const n=exerciseTargetSetsV19(list[ei],wk,k);
    const slice=sets.slice(0,n);
    if(slice.length<n||!slice.every(s=>s&&s.done))return false; // every target set must exist and be done
    anyDone=true;
  }
  return anyDone;
}
// Ali so vsi dnevi tedna dokončani?
function isWeekComplete(cn,w){
  for(let di=0;di<PROG.days.length;di++){if(!isDayComplete(cn,w,di))return false;}
  return true;
}
// Posodobi barve tabov (zeleno = dokončano)
function updateTabColors(){
  const cn=getCyc().num;
  document.querySelectorAll('.wt').forEach((t,w)=>{
    t.classList.toggle('done',isWeekComplete(cn,w));
  });
  document.querySelectorAll('.dt').forEach((t,di)=>{
    t.classList.toggle('done',isDayComplete(cn,cw,di));
  });
}


// === Program +50 (1.8.0) =====================================================
// Per-lift strength programs imported from the "Program +50" app and run here.
// A lift has a 1RM / training max, a program and a pointer to its next workout.
// A roster exercise linked with item.p50={lift:id} gets its sets (count, kg,
// reps, type) from that workout; when a workout with that exercise is finished,
// the program moves on and a test set adjusts the 1RM with the +50 rule.
// Storage: wt_program50_v1 (in every backup). Rules ported from Program +50
// 4.5.0 (model.js: plus50Delta, progressionFor, w531Outcome, roundAvailable).
const P50_KEY='wt_program50_v1';
function p50BuiltinsV42(){
  const set=(id,[pct,reps,type],i)=>({id:id+'_s'+(i+1),pct,reps,type});
  const plus50=[
    [[77.5,'6','normal'],[82.5,'5','normal'],[82.5,'5','normal'],[85,'4','normal'],[85,'4','normal']],
    [[85,'3','normal'],[85,'3','normal'],[92.5,'2','normal'],[92.5,'2','normal'],[102.5,'1','negative']],
    [[80,'6','normal'],[85,'5','normal'],[85,'5','normal'],[87.5,'4','normal'],[87.5,'4','normal']],
    [[87.5,'3','normal'],[87.5,'3','normal'],[95,'2','normal'],[95,'2','normal'],[105,'1','negative']],
    [[82.5,'6','normal'],[85,'5','normal'],[85,'5','normal'],[90,'2–4','test']],
    [[90,'3','normal'],[90,'3','normal'],[97.5,'2','normal'],[97.5,'2','normal'],[107.5,'1','negative']],
    [[85,'5','normal'],[85,'5','normal'],[92.5,'3','normal'],[92.5,'3','normal'],[92.5,'2–4','test']],
    [[92.5,'3','normal'],[92.5,'3','normal'],[100,'1','normal'],[100,'1','normal'],[110,'1','negative']],
    [[85,'5','normal'],[85,'5','normal'],[95,'3','normal'],[95,'3','normal'],[95,'2–4','test']],
    [[95,'3','normal'],[95,'3','normal'],[102.5,'2','normal'],[102.5,'2','normal'],[107.5,'1','normal']],
    [[87.5,'5','normal'],[87.5,'5','normal'],[97.5,'3','normal'],[97.5,'3','normal'],[97.5,'2–4','test']],
    [[95,'3','normal'],[95,'3','normal'],[102.5,'2','normal'],[102.5,'2','normal'],[110,'1','normal']],
    [[90,'5','normal'],[100,'3','normal'],[100,'3','normal'],[107.5,'2','normal'],[107.5,'2','normal']],
    [[97.5,'3','normal'],[105,'2','normal'],[107.5,'1','normal']]
  ];
  const linear5=Array.from({length:8},(_,i)=>({id:'l5_w'+(i+1),name:'Trening '+(i+1),sets:Array.from({length:5},(_,j)=>({id:'l5_w'+(i+1)+'_s'+(j+1),pct:70+2.5*i,reps:'5',type:i===7&&j===4?'test':'normal'}))}));
  const w531=[['w531_1','Teden 1 · 5',[[65,'5','normal'],[75,'5','normal'],[85,'5+','test']]],['w531_2','Teden 2 · 3',[[70,'3','normal'],[80,'3','normal'],[90,'3+','test']]],['w531_3','Teden 3 · 5/3/1',[[75,'5','normal'],[85,'3','normal'],[95,'1+','test']]],['w531_4','Teden 4 · razbremenitev',[[40,'5','normal'],[50,'5','normal'],[60,'5','normal']]]]
    .map(([id,name,sets])=>({id,name,sets:sets.map((s,i)=>set(id,s,i))}));
  return {
    plus50:{id:'plus50',name:'Program +50 · 14 treningov',builtin:true,kind:'plus50',basis:'oneRm',workouts:plus50.map((sets,i)=>({id:'p50_w'+(i+1),name:'Trening '+(i+1),sets:sets.map((s,j)=>set('p50_w'+(i+1),s,j))}))},
    linear5:{id:'linear5',name:'5×5 · 8 treningov',builtin:true,kind:'linear5',basis:'oneRm',workouts:linear5},
    w531:{id:'w531',name:'5/3/1 · 4 tedni',builtin:true,kind:'w531',basis:'trainingMax',workouts:w531}
  };
}
function p50NumV42(v,fb=0){const n=Number(v);return Number.isFinite(n)?n:fb;}
function p50TextV42(v,max){return String(v??'').replace(/[<>\u0000-\u001f]/g,'').slice(0,max);}
function p50RoundLoadV42(value,step){return Math.max(0,Math.round(p50NumV42(value)/step)*step);}
// Normalise a Program +50 backup (schemaVersion 3, app "Program +50") or our own
// stored state into {version:1,programs,lifts,order,history,log}. Throws on bad input.
function p50NormalizeV42(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Datoteka ni varnostna kopija Program +50.');
  const own=raw.version===1&&raw.lifts&&typeof raw.lifts==='object';
  if(!own&&!(p50NumV42(raw.schemaVersion)===3&&raw.exercises&&typeof raw.exercises==='object')){
    if(raw.lifts&&!raw.exercises)throw new Error('To je stara varnostna kopija (V2). V aplikaciji Program +50 jo najprej uvozi in izvozi znova.');
    throw new Error('Datoteka ni varnostna kopija Program +50 (pričakovana shema 3).');
  }
  if(!own&&raw.unit==='lb')throw new Error('Uvoz podpira samo kilograme (kg). V Program +50 preklopi enoto na kg in izvozi znova.');
  const types=['normal','negative','test'];
  const programs=p50BuiltinsV42();
  Object.entries(raw.programs||{}).slice(0,50).forEach(([id,p])=>{
    if(programs[id]||!p||typeof p!=='object'||!Array.isArray(p.workouts))return;
    const workouts=p.workouts.slice(0,100).map((w,i)=>({id:p50TextV42(w&&w.id||id+'_w'+(i+1),80),name:p50TextV42(w&&w.name||'Trening '+(i+1),80),
      sets:(Array.isArray(w&&w.sets)?w.sets:[]).slice(0,30).map((s,j)=>({id:p50TextV42(s&&s.id||id+'_w'+(i+1)+'_s'+(j+1),80),pct:Math.min(200,Math.max(0,p50NumV42(s&&s.pct))),reps:p50TextV42(s&&s.reps!=null?s.reps:'5',12),type:types.includes(s&&s.type)?s.type:'normal'}))}))
      .filter(w=>w.sets.length);
    if(workouts.length)programs[p50TextV42(id,80)]={id:p50TextV42(id,80),name:p50TextV42(p.name||'Program',80),builtin:false,kind:['plus50','linear5','w531','custom'].includes(p.kind)?p.kind:'custom',basis:p.basis==='trainingMax'?'trainingMax':'oneRm',workouts};
  });
  const src=own?raw.lifts:raw.exercises,order=(Array.isArray(own?raw.order:raw.exerciseOrder)?(own?raw.order:raw.exerciseOrder):Object.keys(src)).filter(id=>src[id]).slice(0,100);
  const lifts={};
  order.forEach(rawId=>{
    const x=src[rawId];if(!x||typeof x!=='object')return;const id=p50TextV42(rawId,80);if(!id)return;
    const name=p50TextV42(x.name||'Vaja',80),programId=programs[x.programId]?x.programId:'plus50',program=programs[programId];
    const loadMode=['barbell','bodyweight','machine'].includes(x.loadMode)?x.loadMode:/(^|\s)(dip|dips|zgib|zgibi|pull[ -]?up|chin[ -]?up)/i.test(name)?'bodyweight':'barbell';
    const oneRm=Math.min(2000,Math.max(0,p50NumV42(x.oneRm,100)));
    lifts[id]={id,name,oneRm,trainingMax:Math.min(2000,Math.max(0,p50NumV42(x.trainingMax,p50RoundLoadV42(oneRm*0.9,2.5)))),loadMode,
      barWeight:loadMode==='barbell'?Math.min(100,Math.max(0,p50NumV42(x.barWeight,20))):0,increment:Math.min(50,Math.max(0.25,p50NumV42(x.increment,x.category==='lower'?5:2.5))),
      category:x.category==='lower'?'lower':'upper',programId,nextWorkoutId:program.workouts.some(w=>w.id===x.nextWorkoutId)?x.nextWorkoutId:program.workouts[0].id,
      maxLog:(Array.isArray(x.maxLog)?x.maxLog:[]).slice(-500).map(z=>({at:p50NumV42(z&&z.at,Date.now()),oneRm:Math.max(0,p50NumV42(z&&z.oneRm)),trainingMax:z&&z.trainingMax!=null?p50NumV42(z.trainingMax):null,note:p50TextV42(z&&z.note,160)}))};
  });
  if(!Object.keys(lifts).length)throw new Error('Varnostna kopija nima nobene vaje.');
  // Completed Program +50 workouts become read-only history of each lift.
  const history=(own?(Array.isArray(raw.history)?raw.history:[]):(Array.isArray(raw.sessions)?raw.sessions.filter(s=>s&&s.status==='complete'):[]))
    .filter(s=>s&&lifts[s.liftId||s.exerciseId]).slice(-3000).map(s=>({liftId:p50TextV42(s.liftId||s.exerciseId,80),at:p50NumV42(s.at??s.completedAt,0),workoutName:p50TextV42(s.workoutName,80),programName:p50TextV42(s.programName,80),outcome:p50TextV42(s.outcome,160),
      programId:p50TextV42(s.programId||'',80),
      sets:(Array.isArray(s.sets)?s.sets:[]).slice(0,50).map((z,i)=>{
        if(!z||z.done===false||z.warm||z.failed||z.type==='warmup'||z.type==='failed')return null;
        const actual=z.actualWeight??z.kg;
        return {kg:Math.max(0,p50NumV42(String(actual??z.plannedWeight??'').replace(',','.'))),reps:Math.max(0,Math.round(p50NumV42(z.actualReps??z.reps))),
          planIndex:Number.isInteger(z.planIndex)&&z.planIndex>=0&&z.planIndex<50?z.planIndex:i,
          plannedOnly:!!z.plannedOnly||actual==null||actual==='',drop:!!z.drop||z.type==='drop',type:types.includes(z.type)?z.type:'normal'};
      }).filter(Boolean)}));
  const log=own&&Array.isArray(raw.log)?raw.log.slice(-3000).filter(e=>e&&lifts[e.liftId]).map(e=>({...e,liftId:String(e.liftId),sessionId:p50TextV42(e.sessionId,120),label:p50TextV42(e.label,160)})):[];
  // Earlier versions have no separate counter. Retain the completed ordinary cycles in the app log.
  const completed=new Map();
  for(const entry of log)if(entry.programId==='w531'&&entry.cycleCompleted)completed.set(entry.liftId,(completed.get(entry.liftId)||0)+1);
  for(const lift of Object.values(lifts)){
    const b=normalizeBlockV21(lift.programId,own?src[lift.id]?.block:null,completed.get(lift.id)||0);
    if(b)lift.block=b;
    recoverBaseV221(lift,{programs,history});
  }
  return {version:1,importedAt:own?raw.importedAt||null:new Date().toISOString(),programs,lifts,order:Object.keys(lifts),history,log};
}
// Read-only view, cached by the stored text (set counts are asked for on every render).
// Code that changes the state works on p50CloneV42() and saves with p50SaveV42().
let p50CacheV42={text:undefined,state:null};
function p50GetV42(){let text=null;try{text=localStorage.getItem(P50_KEY);}catch(e){return null;}if(text===p50CacheV42.text)return p50CacheV42.state;let state=null;try{state=text?p50NormalizeV42(JSON.parse(text)):null;}catch(e){state=null;}p50CacheV42={text,state};return state;}
function p50CloneV42(){const s=p50GetV42();return s?JSON.parse(JSON.stringify(s)):null;}
function p50SaveV42(state){const text=JSON.stringify(state);if(typeof commitStorageBatch==='function')commitStorageBatch([[P50_KEY,text]]);else localStorage.setItem(P50_KEY,text);p50CacheV42={text:undefined,state:null};return true;}
function p50LiftOfV42(item,state=p50GetV42()){const id=item&&item.p50&&item.p50.lift;return state&&id&&state.lifts[id]?state.lifts[id]:null;}
// A lift can appear on multiple days. Count its completed sessions, never calendar time.
function baseSpecV21(programId){
  if(programId==='plus50')return {weeks:4,perWeek:2,low:8,high:10,pct:[70,72.5,75,75]};
  if(programId==='w531')return {weeks:2,perWeek:1,low:6,high:8,pct:[70,75]};
  return null;
}
function normalizeBlockV21(id,raw={},past=0){
  const spec=baseSpecV21(id);if(!spec)return null;
  raw=raw||{};
  const perWeek=[1,2,3,4].includes(raw.perWeek)?raw.perWeek:spec.perWeek;
  const weeks=Number.isInteger(raw.weeks)&&raw.weeks>=1&&raw.weeks<=52?raw.weeks:spec.weeks;
  const enabled=raw.enabled!==false;
  const done=enabled&&Number.isInteger(raw.done)&&raw.done>=0&&raw.done<weeks*perWeek?raw.done:null;
  const cycles=id==='w531'?(done!==null?3:[0,1,2].includes(raw.cycles)?raw.cycles:past%3):0;
  const override=[70,72.5,75,77.5,80].includes(raw.override)?raw.override:null;
  const dropKg=id==='plus50'?([5,7.5].includes(raw.dropKg)?raw.dropKg:5):0;
  const peakRm=done!==null&&Number.isFinite(raw.peakRm)&&raw.peakRm>0&&raw.peakRm<=2000?raw.peakRm:null;
  const useBest=raw.useBest!==false,peakChecked=done!==null&&raw.peakChecked===true;
  return {enabled,weeks,perWeek,cycles,done,override,dropKg,peakRm,useBest,peakChecked};
}
function blockForV21(lift){return normalizeBlockV21(lift.programId,lift.block);}
function baseWorkoutV21(lift){
  const b=blockForV21(lift);if(!b||b.done===null)return null;
  const spec=baseSpecV21(lift.programId),week=Math.floor(b.done/b.perWeek);
  const pct=b.override??spec.pct[Math.min(week,spec.pct.length-1)],range=spec.low+'–'+spec.high;
  const base={...b,week:week+1,pct,range};
  const id='base_'+lift.programId+'_'+(b.done+1);
  const sets=Array.from({length:4},(_,i)=>({id:id+'_s'+(i+1),type:'normal',pct,reps:range}));
  return {base,index:b.done,total:b.weeks*b.perWeek,workout:{id,name:'Baza · '+(week+1)+'. teden',sets}};
}
// The last cycle's top completed working weight, across all roster rows linked to this lift.
// A lift's history predates the app's local log when imported from Program +50.
// Work backwards to the first workout or a wrap, ignoring base sessions and phase markers.
function bestPlus50V221(lift,state,finishing=null){
  if(lift?.programId!=='plus50'||!state?.programs?.plus50)return null;
  const workouts=state.programs.plus50.workouts;
  const inBase=lift.block?.done!=null;
  let limit=inBase?workouts.length+1:workouts.findIndex(w=>w.id===lift.nextWorkoutId)+1;
  let best=null,started=false;
  function collect(sets,n){
    const plan=workouts[n-1]?.sets;if(!plan)return;
    sets.forEach((s,i)=>{
      if(!s||s.done===false||s.warm||s.failed||s.plannedOnly||s.drop||['warmup','negative','failed','drop'].includes(s.type))return;
      // v2.2 stored every logged set as normal, including eccentric-only slots.
      const slot=Number.isInteger(s.planIndex)?s.planIndex:i;
      if(plan[slot]?.type==='negative')return;
      const kg=Number(String(s.kg??'').replace(',','.')),reps=Number(s.reps);
      if(!(kg>0&&kg<=2000&&Number.isInteger(reps)&&reps>0&&reps<=1000))return;
      if(!best||kg>best.kg)best={kg,reps,workout:n};
    });
  }
  if(finishing&&!inBase)collect(finishing,limit);
  if(limit<=1)return best;
  const history=(state.history||[]).filter(h=>h.liftId===lift.id);
  if(history.every(h=>h.at>0))history.sort((a,b)=>a.at-b.at);
  for(let i=history.length-1;i>=0;i--){
    const h=history[i],name=String(h.workoutName||'').trim();
    if(/^Baza\b/i.test(name)){
      if(inBase&&!started)continue;
      break;
    }
    if(!h.sets?.length)continue;
    if(h.programId?h.programId!=='plus50':h.programName&&!/(?:\+\s*50|plus\s*50|50\s*lbs)/i.test(h.programName))break;
    const match=/^(?:trening|workout)\s*#?\s*(\d+)\b/i.exec(name);
    const n=Number(match?.[1]);
    if(!n||n>workouts.length||n>=limit)break;
    started=true;collect(h.sets,n);limit=n;
    if(n===1)break;
  }
  return best;
}
function cycleReferenceV22(lift,state=null,finishing=null){
  const block=blockForV21(lift);
  if(block?.done!=null&&block.peakRm!=null)return block.peakRm;
  if(lift.programId!=='plus50'||block?.useBest===false)return lift.oneRm;
  const best=bestPlus50V221(lift,state,finishing);
  return Math.max(lift.oneRm,best?.kg||0);
}
// Repair a base that was started in 2.2 with a lower programmed 1RM, once on read.
// Keep its position, TM, earlier sets, and a deliberately edited base load.
function recoverBaseV221(lift,state){
  const b=lift.block;
  if(lift.programId!=='plus50'||b?.done==null||b.peakChecked)return;
  const old=b.peakRm??lift.oneRm;
  const best=b.useBest?bestPlus50V221(lift,state):null;
  b.peakRm=Math.max(old,best?.kg||0);
  if(lift.oneRm===old)lift.oneRm=b.peakRm;
  b.peakChecked=true;
}
function restartPlanV22(lift,dropKg,state=null,finishing=null){
  const before=cycleReferenceV22(lift,state,finishing);
  const drop=lift.programId==='plus50'&&[5,7.5].includes(dropKg)?dropKg:0;
  const after=Math.round((before-drop)*100)/100;
  const valid=after>0&&(lift.loadMode!=='barbell'||after>=lift.barWeight);
  return {before,drop,after:valid?after:before,valid:valid||drop===0};
}
function restartCycleV22(lift,b,result,state=null,finishing=null){
  const change=restartPlanV22(lift,b.dropKg,state,finishing);
  b.cycles=0;b.done=null;b.peakRm=null;b.peakChecked=false;b.useBest=true;
  if(lift.programId!=='plus50')return;
  result.oneRm=change.after;
  if(!change.valid){
    result.label+=' · prenizek 1RM za odbitek, preveri nastavitve';
    return;
  }
  const kg=n=>String(n).replace('.',',');
  result.label+=' · 1RM '+kg(change.before)+' → '+kg(change.after)+' kg';
}
// Used by the lift editor. A transition gets an undoable entry, never a fake workout.
function recordPhaseChangeV22(state,previous,lift){
  if(previous.programId!==lift.programId)return false;
  const before=blockForV21(previous),b=blockForV21(lift);
  if(!before||!b||(before.done===null)===(b.done===null))return false;
  const startBase=b.done!==null,program=state.programs[lift.programId];
  const old=p50WorkoutV42(previous,state);
  const at=Date.now(),from=old.workout.name+' ('+(old.index+1)+'/'+old.total+')';
  let label;
  if(startBase){
    if(!(lift.oneRm>0))throw Error('Za začetek baze potrebuješ veljaven 1RM.');
    if(lift.programId==='plus50'){
      const source={...previous,oneRm:lift.oneRm,block:{...before,useBest:b.useBest}};
      lift.oneRm=cycleReferenceV22(source,state);
    }
    b.peakRm=lift.oneRm;b.peakChecked=true;
    label='Prehod v bazo · 1RM '+String(lift.oneRm).replace('.',',')+' kg';
  }else{
    const reference={...previous,barWeight:lift.barWeight,loadMode:lift.loadMode};
    if(!restartPlanV22(reference,b.dropKg).valid)throw Error('Po odbitku mora biti 1RM pozitiven in vsaj tolikšen kot teža droga.');
    const result={oneRm:lift.oneRm,trainingMax:lift.trainingMax,label:'Nov cikel'};
    restartCycleV22(reference,b,result);
    lift.oneRm=result.oneRm;lift.trainingMax=result.trainingMax;
    label=result.label;
  }
  lift.block=b;
  lift.nextWorkoutId=program.workouts[0].id;
  const entry={at,manualPhase:true,sessionId:'phase_'+at,liftId:lift.id,programId:lift.programId,workoutId:old.workout.id,workoutIndex:old.index,nextBefore:previous.nextWorkoutId,
    oneRmBefore:previous.oneRm,oneRmAfter:lift.oneRm,tmBefore:previous.trainingMax,tmAfter:lift.trainingMax,label,amrap:[],cycleCompleted:false,blockBefore:before,blockAfter:b};
  state.log=(state.log||[]).concat(entry).slice(-3000);
  state.history=(state.history||[]).concat({liftId:lift.id,at,workoutName:from,programName:program.name,outcome:label,sets:[]}).slice(-3000);
  if(lift.oneRm!==previous.oneRm||lift.trainingMax!==previous.trainingMax)
    lift.maxLog=(lift.maxLog||[]).concat({at,oneRm:lift.oneRm,trainingMax:lift.trainingMax,note:label}).slice(-500);
  return label;
}

function advanceBlockV21(lift,program,result,state=null,finishing=null){
  const b=blockForV21(lift);if(!b)return;
  if(b.done!==null){
    const total=b.perWeek*b.weeks;
    b.done++;
    result.label='Baza · opravljeno '+b.done+'/'+total;
    if(b.done>=total){
      result.label+=' · nov začetek '+(program.id==='plus50'?'+50':'5/3/1');
      restartCycleV22(lift,b,result);
    }
  }else if(result.cycleCompleted){
    if(program.id==='w531')b.cycles++;
    if(program.id==='plus50'||b.cycles===3){
      if(b.enabled){
        if(program.id==='plus50'){
          result.oneRm=cycleReferenceV22(lift,state,finishing);
          result.label='Osnova za bazo '+String(result.oneRm).replace('.',',')+' kg';
        }
        b.done=0;b.peakRm=result.oneRm;b.peakChecked=true;
        const word=b.weeks===1?'teden':b.weeks===2?'tedna':b.weeks<=4?'tedni':'tednov';
        result.label+=(program.id==='w531'?' · 3/3 cikli':'')+' · '+b.weeks+' '+word+' baze';
      }else{
        result.label=program.id==='plus50'?'Nov cikel brez baze':result.label+' · baza izklopljena';
        restartCycleV22(lift,b,result,state,finishing);
      }
    }else result.label+=' · opravljenih '+b.cycles+'/3 ciklov';
  }
  lift.block=b;
}
// Nearest load within the prescribed range. A coarse plate set can leave no valid load.
function baseWeightV21(lift,pct,plates){
  const rm=lift.oneRm;
  if(!(rm>0))return null;
  const nearest=p50RoundAvailableV42(rm*pct/100,lift,plates);
  const low=Math.ceil(rm*70-1e-6),high=Math.floor(rm*80+1e-6);
  if(Math.round(nearest*100)>=low&&Math.round(nearest*100)<=high)return nearest;
  const start=Math.round((lift.loadMode==='barbell'?lift.barWeight:0)*100);
  if(start>high)return null;
  const factor=lift.loadMode==='bodyweight'?1:2;
  const coins=[...new Set((plates?.length?plates:[1.25,2.5,5,10,20,25]).map(x=>factor*Math.round(Number(x)*100)).filter(x=>x>0))];
  const ok=new Uint8Array(high+1);ok[start]=1;
  let best=null,dist=Infinity;
  for(let i=start;i<=high;i++){
    for(const c of coins)if(i>=c&&ok[i-c]){ok[i]=1;break;}
    if(ok[i]&&i>=low&&Math.abs(i-rm*pct)<dist){best=i/100;dist=Math.abs(i-rm*pct);}
  }
  return best;
}
function p50WorkoutV42(lift,state){
  const p=state.programs[lift.programId]||state.programs.plus50;
  const base=baseWorkoutV21(lift);
  if(base)return {...base,program:{...p,basis:'oneRm'}};
  const i=Math.max(0,p.workouts.findIndex(w=>w.id===lift.nextWorkoutId));
  return {program:p,workout:p.workouts[i],index:i,total:p.workouts.length};
}
function p50StepV42(lift,plates){const list=(plates||[]).map(Number).filter(v=>v>0).sort((a,b)=>a-b);const smallest=list[0]||1.25;return Math.max(0.1,smallest*(lift.loadMode==='bodyweight'?1:2));}
// Round a total load to one that can be built with the gym's plates (per side; bar counted for barbells).
const p50RoundMemoV42=new Map();
function p50RoundAvailableV42(value,lift,plates){
  const memo=[value,lift.loadMode,lift.barWeight,(plates||[]).join(',')].join('|');if(p50RoundMemoV42.has(memo))return p50RoundMemoV42.get(memo);if(p50RoundMemoV42.size>2000)p50RoundMemoV42.clear();
  const out=p50RoundAvailableRawV42(value,lift,plates);p50RoundMemoV42.set(memo,out);return out;
}
function p50RoundAvailableRawV42(value,lift,plates){
  const coins=[...new Set((plates&&plates.length?plates:[1.25,2.5,5,10,20,25]).map(v=>Math.round(Number(v)*100)).filter(v=>v>0))];
  const factor=lift.loadMode==='bodyweight'?1:2,base=lift.loadMode==='barbell'?lift.barWeight:0;
  const target=Math.max(0,(p50NumV42(value)-base)/factor),wanted=Math.round(target*100),max=wanted+Math.max(...coins)*2;
  const ok=new Uint8Array(max+1);ok[0]=1;for(let a=1;a<=max;a++)for(const c of coins)if(c<=a&&ok[a-c]){ok[a]=1;break;}
  let best=0,diff=Infinity;for(let i=0;i<=max;i++)if(ok[i]){const d=Math.abs(i-wanted);if(d<diff||(d===diff&&i<best)){best=i;diff=d;}}
  return Math.max(0,Math.round((base+factor*best/100)*100)/100);
}
// The sets a linked roster exercise should do now: [{kg,reps,repsText,type,pct}] plus context.
function p50PlanV42(item,state=p50GetV42(),plates=(typeof getGym==='function'?getGym().plates:null)){
  const lift=p50LiftOfV42(item,state);if(!lift)return null;
  const {program,workout,index,total,base}=p50WorkoutV42(lift,state),basis=program.basis==='trainingMax'?lift.trainingMax:lift.oneRm;
  const baseKg=base?baseWeightV21(lift,base.pct,plates):null;
  const sets=workout.sets.map(s=>{const lead=String(s.reps).match(/^\d+/);return {kg:base?(baseKg??''):p50RoundAvailableV42(basis*s.pct/100,lift,plates),reps:s.type==='test'?'':lead?lead[0]:'',repsText:s.reps,type:s.type,pct:s.pct};});
  return {lift,program,workout,index,total,basis,sets,base};
}
function p50DeltaV42(reps,increment){if(reps<=1)return -increment;if(reps>=7)return 2*increment;return reps>=5?increment:0;}
function p50E1rmV42(weight,reps){const r=Math.min(12,p50NumV42(reps));if(r<=0)return null;return r===1?p50NumV42(weight):p50NumV42(weight)*(1+r/30);}
// New 1RM / TM after doing `workout` with the given done rows (index = set index of the plan).
function p50ProgressionV42(lift,program,index,rows,state,plates){
  const workout=program.workouts[index],step=p50StepV42(lift,plates),isLast=index===program.workouts.length-1;
  let oneRm=lift.oneRm,tm=lift.trainingMax,label='Brez spremembe maxa';const amrap=[];
  workout.sets.forEach((s,i)=>{const r=rows[i];if(s.type==='test'&&r&&r.done)amrap.push({weight:p50NumV42(r.kg),reps:Math.round(p50NumV42(r.reps)),min:(String(s.reps).match(/^\d+/)||[null])[0]==null?null:Number(String(s.reps).match(/^\d+/)[0])});});
  if(program.kind==='plus50'){const t=workout.sets.findIndex(s=>s.type==='test');if(t>=0){if(rows[t]&&rows[t].done){const d=p50DeltaV42(Math.round(p50NumV42(rows[t].reps)),lift.increment);oneRm=Math.max(0,p50RoundLoadV42(oneRm+d,step));label=d?`1RM ${d>0?'+':'−'}${String(Math.abs(d)).replace('.',',')} kg`:'1RM ostane enak';}else label='Test serija ni opravljena · 1RM ostane enak';}}
  if(program.kind==='linear5'&&isLast){const ok=workout.sets.every((s,i)=>rows[i]&&rows[i].done&&p50NumV42(rows[i].reps)>=Number((String(s.reps).match(/^\d+/)||['0'])[0]));if(ok){oneRm=p50RoundLoadV42(oneRm+lift.increment,step);label=`Uspešen cikel · 1RM +${String(lift.increment).replace('.',',')} kg`;}else label='Cikel se ponovi · 1RM ostane enak';}
  if(program.kind==='w531'){
    const earlier=[];const entries=(state.log||[]).filter(e=>e.liftId===lift.id&&e.programId===program.id);for(let i=entries.length-1;i>=0;i--){if(entries[i].cycleCompleted||entries[i].manualPhase)break;earlier.unshift(...(entries[i].amrap||[]));}
    const all=earlier.concat(amrap),missed=all.some(a=>a.min!=null&&a.reps<a.min),est=all.map(a=>p50E1rmV42(a.weight,a.reps)).filter(v=>v!=null),best=est.length?Math.max(...est):null;
    const d=lift.category==='lower'?Math.max(lift.increment,5):lift.increment;let next=lift.trainingMax,text;
    if(missed){next=p50RoundLoadV42(lift.trainingMax*0.9,step);text='Pod minimumom · TM −10 %';}
    else if(best!=null&&lift.trainingMax+d<0.8*best){next=Math.max(p50RoundLoadV42(lift.trainingMax+2*d,step),p50RoundLoadV42(Math.min(0.9*best,lift.trainingMax*1.15),step));text=`Prelahko · TM ${lift.trainingMax} → ${next} kg`;}
    else{next=p50RoundLoadV42(lift.trainingMax+d,step);text=`Nov cikel · TM +${String(d).replace('.',',')} kg`;}
    if(isLast){tm=next;label=text;}else label=`Odločitev po ${program.workouts.length}. tednu`;
  }
  return {oneRm,trainingMax:tm,label,amrap,cycleCompleted:isLast};
}
// After a finished workout: every linked exercise with at least one done set moves its lift
// one workout on. Idempotent per (session, lift). Returns the change list for the summary.
function p50ApplySessionV42(record,dayLists=getDayLists(),plates=(typeof getGym==='function'?getGym().plates:null)){
  const state=p50CloneV42();if(!state||!record||!Array.isArray(record.exercises))return {state:null,changes:[]};
  const roster=(dayLists&&dayLists[record.dayIdx])||[],changes=[],seen=new Set();
  for(const ex of record.exercises){
    const item=roster.find(it=>it&&it.id&&it.id===ex.rosterId);const lift=p50LiftOfV42(item,state);if(!lift||seen.has(lift.id))continue;
    const done=(ex.sets||[]).filter(s=>s&&s.done&&!s.warm&&!s.failed&&s.type!=='failed'&&s.type!=='warmup');if(!done.length)continue;
    if(typeof p50IsSkippedV45==='function'&&p50IsSkippedV45(ex.key)){const w=p50WorkoutV42(lift,state);changes.push({name:ex.name,lift:lift.name,from:`${w.workout.name} (${w.index+1}/${w.total})`,to:w.workout.name,label:'Danes brez programa · program ostane',skipped:true});continue;}
    if((state.log||[]).some(e=>e.sessionId===record.id&&e.liftId===lift.id))continue;
    seen.add(lift.id);
    const {index,workout,total,base}=p50WorkoutV42(lift,state);
    const program=state.programs[lift.programId];
    const rows=(ex.sets||[]).filter(s=>s&&!s.warm&&s.type!=='warmup').map(s=>({kg:s.kg,reps:s.reps,done:!!s.done}));
    const from=`${workout.name} (${index+1}/${total})`;
    // Do not count a partial final peak, transition week or base workout as complete.
    const transition=blockForV21(lift)?.enabled&&index===total-1;
    if((base||transition)&&done.length<workout.sets.length){
      changes.push({name:ex.name,lift:lift.name,from,to:workout.name,label:`${done.length}/${workout.sets.length} serij · ponovi vadbo`,skipped:true});
      continue;
    }
    const before=blockForV21(lift);
    const r=base?{oneRm:lift.oneRm,trainingMax:lift.trainingMax,label:'',amrap:[],cycleCompleted:false}:p50ProgressionV42(lift,program,index,rows,state,plates);
    const entry={at:Date.now(),sessionId:record.id,liftId:lift.id,programId:program.id,workoutId:workout.id,workoutIndex:index,oneRmBefore:lift.oneRm,tmBefore:lift.trainingMax,amrap:r.amrap,cycleCompleted:r.cycleCompleted,blockBefore:before,nextBefore:lift.nextWorkoutId};
    const actual=(ex.sets||[]).filter(s=>s&&!s.warm&&s.type!=='warmup').map((s,planIndex)=>({
      planIndex,kg:p50NumV42(String(s.kg??'').replace(',','.')),reps:Math.round(p50NumV42(s.reps)),
      done:!!s.done,failed:!!s.failed||s.type==='failed',drop:!!s.drop||s.type==='drop',
      type:s.type==='negative'?'negative':workout.sets[planIndex]?.type||'normal'
    })).filter(s=>s.done&&!s.failed);
    advanceBlockV21(lift,program,r,state,actual);
    entry.oneRmAfter=r.oneRm;entry.tmAfter=r.trainingMax;
    lift.oneRm=r.oneRm;lift.trainingMax=r.trainingMax;
    lift.nextWorkoutId=program.workouts[base?0:(index+1)%program.workouts.length].id;
    const upcoming=p50WorkoutV42(lift,state);
    entry.label=r.label;
    entry.blockAfter=blockForV21(lift);
    state.log=(state.log||[]).concat(entry).slice(-3000);
    const phase=base?`Baza · ${index+1}/${total}`:program.id==='w531'?`Cikel ${before.cycles+1} · ${workout.name}`:workout.name;
    state.history=(state.history||[]).concat({liftId:lift.id,at:entry.at,workoutName:phase,programId:program.id,programName:program.name,outcome:r.label,sets:actual}).slice(-3000);
    if(r.oneRm!==entry.oneRmBefore||r.trainingMax!==entry.tmBefore)lift.maxLog=(lift.maxLog||[]).concat({at:entry.at,oneRm:r.oneRm,trainingMax:r.trainingMax,note:r.label}).slice(-500);
    changes.push({name:ex.name,lift:lift.name,from,to:upcoming.workout.name+(upcoming.base?` (${upcoming.index+1}/${upcoming.total})`:''),label:r.label,oneRmBefore:entry.oneRmBefore,oneRmAfter:r.oneRm});
  }
  return {state,changes};
}
// Save the session, next prescription and cleared one-day skips in the same transaction.
// The automatic post-workout backup must already include this progress.
function stageProgramV21(record,updates){
  const result=p50ApplySessionV42(record);
  if(result.state&&result.changes.some(c=>!c.skipped))updates.set(P50_KEY,JSON.stringify(result.state));
  const skips=p50SkipMapV45(),keys=(record.exercises||[]).map(x=>x.key).filter(k=>skips[k]);
  if(keys.length){keys.forEach(k=>delete skips[k]);updates.set(P50_SKIP_KEY,JSON.stringify(skips));}
  if(result.changes.length){
    record.programChanges=result.changes;
    // A one-workout adjustment cannot change the size of the next linked plan.
    if(typeof getSetCounts==='function'){
      const counts=getSetCounts(),linked=getDayLists()?.[record.dayIdx]||[];
      let changed=false;
      for(const ex of record.exercises){
        if(!counts[ex.key]||!linked.some(it=>it?.id===ex.rosterId&&it.p50))continue;
        if(!ex.sets?.some(r=>r?.done&&!r.warm&&r.type!=='warmup'))continue;
        delete counts[ex.key];changed=true;
      }
      if(changed)updates.set(LS.setcounts,JSON.stringify(counts));
    }
  }
}
// Undo the latest progression of a lift (restores 1RM, TM and its next workout).
function p50UndoLastV42(state,liftId){
  const lift=state&&state.lifts[liftId];if(!lift)throw new Error('Vaje ni v Program +50.');
  const i=(state.log||[]).map(e=>e.liftId).lastIndexOf(liftId);if(i<0)throw new Error('Za to vajo ni zabeleženega napredka.');
  const e=state.log[i];
  if(e.programId!==lift.programId)throw Error('Zadnji zapis pripada drugemu programu.');
  lift.oneRm=e.oneRmBefore;lift.trainingMax=e.tmBefore;lift.nextWorkoutId=e.nextBefore||e.workoutId;
  if(e.blockBefore)lift.block=normalizeBlockV21(e.programId,e.blockBefore);
  else if(lift.block&&e.programId==='w531'&&e.cycleCompleted)lift.block.cycles=(lift.block.cycles+2)%3;
  const last=lift.maxLog?.at(-1);
  if(last&&last.at===e.at&&last.note===e.label)lift.maxLog.pop();
  state.log=state.log.slice(0,i).concat(state.log.slice(i+1));
  const h=(state.history||[]).map(x=>x.liftId+'|'+x.at).lastIndexOf(liftId+'|'+e.at);if(h>=0)state.history=state.history.slice(0,h).concat(state.history.slice(h+1));
  return e;
}
// --- 1.8.3: "Danes brez Program +50" (per workout instance) and load details ---
// wt_p50_skip_v1 = {setKey:true}: that exercise in that workout runs without the
// prescription and does not move its lift. Cleared for a workout once it is finished.
const P50_SKIP_KEY='wt_p50_skip_v1';
function p50SkipMapV45(){try{const m=JSON.parse(localStorage.getItem(P50_SKIP_KEY)||'{}');return m&&typeof m==='object'&&!Array.isArray(m)?m:{};}catch(e){return {};}}
function p50IsSkippedV45(key){return !!(key&&p50SkipMapV45()[key]);}
// Plates for one side (or the belt) of a total load: {used:[kg...], missing}; null below the bar.
function p50PlatesV45(total,lift,plates){
  const factor=lift.loadMode==='bodyweight'?1:2,base=lift.loadMode==='barbell'?lift.barWeight:0;
  if(!(p50NumV42(total)>=base))return null;
  const coins=[...new Set((plates&&plates.length?plates:[1.25,2.5,5,10,20,25]).map(v=>Math.round(Number(v)*100)).filter(v=>v>0))].sort((a,b)=>b-a);
  const want=Math.round((p50NumV42(total)-base)/factor*100),inf=1e9,min=new Array(want+1).fill(inf),last=new Array(want+1).fill(0);min[0]=0;
  for(let a=1;a<=want;a++)for(const c of coins)if(c<=a&&min[a-c]+1<min[a]){min[a]=min[a-c]+1;last[a]=c;}
  let n=want;while(n>0&&min[n]===inf)n--;const used=[];for(let x=n;x>0;){const c=last[x];if(!c)break;used.push(c/100);x-=c;}
  return {used,side:(want/100),missing:Math.max(0,(want-n)/100)};
}
function p50PlateTextV45(total,lift,plates){
  const p=p50PlatesV45(total,lift,plates),f=v=>String(v).replace('.',',');
  if(!p)return 'pod težo droga';
  if(!p.used.length)return lift.loadMode==='machine'?'brez kolutov':lift.loadMode==='bodyweight'?'brez dodatne teže':'samo drog';
  const counts={};p.used.forEach(v=>{counts[v]=(counts[v]||0)+1;});
  return Object.entries(counts).sort((a,b)=>Number(b[0])-Number(a[0])).map(([v,c])=>(c>1?c+'×':'')+f(v)).join(' + ')+(p.missing>0.01?` (+ ${f(p.missing)} manjka)`:'');
}
// Warm-up sets before the first work set, as in Program +50.
function p50WarmupsV45(lift,firstKg,plates){
  const step=p50StepV42(lift,plates),out=[],first=p50NumV42(firstKg);
  const round=v=>p50RoundAvailableV42(v,lift,plates);
  if(lift.loadMode==='bodyweight'){[[0,8],[round(first*0.5),5],[round(first*0.7),3],[round(first*0.85),1]].forEach(([w,reps])=>{const kg=Math.min(w,Math.max(0,first-step));if(kg>=0&&!out.some(a=>a.kg===kg))out.push({kg,reps});});return out;}
  if(lift.loadMode==='machine'){if(first<=step*2)return out;[[0.4,8],[0.6,5],[0.8,3]].forEach(([f,reps])=>{const kg=round(first*f);if(kg>0&&kg<first&&!out.some(a=>a.kg===kg))out.push({kg,reps});});return out;}
  if(first<=lift.barWeight)return out;
  [[lift.barWeight,8],[round(first*0.5),5],[round(first*0.7),3],[round(first*0.85),1]].forEach(([w,reps])=>{const kg=Math.min(w,first-step);if(kg>=lift.barWeight&&!out.some(a=>a.kg===kg))out.push({kg,reps});});
  return out;
}
