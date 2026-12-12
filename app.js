const WORKOUT_KEY='liftGrowthWorkoutsV1';
const ROUTINE_KEY='liftGrowthRoutinesV2';
const DRAFT_KEY='liftGrowthWorkoutDraftV1';
const DB_NAME='liftGrowthDB';
const DB_STORE='kv';
let workouts=[];
let routines=[];
let dbPromise=null;
let currentGrouping='week';
let currentRange='3m';
let currentViz='line';
let deferredPrompt=null;
const $=id=>document.getElementById(id);
const today=()=>new Date().toISOString().slice(0,10);

const EXERCISE_LIBRARY=[
 // Chest
 'Bench Press','Incline Press','Incline Bench Press','Decline Bench Press','Dumbbell Bench Press','Incline Dumbbell Bench Press','Chest Press','Chest Press Machine','Smith Machine Bench Press','Smith Machine Incline Press','Cable Fly','Pec Fly','Pec Deck','Push-Up',
 // Shoulders
 'Shoulder Press','Dumbbell Shoulder Press','Machine Shoulder Press','Smith Machine Shoulder Press','Arnold Press','Lateral Raise','Dumbbell Lateral Raise','Cable Lateral Raise','Front Raise','Rear Delt','Rear Delt Fly','Reverse Pec Deck',
 // Back
 'Lat Pulldown','Neutral Grip Lat Pulldown','Wide Grip Lat Pulldown','Close Grip Lat Pulldown','Assisted Pull-Up','Cable Row','Seated Row','Seated Row Machine','Chest Supported Row','One-Arm Dumbbell Row','Straight-Arm Pulldown','Machine Row','Back Extension',
 // Biceps
 'Bicep Curls','Biceps Curl','Dumbbell Curl','Alternating Dumbbell Curl','Hammer Curl','Preacher Curl','Machine Preacher Curl','Cable Curl','Incline Dumbbell Curl',
 // Triceps
 'Tricep Extensions','Triceps Extension','Triceps Pushdown','Rope Triceps Pushdown','Overhead Triceps Extension','Cable Overhead Triceps Extension','Skull Crusher','Assisted Dip','Dip Machine',
 // Quads / hamstrings / glutes
 'Squat','Back Squat','Front Squat','Smith Machine Squat','Goblet Squat','Hack Squat','Leg Press','Single-Leg Press','Leg Extension','Leg Curl','Seated Leg Curl','Lying Leg Curl','Romanian Deadlift','Deadlift','Smith Machine Romanian Deadlift','Good Morning','Bulgarian Split Squat','Walking Lunge','Reverse Lunge','Hip Thrust','Smith Machine Hip Thrust','Glute Kickback','Cable Glute Kickback',
 // Hips / calves
 'Hip Abduction Machine','Hip Adduction Machine','Standing Hip Abduction','Standing Hip Adduction','Calf Extension','Calf Raise','Standing Calf Raise','Seated Calf Raise','Leg Press Calf Raise',
 // Core
 'Abdominal Crunch Machine','Cable Crunch','Hanging Knee Raise','Captain Chair Knee Raise','Plank','Side Plank','Torso Rotation Machine','Russian Twist',
 // Common cable / functional movements
 'Face Pull','Cable Wood Chop','Farmer Carry'
]

const EXERCISE_ALIASES={
 'seated rows':'Seated Row',
 'seated row':'Seated Row',
 'bicep curl':'Bicep Curls',
 'biceps curls':'Bicep Curls',
 'bicep curls':'Bicep Curls',
 'tricep extension':'Tricep Extensions',
 'tricep extensions':'Tricep Extensions',
 'triceps extension':'Tricep Extensions',
 'triceps extensions':'Tricep Extensions',
 'leg curls':'Leg Curl',
 'leg curl':'Leg Curl',
 'leg extensions':'Leg Extension',
 'leg extension':'Leg Extension',
 'calf extensions':'Calf Extension',
 'calf extension':'Calf Extension',
 'calf raises':'Calf Raise',
 'hip abductors':'Hip Abduction Machine',
 'hip abductor':'Hip Abduction Machine',
 'hip abduction':'Hip Abduction Machine',
 'hip adductors':'Hip Adduction Machine',
 'hip adductor':'Hip Adduction Machine',
 'hip adduction':'Hip Adduction Machine',
 'hip aductors':'Hip Adduction Machine',
 'hip aductor':'Hip Adduction Machine',
 'squats':'Squat',
 'squat':'Squat',
 'deadlifts':'Deadlift',
 'romanian deadlifts':'Romanian Deadlift',
 'rdl':'Romanian Deadlift',
 'rdls':'Romanian Deadlift',
 'pec fly machine':'Pec Fly',
 'rear delts':'Rear Delt',
 'lat pull down':'Lat Pulldown',
 'lat pull downs':'Lat Pulldown'
}

const starters=[
 {id:'starter-upper-a',name:'Upper A',exercises:[['Bench Press',3,6],['Lat Pulldown',3,8],['Shoulder Press',3,8],['Cable Row',3,10],['Biceps Curl',3,10],['Triceps Pushdown',3,10]]},
 {id:'starter-lower-a',name:'Lower A',exercises:[['Back Squat',3,6],['Romanian Deadlift',3,8],['Leg Press',3,10],['Leg Curl',3,10],['Calf Raise',4,12]]},
 {id:'starter-push',name:'Push',exercises:[['Bench Press',3,6],['Incline Bench Press',3,8],['Shoulder Press',3,8],['Lateral Raise',3,12],['Triceps Pushdown',3,10]]},
 {id:'starter-pull',name:'Pull',exercises:[['Lat Pulldown',3,8],['Chest Supported Row',3,8],['Cable Row',3,10],['Biceps Curl',3,10],['Hammer Curl',3,10]]},
 {id:'starter-legs',name:'Legs',exercises:[['Back Squat',3,6],['Romanian Deadlift',3,8],['Leg Press',3,10],['Leg Extension',3,12],['Leg Curl',3,10],['Calf Raise',4,12]]},
 {id:'starter-full',name:'Full Body',exercises:[['Back Squat',3,6],['Bench Press',3,6],['Lat Pulldown',3,8],['Shoulder Press',3,8],['Romanian Deadlift',3,8]]}
];

function safeParse(v,fallback){try{return v?JSON.parse(v):fallback}catch{return fallback}}
function uid(){return crypto?.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random().toString(16).slice(2)}`}
function setStorageStatus(text,isError=false){const el=$('storageStatus');if(!el)return;el.textContent=text;el.style.color=isError?'#fca5a5':'';}
function safeLocalGet(key){try{return localStorage.getItem(key)}catch(err){console.warn('localStorage read unavailable',err);return null}}
function safeLocalSet(key,value){try{localStorage.setItem(key,value);return true}catch(err){console.warn('localStorage write unavailable',err);return false}}
function safeLocalRemove(key){try{localStorage.removeItem(key)}catch(err){console.warn('localStorage remove unavailable',err)}}
function openDb(){
 if(dbPromise)return dbPromise;
 dbPromise=new Promise((resolve,reject)=>{
  if(!('indexedDB' in window)){reject(new Error('IndexedDB unavailable'));return;}
  const req=indexedDB.open(DB_NAME,1);
  req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(DB_STORE))db.createObjectStore(DB_STORE)};
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error||new Error('IndexedDB open failed'));
 });
 return dbPromise;
}
async function idbGet(key){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(DB_STORE,'readonly');const req=tx.objectStore(DB_STORE).get(key);req.onsuccess=()=>resolve(req.result??null);req.onerror=()=>reject(req.error);});}
async function idbSet(key,value){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(DB_STORE,'readwrite');tx.objectStore(DB_STORE).put(value,key);tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('IndexedDB write aborted'));});}
async function idbDelete(key){const db=await openDb();return new Promise((resolve,reject)=>{const tx=db.transaction(DB_STORE,'readwrite');tx.objectStore(DB_STORE).delete(key);tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);});}
async function storageGet(key){
 try{const v=await idbGet(key);if(v!=null)return v;}catch(err){console.warn('IndexedDB read failed; using localStorage fallback',err)}
 return safeLocalGet(key);
}
async function storageSet(key,value){
 let idbOk=false;
 try{await idbSet(key,value);idbOk=true;}catch(err){console.error('IndexedDB write failed',err)}
 const localOk=safeLocalSet(key,value);
 if(idbOk){setStorageStatus('Saved on this device');return true;}
 if(localOk){setStorageStatus('Saved using fallback storage');return true;}
 setStorageStatus('Storage unavailable',true);return false;
}
async function storageDelete(key){try{await idbDelete(key)}catch(err){console.warn('IndexedDB delete failed',err)}safeLocalRemove(key)}
async function saveWorkouts(){return storageSet(WORKOUT_KEY,JSON.stringify(workouts))}
async function saveRoutines(){return storageSet(ROUTINE_KEY,JSON.stringify(routines))}
function restElapsed(start,now){return Math.max(0,Math.floor((now-start)/1000))}
function restDuration(v){return Math.min(3600,Math.max(1,Math.round(Number(v)||90)))}
function restRecords(w){return Array.isArray(w.restRecords)?w.restRecords.filter(r=>r&&Number.isFinite(r.actual)&&r.actual>=0&&Number.isFinite(r.target)&&r.target>0):[]}
function restStats(records){if(!records.length)return null;const values=records.map(r=>r.actual),total=values.reduce((a,b)=>a+b,0);return {count:values.length,total,average:Math.round(total/values.length),min:Math.min(...values),max:Math.max(...values)}}
function restFormat(s){return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
let recordedRest=[],activeRest=null,restInterval=null,restAudio=null;
function restSummary(records){const x=restStats(records);return x?'<div class="rest-summary"><strong>Recorded rest</strong><div class="muted">'+x.count+' intervals · Average '+restFormat(x.average)+' · Shortest '+restFormat(x.min)+' · Longest '+restFormat(x.max)+' · Total '+restFormat(x.total)+'</div><div class="muted">Target / actual: '+records.map(r=>restFormat(r.target)+' / '+restFormat(r.actual)).join(' · ')+'</div></div>':''}
function restAlarm(){try{if(restAudio&&restAudio.state==='running'){for(let i=0;i<3;i++){const o=restAudio.createOscillator(),g=restAudio.createGain(),t=restAudio.currentTime+i*.32;o.frequency.value=880;g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+.24);o.connect(g);g.connect(restAudio.destination);o.start(t);o.stop(t+.25)}}}catch(e){}try{navigator.vibrate?.([200,100,200])}catch(e){}}
function restKey(name){return canonicalExerciseName(name||'').toLowerCase()}
function restPreference(name){try{return restDuration(JSON.parse(localStorage.getItem('liftGrowthExerciseRest')||'{}')[restKey(name)]||$('restDefault').value)}catch(e){return restDuration($('restDefault').value)}}
function restForCard(card){return {restTarget:restDuration(card.querySelector('.restTarget').value),restRecords:restRecords(card)}}
function renderRestRecords(card){const records=restRecords(card);card.querySelector('.restRecorded').innerHTML=restSummary(records);card.querySelector('.restUndo').disabled=!records.length}
function updateRest(card=activeRest?.card){if(!card)return;const running=activeRest?.card===card,remaining=running?activeRest.target-restElapsed(activeRest.start,Date.now()):restDuration(card.querySelector('.restTarget').value);card.querySelector('.restClock').textContent=(remaining<0?'+':'')+restFormat(Math.abs(remaining));card.querySelector('.restStatus').textContent=!running?'Ready':remaining<=0?'Target reached — ready for next set':'Resting';card.querySelector('.restStop').disabled=!running;card.querySelector('.restCancel').disabled=!running;if(running&&remaining<=0&&!activeRest.alerted){activeRest.alerted=true;restAlarm()}}
function cancelRest(){const card=activeRest?.card;clearInterval(restInterval);restInterval=null;activeRest=null;if(card)updateRest(card)}
function resetRestWorkout(){cancelRest();recordedRest=[]}
function startRest(card){cancelRest();try{const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){restAudio=restAudio||new Audio();restAudio.resume().catch(()=>{})}}catch(e){}const target=restDuration(card.querySelector('.restTarget').value);activeRest={card,start:Date.now(),target,alerted:false};updateRest(card);restInterval=setInterval(()=>updateRest(),200)}
function stopRest(card){if(activeRest?.card!==card)return;card.restRecords.push({target:activeRest.target,actual:restElapsed(activeRest.start,Date.now())});cancelRest();renderRestRecords(card);saveDraft()}
function setupRest(card,target){card.restRecords=restRecords(target||{}).slice();const input=card.querySelector('.restTarget'),name=card.querySelector('.exercise-name');input.value=target?.restTarget||restPreference(name.value);name.addEventListener('change',()=>{if(activeRest?.card===card)cancelRest();input.value=restPreference(name.value);updateRest(card)});input.addEventListener('change',()=>{input.value=restDuration(input.value);try{const p=JSON.parse(localStorage.getItem('liftGrowthExerciseRest')||'{}');if(restKey(name.value)){p[restKey(name.value)]=Number(input.value);localStorage.setItem('liftGrowthExerciseRest',JSON.stringify(p))}}catch(e){}updateRest(card)});card.querySelector('.restStart').addEventListener('click',()=>startRest(card));card.querySelector('.restStop').addEventListener('click',()=>stopRest(card));card.querySelector('.restCancel').addEventListener('click',()=>{if(activeRest?.card===card)cancelRest()});card.querySelector('.restUndo').addEventListener('click',()=>{card.restRecords.pop();renderRestRecords(card);saveDraft()});updateRest(card);renderRestRecords(card)}
function initRest(){const input=$('restDefault');try{input.value=restDuration(localStorage.getItem('liftGrowthRestDefault')||90)}catch(e){}input.addEventListener('change',()=>{input.value=restDuration(input.value);try{localStorage.setItem('liftGrowthRestDefault',input.value)}catch(e){}for(const card of document.querySelectorAll('#exerciseRows .exercise-card')){card.querySelector('.restTarget').value=restPreference(card.querySelector('.exercise-name').value);updateRest(card)}});document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateRest()})}
function exerciseRestProgress(ws,name){const groups=new Map();for(const w of ws)for(const e of w.exercises||[]){const key=canonicalExerciseName(e.name);if(name!=='__all__'&&key!==name)continue;const records=restRecords(e);if(records.length)groups.set(key,[...(groups.get(key)||[]),...records])}return [...groups].map(([key,records])=>'<strong>'+escapeHtml(key)+'</strong>'+restSummary(records)).join('')}
function serializeDraft(){return {restRecords:recordedRest.slice(),date:$('date')?.value||today(),name:$('workoutName')?.value||'',routineId:$('routineQuickSelect')?.value||'',workoutTypeOverride:$('workoutType')?.value||'Auto',exercises:[...document.querySelectorAll('#exerciseRows .exercise-card')].map(card=>({name:card.querySelector('.exercise-name')?.value||'',...loadForm(card),...restForCard(card),status:card.querySelector('.exercise-status')?.value||'Completed',note:card.querySelector('.exercise-note')?.value||'',sets:[...card.querySelectorAll('.set-entry')].map(row=>({weight:row.querySelector('.set-weight')?.value||'',reps:row.querySelector('.set-reps')?.value||'',rir:row.querySelector('.set-rir')?.value||''}))}))}}
let draftTimer=null;
function saveDraft(){clearTimeout(draftTimer);draftTimer=setTimeout(()=>{storageSet(DRAFT_KEY,JSON.stringify(serializeDraft()))},180)}
async function deleteDraft(){await storageDelete(DRAFT_KEY)}
async function restoreDraft(){const d=safeParse(await storageGet(DRAFT_KEY),null);if(!d||!Array.isArray(d.exercises)||!d.exercises.length)return false;$('date').value=d.date||today();$('workoutName').value=d.name||'';$('workoutType').value=d.workoutTypeOverride||'Auto';$('exerciseRows').innerHTML='';d.exercises.forEach(e=>addExercise(e.name||'',Math.max(1,e.sets?.length||1),'',e.sets||[],e));recordedRest=restRecords(d);if(d.routineId&&routines.some(r=>r.id===d.routineId))$('routineQuickSelect').value=d.routineId;return true}
async function loadPersistentData(){
 const storedWorkouts=safeParse(await storageGet(WORKOUT_KEY),[]);
 const storedRoutines=safeParse(await storageGet(ROUTINE_KEY),[]);
 workouts=Array.isArray(storedWorkouts)?storedWorkouts:[];
 routines=Array.isArray(storedRoutines)?storedRoutines:[];
 // Migrate any existing localStorage data into IndexedDB on first v11 launch.
 if(workouts.length)await storageSet(WORKOUT_KEY,JSON.stringify(workouts));
 if(routines.length)await storageSet(ROUTINE_KEY,JSON.stringify(routines));
}
async function verifyStorage(){
 const key='liftGrowthStorageProbe';const value=`ok-${Date.now()}`;
 try{await storageSet(key,value);const read=await storageGet(key);await storageDelete(key);if(read===value){setStorageStatus('Storage verified');return true;}}catch(err){console.error('Storage verification failed',err)}
 setStorageStatus('Storage verification failed',true);return false;
}
async function requestPersistentStorage(){try{if(navigator.storage?.persist){await navigator.storage.persist()}}catch(err){console.warn('Persistent storage request failed',err)}}
function escapeHtml(s=''){return String(s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]))}
function e1rm(w,r){return r===1?w:w*(1+r/30)}
function fmt(n){return Math.round(n).toLocaleString()}
function fmtDate(s){const [y,m,d]=s.split('-').map(Number);return new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'}).format(new Date(y,m-1,d))}
function startOfWeek(d){const x=new Date(d+'T12:00:00');const day=(x.getDay()+6)%7;x.setDate(x.getDate()-day);x.setHours(0,0,0,0);return x}

function canonicalExerciseName(value){
 const clean=String(value||'').trim(); if(!clean)return '';
 const alias=EXERCISE_ALIASES[clean.toLowerCase()];
 if(alias)return alias;
 // IMPORTANT: canonicalization must not call exerciseCatalog(), because the
 // catalog includes saved workouts and normalizing those workouts calls this
 // function again. That created an infinite recursion after the first import.
 const exact=EXERCISE_LIBRARY.find(n=>n.toLowerCase()===clean.toLowerCase());
 return exact||clean;
}
function exerciseCatalog(){
 // Read saved exercise names directly; do not normalize them while building
 // the catalog. This keeps catalog construction non-recursive.
 const prior=workouts.flatMap(w=>(w.exercises||[]).map(e=>canonicalExerciseName(e?.name||''))).filter(Boolean);
 return [...new Set([...EXERCISE_LIBRARY,...prior])].sort((a,b)=>a.localeCompare(b));
}
function latestExercisePerformance(name){
 const key=String(name||'').trim().toLowerCase(); if(!key)return null;
 const ordered=[...workouts].sort((a,b)=>b.date.localeCompare(a.date));
 for(const w of ordered){
  const matches=normalizedWorkout(w).exercises.filter(e=>e.name.trim().toLowerCase()===key);
  if(!matches.length)continue;
  const sets=matches.flatMap(e=>e.sets).filter(s=>s.weight>0&&s.reps>0);
  if(sets.length)return {date:w.date,workoutName:w.name,sets};
 }
 return null;
}
function renderPreviousPerformance(card){
 const out=card.querySelector('.previous-performance'); if(!out)return;
 const name=canonicalExerciseName(card.querySelector('.exercise-name')?.value||'');
 if(!name){out.textContent='Choose an exercise to see your previous performance.';return;}
 const last=latestExercisePerformance(name);
 if(!last){out.innerHTML=`<strong>No previous session</strong><span>First logged session for ${escapeHtml(name)}.</span>`;return;}
 const setText=last.sets.map(s=>`${s.weight}×${s.reps}${s.rir==null?'':` @${s.rir} RIR`}`).join(' · ');
 const top=Math.max(...last.sets.map(s=>s.weight));
 const best=Math.max(...last.sets.map(s=>e1rm(s.weight,s.reps)));
 out.innerHTML=`<strong>Last: ${fmtDate(last.date)}</strong><span>${escapeHtml(setText)}</span><small>Top ${top} lb · est. 1RM ${Math.round(best)} lb</small>`;
}
function setupExerciseAutocomplete(input,menu,onPick){
 const close=()=>{menu.classList.add('hidden');menu.innerHTML='';};
 const show=()=>{
  const q=input.value.trim().toLowerCase();
  const choices=exerciseCatalog().filter(n=>!q||n.toLowerCase().includes(q)).slice(0,8);
  menu.innerHTML='';
  choices.forEach(name=>{
   const b=document.createElement('button');b.type='button';b.className='exercise-suggestion';b.textContent=name;
   b.addEventListener('mousedown',e=>e.preventDefault());
   b.addEventListener('click',()=>{input.value=name;close();onPick?.(name);});menu.appendChild(b);
  });
  if(q&&!choices.some(n=>n.toLowerCase()===q)){
   const custom=document.createElement('div');custom.className='custom-exercise-hint';custom.textContent=`Keep “${input.value.trim()}” as a custom exercise`;menu.appendChild(custom);
  }
  menu.classList.toggle('hidden',!menu.children.length);
 };
 input.addEventListener('focus',show);input.addEventListener('input',()=>{show();onPick?.(input.value);});
 input.addEventListener('blur',()=>{setTimeout(close,120);const canonical=canonicalExerciseName(input.value);if(canonical)input.value=canonical;onPick?.(canonical);});
}

// Normalizes old workouts (weight/reps/sets on an exercise) into the new per-set structure.
function loadType(e){return ['standard','double','single','body','weighted','assisted','duration'].includes(e.loadType)?e.loadType:exerciseLoadMultiplier(e.name)===2?'double':'standard'}
function loadFields(e){return {loadType:loadType(e),bodyweight:Math.max(0,Number(e.bodyweight)||0),bodyFraction:e.bodyFraction==null||e.bodyFraction===''?null:Math.min(100,Math.max(0,Number(e.bodyFraction)||0))}}
function isBody(e){return ['body','weighted','assisted'].includes(loadType(e))}
function validSet(e,s){return loadType(e)==='duration'?s.reps>0:s.reps>0&&(isBody(e)||s.weight>0)}
function volumeParts(e){const n=normalizeExercise(e),t=n.loadType;let external=0,body=0;for(const s of n.sets){if(!validSet(n,s))continue;if(t==='duration')continue;const base=n.bodyweight&&n.bodyFraction!=null?n.bodyweight*n.bodyFraction/100:0;if(isBody(n)){body+=Math.max(0,base-(t==='assisted'?s.weight:0))*s.reps;if(t==='weighted')external+=s.weight*s.reps}else external+=s.weight*s.reps*(t==='double'?2:1)}return {external,body}}
function performanceUnits(e){const n=normalizeExercise(e);return isBody(n)||n.loadType==='duration'?n.sets.filter(s=>validSet(n,s)).reduce((a,s)=>a+s.reps,0):exerciseVolume(n)}
function loadForm(card){return {loadType:card.querySelector('.load-type').value,bodyweight:card.querySelector('.bodyweight').value,bodyFraction:card.querySelector('.body-fraction').value}}
function loadPreference(name){try{return JSON.parse(localStorage.getItem('liftGrowthLoadPreferences')||'{}')[canonicalExerciseName(name).toLowerCase()]||'standard'}catch(e){return 'standard'}}
function rememberLoad(e){try{const p=JSON.parse(localStorage.getItem('liftGrowthLoadPreferences')||'{}');p[e.name.toLowerCase()]=e.loadType;localStorage.setItem('liftGrowthLoadPreferences',JSON.stringify(p))}catch(err){}}
function updateLoadUI(card){const t=card.querySelector('.load-type').value;card.querySelector('.body-fields').classList.toggle('hidden',!isBody({loadType:t}));card.querySelector('.set-headings').children[1].textContent=t==='weighted'?'Added lb':t==='assisted'?'Assist lb':t==='double'?'Each lb':'Weight';card.querySelector('.set-headings').children[2].textContent=t==='duration'?'Seconds':'Reps';for(const row of card.querySelectorAll('.set-entry')){row.querySelector('.set-weight').disabled=t==='body'||t==='duration';row.querySelector('.set-reps').setAttribute('aria-label',t==='duration'?'Duration seconds':'Reps')}}
function volumeSummary(ws){const p=ws.flatMap(w=>w.exercises||[]).map(volumeParts).reduce((a,x)=>({external:a.external+x.external,body:a.body+x.body}),{external:0,body:0});return '<div class="muted">External: '+fmt(p.external)+' lb · Estimated bodyweight: '+fmt(p.body)+' lb · Combined: '+fmt(p.external+p.body)+' lb</div>'}
function normalizeExercise(ex){
 const name=canonicalExerciseName(ex.name||'');
 if(Array.isArray(ex.sets)) return {name,...loadFields(ex),restRecords:restRecords(ex),restTarget:ex.restTarget,status:ex.status||'Completed',note:ex.note||'',sets:ex.sets.map(s=>({weight:+s.weight||0,reps:+s.reps||0,rir:s.rir==null||s.rir===''?null:+s.rir}))};
 const count=Math.max(1,+ex.sets||1);
 return {name,...loadFields(ex),restRecords:restRecords(ex),restTarget:ex.restTarget,status:ex.status||'Completed',note:ex.note||'',sets:Array.from({length:count},()=>({weight:+ex.weight||0,reps:+ex.reps||0,rir:ex.rir==null?null:+ex.rir}))};
}
function normalizedWorkout(w){return {...w,exercises:(w.exercises||[]).map(normalizeExercise)}}
function exerciseLoadMultiplier(name){
 const n=canonicalExerciseName(name).toLowerCase();
 // Dumbbell library entries record the weight of one dumbbell. For bilateral
 // movements, normalized external load therefore uses both implements.
 if(n.includes('dumbbell')&&!/one-arm|single-arm|alternating/.test(n))return 2;
 return 1;
}
function exerciseVolume(ex){const p=volumeParts(ex);return p.external+p.body}
function sessionVolume(w){return (w.exercises||[]).reduce((sum,e)=>sum+exerciseVolume(e),0)}
function historicalExerciseVolumes(name,beforeWorkout,type){
 const key=canonicalExerciseName(name).toLowerCase();
 return workouts.filter(x=>x.id!==beforeWorkout.id&&(x.date<beforeWorkout.date||(x.date===beforeWorkout.date&&String(x.id)<String(beforeWorkout.id)))).flatMap(x=>normalizedWorkout(x).exercises.filter(e=>e.name.toLowerCase()===key&&loadType(e)===type).map(performanceUnits)).filter(v=>v>0).sort((x,y)=>x-y);
}
function relativeVolumeIndex(ex,w){
 const current=performanceUnits(ex),history=historicalExerciseVolumes(ex.name,w,loadType(ex));
 if(!current)return null;if(!history.length)return 100;
 const median=history[Math.floor(history.length/2)];return median?Math.max(50,Math.min(150,current/median*100)):100;
}
function setCountForWorkout(w){return (w.exercises||[]).reduce((sum,e)=>sum+normalizeExercise(e).sets.filter(s=>validSet(e,s)).length,0)}
function bestE1ForExercise(ex){const sets=normalizeExercise(ex).sets.filter(s=>s.weight>0&&s.reps>0);if(isBody(ex)||loadType(ex)==='duration')return 0;return sets.length?Math.max(...sets.map(s=>e1rm(s.weight,s.reps))):0}

$('date').value=today();

function renumberSets(exerciseNode){
 [...exerciseNode.querySelectorAll('.set-entry')].forEach((row,i)=>{row.querySelector('.set-number').textContent=`Set ${i+1}`;});
}
function addSet(exerciseNode, values={}){
 const node=$('setTemplate').content.firstElementChild.cloneNode(true);
 node.querySelector('.set-weight').value=values.weight??'';
 node.querySelector('.set-reps').value=values.reps??'';
 node.querySelector('.set-rir').value=values.rir??'';
 node.querySelector('.remove-set').addEventListener('click',()=>{node.remove();renumberSets(exerciseNode);updateWorkoutClassification();});
 exerciseNode.querySelector('.set-rows').appendChild(node);
 renumberSets(exerciseNode);updateLoadUI(exerciseNode);
 return node;
}
function addExercise(name='',setCount=3,targetReps='',prefillSets=null,target=null){
 const node=$('exerciseTemplate').content.firstElementChild.cloneNode(true);
 const nameInput=node.querySelector('.exercise-name');
 nameInput.value=canonicalExerciseName(name);
 node.querySelector('.load-type').value=target?.loadType||loadPreference(name);node.querySelector('.bodyweight').value=target?.bodyweight||'';node.querySelector('.body-fraction').value=target?.bodyFraction??'';node.querySelector('.load-type').addEventListener('change',()=>{updateLoadUI(node);updateWorkoutClassification()});nameInput.addEventListener('change',()=>{node.querySelector('.load-type').value=loadPreference(nameInput.value);updateLoadUI(node)});
 setupRest(node,target);
 if(target?.status)node.querySelector('.exercise-status').value=target.status;
 if(target?.note)node.querySelector('.exercise-note').value=target.note;
 setupExerciseAutocomplete(nameInput,node.querySelector('.exercise-suggestions'),()=>{renderPreviousPerformance(node);updateWorkoutClassification();});
 const rows=node.querySelector('.set-rows'); rows.innerHTML='';
 const sets=Array.isArray(prefillSets)&&prefillSets.length?prefillSets:Array.from({length:Math.max(1,+setCount||1)},()=>({reps:targetReps||''}));
 sets.forEach(s=>addSet(node,s));
 node.querySelector('.add-set').addEventListener('click',()=>{
  const prior=[...node.querySelectorAll('.set-entry')].at(-1);
  addSet(node,{reps:prior?.querySelector('.set-reps').value||targetReps||''});
 });
 node.querySelector('.fill-down').addEventListener('click',()=>{
  const all=[...node.querySelectorAll('.set-entry')]; if(all.length<2)return;
  const first={weight:all[0].querySelector('.set-weight').value,reps:all[0].querySelector('.set-reps').value,rir:all[0].querySelector('.set-rir').value};
  all.slice(1).forEach(r=>{r.querySelector('.set-weight').value=first.weight;r.querySelector('.set-reps').value=first.reps;r.querySelector('.set-rir').value=first.rir;});updateWorkoutClassification();
 });
 node.querySelector('.remove-exercise').addEventListener('click',()=>{if(activeRest?.card===node)cancelRest();node.remove();updateWorkoutClassification();saveDraft();});
 $('exerciseRows').appendChild(node);updateWorkoutClassification();
 renderPreviousPerformance(node);
 return node;
}
function clearWorkout(){
 resetRestWorkout();
 $('workoutName').value='';$('workoutType').value='Auto';if($('workoutNote'))$('workoutNote').value='';$('routineQuickSelect').value='';$('exerciseRows').innerHTML='';addExercise();deleteDraft();
}
$('addExercise').addEventListener('click',()=>addExercise('',3,''));
$('clearWorkout').addEventListener('click',clearWorkout);

function loadRoutineIntoLog(routine){
 resetRestWorkout();
 $('exerciseRows').innerHTML='';
 $('workoutName').value=routine.name;$('workoutType').value='Auto';
 routine.exercises.forEach(e=>addExercise(e.name,e.sets,e.reps,null,e));
 $('routineQuickSelect').value=routine.id;
 switchTab('log');
 window.scrollTo({top:0,behavior:'smooth'});
}

$('routineQuickSelect').addEventListener('change',e=>{
 const r=routines.find(x=>x.id===e.target.value);
 if(r)loadRoutineIntoLog(r);
});

$('saveWorkout').addEventListener('click',async()=>{
 const exercises=[...document.querySelectorAll('#exerciseRows .exercise-card')].map(card=>({
  name:canonicalExerciseName(card.querySelector('.exercise-name').value),...loadForm(card),...restForCard(card),status:card.querySelector('.exercise-status')?.value||'Completed',note:card.querySelector('.exercise-note')?.value.trim()||'',sets:[...card.querySelectorAll('.set-entry')].map(row=>({weight:+row.querySelector('.set-weight').value||0,reps:+row.querySelector('.set-reps').value||0,rir:row.querySelector('.set-rir').value===''?null:+row.querySelector('.set-rir').value})).filter(s=>validSet(loadForm(card),s))
 })).filter(x=>x.name&&(x.sets.length||x.status!=='Completed'));
 if(!exercises.some(x=>x.sets.length)){alert('Add at least one completed set.');return;}
 workouts.push({id:uid(),date:$('date').value||today(),name:$('workoutName').value.trim()||'Workout',workoutTypeOverride:$('workoutType')?.value||'Auto',goal:$('workoutGoal')?.value||'Balanced',note:$('workoutNote')?.value.trim()||'',restRecords:recordedRest.slice(),exercises});
 workouts.sort((a,b)=>a.date.localeCompare(b.date));const saved=await saveWorkouts();if(!saved){alert('Lift Growth could not save this workout on this device. Please export a backup and try again.');return;}exercises.forEach(rememberLoad);await deleteDraft();clearWorkout();$('date').value=today();renderAll();alert('Workout saved on this device.');
});


// v9: import ordinary workout text from notes, messages, coaches, or AI-generated plans.
function titleCaseExercise(value){
 return String(value||'').trim().replace(/\b\w/g,c=>c.toUpperCase());
}
function cleanImportLine(line){
 return String(line||'')
  .replace(/^\s*(?:[-*•▪◦]+|\d+[.)])\s*/, '')
  .replace(/\*\*/g,'')
  .replace(/^#+\s*/,'')
  .trim();
}
function findExerciseInText(line){
 const lower=line.toLowerCase();
 const names=[...exerciseCatalog(),...Object.keys(EXERCISE_ALIASES)].sort((a,b)=>b.length-a.length);
 const found=names.find(name=>{
  const n=name.toLowerCase();
  const i=lower.indexOf(n);
  if(i<0)return false;
  const before=i===0?' ':lower[i-1], after=i+n.length>=lower.length?' ':lower[i+n.length];
  return !/[a-z]/.test(before)&&!/[a-z]/.test(after);
 });
 return found?canonicalExerciseName(found):'';
}
function inferCustomExerciseName(line){
 let name=line
  .replace(/\([^)]*\)/g,' ')
  .split(/\s[-–—:]\s|:/)[0]
  .replace(/\b\d+(?:\.\d+)?\s*(?:lb|lbs|pounds?|kg|kgs)?\b.*$/i,'')
  .replace(/\b(?:sets?|reps?|at|for|x|×|@)\b.*$/i,'')
  .trim();
 if(!name || name.length>55)return '';
 return canonicalExerciseName(titleCaseExercise(name));
}
function parseWorkoutLine(raw){
 const line=cleanImportLine(raw);
 if(!line)return null;
 let sets=null,reps=null,weight=null;
 let m;
 // 3 sets of 8-10 at 165 lb / 3 sets x 8 reps @ 165
 m=line.match(/(\d+)\s*sets?\s*(?:of|x|×)?\s*(\d+)(?:\s*[-–]\s*\d+)?\s*(?:reps?)?(?:.*?(?:at|@)\s*(\d+(?:\.\d+)?)\s*(?:lb|lbs|pounds?|kg|kgs)?)?/i);
 if(m){sets=+m[1];reps=+m[2];if(m[3])weight=+m[3];}
 // 165 lb x 8 reps x 3 sets
 if(!sets && (m=line.match(/(\d+(?:\.\d+)?)\s*(?:lb|lbs|pounds?|kg|kgs)\s*(?:x|×)\s*(\d+)\s*(?:reps?)?\s*(?:x|×)\s*(\d+)\s*sets?/i))){weight=+m[1];reps=+m[2];sets=+m[3];}
 // 165 x 8 x 3 where the first value is clearly load-sized
 if(!sets && (m=line.match(/\b(\d+(?:\.\d+)?)\s*(?:x|×)\s*(\d+)\s*(?:x|×)\s*(\d+)\b/i))){
  const a=+m[1],b=+m[2],c=+m[3];
  if(a>30 && b<=50 && c<=20){weight=a;reps=b;sets=c;} else {sets=a;reps=b;}
 }
 // 120 for 10x3
 if(!sets && (m=line.match(/\b(\d+(?:\.\d+)?)\s*(?:lb|lbs|pounds?)?\s+for\s+(\d+)\s*(?:x|×)\s*(\d+)\b/i))){weight=+m[1];reps=+m[2];sets=+m[3];}
 // 3x8 @ 165 / 3 x 8 at 165
 if(!sets && (m=line.match(/\b(\d+)\s*(?:x|×)\s*(\d+)(?:\s*[-–]\s*\d+)?(?:\s*(?:reps?))?(?:.*?(?:at|@)\s*(\d+(?:\.\d+)?)\s*(?:lb|lbs|pounds?|kg|kgs)?)?/i))){sets=+m[1];reps=+m[2];if(m[3])weight=+m[3];}
 // One-set shorthand: 165 x 8 / 165 lb for 8
 if(!sets && (m=line.match(/\b(\d+(?:\.\d+)?)\s*(?:lb|lbs|pounds?)\s*(?:x|×|for)\s*(\d+)\b/i))){weight=+m[1];reps=+m[2];sets=1;}
 if(!(sets>0&&reps>0))return null;
 sets=Math.min(20,Math.max(1,sets));reps=Math.min(100,Math.max(1,reps));
 let name=findExerciseInText(line)||inferCustomExerciseName(line);
 if(!name)return null;
 const setData=Array.from({length:sets},()=>({weight:weight||'',reps,rir:''}));
 return {name,sets,reps,weight:weight||null,setData};
}
function parseImportedDate(text){
 const lines=String(text||'').split(/\r?\n/).map(cleanImportLine).filter(Boolean);
 for(const line of lines.slice(0,8)){
  // ISO or US numeric dates.
  let m=line.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if(m)return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
  m=line.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](20\d{2})\b/);
  if(m)return `${m[3]}-${String(m[1]).padStart(2,'0')}-${String(m[2]).padStart(2,'0')}`;
  // Month-name dates such as September 12, 2026.
  if(/\b20\d{2}\b/.test(line) && /(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(line)){
   const d=new Date(line.replace(/^(date\s*[:\-]\s*)/i,''));
   if(!Number.isNaN(d.getTime()))return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
 }
 return '';
}
function parseWorkoutText(text){
 const lines=String(text||'').split(/\r?\n/).map(cleanImportLine).filter(Boolean);
 const exercises=[];
 let workoutName='Imported Workout';
 let pendingHeading='';
 let current=null;

 const flushCurrent=()=>{
  if(!current||!current.name||!current.setData.length)return;
  const first=current.setData[0]||{};
  exercises.push({
   name:canonicalExerciseName(current.name),
   sets:current.setData.length,
   reps:first.reps||'',
   weight:first.weight||null,
   setData:current.setData
  });
  current=null;
 };

 const parseSingleSet=(line)=>{
  const s=String(line||'')
    .replace(/[×✕✖]/g,'x')
    .replace(/\u00a0/g,' ')
    .trim();

  // weight x reps, optionally followed by RIR.
  let m=s.match(/^(\d+(?:\.\d+)?)\s*(?:lb|lbs|pounds?|kg|kgs)?\s*[xX]\s*(\d+)(?:\s*reps?)?(?:\s*(?:@|,|-)?\s*RIR\s*[:=]?\s*(\d+(?:\.\d+)?))?$/i);
  if(m) return {weight:+m[1], reps:+m[2], rir:m[3]==null?'':+m[3]};

  // reps @/at weight, optionally followed by RIR.
  m=s.match(/^(\d+)\s*reps?\s*(?:@|at)\s*(\d+(?:\.\d+)?)\s*(?:lb|lbs|pounds?|kg|kgs)?(?:\s*(?:@|,|-)?\s*RIR\s*[:=]?\s*(\d+(?:\.\d+)?))?$/i);
  if(m) return {weight:+m[2], reps:+m[1], rir:m[3]==null?'':+m[3]};

  return null;
 };

 for(const line of lines){
  const singleSet=parseSingleSet(line);
  if(singleSet){
   if(!current && pendingHeading){
    current={name:pendingHeading,setData:[]};
    pendingHeading='';
   }
   if(current)current.setData.push(singleSet);
   continue;
  }

  // Compact one-line formats such as "Bench Press 3x8 @ 165".
  const parsed=parseWorkoutLine(line);
  if(parsed){
   flushCurrent();
   exercises.push(parsed);
   pendingHeading='';
   continue;
  }

  // A standalone exercise name followed by one line per set.
  const known=findExerciseInText(line);
  const hasDigits=/\d/.test(line);
  if(!hasDigits){
   if(current)flushCurrent();

   if(known){
    pendingHeading=known;
    continue;
   }

   // Keep only the most recent plausible heading. This lets headings such as
   // "Upper Body" be superseded by "Incline Press" before set lines begin.
   const candidate=line
    .replace(/[*_`]/g,'')
    .replace(/[:\-–—]+$/,'')
    .trim();
   if(candidate && candidate.length<=55 && !/^(notes?|warm[- ]?up|cool[- ]?down|sets?|reps?)$/i.test(candidate)){
    pendingHeading=canonicalExerciseName(titleCaseExercise(candidate));
    if(workoutName==='Imported Workout' && !known)workoutName=candidate;
   }
  }
 }
 flushCurrent();

 // Merge adjacent blocks with the same exercise name, preserving each set.
 const merged=[];
 for(const ex of exercises){
  const prior=merged.at(-1);
  if(prior && prior.name.toLowerCase()===ex.name.toLowerCase()){
   prior.setData=[...(prior.setData||[]),...(ex.setData||[])];
   prior.sets=prior.setData.length;
   prior.reps=prior.setData[0]?.reps||prior.reps;
   prior.weight=prior.setData[0]?.weight||prior.weight;
  }else merged.push(ex);
 }

 return {name:workoutName,date:parseImportedDate(text),exercises:merged};
}
function renderImportPreview(parsed){
 const box=$('importTextPreview');
 if(!parsed.exercises.length){box.classList.remove('hidden');box.innerHTML='<strong>No exercises recognized yet.</strong><span>Use an exercise heading followed by completed sets, for example: “Seated Row” then “170 x 10 @ RIR 2”.</span>';return;}
 box.classList.remove('hidden');
 box.innerHTML=`<strong>${parsed.exercises.length} exercise${parsed.exercises.length===1?'':'s'} recognized</strong><div class="import-preview-list">${parsed.exercises.map(e=>`<div><strong>${escapeHtml(e.name)}</strong>${(e.setData||[]).map((set,i)=>`<span>Set ${i+1}: ${set.weight||'—'} × ${set.reps||'—'}${set.rir!==''&&set.rir!=null?` · RIR ${set.rir}`:''}</span>`).join('')}</div>`).join('')}</div>`;
 if(parsed.date && !$('importWorkoutDate').dataset.edited)$('importWorkoutDate').value=parsed.date;
 if(parsed.name && parsed.name!=='Imported Workout' && !$('importWorkoutName').dataset.edited)$('importWorkoutName').value=parsed.name;
}
function currentImportedPlan(){
 const parsed=parseWorkoutText($('importTextInput').value);
 renderImportPreview(parsed);
 return parsed;
}
let importPreviewTimer=null;
function scheduleImportPreview(){
 clearTimeout(importPreviewTimer);
 importPreviewTimer=setTimeout(()=>{
  if($('importTextInput').value.trim()) currentImportedPlan();
  else { $('importTextPreview').classList.add('hidden'); $('importTextPreview').innerHTML=''; }
 },180);
}
async function pasteWorkoutText(){
 const input=$('importTextInput');
 const help=$('clipboardHelp');
 try{
  if(!navigator.clipboard?.readText)throw new Error('Clipboard API unavailable');
  const text=await navigator.clipboard.readText();
  if(!text.trim())throw new Error('Clipboard is empty');
  input.value=text;
  currentImportedPlan();
  help.textContent='Clipboard pasted. Review the recognized workout below.';
  help.classList.add('good');
 }catch(err){
  help.textContent='Direct clipboard access was blocked. Tap the workout text box, then choose Paste.';
  help.classList.remove('good');
  input.focus();
  input.select?.();
 }
}
function setEntryMode(mode){
 document.querySelectorAll('.entry-mode').forEach(btn=>{
  const active=btn.dataset.entryMode===mode;
  btn.classList.toggle('active',active);
  btn.setAttribute('aria-selected',active?'true':'false');
 });
 $('manualEntryPanel').classList.toggle('active',mode==='manual');
 $('importEntryPanel').classList.toggle('active',mode==='import');
 if(mode==='import')setTimeout(()=>$('importTextInput').focus(),30);
}
document.querySelectorAll('.entry-mode').forEach(btn=>btn.addEventListener('click',()=>setEntryMode(btn.dataset.entryMode)));
$('pasteImportText').addEventListener('click',pasteWorkoutText);
$('importTextInput').addEventListener('input',scheduleImportPreview);
$('importWorkoutDate').value=today();
$('importWorkoutDate').addEventListener('input',e=>e.target.dataset.edited='1');
$('importWorkoutName').addEventListener('input',e=>e.target.dataset.edited='1');
$('previewImportText').addEventListener('click',currentImportedPlan);
function hasMeaningfulManualEntry(){
 return [...document.querySelectorAll('#exerciseRows .exercise-card')].some(card=>{
  const name=card.querySelector('.exercise-name')?.value?.trim();
  const values=[...card.querySelectorAll('.set-entry input')].some(input=>String(input.value||'').trim());
  return !!name||values;
 }) || !!$('workoutName').value.trim();
}
function showImportMessage(message,isError=false){
 const el=$('importActionMessage');if(!el)return;
 el.textContent=message;el.classList.remove('hidden','good','bad');el.classList.add(isError?'bad':'good');
}
$('importAsWorkout').addEventListener('click',async()=>{
 let workout=null;
 let committed=false;
 try{
  const parsed=currentImportedPlan();
  if(!parsed.exercises.length){showImportMessage('No completed exercises were recognized. Your history was not changed.',true);return;}
  const date=$('importWorkoutDate').value||parsed.date||today();
  const name=$('importWorkoutName').value.trim()||parsed.name||'Imported Workout';
  const exercises=parsed.exercises.map(e=>({
   name:canonicalExerciseName(e.name||''),
   sets:(e.setData||[]).map(set=>({
    weight:+set.weight||0,
    reps:+set.reps||0,
    rir:set.rir===''||set.rir==null?null:+set.rir
   })).filter(set=>set.weight>0&&set.reps>0)
  })).filter(e=>e.name&&e.sets.length);
  if(!exercises.length){showImportMessage('No completed weighted sets were recognized. Your history was not changed.',true);return;}

  workout={id:uid(),date,name,workoutTypeOverride:$('importWorkoutType')?.value||'Auto',goal:$('importWorkoutGoal')?.value||'Balanced',exercises};
  const nextWorkouts=[...workouts,workout].sort((a,b)=>a.date.localeCompare(b.date));

  // Validate the complete workout before changing the in-memory history.
  nextWorkouts.forEach(w=>normalizedWorkout(w));
  const previousWorkouts=workouts;
  workouts=nextWorkouts;

  const saved=await saveWorkouts();
  if(!saved){
   workouts=previousWorkouts;
   showImportMessage('The workout was parsed, but could not be saved on this device. Your history was not changed.',true);
   return;
  }
  committed=true;

  // Render only after persistence succeeds.
  renderAll();
  $('importTextInput').value='';
  $('importTextPreview').classList.add('hidden');
  $('importWorkoutName').value='';
  $('importWorkoutName').dataset.edited='';
  $('importWorkoutDate').value=today();
  $('importWorkoutDate').dataset.edited='';
  showImportMessage(`Imported ${name} on ${date} into workout history.`);
 }catch(err){
  console.error('Historical workout import failed',err);
  if(workout && committed){
   workouts=workouts.filter(w=>w.id!==workout.id);
   try{await saveWorkouts()}catch(rollbackErr){console.error('Import rollback failed',rollbackErr)}
  }
  showImportMessage(`Import failed${err?.message?`: ${err.message}`:''}. Your workout history was left unchanged.`,true);
 }
});



function excelDate(v){
 if(v instanceof Date&&!Number.isNaN(v))return v.toISOString().slice(0,10);
 if(typeof v==='number'&&window.XLSX?.SSF?.parse_date_code){const d=XLSX.SSF.parse_date_code(v);if(d)return [d.y,String(d.m).padStart(2,'0'),String(d.d).padStart(2,'0')].join('-');}
 const d=new Date(v);return Number.isNaN(d)?'':d.toISOString().slice(0,10);
}
async function readExcelRows(file){
 if(!window.XLSX)throw new Error('Excel reader did not load. Check your connection and reload Lift Growth.');
 const data=await file.arrayBuffer(),wb=XLSX.read(data,{type:'array',cellDates:true}),rows=[];
 wb.SheetNames.forEach(sheet=>XLSX.utils.sheet_to_json(wb.Sheets[sheet],{defval:''}).forEach(r=>rows.push({...r,__sheet:sheet})));
 return rows;
}
function col(row,...names){const map=new Map(Object.keys(row).map(k=>[k.trim().toLowerCase().replace(/[_ -]+/g,''),row[k]]));for(const n of names){const v=map.get(n.toLowerCase().replace(/[_ -]+/g,''));if(v!==undefined&&v!=='')return v;}return '';}
async function importWorkoutExcel(file){
 try{
  const rows=await readExcelRows(file);if(!rows.length)throw new Error('No data rows were found.');
  const groups=new Map();
  rows.forEach(r=>{
   const exercise=canonicalExerciseName(col(r,'Exercise','Exercise Name','Movement'));if(!exercise)return;
   const date=excelDate(col(r,'Date','Workout Date'))||today(),name=String(col(r,'Workout','Workout Name','Session')||r.__sheet||'Excel Workout').trim();
   const key=date+'|'+name,type=normalizeWorkoutType(col(r,'Workout Type','Type')||'Auto'),goal=WORKOUT_GOALS.find(x=>x.toLowerCase()===String(col(r,'Goal')).toLowerCase())||'Balanced';
   if(!groups.has(key))groups.set(key,{id:uid(),date,name,workoutTypeOverride:type,goal,exercises:[]});
   const g=groups.get(key),weight=+col(r,'Weight','Weight lb','Load')||0,reps=+col(r,'Reps','Repetitions')||0,rir=col(r,'RIR','Reps In Reserve');
   let ex=g.exercises.find(x=>x.name.toLowerCase()===exercise.toLowerCase());if(!ex){ex={name:exercise,sets:[]};g.exercises.push(ex);}
   if(weight>0&&reps>0)ex.sets.push({weight,reps,rir:rir===''?null:+rir});
  });
  const incoming=[...groups.values()].map(w=>({...w,exercises:w.exercises.filter(e=>e.sets.length)})).filter(w=>w.exercises.length);
  if(!incoming.length)throw new Error('No completed weighted sets were recognized. Use columns Date, Workout, Exercise, Weight, Reps, and optional RIR, Workout Type, Goal.');
  const prior=[...workouts];workouts=[...workouts,...incoming].sort((x,y)=>x.date.localeCompare(y.date));if(!await saveWorkouts()){workouts=prior;throw new Error('Could not save imported workouts.');}
  renderAll();showImportMessage('Imported '+incoming.length+' workout'+(incoming.length===1?'':'s')+' from Excel.');
 }catch(err){console.error(err);showImportMessage('Excel import failed: '+err.message,true);}
 finally{$('workoutExcelFile').value='';}
}
async function importRoutineExcel(file){
 try{
  const rows=await readExcelRows(file);if(!rows.length)throw new Error('No data rows were found.');
  const groups=new Map();
  rows.forEach(r=>{
   const name=String(col(r,'Routine','Routine Name')||r.__sheet||'Excel Routine').trim(),exercise=canonicalExerciseName(col(r,'Exercise','Exercise Name','Movement'));
   const sets=+col(r,'Sets','Target Sets')||0,reps=+col(r,'Reps','Target Reps','Rep Min')||0,repMax=+col(r,'Rep Max','Max Reps')||null;if(!exercise||!sets||!reps)return;
   if(!groups.has(name))groups.set(name,{id:uid(),name,exercises:[]});groups.get(name).exercises.push({name:exercise,sets,reps,repMax});
  });
  const incoming=[...groups.values()].filter(r=>r.exercises.length);if(!incoming.length)throw new Error('No routine exercises were recognized. Use columns Routine, Exercise, Sets, Reps, and optional Rep Max.');
  const prior=[...routines];routines=[...routines,...incoming];if(!await saveRoutines()){routines=prior;throw new Error('Could not save imported routines.');}
  renderRoutines();updateLocalDataSummary();showRoutineImportMessage('Imported '+incoming.length+' routine'+(incoming.length===1?'':'s')+' from Excel.');
 }catch(err){console.error(err);showRoutineImportMessage('Excel import failed: '+err.message,true);}
 finally{$('routineExcelFile').value='';}
}
$('workoutExcelFile')?.addEventListener('change',e=>importWorkoutExcel(e.target.files?.[0]));
$('routineExcelFile')?.addEventListener('change',e=>importRoutineExcel(e.target.files?.[0]));

function parseRoutineText(text){
 const raw=String(text||'').split(/\r?\n/).map(cleanImportLine).filter(Boolean);
 let name='Imported Routine';
 const exercises=[];
 for(const line of raw){
  const s=line.replace(/[×✕✖]/g,'x').replace(/\u00a0/g,' ').trim();
  // Exercise — 3 x 8-10, Exercise: 3x10, optionally with "sets/reps".
  let m=s.match(/^(.+?)\s*(?:[-–—:]\s*)?(\d+)\s*(?:sets?\s*(?:of)?\s*)?[xX]\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*(?:reps?)?$/i);
  if(!m) m=s.match(/^(.+?)\s*[-–—:]\s*(\d+)\s*sets?\s*(?:of\s*)?(\d+)(?:\s*[-–]\s*(\d+))?\s*reps?$/i);
  if(m){
   const exName=canonicalExerciseName(m[1].replace(/[*_`]/g,'').trim());
   exercises.push({name:exName,sets:+m[2],reps:+m[3],repMax:m[4]?+m[4]:null});
   continue;
  }
  if(exercises.length===0 && !/\d/.test(s) && s.length<=60){
   name=s.replace(/[*_`:#]/g,'').trim()||name;
  }
 }
 return {name,exercises};
}
function renderRoutineImportPreview(){
 const parsed=parseRoutineText($('routineImportText').value);
 if(!$('routineImportName').dataset.edited)$('routineImportName').value=parsed.name==='Imported Routine'?'':parsed.name;
 const el=$('routineImportPreview');
 if(!parsed.exercises.length){el.classList.add('hidden');el.innerHTML='';return;}
 el.classList.remove('hidden');
 el.innerHTML=`<div class="preview-title"><strong>${parsed.exercises.length} exercises recognized</strong></div>`+
  parsed.exercises.map(e=>`<div class="preview-exercise"><strong>${escapeHtml(e.name)}</strong><span>${e.sets} sets · ${e.reps}${e.repMax?`–${e.repMax}`:''} reps</span></div>`).join('');
}
function showRoutineImportMessage(text,isError=false){
 const el=$('routineImportMessage');el.textContent=text;el.classList.remove('hidden');el.classList.toggle('error',isError);
}
document.querySelectorAll('.routine-entry-mode').forEach(btn=>btn.addEventListener('click',()=>{
 document.querySelectorAll('.routine-entry-mode').forEach(b=>b.classList.toggle('active',b===btn));
 $('routineManualPanel').classList.toggle('active',btn.dataset.routineMode==='manual');
 $('routineImportPanel').classList.toggle('active',btn.dataset.routineMode==='import');
}));
$('routineImportText').addEventListener('input',renderRoutineImportPreview);
$('routineImportName').addEventListener('input',()=>{$('routineImportName').dataset.edited='1'});
$('pasteRoutineText').addEventListener('click',async()=>{
 try{$('routineImportText').value=await navigator.clipboard.readText();renderRoutineImportPreview();}
 catch(err){showRoutineImportMessage('Clipboard access was blocked. Tap the text box and choose Paste.',true);}
});
$('saveImportedRoutine').addEventListener('click',async()=>{
 try{
  const parsed=parseRoutineText($('routineImportText').value);
  if(!parsed.exercises.length){showRoutineImportMessage('No routine exercises were recognized. Try lines such as “Lat Pulldown — 3 × 8-10”.',true);return;}
  const name=$('routineImportName').value.trim()||parsed.name;
  const exercises=parsed.exercises.map(e=>({name:e.name,sets:e.sets,reps:e.reps,repMax:e.repMax||null}));
  const prior=[...routines];
  routines=[...routines,{id:uid(),name,exercises}];
  const saved=await saveRoutines();
  if(!saved){routines=prior;showRoutineImportMessage('The routine was recognized but could not be saved on this device.',true);return;}
  renderRoutines();updateLocalDataSummary();
  $('routineImportText').value='';$('routineImportName').value='';$('routineImportName').dataset.edited='';
  $('routineImportPreview').classList.add('hidden');
  showRoutineImportMessage(`Saved ${name} as a reusable routine.`);
 }catch(err){console.error(err);showRoutineImportMessage(`Routine import failed${err?.message?`: ${err.message}`:''}.`,true);}
});
function routineCard(r,isStarter=false){
 const ex=r.exercises.map(e=>typeof e[0]==='string'?{name:e[0],sets:e[1],reps:e[2]}:e);
 const el=document.createElement('article');el.className='routine-card';
 el.innerHTML=`<div class="routine-card-head"><div><strong>${escapeHtml(r.name)}</strong><div class="muted">${ex.length} exercises</div></div><span class="routine-badge">${isStarter?'Template':'Saved'}</span></div><div class="routine-preview">${ex.slice(0,5).map(e=>`<span>${escapeHtml(e.name)} · ${e.sets}×${e.reps}</span>`).join('')}${ex.length>5?`<span>+${ex.length-5} more</span>`:''}</div><div class="routine-buttons"></div>`;
 const buttons=el.querySelector('.routine-buttons');
 if(isStarter){
  const add=document.createElement('button');add.className='primary small';add.textContent='Add to My Routines';add.addEventListener('click',()=>{
   const copy={id:uid(),name:r.name,exercises:ex.map(e=>({...e}))};
   const same=routines.find(x=>x.name.toLowerCase()===copy.name.toLowerCase());if(same)copy.name=`${copy.name} Copy`;
   routines.push(copy);saveRoutines();renderRoutines();
  });buttons.appendChild(add);
 }else{
  const start=document.createElement('button');start.className='primary small';start.textContent='Start workout';start.addEventListener('click',()=>loadRoutineIntoLog(r));buttons.appendChild(start);
  const edit=document.createElement('button');edit.className='secondary small';edit.textContent='Edit';edit.addEventListener('click',()=>openRoutineEditor(r));buttons.appendChild(edit);
  const del=document.createElement('button');del.className='text-btn danger';del.textContent='Delete';del.addEventListener('click',()=>{if(confirm(`Delete ${r.name}?`)){routines=routines.filter(x=>x.id!==r.id);saveRoutines();renderRoutines();}});buttons.appendChild(del);
 }
 return el;
}

function renderRoutines(){
 const list=$('routineList');list.innerHTML='';
 if(!routines.length)list.innerHTML='<div class="empty-state"><strong>No saved routines yet.</strong><span>Add a starter template or create your own.</span></div>';
 routines.forEach(r=>list.appendChild(routineCard(r)));
 const startersEl=$('starterList');startersEl.innerHTML='';starters.forEach(r=>startersEl.appendChild(routineCard(r,true)));
 const select=$('routineQuickSelect'),cur=select.value;select.innerHTML='<option value="">Blank workout</option>'+routines.map(r=>`<option value="${r.id}">${escapeHtml(r.name)}</option>`).join('');if(routines.some(r=>r.id===cur))select.value=cur;
}

function renumberRoutineExercises(){
 [...document.querySelectorAll('.routine-exercise-row')].forEach((row,i)=>{row.querySelector('.routine-order').textContent=String(i+1);});
}
function moveRoutineRow(row,direction){
 const parent=row.parentElement;
 if(direction<0&&row.previousElementSibling)parent.insertBefore(row,row.previousElementSibling);
 if(direction>0&&row.nextElementSibling)parent.insertBefore(row.nextElementSibling,row);
 renumberRoutineExercises();
}
function addRoutineExercise(name='',sets=3,reps=8){
 const node=$('routineExerciseTemplate').content.firstElementChild.cloneNode(true);
 const input=node.querySelector('.routine-exercise-name');input.value=canonicalExerciseName(name);node.querySelector('.routine-sets').value=sets;node.querySelector('.routine-reps').value=reps;
 setupExerciseAutocomplete(input,node.querySelector('.exercise-suggestions'));
 node.querySelector('.remove').addEventListener('click',()=>{node.remove();renumberRoutineExercises();});
 node.querySelector('.move-up').addEventListener('click',()=>moveRoutineRow(node,-1));
 node.querySelector('.move-down').addEventListener('click',()=>moveRoutineRow(node,1));
 $('routineExerciseRows').appendChild(node);renumberRoutineExercises();
}
function openRoutineEditor(r=null){
 $('routineId').value=r?.id||'';$('routineName').value=r?.name||'';$('routineDialogTitle').textContent=r?'Edit routine':'New routine';$('routineExerciseRows').innerHTML='';
 (r?.exercises?.length?r.exercises:[{name:'',sets:3,reps:8}]).forEach(e=>addRoutineExercise(e.name,e.sets,e.reps));
 $('routineDialog').showModal();
}
$('newRoutine').addEventListener('click',()=>openRoutineEditor());$('addRoutineExercise').addEventListener('click',()=>addRoutineExercise());$('closeRoutine').addEventListener('click',()=>$('routineDialog').close());
$('routineForm').addEventListener('submit',e=>{
 e.preventDefault();const name=$('routineName').value.trim();const exercises=[...document.querySelectorAll('.routine-exercise-row')].map(row=>({name:canonicalExerciseName(row.querySelector('.routine-exercise-name').value),sets:+row.querySelector('.routine-sets').value||0,reps:+row.querySelector('.routine-reps').value||0})).filter(x=>x.name&&x.sets>0&&x.reps>0);
 if(!name||!exercises.length){alert('Give the routine a name and add at least one exercise.');return;}
 const id=$('routineId').value;if(id){const idx=routines.findIndex(r=>r.id===id);if(idx>=0)routines[idx]={id,name,exercises};}else routines.push({id:uid(),name,exercises});
 saveRoutines();$('routineDialog').close();renderRoutines();
});


const WORKOUT_TYPES=['Auto','Upper','Lower','Push','Pull','Full Body','Core','Other'];
const WORKOUT_GOALS=['Balanced','Strength','Hypertrophy'];
function normalizeWorkoutType(v=''){
 const s=String(v).trim().toLowerCase();
 const exact=WORKOUT_TYPES.find(x=>x.toLowerCase()===s);if(exact)return exact;
 if(/upper/.test(s))return 'Upper';if(/lower|leg/.test(s))return 'Lower';if(/push/.test(s))return 'Push';if(/pull/.test(s))return 'Pull';if(/full|mixed/.test(s))return 'Full Body';return 'Other';
}
function classifyWorkout(w){
 let upper=0,lower=0,core=0,unknown=0,push=0,pull=0;
 for(const e of normalizedWorkout(w).exercises){
  if(e.status!=='Completed')continue;
  const count=e.sets.filter(s=>validSet(e,s)).length;if(!count)continue;
  const g=exerciseMuscleGroups(e.name);
  const u=g.some(x=>['chest','back','shoulders','biceps','triceps'].includes(x)),l=g.some(x=>['quads','hamstrings','glutes','calves'].includes(x));
  if(u&&l){upper+=count/2;lower+=count/2;}else if(u){upper+=count;if(g.some(x=>['chest','triceps'].includes(x)))push+=count;if(g.some(x=>['back','biceps'].includes(x)))pull+=count;}else if(l)lower+=count;else if(g.includes('core'))core+=count;else unknown+=count;
 }
 const total=upper+lower, known=total+core;
 const type=unknown>known||!known?'Other':!total?(unknown?'Other':'Core'):upper/total>=.8?'Upper':lower/total>=.8?'Lower':'Full Body';
 return {type,upper,lower,core,unknown,secondary:type==='Upper'?(push>0&&!pull?'Push':pull>0&&!push?'Pull':''):''};
}
function inferWorkoutType(w){
 const override=w?.workoutTypeOverride;
 return override&&override!=='Auto'?normalizeWorkoutType(override):classifyWorkout(w).type;
}
function workoutTypeLabel(type){return ({Upper:'Upper Body',Lower:'Lower Body','Full Body':'Mixed / Full Body',Other:'Unclassified'})[type]||type;}
function classificationLabel(w){
 const c=classifyWorkout(w),total=c.upper+c.lower;
 return workoutTypeLabel(inferWorkoutType(w))+(total?' — '+Math.round(c.upper/total*100)+'% Upper / '+Math.round(c.lower/total*100)+'% Lower':'')+(c.secondary?' · '+c.secondary:'')+(c.unknown?' · '+c.unknown+' unclassified sets':'');
}
function updateWorkoutClassification(){
 const el=$('autoWorkoutClassification');if(!el)return;
 const exercises=[...document.querySelectorAll('#exerciseRows .exercise-card')].map(card=>({name:card.querySelector('.exercise-name').value,...loadForm(card),...restForCard(card),status:card.querySelector('.exercise-status')?.value||'Completed',sets:[...card.querySelectorAll('.set-entry')].map(row=>({weight:+row.querySelector('.set-weight').value,reps:+row.querySelector('.set-reps').value}))}));
 el.textContent=classificationLabel({exercises,workoutTypeOverride:$('workoutType').value});
}
function exerciseMuscleGroups(name){
 const n=String(name||'').toLowerCase(),g=[];
 if(/bench|chest|pec|fly|push-up/.test(n)&&!/rear delt|reverse pec/.test(n))g.push('chest');
 if(/pulldown|pull-up|row|straight-arm|back extension/.test(n))g.push('back');
 if(/shoulder|lateral raise|front raise|rear delt|reverse pec|face pull|arnold/.test(n))g.push('shoulders');
 if(/bicep|curl/.test(n)&&!/leg curl|hamstring curl/.test(n))g.push('biceps');
 if(/tricep|skull|dip/.test(n))g.push('triceps');
 if(/squat|leg press|leg extension|lunge|split squat/.test(n))g.push('quads');
 if(/leg curl|hamstring curl|romanian|deadlift|good morning/.test(n))g.push('hamstrings');
 if(/hip thrust|hip abduction|hip adduction|glute|romanian|deadlift|split squat|lunge/.test(n))g.push('glutes');
 if(/calf/.test(n))g.push('calves');
 if(/crunch|plank|knee raise|rotation|wood chop|russian/.test(n))g.push('core');
 return [...new Set(g)];
}
function targetGroups(type){
 return type==='Core'?['core']:type==='Upper'?['chest','back','shoulders','biceps','triceps']:type==='Lower'?['quads','hamstrings','glutes','calves']:type==='Push'?['chest','shoulders','triceps']:type==='Pull'?['back','shoulders','biceps']:type==='Full Body'?['chest','back','quads','hamstrings','glutes']:['chest','back','shoulders','quads','hamstrings','glutes'];
}
function scoreWorkout(w){
 const type=inferWorkoutType(w),goal=WORKOUT_GOALS.includes(w?.goal)?w.goal:'Balanced',nw=normalizedWorkout(w),vol=sessionVolume(w);
 const previous=[...workouts].filter(x=>x.id!==w.id&&x.date<=w.date&&inferWorkoutType(x)===type).sort((x,y)=>y.date.localeCompare(x.date)).find(x=>x.date<w.date||String(x.id)<String(w.id));
 let progression=20;
 if(previous){
  const pm=new Map(normalizedWorkout(previous).exercises.map(e=>[e.name.toLowerCase(),bestE1ForExercise(e)]));
  const comparable=nw.exercises.filter(e=>pm.has(e.name.toLowerCase()));
  if(comparable.length){
   const changes=comparable.map(e=>{const p=pm.get(e.name.toLowerCase()),c=bestE1ForExercise(e);return p?Math.max(-.2,Math.min(.2,(c-p)/p)):0});
   const avg=changes.reduce((s,x)=>s+x,0)/changes.length;progression=Math.max(8,Math.min(30,20+avg*50));
  }
 }
 const targets=targetGroups(type),worked=new Set(nw.exercises.filter(e=>e.status==='Completed'&&e.sets.some(s=>validSet(e,s))).flatMap(e=>exerciseMuscleGroups(e.name))),coverage=targets.filter(x=>worked.has(x)).length/targets.length;
 let balance=25*coverage;
 if(type==='Upper'&&worked.has('chest')&&worked.has('back'))balance=Math.min(25,balance+2);
 if(type==='Lower'&&worked.has('quads')&&worked.has('hamstrings'))balance=Math.min(25,balance+2);
 const volumeIndexes=nw.exercises.map(e=>relativeVolumeIndex(e,w)).filter(v=>v!=null);
 const avgVolumeIndex=volumeIndexes.length?volumeIndexes.reduce((s,x)=>s+x,0)/volumeIndexes.length:100;
 const ratio=avgVolumeIndex/100;
 // Score volume relative to each exercise's own historical baseline rather than
 // allowing naturally heavy movements (for example leg press) to dominate.
 let volume=20*Math.max(.45,Math.min(1,1-Math.abs(1-ratio)*.45));
 const sets=nw.exercises.flatMap(e=>e.sets.filter(s=>validSet(e,s))),rir=sets.filter(s=>s.rir!=null).map(s=>s.rir);
 const effortScored=rir.length>0;
 let effort=null;
 if(effortScored){const avg=rir.reduce((s,x)=>s+x,0)/rir.length;const ideal=goal==='Strength'?2:goal==='Hypertrophy'?1.5:2;effort=Math.max(5,15-Math.abs(avg-ideal)*2.5);}
 const exConsistency=nw.exercises.map(e=>{const s=e.sets.filter(x=>validSet(e,x));if(s.length<2)return 1;const perf=s.map(x=>isBody(e)||loadType(e)==='duration'?x.reps:e1rm(x.weight,x.reps)),hi=Math.max(...perf),lo=Math.min(...perf);return hi?Math.max(0,1-(hi-lo)/hi):1});
 const consistency=10*(exConsistency.length?exConsistency.reduce((s,x)=>s+x,0)/exConsistency.length:0);
 const weights=goal==='Strength'?{p:1.15,b:.8,v:.85,e:1.05,c:1}:{p:1,b:1,v:1,e:1,c:1};
 if(goal==='Hypertrophy'){weights.p=.9;weights.b=1.05;weights.v=1.15;weights.e=1.05;}
 const raw=progression*weights.p+balance*weights.b+volume*weights.v+(effortScored?effort*weights.e:0)+consistency*weights.c;
 const max=30*weights.p+25*weights.b+20*weights.v+(effortScored?15*weights.e:0)+10*weights.c;
 const score=Math.round(raw/max*100);
 return {score,type,goal,parts:{progression:Math.round(progression/30*100),balance:Math.round(balance/25*100),volume:Math.round(volume/20*100),effort:effortScored?Math.round(effort/15*100):null,consistency:Math.round(consistency/10*100)},previous};
}
function workoutScoreHtml(w){
 const s=scoreWorkout(w),label=s.score>=90?'Excellent':s.score>=80?'Very good':s.score>=70?'Good':s.score>=60?'Solid':'Needs balance';
 return '<div class="workout-score"><div class="score-main"><strong>'+s.score+'/100</strong><span>'+label+' · '+escapeHtml(classificationLabel(w))+' · '+escapeHtml(s.goal)+'</span></div><div class="score-parts"><span>Progression '+s.parts.progression+'%</span><span>Balance '+s.parts.balance+'%</span><span>Volume '+s.parts.volume+'%</span><span>Effort '+(s.parts.effort==null?'Not scored — no RIR entered':s.parts.effort+'%')+'</span><span>Consistency '+s.parts.consistency+'%</span></div></div>';
}

function renderDashboard(){
 const now=new Date(),cur=startOfWeek(now.toISOString().slice(0,10)),prev=new Date(cur),next=new Date(cur);prev.setDate(prev.getDate()-7);next.setDate(next.getDate()+7);
 const inRange=(w,a,b)=>{const d=new Date(w.date+'T12:00:00');return d>=a&&d<b};const cw=workouts.filter(w=>inRange(w,cur,next)),pw=workouts.filter(w=>inRange(w,prev,cur));
 const cv=cw.reduce((s,w)=>s+sessionVolume(w),0),pv=pw.reduce((s,w)=>s+sessionVolume(w),0);$('weekVolume').textContent=`${fmt(cv)} lb`;$('weekChange').textContent=pv?`${cv>=pv?'▲':'▼'} ${Math.abs((cv-pv)/pv*100).toFixed(1)}% vs last week`:'No prior week yet';$('weekChange').className='muted '+(pv?(cv>=pv?'good':'bad'):'');$('workoutCount').textContent=cw.length;$('setCount').textContent=cw.reduce((s,w)=>s+setCountForWorkout(w),0);
 let prs=0;const best={};[...workouts].sort((a,b)=>a.date.localeCompare(b.date)).forEach(w=>normalizedWorkout(w).exercises.forEach(ex=>{const key=ex.name.toLowerCase(),v=bestE1ForExercise(ex);if(v<=0)return;if(best[key]==null||v>best[key]){if(best[key]!=null&&inRange(w,cur,next))prs++;best[key]=v}}));$('prCount').textContent=prs;
}

function setSummary(ex){
 const n=normalizeExercise(ex);return n.sets.map(s=>`${s.weight}×${s.reps}${s.rir==null?'':` @${s.rir} RIR`}`).join(' · ');
}
function allExerciseNames(){return [...new Set(workouts.flatMap(w=>normalizedWorkout(w).exercises.map(e=>e.name)))].sort((a,b)=>a.localeCompare(b))}
function exerciseRows(name){
 const rows=[];
 workouts.forEach(w=>{
  const matching=normalizedWorkout(w).exercises.filter(e=>e.name===name);if(!matching.length)return;
  const sets=matching.flatMap(e=>e.sets.filter(s=>validSet(e,s)));if(!sets.length)return;
  rows.push({date:w.date,workoutId:w.id,workoutName:w.name,sets,weight:Math.max(...sets.map(s=>s.weight)),vol:matching.reduce((sum,e)=>sum+exerciseVolume(e),0),e1:Math.max(...matching.map(bestE1ForExercise))});
 });return rows.sort((a,b)=>a.date.localeCompare(b.date));
}
function allTrainingRows(){
 return workouts.map(w=>({date:w.date,workoutId:w.id,workoutName:w.name,vol:sessionVolume(w)})).filter(r=>r.vol>0).sort((a,b)=>a.date.localeCompare(b.date));
}
function personalRecords(){
 return allExerciseNames().map(name=>{const rows=exerciseRows(name);if(!rows.some(r=>r.e1>0))return null;const best=rows.reduce((a,b)=>b.e1>a.e1?b:a);return {name,e1:best.e1,weight:best.weight,date:best.date,workoutName:best.workoutName};}).filter(Boolean).sort((a,b)=>b.e1-a.e1);
}
function renderPRList(targetId,limit=0){
 const prs=personalRecords(),shown=limit?prs.slice(0,limit):prs,el=$(targetId);if(!el)return;
 el.innerHTML=shown.length?shown.map(pr=>`<div class="pr-row"><div><strong>${escapeHtml(pr.name)}</strong><div class="muted">${fmtDate(pr.date)} · ${escapeHtml(pr.workoutName||'Workout')}</div></div><div><strong>${Math.round(pr.e1)} lb</strong><div class="muted">Best est. 1RM</div></div></div>`).join(''):'<div class="empty-state"><strong>No PRs yet.</strong><span>Log a weighted exercise to establish your first record.</span></div>';
}
function renderHistorySelect(){
 const s=$('historyExerciseSelect'),cur=s.value||'__all__',names=allExerciseNames();s.innerHTML='<option value="__all__">All Exercises</option>'+names.map(n=>`<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');s.value=names.includes(cur)||cur==='__all__'?cur:'__all__';s.onchange=renderHistory;
}
function renderWorkoutRankings(){
 const el=$('workoutRankingList');if(!el)return;
 const ranked=[...workouts].map(w=>({w,s:scoreWorkout(w)})).sort((a,b)=>b.s.score-a.s.score||b.w.date.localeCompare(a.w.date));
 el.innerHTML=ranked.length?ranked.map((x,i)=>'<div class="pr-row"><div><strong>#'+(i+1)+' '+escapeHtml(x.w.name)+'</strong><div class="muted">'+fmtDate(x.w.date)+' · '+escapeHtml(x.s.type)+' · '+escapeHtml(x.s.goal)+'</div></div><div><strong>'+x.s.score+'/100</strong><div class="muted">Workout score</div></div></div>').join(''):'<div class="empty-state"><strong>No workouts to rank yet.</strong><span>Log a workout to create your first score.</span></div>';
}
function filterHistoryWorkouts(items,filters,scoreFn=scoreWorkout,typeFn=inferWorkoutType){
 const q=String(filters.query||'').trim().toLowerCase(),from=filters.from||'',to=filters.to||'',type=filters.type||'all',sort=filters.sort||'newest';
 const matches=items.filter(w=>(!q||String(w.name||'').toLowerCase().includes(q))&&(!from||w.date>=from)&&(!to||w.date<=to)&&(type==='all'||typeFn(w)===type));
 const scores=new Map();if(sort==='highest'||sort==='lowest')matches.forEach(w=>scores.set(w.id,scoreFn(w).score));
 return matches.sort((a,b)=>(sort==='highest'?scores.get(b.id)-scores.get(a.id):sort==='lowest'?scores.get(a.id)-scores.get(b.id):0)||(sort==='oldest'?a.date.localeCompare(b.date):b.date.localeCompare(a.date)));
}
function historyFilters(){return {query:$('historySearch').value,from:$('historyFrom').value,to:$('historyTo').value,type:$('historyType').value,sort:$('historySort').value}}
function renderHistory(){
 const el=$('historyList'),name=$('historyExerciseSelect')?.value||'__all__';el.innerHTML='';
 const filters=historyFilters(),filtered=filterHistoryWorkouts(workouts,filters),order=new Map(filtered.map((w,i)=>[w.id,i]));
 const isAll=name==='__all__';$('historyAllSummary')?.classList.toggle('hidden',!isAll);
 if(isAll){
  renderWorkoutRankings();
  $('historyTotalVolume').textContent=`${fmt(workouts.reduce((sum,w)=>sum+sessionVolume(w),0))} lb`;$('historyPRCount').textContent=personalRecords().length;renderPRList('historyPRSummary',5);
  filtered.forEach(w=>{const nw=normalizedWorkout(w),d=document.createElement('details');d.className='history-item history-collapsible';d.innerHTML=`<summary class="history-top"><div><strong>${escapeHtml(w.name)}</strong><div class="muted">${fmtDate(w.date)} · ${setCountForWorkout(w)} sets · ${fmt(sessionVolume(w))} lb total volume</div></div><span class="history-score-preview">${scoreWorkout(w).score}/100</span></summary>${workoutScoreHtml(w)}${restSummary(restRecords(w))}${volumeSummary([w])}<button class="delete-workout" data-id="${w.id}">Delete workout</button><div class="history-exercises">${nw.exercises.map(e=>{const bestSet=e.sets.reduce((best,s)=>e1rm(s.weight,s.reps)>e1rm(best.weight,best.reps)?s:best,e.sets[0]||{weight:0,reps:0}),vol=exerciseVolume(e),reps=e.sets.reduce((sum,s)=>sum+s.reps,0);return `<div class="history-exercise history-exercise-card"><strong>${escapeHtml(e.name)}</strong><span class="muted set-sequence">${escapeHtml(setSummary(e))}</span>${restSummary(restRecords(e))}<div class="exercise-metrics"><div><small>EST. 1-REP MAX</small><strong>${Math.round(bestE1ForExercise(e))} lb</strong><span>Based on ${fmt(bestSet.weight)} × ${bestSet.reps}</span></div><div><small>TOTAL VOLUME</small><strong>${fmt(vol)} lb</strong><span>${e.sets.length} sets · ${reps} reps</span></div></div></div>`}).join('')}</div>`;el.appendChild(d)});
  if(!filtered.length&&workouts.length)el.innerHTML='<div class="empty-state"><strong>No matching workouts.</strong><span>Change or clear your filters.</span></div>';else if(!workouts.length)el.innerHTML='<div class="empty-state"><strong>No workouts yet.</strong><span>Log or import your first completed workout to start tracking progress.</span></div>';
 }else{
  const rows=exerciseRows(name).filter(r=>order.has(r.workoutId)).sort((a,b)=>order.get(a.workoutId)-order.get(b.workoutId));
  rows.forEach(r=>{const d=document.createElement('div');d.className='exercise-history-session';const bestSet=r.sets.reduce((a,b)=>e1rm(b.weight,b.reps)>e1rm(a.weight,a.reps)?b:a,r.sets[0]);const reps=r.sets.reduce((sum,x)=>sum+x.reps,0);d.innerHTML=`<div class="history-session-head"><div><strong>${fmtDate(r.date)}</strong><div class="muted history-context">${escapeHtml(r.workoutName||'Workout')}</div></div><button class="delete-workout" data-id="${r.workoutId}">Delete workout</button></div><div class="muted set-sequence">${r.sets.map(x=>`${fmt(x.weight)}×${x.reps}${x.rir==null?'':` @${x.rir} RIR`}`).join(' · ')}</div><div class="exercise-metrics"><div><small>EST. 1-REP MAX</small><strong>${Math.round(r.e1)} lb</strong><span>Based on ${fmt(bestSet.weight)} × ${bestSet.reps}</span></div><div><small>TOTAL VOLUME</small><strong>${fmt(r.vol)} lb</strong><span>${r.sets.length} sets · ${reps} reps</span></div></div>`;el.appendChild(d)});
  if(!rows.length)el.innerHTML='<div class="empty-state"><strong>No sessions yet.</strong><span>No matching history is available for this exercise.</span></div>';
 }
 $('historyResultCount').textContent=el.querySelectorAll('.history-item,.exercise-history-session').length+' matching '+(isAll?'workouts':'sessions');
 el.querySelectorAll('.delete-workout').forEach(b=>b.addEventListener('click',async()=>{if(confirm('Delete this workout?')){workouts=workouts.filter(w=>w.id!==b.dataset.id);await saveWorkouts();renderAll();}}));updateLocalDataSummary();
}
for(const id of ['historySearch','historyFrom','historyTo','historyType','historySort'])$(id).addEventListener(id==='historySearch'?'input':'change',renderHistory);
$('historyClear').addEventListener('click',()=>{for(const id of ['historySearch','historyFrom','historyTo'])$(id).value='';$('historyType').value='all';$('historySort').value='newest';renderHistory();});
function renderExerciseSelect(){const s=$('exerciseSelect'),cur=s.value||'__all__',names=allExerciseNames();s.innerHTML='<option value="__all__">All Exercises</option>'+names.map(n=>`<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');s.value=names.includes(cur)||cur==='__all__'?cur:'__all__';s.onchange=()=>{if(s.value!=='__all__'){currentProgressMode='overall';document.querySelectorAll('.progress-mode').forEach(b=>b.classList.toggle('active',b.dataset.mode==='overall'))}renderProgress()};renderHistorySelect();renderProgress();renderHistory()}
function chartValueLabel(v,metric){return metric==='volume'?`${fmt(v)} lb`:`${Math.round(v)} lb`}
function shortPointLabel(p){return p.label||fmtDate(p.date).replace(/, \d{4}/,'')}
function drawChart(points,metric,viz='line',canvasId='strengthChart'){
 const c=$(canvasId);if(!c)return;const ctx=c.getContext('2d'),cssW=Math.max(280,c.parentElement.clientWidth-2),ratio=Math.min(window.devicePixelRatio||1,2);c.width=cssW*ratio;c.height=360*ratio;c.style.width=cssW+'px';c.style.height='360px';ctx.scale(ratio,ratio);const w=cssW,h=360,pad={l:58,r:20,t:30,b:62};ctx.clearRect(0,0,w,h);ctx.font='13px -apple-system,BlinkMacSystemFont,sans-serif';ctx.fillStyle='#9ca3af';if(!points.length){ctx.fillText('No data in this time range yet.',22,55);return;}const vals=points.map(p=>p.v),rawMin=Math.min(...vals),rawMax=Math.max(...vals),spread=Math.max(rawMax-rawMin,rawMax*.08,1),min=Math.max(0,rawMin-spread*.25),max=rawMax+spread*.25;ctx.strokeStyle='#273449';ctx.lineWidth=1;for(let i=0;i<4;i++){const y=pad.t+i*(h-pad.t-pad.b)/3;ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(w-pad.r,y);ctx.stroke();const val=max-(max-min)*i/3;ctx.fillStyle='#9ca3af';ctx.textAlign='right';ctx.fillText(metric==='volume'?fmt(val):Math.round(val),pad.l-8,y+4)}const plotW=w-pad.l-pad.r,plotH=h-pad.t-pad.b;if(viz==='bar'){const slot=plotW/Math.max(points.length,1),barW=Math.max(6,Math.min(42,slot*.62));points.forEach((p,i)=>{const x=pad.l+slot*i+slot/2-barW/2,y=pad.t+(max-p.v)/(max-min)*plotH,base=pad.t+plotH;ctx.fillStyle='#60a5fa';ctx.fillRect(x,y,barW,Math.max(2,base-y));if(points.length<=8||i===0||i===points.length-1){ctx.fillStyle='#9ca3af';ctx.textAlign='center';ctx.fillText(shortPointLabel(p),x+barW/2,h-28)}})}else{const coords=points.map((p,i)=>({x:pad.l+(points.length===1?plotW/2:i*plotW/(points.length-1)),y:pad.t+(max-p.v)/(max-min)*plotH,...p}));ctx.strokeStyle='#60a5fa';ctx.lineWidth=4;ctx.lineJoin='round';ctx.beginPath();coords.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();coords.forEach((p,i)=>{ctx.fillStyle='#f8fafc';ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fill();if(points.length<=8||i===0||i===coords.length-1){ctx.fillStyle='#9ca3af';ctx.textAlign=i===0?'left':i===coords.length-1?'right':'center';ctx.fillText(shortPointLabel(p),p.x,h-28)}})}ctx.fillStyle='#f8fafc';ctx.textAlign='right';ctx.fillText(chartValueLabel(points.at(-1).v,metric),w-pad.r,20);
}
function parseLocalDate(s){const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12,0,0)}
function filterRowsByRange(rows,range){if(range==='all'||!rows.length)return rows;const latest=parseLocalDate(rows.at(-1).date),start=new Date(latest);if(range==='4w')start.setDate(start.getDate()-28);if(range==='3m')start.setMonth(start.getMonth()-3);if(range==='6m')start.setMonth(start.getMonth()-6);if(range==='1y')start.setFullYear(start.getFullYear()-1);return rows.filter(r=>parseLocalDate(r.date)>=start)}
function periodInfo(date,group){const d=parseLocalDate(date);if(group==='session')return {key:date,label:fmtDate(date).replace(/, \d{4}/,'')};if(group==='week'){const monday=new Date(d);monday.setDate(d.getDate()-((d.getDay()+6)%7));const y=monday.getFullYear(),m=String(monday.getMonth()+1).padStart(2,'0'),day=String(monday.getDate()).padStart(2,'0');return {key:`${y}-${m}-${day}`,label:`Wk ${new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'}).format(monday)}`}}if(group==='month')return {key:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`,label:new Intl.DateTimeFormat(undefined,{month:'short',year:'2-digit'}).format(d)};if(group==='quarter'){const q=Math.floor(d.getMonth()/3)+1;return {key:`${d.getFullYear()}-Q${q}`,label:`Q${q} ${d.getFullYear()}`}}return {key:String(d.getFullYear()),label:String(d.getFullYear())}}
function aggregateRows(rows,metric,group){const key=metric==='e1rm'?'e1':metric==='weight'?'weight':'vol';if(group==='session')return rows.map(r=>({v:r[key],date:r.date,label:fmtDate(r.date).replace(/, \d{4}/,''),count:1,rows:[r]}));const buckets=new Map();rows.forEach(r=>{const p=periodInfo(r.date,group);if(!buckets.has(p.key))buckets.set(p.key,{...p,rows:[]});buckets.get(p.key).rows.push(r)});return [...buckets.values()].sort((a,b)=>a.key.localeCompare(b.key)).map(b=>({date:b.rows[0].date,key:b.key,label:b.label,count:b.rows.length,rows:b.rows,v:metric==='volume'?b.rows.reduce((sum,r)=>sum+r.vol,0):Math.max(...b.rows.map(r=>r[key]))}))}
function pctChange(points){if(points.length<2||!points.at(-2).v)return null;return (points.at(-1).v-points.at(-2).v)/points.at(-2).v*100}
function changeHtml(pct,label){if(pct==null)return `Log at least two periods to see ${label} change.`;return `<strong class="${pct>=0?'good':'bad'}">${pct>=0?'▲':'▼'} ${Math.abs(pct).toFixed(1)}%</strong> ${label} vs previous period`}
function rangeLabel(range){return range==='all'?'all time':range==='4w'?'last 4 weeks':range==='3m'?'last 3 months':range==='6m'?'last 6 months':'last year'}
function groupLabel(group){return group==='week'?'Weekly':group==='month'?'Monthly':group==='quarter'?'Quarterly':'Yearly'}
let currentProgressMode='overall';
function weekKeyForDate(date){return periodInfo(date,'week').key}
function workoutSortKey(w){return `${w.date}|${String(w.id??'')}`}
function ordinalWorkoutRows(){
 const grouped=new Map();
 workouts.forEach(w=>{const key=weekKeyForDate(w.date);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(w)});
 const rows=[];
 [...grouped.entries()].sort((a,b)=>a[0].localeCompare(b[0])).forEach(([weekKey,items])=>{
  items.sort((a,b)=>workoutSortKey(a).localeCompare(workoutSortKey(b))).forEach((w,i)=>rows.push({weekKey,lift:i+1,date:w.date,workoutId:w.id,workoutName:w.name,vol:sessionVolume(w),workout:w}));
 });
 return rows;
}
function signedNumber(n){return `${n>=0?'+':'−'}${fmt(Math.abs(n))} lb`}
function signedPct(n){return n==null?'—':`${n>=0?'+':'−'}${Math.abs(n).toFixed(1)}%`}
function liftExerciseMap(w){
 const map=new Map();
 normalizedWorkout(w).exercises.forEach(ex=>{const sets=ex.sets.filter(x=>x.weight>0&&x.reps>0);if(!sets.length)return;const vol=exerciseVolume(ex),e1=Math.max(...sets.map(x=>e1rm(x.weight,x.reps))),weight=Math.max(...sets.map(x=>x.weight));if(map.has(ex.name)){const cur=map.get(ex.name);cur.vol+=vol;cur.e1=Math.max(cur.e1,e1);cur.weight=Math.max(cur.weight,weight)}else map.set(ex.name,{name:ex.name,vol,e1,weight});});
 return map;
}
function exerciseComparisonHtml(current,previous){
 const cm=liftExerciseMap(current.workout),pm=previous?liftExerciseMap(previous.workout):new Map(),names=[...new Set([...cm.keys(),...pm.keys()])].sort((a,b)=>a.localeCompare(b));
 return names.map(name=>{const c=cm.get(name),p=pm.get(name);if(!c)return `<div class="lift-exercise-compare muted"><strong>${escapeHtml(name)}</strong><span>Not performed in current lift</span></div>`;const diff=p?c.vol-p.vol:null,pct=p&&p.vol?diff/p.vol*100:null,e1diff=p?c.e1-p.e1:null;return `<div class="lift-exercise-compare"><div><strong>${escapeHtml(name)}</strong><span class="muted">${p?`${fmt(p.vol)} → `:''}${fmt(c.vol)} lb volume</span></div><div class="lift-deltas">${p?`<strong class="${diff>=0?'good':'bad'}">${signedNumber(diff)} · ${signedPct(pct)}</strong>`:'<strong>First comparison</strong>'}<span class="muted">Est. 1RM ${Math.round(c.e1)} lb${p?` · ${e1diff>=0?'+':''}${Math.round(e1diff)} lb`:''}</span></div></div>`}).join('');
}
function renderLiftComparisons(){
 const all=filterRowsByRange(ordinalWorkoutRows(),currentRange),byLift=new Map();all.forEach(r=>{if(!byLift.has(r.lift))byLift.set(r.lift,[]);byLift.get(r.lift).push(r)});const el=$('liftComparisonList');
 $('liftComparisonSummary').textContent=`${all.length} workout${all.length===1?'':'s'} · ${rangeLabel(currentRange)} · matched by order within each week`;
 if(!all.length){el.innerHTML='<div class="empty-state"><strong>No workouts in this range.</strong><span>Log workouts to build like-for-like comparisons.</span></div>';return;}
 el.innerHTML=[...byLift.entries()].sort((a,b)=>a[0]-b[0]).map(([lift,rows])=>{rows.sort((a,b)=>a.weekKey.localeCompare(b.weekKey));const c=rows.at(-1),p=rows.at(-2),diff=p?c.vol-p.vol:null,pct=p&&p.vol?diff/p.vol*100:null;return `<details class="lift-comparison-card"><summary><div><span class="lift-label">LIFT ${lift}</span><strong>${fmt(c.vol)} lb</strong><span class="muted">${fmtDate(c.date)} · ${escapeHtml(c.workoutName||'Workout')}</span></div><div class="lift-change">${p?`<strong class="${diff>=0?'good':'bad'}">${signedNumber(diff)}</strong><span class="${diff>=0?'good':'bad'}">${signedPct(pct)}</span>`:'<span class="muted">No prior Lift ${lift}</span>'}</div></summary><div class="lift-compare-body">${p?`<div class="compare-context"><span>Previous</span><strong>${fmt(p.vol)} lb</strong><span>${fmtDate(p.date)} · ${escapeHtml(p.workoutName||'Workout')}</span></div>`:`<div class="compare-context muted">A prior Lift ${lift} is needed for a like-for-like change.</div>`}<div class="exercise-compare-list">${exerciseComparisonHtml(c,p)}</div></div></details>`}).join('');
}
function setProgressMode(mode){currentProgressMode=mode;document.querySelectorAll('.progress-mode').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));renderProgress()}

let currentComparisonMetric='volume';
function comparisonValue(row,metric){if(metric==='weight')return row.weight||0;if(metric==='e1rm')return row.e1||0;return row.vol||0}
function comparisonLabel(v){return v?fmt(v)+' lb':'—'}
function periodKeysForRows(rows,group){const map=new Map();rows.forEach(r=>{const p=periodInfo(r.date,group);map.set(p.key,p.label)});return [...map].sort((x,y)=>x[0].localeCompare(y[0]))}
function renderExerciseMatrix(){const el=$('comparisonMatrix');if(!el)return;const periods=periodKeysForRows(filterRowsByRange(allTrainingRows(),currentRange),currentGrouping),names=allExerciseNames();if(!periods.length||!names.length){el.innerHTML='<div class="empty-state"><strong>No comparison data yet.</strong></div>';return}const metric=currentComparisonMetric,rows=names.map(name=>{const by=new Map();filterRowsByRange(exerciseRows(name),currentRange).forEach(r=>{const p=periodInfo(r.date,currentGrouping),v=comparisonValue(r,metric),cur=by.get(p.key);by.set(p.key,metric==='volume'?(cur||0)+v:Math.max(cur||0,v))});return {name,by}});el.innerHTML='<div class="comparison-scroll"><table class="comparison-table"><thead><tr><th>Exercise</th>'+periods.map(p=>'<th>'+escapeHtml(p[1])+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr><th>'+escapeHtml(r.name)+'</th>'+periods.map(p=>'<td>'+comparisonLabel(r.by.get(p[0]))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function renderLiftMatrix(){const el=$('liftComparisonMatrix');if(!el)return;const rows=filterRowsByRange(liftSequenceRows(),currentRange),periods=periodKeysForRows(rows,currentGrouping);if(!periods.length){el.innerHTML='';return}const lifts=[...new Set(rows.map(r=>r.lift))].sort((x,y)=>x-y),metric=currentComparisonMetric;el.innerHTML=lifts.map(lift=>{const lr=rows.filter(r=>r.lift===lift),names=[...new Set(lr.flatMap(r=>normalizedWorkout(workouts.find(w=>w.id===r.workoutId)||{}).exercises.map(e=>e.name)))].sort();return '<div class="lift-matrix-block"><strong>Lift '+lift+'</strong><div class="comparison-scroll"><table class="comparison-table"><thead><tr><th>Exercise</th>'+periods.map(p=>'<th>'+escapeHtml(p[1])+'</th>').join('')+'</tr></thead><tbody>'+names.map(name=>'<tr><th>'+escapeHtml(name)+'</th>'+periods.map(p=>{const candidates=lr.filter(r=>periodInfo(r.date,currentGrouping).key===p[0]).map(r=>normalizedWorkout(workouts.find(w=>w.id===r.workoutId)||{}).exercises.find(e=>e.name===name)).filter(Boolean),completed=candidates.filter(e=>(e.sets||[]).some(s=>s.weight>0&&s.reps>0));if(completed.length){const vals=completed.map(e=>metric==='volume'?exerciseVolume(e):metric==='weight'?Math.max(...e.sets.map(s=>s.weight||0)):bestE1ForExercise(e)),v=metric==='volume'?vals.reduce((s,x)=>s+x,0):Math.max(...vals);return '<td>'+comparisonLabel(v)+'</td>'}const skipped=candidates.find(e=>e.status&&e.status!=='Completed');return '<td>'+(skipped?'<span class="skip-status" title="'+escapeHtml(skipped.note||'')+'">'+escapeHtml(skipped.status)+'</span>':'—')+'</td>'}).join('')+'</tr>').join('')+'</tbody></table></div></div>'}).join('')}
function renderComparisonTables(){renderExerciseMatrix();renderLiftMatrix()}

function renderProgress(){
 const restRows=filterRowsByRange([...workouts].sort((a,b)=>a.date.localeCompare(b.date)),currentRange);$('progressRest').innerHTML=($('exerciseSelect').value==='__all__'?restSummary(restRows.flatMap(restRecords)):'')+exerciseRestProgress(restRows,$('exerciseSelect').value||'__all__')+volumeSummary(restRows);
 const name=$('exerciseSelect').value||'__all__',isAll=name==='__all__',isLift=isAll&&currentProgressMode==='lift';$('allProgressSummary').classList.toggle('hidden',!isAll||isLift);$('liftProgressSummary').classList.toggle('hidden',!isLift);$('exerciseProgressDetail').classList.toggle('hidden',isAll);$('timeGroupingControl')?.classList.toggle('hidden',isLift);$('visualizationControl')?.classList.toggle('hidden',isLift);
 if(isLift){renderLiftComparisons();renderLiftMatrix();return;}
 if(isAll){renderExerciseMatrix();const rows=filterRowsByRange(allTrainingRows(),currentRange),points=aggregateRows(rows,'volume',currentGrouping);$('overallVolume').textContent=`${fmt(rows.reduce((s,r)=>s+r.vol,0))} lb`;$('overallPRs').textContent=personalRecords().length;drawChart(points,'volume',currentViz,'volumeChart');$('volumeChange').innerHTML=changeHtml(pctChange(points),`${currentGrouping} volume`);$('progressViewSummary').textContent=`${groupLabel(currentGrouping)} view · ${rows.length} workout${rows.length===1?'':'s'} · ${rangeLabel(currentRange)}`;renderPRList('prSummary');return;}
 const allRows=exerciseRows(name),rows=filterRowsByRange(allRows,currentRange);if(!rows.length){$('bestWeight').textContent=$('bestE1RM').textContent=$('bestVolume').textContent='—';$('strengthChange').textContent=$('exerciseVolumeChange').textContent='No sessions for this exercise in the selected range.';drawChart([],'e1rm',currentViz,'strengthChart');drawChart([],'volume',currentViz,'exerciseVolumeChart');$('progressTable').innerHTML='<div class="empty-state"><strong>No data in this range.</strong><span>Choose a wider time range or log another workout.</span></div>';return;}
 $('bestWeight').textContent=Math.max(...rows.map(r=>r.weight))+' lb';$('bestE1RM').textContent=Math.round(Math.max(...rows.map(r=>r.e1)))+' lb';$('bestVolume').textContent=fmt(Math.max(...rows.map(r=>r.vol)))+' lb';const strengthPoints=aggregateRows(rows,'e1rm',currentGrouping),volumePoints=aggregateRows(rows,'volume',currentGrouping);drawChart(strengthPoints,'e1rm',currentViz,'strengthChart');drawChart(volumePoints,'volume',currentViz,'exerciseVolumeChart');$('strengthChange').innerHTML=changeHtml(pctChange(strengthPoints),'estimated 1RM');$('exerciseVolumeChange').innerHTML=changeHtml(pctChange(volumePoints),`${currentGrouping} volume`);$('exerciseProgressViewSummary').textContent=`${groupLabel(currentGrouping)} view · ${rows.length} session${rows.length===1?'':'s'} · ${rangeLabel(currentRange)}`;const strengthByKey=new Map(strengthPoints.map(p=>[p.key||periodInfo(p.date,currentGrouping).key,p])),volumeByKey=new Map(volumePoints.map(p=>[p.key||periodInfo(p.date,currentGrouping).key,p])),keys=[...new Set([...strengthByKey.keys(),...volumeByKey.keys()])].sort().reverse();$('progressTable').innerHTML=keys.map(k=>{const sp=strengthByKey.get(k),vp=volumeByKey.get(k),p=sp||vp;return `<div class="progress-item"><strong>${escapeHtml(p.label)}</strong><div class="muted">${p.count} session${p.count===1?'':'s'}</div><div class="muted">Best est. 1RM: ${sp?chartValueLabel(sp.v,'e1rm'):'—'} · Total volume: ${vp?chartValueLabel(vp.v,'volume'):'—'}</div></div>`}).join('');
}

document.querySelectorAll('.progress-mode').forEach(b=>b.addEventListener('click',()=>setProgressMode(b.dataset.mode)));
document.querySelectorAll('.grouping').forEach(b=>b.addEventListener('click',()=>{currentGrouping=b.dataset.group;document.querySelectorAll('.progress-mode').forEach(b=>b.addEventListener('click',()=>setProgressMode(b.dataset.mode)));
document.querySelectorAll('.grouping').forEach(x=>x.classList.toggle('active',x===b));renderProgress();}));
document.querySelectorAll('.range').forEach(b=>b.addEventListener('click',()=>{currentRange=b.dataset.range;document.querySelectorAll('.range').forEach(x=>x.classList.toggle('active',x===b));renderProgress();}));
document.querySelectorAll('.comparison-metric').forEach(b=>b.addEventListener('click',()=>{currentComparisonMetric=b.dataset.metric;document.querySelectorAll('.comparison-metric').forEach(x=>x.classList.toggle('active',x===b));renderComparisonTables();}));
document.querySelectorAll('.viz').forEach(b=>b.addEventListener('click',()=>{currentViz=b.dataset.viz;document.querySelectorAll('.viz').forEach(x=>x.classList.toggle('active',x===b));renderProgress();}));
function switchTab(id){document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===id));document.querySelectorAll('.panel').forEach(x=>x.classList.toggle('active',x.id===id))}
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));
function exportBackup(){
 const payload={app:'Lift Growth',version:10,exportedAt:new Date().toISOString(),workouts,routines};
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`lift-growth-backup-${today()}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function importBackupFile(file){
 if(!file)return;try{const parsed=JSON.parse(await file.text());if(!Array.isArray(parsed.workouts)||!Array.isArray(parsed.routines))throw new Error('Invalid backup');
  if(!confirm(`Restore ${parsed.workouts.length} workout(s) and ${parsed.routines.length} routine(s)? This will replace the data currently stored on this device.`))return;
  workouts=parsed.workouts;routines=parsed.routines;saveWorkouts();saveRoutines();renderAll();alert('Backup restored successfully.');
 }catch(err){console.error(err);alert('That file does not look like a valid Lift Growth backup.');}
}
$('exportBackup')?.addEventListener('click',exportBackup);
$('importBackup')?.addEventListener('change',e=>{importBackupFile(e.target.files?.[0]);e.target.value='';});
$('log')?.addEventListener('input',()=>{saveDraft();updateWorkoutClassification();});
$('log')?.addEventListener('change',()=>{saveDraft();updateWorkoutClassification();});
function renderAll(){renderDashboard();renderRoutines();renderHistory();renderExerciseSelect();updateLocalDataSummary()}


function getDeviceDatabaseId(){
 const key='liftGrowthDeviceDatabaseId';
 let id='';
 try{id=localStorage.getItem(key)||'';}catch(e){}
 if(!id){
  const raw=(crypto?.randomUUID?.()||uid()).replace(/-/g,'').toUpperCase();
  id=`LG-${raw.slice(0,4)}-${raw.slice(4,8)}`;
  try{localStorage.setItem(key,id);}catch(e){}
 }
 return id;
}
function updateLocalDataSummary(){
 if($('deviceDatabaseId'))$('deviceDatabaseId').textContent=getDeviceDatabaseId();
 if($('localDataCount'))$('localDataCount').textContent=`${workouts.length} workout${workouts.length===1?'':'s'} · ${routines.length} routine${routines.length===1?'':'s'}`;
}
async function initializeApp(){
 setStorageStatus('Checking storage…');
 initRest();
 await loadPersistentData();
 if(!routines.length){routines=starters.slice(0,2).map(s=>({id:uid(),name:s.name,exercises:s.exercises.map(e=>({name:e[0],sets:e[1],reps:e[2]}))}));await saveRoutines();}
 if(!await restoreDraft())addExercise();
 renderAll();
 await requestPersistentStorage();
 await verifyStorage();
}
window.addEventListener('resize',()=>{if($('progress').classList.contains('active'))renderProgress()});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;$('installBtn').classList.remove('hidden')});$('installBtn').addEventListener('click',async()=>{if(deferredPrompt){deferredPrompt.prompt();deferredPrompt=null}});if('serviceWorker' in navigator)navigator.serviceWorker.register('service-worker.js');
initializeApp().catch(err=>{console.error('Lift Growth initialization failed',err);setStorageStatus('Storage initialization failed',true);if(!$('exerciseRows').children.length)addExercise();renderAll();});
