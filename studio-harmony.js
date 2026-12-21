(function(root){
const roots=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const qualities={'Major':[0,4,7],'Minor':[0,3,7],'Sus 2':[0,2,7],'Sus 4':[0,5,7],'Major 7':[0,4,7,11],'Minor 7':[0,3,7,10],'Dominant 7':[0,4,7,10],'Half diminished':[0,3,6,10],'Diminished 7':[0,3,6,9],'Augmented':[0,4,8],'Major 9':[0,4,7,11,14],'Minor 9':[0,3,7,10,14],'Dominant 9':[0,4,7,10,14],'Add 9':[0,4,7,14],'6':[0,4,7,9],'Minor 6':[0,3,7,9],'11':[0,4,7,10,14,17],'13':[0,4,7,10,14,21],'Quartal':[0,5,10,15]};
const defaults={enabled:false,root:2,quality:'Minor 9',voicing:'Close',inversion:0,shift:0,glideMs:0,leadMode:'field'};let state={...defaults};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const glideOptions=[0,800,1500,3000];
function sanitizeGlide(v){return glideOptions.includes(v)?v:0}
function glideSeconds(){const s=current();return s.enabled?sanitizeGlide(s.glideMs)/1000:0}
// Native smoothing is retained at zero. Positive values are 90% settling times.
function glideTime(native,seconds,allowed=true){return allowed&&seconds>0?Math.max(native,seconds/Math.log(10)):native}
function sanitize(s){return {enabled:!!s?.enabled,root:clamp(Math.round(+s?.root||0),0,11),quality:Object.prototype.hasOwnProperty.call(qualities,s?.quality)?s.quality:defaults.quality,voicing:['Close','Open','Drop 2'].includes(s?.voicing)?s.voicing:'Close',inversion:clamp(Math.round(+s?.inversion||0),0,5),shift:clamp(Math.round(+s?.shift||0),-24,24),glideMs:sanitizeGlide(s?.glideMs),leadMode:['nearest','spread'].includes(s?.leadMode)?s.leadMode:'field'}}
function voiced(s){let notes=qualities[s.quality].slice();for(let i=0;i<Math.min(s.inversion,notes.length-1);i++)notes.push(notes.shift()+12);if(s.voicing==='Open')notes=notes.map((n,i)=>n+(i%2?12:0));if(s.voicing==='Drop 2'&&notes.length>2)notes[notes.length-2]-=12;return notes.sort((a,b)=>a-b)}
function current(){try{return root.parent!==root&&root.parent.StudioAudio?.harmonyState?.()||state}catch{return state}}
let fieldVoicingKey='',fieldVoicingNotes=[];
function fieldNotes(s){const key=s.quality+'|'+s.voicing+'|'+s.inversion;if(key!==fieldVoicingKey){fieldVoicingNotes=voiced(s);fieldVoicingKey=key}return fieldVoicingNotes}
function fieldPitch(y,lo,span,s){const notes=fieldNotes(s),count=Math.max(2,Math.round(span/12*notes.length)),i=clamp(Math.round((1-y)*(count-1)),0,count-1);const base=12*Math.floor(lo/12)+s.root;return clamp(base+notes[i%notes.length]+12*Math.floor(i/notes.length)+s.shift,12,108)}
// A voice's note target is runtime-only; never add hidden state to saved scenes.
const voiceMemory=new WeakMap();
const pc=n=>((n%12)+12)%12;
function forgetVoice(voice){if(voice&&typeof voice==='object'){voiceMemory.delete(voice);spreadMemory.delete(voice)}}
function nearestChordPitch(s,target,nominal){
 // Keep each voice in its original field register, allowing at most one octave of deviation.
 const lower=Math.max(12,nominal-12),upper=Math.min(108,nominal+12),pcs=new Set(qualities[s.quality].map(n=>pc(n+s.root+s.shift)));
 let best=null,dist=Infinity,anchor=Infinity;
 for(let n=lower;n<=upper;n++){if(!pcs.has(pc(n)))continue;const d=Math.abs(n-target),a=Math.abs(n-nominal);if(d<dist||(d===dist&&a<anchor)){best=n;dist=d;anchor=a}}
 return best??nominal;
}
// Spread is opt-in. Batch targets are committed only by the instrument's audio/update loop,
// never by a meter, inspector or repeated pitch read. No redistribution during ordinary drag.
const spreadMemory=new WeakMap();
function spreadPlan(s,y,lo,span,voice){
 const nominal=fieldPitch(y,lo,span,s),prev=spreadMemory.get(voice);let target=nominal,change=false,stable=false;
 if(prev&&prev.lo===lo&&prev.span===span&&prev.s.voicing===s.voicing&&prev.s.inversion===s.inversion){
  change=prev.s.root!==s.root||prev.s.quality!==s.quality;
  stable=!change&&prev.s.shift===s.shift&&prev.nominal===nominal;
  target=prev.note+fieldPitch(y,lo,span,prev.s)-prev.nominal+s.shift-prev.s.shift;
 }
 return {voice,lo,span,nominal,target,change,note:stable?prev.note:nearestChordPitch(s,target,nominal),s:{root:s.root,quality:s.quality,voicing:s.voicing,inversion:s.inversion,shift:s.shift}};
}
function prepareGroup(voices,lo,span,positions){
 const s=current();if(!s.enabled||s.leadMode!=='spread')return;
 const plans=[];for(let i=0;i<voices.length;i++){const voice=voices[i],y=positions?positions[i]:voice?.y;if(!voice||typeof voice!=='object')continue;if(!Number.isFinite(y)){forgetVoice(voice);continue}voiceMemory.delete(voice);plans.push(spreadPlan(s,y,lo,span,voice))}
 if(plans.some(p=>p.change)){
  const pcs=new Set(qualities[s.quality].map(n=>pc(n+s.root+s.shift))),used=new Map(),usedPc=new Map();
  const reserve=n=>{used.set(n,(used.get(n)||0)+1);usedPc.set(pc(n),(usedPc.get(pc(n))||0)+1)};
  for(const p of plans)if(!p.change)reserve(p.note);
  const moving=plans.filter(p=>p.change);for(const p of moving){p.candidates=[];const limit=Math.abs(p.note-p.target)+3;for(let n=Math.max(12,p.nominal-12);n<=Math.min(108,p.nominal+12);n++)if(pcs.has(pc(n))&&Math.abs(n-p.target)<=limit)p.candidates.push(n)}
  // Most constrained voices first. A collision is a soft penalty, not a prohibition.
  moving.sort((a,b)=>a.candidates.length-b.candidates.length||a.nominal-b.nominal);
  for(const p of moving){let best=p.note,cost=Infinity,anchor=Infinity;for(const n of p.candidates){const c=Math.abs(n-p.target)+4*(used.get(n)||0)+1.5*(usedPc.get(pc(n))||0),a=Math.abs(n-p.nominal);if(c<cost||(c===cost&&a<anchor)){best=n;cost=c;anchor=a}}p.note=best;reserve(best)}
 }
 for(const p of plans)spreadMemory.set(p.voice,{lo:p.lo,span:p.span,nominal:p.nominal,note:p.note,s:p.s});
}
function pitch(y,lo,span,voice){
 const s=current(),nominal=fieldPitch(y,lo,span,s);
 if(!s.enabled||s.leadMode==='field'||!voice||typeof voice!=='object'){forgetVoice(voice);return nominal}
 if(s.leadMode==='spread')return spreadPlan(s,y,lo,span,voice).note;
 spreadMemory.delete(voice);
 const prev=voiceMemory.get(voice);let target=nominal;
 if(prev&&prev.lo===lo&&prev.span===span&&prev.s.voicing===s.voicing&&prev.s.inversion===s.inversion){
  const same=prev.s.root===s.root&&prev.s.quality===s.quality&&prev.s.shift===s.shift;
  if(same&&prev.nominal===nominal)return prev.note;
  // Separate intentional movement and transposition from harmonic change.
  const movement=fieldPitch(y,lo,span,prev.s)-prev.nominal;
  target=prev.note+movement+(s.shift-prev.s.shift);
 }
 const note=nearestChordPitch(s,target,nominal);voiceMemory.set(voice,{lo,span,nominal,note,s:{root:s.root,quality:s.quality,voicing:s.voicing,inversion:s.inversion,shift:s.shift}});return note;
}
function expand(array,select,number=0){if(!select)return;const numeric=select.options.length&&select.options[0].value==='0';for(let r of [0,2,4,5,7,9,11,1,3,6,8,10])for(const [q,ns] of Object.entries(qualities)){const op=document.createElement('option');op.textContent=roots[r]+' '+q;op.value=numeric?array.length:op.textContent;let a=ns.map(n=>48+r+n);if(number)a=Array.from({length:number},(_,i)=>a[i%a.length]+12*Math.floor(i/a.length));array.push(a);select.append(op)}}
function mount(){const el=document.getElementById('global-harmony');if(!el)return;let get=id=>document.getElementById(id);for(const [id,items] of [['harm-root',roots],['harm-quality',Object.keys(qualities)]])items.forEach((n,i)=>{let o=document.createElement('option');o.textContent=n;o.value=id==='harm-root'?i:n;get(id).append(o)});const redraw=()=>{get('harm-sync').setAttribute('aria-pressed',String(state.enabled));get('harm-sync').textContent=state.enabled?'Linked':'Link harmony';get('harm-root').value=state.root;get('harm-quality').value=state.quality;get('harm-voicing').value=state.voicing;get('harm-inversion').value=state.inversion;get('harm-shift').value=state.shift;get('harm-glide').value=state.glideMs;get('harm-glide').disabled=!state.enabled;get('harm-lead').value=state.leadMode;get('harm-lead').disabled=!state.enabled;get('harm-shift-value').textContent=(state.shift>0?'+':'')+state.shift+' st';get('harm-keys').querySelectorAll('button').forEach((b,i)=>b.classList.toggle('chosen',i===state.root))};for(let i=0;i<12;i++){let b=document.createElement('button');b.type='button';b.textContent=roots[i];b.className='harm-key'+([1,3,6,8,10].includes(i)?' black':'');b.onclick=()=>{state.root=i;state.enabled=true;redraw()};get('harm-keys').append(b)}get('harm-sync').onclick=()=>{state.enabled=!state.enabled;redraw()};for(const [id,k,number] of [['harm-root','root',1],['harm-quality','quality',0],['harm-voicing','voicing',0],['harm-inversion','inversion',1],['harm-shift','shift',1],['harm-glide','glideMs',1],['harm-lead','leadMode',0]])get(id).oninput=e=>{state[k]=number?+e.target.value:e.target.value;redraw()};get('harm-reset').onclick=()=>{state={...defaults};redraw()};get('harm-keys').addEventListener('keydown',e=>{const i='awsedftgyhuj'.indexOf(e.key.toLowerCase());if(i>=0){e.preventDefault();e.stopPropagation();state.root=i;state.enabled=true;redraw()}});root.Gravi7yHarmony={state:()=>({...state}),restore:s=>{state=s?sanitize(s):{...defaults};redraw()},restoreCue:s=>{if(!s)return;state={...sanitize(s),glideMs:state.glideMs,leadMode:state.leadMode};redraw()}};redraw()}
root.StudioHarmony={active:()=>current().enabled,pitch,expand,qualities,voiced,sanitize,glideSeconds,glideTime,forgetVoice,prepareGroup};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})(window);
