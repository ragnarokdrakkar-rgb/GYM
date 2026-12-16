/* Approved Compact Gym v3 screen structure connected to the original stores.
   The preview's demo script is NOT imported. No sample sessions or migrations. */
function compactStatusV27(progress){return progress.total>0&&progress.done>=progress.total?'done':progress.done>0?'partial':'pending';}
// Workout completion and set completion are distinct: a saved, explicitly
// finished workout remains done even if its plan is later edited or repeated.
function compactDayProgressV28({cycle,week,dayIndex,entries,sets,records,activeContext}){
  let done=0,total=0;
  for(const entry of entries){
    const target=Math.max(1,Number(entry.target)||1);
    total+=target;done+=(sets[entry.key]||[]).filter(s=>s?.type!=='warmup'&&s?.warm!==true).slice(0,target).filter(s=>s?.done===true).length;
  }
  const matches=s=>s&&Number(s.cycle)===cycle&&Number(s.weekIdx??(Number(s.weekNum)-1))===week&&Number(s.dayIdx)===dayIndex;
  const hasWork=s=>Array.isArray(s.exercises)&&s.exercises.length
    ?s.exercises.some(e=>(e.sets||[]).some(r=>r?.done===true&&!r.warm&&r.type!=='warmup'))
    :Number(s.totals?.doneSets??s.setCount??0)>0;
  const finished=records.filter(s=>matches(s)&&hasWork(s)).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.startTime||'').localeCompare(String(a.startTime||'')));
  const active=!!matches(activeContext),completed=total>0&&(finished.length>0||done>=total);
  const status=active?'active':completed?'done':done>0?'partial':'pending';
  return {dayIndex,done,total,completed,status,active,recordCount:finished.length,date:finished[0]?.date||''};
}
function compactWeekProgressV28(days){
  const done=days.filter(d=>d.completed).length,partial=days.filter(d=>!d.completed&&(d.status==='partial'||d.status==='active')).length;
  return {done,total:days.length,partial,status:days.length&&done===days.length?'done':done||partial?'partial':'pending'};
}
function compactNextDayV28(days){
  return days.find(d=>d.total>0&&!d.completed&&(d.status==='partial'||d.status==='active'))||days.find(d=>d.total>0&&!d.completed)||null;
}
function compactCommitPlanV27(key,target,expected,action,name){
  const all=getSets(),counts=getSetCounts();
  if(JSON.stringify(all[key]||[])!==expected)throw Error('Serije so se spremenile. Ponovno odpri vajo.');
  const result=compactPlanChangeV26(all[key],target,action),before={rows:all[key],count:counts[key]};
  all[key]=result.rows.map(s=>({...s,exName:s.exName||name,exerciseId:s.exerciseId||exStableId(name)}));
  counts[key]=(Number(counts[key])||0)+result.target-target;
  commitStorageBatch([[LS.sets,JSON.stringify(all)],[LS.setcounts,JSON.stringify(counts)],['wt_plan_undo_v26',JSON.stringify({key,before,after:{rows:all[key],count:counts[key]}})]]);
  return result;
}
function compactWeeklyWeightV27(entries){
  if(!entries.length)return null;
  const end=Date.parse(entries.at(-1)[0]+'T12:00:00Z');
  for(const days of [21,35]){
    const points=entries.filter(([d])=>end-Date.parse(d+'T12:00:00Z')<=days*86400000).map(([d,v])=>({x:(Date.parse(d+'T12:00:00Z')-end)/86400000,y:Number(v)}));
    if(points.length<3||-points[0].x<7)continue;
    const n=points.length,sx=points.reduce((v,p)=>v+p.x,0),sy=points.reduce((v,p)=>v+p.y,0),sxy=points.reduce((v,p)=>v+p.x*p.y,0),sxx=points.reduce((v,p)=>v+p.x*p.x,0),den=n*sxx-sx*sx;
    if(den>0)return (n*sxy-sx*sy)/den*7;
  }return null;
}
// Step 5: guideline ranges (kg/week) used only to describe the current trend
// in words — never to change anything automatically. Values are informational.
const WEIGHT_GUIDELINES_V30={bulk:{min:0.25,max:0.5},cut:{min:-0.75,max:-0.25}};
function weightVerdictV30(phaseType,weeklyKgOrNull){
  const type=phaseType==='cut'?'cut':'bulk',label=type==='bulk'?'Bulk':'Cut';
  if(weeklyKgOrNull===null||weeklyKgOrNull===undefined||!Number.isFinite(weeklyKgOrNull))
    return {tone:'neutral',text:`Za trend faze ${label} potrebujemo vsaj 3 meritve v tej fazi, ki pokrivajo 7 dni, ali nastavljen datum začetka faze v Nastavitvah.`};
  const g=WEIGHT_GUIDELINES_V30[type],
    fmtSl=n=>Math.abs(n).toLocaleString('sl-SI',{maximumFractionDigits:2}),
    rate=fmtSl(weeklyKgOrNull),lo=fmtSl(Math.min(Math.abs(g.min),Math.abs(g.max))),hi=fmtSl(Math.max(Math.abs(g.min),Math.abs(g.max))),
    goal=`Cilj za ${label} je ${lo}–${hi} kg na teden`;
  // The verb follows the measured direction, never the phase: a bulk can lose
  // weight and a cut can gain it, and that is the first thing to say.
  const rounded=Number(weeklyKgOrNull.toFixed(2)),dir=rounded>0?'raste':rounded<0?'pada':'',wanted=type==='bulk'?'raste':'pada';
  if(!dir)return {tone:'warn',text:`Teža miruje. ${goal}: ${type==='bulk'?'ne raste':'ne pada'}.`};
  const trend=`Teža ${dir} za približno ${rate} kg na teden.`;
  if(dir!==wanted)return {tone:'warn',text:`${trend} ${goal}: ${type==='bulk'?'pada namesto da bi rasla':'raste namesto da bi padala'}.`};
  const belowMin=weeklyKgOrNull<g.min,aboveMax=weeklyKgOrNull>g.max;
  if(!belowMin&&!aboveMax)return {tone:'ok',text:`${trend} ${goal}: v cilju.`};
  const slower=type==='bulk'?belowMin:aboveMax;
  return {tone:'warn',text:`${trend} ${goal}: ${dir} ${slower?'počasneje':'hitreje'} od cilja.`};
}
// === PR audit (Settings → Napredno → Preveri rekorde) ===
// Resolves a wt_p6 key ("pr"+dayIdx+exIdx) to the exercise name currently at
// that program slot, by generating candidate keys instead of parsing the
// (ambiguous, multi-digit) suffix — mirrors how checkPR() builds the same key.
function prSlotNameResolver(prog){
  const days=(prog&&prog.days)||[];
  return key=>{
    for(let di=0;di<days.length;di++){
      const ex=(days[di]&&days[di].ex)||[];
      for(let ei=0;ei<ex.length;ei++)if(`pr${di}${ei}`===key)return ex[ei].n||null;
    }
    return null;
  };
}
// Pure aggregation: the best (highest e1RM) done working set per exercise name,
// and the best kg per rep count per name, across every history source passed
// in. Planned (done:false) and warm-up (type:'warmup'/warm:true) rows are
// never considered. Passing the same set twice (e.g. it exists both in a
// locked session snapshot and in live wt_s6) is harmless — this only keeps
// maxima, so a duplicate can never win over, or lose to, the true best.
function prAuditBestRowsV33(sessionExercises,setsByKey,resolveSlotName){
  const best=new Map(),repBest=new Map();
  const isDoneWork=s=>!!s&&s.done===true&&s.type!=='warmup'&&s.warm!==true;
  const consider=(name,kgRaw,repsRaw)=>{
    if(!name)return;
    const kg=parseFloat(kgRaw),reps=parseInt(repsRaw,10);
    if(!(kg>0)||!(reps>0))return;
    const e1=kg*(1+reps/30),cur=best.get(name);
    if(!cur||e1>cur.e1)best.set(name,{kg,reps,e1});
    const rb=repBest.get(name)||{};
    if(!(rb[reps]>=kg))rb[reps]=kg;
    repBest.set(name,rb);
  };
  (sessionExercises||[]).forEach(ex=>(ex.sets||[]).filter(isDoneWork).forEach(s=>consider(ex.name,s.kg,s.reps)));
  Object.entries(setsByKey||{}).forEach(([key,rows])=>(rows||[]).filter(isDoneWork).forEach(s=>consider(s.exName||resolveSlotName(key),s.kg,s.reps)));
  return {best,repBest};
}
// Pure diff: compares the stored wt_p6/wt_rep_prs records against the
// recomputed history-only best values. Only actual differences are returned;
// a record with no supporting history at all is flagged separately
// (noHistory:true) rather than silently "corrected" to zero.
function compactPrAuditV33(prMap,repPrMap,nameForPrSlot,best,repBest){
  const slotDiffs=[];
  Object.entries(prMap||{}).forEach(([key,value])=>{
    if(!/^pr\d+$/.test(key))return;
    const isObj=value&&typeof value==='object',storedKg=Number(isObj?value.kg:value)||0;
    if(!(storedKg>0))return;
    const storedReps=isObj&&value.reps!=null?Number(value.reps):null;
    const name=(isObj&&value.exName)||nameForPrSlot(key)||null;
    const hist=name?best.get(name):null;
    if(!hist){slotDiffs.push({key,name,storedKg,storedReps,historyKg:null,historyReps:null,noHistory:true});return;}
    if(hist.kg!==storedKg||(storedReps!=null&&hist.reps!==storedReps))
      slotDiffs.push({key,name,storedKg,storedReps,historyKg:hist.kg,historyReps:hist.reps,noHistory:false});
  });
  const repDiffs=[];
  Object.entries(repPrMap||{}).forEach(([name,byReps])=>{
    const hist=repBest.get(name)||{};
    Object.entries(byReps||{}).forEach(([reps,kg])=>{
      const storedKg=Number(kg),histKg=hist[reps]!==undefined?Number(hist[reps]):null;
      if(histKg===null){repDiffs.push({name,reps:Number(reps),storedKg,historyKg:null,noHistory:true});return;}
      if(histKg!==storedKg)repDiffs.push({name,reps:Number(reps),storedKg,historyKg:histKg,noHistory:false});
    });
  });
  return {slotDiffs,repDiffs};
}
// Moves the selected point in the strength chart to the previous/next session
// in the (date-sorted) series, clamped at the ends. Pure, unit-tested directly.
// Toast timing: success messages self-clear, errors stay until tapped or replaced.
function compactToastTimingV32(error){return error?null:3500;}
// Step 20 (1.7.0) — pure helpers, unit-tested.
// Last result as a suggestion for an empty current set: only a usable kg/reps pair.
function lastSuggestionV41(last){if(!last||String(last.kg??'').trim()===''||String(last.reps??'').trim()==='')return null;const kg=Number(String(last.kg).replace(',','.')),reps=Number(last.reps);return Number.isFinite(kg)&&kg>=0&&kg<=2000&&Number.isInteger(reps)&&reps>=1&&reps<=1000?{kg:String(kg),reps:String(reps)}:null;}
function withSuggestionV41(values,suggestion){if(!suggestion)return values;const blank=x=>x===undefined||x===null||String(x).trim()==='';return {...values,kg:blank(values.kg)?suggestion.kg:values.kg,reps:blank(values.reps)?suggestion.reps:values.reps};}
// Program +50 name matching (1.8.2): "Barbell Back Squat" and "Barbell squat" are the same lift
// as "Squat"; "Bulgarian Split Squat" or "Hack Squat" are not. Generic words are dropped, a few
// Slovenian/English synonyms map to one core name.
function p50CoreNameV44(name){
  let n=String(name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]+/g,' ');
  n=n.replace(/\b(barbell|bb|back|standing|flat|conventional|weighted|z utezjo|s palico)\b/g,' ').replace(/\s+/g,' ').trim();
  const syn={'mrtvi dvig':'deadlift','pocep':'squat','bench':'bench press','potisk s prsi':'bench press','military press':'overhead press','ohp':'overhead press','shoulder press':'overhead press','pull up':'pull ups','pull-up':'pull ups','pullup':'pull ups','pullups':'pull ups','zgibi':'pull ups','chin ups':'pull ups','dips':'triceps dips','dip':'triceps dips','incline bench':'incline bench press','incline press':'incline bench press'};
  return syn[n]||n;
}
// The lift a roster exercise most likely is (exact core-name match), or null.
function p50MatchLiftV44(exName,state){
  if(!state||!state.lifts)return null;const core=p50CoreNameV44(exName);if(!core)return null;
  return Object.values(state.lifts).find(l=>p50CoreNameV44(l.name)===core)||null;
}
// 1.8.6: how this workout of a linked exercise differs from its Program +50 prescription:
// extra/removed sets ("+ Serija" / "− Zadnja serija") and sets planned by hand with other values.
function p50DeviationV47(planSets,rows,extra){
  const dev={extra:Math.trunc(Number(extra))||0,changed:[]};
  (planSets||[]).forEach((st,i)=>{const r=(rows||[])[i];if(!r||r.done||r.manual!==true)return;const kg=String(r.kg??'').trim(),reps=String(r.reps??'').trim();
    const [lo,hi]=String(st.repsText||'').split('–').map(Number);
    const inRange=hi>=lo&&Number(reps)>=lo&&Number(reps)<=hi;
    if((kg!==''&&Number(kg)!==Number(st.kg))||(reps!==''&&st.reps!==''&&!inRange&&Number(reps)!==Number(st.reps)))dev.changed.push(i);});
  dev.any=dev.extra!==0||dev.changed.length>0;return dev;
}
// Pasted Program +50 backup text: tolerant of a BOM, whitespace and text around the JSON object.
function p50ParsePastedV43(text){
  const raw=String(text||'').replace(/^\uFEFF/,'').trim();if(!raw)throw new Error('Prilepi besedilo varnostne kopije.');
  const a=raw.indexOf('{'),b=raw.lastIndexOf('}');if(a<0||b<a)throw new Error('Besedilo ni JSON. V Program +50 uporabi Več → Podatki → Kopiraj JSON → Kopiraj vse.');
  try{return JSON.parse(raw.slice(a,b+1));}catch(e){throw new Error('Besedilo ni celoten JSON (morda je odrezano). V Program +50 tapni »Kopiraj vse« in prilepi znova.');}
}
// Horizontal swipe in Focus: 1 = next exercise (swipe left), -1 = previous, 0 = not a swipe.
function compactSwipeDirV41(dx,dy,ms){if(!(ms<=700)||Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.5)return 0;return dx<0?1:-1;}
// Colour themes of the compact UI; id is stored as V6 settings.uiTheme (part of every backup).
const UI_THEMES_V41=[{id:'rdeca',name:'Rdeča',caption:'Temna z rdečimi poudarki'},{id:'grafit',name:'Grafit',caption:'Oranžna na grafitni podlagi (privzeto)'},{id:'modra',name:'Modra',caption:'Temno modra s turkiznimi poudarki'},{id:'svetla',name:'Svetla',caption:'Svetla podlaga, za zunaj in močno svetlobo'}];
function uiThemeIdV41(settings){const id=settings&&settings.uiTheme;return UI_THEMES_V41.some(t=>t.id===id)?id:'rdeca';}
// Summary of a finished workout: totals, comparison with the previous run of the same day, new heaviest sets.
function workoutSummaryDataV41(record,allSessions){
  const work=ex=>(ex.sets||[]).filter(st=>st&&st.done&&st.type!=='warmup');
  const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return Number.isFinite(n)?n:0;};
  const totals=r=>{let sets=0,tonnage=0;for(const ex of r?.exercises||[])for(const st of work(ex)){sets++;tonnage+=num(st.kg)*num(st.reps);}return {sets,tonnage:Math.round(tonnage)};};
  const name=ex=>String(ex.name||ex.originalName||'').trim().toLowerCase();
  const others=(allSessions||[]).filter(x=>x&&x.id!==record.id);
  const prev=others.find(x=>x.dayIdx===record.dayIdx&&(x.dayName||'')===(record.dayName||''))||null;
  const best=new Map();for(const x of others)for(const ex of x.exercises||[])for(const st of work(ex)){const k=name(ex),kg=num(st.kg);if(num(st.reps)>=1&&kg>(best.get(k)||0))best.set(k,kg);}
  const records=[];for(const ex of record.exercises||[]){const top=Math.max(0,...work(ex).filter(st=>num(st.reps)>=1).map(st=>num(st.kg)));const before=best.get(name(ex))||0;if(top>0&&before>0&&top>before)records.push({name:ex.name,kg:top,prev:before});}
  const now=totals(record),then=prev?totals(prev):null;
  return {durationMin:Number(record.durationMin)||0,sets:now.sets,tonnage:now.tonnage,exercises:(record.exercises||[]).filter(ex=>work(ex).length).length,prev:prev?{date:prev.date,dayName:prev.dayName,sets:then.sets,tonnage:then.tonnage,dSets:now.sets-then.sets,dTonnage:now.tonnage-then.tonnage}:null,records};
}
// Quick ± buttons on the current set: kg moves by the kg step (default 2,5),
// reps by the reps step; an empty field starts from 0. Pure, unit-tested.
function compactStepValueV34(raw,dir,step,field){
  const text=String(raw??'').trim().replace(',','.'),current=Number(text),base=text!==''&&Number.isFinite(current)?current:0;
  const size=Number(step)>0?Number(step):field==='kg'?2.5:1,next=base+Math.sign(Number(dir)||0)*size;
  return field==='kg'?String(Math.max(0,Math.min(2000,Math.round(next*1000)/1000))):String(Math.max(1,Math.min(1000,Math.round(next))));
}
// A hidden-this-week exercise keeps its stored sets; it may only be removed
// from today's workout while none of its sets is confirmed (else the finished
// workout would silently lose them).
function compactCanRemoveExerciseV34(rows){return !(rows||[]).some(r=>r?.done===true);}
function compactStrengthNavV30(series,currentSi,dir){
  const idx=(series||[]).findIndex(p=>p.si===currentSi);
  if(idx<0)return currentSi;
  const next=idx+(dir==='next'?1:-1);
  if(next<0||next>=series.length)return currentSi;
  return series[next].si;
}
// Muscle groups for picking an exercise. `db` = the EXERCISE_DB `m` values that
// belong to the group (the built-in DB is in English); order = how they are shown.
const MUSCLE_GROUPS_V36=[
  {id:'chest',name:'Prsa',db:['Chest']},
  {id:'back',name:'Hrbet',db:['Back','Traps']},
  {id:'shoulders',name:'Ramena',db:['Shoulders','Front Delt','Rear Delt']},
  {id:'biceps',name:'Biceps',db:['Biceps']},
  {id:'triceps',name:'Triceps',db:['Triceps']},
  {id:'quads',name:'Stegna (kvadricepsi)',db:['Quads']},
  {id:'hams',name:'Zadnje stegenske',db:['Hamstrings']},
  {id:'glutes',name:'Zadnjica',db:['Glutes']},
  {id:'calves',name:'Meča',db:['Calves']},
  {id:'core',name:'Trebuh',db:['Core']},
  {id:'forearms',name:'Podlakti',db:['Forearms']},
  {id:'other',name:'Celo telo / drugo',db:['Full Body']}
];
function muscleGroupsV36(){return MUSCLE_GROUPS_V36;}
function muscleGroupOfV36(dbMuscle){const g=MUSCLE_GROUPS_V36.find(x=>x.db.includes(dbMuscle));return g?g.id:'other';}
// Exercises of one group: built-in ones by their `m`, custom ones by a stored
// `group` (or `m`), unknown ones under 'other'. Sorted by name.
function exercisesOfGroupV36(groupId,db,custom){
  const rows=[];
  (db||[]).forEach(e=>{if(muscleGroupOfV36(e.m)===groupId)rows.push({n:e.n,custom:false});});
  (custom||[]).forEach(e=>{const g=e.group||(e.m?muscleGroupOfV36(e.m):'other');if(g===groupId&&!rows.some(x=>x.n===e.n))rows.push({n:e.n,custom:true});});
  return rows.sort((a,b)=>a.n.localeCompare(b.n,'sl'));
}
// Step 15: the clickable body ("možiček"). Two pictogram figures, front and
// back, drawn in a 100×192 box each. Every muscle region is one <path> with
// both sides in it, tagged data-muscle=<MUSCLE_GROUPS_V36 id>, so the picker
// wires it exactly like a grid button. 'other' (whole body) stays on the grid.
function muscleBodySvgV37(){
  const W=100,poly=pts=>'M'+pts.map(p=>p.join(' ')).join('L')+'Z',mirror=pts=>pts.map(([x,y])=>[W-x,y]);
  const both=pts=>poly(pts)+poly(mirror(pts));
  const silhouette=[
    '<circle cx="50" cy="14" r="12"/>','<rect x="44" y="25" width="12" height="9"/>',
    `<path d="${poly([[22,33],[78,33],[74,96],[72,114],[28,114],[26,96]])}"/>`,
    `<path d="${both([[22,33],[10,39],[5,86],[15,87],[21,52]])}"/>`,
    `<path d="${both([[5,86],[15,87],[12,124],[2,124]])}"/>`,
    '<circle cx="7" cy="131" r="6"/><circle cx="93" cy="131" r="6"/>',
    `<path d="${both([[28,114],[49,114],[47,160],[26,160]])}"/>`,
    `<path d="${both([[26,160],[47,160],[45,186],[29,186]])}"/>`,
    '<rect x="24" y="186" width="22" height="6" rx="3"/><rect x="54" y="186" width="22" height="6" rx="3"/>'
  ].map(s=>s.replace(/<(circle|rect|path) /g,'<$1 class="cg-body-s" ')).join('');
  const shoulders=both([[11,38],[22,33],[30,35],[29,45],[20,52],[12,50]]),upperArm=both([[11,52],[21,54],[18,82],[8,80]]),
    forearm=both([[7,88],[16,89],[13,120],[4,120]]),thigh=both([[30,117],[47,117],[45,156],[28,156]]),shin=both([[30,163],[45,163],[44,183],[31,183]]);
  const regions={
    front:[['shoulders',shoulders],['chest',both([[27,37],[49,37],[49,58],[40,62],[29,58]])],['biceps',upperArm],['forearms',forearm],
      ['core',poly([[36,64],[64,64],[62,100],[38,100]])],['quads',thigh],['calves',shin]],
    back:[['shoulders',shoulders],['back',poly([[27,36],[73,36],[72,60],[62,84],[38,84],[28,60]])],['triceps',upperArm],['forearms',forearm],
      ['glutes',both([[30,97],[49,99],[49,114],[34,115],[29,108]])],['hams',thigh],['calves',shin]]
  };
  const region=([id,d])=>{const name=MUSCLE_GROUPS_V36.find(g=>g.id===id).name;return `<path class="cg-body-m" data-muscle="${id}" role="button" tabindex="0" aria-label="${name}" d="${d}"><title>${name}</title></path>`;};
  const figure=(side,ox,label)=>`<g data-side="${side}" transform="translate(${ox} 0)">${silhouette}${regions[side].map(region).join('')}<text x="50" y="199">${label}</text></g>`;
  return `<div class="cg-body-wrap" data-muscle-body><svg class="cg-body" viewBox="0 0 230 202" role="group" aria-label="Telo: tapni mišico">${figure('front',8,'Spredaj')}${figure('back',122,'Zadaj')}</svg></div>`;
}
if(typeof document!=='undefined'&&document.documentElement.dataset.ui==='compact-shell')(function(){
  'use strict';
  const esc=safeHtml,fmt=n=>Number(n).toLocaleString('sl-SI',{maximumFractionDigits:2});
  const dateKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const dateLabel=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)?new Date(d+'T12:00').toLocaleDateString('sl-SI',{day:'numeric',month:'long',year:'numeric'}):'Brez datuma';
  const clock=n=>{n=Math.max(0,Math.floor(n||0));return n>=3600?`${Math.floor(n/3600)}:${String(Math.floor(n%3600/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`:`${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;};
  const paths={dumbbell:'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12',check:'m5 12 4 4L19 6',play:'m8 5 11 7-11 7Z',pause:'M8 5v14M16 5v14',x:'m6 6 12 12M6 18 18 6',left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',up:'m5 15 7-7 7 7',down:'m5 9 7 7 7-7',arrow:'M12 19V5m-6 6 6-6 6 6',timer:'M9 2h6M12 8v5l3 2M19 5l1 1',focus:'M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5',exit:'M3 8h5V3M16 3v5h5M3 16h5v5M16 21v-5h5',program:'M8 6h12M8 12h12M8 18h12M3 6h1M3 12h1M3 18h1',chart:'M3 3v18h18M6 16l5-6 4 3 5-7',settings:'M4 7h8M16 7h4M4 17h4M12 17h8M14 4v6M10 14v6',calendar:'M8 2v4M16 2v4M3 10h18M4 4h16v17H4Z',trash:'M3 6h18M9 3h6M6 6l1 15h10l1-15M10 10v7M14 10v7'};
  const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${name==='timer'?'<circle cx="12" cy="14" r="8"/>':''}<path d="${paths[name]||paths.settings}"/></svg>`;
  const button=(act,label,cls='cg-link',attrs='')=>`<button type="button" class="${cls}" data-act="${act}" ${attrs}>${label}</button>`;
  let root,main,nav,header,message,dialog,chart=null,queued=false,renderedRoute='',modalSave=null,modalCancel=null,busy=false,workoutCache=[],restActiveId='',restNotifiedId='',programWriteBusy=false;
  const state={page:'Trening',focus:false,active:'',day:0,progress:'Teža',settings:'',date:dateKey(new Date()),month:new Date().getMonth(),year:new Date().getFullYear(),session:-1,exercise:'',flagged:false,strength:'',point:-1,limit:50,query:'',weightDays:30,cycleMenu:false,openRow:''};
  const draft=new Map(),prescriptionOpen=new Set();let lastLoggedV41=null,swipeV41=null;
  const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)];
  function notify(text,error=false,action=null){
    message.textContent=text;message.setAttribute('role',error?'alert':'status');
    message.classList.toggle('cg-message-error',!!error);
    if(action&&text){const b=document.createElement('button');b.type='button';b.className='cg-message-action';b.dataset.act=action.act;b.textContent=action.label;message.append(b);}
    clearTimeout(message._timer);
    const delay=action?6000:compactToastTimingV32(error);
    if(text&&delay!=null)message._timer=setTimeout(()=>{message.textContent='';},delay);
  }
  function hapticV41(){try{const H=window.Capacitor?.Plugins?.Haptics;if(H&&typeof H.impact==='function'){Promise.resolve(H.impact({style:'MEDIUM'})).catch(()=>{});return;}if(navigator.vibrate)navigator.vibrate(25);}catch(e){}}
  function guardProgram(){if(stRun||window.v6RecoveryPending||localStorage.getItem(LS_SESS))throw Error('Najprej zaključi ali obnovi aktivni trening.');}
  function currentRows(){
    const all=getSets(),history=sessions();
    const finished=!stRun&&!window.v6RecoveryPending&&history.some(s=>sessionMatchesPlanV18(s,{cycle:getCyc().num,dayIdx:cd,weekIdx:cw}));
    return activeWorkoutEntriesV19(getCyc().num,cw,cd).map(({item,exerciseIndex,key})=>{
      const progress=exerciseProgressV20(key),saved=all[key]||[],pending=window.WTFocusPatchV10.readPending(key),name=currentExerciseName(cd,exerciseIndex,key),last=compactStrengthSeriesV26(history,compactNameV26(name)).at(-1)||null;
      const previous=last?(history[last.si]?.exercises||[]).filter(x=>compactNameV26(x.name)===compactNameV26(name)).flatMap(x=>x.sets||[]).filter(r=>r?.done&&!r.warm&&r.type!=='warmup'):[];
      return {key,item,previous,finished,ei:exerciseIndex,name,target:progress.total,done:progress.done,status:compactStatusV27(progress),rows:saved,pending,last,rest:restForEx(item.id,name,item.r||90),p50:item.p50&&!p50IsSkippedV45(key)?p50PlanV42(item):null,p50Off:item.p50&&p50IsSkippedV45(key)?p50PlanV42(item):null};
    });
  }
  function activeExercise(){return workoutCache.find(e=>e.key===state.active)||workoutCache[0];}
  // Program +50: a carried value (copied from the previous set) never hides the prescribed weight.
  function valuesForSetV42(e){const v=valuesFor(e);if(!e.p50)return v;const typed=draft.get(e.key);if(typed&&typed.index===v.index)return v;const row=e.rows[v.index]||{};return row.manual?v:{...v,kg:'',reps:''};}
  function setSuggestionV42(e,i){if(e.p50){const st=e.p50.sets[i];return st?{kg:String(st.kg),reps:String(st.reps)}:null;}return lastSuggestionV41(e.last);}
  function setTypeMarkV42(e,i){const t=e.p50?.sets[i]?.type;return t==='test'?'<i class="cg-settype test" title="Test serija: vpiši dosežene ponovitve">T</i>':t==='negative'?'<i class="cg-settype neg" title="Negativna serija">N</i>':'';}
  function valuesFor(e){const p=e.pending||{};const saved=draft.get(e.key);return saved&&saved.index===p.setIndex?saved:{index:p.setIndex,kg:p.kg??'',reps:p.reps??'',rpe:p.rpe??''};}
  // A set planned by hand (typed in advance) is marked and never overwritten
  // when the previous set is confirmed; see carryToNextSetV34.
  const manualMark=row=>row?.manual===true&&!row.done?'<i class="cg-manual-dot" aria-hidden="true"></i>':'';
  function steppers(){
    const kgStep=fmt(getKgStep()),repsStep=getRepsStep();
    return `<div class="cg-steppers"><div class="cg-stepper" role="group" aria-label="Hitro spremeni kilograme">${button('kg-step','−'+kgStep,'cg-step','data-dir="-1" aria-label="Zmanjšaj za '+kgStep+' kg"')}${button('kg-step','+'+kgStep,'cg-step','data-dir="1" aria-label="Povečaj za '+kgStep+' kg"')}</div><div class="cg-stepper" role="group" aria-label="Hitro spremeni ponovitve">${button('reps-step','−'+repsStep,'cg-step','data-dir="-1" aria-label="Zmanjšaj ponovitve za '+repsStep+'"')}${button('reps-step','+'+repsStep,'cg-step','data-dir="1" aria-label="Povečaj ponovitve za '+repsStep+'"')}</div></div>`;
  }
  function setRow(e,i,cur){
    const row=e.rows[i]||{},manual=row.manual===true&&!row.done,planNote=manual?', ročno načrtovano':'';
    const prior=e.previous?.[i];
    const previous=`<span class="wt-prev">${prior?fmt(prior.kg)+' × '+esc(prior.reps):'–'}</span>`;
    if(row.done)return `<div class="cg-setrow2 done"><span class="cg-setrow-num">${i+1}</span>${previous}${button('set-edit',fmt(row.kg),'cg-setrow-value cg-setrow-editable',`data-index="${i}" aria-label="Uredi serijo ${i+1}: ${fmt(row.kg)} kg"`)}${button('set-edit',esc(row.reps),'cg-setrow-value cg-setrow-editable',`data-index="${i}" aria-label="Uredi serijo ${i+1}: ${esc(row.reps)} ponovitev"`)}${button('set-edit',row.rpe?fmt(row.rpe):'–','cg-setrow-value cg-setrow-editable',`data-index="${i}" aria-label="Uredi RPE"`)}${button('set-undo',icon('check'),'cg-setrow-tick cg-tick-done',`data-index="${i}" aria-label="Razveljavi serijo ${i+1}"`)}</div>`;
    if(i===cur){
      const v=valuesForSetV42(e),sug=setSuggestionV42(e,i),blank=x=>x===undefined||x===null||String(x).trim()==='';
      const kgSug=sug&&blank(v.kg)?sug.kg:'',repsSug=sug&&blank(v.reps)?sug.reps:'';
      const field=(name,label,val,hint,extra)=>`<input aria-label="${label}${planNote}${hint?', predlog '+esc(hint)+' iz zadnjega treninga':''}" data-field="${name}" ${extra} value="${esc(val)}"${hint?` placeholder="${esc(hint)}" data-suggested="1"`:' required'}>`;
      return `<form data-log-form class="cg-setrow2 current${manual?' manual':''}${kgSug||repsSug?' suggested':''}"><span class="cg-setrow-num">${i+1}${manualMark(row)}${setTypeMarkV42(e,i)}</span>${previous}${field('kg','Kilogrami',v.kg,kgSug,'type="number" inputmode="decimal" min="0" max="2000" step="any"')}${field('reps','Ponovitve',v.reps,repsSug,'type="number" inputmode="numeric" min="1" max="1000" step="1"')}<button type="submit" class="cg-setrow-tick cg-tick-current" aria-label="Zabeleži serijo ${i+1}" ${busy?'disabled':''}>${icon('check')}</button>${steppers()}${e.p50?`<div class="cg-loadviz" data-loadviz aria-live="polite">${loadVizV46(e.p50.lift,blank(v.kg)?kgSug:v.kg)}</div>`:''}<label class="cg-setrow-extra cg-rpe-field"><span>RPE (neobvezno)</span><input aria-label="RPE, neobvezno, od 5 do 10" data-field="rpe" type="number" inputmode="decimal" min="5" max="10" step="0.5" placeholder="—" value="${esc(v.rpe)}"></label></form>`;
    }
    const plan=e.p50?.sets[i],hint=plan?{kg:plan.kg,reps:plan.reps||plan.repsText}:valuesFor(e);return `<div class="cg-setrow2 planned${manual?' manual':''}"><span class="cg-setrow-num">${i+1}${manualMark(row)}${setTypeMarkV42(e,i)}</span>${previous}<input type="number" inputmode="decimal" min="0" max="2000" step="any" aria-label="Serija ${i+1} kg${planNote}" data-plan-index="${i}" data-plan-field="kg" value="${esc(plan&&!row.manual?'':row.kg??'')}" placeholder="${esc(hint.kg??'')}"><input type="number" inputmode="numeric" min="1" max="1000" step="1" aria-label="Serija ${i+1} ponovitve${planNote}" data-plan-index="${i}" data-plan-field="reps" value="${esc(plan&&!row.manual?'':row.reps??'')}" placeholder="${esc(hint.reps??'')}"><span class="wt-prev">–</span><span class="cg-setrow-tick empty" aria-hidden="true"></span></div>`;
  }
  function setTable(e){
    const p=e.pending,cur=p&&!p.complete?p.setIndex:-1;
    const rows=Array.from({length:e.target},(_,i)=>setRow(e,i,cur)).join('');
    const lastRowDone=!!(e.rows[e.target-1]||{}).done,removeDisabled=e.target<=(e.p50?.base?4:1)||lastRowDone;
    const manualNote=e.rows.slice(0,e.target).some(r=>r?.manual===true&&!r.done)?`<p class="cg-manual-note"><i class="cg-manual-dot" aria-hidden="true"></i>Ročno vpisana teža ostane, ko potrdiš prejšnjo serijo.</p>`:'';
    return `<div class="cg-settable"><div class="cg-settable-head"><span>#</span><span>Prejšnjič</span><span>kg</span><span>Pon.</span><span>RPE</span><span>✓</span></div>${rows}</div>${manualNote}<div class="cg-log-footer"><div class="wt-count">${button('set-remove-last','−','cg-link',(removeDisabled?'disabled ':'')+'aria-label="Odstrani zadnjo serijo"')}${button('set-add-one','+ Serija','cg-link',(e.target>=30?'disabled ':'')+'aria-label="Dodaj serijo"')}</div>${cur>=0?button('wt-log',icon('check')+'Potrdi serijo','cg-action',busy?'disabled':''):button('wt-next','Naprej '+icon('right'),'cg-action')}</div>`;
  }
  function logger(e){
    if(e.p50&&e.finished&&e.done){
      const p=e.p50;
      const sets=p.sets.map((s,i)=>`<li><span>${i+1}</span>${s.kg===''?'—':fmt(s.kg)+' kg'} × ${esc(s.repsText)}</li>`).join('');
      return `<div class="cg-logger wt-preview"><div class="cg-section-label">Naslednja vadba</div>${state.focus?'':p50LineV42(e)}<ol>${sets}</ol>${button('session-start','Začni novo vadbo','cg-action cg-full')}<p class="cg-footnote">Prejšnja vadba je shranjena v zgodovini.</p></div>`;
    }
    const pending=e.pending&&!e.pending.complete,allDone=e.target>0&&e.done>=e.target;
    let prescription='';if(!e.p50&&e.item.progMode==='531'){const rows=get531Prescription(e.item.lift531||infer531LiftV16(e.name),cw);prescription=`<details class="cg-531" data-prescription ${prescriptionOpen.has(e.key)?'open':''}><summary>5/3/1 · načrt serij</summary>${rows?`<table>${rows.map((r,i)=>`<tr><td>${i+1}</td><td>${r.pct}%</td><td>${fmt(r.kg)} kg</td><td>× ${esc(r.reps)}</td></tr>`).join('')}</table>`:'Training max nastavi v Nastavitvah → 5/3/1.'}</details>`;}
    const sugNote=pending&&!e.p50&&lastSuggestionV41(e.last)&&!e.done?' · siva vrednost je predlog, potrdi s kljukico':'';
    return `<div class="cg-logger"><div class="cg-last">${e.last?`Zadnjič ${fmt(e.last.kg)} kg × ${esc(e.last.reps)}${e.last.rpe?' · RPE '+esc(e.last.rpe):''}${sugNote}`:'Še brez prejšnjega vnosa.'}</div>${!state.focus?p50LineV42(e)+exerciseNoteV41(e):''}${prescription}${allDone?`<p class="cg-small cg-success">✓ Vseh ${e.target} serij je zabeleženih.</p>`:''}${setTable(e)}${pending&&!e.p50&&window.WTReleasePatchV13?.plateEnabled(e.key)?'<div class="cg-plates" aria-live="polite"></div>':''}<div class="cg-rest-tools">${button('rest-settings',icon('timer')+' Počitek '+clock(e.rest))}${button('rest-start',icon('play'),'cg-icon','aria-label="Začni počitek"')}</div>${button('exercise-menu','Možnosti vaje','cg-link','aria-haspopup="dialog"')}</div>`;
  }
  function restBar(){
    const t=currentTimerV6();if(!t)return '';const left=t.paused?t.remainingSec:Math.max(0,Math.ceil((t.endTs-Date.now())/1000));if(!left)return '';
    const ex=workoutCache.find(e=>e.key===t.key),label=(ex?`Počitek · ${esc(ex.name)}`:'Počitek')+(t.paused?' · premor':'');
    return `<div class="cg-rest"><div class="cg-rest-label"><span>${label}</span>${window.WTRestNotifications?.needsAlarm?.()?button('alarm-permission','Omogoči alarm','cg-link'):''}</div><strong data-rest-clock class="cg-rest-clock">${clock(left)}</strong><div class="cg-rest-actions">${button('rest-minus','−30','cg-icon','aria-label="Skrajšaj počitek za 30 sekund"')}${button('rest-toggle',icon(t.paused?'play':'pause'),'cg-icon','aria-label="Pavziraj ali nadaljuj počitek"')}${button('rest-plus','+30','cg-icon','aria-label="Podaljšaj počitek za 30 sekund"')}${button('rest-stop',icon('x'),'cg-icon','aria-label="Zapri počitek"')}</div></div>`;
  }
  // Fires "Počitek končan." exactly once per finished rest timer. Pure/testable:
  // activeId tracks the timer we last saw running, notifiedId the one we already
  // announced. t is null once the timer is removed (by tick's own expiry or a
  // manual rest-stop, which pre-sets notifiedId to suppress the announcement).
  function restNotifyStep(t,left,activeId,notifiedId){
    const id=t?t.id:(left<=0?activeId:'');
    const nextActive=t?t.id:'';
    if(id&&left<=0&&id!==notifiedId)return {activeId:nextActive,notifiedId:id,fire:true};
    return {activeId:nextActive,notifiedId,fire:false};
  }
  function focusHeader(day,index){
    return `<div class="cg-fhead">${button('focus',icon('x'),'cg-ficon','aria-label="Izhod iz fokusa"')}<div class="cg-fhead-mid"><strong>${esc(day?.name||'Trening')}</strong><small>Cikel ${getCyc().num} · Teden ${cw+1} · vaja ${index+1}/${workoutCache.length}</small></div><div class="cg-fhead-clock"><strong data-session-clock>${duration(sessionElapsedV2()/1000)}</strong>${stRun?tool('wt-pause',activeSessionContext?.pausedAt?'Play':'Pause',activeSessionContext?.pausedAt?'Nadaljuj trening':'Začasno ustavi trening'):''}</div></div>`;
  }
  // Step 18: the strip under the header is the only exercise indicator and it is
  // tappable (jump to any exercise); the bar at the bottom keeps ‹ › and says
  // which exercise comes next. No second row of dots.
  function focusStrip(){
    return `<div class="cg-fprog" role="group" aria-label="Vaje v tem treningu">${workoutCache.map((e,i)=>{const current=e.key===state.active;return `<button type="button" class="${e.status}${current?' current':''}" data-ex="${e.key}" aria-label="${esc(`${i+1}. ${e.name}: ${e.done}/${e.target}`)}"${current?' aria-current="true"':''}></button>`;}).join('')}</div>`;
  }
  function focusSteps(index){
    const next=workoutCache[index+1];
    const info=`<div class="cg-fstep-info"><strong>Vaja ${index+1}/${workoutCache.length}</strong><small>${next?'Naprej: '+esc(next.name):'Zadnja vaja'}</small></div>`;
    return `<div class="cg-focus-steps">${button('prev',icon('left'),'cg-quiet',`aria-label="Prejšnja vaja" ${index<=0?'disabled':''}`)}${info}${button('next',icon('right'),'cg-quiet',`aria-label="Naslednja vaja" ${index>=workoutCache.length-1?'disabled':''}`)}</div>`;
  }
  function navigationLocked(){return !!(stRun||window.v6RecoveryPending||localStorage.getItem(LS_SESS));}
  function weekOverview(week=cw){
    const cycle=Number(getCyc().num),sets=getSets(),records=getSessions(),activeContext=stRun?activeSessionContext:window.v6RecoveryPending?v6RecoveryContext:null;
    const days=getProgramMetaV6().days.flatMap((day,dayIndex)=>{
      if(day.active===false||day.deleted)return [];
      const entries=activeWorkoutEntriesV19(cycle,week,dayIndex).map(entry=>({...entry,target:exerciseTargetSetsV19(entry.item,PROG.weeks[week],entry.key)}));
      return [{...compactDayProgressV28({cycle,week,dayIndex,entries,sets,records,activeContext}),name:day.name||'Dan '+(dayIndex+1)}];
    });
    return {cycle,week,days,...compactWeekProgressV28(days)};
  }
  function weekLabel(week){const plan=PROG.weeks[week];return plan?.name||plan?.label||(getActiveProfile()==='bulk'?['Osnova','Volumen','Napredek','Deload']:['Moč','Kontrola','Volumen','Deload'])[week]||'';}
  function chipWord(status,done,total,short){
    if(!total)return short?'–':'Brez vaj';
    if(short)return {done:'✓',partial:`${done}/${total}`,active:'●',pending:'○'}[status];
    return {done:'Opravljeno',partial:`Delno ${done}/${total}`,active:'V teku',pending:'Ni opravljeno'}[status];
  }
  // A day without active exercises is neither done nor pending: it gets the muted dash, not the red ring.
  function chip(status,done,total,short){const kind=total?status:'none';return `<span class="cg-chip ${kind}"><i class="cg-dot ${kind}"></i><span>${chipWord(status,done,total,short)}</span></span>`;}
  function quickNavigation(programPage=false){
    // During a running (or recovering) workout the pickers cannot be used, so Trening shows one line instead of disabled buttons.
    if(!programPage&&navigationLocked())return '<section class="cg-quick-nav cg-quick-locked" aria-label="Hitra izbira treninga"><p class="cg-quick-note">Teden in trening sta med treningom zaklenjena.</p></section>';
    const weeks=PROG.weeks.map((plan,week)=>({...weekOverview(week),name:weekLabel(week)}));
    const current=weeks[cw],selected=programPage?state.day:cd,locked=navigationLocked(),next=compactNextDayV28(current.days);
    const statusText=d=>d.active?'V teku':d.completed?(d.recordCount?'Trening opravljen':'Serije opravljene'):d.status==='partial'?`Delno opravljeno · ${d.done}/${d.total} serij`:d.total?'Še ni opravljeno':'Brez aktivnih vaj';
    // Status icon of a day (shape + color, decorative): the words live in the button's aria-label.
    const dayMark=d=>`<i class="cg-dot ${d.total?d.status:'none'}" aria-hidden="true"></i>`;
    const n=current.days.length,columns=n<=3?Math.max(1,n):n===4?2:n<=6?3:4;
    const meta=getProgramMetaV6(),inactiveCount=meta.days.filter(d=>d.active===false&&!d.deleted).length;
    const selectedDay=current.days.find(d=>d.dayIndex===selected),selectedCompleted=!!selectedDay?.completed;
    const inactiveNote=inactiveCount?`<p class="cg-quick-note">${inactiveCount} ${inactiveCount===1?'neaktiven dan ni prikazan':'neaktivnih dni ni prikazanih'} in ne šteje v ${current.done}/${current.total}.</p>`:'';
    const statusNote=locked?'<p class="cg-quick-note">Izbira tedna in treninga je med aktivnim treningom zaklenjena.</p>':(selectedCompleted&&next)?button('quick-next','Naslednji: '+esc(next.name)+' '+icon('right'),'cg-next-workout',`data-index="${next.dayIndex}"`):current.status==='done'?'<p class="cg-quick-note">Vsi aktivni treningi tega tedna so opravljeni.</p>':current.days.some(d=>d.total>0)?'':'<p class="cg-quick-note">Dodaj aktivne vaje v Programu.</p>';
    const weekButtons=weeks.map(w=>`<button type="button" data-quick-week="${w.week}" class="cg-week ${w.status}${w.week===cw?' selected':''}" aria-pressed="${w.week===cw}" aria-label="Teden ${w.week+1} · ${esc(w.name)} · ${w.done}/${w.total} opravljenih treningov" ${locked?'disabled':''}><strong>T${w.week+1}${w.status==='done'?' ✓':''}</strong><span class="cg-pips">${w.days.map(d=>`<i class="${d.status}"></i>`).join('')}</span></button>`).join('');
    const dayButtons=current.days.map(d=>`<button type="button" data-quick-day="${d.dayIndex}" data-quick-program="${programPage?'1':'0'}" class="cg-day ${d.status}${d.dayIndex===selected?' selected':''}" aria-pressed="${d.dayIndex===selected}" aria-label="${esc(d.name+': '+statusText(d))}${d.date?' · '+esc(dateLabel(d.date)):''}" ${locked&&!programPage?'disabled':''}>${dayMark(d)}<strong>${esc(d.name)}</strong></button>`).join('');
    return `<section class="cg-quick-nav" aria-label="Hitra izbira treninga"><div class="cg-quick-weeks" aria-label="Tedni cikla">${weekButtons}</div><div class="cg-quick-days${columns===4?' dense':''}" style="--day-columns:${columns}" aria-label="Treningi tega tedna">${dayButtons}</div>${inactiveNote}${statusNote}</section>`;
  }
  function selectQuickWorkout(week,day,programPage=false){
    if(navigationLocked())throw Error('Najprej zaključi ali obnovi aktivni trening.');
    const meta=getProgramMetaV6();
    if(!Number.isInteger(week)||!PROG.weeks[week]||!Number.isInteger(day)||!meta.days[day]||meta.days[day].active===false||meta.days[day].deleted)throw Error('Ta trening ni aktiven.');
    if(week!==cw)setWeek(week);
    state.active='';state.day=day;
    if(!programPage){state.page='Trening';state.focus=false;setGymMode(false);showDay(day);}
  }
  const slDate=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||'');return m?`${Number(m[3])}. ${Number(m[2])}. ${m[1]}`:String(d||'');};
  const shortDate=d=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||'');return m?`${Number(m[3])}. ${Number(m[2])}.`:'—';};
  function progressRing(e){
    const t=Math.max(1,e.target),frac=Math.max(0,Math.min(1,e.done/t)),r=15,c=2*Math.PI*r,dash=(frac*c).toFixed(2),label=e.status==='done'?'✓':`${e.done}/${e.target}`;
    return `<span class="cg-ring ${e.status}" aria-hidden="true"><svg viewBox="0 0 36 36" width="38" height="38"><circle class="cg-ring-track" cx="18" cy="18" r="${r}"/>${frac>0?`<circle class="cg-ring-arc" cx="18" cy="18" r="${r}" stroke-dasharray="${dash} ${c.toFixed(2)}"/>`:''}<text x="18" y="18.5" class="cg-ring-text">${esc(label)}</text></svg></span>`;
  }
  function cycleHeader(overview){
    const locked=navigationLocked();
    return `<div class="cg-cycle"><div class="cg-cycle-top"><div class="cg-cycle-info"><span class="cg-cycle-label">${getActiveProfile()==='bulk'?'Bulk':'Cut'} · cikel ${getCyc().num} · ${esc(weekLabel(cw))}</span><h1 class="cg-cycle-title">Teden ${cw+1}<span class="cg-cycle-total"> / ${PROG.weeks.length}</span></h1></div><div class="cg-cycle-count"><strong>${overview.done}/${overview.total}</strong><span>treningov</span></div>${button('cycle-menu','⋯','cg-icon cg-cycle-menu-btn',`aria-expanded="${state.cycleMenu}" aria-label="Cikel · možnosti"`)}</div>${state.cycleMenu?`<div class="cg-cycle-menu">${button('cycle-new','Nov cikel','cg-settingsrow',locked?'disabled':'')}<p class="cg-quick-note">Zgodovina ostane.</p>${programUses531V16()?button('tm','5/3/1 · Training max','cg-settingsrow'):''}</div>`:''}</div>`;
  }
  function heroCard(cdOverview,day,total,target,exCount){
    const status=cdOverview.status,zRecord=getSessions().filter(s=>Number(s.dayIdx)===cd).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))[0],zLabel=zRecord?shortDate(zRecord.date):'—';
    const primaryLabel=stRun?'Zaključi trening':status==='done'?'Ponovi trening':(status==='partial'||status==='active')?'Nadaljuj':'Začni trening';
    const primaryBtn=stRun?button('session-finish',primaryLabel,'cg-hero-finish'):button('session-start',icon('play')+' '+primaryLabel,'cg-hero-start');
    const focusBtn=button('focus',icon('focus')+' Fokus','cg-hero-focus');
    const live=stRun?`<div class="cg-hero-live"><strong data-session-clock>${clock((Date.now()-stStart)/1000)}</strong><span>Trening v teku</span></div>`:'';
    const vaj=exCount===1?'vaja':exCount===2?'vaji':exCount>=3&&exCount<=4?'vaje':'vaj';
    return `<section class="cg-hero"><div class="cg-hero-head"><h2 class="cg-hero-name">${esc(day?.name||'Trening')}</h2>${chip(status,cdOverview.done,cdOverview.total,false)}</div>${day?.sub?`<p class="cg-hero-sub">${esc(day.sub)}</p>`:''}<p class="cg-hero-line"><b>${exCount}</b> ${vaj} · <b>${total}/${target}</b> serij · zadnjič <b>${zLabel}</b></p>${live}<div class="cg-hero-actions">${primaryBtn}${focusBtn}</div></section>`;
  }
  // Focus: ONE muted line under the exercise name, `Cilj <b>…</b> · Zadnjič 47,5 kg × 8`. The last entry is worded like the
  // logger's own `.cg-last` line (which css hides in Focus); with no previous entry only the target is shown.
  function focusMeta(e){
    const target=e.item.targetReps&&!e.p50?`${e.target} × ${esc(e.item.targetReps)}`:`${e.target} ${e.target===1?'serija':e.target===2?'seriji':e.target<5?'serije':'serij'}`;
    const last=e.last?` <span class="cg-focus-last">· Zadnjič ${fmt(e.last.kg)} kg × ${esc(e.last.reps)}${e.last.rpe?' · RPE '+esc(e.last.rpe):''}</span>`:'';
    if(e.p50)return p50LineV42(e)+exerciseNoteV41(e);
    return `<div class="cg-focus-meta">Cilj <b>${target}</b>${last}</div>${p50LineV42(e)}${exerciseNoteV41(e)}`;
  }
  // 1.8.4: the current set's load drawn like on the bar: plates per side (largest inside),
  // a single stack on the belt, or both horns of a machine; text under it.
  function loadVizV46(lift,kg){
    const total=Number(String(kg??'').replace(',','.'))||0,plates=getGym().plates,info=p50PlatesV45(total,lift,plates),text=p50PlateTextV45(total,lift,plates);
    if(!total)return '<p class="cg-loadviz-text">Vpiši težo za prikaz plošč.</p>';
    const disc=v=>`<i class="cg-disc" data-w="${String(v).replace('.','_')}" title="${fmt(v)} kg"></i>`;
    const side=(info?info.used:[]).map(disc).join('');
    const pic=lift.loadMode==='bodyweight'?`<div class="cg-bar belt"><span class="cg-belt"></span><span class="cg-stack">${side}</span></div>`
      :lift.loadMode==='machine'?`<div class="cg-bar machine"><span class="cg-side left">${[...(info?info.used:[])].reverse().map(disc).join('')}</span><span class="cg-frame"></span><span class="cg-side">${side}</span></div>`
      :`<div class="cg-bar"><span class="cg-sleeve"></span><span class="cg-side left">${[...(info?info.used:[])].reverse().map(disc).join('')}</span><span class="cg-shaft"></span><span class="cg-side">${side}</span><span class="cg-sleeve"></span></div>`;
    const label=lift.loadMode==='bodyweight'?`Na pas: ${esc(text)}`:`Na stran: ${esc(text)}${lift.loadMode==='barbell'?` · drog ${fmt(lift.barWeight)} kg`:' · naprava'}`;
    return pic+`<p class="cg-loadviz-text">${label}</p>`;
  }
  function p50LineV42(e){
    const pl=e?.p50;if(!pl&&e?.p50Off){const o=e.p50Off;return `<p class="cg-p50-line cg-p50-off"><b>Program +50</b> danes izključen · ostane ${esc(o.workout.name)} (${o.index+1}/${o.total}). ${button('p50-skip','Vključi','cg-link',`data-key="${esc(e.key)}"`)}</p>`;}
    if(!pl){const st=e&&e.item&&typeof p50GetV42==='function'&&p50GetV42(),m=st?p50MatchLiftV44(e.name,st):null;return m?`<p class="cg-p50-suggest">Ni povezana s Program +50. ${button('p50-link-here',`Poveži s »${esc(m.name)}«`,'cg-link',`data-lift="${esc(m.id)}" data-key="${esc(e.key)}"`)}</p>`:'';}const inc=String(pl.lift.increment).replace('.',','),two=String(pl.lift.increment*2).replace('.',','),test=pl.program.kind==='plus50'&&pl.sets.some(st=>st.type==='test');
    // 1.8.7: one line always (program · workout · 1RM). The prescription is the set table itself and the load is drawn on the
    // current set, so the rest appears only when it matters: warm-ups before the first set, the test-set rule on the test set,
    // and the prescription inside the warning when the workout no longer follows it (checked in the background).
    const lift=pl.lift,plates=getGym().plates,cur=e.pending&&!e.pending.complete?e.pending.setIndex:-1;
    const warm=!e.done&&cur<=0&&pl.sets[0]?.kg!==''&&pl.sets[0]?p50WarmupsV45(lift,pl.sets[0].kg,plates):[],warmText=warm.map(w=>lift.loadMode==='bodyweight'&&!w.kg?`brez×${w.reps}`:lift.loadMode==='barbell'&&w.kg===lift.barWeight?`drog×${w.reps}`:`${fmt(w.kg)}×${w.reps}`).join(' · ');
    const presc=pl.sets.map(st=>`${st.kg===''?'—':fmt(st.kg)}×${esc(pl.base?st.repsText:st.reps||st.repsText)}${st.type==='test'?' T':st.type==='negative'?' N':''}`).join(' · '),n=pl.sets.length,word=k=>k===1?'serija':k===2?'seriji':k<5?'serije':'serij';
    const dev=p50DeviationV47(pl.sets,e.finished?[]:e.rows,e.finished?0:getExtraSets(e.key)),devText=[dev.extra?`${e.target} ${word(e.target)} namesto ${n}`:'',dev.changed.length?`ročno spremenjeno: serija ${dev.changed.map(i=>i+1).join(', ')}`:''].filter(Boolean).join(' · ');
    const testNow=pl.program.kind==='plus50'&&cur>=0&&pl.sets[cur]?.type==='test';
    const cycle=pl.program.id==='w531'?' · cikel '+(blockForV21(lift).cycles+1)+'/3':'';
    const line=pl.base?blockCardV21(pl):`<p class="cg-p50-line"><b>${esc(pl.program.name.split(' · ')[0])}${cycle}</b> · ${esc(pl.workout.name)} (${pl.index+1}/${pl.total}) · ${pl.program.basis==='trainingMax'?'TM':'1RM'} ${fmt(pl.basis)} kg</p>`;
    return `${line}${dev.any?`<div class="cg-p50-dev"><p>Ne po programu: ${devText}.</p><p class="cg-p50-presc">Predpis: ${n} ${word(n)} · ${presc}</p>${button('p50-reset','Nazaj na program','cg-link',`data-key="${esc(e.key)}"`)}</div>`:''}${warmText?`<p class="cg-p50-load">Ogrevanje: <span>${esc(warmText)}</span></p>`:''}${testNow?`<p class="cg-p50-test">Test serija: vpiši dosežene ponovitve. 7+ → +${two} kg · 5–6 → +${inc} · 2–4 → enako · 0–1 → −${inc}</p>`:''}`;
  }
  function exerciseNoteV41(e){
    const note=String(e?.item?.note||'').trim();return note?`<p class="cg-ex-note"><b>Opomba:</b> ${esc(note)}</p>`:'';
  }
  const wtSymbols={
  "Dumbbell": "<path d=\"M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z\"/><path d=\"m2.5 21.5 1.4-1.4\"/><path d=\"m20.1 3.9 1.4-1.4\"/><path d=\"M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z\"/><path d=\"m9.6 14.4 4.8-4.8\"/>",
  "CalendarDays": "<path d=\"M8 2v3\"/><path d=\"M16 2v3\"/><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M3 9h18\"/><path d=\"M8 13h.01\"/><path d=\"M12 13h.01\"/><path d=\"M16 13h.01\"/><path d=\"M8 17h.01\"/><path d=\"M12 17h.01\"/><path d=\"M16 17h.01\"/>",
  "History": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/><path d=\"M12 7v5l4 2\"/>",
  "Settings": "<path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
  "ChartNoAxesColumnIncreasing": "<path d=\"M5 21v-6\"/><path d=\"M12 21V9\"/><path d=\"M19 21V3\"/>",
  "ChevronDown": "<path d=\"m6 9 6 6 6-6\"/>",
  "ChevronRight": "<path d=\"m9 18 6-6-6-6\"/>",
  "Check": "<path d=\"M20 6 9 17l-5-5\"/>",
  "Plus": "<path d=\"M5 12h14\"/><path d=\"M12 5v14\"/>",
  "Minus": "<path d=\"M5 12h14\"/>",
  "Timer": "<line x1=\"10\" x2=\"14\" y1=\"2\" y2=\"2\"/><line x1=\"12\" x2=\"15\" y1=\"14\" y2=\"11\"/><circle cx=\"12\" cy=\"14\" r=\"8\"/>",
  "Pause": "<rect x=\"14\" y=\"3\" width=\"5\" height=\"18\" rx=\"1\"/><rect x=\"5\" y=\"3\" width=\"5\" height=\"18\" rx=\"1\"/>",
  "Play": "<path d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\"/>",
  "Flag": "<path d=\"M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528\"/>",
  "Maximize": "<path d=\"M8 3H5a2 2 0 0 0-2 2v3\"/><path d=\"M21 8V5a2 2 0 0 0-2-2h-3\"/><path d=\"M3 16v3a2 2 0 0 0 2 2h3\"/><path d=\"M16 21h3a2 2 0 0 0 2-2v-3\"/>",
  "Minimize": "<path d=\"M8 3v3a2 2 0 0 1-2 2H3\"/><path d=\"M21 8h-3a2 2 0 0 1-2-2V3\"/><path d=\"M3 16h3a2 2 0 0 1 2 2v3\"/><path d=\"M16 21v-3a2 2 0 0 1 2-2h3\"/>",
  "Ellipsis": "<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/><circle cx=\"5\" cy=\"12\" r=\"1\"/>",
  "Info": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 16v-4\"/><path d=\"M12 8h.01\"/>",
  "X": "<path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/>",
  "Target": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><circle cx=\"12\" cy=\"12\" r=\"6\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/>",
  "Gauge": "<path d=\"m12 14 4-4\"/><path d=\"M3.34 19a10 10 0 1 1 17.32 0\"/>",
  "ListChecks": "<path d=\"M13 5h8\"/><path d=\"M13 12h8\"/><path d=\"M13 19h8\"/><path d=\"m3 17 2 2 4-4\"/><path d=\"m3 7 2 2 4-4\"/>",
  "Weight": "<circle cx=\"12\" cy=\"5\" r=\"3\"/><path d=\"M6.5 8a2 2 0 0 0-1.905 1.46L2.1 18.5A2 2 0 0 0 4 21h16a2 2 0 0 0 1.925-2.54L19.4 9.5A2 2 0 0 0 17.48 8Z\"/>",
  "ArrowRight": "<path d=\"M5 12h14\"/><path d=\"m12 5 7 7-7 7\"/>",
  "CircleCheck": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m16 9-5.5 5.5L8 12\"/>",
  "Clock3": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6h4\"/>",
  "TrendingUp": "<path d=\"M16 7h6v6\"/><path d=\"m22 7-8.5 8.5-5-5L2 17\"/>",
  "ListOrdered": "<path d=\"M11 5h10\"/><path d=\"M11 12h10\"/><path d=\"M11 19h10\"/><path d=\"M4 4h1v5\"/><path d=\"M4 9h2\"/><path d=\"M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02\"/>",
  "SlidersHorizontal": "<path d=\"M10 5H3\"/><path d=\"M12 19H3\"/><path d=\"M14 3v4\"/><path d=\"M16 17v4\"/><path d=\"M21 12h-9\"/><path d=\"M21 19h-5\"/><path d=\"M21 5h-7\"/><path d=\"M8 10v4\"/><path d=\"M8 12H3\"/>"
};
  // Dashboard and focus share the same logger, durable session and recovery path.
  const glyph=name=>`<svg viewBox="0 0 24 24" class="wt-icon" aria-hidden="true">${wtSymbols[name]}</svg>`;
  const tool=(action,name,label,attrs='')=>button(action,glyph(name),'wt-tool',`aria-label="${esc(label)}" title="${esc(label)}" ${attrs}`);
  const two=n=>String(n).padStart(2,'0');
  const duration=n=>clock(n).padStart(5,'0');
  const wtTheme=()=>uiThemeIdV41({uiTheme:getV6Settings().uiTheme||'grafit'});
  const classic=()=>getV6Settings().workoutLayout==='list';
  const wtPhotos=new Map(['barbell bench press','incline dumbbell press','cable chest fly','seated db shoulder press','lateral raises','tricep pushdown — rope'].map((name,i)=>[name,i]));
  function wtThumb(e,i){
    const j=wtPhotos.get(compactNameV26(e.name));
    return j===undefined?`<span class="wt-thumb wt-number">${two(i+1)}</span>`:`<span class="wt-thumb wt-photo" style="background-position:${(j%3)*50}% ${Math.floor(j/3)*100}%"></span>`;
  }
  function wtList(){
    return `<div class="wt-list">${workoutCache.map((e,i)=>{
      const previous=e.p50?.base?`Baza · ${e.p50.index+1}/${e.p50.total}`:e.last?`Zadnjič ${fmt(e.last.kg)} × ${esc(e.last.reps)}`:`${e.target} × ${esc(e.item.targetReps||PROG.weeks[cw].reps||'—')} · ${clock(e.rest)}`;
      return `<button type="button" class="wt-choice" data-ex="${e.key}" aria-pressed="${e.key===state.active}">${wtThumb(e,i)}<span><strong>${esc(e.name)}</strong><small>${previous}</small></span>${progressRing(e)}</button>`;
    }).join('')}</div>`;
  }
  function wtRail(){
    const pictured=workoutCache.every(e=>wtPhotos.has(compactNameV26(e.name)));
    return `<div class="wt-rail"><div class="wt-strip ${pictured?'pictured':''}" role="group" aria-label="Vaje v tem treningu">${workoutCache.map((e,i)=>`<button type="button" data-ex="${e.key}" aria-label="${esc(e.name)} · ${e.done}/${e.target}" aria-pressed="${e.key===state.active}" class="${e.status}">${wtThumb(e,i)}${pictured?'':'<span>'+esc(e.name)+'</span>'}</button>`).join('')}</div>${tool('wt-list','ListChecks','Vse vaje in dodajanje')}</div>`;
  }
  function wtPick(){
    const picker=state.focus?'':quickNavigation(),overview=weekOverview();
    sheet('Izberi trening',`<p class="cg-small">${getActiveProfile()==='bulk'?'Bulk':'Cut'} · Cikel ${getCyc().num} · ${esc(weekLabel(cw))} · ${overview.done}/${overview.total} dni</p>${picker}<div class="wt-menu">${button('cycle-new','Nov cikel','cg-quiet',navigationLocked()?'disabled':'')}${button('program-current','Uredi program','cg-quiet',navigationLocked()?'disabled':'')}</div>`,()=>{},'Zapri',undefined,true);
  }
  function wtHero(day,status){
    const name=day?.name||'Trening',sub=day?.sub||weekLabel(cw),paused=stRun&&activeSessionContext?.pausedAt;
    const label=status==='done'?'Ponovi trening':status==='partial'?'Nadaljuj':'Začni trening';
    const action=stRun?button('session-finish',glyph('Flag')+'Zaključi trening','wt-end'):button('session-start',glyph('Play')+label,'wt-start');
    return `<section class="wt-hero">
      <button type="button" class="wt-day" data-act="wt-pick" aria-label="Izberi trening · ${esc(name)}">
        <span class="wt-kicker">Teden ${cw+1} <i>/</i> Dan ${cd+1} ${glyph('ChevronDown')}</span>
        <span class="wt-dayname ${name.length>10?'long':''}">${esc(name)}</span>
        <span class="wt-sub">${esc(sub)}</span>
      </button>
      <div class="wt-time"><div class="wt-clock">${stRun?`<i class="${paused?'paused':''}"></i>`:glyph('Clock3')}<strong data-session-clock>${duration(sessionElapsedV2()/1000)}</strong>${stRun?tool('wt-pause',paused?'Play':'Pause',paused?'Nadaljuj trening':'Začasno ustavi trening'):''}</div>${action}</div>
    </section>`;
  }
  function wtStats(total,target){
    let volume=0;
    for(const e of workoutCache)for(const r of e.rows)if(r?.done&&!r.warm&&r.type!=='warmup')volume+=(Number(String(r.kg).replace(',','.'))||0)*(Number(r.reps)||0);
    const metric=(ic,title,v,suffix)=>`<div>${glyph(ic)}<span>${title}<strong>${v} <small>${suffix}</small></strong></span></div>`;
    return `<div class="wt-stats">${metric('ListChecks','Serije',total,'/ '+target)}${metric('Weight','Volumen',fmt(volume),'kg')}${metric('Dumbbell','Vaje',workoutCache.filter(e=>e.status==='done').length,'/ '+workoutCache.length)}</div>`;
  }
  function wtDashboard(day,active,total,target){
    const overview=weekOverview(),status=overview.days.find(d=>d.dayIndex===cd)?.status;
    const hero=wtHero(day,status),bar='<div class="cg-rest-host">'+restBar()+'</div>';
    const empty=`<div class="wt-card wt-empty">${glyph('Dumbbell')}<h2>Ni aktivnih vaj</h2>${button('workout-add','Dodaj vajo','cg-action')}</div>`;
    const next=compactNextDayV28(overview.days);
    const done=status==='done'&&!navigationLocked()?`<div class="wt-next">${glyph('CircleCheck')}Trening opravljen${next?button('quick-next','Naprej · '+esc(next.name)+glyph('ChevronRight'),'cg-link',`data-index="${next.dayIndex}"`):button('wt-pick','Izberi teden','cg-link')}</div>`:'';
    if(!active)return hero+bar+removedNote()+empty;
    const goal=active.item.targetReps||PROG.weeks[cw].reps,effort=PROG.weeks[cw].rpe;
    const plan=active.p50?.base?'70–80 % 1RM':active.p50?esc(active.p50.program.name.split(' · ')[0]):active.item.progMode==='531'?'5/3/1':goal?esc(goal)+' pon.':active.target+' ×';
    const meta=`<div class="wt-meta"><span>${glyph('Target')}${plan}</span>${effort&&!active.p50?`<span>${glyph('Gauge')}${esc(effort)}</span>`:''}${button('rest-settings',glyph('Timer')+clock(active.rest)+' počitka','wt-rest')}${tool('rest-start','Play','Začni počitek')}</div>`;
    return hero+done+bar+`<div class="wt-layout">
      <aside class="wt-card wt-sidebar"><div class="wt-between"><h2>Vaje <small>${workoutCache.length}</small></h2>${tool('workout-add','Plus','Dodaj vajo')}</div>${wtList()}</aside>
      <section>${wtRail()}<article class="wt-card wt-log">
        <div class="wt-between">${button('exercise-info',esc(active.name)+glyph('Info'),'wt-name')}<div>${tool('focus','Maximize','Fokus')}${tool('exercise-menu','Ellipsis','Možnosti vaje')}</div></div>
        ${meta}${logger(active)}
      </article>${wtStats(total,target)}${removedNote()}</section>
    </div>`;
  }
  function wtNav(){
    const entries=[['Trening','Dumbbell'],['Program','CalendarDays'],['Napredek','ChartNoAxesColumnIncreasing'],['Zgodovina','History']];
    const selected=state.page==='Napredek'&&state.progress==='Zgodovina'?'Zgodovina':state.page;
    nav.innerHTML=entries.map(([p,n])=>`<button data-page="${p}" ${selected===p?'aria-current="page"':''}>${glyph(n)}${p}</button>`).join('');
    header.querySelector('.wt-gear').setAttribute('aria-pressed',String(selected==='Nastavitve'));
    const strip=$('.wt-strip'),current=strip?.querySelector('[aria-pressed="true"]');
    if(current)strip.scrollLeft=current.offsetLeft-(strip.clientWidth-current.offsetWidth)/2;
  }
  function wtSwitchLayout(){
    const workoutLayout=classic()?'dashboard':'list';
    commitStorageBatch([[V6_KEYS.settings,JSON.stringify({...getV6Settings(),workoutLayout})]]);
    state.openRow=classic()?state.active:'';
    notify(classic()?'Vklopljen je seznam vaj.':'Vklopljen je prikaz s fotografijami.');
  }
  function wtBack(){
    if(dialog.open){closeSheet();return}
    if(state.page==='Nastavitve'&&state.settings)state.settings='';
    else if(state.page==='Napredek'&&state.progress==='Moč'&&state.strength)state.strength='';
    else if(state.page!=='Trening'){state.page='Trening';state.settings=''}
    else if(state.focus){state.focus=false;setGymMode(false)}
    else if(classic()&&state.openRow)state.openRow='';
    else {Promise.resolve(window.Capacitor?.Plugins?.App?.minimizeApp?.()).catch(()=>{});return}
    render();
  }

  function workout(){
    workoutCache=currentRows();if(!workoutCache.some(e=>e.key===state.active))state.active=workoutCache.find(e=>e.key===localStorage.getItem('wt_active_ex'))?.key||workoutCache[0]?.key||'';
    const active=activeExercise(),index=workoutCache.indexOf(active),total=workoutCache.reduce((n,e)=>n+e.done,0),target=workoutCache.reduce((n,e)=>n+e.target,0),meta=getProgramMetaV6(),day=meta.days[cd];
    if(state.focus){
      // The rest card must stay visible while the set table scrolls. Rather than
      // position:sticky (broken for any descendant here because css/app.css sets
      // `html,body{overflow-x:hidden}` on BOTH elements, which turns body into an
      // inert secondary scroll container and stops sticky from ever engaging —
      // verified with isolated repros, not fixable from this file), the header,
      // progress strip and rest card sit in a non-scrolling top zone and only the
      // exercise content below (title/meta/logger, i.e. the set table) scrolls in
      // its own bounded box. See #cg-app[data-focus] rules in compact-v4.css.
      const header=focusHeader(day,index);
      const strip=focusStrip();
      const restHost=`<div class="cg-rest-host">${restBar()}</div>`;
      if(!active)return header+strip+restHost+'<div class="cg-fscroll"><p class="cg-small cg-empty">Ta dan nima aktivnih vaj.</p></div>';
      const title=`<div class="cg-ftitle"><h1 class="cg-fname">${esc(active.name)}</h1>${button('exercise-menu','⋯','cg-ficon cg-fmenu','aria-label="Možnosti vaje" aria-haspopup="dialog"')}</div>`;
      const scroll=`<div class="cg-fscroll">${title}${focusMeta(active)}${logger(active)}</div>`;
      const steps=focusSteps(index);
      const start=!stRun?button('session-start',icon('play')+' Začni trening','cg-action cg-focus-start'):'';
      return header+strip+restHost+scroll+steps+start;
    }
    if(!classic())return wtDashboard(day,active,total,target);
    const picker=state.focus?'':quickNavigation();
    const overview=weekOverview(cw),cdOverview=overview.days.find(d=>d.dayIndex===cd)||{status:'pending',done:0,total:0,completed:false,date:''};
    const rows=workoutCache.map(e=>{const open=e.key===state.openRow;return `<section class="cg-workrow ${open?'open':''}"><button type="button" class="cg-exrow" data-ex="${e.key}" aria-expanded="${open}">${progressRing(e)}<span class="cg-exrow-main"><span class="cg-exrow-name">${esc(e.name)}${e.item.progMode==='531'?'<span class="cg-tag531">5/3/1</span>':''}${e.p50?'<span class="cg-tag531 cg-tagp50">+50</span>':''}</span><span class="cg-exrow-sub">${e.target} serij${e.last?` · zadnjič ${fmt(e.last.kg)}×${esc(e.last.reps)}`:''}</span></span>${icon(open?'up':'down')}</button>${open?logger(e):''}</section>`;}).join('');
    return cycleHeader(overview)+picker+heroCard(cdOverview,day,total,target,workoutCache.length)+'<div class="cg-rest-host">'+restBar()+'</div>'+`<div class="cg-section-label"><span>Vaje</span><span>${workoutCache.filter(e=>e.status==='done').length}/${workoutCache.length} opravljenih</span></div>${rows}${removedNote()}<div class="cg-workout-actions${navigationLocked()?'':' two'}">${button('workout-add','+ Dodaj vajo','cg-add')}${navigationLocked()?'':button('program-current','Uredi vaje tega dne','cg-add')}</div>`;
  }
  function removedNote(){const list=hiddenHere();return list.length?`<div class="cg-removed"><span><b>Odstranjene iz tega treninga:</b> ${list.map(x=>esc(x.it.n)).join(', ')}</span>${button('day-unhide','Vrni','cg-link cg-nowrap')}</div>`:'';}
  function activeDayWordV29(n){return n===1?'aktiven dan':n===2?'aktivna dneva':n>=3&&n<=4?'aktivni dnevi':'aktivnih dni';}
  function program(){
    const meta=getProgramMetaV6();if(!meta.days[state.day]||meta.days[state.day].deleted)state.day=meta.days.findIndex(d=>!d.deleted&&d.active!==false);
    const days=meta.days,locked=navigationLocked(),activeCount=days.filter(d=>!d.deleted&&d.active!==false).length;
    const selectedDay=days[state.day]||{},list=dayListFor(state.day,getCyc().num,cw),cyc=getCyc().num,hiddenThisWeek=getHiddenEx(),
      countsThisWeek=(e,i)=>exerciseInProgramV36(e,cyc,cw)&&!hiddenThisWeek[sdk(cyc,cw,state.day,i)],
      activeEx=list.filter(countsThisWeek),setsOf=(e,i)=>exerciseTargetSetsV19(e,PROG.weeks[cw],sdk(cyc,cw,state.day,i)),
      totalSets=list.reduce((n,e,i)=>n+(countsThisWeek(e,i)?setsOf(e,i):0),0);
    const title=`<div class="cg-title-row wt-program-top"><div><h1 class="cg-program-title">Program</h1><p class="cg-sub">${activeCount} ${activeDayWordV29(activeCount)} · Cut/Bulk ne spremeni vaj</p></div>${button('program50','Baza','wt-base-link','aria-label="Baza in programi dvigov"')}</div>`;
    const weeks=`<div class="cg-weeksel" role="group" aria-label="Teden za prikaz vaj">${PROG.weeks.map((_,w)=>`<button type="button" data-quick-week="${w}" class="${w===cw?'selected':''}" aria-pressed="${w===cw}" ${locked?'disabled':''}>T${w+1}</button>`).join('')}</div>`;
    const chips=`<div class="cg-pdays" aria-label="Dnevi programa">${days.map((d,i)=>{
      if(d.deleted)return '';
      const active=d.active!==false,cnt=active?dayListFor(i,getCyc().num,cw).filter(e=>exerciseInProgramV36(e,getCyc().num,cw)).length:0;
      return `<button type="button" class="cg-pchip${active?'':' inactive'}${i===state.day?' selected':''}" data-act="program-day" data-index="${i}" aria-pressed="${i===state.day}"><strong>${esc(d.name||'Dan '+(i+1))}</strong><span>${active?cnt+' vaj':'neaktiven'}</span></button>`;
    }).join('')}${button('day-add','+ Dan','cg-pchip cg-pchip-add',days.length>=7?'disabled':'')}</div>`;
    const serij=totalSets===1?'serija':totalSets===2?'seriji':totalSets>=3&&totalSets<=4?'serije':'serij';
    const dayCard=`<section class="cg-hero cg-pcard"><div class="cg-hero-head"><h2 class="cg-hero-name">${esc(selectedDay.name||'Dan')}</h2></div>${selectedDay.sub?`<p class="cg-hero-sub">${esc(selectedDay.sub)}</p>`:''}<p class="cg-hero-line"><b>${activeEx.length}/${list.length}</b> aktivnih vaj · <b>${totalSets}</b> ${serij} · aktiven dan: <b>${selectedDay.active!==false?'Da':'Ne'}</b></p><div class="cg-hero-actions">${button('day-edit','Uredi dan','cg-quiet cg-nowrap')}</div></section>`;
    const label=`<div class="cg-section-label"><span>Vaje · vrstni red</span><span>stikalo = aktivna</span></div>`;
    const rows=list.map((e,i)=>{
      const off=!!e.programDisabled,notYet=!off&&!exerciseFromReachedV38(e,cyc,cw),expired=!off&&exerciseUntilPassedV38(e,cyc,cw),once=!off&&exerciseOnlyOneWeekV38(e),removed=!off&&!!hiddenThisWeek[sdk(cyc,cw,state.day,i)],n=setsOf(e,i),when=once?(notYet||expired?` · samo v ciklu ${e.from.c}, tednu ${Number(e.from.w)+1}`:' · samo ta teden'):notYet?` · velja od cikla ${e.from.c}, tedna ${Number(e.from.w)+1}`:expired?` · veljala do cikla ${e.until.c}, tedna ${Number(e.until.w)+1}`:'',sub=`${n} ${n===1?'serija':n===2?'seriji':n<5?'serije':'serij'}${e.targetReps&&!e.p50?' × '+esc(e.targetReps):''} · počitek ${clock(restForEx(e.id,e.n,e.r||90))}${off?' · neaktivna':''}${when}${removed?` · odstranjena v tednu ${cw+1}`:''}`;
      const pl=e.p50?p50PlanV42(e):null,p50sub=pl?` · ${pl.program.name.split(' · ')[0]} ${pl.program.id==='w531'&&!pl.base?blockCaptionV21(pl.lift)+' · ':''}${pl.workout.name} (${pl.index+1}/${pl.total})`:'';
      return `<div class="cg-prow${off||notYet||expired?' off':''}"><span class="cg-order">${i+1}</span>${button('program-edit',`<strong>${esc(e.n)}${!pl&&e.progMode==='531'?'<span class="cg-tag531">5/3/1</span>':''}${pl?'<span class="cg-tag531 cg-tagp50">'+(pl.base?'Baza':pl.program.id==='w531'?'5/3/1':'+50')+'</span>':''}</strong><small>${sub}${esc(p50sub)}</small>`,'cg-prow-main',`data-index="${i}" aria-label="Uredi ${esc(e.n)}"`)}${button('program-up',icon('up'),'cg-icon',`data-index="${i}" aria-label="Premakni ${esc(e.n)} navzgor" ${i===0?'disabled':''}`)}${button('program-down',icon('down'),'cg-icon',`data-index="${i}" aria-label="Premakni ${esc(e.n)} navzdol" ${i===list.length-1?'disabled':''}`)}<button type="button" class="cg-switch" role="switch" aria-checked="${!off}" data-act="program-toggle" data-index="${i}" aria-label="${off?'Vključi':'Izključi'} vajo ${esc(e.n)}"><span class="cg-switch-knob"></span></button></div>${removed?`<div class="cg-unhide-row">${button('program-unhide','Vrni v teden '+(cw+1),'cg-link',`data-index="${i}"`)}</div>`:''}`;
    }).join('');
    const inactiveCount=days.filter(d=>!d.deleted&&d.active===false).length;
    const inactive=days.map((d,i)=>!d.deleted&&d.active===false?`<div class="cg-setrow"><span class="cg-setvalue">${button('inactive-day',esc(d.name),'cg-link',`data-index="${i}"`)}<small class="cg-small">dan ${i+1}</small></span></div>`:'').join('');
    return title+weeks+chips+dayCard+label+rows+button('program-add','+ Dodaj vajo','cg-add cg-add-accent')+`<details><summary>Neaktivni dnevi (${inactiveCount})</summary>${inactive||'<p class="cg-small">Ni neaktivnih dni.</p>'}</details><p class="cg-footnote">Fazo Cut / Bulk urejaš v Nastavitvah. Tvoj seznam vaj ostane isti.</p>`;
  }
  function selectDate(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;const d=new Date(date+'T12:00');if(!Number.isFinite(d.getTime()))return;state.date=date;state.month=d.getMonth();state.year=d.getFullYear();state.session=-1;state.exercise='';}
  function workoutsText(n){const m=n%100;return `${n} ${m===1?'trening':m===2?'treninga':m===3||m===4?'treningi':'treningov'}`;}
  // Opening Zgodovina on a day without a workout jumps to the most recent workout instead of an empty day.
  function latestWorkoutDate(current){const dates=getSessions().map(s=>s.date).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||''));return dates.includes(current)||!dates.length?'':dates.sort().at(-1);}
  function sessions(){const all=getSets();return getSessions().map((s,si)=>({...s,si,exercises:sessionExercisesForStatsV19(s,all)}));}
  function calendar(){
    const first=new Date(state.year,state.month,1),cells=[],byDate=new Map(),seen=new Map(),todayKey=dateKey(new Date());
    sessions().forEach(s=>{if(!byDate.has(s.date))byDate.set(s.date,[]);byDate.get(s.date).push(s);seen.set(s.dayName||'Trening',compactDayColorV26(s.dayName));});
    for(let i=0;i<(first.getDay()+6)%7;i++)cells.push('<span></span>');
    for(let day=1;day<=new Date(state.year,state.month+1,0).getDate();day++){const date=dateKey(new Date(state.year,state.month,day)),records=byDate.get(date)||[];
      cells.push(`<button data-date="${date}" class="${date===state.date?'selected':''} ${date===todayKey?'today':''} ${records.length?'has-session':''}" aria-pressed="${date===state.date}" aria-label="${esc(dateLabel(date)+' · '+(records.map(s=>s.dayName).join(', ')||'brez treninga'))}"><span class="cg-cal-day">${day}</span>${records.slice(0,2).map(s=>`<span class="cg-cal-name" style="--day-color:${compactDayColorV26(s.dayName)}">${esc(s.dayName)}</span>`).join('')}${records.length>2?`<span class="cg-cal-more">+${records.length-2}</span>`:''}</button>`);
    }return `<div class="cg-calendar"><div class="cg-calendar-heading">${button('month-prev',icon('left'),'cg-icon','aria-label="Prejšnji mesec"')}<strong>${first.toLocaleDateString('sl-SI',{month:'long',year:'numeric'})}</strong>${button('month-next',icon('right'),'cg-icon','aria-label="Naslednji mesec"')}</div><div class="cg-calendar-grid">${['P','T','S','Č','P','S','N'].map(d=>`<span class="cg-weekday">${d}</span>`).join('')}${cells.join('')}</div><div class="cg-calendar-legend">${[...seen].map(([n,c])=>`<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div></div>`;
  }
  const refAttr=ref=>esc(JSON.stringify(ref));
  function historyView(){
    const setLabel=n=>n+' '+({1:'serija',2:'seriji',3:'serije',4:'serije'}[n%100]||'serij');
    const all=sessions(),records=all.filter(s=>s.date===state.date);if(!records.some(s=>s.si===state.session))state.session=records[0]?.si??-1;
    const session=all.find(s=>s.si===state.session),raw=getSessions()[state.session];
    const chips=records.length>1?`<div class="cg-history-chips">${records.map(s=>`<button type="button" class="cg-history-chip${s.si===state.session?' selected':''}" data-history-pick="${s.si}" style="--day-color:${compactDayColorV26(s.dayName)}">${esc((s.startTime||'')+' · '+s.dayName)}</button>`).join('')}</div>`:'';
    let detail='<p class="cg-small cg-empty">Ta dan ni zabeleženega treninga.</p>';
    if(session){
      const stats=sessionStatsV19(session),weekNum=session.weekIdx!=null?Number(session.weekIdx)+1:session.weekNum,cycleNote=session.cycle!=null&&weekNum!=null?` · cikel ${esc(session.cycle)}, teden ${esc(weekNum)}`:'',
        weekday=new Date(session.date+'T12:00').toLocaleDateString('sl-SI',{weekday:'long',day:'numeric',month:'long'});
      detail=`<div class="cg-history-summary"><h2 style="color:${compactDayColorV26(session.dayName)}">${esc(session.dayName)}</h2><p class="cg-sub">${esc(weekday)} · ${esc(session.startTime||'')} · ${fmt(session.durationMin||0)} min · ${setLabel(stats.setCount)}${cycleNote}</p>${button('history-meta','Uredi datum in trening','cg-quiet')}${button('history-delete','Izbriši trening','cg-quiet cg-danger-btn')}</div><label class="cg-field-label">Vaja<select data-history-exercise><option value="">Vse vaje</option>${session.exercises.map((e,i)=>`<option value="${i}" ${state.exercise===String(i)?'selected':''}>${esc(e.name)}</option>`).join('')}</select></label>`;
      if(session.programChanges?.length&&Array.isArray(session.programChanges)){
        detail+='<div class="wt-block-edit">'+session.programChanges.map(c=>`<p><b>${esc(c.name)}</b> · ${esc(c.from)}<br>${esc(c.label)}${c.skipped?'':' → '+esc(c.to)}</p>`).join('')+'</div>';
      }
      detail+=session.exercises.map((ex,ei)=>{
        if(state.exercise!==''&&Number(state.exercise)!==ei)return '';
        const rows=(ex.sets||[]).map((s,ri)=>({s,ri})).filter(({s})=>s.done&&(!state.flagged||Number(s.kg)>250||Number(s.reps)>12));if(!rows.length&&state.flagged)return '';
        return `<details class="cg-history-exercise" open><summary><strong>${esc(ex.name)}</strong><span>${setLabel(rows.length)}</span></summary><div class="cg-setrows">${rows.map(({s,ri})=>`<div class="cg-setrow"><span class="cg-setnum">${ri+1}</span><span class="cg-setvalue">${fmt(s.kg)} kg × ${esc(s.reps)}<small>RPE ${esc(s.rpe??'—')}${Number(s.kg)>250?' · preveri vrednost':''}</small></span>${raw?.exercises?.[ei]?.sets?.[ri]?`<button class="cg-link" data-edit-ref="${refAttr({kind:'session',si:state.session,ei,ri})}">Uredi</button>`:'<small>Star vir</small>'}</div>`).join('')}</div>${raw?.exercises?.[ei]?button('history-add','+ Dodaj zabeleženo serijo','cg-link',`data-index="${ei}"`):''}</details>`;
      }).join('');
    }
    return calendar()+`<div class="cg-section-label"><span>${dateLabel(state.date)}</span><span>${workoutsText(records.length)}</span></div><label class="cg-field-label cg-date-label">Skoči na datum<input type="date" data-history-date value="${state.date}"></label>${chips}${detail}<details class="cg-filter-details"><summary>Filter</summary><label class="cg-checkline"><input type="checkbox" data-flagged ${state.flagged?'checked':''}> Samo vrednosti za pregled</label></details>${button('history-undo','Razveljavi zadnjo spremembo','cg-link',localStorage.getItem('wt_history_undo_v24')?'':'disabled')}${button('history-sources','Vsi viri in sumljivi PR-ji')}<p class="cg-footnote">Popravek velja samo za izbrani zgodovinski trening, ne za današnji program.</p>`;
  }
  function activeRoster(){const meta=getProgramMetaV6(),rosters={};meta.days.forEach((_,di)=>{rosters[di]=dayListFor(di,getCyc().num,cw);});return compactActiveExercisesV26(meta,rosters);}
  // Change of the top working-set weight since the previous session of the same exercise.
  function strengthTrend(last,prev){
    if(!last||!prev)return '';const delta=Math.round((Number(last.kg)-Number(prev.kg))*100)/100;
    return delta>0?`<em class="cg-trend up">+${fmt(delta)} kg</em> · `:delta<0?`<em class="cg-trend down">−${fmt(-delta)} kg</em> · `:'<em class="cg-trend flat">enako</em> · ';
  }
  function strengthView(){
    const active=activeRoster(),selected=active.find(e=>e.key===state.strength),all=sessions();
    if(!selected){state.strength='';return `<div class="cg-section-label"><span>Aktivne vaje programa</span><span>${active.length}</span></div><div class="cg-strength-list">${active.map(e=>{const series=compactStrengthSeriesV26(all,e.key),last=series.at(-1),trend=strengthTrend(last,series.at(-2));return `<button class="cg-strength-row" data-strength="${esc(e.key)}"><span><strong>${esc(e.name)}</strong><small>${esc(e.days.join(' · '))}</small></span><span class="cg-strength-last">${last?`<strong>${fmt(last.kg)} kg</strong><small>${trend}${shortDate(last.date)}</small>`:'<small>—</small>'}</span>${icon('right')}</button>`;}).join('')}</div><p class="cg-footnote">${active.length} aktivnih vaj programa. Neaktivne vaje in dnevi niso vključeni.</p>`;}
    const series=compactStrengthSeriesV26(all,state.strength);if(!series.some(p=>p.si===state.point))state.point=series.at(-1)?.si??-1;
    const p=series.find(p=>p.si===state.point),idx=series.findIndex(x=>x.si===state.point);
    return button('strength-back',icon('left')+' Vse aktivne vaje')+`<h2 class="cg-strength-title">${esc(selected.name)}</h2><p class="cg-sub">${esc(selected.days.join(' · '))}</p>`+(p?`<div class="cg-section-label"><span>Največja teža na trening · kg</span></div><div class="cg-strength-chart"><canvas id="cg-shell-strength" aria-label="Napredek ${esc(selected.name)}" role="img"></canvas></div><div class="cg-strength-readout">${button('strength-prev',icon('left'),'cg-icon',`aria-label="Prejšnji trening" ${idx<=0?'disabled':''}`)}<div class="cg-strength-readout-mid"><strong>${dateLabel(p.date)} · ${fmt(p.kg)} kg × ${p.reps}</strong><small>${p.count} serij · volumen ${fmt(p.volume)} kg</small></div>${button('strength-next',icon('right'),'cg-icon',`aria-label="Naslednji trening" ${idx>=series.length-1?'disabled':''}`)}</div>${p.flagged?'<p class="cg-small cg-danger">Ta trening vsebuje vrednost za pregled.</p>':''}${button('strength-history','Odpri ta trening v zgodovini','cg-add')}<p class="cg-footnote">Zabeležena teža, ne ocenjeni 1RM.</p>`:'<p class="cg-small cg-empty">Za to vajo še ni zabeleženih treningov. Graf se prikaže po prvem vnosu.</p>');
  }
  function weightView(){
    const entries=Object.entries(getBW()).filter(([,v])=>Number.isFinite(Number(v))&&Number(v)>0).sort((a,b)=>a[0].localeCompare(b[0])),phase=getBWPhaseContext(entries),average=avg7d(phase.entries),weekly=compactWeeklyWeightV27(phase.entries),last=entries.at(-1),verdict=weightVerdictV30(phase.type,weekly);
    const tiles=`<div class="cg-tiles"><div class="cg-tile"><span>7-dnevno povprečje</span><strong>${average===null?'—':fmt(average)} <small>kg</small></strong></div><div class="cg-tile"><span>Trend faze</span><strong>${weekly===null?'—':(weekly>0?'+':'')+fmt(weekly)+' kg/ted.'}</strong></div></div>`;
    const verdictBox=`<div class="cg-verdict cg-verdict-${verdict.tone}"><span class="cg-verdict-phase">${esc(phase.label)}${phase.start?' · od '+shortDate(phase.start):''}</span><p>${esc(verdict.text)}</p></div>`;
    const rangeButtons=`<div class="cg-range-seg">${[[30,'30 d'],[90,'90 d'],[0,'Vse']].map(([v,t])=>`<button type="button" data-weight-range="${v}" class="${state.weightDays===v?'selected':''}">${t}</button>`).join('')}</div>`;
    const chart=last?`<div class="cg-strength-chart"><canvas id="cg-shell-weight" role="img" aria-label="Meritve in sedemdnevni trend telesne teže"></canvas></div><div class="cg-chart-legend"><span><i class="cg-legend-dot"></i>Meritev</span><span><i class="cg-legend-line"></i>7-dnevno povprečje</span></div>`:'<p class="cg-small cg-empty">Vnesi prvo meritev za prikaz grafa.</p>';
    const today=dateKey(new Date()),todayEntry=entries.find(([d])=>d===today);
    const quick=todayEntry?button('weight-edit',`Danes ${fmt(todayEntry[1])} kg · uredi`,'cg-add cg-add-accent cg-weight-today',`data-date-key="${today}"`):button('weight-add','+ Vnesi današnjo težo','cg-add cg-add-accent cg-weight-today');
    const measEntries=Object.entries(getMeas()).sort((a,b)=>a[0].localeCompare(b[0]));
    const measBlock=`<div class="cg-section-label"><span>Telesne mere · cm</span></div>${button('meas-add','+ Vnesi telesne mere','cg-add')}`+(measEntries.length===0?'<p class="cg-small cg-empty">Še ni vnesenih telesnih mer.</p>':`<details><summary>Telesne mere · pregled in urejanje</summary>${measEntries.slice().reverse().map(([date,v])=>`<div class="cg-setrow"><span class="cg-setvalue">${dateLabel(date)}<small>${MEAS_FIELDS.filter(f=>v[f]).map(f=>`${f}: ${fmt(v[f])}cm`).join(' · ')||'—'}</small></span>${button('meas-edit','Uredi','cg-link',`data-date-key="${date}"`)}</div>`).join('')}</details>`);
    return tiles+quick+verdictBox+`<div class="cg-section-label"><span>Telesna teža · kg</span>${rangeButtons}</div>${chart}<details><summary>Meritve · pregled in urejanje</summary>${entries.slice().reverse().map(([date,v])=>`<div class="cg-setrow"><span class="cg-setvalue">${dateLabel(date)}<small>${fmt(v)} kg</small></span>${button('weight-edit','Uredi','cg-link',`data-date-key="${date}"`)}</div>`).join('')}</details>`+measBlock;
  }
  function editMeas(date=dateKey(new Date())){
    const old=getMeas(),expected=JSON.stringify(old),existing=old[date]||{};
    const fields=MEAS_FIELDS.map(f=>`<label>${esc(f)} (cm)<input type="number" inputmode="decimal" name="${esc(f)}" min="20" max="200" step="0.5" value="${existing[f]??''}"></label>`).join('');
    sheet('Telesne mere',`<label>Datum<input type="date" name="date" value="${date}" required></label>`+fields,async data=>{
      const next=getMeas();if(JSON.stringify(next)!==expected)throw Error('Meritve so se spremenile.');
      const d=data.get('date'),entry={};
      MEAS_FIELDS.forEach(f=>{const v=data.get(f);if(v!=='' && v!=null)entry[f]=Number(v);});
      if(Object.keys(entry).length===0)throw Error('Vnesi vsaj eno mero.');
      if(d!==date && next[d]!==undefined)throw Error('Na izbrani datum že obstajajo mere. Uredi jih v seznamu.');
      if(d!==date)delete next[date];
      next[d]=entry;
      commitStorageBatch([[LS.meas,JSON.stringify(next)]]);
      notify('Telesne mere shranjene.');
    });
  }
  function progress(){
    if(state.progress==='Zgodovina')return '<div class="cg-title-row"><div><h1 class="cg-progress-title">Zgodovina</h1></div></div>'+historyView();
    return `<div class="cg-title-row"><div><h1 class="cg-progress-title">Napredek</h1></div></div><div class="cg-seg">${['Teža','Moč'].map(p=>`<button data-progress="${p}" class="${state.progress===p?'selected':''}">${p}</button>`).join('')}</div>`+({'Teža':weightView,'Moč':strengthView}[state.progress]||weightView)();
  }
  function subHeader(title,sub){
    return `<div class="cg-shead">${button('settings-back',icon('left')+' Nastavitve','cg-shead-back')}<h1 class="cg-shead-title">${esc(title)}</h1>${sub?`<p class="cg-sub">${esc(sub)}</p>`:''}</div>`;
  }
  function phaseGuidelineCaptionV31(type){
    const g=WEIGHT_GUIDELINES_V30[type==='cut'?'cut':'bulk'],fmtSl=n=>Math.abs(n).toLocaleString('sl-SI',{maximumFractionDigits:2}),sign=type==='cut'?'−':'+';
    return `cilj ${sign}${fmtSl(g.min)} do ${sign}${fmtSl(g.max)} kg/teden`;
  }
  function programSummaryV31(){
    const meta=getProgramMetaV6(),cyc=getCyc().num;let days=0,exercises=0;
    meta.days.forEach((d,i)=>{if(d.deleted||d.active===false)return;days++;exercises+=dayListFor(i,cyc,cw).filter(e=>exerciseInProgramV36(e,cyc,cw)).length;});
    return {days,exercises};
  }
  function equipmentView(){const gym=getGym(),presets=[[20,'Olimpijska palica · 20 kg'],[15,'Olimpijska palica · 15 kg'],[10,'Kratka palica · 10 kg'],[8,'EZ palica · 8 kg'],['custom','Teža po meri']],kind=presets.some(([v])=>v===gym.bar)?gym.bar:'custom';return subHeader('Oprema in plošče')+`<form data-equipment-form class="cg-equipment-form"><label class="cg-checkline"><input type="checkbox" name="show" ${getV6Settings().plateCalculator!==false?'checked':''}> Pokaži kalkulator pri vaji s palico</label><label class="cg-field-label">Vrsta palice<select name="barKind">${presets.map(([v,t])=>`<option value="${v}" ${v===kind?'selected':''}>${t}</option>`).join('')}</select></label><label class="cg-field-label">Teža palice (kg)<input name="bar" type="number" min="1" max="50" step="0.25" value="${gym.bar}" ${kind!=='custom'?'readonly':''} required></label><label class="cg-field-label">Varovalke (par, kg)<input name="collars" type="number" min="0" max="10" step="0.25" value="${getCollars()}" required></label><div class="cg-section-label"><span>Razpoložljive plošče</span></div><div class="cg-plate-choices">${[1.25,2.5,5,10,15,20,25,50].map(p=>`<label class="cg-checkline"><input type="checkbox" name="plate" value="${p}" ${gym.plates.includes(p)?'checked':''}> ${fmt(p)} kg</label>`).join('')}</div><p class="cg-footnote">Označi teže plošč, ki so na voljo v tvojem fitnesu.</p><button type="submit" class="cg-action cg-full">Shrani opremo</button></form>`;}
  function sourceView(){const rows=historyRowsV24().filter(r=>(!state.flagged||r.reasons.length)&&(!state.query||(r.name+' '+r.source).toLowerCase().includes(state.query.toLowerCase())));return subHeader('Vsi zgodovinski viri','Treningi, posamezni vnosi in PR-ji')+`<form data-source-search><label class="cg-field-label">Vaja ali datum<input name="query" value="${esc(state.query)}" placeholder="Npr. bench ali 2026-09"></label><button class="cg-quiet" type="submit">Poišči</button></form><label class="cg-checkline"><input data-flagged type="checkbox" ${state.flagged?'checked':''}> Samo vrednosti za pregled</label><p class="cg-small">${rows.length} zapisov</p>${rows.slice(0,state.limit).map(r=>`<div class="cg-history-summary"><h2>${esc(r.name)}</h2><p class="cg-sub">${esc(r.source)}</p><div class="cg-setrow"><span class="cg-setvalue">${fmt(r.set.kg)} kg × ${esc(r.set.reps)}<small>RPE ${esc(r.set.rpe??'—')}</small></span><button class="cg-link" data-edit-ref="${refAttr(r.ref)}">Uredi</button></div>${r.reasons.map(s=>`<p class="cg-small cg-danger">${esc(s)}</p>`).join('')}</div>`).join('')}${rows.length>state.limit?button('source-more','Prikaži še 50'):''}${button('history-undo','Razveljavi zadnji popravek')}`;}
  function srow(act,title,caption,value,attrs=''){
    return button(act,`<span class="cg-srow-text"><strong>${esc(title)}</strong>${caption?`<small>${esc(caption)}</small>`:''}</span>${value?`<span class="cg-srow-value">${esc(value)}</span>`:''}${icon('right')}`,'cg-srow',attrs);
  }
  function settings(){
    if(state.settings==='equipment')return equipmentView();
    if(state.settings==='sources')return sourceView();
    if(state.settings==='history')return subHeader('Zgodovina','Datum → trening → vaja → serija')+historyView();
    if(state.settings==='phase'){
      const started=!!getBWPhaseContext([]).start;
      const startBtn=!started?button('phase-start','Nastavi datum začetka trenutne faze','cg-add'):'';
      const choices=`<div class="cg-choice-grid">${['cut','bulk'].map(p=>{const selected=getActiveProfile()===p;return `<button type="button" data-profile="${p}" class="cg-choice${selected?' selected':''}" aria-pressed="${selected}"><strong>${p==='cut'?'Cut':'Bulk'}</strong><small>${esc(phaseGuidelineCaptionV31(p))}</small></button>`;}).join('')}</div>`;
      const history=`<div class="cg-section-label"><span>Zgodovina faz</span></div><div class="cg-card">${getPhases().map((p,i)=>`<div class="cg-srow"><span class="cg-srow-text"><strong>${p.type==='bulk'?'Bulk':'Cut'}</strong><small>${esc(slDate(p.start))} → ${p.end?esc(slDate(p.end)):'zdaj'}</small></span>${button('phase-date','Uredi datum','cg-link',`data-index="${i}"`)}</div>`).join('')}</div>`;
      return subHeader('Faza telesne sestave','Faza določa cilj teže in trend. Tvoj seznam vaj ostane enak.')+startBtn+choices+'<p class="cg-footnote">Sprememba začne novo fazo danes. Ne vklopi 5/3/1 in ne menja izbranih vaj.</p>'+history;
    }
    if(state.settings==='backup'){
      const actions=`<div class="cg-backup-actions">${button('export','Prenesi varnostno kopijo (JSON)','cg-action cg-full')}${button('import','Obnovi iz datoteke','cg-quiet cg-full')}${button('snapshot','Shrani lokalno kopijo zdaj','cg-quiet cg-full')}</div>`;
      return subHeader('Varnostna kopija')+'<p class="cg-small">Izvozi datoteko JSON v telefon ali oblak. Lokalne kopije so v aplikaciji: ob brisanju podatkov aplikacije ali odstranitvi izginejo, zato ne nadomestijo zunanje kopije.</p>'+actions+'<div class="cg-section-label"><span>Lokalne kopije</span><span>zadnjih 12</span></div><p class="cg-small">»Obnovi« zamenja vse trenutne podatke s to kopijo. Trenutno stanje se prej samodejno shrani kot kopija »pred obnovo«.</p><div data-backup-list class="cg-card">Pridobivam seznam …</div>';
    }
    if(state.settings==='theme')return themeView();
    if(state.settings==='program50')return program50View();
    if(state.settings==='advanced'||state.settings==='alarm'||state.settings==='progression'||state.settings==='app')return advancedView(state.settings);
    const gym=getGym(),prog=programSummaryV31(),lastExt=localStorage.getItem(V6_KEYS.lastExternal),
      backupCaption=lastExt?`Zadnja kopija: ${new Date(lastExt).toLocaleDateString('sl-SI',{day:'numeric',month:'long',year:'numeric'})}`:'Še ni zunanje kopije. Izvozi JSON v telefon ali oblak.';
    const defaultRest=getDefaultRest(),alarm=getAlarmSettings(),rules=getV6Settings();
    const alarmCaption=[alarm.sound?'zvok':'',alarm.vibrate?'vibracija':'',alarm.notif?'obvestila':''].filter(Boolean).join(', ')||'vse izklopljeno';
    const group=(title,rows)=>`<div class="cg-section-label"><span>${title}</span></div><div class="cg-card">${rows}</div>`;
    const p50s=p50GetV42(),p50Caption=p50s?`${Object.keys(p50s.lifts).length} vaj · ${linkedP50CountV42(p50s)} povezanih s treningi`:'Uvozi vaje, 1RM in položaj iz aplikacije Program +50';
    const programCard=group('Program',srow('program50','Program +50',p50Caption)+srow('program','Program in vaje',`${prog.days} aktivnih dni · ${prog.exercises} aktivnih vaj · dodaj, zamenjaj, izbriši`)+srow('phase','Faza: Cut ali Bulk','Cilj teže in trend. Vaje ostanejo iste.',getActiveProfile()==='bulk'?'Bulk':'Cut')+srow('progression','Progresija in predlogi','Kdaj aplikacija predlaga več teže')+(programUses531V16()?srow('tm','5/3/1 · Training max','Osnovne vrednosti za izračun serij'):''));
    const trainingCard=group('Trening',srow('default-rest','Privzeti počitek','Velja za vaje brez lastnega počitka',defaultRest!=null?clock(defaultRest):'Po vrsti vaje')+srow('alarm','Zvok in opozorila ob koncu počitka',alarmCaption)+srow('equipment','Oprema in plošče',`Palica ${fmt(gym.bar)} kg · kalkulator ${rules.plateCalculator!==false?'vklopljen':'izklopljen'}`));
    const dataCard=group('Podatki',srow('backup','Varnostna kopija',backupCaption)+srow('history','Zgodovina in popravki','Uredi ali izbriši pretekli trening')+srow('pr-check','Preveri rekorde','Primerja shranjene rekorde z zgodovino')+srow('history-sources','Vsi viri in sumljivi vnosi','Treningi, posamezni vnosi in rekordi'));
    const appCard=group('Aplikacija',srow('wt-layout','Prikaz treninga','Preklopi med posamezno vajo in seznamom',classic()?'Seznam':'Posamezna vaja')+srow('theme','Barvna tema','Rdeča, Grafit, Modra ali Svetla',UI_THEMES_V41.find(t=>t.id===wtTheme()).name)+srow('app','Posodobitve, cikli in diagnostika','Nov cikel, preveri posodobitve, obnovi vnose'));
    return `<div class="cg-shead"><h1 class="cg-shead-title">Nastavitve</h1><p class="cg-sub">Workout Tracker · v${APP_VERSION}</p></div>${programCard}${trainingCard}${dataCard}${appCard}<p class="cg-footnote">Workout Tracker ${APP_VERSION} · tvoji podatki ostajajo v napravi.</p>`;
  }
  // Settings subpages that used to sit together under "Dodatna orodja". The
  // same <form data-advanced-form> saves alarm + progression rules, so each
  // subpage carries the other group's fields hidden and unchanged.
  function advancedView(which='app'){
    const alarm=getAlarmSettings(),rules=getV6Settings();
    const alarmFields=`${[['sound','Zvok ob koncu počitka'],['vibrate','Vibracija'],['notif','Obvestilo, tudi ko je zaslon ugasnjen']].map(([k,t])=>`<label class="cg-checkline"><input type="checkbox" name="${k}" ${alarm[k]?'checked':''}> ${t}</label>`).join('')}<label class="cg-field-label">Glasnost (%)<input name="volume" type="number" min="0" max="100" step="10" value="${alarm.volume}" required></label><label class="cg-field-label">Melodija<select name="melody">${[['default','Trije toni'],['gentle','Nežno'],['urgent','Pet tonov'],['bell','Zvonček']].map(([k,t])=>`<option value="${k}" ${alarm.melody===k?'selected':''}>${t}</option>`).join('')}</select></label>${[['smartRest','Pametni počitek (daljši po težkih serijah)'],['restWarning','Opozori, če je počitek prekratek']].map(([k,t])=>`<label class="cg-checkline"><input name="${k}" type="checkbox" ${rules[k]?'checked':''}> ${t}</label>`).join('')}`;
    const progressionFields=`<label class="cg-checkline"><input name="progression" type="checkbox" ${rules.progression?'checked':''}> Pametni predlogi teže</label>${[['rpeUp','Če je RPE pod to mejo, predlagaj več teže',6],['rpeDown','Če je RPE nad to mejo, predlagaj manj',7],['painStop','Pri tej bolečini (0–10) opozori',1]].map(([k,t,min])=>`<label class="cg-field-label">${t}<input name="${k}" type="number" min="${min}" max="10" step="0.5" value="${rules[k]}" required></label>`).join('')}<p class="cg-small">Povečanje predlaga šele, ko opraviš vse načrtovane delovne serije. Predlogi nikoli ne spreminjajo vaj.</p>`;
    const form=(visible,hidden)=>`<form data-advanced-form>${visible}<div hidden>${hidden}</div><button type="submit" class="cg-action cg-full">Shrani</button></form>`;
    if(which==='alarm')return subHeader('Zvok in opozorila','Kaj se zgodi, ko se počitek izteče.')+form(alarmFields,progressionFields)+(globalThis.WTRestNotifications?.requestAlarm?button('alarm-permission','Preveri dovoljenje za alarme','cg-quiet cg-full'):'');
    if(which==='progression')return subHeader('Progresija in predlogi','Kdaj aplikacija predlaga spremembo teže.')+form(progressionFields,alarmFields);
    const cycles=`<div class="cg-section-label"><span>Cikli</span></div><div class="cg-card"><p class="cg-small">Trenutni cikel: ${getCyc().num}. Nov cikel začne s tednom 1; stare serije in zgodovina ostanejo.</p>${button('cycle-new','Začni nov cikel','cg-settingsrow')}${programUses531V16()?`<p class="cg-small">5/3/1 · zamik TM: ${get531CycleOffset()} ciklov</p>${button('tm-advance','5/3/1: naslednji TM','cg-settingsrow')}${button('tm-reset','5/3/1: ponastavi zamik TM','cg-settingsrow')}`:''}</div>`;
    const app=`<div class="cg-section-label"><span>Aplikacija</span></div><div class="cg-card">${button('update','Preveri posodobitve','cg-settingsrow')}${button('draft-restore','Obnovi vnose pred novo izvedbo dneva','cg-settingsrow')}${button('diagnostics','Kopiraj tehnično diagnostiko','cg-settingsrow')}</div>`;
    return subHeader('Posodobitve, cikli in diagnostika')+cycles+app+`<p class="cg-footnote">${APP_VERSION} · tvoji podatki ostajajo v napravi.</p>`;
  }
  function chartTokensV30(){
    const cs=root?getComputedStyle(root):null,get=(name,fb)=>{const v=cs?cs.getPropertyValue(name).trim():'';return v||fb;};
    return {accent:get('--cg-accent','#ff3b3b'),muted:get('--cg-muted','#bba9a9'),line:get('--cg-line','#271818'),dim:get('--cg-dim','#8c7676')};
  }
  function chartOptions(){
    const t=chartTokensV30();
    return {responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},tooltip:{enabled:true,callbacks:{title:items=>items[0]?dateLabel(items[0].label):''}}},scales:{x:{grid:{display:false},ticks:{maxRotation:0,autoSkip:true,maxTicksLimit:4,color:t.muted,callback:function(v){const date=this.getLabelForValue(v);return new Date(date+'T12:00').toLocaleDateString('sl-SI',{day:'numeric',month:'numeric'});}}},y:{grace:'10%',ticks:{color:t.muted,maxTicksLimit:5,callback:v=>fmt(v)},grid:{color:t.line}}}};
  }
  function drawChart(){
    if(typeof Chart==='undefined')return;
    const strength=$('#cg-shell-strength'),weight=$('#cg-shell-weight'),t=chartTokensV30();
    if(strength){const series=compactStrengthSeriesV26(sessions(),state.strength),options=chartOptions();options.onClick=(_,points)=>{if(points.length){state.point=series[points[0].index].si;render();}};options.plugins.tooltip.callbacks.label=c=>`${fmt(c.raw)} kg × ${series[c.dataIndex].reps}`;chart=new Chart(strength,{type:'line',data:{labels:series.map(p=>p.date),datasets:[{data:series.map(p=>p.kg),borderColor:t.accent,backgroundColor:t.accent,pointRadius:series.map(p=>p.si===state.point?6:3),pointHitRadius:16,borderWidth:2.5,tension:.15}]},options});}
    if(weight){const entries=Object.entries(getBW()).sort((a,b)=>a[0].localeCompare(b[0])),view=bwChartWindowV25(entries,state.weightDays),options=chartOptions();options.plugins.tooltip.callbacks.label=c=>`${c.dataset.label}: ${fmt(c.raw)} kg`;chart=new Chart(weight,{type:'line',data:{labels:view.map(p=>p[0]),datasets:[{label:'Meritve',data:view.map(p=>Number(p[1])),borderColor:t.dim,backgroundColor:t.dim,pointRadius:2,pointHitRadius:10,showLine:false},{label:'7-dnevno povprečje',data:view.map(([d])=>avg7d(entries.filter(([date])=>date<=d))),borderColor:t.accent,backgroundColor:t.accent,pointRadius:0,borderWidth:2.5,tension:.2}]},options});}
  }
  // Step 19: local copies (IndexedDB snapshots) can be restored from here; the
  // current state is saved as a "pred obnovo" copy first, so a restore can be undone.
  function backupLabelV40(label){return ({auto:'samodejna',manual:'ročna','pred-obnovo':'pred obnovo','rollback-before-import':'pred uvozom datoteke','pred-p50':'pred uvozom Program +50'})[label]||label||'lokalna kopija';}
  // Counts what a person recognises: finished workouts, confirmed sets, weight entries (planned empty rows are not sets).
  function backupCountsV40(b){const sets=b&&b.sets&&typeof b.sets==='object'?Object.values(b.sets):[];return {sessions:Array.isArray(b?.sessions)?b.sessions.length:0,done:sets.reduce((n,rows)=>n+(Array.isArray(rows)?rows.filter(r=>r&&r.done===true).length:0),0),bw:b?.bw&&typeof b.bw==='object'?Object.keys(b.bw).length:0};}
  function backupWordsV40(c){const n=c.sessions,t=n===1?'trening':n===2?'treninga':n===3||n===4?'treningi':'treningov',d=c.done,sw=d===1?'serija':d===2?'seriji':d===3||d===4?'serije':'serij';return `${n} ${t} · ${d} ${sw}`;}
  const backupStatsCache=new Map();
  function backupStatsOf(b){if(backupStatsCache.has(b.id))return backupStatsCache.get(b.id);let st=null;try{st=backupCountsV40(JSON.parse(b.blob));}catch(e){st=null;}backupStatsCache.set(b.id,st);return st;}
  async function renderBackups(){const holder=$('[data-backup-list]');if(!holder)return;try{const list=await getAllBackups();if(!holder.isConnected)return;holder.innerHTML=list.map(b=>{const st=backupStatsOf(b);return `<div class="cg-srow cg-backup-row"><span class="cg-srow-text"><strong>${esc(new Date(b.date).toLocaleString('sl-SI',{day:'numeric',month:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'}))}</strong><small>${st?backupWordsV40(st)+' · ':'ni berljiva · '}${esc(backupLabelV40(b.label))} · ${b.sizeKB||'?'} KB</small></span><span class="cg-backup-row-actions">${button('backup-restore','Obnovi','cg-link',`data-index="${b.id}" ${st?'':'disabled'}`)}${button('backup-download','Shrani','cg-link',`data-index="${b.id}" aria-label="Shrani kopijo v telefon"`)}</span></div>`;}).join('')||'<p class="cg-small cg-empty">Ni lokalnih kopij. Nastanejo samodejno ob koncu treninga in pred spremembami programa, ali z gumbom zgoraj.</p>';}catch(e){holder.textContent=e.message;}}
  async function restoreLocalCopyV40(id){
    if(navigationLocked())throw Error('Najprej zaključi ali obnovi aktivni trening.');
    const item=(await getAllBackups()).find(x=>x.id===id);if(!item)throw Error('Te lokalne kopije ni več.');
    let backup;try{backup=JSON.parse(item.blob);}catch(e){throw Error('Lokalna kopija ni berljiva.');}
    const checked=validateBackupP1(backup);if(!checked.ok)throw Error('Lokalna kopija ni veljavna: '+checked.msg);
    const now=backupCountsV40({sessions:getSessions(),sets:getSets(),bw:getBW()}),then=backupCountsV40(backup),when=new Date(item.date).toLocaleString('sl-SI',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
    const text=`Obnovim podatke iz kopije ${when}?\n\nTreningi v zgodovini: ${now.sessions} → ${then.sessions}\nOpravljene serije: ${now.done} → ${then.done}\nMeritve teže: ${now.bw} → ${then.bw}\n\nVsi trenutni podatki (program, serije, zgodovina, nastavitve) se zamenjajo s to kopijo. Trenutno stanje prej shranim kot lokalno kopijo »pred obnovo«, da se lahko vrneš.`;
    if(!await ask(text,'Obnovi'))return;
    if(navigationLocked())throw Error('Najprej zaključi ali obnovi aktivni trening.');
    if(busy)return;busy=true;
    try{
      try{await saveBackupToIDB(await buildBackupJSON(false),'pred-obnovo',id);}catch(e){throw Error('Trenutnega stanja ni bilo mogoče shraniti, zato obnove nisem začel. ('+(e&&e.message||e)+')');}
      const timer=typeof currentTimerV6==='function'?currentTimerV6():null;if(timer)stopT(timer.key);
      await restoreBackupObjectP1(backup,{photos:false,mode:'replace'});
    }finally{busy=false;}
    // The restore re-runs the legacy showPage('workout'), which the shell maps to Trening: stay on this list instead.
    backupStatsCache.clear();draft.clear();state.active='';state.openRow='';state.focus=false;state.page='Nastavitve';state.settings='backup';
    notify(`Obnovljeno iz kopije ${when}. Prejšnje stanje je kopija »pred obnovo«.`);
  }
  function render(){
    if(!root)return;if(chart){chart.destroy();chart=null;}
    const oldPanel=$('.cg-fscroll'),oldFocusScroll=oldPanel?.scrollTop||0,wasActive=state.drawnExercise;
    const oldScroll=window.scrollY,route=[state.page,state.focus,state.settings,state.progress,state.strength].join('|');
    main.innerHTML=({Trening:workout,Program:program,Napredek:progress,Nastavitve:settings}[state.page]||workout)();
    root.dataset.focus=String(state.focus&&state.page==='Trening');nav.hidden=state.focus&&state.page==='Trening';
    const theme=wtTheme();if(theme==='rdeca'){delete root.dataset.cgTheme;delete document.documentElement.dataset.cgTheme;}else{root.dataset.cgTheme=theme;document.documentElement.dataset.cgTheme=theme;}
    root.dataset.view=state.page;
    root.dataset.classic=String(classic());
    wtNav();
    if(state.page==='Trening'&&state.active!==state.drawnExercise){
      state.drawnExercise=state.active;
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        $('.wt-log,.cg-fscroll')?.animate([{opacity:.55,translate:'5px 0'},{opacity:1,translate:'0 0'}],{duration:160,easing:'ease-out'});
    }
    if(route!==renderedRoute&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      main.animate([{opacity:.42,translate:'0 6px'},{opacity:1,translate:'0 0'}],{duration:185,easing:'ease-out'});
    const e=activeExercise();for(const [selector,set] of [['[data-prescription]',prescriptionOpen]]){const d=$(selector);if(d&&e)d.addEventListener('toggle',()=>{if(d.open)set.add(e.key);else set.delete(e.key);});}
    updatePlates();drawChart();renderBackups();
    if(route!==renderedRoute){window.scrollTo({top:0});renderedRoute=route;}else window.scrollTo({top:oldScroll});
    const panel=$('.cg-fscroll');
    if(panel&&oldPanel&&wasActive===state.active)panel.scrollTop=oldFocusScroll;
    if(lastLoggedV41&&lastLoggedV41.at!==state.revealedAt){
      state.revealedAt=lastLoggedV41.at;
      requestAnimationFrame(revealNextSet);
    }
  }
  function revealNextSet(){
    if(state.page!=='Trening'||dialog.open)return;
    const row=$('.cg-setrow2.current')||$('.cg-log-footer');
    if(!row)return;
    const panel=$('.cg-fscroll'),bar=$('.cg-rest');
    const limit=panel?panel.getBoundingClientRect().bottom:(bar||nav).getBoundingClientRect().top;
    const offset=row.getBoundingClientRect().bottom+15-limit;
    if(offset>0)(panel||window).scrollBy({top:offset,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  function queue(){if(queued||!root)return;queued=true;requestAnimationFrame(()=>{queued=false;const focused=root.getRootNode().activeElement;if(!dialog.open&&!(main.contains(focused)&&focused?.matches('input,textarea,select')))render();});}
  function updatePlates(){const el=$('.cg-plates'),e=activeExercise(),vz=$('[data-loadviz]');if(e?.p50&&vz){const f=$('[data-field="kg"]');vz.innerHTML=loadVizV46(e.p50.lift,f?.value||f?.placeholder||'');}if(!el||!e)return;if(getV6Settings().plateCalculator===false){el.innerHTML=button('equipment','Kalkulator plošč je izklopljen · nastavi');return;}const field=$('[data-field="kg"]');
    const kg=Number(field?.value||field?.placeholder||valuesFor(e).kg),p=calcPlatesFor(kg);el.innerHTML=`${p?`Na stran: ${esc(p.each)}<br>Palica ${fmt(p.bar)} kg · skupaj ${fmt(p.total)} kg`:kg>0?'Teže ni mogoče sestaviti z izbranimi ploščami.':'Vnesi težo za izračun plošč.'} ${button('equipment','Oprema')}`;}
  function closeSheet(cancel=true){dialog.close();const callback=modalCancel;modalSave=null;modalCancel=null;if(cancel&&callback)callback();}
  function sheet(title,body,save,ok='Shrani',cancel,soloOk=false){
    if(dialog.open)closeSheet(true);modalSave=save;modalCancel=cancel;
    dialog.innerHTML=`<form class="cg-sheet"><div class="cg-dialog-title"><h2>${esc(title)}</h2>${soloOk?'':button('modal-close',icon('x'),'cg-icon','aria-label="Zapri"')}</div>${body}<p class="cg-form-error" role="alert"></p><div class="cg-sheet-actions">${soloOk?'':button('modal-close','Prekliči','cg-quiet')}<button type="submit" class="${soloOk?'cg-quiet':'cg-action'}">${esc(ok)}</button></div></form>`;
    dialog.showModal();dialog.querySelector('form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget;if(!form.reportValidity())return;const submit=form.querySelector('[type="submit"]');submit.disabled=true;const fn=modalSave;try{await fn(new FormData(form));if(modalSave===fn){closeSheet(false);render();}}catch(error){form.querySelector('[role="alert"]').textContent=error.message;}finally{submit.disabled=false;}});
  }
  function ask(text,ok='Potrdi'){return new Promise(resolve=>sheet('Potrditev',`<p class="cg-small" style="white-space:pre-wrap">${esc(text)}</p>`,()=>resolve(true),ok,()=>resolve(false)));}
  const setFields=s=>`<div class="cg-modal-fields"><div class="cg-two-fields"><label>Teža (kg)<input name="kg" type="number" inputmode="decimal" min="0" max="2000" step="any" value="${esc(s.kg??'')}" required></label><label>Ponovitve<input name="reps" type="number" inputmode="numeric" min="1" max="1000" step="1" value="${esc(s.reps??'')}" required></label></div><label>RPE (neobvezno)<input name="rpe" type="number" inputmode="decimal" min="1" max="10" step="0.5" value="${esc(s.rpe??'')}"></label></div>`;
  function historyData(){return {sets:getSets(),sessions:getSessions(),prs:getPRs()};}
  function commitHistory(before,next){commitStorageBatch(historyCommitEntriesV35(before,next));}
  function editRef(ref,workout=false){
    if(!workout)guardProgram();const before=historyData(),row=historyTargetV24(before,ref);if(!row)throw Error('Zapisa ni več.');const expected=JSON.stringify(row),name=ref.kind==='session'?before.sessions[ref.si].exercises[ref.ei].name:row.exName||(workout?activeExercise()?.name:ref.kind==='pr'?'PR '+ref.key:'Stara vaja');
    sheet(workout?'Uredi opravljeno serijo':'Uredi zgodovinski zapis',`<p class="cg-small">${esc(name)}</p>${workout?'':`<label>Ime vaje<input name="name" value="${esc(name)}" maxlength="160" required></label>`}${setFields(row)}`,data=>{
      if(!workout)guardProgram();const fresh=historyData(),next=historyCorrectionV24(fresh,ref,expected,{kg:data.get('kg'),reps:data.get('reps'),rpe:data.get('rpe'),name:workout?name:data.get('name')});commitHistory(fresh,next);if(workout){window.WTFocusPatchV10.syncFromStorage(ref.key);showDay(cd);}notify('Popravek shranjen. Drugi viri ostanejo nespremenjeni.');
    });
  }
  function savePlanAction(e,action,refresh=true){
    if(!currentRows().some(x=>x.key===e.key))throw Error('Trening se je spremenil.');
    const keep=draft.get(e.key);compactCommitPlanV27(e.key,e.target,JSON.stringify(e.rows),action,e.name);draft.delete(e.key);window.WTFocusPatchV10.syncFromStorage(e.key);
    // Planning another set must not wipe what was typed for the current set.
    const pending=window.WTFocusPatchV10.readPending(e.key);if(keep&&pending&&!pending.complete&&keep.index===pending.setIndex)draft.set(e.key,keep);
    if(refresh){showDay(cd);setGymFocus(e.key,false);}
  }
  function addPlanned(){const e=activeExercise(),last=e.rows.at(-1)||valuesFor(e);sheet('Dodaj načrtovane serije',`<p class="cg-small">${esc(e.name)} · vpis vnaprej</p><label>Število novih serij<input name="count" type="number" min="1" max="${30-e.target}" value="1" required></label><label>Teža za nove serije (kg)<input name="kg" type="number" min="0" max="2000" step="any" value="${esc(last.kg??'')}" required></label><label>Ponovitve<input name="reps" type="number" min="1" max="1000" value="${esc(last.reps||8)}" required></label>`,data=>{savePlanAction(e,{type:'add',count:Number(data.get('count')),kg:data.get('kg'),reps:data.get('reps')});notify('Serije pripravljene. Vsako težo lahko še spremeniš.');},'Dodaj');}
  function editRestSheet(){const e=activeExercise();sheet('Počitek',`<p class="cg-small">${esc(e.name)}</p><div class="cg-rest-presets">${[60,90,120,180].map(n=>`<button type="button" class="cg-quiet" data-rest-preset="${n}">${clock(n)}</button>`).join('')}</div><div class="cg-two-fields"><label>Minute<input type="number" name="minutes" min="0" max="15" value="${Math.floor(e.rest/60)}" required></label><label>Sekunde<input type="number" name="seconds" min="0" max="59" value="${e.rest%60}" required></label></div>`,data=>{const n=Number(data.get('minutes'))*60+Number(data.get('seconds'));if(n<5||n>900)throw Error('Počitek mora biti 5–900 sekund.');const rests=getCustomRest();rests[e.item.id||e.name]=n;if(!safeSetRaw('wt_custom_rest',JSON.stringify(rests)))throw Error('Počitek ni shranjen.');const t=currentTimerV6();if(t?.key===e.key)startT(e.key,n);notify('Počitek shranjen.');});}
  function exerciseMenu(){
    const e=activeExercise();if(!e)return;
    const removable=compactCanRemoveExerciseV34(e.rows),doneNote='Ima zabeležene serije. Najprej jih razveljavi.';
    const item=(act,title,sub,cls,enabled=true)=>`<button type="button" class="cg-menu-item${cls?' '+cls:''}" data-act="${act}" ${enabled?'':'disabled'}><strong>${title}</strong><small>${sub}</small></button>`;
    const phase=e.p50&&baseSpecV21(e.p50.program.id)?item('p50-lift',e.p50.base?'Končaj bazo in začni nov cikel':'Začni bazo zdaj',navigationLocked()?'Najprej zaključi trenutni trening.':'Odpri nastavitve in potrdi prehod za ta dvig.','',!navigationLocked()).replace('data-act="p50-lift"',`data-act="p50-lift" data-lift="${esc(e.p50.lift.id)}"`):'';
    sheet(e.name,`<div class="cg-menu">${phase}${item('exercise-info','Opis, plošče in bolečina','Navodilo vaje in kalkulator plošč')}${item('rest-settings','Počitek · '+clock(e.rest),'Velja samo za to vajo')}${e.p50||e.p50Off?item('p50-skip',e.p50Off?'Danes spet po Program +50':'Danes brez Program +50',e.p50Off?'Vrne predpisane serije in teže.':'Ta trening po svoje. Program ostane na istem treningu, 1RM se ne spremeni.','',true).replace('data-act="p50-skip"',`data-act="p50-skip" data-key="${esc(e.key)}"`):''}${item('exercise-note',e.item?.note?'Uredi opombo':'Dodaj opombo',e.item?.note?esc(String(e.item.note).slice(0,60)):'Npr. nastavitev sedeža ali ročaj. Vidna med treningom.')}${item('exercise-add','Dodaj vajo v ta trening','Na konec treninga. Samo danes ali v program.')}${item('exercise-remove-week','Odstrani iz tega treninga',removable?`Samo teden ${cw+1}. Vrneš jo na seznamu vaj.`:doneNote,'cg-menu-danger',removable)}${item('exercise-disable','Izključi iz programa',removable?'Vsi tedni. Zgodovina ostane. Vključiš jo v Programu.':doneNote,'cg-menu-danger',removable)}</div><p class="cg-footnote">Opravljene serije in zgodovina ostanejo shranjene.</p>`,()=>{},'Zapri',undefined,true);
  }
  function editExerciseNoteV41(){
    const e=activeExercise();if(!e)return;const id=e.item.id,di=cd,ei=e.ei;
    sheet(e.name,`<label>Opomba<textarea name="note" maxlength="200" rows="3" placeholder="Npr. sedež 4, širok ročaj">${esc(e.item.note||'')}</textarea></label><p class="cg-footnote">Velja za to vajo v vseh tednih. Prazno polje opombo izbriše.</p>`,async data=>{
      const all=getDayLists(),it=all[di]?.[ei];if(!it||it.id!==id)throw Error('Vaja ni več na tem dnevu.');
      const note=plainImportedText(data.get('note')||'',200).trim();if(note)it.note=note;else delete it.note;
      if(!saveDayLists(all))throw Error('Opomba ni shranjena.');showDay(cd);notify(note?'Opomba shranjena.':'Opomba izbrisana.');
    });
  }
  function workoutSummaryV41(record,p50Changes=[]){
    const d=workoutSummaryDataV41(record,getSessions()),kg=n=>`${fmt(n)} kg`,sign=n=>n>0?'+'+fmt(n):n<0?'−'+fmt(Math.abs(n)):'±0';
    const serij=n=>n===1?'serija':n===2?'seriji':n===3||n===4?'serije':'serij';
    const stats=`<div class="cg-summary-stats"><div><strong>${d.durationMin>=60?`${Math.floor(d.durationMin/60)} h ${d.durationMin%60} min`:`${d.durationMin} min`}</strong><span>trajanje</span></div><div><strong>${d.sets}</strong><span>${serij(d.sets)}</span></div><div><strong>${fmt(d.tonnage)}</strong><span>kg tonaže</span></div></div>`;
    const cmp=d.prev?`<p class="cg-summary-line">Glede na prejšnji ${esc(d.prev.dayName||'trening')} (${esc(dateLabel(d.prev.date))}): <b>${sign(d.prev.dSets)}</b> ${serij(Math.abs(d.prev.dSets))}, <b>${sign(d.prev.dTonnage)} kg</b> tonaže.</p>`:'<p class="cg-summary-line">Prvi zabeležen trening tega dne.</p>';
    const prs=d.records.length?`<div class="cg-summary-prs"><p class="cg-section-label"><span>Novi rekordi teže</span></p>${d.records.map(r=>`<p class="cg-summary-pr"><b>${esc(r.name)}</b> ${kg(r.kg)} <small>prej ${kg(r.prev)}</small></p>`).join('')}</div>`:'';
    const p50=p50Changes.length?`<div class="cg-summary-prs"><p class="cg-section-label"><span>Program +50</span></p>${p50Changes.map(c=>`<p class="cg-summary-pr"><b>${esc(c.name)}</b> ${c.skipped?esc(c.from):`${esc(c.from)} → ${esc(c.to)}`} <small>${esc(c.label)}</small></p>`).join('')}</div>`:'';
    sheet(`${record.dayName||'Trening'} končan`,stats+cmp+prs+p50+`<p class="cg-small">${d.exercises} ${d.exercises===1?'vaja':d.exercises===2?'vaji':d.exercises<5?'vaje':'vaj'} z opravljenimi serijami. Trening je shranjen v zgodovini.</p>`+button('summary-history','Odpri v zgodovini','cg-quiet cg-full',`data-summary-date="${esc(record.date||'')}"`),()=>{},'Zapri',undefined,true);
  }
  function linkedP50CountV42(st){const ids=new Set();Object.values(getDayLists()||{}).forEach(rows=>(rows||[]).forEach(it=>{if(it&&it.p50&&st.lifts[it.p50.lift])ids.add(it.p50.lift);}));return ids.size;}
  function p50LinksV42(liftId){const out=[],meta=getProgramMetaV6(),cyc=getCyc().num;Object.entries(getDayLists()||{}).forEach(([di,rows])=>(rows||[]).forEach(it=>{if(it&&it.p50&&it.p50.lift===liftId&&!meta.days[di]?.deleted)out.push(`${meta.days[di]?.name||'Dan '+(Number(di)+1)} · ${dispNameForItem(it,cyc,cw)}`);}));return out;}
  function blockCaptionV21(lift){
    const b=blockForV21(lift);
    if(!b)return '';
    if(b.done!==null)return (lift.programId==='w531'?'4. cikel · ':'')+'baza '+(b.done+1)+'/'+(b.weeks*b.perWeek);
    return lift.programId==='w531'?'cikel '+(b.cycles+1)+'/3':'';
  }
  function blockCardV21(pl){
    const b=pl.base,kg=pl.sets[0].kg;
    const kgLabel=kg===''?'Preveri opremo':fmt(kg)+' kg';
    const name=pl.lift.programId==='w531'?'5/3/1 · 4. cikel':'+50 lbs';
    const warn=kg===''?'Za 70–80 % ni ustrezne teže. Preveri 1RM in plošče.':'Pusti 2–3 ponovitve v rezervi. Po potrebi znižaj težo.';
    return `<section class="wt-base">
      <div><strong>${name} · Baza</strong><span>Vadba ${pl.index+1}/${pl.total}</span></div>
      <div class="wt-base-track" aria-hidden="true">${pl.total>16?`<i class="wt-block-bar" style="--pct:${100*pl.index/pl.total}%"></i>`:Array.from({length:pl.total},(_,i)=>`<i class="${i===pl.index?'now':i<pl.index?'done':''}"></i>`).join('')}</div>
      <div><b>${kgLabel} · 4 × ${b.range}</b><span>${fmt(b.pct)} % od ${fmt(pl.basis)} kg</span></div>
      <p>${b.week}. teden od ${b.weeks} · ${warn}</p>
    </section>`;
  }
  function blockGuideV21(){
    return `<details class="wt-guide"><summary>Kako deluje baza?</summary>
      <p><b>+50 lbs</b> · Po 14. treningu privzeto sledijo 4 tedni po 4 × 8–10. Aplikacija za bazo privzeto vzame višjo vrednost med programskim 1RM in najtežjim opravljenim dvigom tega cikla. Za nov cikel od te osnove odšteje 5 ali 7,5 kg. Osebni rekord se ohrani.</p>
      <p><b>5/3/1</b> · Po treh štiritedenskih ciklih je četrti cikel privzeto dvotedenska baza s 4 × 6–8. Nato se začne prvi cikel z zadnjim TM.</p>
      <p>Trajanje in pogostost lahko prilagodiš pri vsakem dvigu ali bazo izklopiš. Štejejo končane vadbe istega dviga. Dve vadbi na teden pomenita osem vadb v štirih tednih. Med bazo se maksimuma ne spreminjata.</p>
      <p>Cilj je 70–80 % vpisanega 1RM. Po težkem bloku začni na spodnji meji in ohrani 2–3 ponovitve v rezervi. Če si še utrujen, najprej zmanjšaj obseg.</p>
    </details>`;
  }
  function phaseToolsV22(lift,programId,b){
    const same=lift.programId===programId,ending=b.done!==null;
    const label=ending?'Začni nov cikel':'Začni bazo zdaj';
    if(!same&&programId!=='plus50')return '';
    const progress=ending?'Baza · opravljeno '+b.done+'/'+(b.weeks*b.perWeek):'Naslednji trening';
    const best=same&&programId==='plus50'?bestPlus50V221(lift,p50GetV42()):null;
    const source=best?`<div class="wt-best"><span>Najvišji dvig · trening ${best.workout}</span><strong>${fmt(best.kg)} kg × ${best.reps}</strong></div>
      ${ending?'':`<label class="cg-checkline wt-peak-choice"><input type="checkbox" name="useBest" ${b.useBest?'checked':''}> Uporabi višjo od obeh vrednosti</label>`}`:'';
    const drop=programId==='plus50'?`${source}<p class="wt-basis" data-peak-basis></p><fieldset class="wt-drop"><legend>Odbitek za nov cikel</legend>
      ${[5,7.5].map(v=>`<label><input type="radio" name="restartDrop" value="${v}" ${b.dropKg===v?'checked':''}><span>−${fmt(v)} kg</span></label>`).join('')}
      </fieldset><p class="wt-after" data-restart-preview aria-live="polite"></p>`:'';
    return `<section class="wt-phase-tools" data-phase-tools>
      ${same?`<div class="wt-phase-top"><strong>${ending?progress:esc(p50WorkoutV42(lift,p50GetV42()).workout.name)}</strong>
        ${button('phase-early',label,'wt-phase-btn',navigationLocked()?'disabled':'')}</div>
        <p data-phase-note>${navigationLocked()?'Najprej zaključi aktivni trening.':''}</p>`:''}
      ${drop}
    </section>`;
  }
  function previewPhaseV22(form,lift){
    const fields=form.elements,programId=fields.namedItem('program').value;
    const area=form.querySelector('[data-phase-tools]');
    const submit=form.querySelector('[type=submit]');
    submit.textContent='Shrani';
    if(!area){fields.namedItem('oneRm').readOnly=false;return;}
    const source=programId===lift.programId?blockForV21(lift):null;
    const wasBase=source?.done!=null,base=fields.namedItem('blockPhase').value==='base';
    const changed=!!source&&wasBase!==base;
    const btn=area.querySelector('[data-act=phase-early]'),note=area.querySelector('[data-phase-note]');
    if(btn){
      btn.textContent=changed?'Prekliči prehod':wasBase?'Začni nov cikel':'Začni bazo zdaj';
      if(!navigationLocked()){
        note.textContent=changed&&!base?'Preostale vadbe baze se preskočijo. Sledi prvi trening novega cikla.':'';
      }
      if(changed)submit.textContent=base?'Potrdi bazo':'Potrdi nov cikel';
    }
    const next=fields.namedItem('next');
    next.closest('label').hidden=base||changed;
    fields.namedItem('oneRm').readOnly=!!(changed&&wasBase&&programId==='plus50');
    if(base&&changed&&note)note.textContent='Baza se začne z vadbo '+(Number(fields.namedItem('blockNext').value)+1)+'. Dosedanji rezultati ostanejo shranjeni.';
    const preview=area.querySelector('[data-restart-preview]');
    if(!preview)return;
    const rm=Number(fields.namedItem('oneRm').value);
    const useBest=fields.namedItem('useBest')?.checked??source?.useBest??true;
    const ref={...lift,programId,oneRm:wasBase?lift.oneRm:rm,block:wasBase?lift.block:{useBest},loadMode:fields.namedItem('load').value,barWeight:Number(fields.namedItem('bar').value)};
    const change=restartPlanV22(ref,Number(fields.namedItem('restartDrop').value),source?p50GetV42():null);
    const basis=area.querySelector('[data-peak-basis]');
    const pos=base?Number(fields.namedItem('blockNext')?.value)||0:0;
    const week=Math.floor(pos/(Number(fields.namedItem('blockFreq')?.value)||1));
    const steps=baseSpecV21(programId).pct;
    const pct=Number(fields.namedItem('blockPct')?.value)||steps[Math.min(week,steps.length-1)];
    const kg=change.before>0&&change.before<=2000&&ref.barWeight>=0&&ref.barWeight<=100?baseWeightV21({...ref,oneRm:change.before},pct,getGym().plates):null;
    basis.textContent=fields.namedItem('blockEnabled')?.checked&&!wasBase?'Osnova za bazo · '+fmt(change.before)+' kg'+(kg==null?'':'  ·  '+fmt(pct)+' % ≈ '+fmt(kg)+' kg'):'';
    preview.textContent=change.valid?`1RM novega cikla · ${fmt(change.before)} → ${fmt(change.after)} kg`:'Za ta odbitek je 1RM prenizek.';
    preview.classList.toggle('cg-danger',!change.valid);
  }
  function selectPhaseV22(form,lift){
    const fields=form.elements,b=blockForV21(lift),wasBase=b.done!==null;
    const phase=fields.namedItem('blockPhase'),enabled=fields.namedItem('blockEnabled'),pos=fields.namedItem('blockNext');
    const changed=wasBase!==(phase.value==='base');
    if(!changed){
      form.wtPrev={phase:phase.value,enabled:enabled.checked,pos:pos.value,next:fields.namedItem('next').value};
      enabled.checked=true;
      phase.value=wasBase?'0':'base';pos.value='0';
      fields.namedItem('next').selectedIndex=0;
    }else{
      const old=form.wtPrev;
      phase.value=old?.phase??(wasBase?'base':String(b.cycles));
      enabled.checked=old?.enabled??b.enabled;
      pos.value=old?.pos??String(b.done||0);
      fields.namedItem('next').value=old?.next??lift.nextWorkoutId;
      form.wtPrev=null;
    }
    phase.dispatchEvent(new Event('change',{bubbles:true}));
  }

  function blockFieldsV21(lift,programId,sel){
    const spec=baseSpecV21(programId);
    if(!spec)return '';
    const b=normalizeBlockV21(programId,programId===lift.programId?lift.block:null);
    const is531=programId==='w531',count=b.weeks*b.perWeek;

    const options=is531?[[0,'1. cikel'],[1,'2. cikel'],[2,'3. cikel'],['base','4. cikel · baza']]:[[0,'14 treningov'],['base','Baza po 14. treningu']];
    return `${phaseToolsV22(lift,programId,b)}<div class="wt-block-edit">
      <label class="wt-base-toggle"><span><strong>Baza</strong><small>${is531?'Po treh ciklih 5/3/1':'Po 14. treningu +50'}</small></span><input type="checkbox" role="switch" aria-label="Baza" name="blockEnabled" ${b.enabled?'checked':''}></label>
      <p data-off-hint hidden>Po zaključku takoj sledi nov običajni cikel.</p>
      <div data-base-options>
        <div class="cg-two-fields">
          <label>Tedni baze<input type="number" inputmode="numeric" name="blockWeeks" min="1" max="52" step="1" required value="${b.weeks}"></label>
          <label>Vadbe na teden${sel('blockFreq',[1,2,3,4].map(n=>[n,n+' ×']),b.perWeek)}</label>
        </div>
        <p data-base-hint aria-live="polite"></p>
        <label>Breme za 4 × ${spec.low}–${spec.high}${sel('blockPct',[['','Po tednih'],...[70,72.5,75,77.5,80].map(n=>[n,fmt(n)+' % 1RM'])],b.override??'')}</label>
        <p data-base-targets></p>
      </div>
      <label>Faza${sel('blockPhase',options,b.done===null?b.cycles:'base')}</label>
      <label data-base-position>Naslednja vadba baze${sel('blockNext',Array.from({length:count},(_,i)=>[i,(i+1)+' / '+count]),b.done??0)}</label>

    </div>`;
  }
  function bindBlockEditorV21(lift,programs,sel){
    const form=dialog.querySelector('form'),fields=form.elements;
    const sync=()=>{
      const hint=form.querySelector('[data-base-hint]'),next=fields.namedItem('next');
      if(!hint){next.closest('label').hidden=false;previewPhaseV22(form,lift);return;}
      const enabled=fields.namedItem('blockEnabled').checked,phase=fields.namedItem('blockPhase');
      const option=phase.querySelector('[value="base"]');
      option.disabled=option.hidden=!enabled;
      if(!enabled&&phase.value==='base')phase.value='0';
      phase.closest('label').hidden=!enabled&&fields.namedItem('program').value!=='w531';
      const base=enabled&&phase.value==='base';
      next.closest('label').hidden=base;
      form.querySelector('[data-base-options]').hidden=!enabled;
      form.querySelector('[data-off-hint]').hidden=enabled;
      form.querySelector('[data-base-position]').hidden=!base;
      const duration=fields.namedItem('blockWeeks'),weeks=Number(duration.value);
      duration.required=enabled;
      if(!enabled&&!duration.validity.valid)duration.value=duration.defaultValue;
      if(!enabled||!Number.isInteger(weeks)||weeks<1||weeks>52){
        previewPhaseV22(form,lift);hint.textContent='Izberi od 1 do 52 tednov.';return;
      }
      const freq=Number(fields.namedItem('blockFreq').value),count=freq*weeks;
      const position=fields.namedItem('blockNext'),pct=fields.namedItem('blockPct').value;
      if(position.dataset.freq!==String(freq)||position.options.length!==count){
        const index=Math.min(count-1,Number(position.value));
        position.replaceChildren(...Array.from({length:count},(_,i)=>new Option((i+1)+' / '+count+' · '+(1+Math.floor(i/freq))+'. teden',String(i))));
        position.value=String(index);position.dataset.freq=String(freq);
      }
      previewPhaseV22(form,lift);
      const spec=baseSpecV21(fields.namedItem('program').value);
      const schedule=spec.pct.slice(0,weeks).map(fmt).join(' → ')+(weeks>spec.pct.length?' → … 75':'');
      const word={1:'vadba',2:'vadbi',3:'vadbe',4:'vadbe'}[count%100]||'vadb';
      hint.textContent=weeks+' × '+freq+' = '+count+' '+word+' baze';
      form.querySelector('[data-base-targets]').textContent=(pct?fmt(pct):schedule)+' % 1RM';
    };
    fields.namedItem('program').addEventListener('change',ev=>{
      const program=programs[ev.target.value];form.wtPrev=null;
      const next=fields.namedItem('next');
      next.replaceChildren(...program.workouts.map(w=>new Option(w.name,w.id)));
      if(lift.programId===program.id)next.value=lift.nextWorkoutId;
      form.querySelector('[data-base-fields]').innerHTML=blockFieldsV21(lift,program.id,sel);
      sync();
    });
    form.addEventListener('change',sync);
    form.addEventListener('input',ev=>{if(['oneRm','blockWeeks','bar'].includes(ev.target.name))sync();});
    form.addEventListener('click',ev=>{
      if(!ev.target.closest('[data-act=phase-early]'))return;
      ev.stopPropagation();selectPhaseV22(form,lift);
    });
    sync();
  }
  function saveBlockEditorV21(x,program,data){
    const old=x.programId===program.id?blockForV21(x):null;
    const hadBest=old&&bestPlus50V221(x,p50GetV42());
    x.programId=program.id;
    x.nextWorkoutId=program.workouts.find(w=>w.id===data.get('next'))?.id||program.workouts[0].id;
    const spec=baseSpecV21(x.programId);
    if(!spec){delete x.block;return;}
    const enabled=data.has('blockEnabled');
    const weeks=Number(data.get('blockWeeks'))||spec.weeks;
    const stage=data.get('blockPhase');
    const perWeek=Number(data.get('blockFreq'))||spec.perWeek;
    const done=stage==='base'?Number(data.get('blockNext')):null;
    const cycles=stage==='base'?3:Number(stage);
    const dropKg=Number(data.get('restartDrop'));
    const useBest=old?.done!=null?old.useBest:(data.has('useBest')||!hadBest);
    const peakChecked=done!=null&&old?.peakChecked===true;
    const peakRm=done===null?null:old?.done!=null?(old.peakRm??x.oneRm):x.oneRm;
    x.block=normalizeBlockV21(x.programId,{enabled,weeks,perWeek,cycles,done,override:Number(data.get('blockPct')),dropKg,peakRm,useBest,peakChecked});
    if(done!==null)x.nextWorkoutId=program.workouts[0].id;
    if(enabled&&!(x.oneRm>0))throw Error('Za izračun baze vpiši svoj 1RM.');
    if(x.programId==='w531'&&!(x.trainingMax>0))throw Error('Vpiši tudi trening maksimum (TM).');
  }

  function program50View(){
    const st=p50GetV42();
    const intro='<p class="cg-small">Za vsak dvig posebej izberi program, 1RM in pogostost vadbe. Napredek se zabeleži, ko zaključiš trening.</p>'+blockGuideV21();
    if(!st)return subHeader('Program +50','+50 lbs in 5/3/1 z bazo')+intro+'<p class="cg-small">Odpri Program, izberi vajo in v polju Program +50 dodaj nov dvig z 1RM.</p>'+button('program','Odpri program','cg-action cg-full')+'<div class="cg-card"><p class="cg-small">V aplikaciji Program +50 odpri Več → Podatki → <b>Kopiraj JSON</b> → <b>Kopiraj vse</b>, nato tukaj tapni »Prilepi kopijo« in prilepi besedilo.</p>'+button('p50-paste','Prilepi kopijo Program +50','cg-action cg-full')+button('p50-import','Izberi datoteko .json','cg-quiet cg-full')+'</div>';
    const rows=st.order.map(id=>{const l=st.lifts[id],{program,workout,index,total,base}=p50WorkoutV42(l,st),links=p50LinksV42(id),b=blockForV21(l);
      const cycle=program.id==='w531'&&!base?' · '+blockCaptionV21(l):'';
      const info=b&&!base?(b.enabled?' · Baza '+b.weeks+' × '+b.perWeek:' · Baza izklopljena'):'';
      return srow('p50-lift',l.name,`${program.name.split(' · ')[0]}${cycle} · ${workout.name} (${index+1}/${total})${info} · ${links.length?links.join(', '):'ni povezana s treningom'}`,'',`data-lift="${esc(id)}"`);}).join('');
    return subHeader('Program +50','Programi za posamezne vaje.')+intro+`<div class="cg-section-label"><span>Vaje</span><span>tapni za urejanje</span></div><div class="cg-card">${rows}</div>`+'<p class="cg-footnote">Vajo povežeš tudi v Program → uredi vajo → Program +50. Isti dvig lahko povežeš z več dnevi. V bazi za napredek opravi štiri delovne serije.</p>'+`<div class="cg-two-fields">${button('p50-paste','Prilepi znova (zamenja)','cg-quiet')}${button('p50-import','Datoteka .json (zamenja)','cg-quiet')}</div>`;
  }
  function p50AutoMatchV42(name,options){
    const norm=s=>compactNameV26(String(s)).replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
    const syn=[['mrtvi dvig','deadlift'],['pocep','squat'],['počep','squat'],['military press','overhead press'],['military press','ohp'],['potisk s prsi','bench press'],['bench press','barbell bench press'],['incline bench press','incline'],['zgibi','pull up'],['dips','dip']];
    const n=norm(name);let hit=options.find(o=>norm(o.name)===n);if(hit)return hit;
    for(const [a,b] of syn){const na=norm(a),nb=norm(b);if(n.includes(na)||n.includes(nb)){hit=options.find(o=>{const on=norm(o.name);return on.includes(na)||on.includes(nb);});if(hit)return hit;}}
    return options.find(o=>norm(o.name).includes(n)||n.includes(norm(o.name)))||null;
  }
  function importP50V42(){
    guardProgram();
    const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
    input.onchange=()=>{const file=input.files&&input.files[0];if(!file)return;if(file.size>20*1024*1024){notify('Datoteka je večja od 20 MB.',true);return;}
      const reader=new FileReader();reader.onload=()=>{try{const next=p50NormalizeV42(JSON.parse(String(reader.result)));p50MappingSheetV42(next);}catch(e){notify(e.message||'Datoteke ni mogoče prebrati.',true);}};reader.onerror=()=>notify('Datoteke ni mogoče prebrati.',true);reader.readAsText(file);};
    input.click();
  }
  function pasteP50V43(){
    guardProgram();
    sheet('Prilepi kopijo Program +50',`<p class="cg-small">V Program +50: Več → Podatki → Kopiraj JSON → Kopiraj vse. Nato dolgo pritisni v polje spodaj in izberi Prilepi.</p><textarea name="json" rows="8" class="cg-p50-paste" placeholder='{ "app": "Program +50", ... }' spellcheck="false" autocomplete="off" required></textarea>${button('p50-paste-clip','Prilepi iz odložišča','cg-quiet cg-full')}`,async data=>{
      const next=p50NormalizeV42(p50ParsePastedV43(data.get('json')));
      p50MappingSheetV42(next);
    },'Naprej');
  }
  function p50MappingSheetV42(next){
    const meta=getProgramMetaV6(),cyc=getCyc().num,lists=getDayLists()||{},days=meta.days.map((d,i)=>({d,i})).filter(x=>!x.d.deleted&&x.d.active!==false);
    const options=[];days.forEach(({d,i})=>(lists[i]||[]).forEach(it=>{if(it&&it.id&&!it.programDisabled&&!exerciseUntilPassedV38(it,cyc,cw))options.push({value:`link:${i}:${it.id}`,name:dispNameForItem(it,cyc,cw),label:`${d.name||'Dan '+(i+1)} · ${dispNameForItem(it,cyc,cw)}`});}));
    const rows=next.order.map(id=>{const l=next.lifts[id],{program,workout,index,total}=p50WorkoutV42(l,next),auto=p50AutoMatchV42(l.name,options);
      const opts=['<option value="none">Ne prenesi v trening</option>',...options.map(o=>`<option value="${esc(o.value)}" ${auto&&auto.value===o.value?'selected':''}>Poveži: ${esc(o.label)}</option>`),...days.map(({d,i})=>`<option value="add:${i}">Dodaj na ${esc(d.name||'Dan '+(i+1))}</option>`)].join('');
      return `<label class="cg-p50-map"><span><strong>${esc(l.name)}</strong><small>${esc(program.name.split(' · ')[0])} · ${esc(workout.name)} (${index+1}/${total}) · 1RM ${fmt(l.oneRm)} kg</small></span><select name="map_${esc(id)}">${opts}</select></label>`;}).join('');
    const hist=next.history.length;
    sheet('Uvoz Program +50',`<p class="cg-small">Za vsako vajo izberi, s katero vajo v tvojih treningih jo povežem, ali jo dodam na dan. Povezana vaja dobi serije in teže iz programa.</p>${rows}<p class="cg-footnote">Prenesem 1RM, TM, program in naslednji trening vsake vaje${hist?`, ter ${hist} zaključenih treningov kot zgodovino vaje`:''}. Pred uvozom shranim lokalno kopijo vseh podatkov.</p>`,async data=>{
      guardProgram();
      try{await saveBackupToIDB(await buildBackupJSON(false),'pred-p50');}catch(e){throw Error('Lokalne kopije ni bilo mogoče shraniti, zato uvoza nisem začel.');}
      const all=getDayLists()||{},adds={},kept=new Set(next.order);
      Object.values(all).forEach(rows=>(rows||[]).forEach(it=>{if(it&&it.p50)delete it.p50;}));
      for(const id of next.order){const v=String(data.get('map_'+id)||'none');
        if(v.startsWith('link:')){const [,di,itemId]=v.split(':');const it=(all[di]||[]).find(x=>x&&x.id===itemId);if(it)it.p50={lift:id};}
        else if(v.startsWith('add:')){const di=v.slice(4);(adds[di]=adds[di]||[]).push(id);}
      }
      p50SaveV42(next);
      if(!saveDayLists(all))throw Error('Program ni shranjen.');
      for(const [di,ids] of Object.entries(adds))mutateDayList(Number(di),rows=>{ids.forEach(id=>{const l=next.lifts[id];rows.push({id:_newExId(l.name),n0:l.name,m:true,r:180,d:'',extra:true,progMode:'auto',from:{c:getCyc().num,w:cw},p50:{lift:id}});});});
      if(storageHasPendingWrites())throw Error('Uvoz ni varno shranjen. Ponovi shranjevanje ali izvozi podatke.');
      afterProgram();state.page='Nastavitve';state.settings='program50';notify(`Uvoženih ${next.order.length} vaj iz Program +50.`);
    },'Uvozi');
  }
  function editP50LiftV42(id){
    const st=p50GetV42(),l=st?.lifts[id];if(!l)throw Error('Vaje ni v Program +50.');
    const cur=p50WorkoutV42(l,st),progs=Object.values(st.programs),hist=(st.history||[]).filter(h=>h.liftId===id).slice(-6).reverse(),canUndo=(st.log||[]).some(e=>e.liftId===id);
    const sel=(name,items,val)=>`<select name="${name}">${items.map(([v,t])=>`<option value="${esc(v)}" ${String(val)===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
    const histHtml=hist.length?`<div class="cg-section-label"><span>Zadnji treningi</span></div>${hist.map(h=>`<p class="cg-p50-hist"><b>${esc(new Date(h.at).toLocaleDateString('sl-SI'))}</b> ${esc(h.workoutName)}${h.sets.length?' · '+h.sets.map(z=>fmt(z.kg)+'×'+z.reps).join(', '):''}${h.outcome?` <small>${esc(h.outcome)}</small>`:''}</p>`).join('')}`:'';
    sheet(l.name,`<div class="cg-two-fields"><label>Programski 1RM (kg)<input name="oneRm" type="number" min="0" max="2000" step="0.5" value="${l.oneRm}" required></label><label>Training max (kg)<input name="tm" type="number" min="0" max="2000" step="0.5" value="${l.trainingMax}" required></label></div><label>Program${sel('program',progs.map(p=>[p.id,p.name]),l.programId)}</label><div data-base-fields>${blockFieldsV21(l,l.programId,sel)}</div><label>Naslednji trening${sel('next',cur.program.workouts.map((w,i)=>[w.id,`${i+1}. ${w.name}`]),l.nextWorkoutId)}</label><div class="cg-two-fields"><label>Korak napredka (kg)<input name="inc" type="number" min="0.25" max="50" step="0.25" value="${l.increment}" required></label><label>Teža droga (kg)<input name="bar" type="number" min="0" max="100" step="0.5" value="${l.barWeight}"></label></div><div class="cg-two-fields"><label>Vrsta${sel('load',[['barbell','Drog'],['bodyweight','Lastna teža + pas'],['machine','Naprava']],l.loadMode)}</label><label>Del telesa${sel('cat',[['upper','Zgornji'],['lower','Spodnji']],l.category)}</label></div><p class="cg-footnote">Povezana s treningi: ${esc(p50LinksV42(id).join(', ')||'ni povezana')}. Nastavitve veljajo za vse povezane dni.</p>${p50LinkSelectV44(id)}${histHtml}<div class="cg-two-fields cg-exercise-actions">${button('p50-undo','Razveljavi zadnji napredek','cg-quiet',`data-lift="${esc(id)}" ${canUndo?'':'disabled'}`)}${button('p50-remove','Odstrani iz Program +50','cg-quiet cg-danger-btn',`data-lift="${esc(id)}"`)}</div>`,data=>{
      const next=p50CloneV42(),x=next?.lifts[id];if(!x)throw Error('Vaje ni več v Program +50.');
      if(JSON.stringify(x)!==JSON.stringify(l))throw Error('Dvig se je medtem spremenil. Ponovno odpri nastavitve.');
      const num=(k,min,max)=>{const v=Number(data.get(k));if(!Number.isFinite(v)||v<min||v>max)throw Error('Preveri vrednost: '+k);return v;};
      const programId=next.programs[data.get('program')]?String(data.get('program')):x.programId,program=next.programs[programId];
      Object.assign(x,{oneRm:num('oneRm',0,2000),trainingMax:num('tm',0,2000),increment:num('inc',0.25,50),barWeight:num('bar',0,100),loadMode:['barbell','bodyweight','machine'].includes(data.get('load'))?data.get('load'):x.loadMode,category:data.get('cat')==='lower'?'lower':'upper'});
      if(x.loadMode!=='barbell')x.barWeight=0;
      saveBlockEditorV21(x,program,data);
      if(navigationLocked()&&JSON.stringify(x)!==JSON.stringify(l))throw Error('Pred spremembo faze ali bremena zaključi trening.');
      const moved=recordPhaseChangeV22(next,l,x);
      const add=String(data.get('linkAdd')||'');if(add){const [di,itemId]=add.split(':');const all=getDayLists(),it=(all[di]||[]).find(r=>r&&r.id===itemId);if(it){if(navigationLocked()&&Number(di)===cd)throw Error('Med treningom poveži vajo tega dne v Treningu (gumb »Poveži«).');it.p50={lift:id};if(!saveDayLists(all))throw Error('Program ni shranjen.');}}
      p50SaveV42(next);draft.clear();showDay(cd);notify(moved||(add?'Program +50 shranjen in vaja povezana.':'Program +50 shranjen.'));
    });
    bindBlockEditorV21(l,st.programs,sel);
  }
  function p50LinkSelectV44(id){
    const st=p50GetV42(),meta=getProgramMetaV6(),cyc=getCyc().num,opts=[];
    Object.entries(getDayLists()||{}).forEach(([di,rows])=>{const d=meta.days[di];if(!d||d.deleted)return;(rows||[]).forEach(it=>{if(!it||!it.id||it.programDisabled||(it.p50&&it.p50.lift===id))return;const name=dispNameForItem(it,cyc,cw),m=p50MatchLiftV44(name,st);opts.push({v:`${di}:${it.id}`,t:`${d.name||'Dan '+(Number(di)+1)} · ${name}${it.p50&&st?.lifts[it.p50.lift]?' (zdaj: '+st.lifts[it.p50.lift].name+')':''}`,match:m&&m.id===id});});});
    opts.sort((a,b)=>Number(b.match)-Number(a.match));
    return `<label>Poveži še z vajo<select name="linkAdd"><option value="">—</option>${opts.map(o=>`<option value="${esc(o.v)}">${o.match?'★ ':''}${esc(o.t)}</option>`).join('')}</select></label>`;
  }
  function themeView(){
    const cur=wtTheme();
    return subHeader('Barvna tema','Spremeni samo barve. Podatki in razporeditev ostanejo enaki.')+`<div class="cg-theme-grid">${UI_THEMES_V41.map(t=>`<button type="button" class="cg-theme-choice${t.id===cur?' selected':''}" data-act="theme-set" data-theme="${t.id}" aria-pressed="${t.id===cur}"><span class="cg-theme-swatch" data-cg-swatch="${t.id}"><i></i><i></i><i></i></span><strong>${t.name}</strong><small>${t.caption}</small></button>`).join('')}</div>`;
  }
  function backInWorkoutText(n){return n===1?'Vaja je spet v treningu.':`${n} ${n===2?'vaji sta':n<5?'vaje so':'vaj je'} spet v treningu.`;}
  function hiddenHere(){
    const hidden=getHiddenEx(),cyc=getCyc().num;
    return dayListFor(cd,cyc,cw).map((it,i)=>({it,i,key:sdk(cyc,cw,cd,i)})).filter(x=>hidden[x.key]&&!x.it.programDisabled);
  }
  function setHidden(next,message){if(!safeSetRaw('wt_hidden_ex',JSON.stringify(next)))throw Error('Sprememba ni shranjena.');showDay(cd);notify(message);}
  function defaultRestSheet(){const cur=getDefaultRest(),base=cur??90;sheet('Privzeti počitek',`<p class="cg-small">Velja za vsako vajo brez lastnega počitka.</p><div class="cg-rest-presets">${[60,90,120,180].map(n=>`<button type="button" class="cg-quiet" data-rest-preset="${n}">${clock(n)}</button>`).join('')}</div><div class="cg-two-fields"><label>Minute<input type="number" name="minutes" min="0" max="10" value="${Math.floor(base/60)}" required></label><label>Sekunde<input type="number" name="seconds" min="0" max="59" value="${base%60}" required></label></div>${button('default-rest-reset','Ponastavi (po vrsti vaje)','cg-quiet cg-full')}`,data=>{const n=Number(data.get('minutes'))*60+Number(data.get('seconds'));if(n<30||n>600)throw Error('Privzeti počitek mora biti 30–600 sekund.');if(!safeSetRaw('wt_default_rest',String(n)))throw Error('Privzeti počitek ni shranjen.');notify('Privzeti počitek: '+clock(n)+'.');});}
  function prAuditData(){
    const prog=typeof PROG!=='undefined'?PROG:{days:[]},resolveName=prSlotNameResolver(prog);
    const {best,repBest}=prAuditBestRowsV33(sessions().flatMap(s=>s.exercises),getSets(),resolveName);
    return compactPrAuditV33(getPRs(),getRepPRs(),resolveName,best,repBest);
  }
  function prCheckSheet(){
    const audit=prAuditData(),rows=[...audit.slotDiffs,...audit.repDiffs.map(d=>({...d,isRep:true}))];
    if(!rows.length){sheet('Preveri rekorde','<p class="cg-small">Vsi rekordi se ujemajo z zgodovino.</p>',()=>{},'V redu');return;}
    const rowId=r=>r.isRep?`rep:${r.name}:${r.reps}`:r.key;
    const rowLine=r=>{
      const label=r.isRep?`${esc(r.name)} · ${r.reps} ${r.reps===1?'ponovitev':'ponovitve'}`:esc(r.name||'Neznana vaja (stara shema)');
      const stored=`shranjeno ${fmt(r.storedKg)} kg${r.storedReps!=null?' × '+r.storedReps:''}`;
      const hist=r.noHistory?'brez zapisa v zgodovini':`iz zgodovine ${fmt(r.historyKg)} kg${r.historyReps!=null?' × '+r.historyReps:''}`;
      const check=r.noHistory?`<label class="cg-checkline"><input type="checkbox" name="pr-remove" value="${esc(rowId(r))}"> Odstrani (ni podprto z zgodovino)</label>`:'';
      return `<div class="cg-srow"><span class="cg-srow-text"><strong>${label}</strong><small>${stored} · ${hist}</small></span></div>${check}`;
    };
    sheet('Preveri rekorde',`<p class="cg-small">${rows.length} ${rows.length===1?'razlika':'razlik'} med shranjenimi rekordi in zgodovino.</p>${rows.map(rowLine).join('')}`,async data=>{
      const toRemove=new Set(data.getAll('pr-remove')),fresh=prAuditData();
      if(!await autoBackupToIDB())throw Error('Lokalna varnostna kopija ni uspela. Rekordi niso bili popravljeni.');
      const prs=getPRs(),reps=getRepPRs();let changed=false;
      fresh.slotDiffs.forEach(d=>{
        if(d.noHistory){if(toRemove.has(d.key)){delete prs[d.key];changed=true;}}
        else{prs[d.key]=(typeof prs[d.key]==='object'&&prs[d.key])?{...prs[d.key],kg:d.historyKg,reps:d.historyReps}:d.historyKg;changed=true;}
      });
      fresh.repDiffs.forEach(d=>{
        const id=`rep:${d.name}:${d.reps}`;
        if(d.noHistory){if(toRemove.has(id)&&reps[d.name]){delete reps[d.name][d.reps];if(!Object.keys(reps[d.name]).length)delete reps[d.name];changed=true;}}
        else{reps[d.name]=reps[d.name]||{};reps[d.name][d.reps]=d.historyKg;changed=true;}
      });
      if(!changed){notify('Ni izbranih popravkov.');return;}
      commitStorageBatch([[LS.pr,JSON.stringify(prs)],['wt_rep_prs',JSON.stringify(reps)]]);
      notify('Rekordi popravljeni.');
    },'Popravi rekorde');
  }
  function afterProgram(){applyProgramStateV6();ensureDayLists();showDay(getProgramMetaV6().days[cd]?.active!==false?cd:activeDayIndicesV6()[0]);draft.clear();notify('Program shranjen. Zgodovina ostane ohranjena.');}
  function editProgram(index){
    guardProgram();const di=state.day,list=getDayLists()[di],item=list[index],expected=JSON.stringify(item),name=dispNameForItem(item,getCyc().num,cw);
    sheet('Uredi vajo',`<label>Ime vaje<input name="name" value="${esc(name)}" maxlength="100" required></label><div class="cg-two-fields"><label>Serije (prazno = program)<input type="number" name="sets" min="1" max="12" value="${item.targetSets||''}"></label><label>Ponovitve<input name="reps" value="${esc(item.targetReps||'')}" placeholder="npr. 6–8" maxlength="30"></label></div><label class="cg-checkline"><input name="active" type="checkbox" ${!item.programDisabled?'checked':''}> Aktivna vaja</label>${p50EditorFieldsV42(item)}<div class="cg-two-fields cg-exercise-actions">${button('program-replace','Zamenjaj z drugo vajo','cg-quiet',`data-index="${index}"`)}${button('program-remove','Odstrani iz programa','cg-quiet cg-danger-btn',`data-index="${index}"`)}</div><details><summary>Napredne možnosti vaje</summary><label>Progresija<select name="mode">${[['auto','Pametno'],['linear','Linearno'],['double','Dvojna progresija'],['531','5/3/1 · ročni TM'],['hold','Brez sprememb']].map(([v,t])=>`<option value="${v}" ${(item.progMode||'auto')===v?'selected':''}>${t}</option>`).join('')}</select></label><label>5/3/1 dvig<select name="lift">${['bench','squat','deadlift','ohp'].map(v=>`<option value="${v}" ${(item.lift531||infer531LiftV16(name))===v?'selected':''}>${v}</option>`).join('')}</select></label><label>Ciljni RPE<input name="targetRpe" type="number" min="5" max="10" step="0.5" value="${item.targetRpe||''}"></label><label>Počitek (sekunde)<input name="rest" type="number" min="5" max="900" value="${item.r||90}" required></label><label class="cg-checkline"><input name="main" type="checkbox" ${item.m?'checked':''}> Glavna vaja</label><label>Navodilo<textarea name="description" maxlength="1000">${esc(item.d||'')}</textarea></label></details>`,data=>{
      guardProgram();const all=getDayLists(),it=all[di]?.[index];if(JSON.stringify(it)!==expected)throw Error('Program se je spremenil. Ponovno odpri vajo.');const n=plainImportedText(data.get('name'),100).trim();if(!n)throw Error('Vnesi ime.');if(n!==name){it.sw=(it.sw||[]).filter(s=>!(s.c===getCyc().num&&s.w===cw));it.sw.push({n,c:getCyc().num,w:cw});}
      Object.assign(it,{targetSets:data.get('sets')?Number(data.get('sets')):undefined,targetReps:plainImportedText(data.get('reps'),30),targetRpe:data.get('targetRpe')?Number(data.get('targetRpe')):undefined,programDisabled:!data.has('active'),progMode:data.get('mode'),r:Number(data.get('rest')),m:data.has('main'),d:plainImportedText(data.get('description'),1000)});if(it.progMode==='531')it.lift531=data.get('lift');else delete it.lift531;applyP50EditorV42(it,data,n);if(!saveDayLists(all))throw Error('Program ni shranjen.');afterProgram();
    });
  }
  function p50EditorFieldsV42(item){
    const st=p50GetV42(),cur=item.p50&&st?.lifts[item.p50.lift]?item.p50.lift:'';
    const opts=['<option value="">Ni povezano</option>',...(st?st.order.map(id=>`<option value="${esc(id)}" ${cur===id?'selected':''}>${esc(st.lifts[id].name)}</option>`):[]),'<option value="__new">Nov +50 lbs z bazo</option><option value="__new531">Nov 5/3/1 z bazo</option>'].join('');
    return `<div class="cg-two-fields"><label>Program +50<select name="p50">${opts}</select></label><label>1RM za novo (kg)<input name="p50rm" type="number" min="1" max="2000" step="0.5" placeholder="npr. 100"></label></div><p class="cg-footnote">+50 lbs in 5/3/1 z bazo štejeta vadbe samodejno. Fazo in število vadb na teden nastaviš v Nastavitve → Program +50.</p>`;
  }
  function applyP50EditorV42(it,data,name){
    const v=String(data.get('p50')||'');
    if(!v){delete it.p50;return;}
    if(v==='__new'||v==='__new531'){const rm=Number(data.get('p50rm'));if(!(rm>0&&rm<=2000))throw Error('Za novo vajo v Program +50 vpiši 1RM.');
      const st=p50CloneV42()||{version:1,importedAt:null,programs:p50BuiltinsV42(),lifts:{},order:[],history:[],log:[]};
      let id='wt_'+compactNameV26(name).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40);while(st.lifts[id])id+='_';
      const lower=/squat|počep|pocep|deadlift|mrtvi|leg|noge/i.test(name);
      const is531=v==='__new531',programId=is531?'w531':'plus50';
      const priorTM=is531&&it.progMode==='531'?getCurrentTM(it.lift531||infer531LiftV16(name)):null;
      st.lifts[id]={id,name,oneRm:rm,trainingMax:priorTM||Math.max(2.5,Math.round(rm*0.9/2.5)*2.5),loadMode:'barbell',barWeight:20,increment:lower?5:2.5,category:lower?'lower':'upper',programId,block:normalizeBlockV21(programId),nextWorkoutId:is531?'w531_1':'p50_w1',maxLog:[{at:Date.now(),oneRm:rm,trainingMax:null,note:'Začetni max'}]};
      st.order.push(id);p50SaveV42(st);it.p50={lift:id};return;}
    if(p50GetV42()?.lifts[v])it.p50={lift:v};
  }
  function exerciseIsOnDayV29(di,name){const cyc=getCyc().num;return (getDayLists()[di]||[]).some(e=>!exerciseUntilPassedV38(e,cyc,cw)&&compactNameV26(dispNameForItem(e,cyc,cw))===compactNameV26(name));}
  function saveCustomExerciseV38(name,group){if(EXERCISE_DB.some(e=>e.n===name))return;const customs=getCustomExercises();if(customs.some(c=>c.n===name))return;customs.push({n:name,group:group||'other'});if(!safeSetRaw(CUST_KEY,JSON.stringify(customs)))throw Error('Vaja ni shranjena.');}

  // Step 14: an exercise is picked by muscle group (grid → list of that group +
  // search + "nova vaja"), then sets/reps/rest. The same picker serves
  // "Dodaj vajo" and "Zamenjaj z drugo vajo".
  function exercisePickerSheet({title,di,excludeIndex,onPick,onRestore,guard=guardProgram}){
    guard();const custom=getCustomExercises(),all=getDayLists()[di]||[],cyc=getCyc().num,hiddenNow=getHiddenEx();
    // The roster row with this name (expired one-week rows do not count). off = inactive in
    // the program, hidden = removed from this week; with onRestore both can be brought back.
    const rosterState=name=>{const i=all.findIndex((e,j)=>j!==excludeIndex&&!exerciseUntilPassedV38(e,cyc,cw)&&compactNameV26(dispNameForItem(e,cyc,cw))===compactNameV26(name));if(i<0)return null;const it=all[i];return {index:i,it,name:dispNameForItem(it,cyc,cw),off:!!it.programDisabled,hidden:!it.programDisabled&&!!hiddenNow[sdk(cyc,cw,di,i)]};};
    const onDay=name=>!!rosterState(name),restorable=st=>!!(st&&onRestore&&(st.off||st.hidden));
    const restoreButton=st=>`<button type="button" class="cg-exresult cg-exresult-restore" data-pick-exercise="${esc(st.name)}">${esc(st.name)}<small>${st.off?'neaktivna · vključi':'odstranjena ta teden · vrni'}</small></button>`;
    // Inactive or removed rows of this day, so they can be brought back without searching (legacy names may not be in the DB).
    const restorableRows=()=>onRestore?all.map(it=>rosterState(dispNameForItem(it,cyc,cw))).filter(st=>restorable(st)):[];
    const restoreList=()=>{const rows=restorableRows();return rows.length?`<div class="cg-exresults cg-restore-list" data-restore-list><p class="cg-small cg-restore-title">Na tem dnevu, a ne v treningu</p>${rows.map(restoreButton).join('')}</div>`:'';};
    const hint0='Tapni mišico na telesu, izberi skupino spodaj ali poišči vajo.';const groups=restoreList()+muscleBodySvgV37()+`<div class="cg-muscle-grid" data-muscle-grid>${MUSCLE_GROUPS_V36.map(g=>{const n=exercisesOfGroupV36(g.id,EXERCISE_DB,custom).length;return `<button type="button" class="cg-muscle" data-muscle="${g.id}"><strong>${esc(g.name)}</strong><small>${n} ${n===1?'vaja':n===2?'vaji':n<5?'vaje':'vaj'}</small></button>`;}).join('')}</div>`;
    sheet(title,`<p class="cg-small" data-picker-hint>${hint0}</p><label>Iskanje<input name="search" data-exercise-search autocomplete="off" placeholder="Vpiši ime vaje" maxlength="100"></label><input type="hidden" name="name"><input type="hidden" name="group"><div data-picker-body>${groups}</div>`,async data=>{
      const name=plainImportedText(data.get('name')||data.get('search'),100).trim();if(!name)throw Error('Izberi ali vpiši vajo.');
      const st=rosterState(name);if(st){if(restorable(st)){await onRestore(st);return;}throw Error('Vaja je že na tem dnevu.');}
      await onPick(name,data.get('group')||'');
    },'Naprej');
    const searchInput=dialog.querySelector('[data-exercise-search]'),nameField=dialog.querySelector('input[name="name"]'),groupField=dialog.querySelector('input[name="group"]'),body=dialog.querySelector('[data-picker-body]'),hint=dialog.querySelector('[data-picker-hint]'),form=dialog.querySelector('form');
    if(!searchInput||!nameField||!groupField||!body||!hint||!form)return;
    const list=(rows,query,groupId)=>{const q=compactNameV26(query).trim();const shown=rows.filter(x=>!q||compactNameV26(x.n).includes(q)).slice(0,60);const exact=shown.some(x=>compactNameV26(x.n)===q);
      const html=shown.map(x=>{const st=rosterState(x.n),dup=!!st,fix=restorable(st);return `<button type="button" class="cg-exresult${fix?' cg-exresult-restore':''}" data-pick-exercise="${esc(x.n)}" ${dup&&!fix?'disabled':''}>${esc(x.n)}${x.custom?'<small>moja</small>':''}${fix?`<small>${st.off?'neaktivna · vključi':'odstranjena ta teden · vrni'}</small>`:dup?'<small>že na tem dnevu</small>':''}</button>`;}).join('');
      const extra=q?restorableRows().filter(st=>compactNameV26(st.name).includes(q)&&!shown.some(x=>compactNameV26(x.n)===compactNameV26(st.name))).map(restoreButton).join(''):'';
      const trimmed=query.trim(),nova=trimmed&&!exact&&!restorable(rosterState(trimmed))?`<button type="button" class="cg-exresult cg-exresult-new" data-pick-exercise="${esc(trimmed)}">Nova vaja: ${esc(trimmed)}</button>`:'';
      return `<div class="cg-exresults" data-exercise-results>${html}${extra}${nova}${!html&&!extra&&!nova?'<p class="cg-small cg-empty">Ni zadetkov.</p>':''}</div>`;};
    const wire=()=>{body.querySelectorAll('[data-pick-exercise]').forEach(btn=>btn.addEventListener('click',()=>{if(programWriteBusy||btn.disabled)return;nameField.value=btn.dataset.pickExercise;form.requestSubmit();}));
      body.querySelectorAll('[data-muscle]').forEach(btn=>{if(btn.tagName!=='BUTTON')btn.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();btn.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});btn.addEventListener('click',()=>{const g=MUSCLE_GROUPS_V36.find(x=>x.id===btn.dataset.muscle);if(!g)return;groupField.value=g.id;hint.textContent=g.name+' · izberi vajo ali vpiši svojo.';body.innerHTML=button('picker-back','← Vse mišične skupine','cg-link')+list(exercisesOfGroupV36(g.id,EXERCISE_DB,custom),searchInput.value,g.id);wire();});});
      body.querySelector('[data-act="picker-back"]')?.addEventListener('click',()=>{groupField.value='';hint.textContent=hint0;body.innerHTML=groups;wire();});};
    searchInput.addEventListener('input',()=>{const g=groupField.value;if(g){const grp=MUSCLE_GROUPS_V36.find(x=>x.id===g);body.innerHTML=button('picker-back','← Vse mišične skupine','cg-link')+list(exercisesOfGroupV36(g,EXERCISE_DB,custom),searchInput.value,g);}
      else if(searchInput.value.trim()){const rows=[...EXERCISE_DB.map(e=>({n:e.n,custom:false})),...custom.filter(c=>!EXERCISE_DB.some(e=>e.n===c.n)).map(c=>({n:c.n,custom:true}))];body.innerHTML=list(rows,searchInput.value,'');}
      else body.innerHTML=groups;wire();});
    wire();
  }
  // Sets / reps / rest for a newly picked exercise, then the write.
  function exerciseDetailsSheet(name,groupId,onSave,scope){
    const db=EXERCISE_DB.find(e=>e.n===name),restDefault=db?.c==='compound'?120:75;
    const where=scope?`<fieldset class="cg-scope"><legend>Kje velja</legend><label class="cg-choice"><input type="radio" name="scope" value="once" checked><span><strong>${scope.once||'Samo ta trening'}</strong><small>Teden ${scope.week}. V drugih tednih je ni.</small></span></label><label class="cg-choice"><input type="radio" name="scope" value="program"><span><strong>V program od tedna ${scope.week} naprej</strong><small>Prejšnji tedni ostanejo nespremenjeni.</small></span></label></fieldset>`:'';
    sheet(name,`<p class="cg-small">${db?esc(db.d):scope?'Nova vaja.':'Nova vaja. Velja od tega tedna naprej; prejšnji tedni ostanejo nespremenjeni.'}</p><div class="cg-two-fields"><label>Serije<input type="number" name="sets" min="1" max="12" value="3" required></label><label>Ponovitve<input name="reps" value="8–12" maxlength="30" required></label></div><label>Počitek (sekunde)<input type="number" name="rest" min="5" max="900" value="${restDefault}" required></label>${where}`,async data=>{
      await onSave({sets:Number(data.get('sets')),reps:plainImportedText(data.get('reps'),30),rest:Number(data.get('rest')),description:db?.d||'',group:groupId,scope:scope?(data.get('scope')==='program'?'program':'once'):''});
    },'Dodaj');
  }
  function addExercise(){
    const di=state.day;
    exercisePickerSheet({title:'Dodaj vajo',di,excludeIndex:-1,onRestore:restoreGuarded(di),onPick:async(name,groupId)=>{
      closeSheet(false);
      exerciseDetailsSheet(name,groupId,async opts=>{
        if(programWriteBusy)return;programWriteBusy=true;
        try{
          guardProgram();if(exerciseIsOnDayV29(di,name))throw Error('Vaja je že na tem dnevu.');
          await autoBackupToIDB();guardProgram();if(exerciseIsOnDayV29(di,name))throw Error('Vaja je že na tem dnevu.');
          const cyc=getCyc().num,from={c:cyc,w:cw};
          saveCustomExerciseV38(name,opts.group);
          mutateDayList(di,rows=>rows.push({id:_newExId(name),n0:name,m:false,r:opts.rest,d:opts.description,extra:true,progMode:'auto',targetSets:opts.sets,targetReps:opts.reps,from}));
          if(storageHasPendingWrites())throw Error('Vaja ni varno shranjena. Ponovi shranjevanje ali izvozi podatke.');
          afterProgram();notify(`»${name}« dodana od tedna ${cw+1} naprej.`);
        }finally{programWriteBusy=false;}
      });
    }});
  }
  // Step 16: add an exercise from the Trening screen or the Focus ⋯ menu, also
  // while a workout is running. The row is appended, so no saved set key moves;
  // the running session picks it up because its record is built from the
  // roster when the workout ends. "Samo ta trening" = from and until on the
  // current cycle+week. The current set's draft is kept (no draft.clear()).
  function guardWorkoutAdd(di=cd){if(window.v6RecoveryPending)throw Error('Najprej nadaljuj ali zavrzi najdeni trening.');if(getProgramMetaV6().days[di]?.active===false||getProgramMetaV6().days[di]?.deleted)throw Error('Ta dan ni aktiven.');}
  // Step 17: the Program switch, "Izključi iz programa" and bringing an inactive
  // or removed exercise back all work while a workout runs: they only filter the
  // roster, no saved set key moves. During a workout disabling needs no confirmed
  // set this week (same rule as removing) and the current set draft is kept.
  function setExerciseActiveV39(di,index,active){
    if(window.v6RecoveryPending)throw Error('Najprej nadaljuj ali zavrzi najdeni trening.');
    const all=getDayLists(),it=all[di]?.[index];if(!it)throw Error('Vaja ni več na tem dnevu.');
    const key=sdk(getCyc().num,cw,di,index),running=navigationLocked();
    if(!active&&running&&!compactCanRemoveExerciseV34(getSets()[key]))throw Error('Vaja ima zabeležene serije. Najprej jih razveljavi.');
    it.programDisabled=!active;if(!saveDayLists(all))throw Error('Program ni shranjen.');
    if(running){draft.delete(key);if(state.openRow===key)state.openRow='';showDay(cd);}else afterProgram();
    return it;
  }
  function restoreRosterExerciseV39(di,st){
    if(st.off)setExerciseActiveV39(di,st.index,true);
    if(st.hidden){const hidden=getHiddenEx();delete hidden[sdk(getCyc().num,cw,di,st.index)];if(!safeSetRaw('wt_hidden_ex',JSON.stringify(hidden)))throw Error('Sprememba ni shranjena.');showDay(cd);}
    notify(st.off?`»${st.name}« je spet aktivna in v treningu.`:`»${st.name}« je spet v tem treningu.`);
  }
  function restoreGuarded(di){return async st=>{if(programWriteBusy)return;programWriteBusy=true;try{restoreRosterExerciseV39(di,st);}finally{programWriteBusy=false;}};}
  function addExerciseToWorkout(di=cd){
    const here=di===cd;
    exercisePickerSheet({title:'Dodaj vajo v trening',di,excludeIndex:-1,guard:()=>guardWorkoutAdd(di),onRestore:restoreGuarded(di),onPick:async(name,groupId)=>{
      closeSheet(false);
      exerciseDetailsSheet(name,groupId,async opts=>{
        if(programWriteBusy)return;programWriteBusy=true;
        try{
          guardWorkoutAdd(di);if(exerciseIsOnDayV29(di,name))throw Error('Vaja je že na tem dnevu.');
          await autoBackupToIDB();guardWorkoutAdd(di);if(exerciseIsOnDayV29(di,name))throw Error('Vaja je že na tem dnevu.');
          const week={c:getCyc().num,w:cw},once=opts.scope!=='program';
          saveCustomExerciseV38(name,opts.group);
          let index=-1;
          mutateDayList(di,rows=>{index=rows.push({id:_newExId(name),n0:name,m:false,r:opts.rest,d:opts.description,extra:true,progMode:'auto',targetSets:opts.sets,targetReps:opts.reps,from:week,...(once?{until:week}:{})})-1;});
          if(storageHasPendingWrites())throw Error('Vaja ni varno shranjena. Ponovi shranjevanje ali izvozi podatke.');
          showDay(cd);workoutCache=currentRows();const added=workoutCache.find(x=>x.ei===index);
          if(added&&!state.focus&&!state.openRow)state.openRow=added.key;
          notify(once?(here?`»${name}« dodana na konec tega treninga.`:`»${name}« dodana v teden ${cw+1}.`):`»${name}« dodana v program od tedna ${cw+1} naprej.`);
        }finally{programWriteBusy=false;}
      },{week:cw+1,once:here?'Samo ta trening':`Samo teden ${cw+1}`});
    }});
  }
  // Replace keeps the slot (history of the old name stays under the old name;
  // the new name applies from this cycle+week on, like a rename).
  function replaceExercise(index){
    const di=state.day,list=getDayLists()[di],item=list?.[index];if(!item)return;const expected=JSON.stringify(item);
    closeSheet(false);
    exercisePickerSheet({title:'Zamenjaj vajo',di,excludeIndex:index,onPick:async(name,groupId)=>{
      if(programWriteBusy)return;programWriteBusy=true;
      try{
        guardProgram();const all=getDayLists(),it=all[di]?.[index];if(JSON.stringify(it)!==expected)throw Error('Program se je spremenil. Ponovno odpri vajo.');
        await autoBackupToIDB();guardProgram();
        const cyc=getCyc().num;
        if(!EXERCISE_DB.some(e=>e.n===name)){const customs=getCustomExercises();if(!customs.some(c=>c.n===name)){customs.push({n:name,group:groupId||'other'});if(!safeSetRaw(CUST_KEY,JSON.stringify(customs)))throw Error('Vaja ni shranjena.');}}
        it.sw=(it.sw||[]).filter(s=>!(s.c===cyc&&s.w===cw));it.sw.push({n:name,c:cyc,w:cw});
        const db=EXERCISE_DB.find(e=>e.n===name);if(db){it.d=db.d;}
        if(!saveDayLists(all))throw Error('Program ni shranjen.');
        afterProgram();notify(`Od tedna ${cw+1} naprej: »${name}«. Zgodovina prejšnje vaje ostane.`);
      }finally{programWriteBusy=false;}
    }});
  }
  // Remove = the row leaves the program for every week; its logged sets stay
  // in history (sessions are snapshots) and are kept in storage for undo via
  // backup. Confirmed sets this week block it, same as in Focus.
  async function removeExercise(index){
    guardProgram();const di=state.day,list=getDayLists()[di],item=list?.[index];if(!item)return;const name=dispNameForItem(item,getCyc().num,cw),expected=JSON.stringify(item);
    const key=sdk(getCyc().num,cw,di,index);
    if(!compactCanRemoveExerciseV34(getSets()[key]))throw Error('Vaja ima ta teden zabeležene serije. Najprej jih razveljavi ali jo samo izključi.');
    closeSheet(false);
    if(!await ask(`Odstranim »${name}« iz programa? Zgodovina treningov ostane. Če jo želiš samo začasno izpustiti, jo raje izključi s stikalom.`,'Odstrani'))return;
    if(programWriteBusy)return;programWriteBusy=true;
    try{
      guardProgram();const all=getDayLists(),it=all[di]?.[index];if(JSON.stringify(it)!==expected)throw Error('Program se je spremenil. Ponovno odpri vajo.');
      await autoBackupToIDB();guardProgram();
      mutateDayList(di,rows=>{rows.splice(index,1);});
      if(storageHasPendingWrites())throw Error('Sprememba ni varno shranjena. Ponovi shranjevanje ali izvozi podatke.');
      afterProgram();notify(`»${name}« odstranjena iz programa. Zgodovina ostane.`);
    }finally{programWriteBusy=false;}
  }
  // Delete a day: marked deleted (index kept, so saved keys/history stay valid),
  // never spliced. At least one active day must remain.
  async function deleteDay(){
    guardProgram();const index=state.day,meta=getProgramMetaV6(),day=meta.days[index];if(!day||day.deleted)return;const expected=JSON.stringify(day);
    if(!meta.days.some((d,i)=>i!==index&&d.active!==false&&!d.deleted))throw Error('Vsaj en dan mora ostati aktiven.');
    closeSheet(false);
    if(!await ask(`Izbrišem dan »${day.name||'Dan '+(index+1)}« iz programa? Zgodovina treningov tega dne ostane. Dan se ne bo več prikazoval.`,'Izbriši dan'))return;
    if(programWriteBusy)return;programWriteBusy=true;
    try{
      guardProgram();const next=getProgramMetaV6();if(JSON.stringify(next.days[index])!==expected)throw Error('Dan se je spremenil.');
      await autoBackupToIDB();guardProgram();
      Object.assign(next.days[index],{deleted:true,active:false,deletedAt:new Date().toISOString()});
      commitStorageBatch([[V6_KEYS.metaShared,JSON.stringify(next)]]);
      state.day=next.days.findIndex(d=>!d.deleted&&d.active!==false);
      afterProgram();notify('Dan izbrisan. Zgodovina ostane.');
    }finally{programWriteBusy=false;}
  }
  function editDay(){guardProgram();const index=state.day,meta=getProgramMetaV6(),day=meta.days[index],expected=JSON.stringify(day);sheet('Uredi dan',`<label>Ime dneva<input name="name" value="${esc(day.name)}" maxlength="50" required></label><label>Opis<input name="sub" value="${esc(day.sub||'')}" maxlength="120"></label><label class="cg-checkline"><input type="checkbox" name="active" ${day.active!==false?'checked':''}> Aktiven dan</label><div class="cg-two-fields cg-exercise-actions">${button('day-duplicate','Podvoji ta dan','cg-quiet')}${button('day-delete','Izbriši dan','cg-quiet cg-danger-btn')}</div>`,data=>{guardProgram();const next=getProgramMetaV6();if(JSON.stringify(next.days[index])!==expected)throw Error('Dan se je spremenil.');if(!data.has('active')&&!next.days.some((d,i)=>i!==index&&d.active!==false&&!d.deleted))throw Error('Vsaj en dan mora ostati aktiven.');Object.assign(next.days[index],{name:plainImportedText(data.get('name'),50),title:plainImportedText(data.get('name'),50),sub:plainImportedText(data.get('sub'),120),active:data.has('active')});commitStorageBatch([[V6_KEYS.metaShared,JSON.stringify(next)]]);afterProgram();});}
  async function addDay(duplicate=false){
    guardProgram();const before=getProgramMetaV6();if(before.days.length>=7)throw Error('Največ 7 dni.');if(duplicate)closeSheet(false);
    sheet(duplicate?'Podvoji dan':'Dodaj dan',`<label>Ime dneva<input name="name" value="${duplicate?esc(before.days[state.day].name+' kopija'):''}" maxlength="50" required></label>`,async data=>{
      if(programWriteBusy)return;programWriteBusy=true;
      try{
        guardProgram();await autoBackupToIDB();guardProgram();
        const meta=getProgramMetaV6(),all=getDayLists();if(meta.days.length!==before.days.length)throw Error('Program se je spremenil.');
        const i=meta.days.length,name=plainImportedText(data.get('name'),50);
        meta.days.push({...duplicate?meta.days[state.day]:{},name,title:name,active:true,deleted:false});
        all[i]=duplicate?(all[state.day]||[]).map(e=>({...JSON.parse(JSON.stringify(e)),id:_newExId(e.n0)})):[];
        commitStorageBatch([[V6_KEYS.metaShared,JSON.stringify(meta)],[_dlKey(),JSON.stringify(all)]]);
        state.day=i;afterProgram();
      }finally{programWriteBusy=false;}
    },'Dodaj');
  }
  function editWeight(date=dateKey(new Date())){const old=getBW(),expected=JSON.stringify(old),value=old[date]??'';sheet('Telesna teža',`<label>Datum<input type="date" name="date" value="${date}" required></label><label>Teža (kg)<input type="number" inputmode="decimal" name="kg" min="30" max="250" step="0.1" value="${value}" required></label>`,data=>{const next=getBW();if(JSON.stringify(next)!==expected)throw Error('Meritve so se spremenile.');const d=data.get('date');if(d!==date&&next[d]!==undefined)throw Error('Na izbrani datum je že meritev. Uredi jo v seznamu.');if(value!==''&&d!==date)delete next[date];next[d]=Number(data.get('kg'));commitStorageBatch([[LS.bw,JSON.stringify(next)],['wt_bw_undo_v27',JSON.stringify(old)]]);notify('Meritev shranjena.');});}
  function editHistoryMeta(){guardProgram();const index=state.session,old=getSessions()[index],expected=JSON.stringify(old);if(!old)return;sheet('Uredi trening',`<label>Datum<input type="date" name="date" value="${esc(old.date)}" required></label><label>Ura<input type="time" name="time" value="${esc(old.startTime||'12:00')}" required></label><label>Ime treninga<input name="name" value="${esc(old.dayName)}" maxlength="100" required></label><label>Trajanje (minute)<input type="number" name="minutes" min="0" max="1440" value="${old.durationMin||0}" required></label>`,data=>{guardProgram();const before=historyData(),next=JSON.parse(JSON.stringify(before));if(JSON.stringify(next.sessions[index])!==expected)throw Error('Trening se je spremenil.');Object.assign(next.sessions[index],{date:data.get('date'),startTime:data.get('time'),dayName:plainImportedText(data.get('name'),100),durationMin:Number(data.get('minutes'))});commitHistory(before,next);selectDate(data.get('date'));state.session=index;notify('Popravljen samo izbrani trening.');});}
  function deleteHistorySession(){
    guardProgram();const si=state.session,old=getSessions()[si];if(!old)return;const expected=JSON.stringify(old),stats=sessionStatsV19(sessions().find(s=>s.si===si)||old);
    sheet('Izbriši trening iz zgodovine',`<p class="cg-small"><strong>${esc(old.dayName||'Trening')}</strong> · ${esc(dateLabel(old.date))}${old.startTime?' · '+esc(old.startTime):''} · ${stats.setCount} serij</p><p class="cg-small">Izbriše se samo ta zapis v zgodovini. Vnesene serije tega dne in rekordi ostanejo. Zadnjo spremembo lahko razveljaviš.</p>`,data=>{
      guardProgram();const before=historyData();if(JSON.stringify(before.sessions[si])!==expected)throw Error('Trening se je spremenil. Ponovno odpri zgodovino.');
      commitHistory(before,historyDeleteSessionV35(before,si,expected));state.session=-1;state.exercise='';notify('Trening izbrisan iz zgodovine. Razveljavi: gumb spodaj.');
    },'Izbriši');
  }
  function addHistorySet(ei){guardProgram();const si=state.session,old=getSessions()[si],ex=old?.exercises?.[ei];if(!ex)return;const expected=JSON.stringify(old);sheet('Dodaj serijo v zgodovino',`<p class="cg-small">${esc(old.date+' · '+ex.name)}</p>${setFields(ex.sets.filter(s=>s.done).at(-1)||{kg:'',reps:8})}`,data=>{guardProgram();const before=historyData(),next=JSON.parse(JSON.stringify(before));if(JSON.stringify(next.sessions[si])!==expected)throw Error('Trening se je spremenil.');const rows=next.sessions[si].exercises[ei].sets;rows.push({kg:0,reps:1,done:true,exName:ex.name,type:'work',id:'correction_'+Date.now()});const updated=historyCorrectionV24(next,{kind:'session',si,ei,ri:rows.length-1},JSON.stringify(rows.at(-1)),{kg:data.get('kg'),reps:data.get('reps'),rpe:data.get('rpe'),name:ex.name});commitHistory(before,updated);notify('Serija dodana samo v izbrani zgodovinski trening.');},'Dodaj');}
  async function click(event){
    const b=event.target.closest('button');if(!b||b.disabled)return;
    try{
      if(b.dataset.page){
        if(!message.classList.contains('cg-message-error'))message.textContent='';
        const history=b.dataset.page==='Zgodovina';
        if(history){state.flagged=false;state.exercise='';state.progress='Zgodovina';const last=latestWorkoutDate(state.date);if(last)selectDate(last);}
        else if(b.dataset.page==='Napredek'&&state.progress==='Zgodovina')state.progress='Moč';
        state.page=history?'Napredek':b.dataset.page;state.settings='';state.query='';state.cycleMenu=false;render();return;}
      if(b.dataset.ex){if(dialog.open)closeSheet(false);state.active=b.dataset.ex;state.openRow=state.openRow===b.dataset.ex?'':b.dataset.ex;setGymFocus(state.active,false);render();return;}
      if(b.dataset.quickWeek!==undefined){const programPage=state.page==='Program',candidate=programPage?state.day:cd,day=activeDayIndicesV6().includes(candidate)?candidate:activeDayIndicesV6()[0];selectQuickWorkout(Number(b.dataset.quickWeek),day,programPage);render();if(dialog.open)wtPick();return;}
      if(b.dataset.quickDay!==undefined){if(dialog.open)closeSheet(false);const day=Number(b.dataset.quickDay);if(b.dataset.quickProgram==='1'){if(!activeDayIndicesV6().includes(day))throw Error('Ta trening ni aktiven.');state.day=day;}else selectQuickWorkout(cw,day);render();return;}
      if(b.dataset.progress){state.progress=b.dataset.progress;if(state.progress==='Zgodovina'){const latest=latestWorkoutDate(state.date);if(latest)selectDate(latest);}render();return;}
      if(b.dataset.date){selectDate(b.dataset.date);render();return;}
      if(b.dataset.weightRange!==undefined){state.weightDays=Number(b.dataset.weightRange);render();return;}
      if(b.dataset.historyPick!==undefined){state.session=Number(b.dataset.historyPick);state.exercise='';render();return;}
      if(b.dataset.strength){state.strength=b.dataset.strength;state.point=-1;render();return;}
      if(b.dataset.editRef){editRef(JSON.parse(b.dataset.editRef));return;}
      if(b.dataset.profile){await switchProfile(b.dataset.profile);render();return;}
      if(b.dataset.onboard){closeSheet(false);finishOnboarding(b.dataset.onboard);return;}
      if(b.dataset.restPreset){const n=Number(b.dataset.restPreset);dialog.querySelector('[name="minutes"]').value=Math.floor(n/60);dialog.querySelector('[name="seconds"]').value=n%60;return;}
      const act=b.dataset.act,index=Number(b.dataset.index),e=activeExercise();if(!act)return;
      if(dialog.open&&['cycle-new','program-current','workout-add','quick-next'].includes(act))closeSheet(false);
      if(act==='alarm-permission'){await window.WTRestNotifications?.requestAlarm?.();tick();return;}
      if(act==='wt-layout'){wtSwitchLayout();render();return;}
      if(act==='wt-pause'){pauseTrainingV2();render();notify(activeSessionContext?.pausedAt?'Čas treninga je ustavljen.':'Čas treninga spet teče.');return;}
      if(act==='wt-list'){sheet('Vaje',wtList()+button('workout-add',glyph('Plus')+'Dodaj vajo','cg-action cg-full'),()=>{},'Zapri',undefined,true);return;}
      if(act==='wt-pick'){wtPick();return;}
      if(act==='wt-log'){if(!busy)$('[data-log-form]')?.querySelector('[type=submit]')?.click();return;}
      if(act==='wt-next'){
        const i=workoutCache.indexOf(e);
        const next=workoutCache.slice(i+1).concat(workoutCache.slice(0,i)).find(x=>x.status!=='done');
        if(next){state.openRow=state.active=next.key;setGymFocus(next.key,false);render();}
        else if(stRun){if(state.focus){state.focus=false;setGymMode(false);render();}$('[data-act=session-finish]')?.click();}
        else{if(state.focus){state.focus=false;setGymMode(false);render();}wtPick();}
        return;
      }
      if(act==='modal-close'){closeSheet();return;}
      if(act==='storage-retry'){if(!storageHasPendingWrites())return;const ok=retryPendingStorageWrites();setSaveState(ok?'ok':'error');notify(ok?'Shranjeno.':'Shranjevanje ni uspelo. Izvozi podatke v Nastavitvah → Varnostna kopija.',!ok);return;}
      if(act==='focus'){state.focus=!state.focus;setGymMode(state.focus);}
      else if(act==='cycle-menu'){state.cycleMenu=!state.cycleMenu;}
      else if(act==='quick-next')selectQuickWorkout(cw,index);
      else if(act==='recovery-resume'){closeSheet(false);resumeSessionV6();state.focus=true;state.active=localStorage.getItem('wt_active_ex')||'';}
      else if(act==='recovery-discard'){closeSheet(false);await discardSessionV6();if(window.v6RecoveryPending){showRecovery();return;}}
      else if(act==='prev'||act==='next'){const i=workoutCache.indexOf(e)+(act==='next'?1:-1);state.active=workoutCache[Math.max(0,Math.min(workoutCache.length-1,i))].key;setGymFocus(state.active,false);}
      else if(act==='session-start'||act==='session-finish'){if(window.v6RecoveryPending){showRecovery();return;}const wasRunning=stRun;await toggleSess();if(wasRunning&&!stRun){const t=currentTimerV6();if(t)stopT(t.key);state.focus=false;state.openRow='';const rec=getSessions()[0];if(rec){const p50=rec.programChanges||[];render();workoutSummaryV41(rec,p50);return;}}if(!wasRunning&&stRun)workoutCache=currentRows();if(!wasRunning&&stRun){const first=workoutCache.find(x=>x.key===state.active&&x.status!=='done')||workoutCache.find(x=>x.status!=='done')||workoutCache[0];state.openRow=first?.key||'';state.active=first?.key||state.active;}}
      else if(act==='set-add-one'){savePlanAction(e,{type:'add',count:1,kg:'',reps:''});notify('Serija dodana. Teža se prenese iz prejšnje serije.');}
      else if(act==='set-remove-last'){savePlanAction(e,{type:'remove',index:e.target-1});notify('Zadnja serija odstranjena. Opravljene ostanejo.');}
      else if(act==='set-edit'){editRef({kind:'sets',key:e.key,ri:index},true);return;}
      else if(act==='set-undo'){if(!await ask('Razveljavim oznako opravljeno za to serijo? Kilogrami in ponovitve ostanejo v načrtu.','Razveljavi'))return;const rows=getSets()[e.key]||[];if(!rows[index]?.done)return;tgSet(e.key,index,cd,e.ei,getCyc().num);window.WTFocusPatchV10.syncFromStorage(e.key);showDay(cd);}
      else if(act==='rest-settings'){editRestSheet();return;}
      else if(act==='kg-step'||act==='reps-step'){const field=act==='kg-step'?'kg':'reps',input=b.closest('[data-log-form]')?.querySelector(`[data-field="${field}"]`);if(!input)return;input.value=compactStepValueV34(input.value!==''?input.value:(input.placeholder||''),Number(b.dataset.dir),field==='kg'?getKgStep():getRepsStep(),field);input.dispatchEvent(new Event('input',{bubbles:true}));return;}
      else if(act==='exercise-menu'){exerciseMenu();return;}
      else if(act==='toast-undo'){const u=lastLoggedV41;lastLoggedV41=null;message.textContent='';if(!u||Date.now()-u.at>20000)return;const rows=getSets()[u.key]||[];if(!rows[u.index]?.done)return;tgSet(u.key,u.index,cd,u.ei,u.cn);const t=currentTimerV6();if(t&&t.key===u.key){restNotifiedId=t.id;stopT(t.key);}window.WTFocusPatchV10.syncFromStorage(u.key);showDay(cd);state.active=u.key;render();notify('Serija razveljavljena. Teža in ponovitve ostanejo v polju.');return;}
      else if(act==='exercise-note'){editExerciseNoteV41();return;}
      else if(act==='p50-import'){importP50V42();return;}
      else if(act==='p50-reset'){const ex=workoutCache.find(x=>x.key===b.dataset.key);if(!ex||!ex.p50)return;const all=getSets(),n=ex.p50.sets.length,rows=(all[ex.key]||[]).map(r=>r&&r.done?r:{kg:'',reps:'',done:false});let last=rows.length;while(last>n&&!(rows[last-1]&&rows[last-1].done))last--;all[ex.key]=rows.slice(0,last);const counts=getSetCounts();delete counts[ex.key];if(!saveSets(all)||!saveSetCounts(counts))throw Error('Ni shranjeno.');draft.delete(ex.key);showDay(cd);notify('Nazaj na program: '+n+' '+(n===1?'serija':n===2?'seriji':n<5?'serije':'serij')+' s predpisanimi težami in ponovitvami. Opravljene serije ostanejo.');}
      else if(act==='p50-skip'){const key=b.dataset.key||e?.key;if(!key)return;const m=p50SkipMapV45(),off=!m[key];if(off)m[key]=true;else delete m[key];commitStorageBatch([[P50_SKIP_KEY,JSON.stringify(m)]]);draft.delete(key);if(dialog.open)closeSheet(false);showDay(cd);notify(off?'Danes brez Program +50: vaja po svoje, program ostane na istem treningu.':'Spet po Program +50.');}
      else if(act==='p50-link-here'){const ex=workoutCache.find(x=>x.key===b.dataset.key)||e;if(!ex)return;if(!compactCanRemoveExerciseV34(getSets()[ex.key]))throw Error('Vaja ima že potrjene serije. Poveži jo po treningu (Program → uredi vajo).');const st=p50GetV42();if(!st?.lifts[b.dataset.lift])throw Error('Vaje ni v Program +50.');const all=getDayLists(),it=all[cd]?.[ex.ei];if(!it||it.id!==ex.item.id)throw Error('Vaja ni več na tem dnevu.');it.p50={lift:b.dataset.lift};if(!saveDayLists(all))throw Error('Program ni shranjen.');draft.delete(ex.key);showDay(cd);notify(`»${ex.name}« je povezana s Program +50 (${st.lifts[b.dataset.lift].name}).`);}
      else if(act==='p50-paste'){pasteP50V43();return;}
      else if(act==='p50-paste-clip'){const area=dialog.querySelector('textarea[name="json"]');try{const t=await navigator.clipboard.readText();if(area&&t){area.value=t;notify('Besedilo prilepljeno.');}else notify('Odložišče je prazno.',true);}catch(e){notify('Telefon ne dovoli branja odložišča. Dolgo pritisni v polje in izberi Prilepi.',true);}return;}
      else if(act==='p50-lift'){
        const quick=!!b.closest('.cg-menu');
        editP50LiftV42(b.dataset.lift);
        if(quick)dialog.querySelector('[data-act=phase-early]:not([disabled])')?.click();
        return;
      }
      else if(act==='p50-undo'){guardProgram();const id=b.dataset.lift;if(!await ask('Razveljavim zadnji napredek te vaje? Faza, 1RM, TM in naslednji trening se vrnejo na stanje pred zadnjim treningom.','Razveljavi'))return;const st=p50CloneV42();const e=p50UndoLastV42(st,id);p50SaveV42(st);draft.clear();showDay(cd);notify(`Razveljavljeno: ${e.label}.`);}
      else if(act==='p50-remove'){const id=b.dataset.lift;if(!await ask('Odstranim to vajo iz Program +50? Povezava s treningom se odstrani, serije in zgodovina treningov ostanejo.','Odstrani'))return;guardProgram();const st=p50CloneV42();if(!st?.lifts[id])return;delete st.lifts[id];st.order=st.order.filter(x=>x!==id);const all=getDayLists();Object.values(all).forEach(rows=>(rows||[]).forEach(it=>{if(it&&it.p50&&it.p50.lift===id)delete it.p50;}));if(!saveDayLists(all))throw Error('Program ni shranjen.');p50SaveV42(st);afterProgram();notify('Vaja odstranjena iz Program +50.');}
      else if(act==='summary-history'){const date=b.dataset.summaryDate;closeSheet(false);state.page='Napredek';state.progress='Zgodovina';selectDate(date||dateKey(new Date()));}
      else if(act==='theme-set'){const id=uiThemeIdV41({uiTheme:b.dataset.theme});commitStorageBatch([[V6_KEYS.settings,JSON.stringify({...getV6Settings(),uiTheme:id})]]);notify('Barvna tema: '+UI_THEMES_V41.find(t=>t.id===id).name+'.');}
      else if(act==='exercise-add'||act==='workout-add'){addExerciseToWorkout();return;}
      else if(act==='exercise-remove-week'){
        if(!compactCanRemoveExerciseV34(getSets()[e.key]))throw Error('Vaja ima zabeležene serije. Najprej jih razveljavi.');
        if(!await ask(`Odstranim »${e.name}« iz tega treninga? Velja samo za teden ${cw+1}. Vrneš jo na seznamu vaj ali v Programu.`,'Odstrani'))return;
        if(!compactCanRemoveExerciseV34(getSets()[e.key]))throw Error('Vaja ima zabeležene serije. Najprej jih razveljavi.');
        const at=Math.max(0,workoutCache.findIndex(x=>x.key===e.key)),hidden=getHiddenEx();hidden[e.key]=true;
        draft.delete(e.key);if(state.openRow===e.key)state.openRow='';
        setHidden(hidden,`»${e.name}« je odstranjena iz tega treninga.`);
        workoutCache=currentRows();const next=workoutCache[Math.min(at,workoutCache.length-1)];state.active=next?.key||'';if(state.active)setGymFocus(state.active,false);
      }
      else if(act==='exercise-disable'){
        if(!compactCanRemoveExerciseV34(getSets()[e.key]))throw Error('Vaja ima zabeležene serije. Najprej jih razveljavi.');
        if(!await ask(`Izključim »${e.name}« iz programa? Ne bo se prikazovala v nobenem tednu. Zgodovina ostane, vključiš jo v Programu.`,'Izključi'))return;
        const at=Math.max(0,workoutCache.findIndex(x=>x.key===e.key));
        setExerciseActiveV39(cd,e.ei,false);notify(`»${e.name}« je izključena iz programa. Zgodovina ostane.`);
        workoutCache=currentRows();const next=workoutCache[Math.min(at,workoutCache.length-1)];state.active=next?.key||'';if(state.active)setGymFocus(state.active,false);
      }
      else if(act==='day-unhide'){const hidden=getHiddenEx(),keys=hiddenHere().map(x=>x.key);if(!keys.length)return;keys.forEach(k=>{delete hidden[k];});setHidden(hidden,backInWorkoutText(keys.length));}
      else if(act==='program-unhide'){const hidden=getHiddenEx(),k=sdk(getCyc().num,cw,state.day,index);if(!hidden[k])return;delete hidden[k];setHidden(hidden,'Vaja je spet v tem tednu.');}
      else if(act==='default-rest'){defaultRestSheet();return;}
      else if(act==='default-rest-reset'){if(!safeRemoveRaw('wt_default_rest'))throw Error('Ponastavitev ni uspela.');closeSheet(false);notify('Privzeti počitek odstranjen. Velja počitek po vrsti vaje.');}
      else if(act==='rest-start')startT(e.key,e.rest);
      else if(act==='rest-stop'){const t=currentTimerV6();if(t){restNotifiedId=t.id;stopT(t.key);}}
      else if(act==='rest-toggle'){const t=currentTimerV6();if(t)pauseResumeTimerV6(t.key);}
      else if(act==='rest-minus'||act==='rest-plus')adjustTimerV6(act==='rest-plus'?30:-30);
      else if(act==='exercise-info'){sheet(e.name,`<p class="cg-small">${esc(e.item.d||'Opis še ni dodan.')}</p><p class="cg-footnote">${esc(e.item.tip||'')}</p><label class="cg-checkline"><input name="plate" type="checkbox" ${window.WTReleasePatchV13.plateEnabled(e.key)?'checked':''}> Kalkulator plošč za to vajo</label><label>Bolečina (0–10)<input name="pain" type="number" min="0" max="10" value="${getPain(e.key)}"></label>`,data=>{window.WTReleasePatchV13.setPlateEnabled(e.key,data.has('plate'));setExPain(e.key,Number(data.get('pain')),cd,e.ei,getCyc().num);});return;}
      else if(act==='program-current'){state.page='Program';state.day=cd;}
      else if(act==='program-edit'){editProgram(index);return;}
      else if(act==='program-add'){if(navigationLocked()){addExerciseToWorkout(state.day);return;}addExercise();return;}
      else if(act==='program-replace'){replaceExercise(index);return;}
      else if(act==='program-remove'){await removeExercise(index);return;}
      else if(act==='day-delete'){await deleteDay();return;}
      else if(act==='program-up'){guardProgram();await autoBackupToIDB();guardProgram();moveBuilderExerciseV6(state.day,index,-1);afterProgram();}
      else if(act==='program-down'){guardProgram();await autoBackupToIDB();guardProgram();moveBuilderExerciseV6(state.day,index,1);afterProgram();}
      else if(act==='program-toggle'){const it=getDayLists()[state.day]?.[index];if(!it)throw Error('Vaja ni več na tem dnevu.');const wasOff=!!it.programDisabled;setExerciseActiveV39(state.day,index,wasOff);notify(wasOff?'Vaja je spet aktivna.':'Vaja je neaktivna. Zgodovina ostane.');}
      else if(act==='day-edit'){editDay();return;}
      else if(act==='day-add'||act==='day-duplicate'){await addDay(act==='day-duplicate');return;}
      else if(act==='program-day'||act==='inactive-day'){state.day=index;}
      else if(act==='month-prev'||act==='month-next'){const d=new Date(state.year,state.month+(act==='month-next'?1:-1),1);state.year=d.getFullYear();state.month=d.getMonth();}
      else if(act==='history-meta'){editHistoryMeta();return;}
      else if(act==='history-delete'){deleteHistorySession();return;}
      else if(act==='history-add'){addHistorySet(index);return;}
      else if(act==='history-undo')await undoHistoryEditV24();
      else if(act==='history-sources'){state.page='Nastavitve';state.settings='sources';state.flagged=true;state.limit=50;}
      else if(act==='pr-check'){prCheckSheet();return;}
      else if(act==='source-more')state.limit+=50;
      else if(act==='strength-back'){state.strength='';state.point=-1;}
      else if(act==='strength-prev'||act==='strength-next'){const series=compactStrengthSeriesV26(sessions(),state.strength);state.point=compactStrengthNavV30(series,state.point,act==='strength-next'?'next':'prev');}
      else if(act==='strength-history'){const point=compactStrengthSeriesV26(sessions(),state.strength).find(p=>p.si===state.point);if(point){selectDate(point.date);state.session=point.si;const si=sessions()[point.si];state.exercise=String(si.exercises.findIndex(e=>compactNameV26(e.name)===state.strength));state.progress='Zgodovina';state.flagged=false;}}
      else if(act==='weight-add'||act==='weight-edit'){editWeight(b.dataset.dateKey);return;}
      else if(act==='meas-add'||act==='meas-edit'){editMeas(b.dataset.dateKey);return;}
      else if(act==='program'){state.page='Program';state.settings='';}
      else if(['equipment','history','backup','phase','advanced','alarm','progression','app','theme','program50'].includes(act)){state.page='Nastavitve';state.settings=act;state.flagged=false;}
      else if(act==='update')await window.WTAndroidUpdates.check();
      else if(act==='diagnostics')await copyDiagnosticsV18();
      else if(act==='draft-restore'){guardProgram();await restorePreviousDayDraftV18();}
      else if(act==='tm-advance'||act==='tm-reset'){guardProgram();await (act==='tm-advance'?advance531Cycle():reset531Cycle());}
      else if(act==='cycle-new'){guardProgram();const current=getCyc(),completedWeeks=PROG.weeks.filter((_,i)=>weekOverview(i).status==='done').length;const warning=completedWeeks<PROG.weeks.length?`V ciklu ${current.num} je v celoti opravljenih ${completedWeeks}/${PROG.weeks.length} tednov. `:'';if(!await ask(warning+`Začnem cikel ${Number(current.num)+1}, teden 1? Stare serije in zgodovina ostanejo shranjene. Training max se ne spremeni.`,'Začni cikel'))return;guardProgram();await autoBackupToIDB();guardProgram();const cycle=getCyc(),next=Number(cycle.num)+1;commitStorageBatch([[LS.cycle,JSON.stringify({...cycle,num:next,startDates:{...cycle.startDates,[next]:dateKey(new Date())}})]]);setWeek(0);showDay(activeDayIndicesV6()[0]??0);state.day=cd;state.page='Trening';state.focus=false;setGymMode(false);state.active='';state.openRow='';state.cycleMenu=false;draft.clear();notify('Cikel '+next+' je pripravljen.');}
      else if(act==='settings-back'){state.settings='';}
      else if(act==='phase-start'){guardProgram();const expected=JSON.stringify(getPhases());sheet('Začetek trenutne faze',`<p class="cg-small">${getActiveProfile()==='bulk'?'Bulk':'Cut'} · stare meritve ostanejo shranjene.</p><label>Datum začetka<input name="start" type="date" value="${dateKey(new Date())}" required></label>`,data=>{guardProgram();const phases=getPhases();if(JSON.stringify(phases)!==expected)throw Error('Faze so se spremenile.');const start=data.get('start');phases.forEach(p=>{if(!p.end)p.end=start;});phases.push({type:getActiveProfile(),start,end:null});commitStorageBatch([['wt_phases',JSON.stringify(phases)]]);notify('Začetek faze shranjen.');});return;}
      else if(act==='phase-date'){guardProgram();const phases=getPhases(),expected=JSON.stringify(phases),p=phases[index];sheet('Začetek in konec faze',`<label>Začetek<input name="start" type="date" value="${esc(p.start)}" required></label><label>Konec (prazno = aktivna)<input name="end" type="date" value="${esc(p.end||'')}"></label>`,data=>{guardProgram();if(JSON.stringify(getPhases())!==expected)throw Error('Faze so se spremenile.');const start=data.get('start'),end=data.get('end');if(end&&end<start)throw Error('Konec ne more biti pred začetkom.');phases[index]={...p,start,end:end||null};commitStorageBatch([['wt_phases',JSON.stringify(phases)]]);notify('Datumi faze shranjeni.');});return;}
      else if(act==='tm'){const tms=get531TMs();sheet('5/3/1 · Training max',`<p class="cg-small">Osnovni TM. Obstoječi zamik ciklov ostane ohranjen.</p>${['bench','squat','deadlift','ohp'].map(l=>`<label>${l}<input type="number" name="${l}" value="${tms[l]||''}" min="1" max="500" step="any"></label>`).join('')}`,data=>{guardProgram();const next={...get531TMs()};for(const l of ['bench','squat','deadlift','ohp']){const v=data.get(l);if(v)next[l]=Number(v);else delete next[l];}if(!safeSetRaw('wt_531tm',JSON.stringify(next)))throw Error('TM ni shranjen.');notify('Osnovni TM shranjen.');});return;}
      else if(act==='export')await exportData();
      else if(act==='import')importData();
      else if(act==='snapshot'){const ok=await autoBackupToIDB('manual');notify(ok?'Lokalna kopija shranjena.':'Lokalna kopija ni uspela.',!ok);}
      else if(act==='backup-download'){await downloadBackupFromIDB(index);return;}
      else if(act==='backup-restore')await restoreLocalCopyV40(index);
      render();
    }catch(error){notify(error.message,true);}
  }
  // Focus while typing: the on-screen keyboard leaves little room, so the step bar,
  // progress strip and header step aside and the field is scrolled above the keyboard.
  function typingField(el){return !!(el&&el.matches?.('input,select,textarea')&&el.closest('.cg-fscroll'));}
  function revealField(el){if(typingField(el))el.scrollIntoView({block:'center'});}
  function bind(){
    root.addEventListener('click',click);
    dialog.addEventListener('click',ev=>{
      if(ev.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(ev.clientX<r.x||ev.clientX>r.right||ev.clientY<r.y||ev.clientY>r.bottom)closeSheet();
    });
    root.addEventListener('touchstart',ev=>{swipeV41=null;if(state.page!=='Trening'||dialog.open||ev.touches.length!==1)return;const t=ev.target;if(!t.closest?.('.cg-fscroll,.wt-log')||t.closest('input,textarea,select'))return;swipeV41={x:ev.touches[0].clientX,y:ev.touches[0].clientY,at:Date.now()};},{passive:true});
    root.addEventListener('touchend',ev=>{const sw=swipeV41;swipeV41=null;if(!sw||dialog.open||state.page!=='Trening')return;const t=ev.changedTouches[0],dir=compactSwipeDirV41(t.clientX-sw.x,t.clientY-sw.y,Date.now()-sw.at);if(!dir)return;const i=workoutCache.indexOf(activeExercise())+dir;if(i<0||i>=workoutCache.length)return;state.active=workoutCache[i].key;setGymFocus(state.active,false);render();},{passive:true});
    root.addEventListener('focusin',event=>{if(event.target.matches('input[data-field]'))event.target.select();if(!typingField(event.target))return;root.classList.add('cg-typing');setTimeout(()=>revealField(event.target),250);});
    root.addEventListener('focusout',()=>setTimeout(()=>{if(!typingField(root.getRootNode().activeElement))root.classList.remove('cg-typing');},0));
    window.visualViewport?.addEventListener('resize',()=>revealField(root.getRootNode().activeElement));
    message.addEventListener('click',()=>{if(message.classList.contains('cg-message-error')){message.textContent='';message.classList.remove('cg-message-error');clearTimeout(message._timer);}});
    root.addEventListener('input',event=>{const el=event.target,e=activeExercise();if(el.dataset.field&&e){const values=valuesForSetV42(e);draft.set(e.key,{...values,[el.dataset.field]:el.value});updatePlates();}});
    root.addEventListener('change',event=>{const el=event.target,e=activeExercise();try{
      if(el.hasAttribute('data-plan-index')){if(!el.reportValidity())return;const index=Number(el.dataset.planIndex),row=e.rows[index]||{};savePlanAction(e,{type:'edit',values:[{index,kg:el.dataset.planField==='kg'?el.value:row.kg??'',reps:el.dataset.planField==='reps'?el.value:row.reps??''}]},false);workoutCache=currentRows();const next=valuesFor(activeExercise());for(const field of ['kg','reps','rpe']){const input=$(`[data-field="${field}"]`);if(input)input.value=next[field]??'';}updatePlates();return;}
      if(el.hasAttribute('data-history-date'))selectDate(el.value);
      if(el.hasAttribute('data-history-exercise'))state.exercise=el.value;
      if(el.hasAttribute('data-flagged')){state.flagged=el.checked;state.limit=50;}
      if(el.name==='barKind'){const bar=$('[name="bar"]');bar.readOnly=el.value!=='custom';if(el.value!=='custom')bar.value=el.value;return;}
      // Editing a field inside a settings form must not re-render the page (that would reset the form to stored values).
      if(el.closest('dialog')||el.closest('[data-equipment-form]')||el.closest('[data-advanced-form]')||el.closest('[data-source-search]')||el.hasAttribute('data-field'))return;
      render();
    }catch(error){notify(error.message,true);}});
    root.addEventListener('submit',async event=>{
      const form=event.target;if(form.closest('dialog'))return;event.preventDefault();if(!form.reportValidity())return;
      try{
        if(form.hasAttribute('data-log-form')){if(busy)return;const e=activeExercise(),v0=valuesForSetV42(e),v=withSuggestionV41(v0,setSuggestionV42(e,v0.index));busy=true;form.querySelector('[type="submit"]').disabled=true;let started=false;try{
          // Confirming a set starts the workout first, so the set always belongs to a saved session. Values are read before starting.
          if(stRun&&activeSessionContext?.pausedAt)pauseTrainingV2();
          if(!stRun){if(window.v6RecoveryPending){showRecovery();return;}if(localStorage.getItem(LS_SESS))throw Error('Najprej obnovi ali zaključi shranjen trening.');await toggleSess();if(!stRun){busy=false;render();return;}started=true;state.openRow=e.key;state.active=e.key;}
          const ok=await window.WTFocusPatchV10.logValues(e.key,{kg:v.kg,reps:v.reps,rpe:v.rpe},v.index);if(ok){draft.delete(e.key);hapticV41();lastLoggedV41={key:e.key,index:v.index,ei:e.ei,cn:getCyc().num,at:Date.now()};busy=false;render();notify(started?'Trening začet · serija zabeležena.':'Serija zabeležena.',false,{act:'toast-undo',label:'Razveljavi'});return;}else notify('Serija ni shranjena. Preveri vnos.',true);}finally{busy=false;const submit=form.querySelector('[type=submit]');if(submit)submit.disabled=false;}render();}
        if(form.hasAttribute('data-source-search')){state.query=new FormData(form).get('query').trim();state.limit=50;render();}
        if(form.hasAttribute('data-advanced-form')){const data=new FormData(form),alarm={...getAlarmSettings()},rules={...getV6Settings()};for(const k of ['sound','vibrate','notif'])alarm[k]=data.has(k);alarm.volume=Number(data.get('volume'));alarm.melody=data.get('melody');for(const k of ['progression','smartRest','restWarning'])rules[k]=data.has(k);for(const k of ['rpeUp','rpeDown','painStop'])rules[k]=Number(data.get(k));rules.completionUp=100;commitStorageBatch([['wt_alarm6',JSON.stringify(alarm)],[V6_KEYS.settings,JSON.stringify(rules)]]);initAlarmUI();renderV6Settings();notify('Nastavitve shranjene.');render();}
        if(form.hasAttribute('data-equipment-form')){const data=new FormData(form),plates=data.getAll('plate').map(Number);if(!plates.length)throw Error('Označi vsaj eno razpoložljivo ploščo.');const gym={...getGym(),bar:Number(data.get('bar')),plates};commitStorageBatch([[LS.gym,JSON.stringify(gym)],['wt_collars_kg',String(Number(data.get('collars')))],[V6_KEYS.settings,JSON.stringify({...getV6Settings(),plateCalculator:data.has('show')})]]);notify('Oprema shranjena.');render();}
      }catch(error){busy=false;notify(error.message,true);}
    });
    dialog.addEventListener('cancel',event=>{event.preventDefault();closeSheet();});
  }
  function tick(){
    if(!root?.isConnected)return;$$('[data-session-clock]').forEach(el=>el.textContent=duration(sessionElapsedV2()/1000));
    const host=$('.cg-rest-host');if(host){const t=currentTimerV6(),signature=t?`${t.id}|${t.paused}|${!!window.WTRestNotifications?.needsAlarm?.()}`:'';if(host.dataset.timer!==signature){host.dataset.timer=signature;host.innerHTML=restBar();}const left=t?(t.paused?t.remainingSec:Math.max(0,Math.ceil((t.endTs-Date.now())/1000))):0;
      const step=restNotifyStep(t,left,restActiveId,restNotifiedId);restActiveId=step.activeId;restNotifiedId=step.notifiedId;if(step.fire)notify('Počitek končan.');
      if(!left)host.innerHTML='';else host.querySelector('[data-rest-clock]')?.replaceChildren(clock(left));}
    setSaveState(storageHasPendingWrites()?'error':'ok');
  }
  function setSaveState(state){
    const btn=$('[data-save-state]');if(!btn)return;
    if(btn.dataset.saveState===state)return;
    btn.dataset.saveState=state;
    const text=$('[data-save-text]');if(text)text.textContent=state==='saving'?'Shranjujem…':state==='error'?'Ni shranjeno':'Shranjeno';
  }
  function showRecovery(){
    if(!window.v6RecoveryPending)return;
    document.getElementById('v6-recovery-pop')?.classList.remove('on');
    const context=v6RecoveryContext;
    sheet('Nedokončan trening',`<p class="cg-small">${esc(context?`${DAY_NAMES[context.dayIdx]||'Trening'} · ${new Date(context.startISO).toLocaleString('sl-SI')}`:'Najden je shranjen aktivni trening.')}<br>Zabeležene serije so shranjene.</p><div class="cg-sheet-actions">${button('recovery-discard','Opusti trening','cg-quiet')}${button('recovery-resume','Nadaljuj','cg-action')}</div>`,()=>{},'Pozneje');
  }
  async function initialize(){
    const host=document.createElement('div');host.id='wt-compact-host';const shadow=host.attachShadow({mode:'open'});document.body.prepend(host);
    const ready=['css/compact-reference.css','css/compact-shell.css','css/compact-v4.css','css/training.css','css/detail.css'].map(path=>new Promise((resolve,reject)=>{const link=document.createElement('link');link.rel='stylesheet';link.href=new URL(path,document.baseURI);link.onload=resolve;link.onerror=()=>reject(Error('Slog novega vmesnika se ni naložil.'));shadow.append(link);}));
    const logo=`<svg viewBox="0 0 46 32" width="36" aria-hidden="true"><path d="M1 3h8l2.4 15L19.6 3H27l2.1 15L37.5 3H46L30.2 30h-7.5l-2.2-14L13 30H5.4Z"/></svg>`;
    const app=document.createElement('div');app.id='cg-app';app.innerHTML=`<div class="cg-shell"><header class="cg-header"><button class="cg-brand" data-page="Trening">${logo}<span>Workout Tracker</span></button>${button('storage-retry','<i class="cg-save-dot" aria-hidden="true"></i><span data-save-text>Shranjeno</span>','cg-savebtn','data-save-state="ok" aria-live="polite"')}<button class="wt-gear" data-page="Nastavitve" aria-label="Nastavitve">${glyph('Settings')}</button></header><div class="cg-message" role="status" aria-live="polite"></div><main class="cg-main"></main><nav class="cg-nav" aria-label="Glavna navigacija"></nav><dialog aria-label="Urejanje"></dialog></div>`;shadow.append(app);root=app;main=$('.cg-main');nav=$('.cg-nav');header=$('.cg-header');message=$('.cg-message');dialog=$('dialog');
    try{await Promise.all(ready);}catch(error){host.remove();document.documentElement.removeAttribute('data-ui');toast(error.message,'err');return;}
    document.documentElement.classList.add('compact-shell-v27');state.focus=getGymMode();state.day=cd;state.active=localStorage.getItem('wt_active_ex')||'';
    // Legacy settings nodes remain hidden for the existing data integrations.
    bind();
    const originalToast=window.toast;window.toast=function(text,kind){originalToast.apply(this,arguments);notify(text,kind==='err');};
    const originalMarkSave=window.markSaveStateV15;window.markSaveStateV15=function(state){if(typeof originalMarkSave==='function')originalMarkSave.apply(this,arguments);setSaveState(state==='saved'?'ok':state==='saving'?'saving':'error');};
    setSaveState(storageHasPendingWrites()?'error':'ok');
    window.uiConfirm=ask;window.uiPrompt=(text,value='')=>new Promise(resolve=>sheet('Vnos',`<label>${esc(text)}<input name="value" value="${esc(value??'')}"></label>`,data=>resolve(data.get('value')),'Shrani',()=>resolve(null)));
    window.chooseImportMode=summary=>new Promise(resolve=>sheet('Obnovi varnostno kopijo',`<p class="cg-small" style="white-space:pre-wrap">${esc(summary)}</p><label>Način obnove<select name="mode"><option value="merge">Združi · obdrži trenutne ob konfliktu</option><option value="replace">Zamenjaj vse z varnostno kopijo</option></select></label>`,data=>resolve(data.get('mode')),'Obnovi',()=>resolve(null)));
    window.maybeShowOnboarding=()=>{document.getElementById('onboarding-pop')?.classList.remove('on');if(localStorage.getItem('wt_onboarding_done'))return;
      const choice=(p,label,sub)=>`<button type="button" class="cg-choice" data-onboard="${p}"><strong>${label}</strong><small>${sub}</small></button>`;
      sheet('Dobrodošel',`<p class="cg-small">Izberi fazo telesne sestave. Vaje in zgodovina ostanejo tvoje tudi ob poznejšem preklopu.</p><div class="cg-choice-grid">${choice('cut','Cut','Ohranjanje moči · manj utrujenosti')}${choice('bulk','Bulk','Rast mišic · več delovnih serij')}</div>`,()=>{},'Pozneje',undefined,true);};
    const originalDay=window.showDay;window.showDay=function(){const result=originalDay.apply(this,arguments);queue();return result;};
    const originalPage=window.showPage;window.showPage=function(p){const result=originalPage.apply(this,arguments);if(p==='workout')state.page='Trening';else if(p==='program')state.page='Program';else if(p==='tools')state.page='Nastavitve';else if(['gymlog','bodyweight','stats'].includes(p)){state.page='Napredek';state.progress={gymlog:'Zgodovina',bodyweight:'Teža',stats:'Moč'}[p];}queue();return result;};
    const originalOnboarding=window.finishOnboarding;window.finishOnboarding=function(){const result=originalOnboarding.apply(this,arguments);if(!getPhases().length)commitStorageBatch([['wt_phases',JSON.stringify([{type:getActiveProfile(),start:dateKey(new Date()),end:null}])]]);queue();return result;};
    const originalRestore=window.restoreSession;window.restoreSession=function(){const result=originalRestore.apply(this,arguments);showRecovery();return result;};
    document.addEventListener('visibilitychange',tick);setInterval(tick,500);render();if(window.v6RecoveryPending)showRecovery();else maybeShowOnboarding();
    window.WTCompactShellV27={refresh:render,shadowRoot:shadow};
    // Capacitor's injected Android bridge returns a listener handle synchronously.
    if(window.Capacitor?.isNativePlatform?.()){
      const appPlugin=window.Capacitor.Plugins?.App;
      if(appPlugin?.addListener)Promise.resolve(appPlugin.addListener('backButton',wtBack)).catch(()=>{});
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});else initialize();
})();
