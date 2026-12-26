(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.StudioCore=api})(typeof globalThis==='undefined'?this:globalThis,function(){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,f)=>Number.isFinite(Number(v))?Number(v):f;
const names=['Palimpsest','Orbital Tissue','Suture','Strata','Archipelago','Trace','Confluence','Morphology','Faultline','Residue'];
const short=['Score','Clocks','Threads','Memory','Islands','Gestures','Counterpoint','Morphing','Rhythm','Impulse'];
const colors=['#e6c8a9','#d9c46f','#efab97','#bfa9db','#8acbc8','#d7abc7','#9fbde5','#e8dcb9','#f4bd92','#b4c7cd'];
const defaultFX=()=>[{level:.76,character:.58},{level:.73,character:.48},{level:.71,character:.38}];
const defaultTracks=()=>names.map((name,i)=>({name,kind:short[i],color:colors[i],volume:.8,pan:0,mute:false,solo:false,sends:[0,0,0],steps:Array(16).fill(true),accents:Array(16).fill(1),panMotion:Array(16).fill(0),chance:100,...((i===1||i===2)?{noteMask:Array(16).fill(0),noteDecay:Array(16).fill(1),voicePulse:Array(4).fill(1),voicePulsePhase:Array(4).fill(0)}:{}),cycle:16,phase:0,division:1}));
function sanitize(raw){let result=defaultTracks(),fx=defaultFX();if(!raw||!Array.isArray(raw.tracks))return {bpm:92,master:.78,tracks:result,fx};result.forEach((v,i)=>{const a=raw.tracks[i];if(!a)return;v.volume=clamp(finite(a.volume,.8),0,1);v.pan=clamp(finite(a.pan,0),-1,1);v.mute=!!a.mute;v.solo=!!a.solo;if(Array.isArray(a.sends))v.sends=v.sends.map((_,j)=>clamp(finite(a.sends[j],0),0,1));if(Array.isArray(a.steps)&&a.steps.length===16)v.steps=a.steps.map(Boolean);if(Array.isArray(a.accents)&&a.accents.length===16)v.accents=a.accents.map(accentValue);if(Array.isArray(a.panMotion)&&a.panMotion.length===16)v.panMotion=a.panMotion.map(panMotionValue);if(v.noteMask&&Array.isArray(a.noteMask)&&a.noteMask.length===16)v.noteMask=a.noteMask.map(noteMaskValue);if(v.noteDecay&&Array.isArray(a.noteDecay)&&a.noteDecay.length===16)v.noteDecay=a.noteDecay.map(noteDecayValue);if(v.voicePulse&&Array.isArray(a.voicePulse)&&a.voicePulse.length===4)v.voicePulse=a.voicePulse.map(voicePulseValue);if(v.voicePulsePhase&&Array.isArray(a.voicePulsePhase)&&a.voicePulsePhase.length===4)v.voicePulsePhase=a.voicePulsePhase.map((p,j)=>voicePulsePhaseValue(p,v.voicePulse[j]));v.chance=chanceValue(a.chance);v.cycle=clamp(Math.round(finite(a.cycle,16)),1,16);v.phase=clamp(Math.round(finite(a.phase,0)),0,v.cycle-1);v.division=clockDivision(a.division)});if(Array.isArray(raw.fx))fx.forEach((f,i)=>{f.level=clamp(finite(raw.fx[i]?.level,f.level),0,1);f.character=clamp(finite(raw.fx[i]?.character,f.character),0,1)});return{bpm:clamp(Math.round(finite(raw.bpm,92)),8,360),master:clamp(finite(raw.master,.78),0,1),tracks:result,fx}}
// Optional transport behavior, portable without changing the existing session schema.
function transportPreferences(raw){return {keepLanePhase:raw?.keepLanePhase===true,recallMode:raw?.recallMode==='bar'?'bar':'now'}}
const sceneFormats=['palimpsest-1','orbital-tissue-02','suture-1','strata-1','archipelago-1','archipelago-1','archipelago-1','Morphology08','IntInt Faultline','residue-1'];
const sceneLimit=128*1024*1024;
function sessionScenes(raw){
 if(raw?.format!=='IntInt studio session'||![7,8].includes(raw.version)||!Array.isArray(raw.tracks)||raw.tracks.length!==(raw.version===7?9:10)||!Array.isArray(raw.scenes)||raw.scenes.length!==raw.tracks.length)throw Error('Unsupported or invalid studio session');
 const scenes=raw.scenes.map((entry,i)=>{if(entry===null)return null;if(!entry||entry.module!==i+1||!entry.data||entry.data.format!==sceneFormats[i]||typeof entry.data!=='object')throw Error('Invalid scene for '+names[i]);return entry});
 return scenes.length===9?[...scenes,null]:scenes;
}
// Targeted recovery accepts an identified module, never ambiguous raw scene formats.
function recoveryScene(raw,id){
 if(!Number.isInteger(id)||id<0||id>=names.length)throw Error('Invalid recovery target');
 const entry=raw?.format==='IntInt studio session'?sessionScenes(raw)[id]:raw?.format==='IntInt studio scene recovery'&&raw.version===1?raw.scene:null;
 if(!entry||entry.module!==id+1||!entry.data||typeof entry.data!=='object'||Array.isArray(entry.data)||entry.data.format!==sceneFormats[id])throw Error('No matching scene for '+names[id]);
 return entry;
}
// Performance variations contain only the shared mixer and output gates.
const bankSize=4;
function variation(raw){
 if(!raw||!Array.isArray(raw.tracks)||![9,names.length].includes(raw.tracks.length)||!Array.isArray(raw.fx)||raw.fx.length!==3)throw Error('Invalid performance variation');
 const unit=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
 for(const t of raw.tracks){if(!t||!unit(t.volume,0,1)||!unit(t.pan,-1,1)||typeof t.mute!=='boolean'||typeof t.solo!=='boolean'||!Array.isArray(t.sends)||t.sends.length!==3||!t.sends.every(x=>unit(x,0,1))||!Array.isArray(t.steps)||t.steps.length!==16||!t.steps.every(x=>typeof x==='boolean')||!Number.isInteger(t.cycle)||!unit(t.cycle,1,16)||!Number.isInteger(t.phase)||!unit(t.phase,0,t.cycle-1))throw Error('Invalid variation lane');}
 for(const f of raw.fx)if(!f||!unit(f.level,0,1)||!unit(f.character,0,1))throw Error('Invalid variation effect');
 const s=sanitize(raw);return {tracks:s.tracks,fx:s.fx};
}
// Live score carry overlays only selected fields, never the frozen bank.
// Absolute grid positions are retained; the destination cue still owns gates and clocks.
function carryVoiceRhythms(snapshot,current,held,heldDecay,heldAccents,heldMotion){
 const result=variation(snapshot);
 for(const [i,t] of result.tracks.entries()){
  const accents=current?.tracks?.[i]?.accents,motion=current?.tracks?.[i]?.panMotion;
  if(heldMotion?.[i]===true&&Array.isArray(motion)&&motion.length===16)t.panMotion=motion.map(panMotionValue);
  if(heldAccents?.[i]===true&&Array.isArray(accents)&&accents.length===16)t.accents=Array.from(accents,accentValue);
 }
 for(const i of [1,2]){
  const t=result.tracks[i],decays=current?.tracks?.[i]?.noteDecay;
  if(heldDecay?.[i]===true&&Array.isArray(decays)&&decays.length===16)t.noteDecay=decays.map(noteDecayValue);
  const bits=noteMaskValue(held?.[i]);if(!bits)continue;
  const source=current?.tracks?.[i]?.noteMask;if(!Array.isArray(source)||source.length!==16)continue;
  t.noteMask=t.noteMask.map((v,j)=>(v&~bits)|(noteMaskValue(source[j])&bits));
 }
 return result;
}
function variationBank(raw){if(!Array.isArray(raw)||raw.length!==bankSize)throw Error('Invalid performance bank');return raw.map(v=>v===null?null:variation(v))}
// A single replaceable recall. The audio scheduler locks it at the next unscheduled bar.
function createRecallQueue(){
 let pending=null;
 return {
  get pending(){return pending},
  arm(snapshot,index,nextStep){if(pending?.time!==null&&pending)return false;pending={snapshot:variation(snapshot),index,step:Math.ceil(Math.max(0,nextStep)/16)*16,time:null};return true},
  cancel(force=false){if(!pending||(!force&&pending.time!==null))return false;pending=null;return true},
  forStep(step,time){if(!pending||step<pending.step)return null;if(pending.time===null)pending.time=time;return pending.snapshot},
  take(now){if(!pending||pending.time===null||now<pending.time)return null;const p=pending;pending=null;return p}
 };
}
// A compact bar-based arrangement. Snapshots are frozen when playback is armed.
const arrangementSize=8,arrangementMaxSize=32;
// Optional explicit per-cue harmony; legacy cues do not change linked harmony.
const harmonyQualities=['Major','Minor','Sus 2','Sus 4','Major 7','Minor 7','Dominant 7','Half diminished','Diminished 7','Augmented','Major 9','Minor 9','Dominant 9','Add 9','6','Minor 6','11','13','Quartal'];
function cueHarmony(h){
 if(h==null)return null;
 const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
 if(typeof h.enabled!=='boolean'||!int(h.root,0,11)||!harmonyQualities.includes(h.quality)||!['Close','Open','Drop 2'].includes(h.voicing)||!int(h.inversion,0,5)||!int(h.shift,-24,24))throw Error('Invalid cue harmony');
 return {enabled:h.enabled,root:h.root,quality:h.quality,voicing:h.voicing,inversion:h.inversion,shift:h.shift};
}
// Rotate the full score event tuple in each lane's own active cycle.
// A positive offset delays events by lane steps, not by global ticks.
function cueRotation(value){if(value==null)return 0;if(!Number.isInteger(value)||Math.abs(value)>8)throw Error('Invalid cue rotation');return value}
function cueRotationMode(value){if(value==null)return 'phrase';if(!['phrase','accents','voices'].includes(value))throw Error('Invalid cue rotation mode');return value}
function cueScore(snapshot,offset,mode){
 const v=variation(snapshot),shift=cueRotation(offset),kind=cueRotationMode(mode);if(!shift)return v;
 // Independent hit permutations reuse the score editor's transforms. Compile once per cue, never per tick.
 if(kind!=='phrase'){
  const direction=shift>0?'right':'left';
  for(const t of v.tracks){if(kind==='voices'&&!t.noteMask)continue;for(let i=0;i<Math.abs(shift);i++){if(kind==='accents')t.accents=rotateHitAccents(t,direction);else t.noteMask=rotateHitVoices(t,direction)}}
  return v;
 }
 for(const t of v.tracks){const n=t.cycle;for(const key of ['steps','accents','panMotion','noteMask','noteDecay'])if(t[key]){const a=t[key];t[key]=a.map((value,i)=>i>=n?value:a[((i-shift)%n+n)%n])}}
 return v;
}
// Incoming cue level/send glide, measured in bars at the cue's tempo.
// A bounded gain glide reaches its exact target at the chosen musical duration.
function cueGlide(value){if(value==null)return 0;if(![0,.5,1].includes(value))throw Error('Invalid cue glide');return value}
function cueGlideDuration(bars,bpm){return cueGlide(bars)*240/clamp(bpm,8,360)}
// Whole-cue is an optional extension: retain glide:1 as a legacy fallback.
function cueMixGlide(cue,bpm){return cue?.glideFull===true&&cue.glide===1&&[1,2,4,8,16].includes(cue.bars)?cue.bars*cueGlideDuration(1,bpm):cueGlideDuration(cue?.glide,bpm)}
function arrangement(raw){
 if(raw==null)return {loop:true,cues:Array(arrangementSize).fill(null)};
 if(typeof raw.loop!=='boolean'||!Array.isArray(raw.cues)||raw.cues.length<arrangementSize||raw.cues.length>arrangementMaxSize||raw.cues.length%arrangementSize!==0)throw Error('Invalid arrangement');
 return {loop:raw.loop,cues:raw.cues.map(c=>{if(c===null)return null;if(!c||!Number.isInteger(c.variation)||c.variation<0||c.variation>=bankSize||![1,2,4,8,16].includes(c.bars))throw Error('Invalid arrangement cue');const harmony=cueHarmony(c.harmony);const bpm=c.bpm;if(bpm!=null&&(!Number.isInteger(bpm)||bpm<8||bpm>360))throw Error('Invalid cue tempo');const rotation=cueRotation(c.rotation),rotationMode=cueRotationMode(c.rotationMode),glide=cueGlide(c.glide);if(c.glideFull!=null&&typeof c.glideFull!=='boolean'||c.glideFull===true&&glide!==1)throw Error('Invalid whole-cue glide');if(c.glideLinear!=null&&typeof c.glideLinear!=='boolean'||c.glideLinear===true&&c.glideFull!==true)throw Error('Invalid linear cue glide');if(c.glideEase!=null&&typeof c.glideEase!=='boolean'||c.glideEase===true&&(c.glideFull!==true||c.glideLinear===true))throw Error('Invalid eased cue glide');if(c.carryPhase!=null&&typeof c.carryPhase!=='boolean')throw Error('Invalid cue clock phase');return {variation:c.variation,bars:c.bars,...(c.carryPhase===true?{carryPhase:true}:{}),...(harmony?{harmony}:{}),...(bpm!=null?{bpm}:{}),...(rotation?{rotation}:{}),...(rotation&&rotationMode!=='phrase'?{rotationMode}:{}),...(glide?{glide}:{}),...(c.glideFull===true?{glideFull:true}:{}),...(c.glideLinear===true?{glideLinear:true}:{}),...(c.glideEase===true?{glideEase:true}:{})}})};
}
// Resize only in whole pages. Never truncate occupied cues.
function resizeArrangement(plan,delta){
 const p=arrangement(plan),n=p.cues.length+delta*arrangementSize;
 if(![-1,1].includes(delta)||n<arrangementSize||n>arrangementMaxSize)return null;
 if(n<p.cues.length&&p.cues.slice(n).some(Boolean))return null;
 if(n>p.cues.length)p.cues.push(...Array(arrangementSize).fill(null));else p.cues.length=n;
 return p;
}
// Move an entire cue, including captures, without touching saved mixes.
// Adjacent swaps preserve empty slots and are exactly reversible.
// Arrangement-only, bounded editor history. No mix, bank or playback state.
function createArrangementHistory(limit=24){
 const past=[],future=[],same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const clear=()=>{past.length=future.length=0};
 const valid=(entry,plan,side)=>!!entry&&same(entry[side],arrangement(plan));
 function record(before,after,label){
  const a=arrangement(before),b=arrangement(after);
  if(same(a,b))return false;
  if((past.length&&!valid(past.at(-1),a,'after'))||(future.length&&!valid(future.at(-1),a,'before')))clear();
  future.length=0;past.push({before:a,after:b,label});if(past.length>limit)past.shift();return true;
 }
 function move(plan,from,to,side,next){
  const entry=from.at(-1);if(!valid(entry,plan,side))return null;
  from.pop();to.push(entry);return {plan:arrangement(entry[next]),label:entry.label};
 }
 return {record,clear,undoLabel:p=>valid(past.at(-1),p,'after')?past.at(-1).label:null,redoLabel:p=>valid(future.at(-1),p,'before')?future.at(-1).label:null,undo:p=>move(p,past,future,'after','before'),redo:p=>move(p,future,past,'before','after')};
}
function moveCue(plan,slot,direction){
 const p=arrangement(plan),to=slot+direction;
 if(!Number.isInteger(slot)||![-1,1].includes(direction)||slot<0||slot>=p.cues.length||to<0||to>=p.cues.length||!p.cues[slot])return null;
 [p.cues[slot],p.cues[to]]=[p.cues[to],p.cues[slot]];
 return p;
}
// Insert a detached cue immediately after its original. Use the first free slot
// to the right, or shift the original and preceding occupied run left if necessary.
// A full arrangement is never overwritten. Mapping keeps existing previews attached.
function duplicateCue(plan,slot){
 const p=arrangement(plan),a=p.cues;
 if(!Number.isInteger(slot)||slot<0||slot>=a.length||!a[slot])return null;
 const gap=a.indexOf(null,slot+1),left=gap<0&&slot>0?a.lastIndexOf(null,slot-1):-1;
 if(gap<0&&left<0)return null;
 const copy={...a[slot],...(a[slot].harmony?{harmony:{...a[slot].harmony}}:{})};
 const map=a.map((_,i)=>i);let dest;
 if(gap>=0){for(let j=gap;j>slot+1;j--){a[j]=a[j-1];map[j-1]=j}dest=slot+1;}
 else{for(let j=left;j<slot;j++){a[j]=a[j+1];map[j+1]=j}dest=slot;}
 a[dest]=copy;return {plan:p,slot:dest,map};
}
function compileCue(c,slot,bank){
 if(!c||!bank[c.variation])return null;
 return {slot,index:c.variation,bars:c.bars,...(c.carryPhase===true?{carryPhase:true}:{}),harmony:cueHarmony(c.harmony),...(c.bpm!=null?{bpm:c.bpm}:{}),...(c.rotation?{rotation:c.rotation}:{}),...(c.rotationMode?{rotationMode:c.rotationMode}:{}),...(c.glide?{glide:c.glide}:{}),...(c.glideFull?{glideFull:true}:{}),...(c.glideLinear?{glideLinear:true}:{}),...(c.glideEase?{glideEase:true}:{}),snapshot:cueScore(bank[c.variation],c.rotation,c.rotationMode)};
}
function previewCue(plan,bank,slot){
 const p=arrangement(plan);if(!Number.isInteger(slot)||slot<0||slot>=p.cues.length)return null;
 return compileCue(p.cues[slot],slot,bank);
}
// Preflight describes potential mixer/gate output, not native content or audibility.
// Rotation preserves active-cycle occupancy; no need to clone or decode scenes.
function arrangementPreflight(plan,bank,modules,scenes){
 const missing=[],used=new Map();let cues=0;
 for(const [slot,c] of plan.cues.entries()){
  if(!c)continue;const v=bank[c.variation];if(!v){missing.push(slot);continue}cues++;
  const solo=v.tracks.some(t=>t.solo);
  v.tracks.forEach((t,i)=>{if(t.mute||(solo&&!t.solo)||t.volume<=0||chanceValue(t.chance)===0||!t.steps.slice(0,t.cycle).some(Boolean))return;
   if(!used.has(i))used.set(i,[]);used.get(i).push(slot);
  });
 }
 const lanes=Array.from(used,([id,slots])=>{const m=modules[id],scene=scenes[id];
  const status=m.opening||m.activating?'loading':scene?(m.restoreError?'retry':'staged'):m.started?'started':'not-started';
  // Only indicate payload presence, never claim decoded/valid audio.
  const d=scene?.data;const embedded=!!(d&&(id===2?d.memory:id===3?Array.isArray(d.layers)&&d.layers.some(l=>l?.audio):id>=4&&id<=6?Array.isArray(d.audio)&&d.audio.some(a=>a?.pcm):id===7?d.sample:false));
  return {id,slots,status,embedded};
 }).sort((a,b)=>a.id-b.id);
 return {cues,missing,lanes};
}
function createArrangement(){
 let cues=[],cursor=0,next=0,active=false,current=null,cycle=false,complete=false,generation=0,jump=null;
 return {
  get active(){return active},get current(){return current},get nextStep(){return jump?.step??next},get complete(){return complete},
  get generation(){return generation},get queuedJump(){return jump?{slot:jump.slot,step:jump.step}:null},
  hasCue(slot){return active&&cues.some(c=>c.slot===slot)},
  preview(slot){const c=active&&cues.find(c=>c.slot===slot);return c?{...c,harmony:cueHarmony(c.harmony),snapshot:variation(c.snapshot)}:null},
  start(plan,bank,step,startSlot=null){const p=arrangement(plan),compiled=p.cues.map((c,slot)=>compileCue(c,slot,bank)).filter(Boolean);
   // An explicit cue must exist. Do not silently jump to a different cue or mutate an active chain on failure.
   const start=startSlot===null?0:compiled.findIndex(c=>c.slot===startSlot);if(!compiled.length||start<0)return false;
   cues=compiled;generation++;jump=null;cycle=p.loop;cursor=start;current=null;complete=false;active=true;next=Math.ceil(Math.max(0,step)/16)*16;return true},
  // Redirect the frozen chain, never the recall queue or already dispatched ticks.
  // A protected cue (even one armed but not yet dispatched) owns its bar.
  requestJump(slot,step,protectedStep=null){
   if(!active||!Number.isInteger(step)||step<0||!Number.isInteger(slot)||
      (protectedStep!==null&&(!Number.isInteger(protectedStep)||protectedStep<0)))return null;
   const index=cues.findIndex(c=>c.slot===slot);if(index<0)return null;
   const target=Math.ceil(Math.max(step,protectedStep===null?0:protectedStep+1)/16)*16;
   jump={slot,step:target,index};return {slot,step:target};
  },
  // An unarmed redirect is only an overlay on the original chain. A stale
  // cancellation cannot undo a different request or a committed cue.
  cancelJump(slot,step){if(!active||!jump||jump.slot!==slot||jump.step!==step)return false;jump=null;return true},
  stop(){active=false;complete=false;current=null;cues=[];jump=null},
  advance(step){if(!active||step%16!==0||step<(jump?.step??next))return null;if(jump)cursor=jump.index;if(cursor===cues.length){if(!cycle){active=false;complete=true;return null}cursor=0}
   const cue=cues[cursor++];jump=null;current={...cue,startStep:step,endStep:step+cue.bars*16};next=current.endStep;return current}
 };
}
function applyVariation(current,snapshot){const v=variation(snapshot);return {...current,tracks:v.tracks,fx:v.fx};}
function morphVariation(current,bank,x,y,base){
 x=clamp(finite(x,.5),0,1);y=clamp(finite(y,.5),0,1);
 const weights=[(1-x)*(1-y),x*(1-y),(1-x)*y,x*y],start=variation(base);
 const corners=bank.map(v=>v?variation(v):start),mix=fn=>corners.reduce((sum,c,i)=>sum+weights[i]*fn(c),0);
 return {...current,tracks:current.tracks.map((t,i)=>({...t,volume:clamp(mix(c=>c.tracks[i].volume),0,1),pan:clamp(mix(c=>c.tracks[i].pan),-1,1),sends:t.sends.map((_,j)=>clamp(mix(c=>c.tracks[i].sends[j]),0,1))})),fx:current.fx.map((f,i)=>({...f,level:clamp(mix(c=>c.fx[i].level),0,1),character:clamp(mix(c=>c.fx[i].character),0,1)}))};
}
function euclid(track,pulses){const n=clamp(Math.round(track.cycle),1,16),k=clamp(Math.round(pulses),0,n);return track.steps.map((v,i)=>i>=n?v:k>0&&(i*k)%n<k)}
function transformCycle(track,kind){const n=clamp(Math.round(track.cycle),1,16);return track.steps.map((v,i)=>i>=n?v:kind==="invert"?!v:kind==="reverse"?track.steps[n-1-i]:kind==="left"?track.steps[(i+1)%n]:v)}
// Distribute one native voice over the enabled gate lattice, without touching
// gate timing, dormant marks, other voice bits or articulation. Stagger origins.
function euclidVoice(track,slot,pulses,phase=0){
 if(!Array.isArray(track.noteMask)||!Number.isInteger(slot)||slot<1||slot>4)return null;
 const result=track.noteMask.slice(),n=clamp(Math.round(finite(track.cycle,16)),1,16),hits=[];
 for(let j=0;j<n;j++)if(track.steps[j])hits.push(j);
 const count=hits.length,k=clamp(Math.round(finite(pulses,0)),0,count),bit=1<<(slot-1);
 if(!count)return result;
 // Phase is a signed offset on the enabled-gate lattice, not a lane clock offset.
 const origin=((Math.floor((slot-1)*count/4)+Math.round(finite(phase,0)))%count+count)%count;
 hits.forEach((j,i)=>{const pos=(i-origin+count)%count;result[j]=(noteMaskValue(result[j])&~bit)|((k>0&&(pos*k)%count<k)?bit:0)});
 return result;
}
function rotateCycle(track){const n=track.cycle;return track.steps.map((v,i)=>i>=n?v:track.steps[(i+n-1)%n])}
// Timing is a gesture, not a velocity sensor. Rate and deviation shape the
// native stroke envelope; no timer, audio graph, or persistent state is added.
function createTapProfile(){
 let last=null,pace=.3,deviation=0,measured=false;
 function reset(){last=null;pace=.3;deviation=0;measured=false}
 return {reset,tap(now,accent=false){
  if(!Number.isFinite(now))return null;
  const dt=last===null?Infinity:(now-last)/1000;
  if(dt<.045)return null; // suppress bounces and accidental duplicate events
  if(dt>1.8){reset();last=now;return {period:.3,strength:accent?.87:.65,rate:0,irregularity:0}}
  last=now;
  const error=measured?clamp(Math.abs(Math.log(dt/pace))/Math.log(3),0,1):0;
  pace=measured?pace*.65+dt*.35:dt;measured=true;deviation=deviation*.65+error*.35;
  const speed=clamp(Math.log(.8/pace)/Math.log(.8/.075),0,1);
  return {period:clamp(dt*.85,.045,.45),strength:clamp(.76-.25*speed+.17*error+.08*deviation+(accent?.22:0),.35,1),rate:1/pace,irregularity:deviation};
 }}
}
function filterSpec(value,sampleRate=48000){const v=clamp(finite(value,0),-1,1),a=Math.abs(v),nyq=sampleRate*.47;return {low:v<0?Math.min(nyq,18000*Math.pow(125/18000,a)):Math.min(nyq,20000),high:v>0?24*Math.pow(4600/24,a):18,wet:Math.min(1,a*9),value:v}}
function mixValue(track,anySolo){return track.mute||(anySolo&&!track.solo)?0:track.volume*track.volume}
function nextBeat(t,bpm){return t+60/clamp(bpm,8,360)/4}
// Gate steps share the transport without advancing native followers or arrangement.
// The six-unit base grid represents straight and triplet clocks; optional live
// phase offsets can move up to two interior events to fractional positions.
const clockRates=Object.freeze([.5,2/3,1,2,4,8]);
function clockDivision(value){return clockRates.includes(value)?value:1}
function clockLabel(value){const d=clockDivision(value);return d===2/3?'1/16T':'1/'+(16/d)}
function laneOrdinal(track,tick){const units=track.clockOffset?tick*6+track.clockOffset:Math.round(tick*6),period=Math.round(clockDivision(track.division)*6);return Math.floor((units+1e-8)/period)}
function laneStep(track,tick){const length=clamp(Math.round(finite(track.cycle,16)),1,16),phase=clamp(Math.round(finite(track.phase,0)),0,length-1);return ((laneOrdinal(track,tick)+phase)%length+length)%length}
// Stateless, lane-specific decision per actual lane event. Repeated base ticks,
// note strokes, late joins and lookahead all agree; restarting reproduces a take.
function chanceValue(value){return typeof value==='number'&&Number.isFinite(value)?clamp(Math.round(value/5)*5,0,100):100}
function chancePass(track,tick){const chance=chanceValue(track.chance);if(chance===100)return true;if(chance===0)return false;const lane=names.indexOf(track.name)+1;let x=(laneOrdinal(track,tick)^Math.imul(lane,0x9e3779b9))>>>0;x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);x=(x^(x>>>16))>>>0;return x/4294967296<chance/100}
// Start at each base boundary, including the intervening boundary of a triplet.
// A snapshot is locked for the whole interval; edits take effect at the next
// unscheduled base tick, never by rewriting already scheduled automation.
function gateOffsets(track,tick){
 const d=clockDivision(track.division);
 if(!track.clockOffset)return d===.5?[0,.5]:d===2/3?[0,(tick%2?1:2)/3]:[0];
 const period=Math.round(d*6),units=tick*6+track.clockOffset,epsilon=1e-8,offsets=[0];
 let boundary=(Math.floor((units+epsilon)/period)+1)*period-units;
 for(;boundary<6-epsilon;boundary+=period)if(boundary>epsilon)offsets.push(boundary/6);
 return offsets;
}
// Live offsets are scheduler-only: never store them in sessions or variations.
// Maintain the fractional lane position at the next unscheduled base boundary.
function createLaneClock(){
 let previous=[];
 return {reset(){previous=[]},prepare(tracks,tick,enabled,reset=false,preserve=false){
  if(reset||(!enabled&&!preserve)){previous=tracks.map(t=>({period:Math.round(clockDivision(t.division)*6),offset:0}));return tracks}
  const units=tick*6;
  return tracks.map((track,i)=>{
   const period=Math.round(clockDivision(track.division)*6),prior=previous[i];let offset=prior?.offset||0;
   if(prior&&prior.period!==period)offset=enabled?(units+offset)/prior.period*period-units:0;
   if(Math.abs(offset)<1e-8)offset=0;
   previous[i]={period,offset};return offset?{...track,clockOffset:offset}:track;
  });
 }};
}
function gateTickAt(track,event,now){if(!event||!Number.isFinite(event.duration)||event.duration<=0)return event?.step??-1;const offsets=gateOffsets(track,event.step);let elapsed=0;for(const offset of offsets)if(now>=event.time+offset*event.duration)elapsed=offset;return event.step+elapsed}
// Preserve the familiar 9 ms smoothing for ordinary/slow gates. Fast gates
// get up to eight time constants per lane step, with a 2.5 ms safety floor.
// Use the full lane period, not the distance to a redundant base-tick event;
// phase-shifted triplets and late joins thus share the scheduled envelope.
function gateTimeConstant(track,duration){
 const d=clockDivision(track.division);
 return d<1&&Number.isFinite(duration)&&duration>0?clamp(duration*d/8,.0025,.009):.009;
}
function scheduleGate(param,track,tick,when,duration=0,after=-Infinity){const tc=gateTimeConstant(track,duration);for(const offset of gateOffsets(track,tick)){if(offset&&!duration)continue;const time=when+offset*duration;if(time>after)param.setTargetAtTime(stepGain(track,tick+offset),time,tc)}}
// Output-gate articulation, not synth note velocity. Never amplify above unity.
function accentValue(v){return typeof v==='number'&&Number.isFinite(v)?clamp(v,.35,1):1}
function stepAccent(track,j){return accentValue(track.accents?.[j])}
function stepGain(track,step){const j=laneStep(track,step);return track.steps[j]&&chancePass(track,step)?stepAccent(track,j):0}
// Relative stereo travel: 0 retains the mixer pan; +/-1 reaches that edge.
// The score never changes the underlying mixer pan or a voice's own spatial state.
function panMotionValue(v){return typeof v==='number'&&Number.isFinite(v)?clamp(v,-1,1):0}
function stepPanMotion(track,j){return panMotionValue(track.panMotion?.[j])}
function panMotionActive(track){for(let j=0;j<clamp(Math.round(finite(track.cycle,16)),1,16);j++)if(stepPanMotion(track,j)!==0)return true;return false}
function stepPan(track,tick){const base=clamp(finite(track.pan,0),-1,1),offset=stepPanMotion(track,laneStep(track,tick));return clamp(base+offset*(offset<0?1+base:1-base),-1,1)}
function schedulePan(param,track,tick,when,duration=0,after=-Infinity){
 const tc=duration>0?clamp(duration*clockDivision(track.division)/5,.004,.025):.025;
 for(const offset of gateOffsets(track,tick)){if(offset&&!duration)continue;const time=when+offset*duration;if(time>after)param.setTargetAtTime(stepPan(track,tick+offset),time,tc)}
}
function transformPanMotion(track,kind){const n=clamp(Math.round(finite(track.cycle,16)),1,16);return Array.from({length:16},(_,i)=>stepPanMotion(track,i>=n?i:kind==='reverse'?n-1-i:kind==='left'?(i+1)%n:kind==='right'?(i+n-1)%n:i))}
// Four live voice slots per supported instrument, not MIDI pitch. Legacy masks are silent.
// Native score envelope duration only. Legacy or malformed fields are neutral.
function noteDecayValue(v){return typeof v==='number'&&Number.isFinite(v)?clamp(v,.5,1.5):1}
function stepNoteDecay(track,j){return noteDecayValue(track.noteDecay?.[j])}
function transformNoteDecay(track,kind){const n=clamp(Math.round(track.cycle),1,16);return Array.from({length:16},(_,i)=>stepNoteDecay(track,i>=n?i:kind==='reverse'?n-1-i:kind==='left'?(i+1)%n:kind==='right'?(i+n-1)%n:i))}
function noteMaskValue(v){return Number.isInteger(v)&&v>=0&&v<=15?v:0}
// Permute whole native chord masks only between already sounding score positions.
// A gate without an assigned chord is not a native note onset.
function rotateHitVoices(track,direction){
 if(!Array.isArray(track.noteMask))return null;
 const result=track.noteMask.slice(),n=clamp(Math.round(finite(track.cycle,16)),1,16),hits=[];
 for(let j=0;j<n;j++)if(track.steps[j]&&noteMaskValue(track.noteMask[j]))hits.push(j);
 if(hits.length<2||!['left','right','reverse'].includes(direction))return result;
 const shift=direction==='right'?-1:1;
 hits.forEach((j,i)=>{result[j]=track.noteMask[hits[direction==='reverse'?hits.length-1-i:(i+shift+hits.length)%hits.length]]});
 return result;
}
// Shift a single voice's membership across enabled gates, including empty chords.
// The other three voices, disabled/dormant marks and positional automation stay fixed.
function rotateVoiceRhythm(track,slot,direction){
 if(!Array.isArray(track.noteMask))return null;
 const result=track.noteMask.slice();
 if(!Number.isInteger(slot)||slot<1||slot>4||!['left','right','reverse'].includes(direction))return result;
 const bit=1<<(slot-1),n=clamp(Math.round(finite(track.cycle,16)),1,16),hits=[];
 for(let j=0;j<n;j++)if(track.steps[j])hits.push(j);
 if(hits.length<2)return result;
 const shift=direction==='right'?-1:1;
 hits.forEach((j,i)=>{const src=hits[direction==='reverse'?hits.length-1-i:(i+shift+hits.length)%hits.length];result[j]=(noteMaskValue(track.noteMask[j])&~bit)|(noteMaskValue(track.noteMask[src])&bit)});
 return result;
}
// Edit a single voice's density against the existing gate lattice. Disabled
// and dormant marks are deliberately preserved, as are all other chord bits.
function editVoiceRhythm(track,slot,kind,random=Math.random){
 if(!Array.isArray(track.noteMask))return null;
 const result=track.noteMask.slice();
 if(!Number.isInteger(slot)||slot<1||slot>4||!['fill','clear','invert','random'].includes(kind))return result;
 const bit=1<<(slot-1),n=clamp(Math.round(finite(track.cycle,16)),1,16);
 for(let j=0;j<n;j++)if(track.steps[j]){
  const mask=noteMaskValue(track.noteMask[j]);
  const on=kind==='fill'||(kind==='invert'&&!(mask&bit))||(kind==='random'&&random()<.54);
  result[j]=(mask&~bit)|(on?bit:0);
 }
 return result;
}
// Rotate envelope articulation only among enabled, assigned native note onsets.
// Rest/gate-only and dormant step marks remain untouched for later editing.
// Set articulation only at existing native onsets, preserving rests and other score marks.
function editHitDecay(track,kind,random=Math.random){
 if(!Array.isArray(track.noteMask)||!Array.isArray(track.noteDecay))return null;
 const result=track.noteDecay.slice(),n=clamp(Math.round(finite(track.cycle,16)),1,16);
 if(!['fill','clear','invert','random'].includes(kind))return result;
 for(let j=0;j<n;j++)if(track.steps[j]&&noteMaskValue(track.noteMask[j])){
  const d=stepNoteDecay(track,j);
  result[j]=kind==='fill'?1.5:kind==='clear'?1:kind==='invert'?2-d:[.5,1,1.5][Math.min(2,Math.floor(random()*3))];
 }
 return result;
}
function rotateHitDecay(track,direction){
 if(!Array.isArray(track.noteMask)||!Array.isArray(track.noteDecay))return null;
 const result=track.noteDecay.slice(),n=clamp(Math.round(finite(track.cycle,16)),1,16),hits=[];
 for(let j=0;j<n;j++)if(track.steps[j]&&noteMaskValue(track.noteMask[j]))hits.push(j);
 if(hits.length<2||!['left','right','reverse'].includes(direction))return result;
 const shift=direction==='right'?-1:1;
 hits.forEach((j,i)=>{result[j]=stepNoteDecay(track,hits[direction==='reverse'?hits.length-1-i:(i+shift+hits.length)%hits.length])});
 return result;
}
function transformNoteMask(track,kind){const n=clamp(Math.round(finite(track.cycle,16)),1,16);return Array.from({length:16},(_,i)=>noteMaskValue(track.noteMask?.[i>=n?i:kind==='reverse'?n-1-i:kind==='left'?(i+1)%n:kind==='right'?(i+n-1)%n:i]))}
// Independent, deterministic voice pulse dividers. All four voices default to
// the existing lane clock. Count actual lane boundaries, not only enabled hits.
function voicePulseValue(v){return Number.isInteger(v)&&v>=1&&v<=8?v:1}
// Pulse phase is a zero-based delay in actual lane boundaries, independent of grid phase.
function voicePulsePhaseValue(v,divider){return Number.isInteger(v)&&v>=0&&v<voicePulseValue(divider)?v:0}
function pulseMask(track,mask,tick){
 if(!track.voicePulse)return mask;
 const ordinal=laneOrdinal(track,tick);
 for(let i=0;i<4;i++)if((mask&(1<<i))&&(ordinal-voicePulsePhaseValue(track.voicePulsePhase?.[i],track.voicePulse[i]))%voicePulseValue(track.voicePulse[i])!==0)mask&=~(1<<i);
 return mask;
}
function noteEvents(track,tick,time,duration){
 if(!track.noteMask||!track.noteMask.some(Boolean))return [];
 const period=Math.round(clockDivision(track.division)*6),units=tick*6+(track.clockOffset||0),eps=1e-8,events=[];
 // Only true lane boundaries: slow gates repeat values each base tick but notes must not retrigger there.
 const first=Math.ceil((units-eps)/period)*period-units;
 for(let offset=Math.max(0,first);offset<6-eps;offset+=period){const j=laneStep(track,tick+offset/6),mask=pulseMask(track,noteMaskValue(track.noteMask[j]),tick+offset/6);if(mask&&track.steps[j]&&chancePass(track,tick+offset/6)){const decay=stepNoteDecay(track,j);events.push({time:time+offset/6*duration,mask,...(decay===1?{}:{decay})})}}
 return events;
}
// Quantize to the nearest native lane boundary, using the audio-clock snapshot.
// A recovered clock gap is not a musical event and must not capture a tap.
function tapLaneStep(track,event,now){
 if(!event||!Number.isFinite(now)||!Number.isFinite(event.duration)||event.duration<=0||now<event.time||now>=event.time+event.duration)return null;
 const units=(event.step+(now-event.time)/event.duration)*6+(track.clockOffset||0),period=Math.round(clockDivision(track.division)*6);
 const n=clamp(Math.round(finite(track.cycle,16)),1,16),phase=clamp(Math.round(finite(track.phase,0)),0,n-1);
 return ((Math.round(units/period)+phase)%n+n)%n;
}
// A held capture records native rhythmic onsets, not synthetic sustained notes.
// Use played audio intervals only; never invent boundaries in recovery gaps.
function tapHoldSteps(events,id,start,end){
 const first=events[0],track=first?.tracks?.[id];
 if(!track||tapLaneStep(track,first,start)===null||!Number.isFinite(end)||end<=start)return [];
 const period=Math.round(clockDivision(track.division)*6),units=(first.step+(start-first.time)/first.duration)*6+(track.clockOffset||0),initial=Math.round(units/period),out=new Set();
 if(end-start<first.duration*period/6*.85)return [];
 for(const event of events){
  const t=event.tracks?.[id];if(!t||t.cycle!==track.cycle||t.phase!==track.phase||t.division!==track.division||(t.clockOffset||0)!==(track.clockOffset||0))break;
  const u=event.step*6+(t.clockOffset||0),eps=1e-8;
  for(let off=Math.max(0,Math.ceil((u-eps)/period)*period-u);off<6-eps;off+=period){
   const time=event.time+off/6*event.duration,ordinal=Math.round((u+off)/period);
   if(ordinal<=initial||time<start||time>=end)continue;
   if(ordinal-initial>=track.cycle)return [...out];
   out.add(laneStep(t,event.step+off/6));
  }
 }return [...out];
}
function tapScoreSnapshot(track){return {steps:track.steps.slice(),accents:track.accents.slice(),noteMask:track.noteMask.slice(),noteDecay:Array.from({length:16},(_,j)=>stepNoteDecay(track,j)),voicePulse:Array.from({length:4},(_,j)=>voicePulseValue(track.voicePulse?.[j])),voicePulsePhase:Array.from({length:4},(_,j)=>voicePulsePhaseValue(track.voicePulsePhase?.[j],track.voicePulse?.[j])),cycle:track.cycle,phase:track.phase,division:track.division};}
// All-assigned mode retains the original overdub behavior. Explicit subsets
// accumulate independently of velocity, so repeated taps can build a chord.
function tapHit(previous,gain,mask,explicit=false,decay){
 if(!Number.isFinite(gain)||!noteMaskValue(mask))return previous;
 const chosen=Number.isFinite(decay)?noteDecayValue(decay):previous?.decay;
 return {gain:Math.max(previous?.gain||0,accentValue(gain)),mask:(previous?.mask||0)|(mask===15&&!explicit?0:mask),all:!!previous?.all||(mask===15&&!explicit),...(Number.isFinite(chosen)?{decay:chosen}:{})};
}
function mergeTapScore(track,taps){
 const result=tapScoreSnapshot(track);
 for(const [j,hit] of taps){
  const h=typeof hit==='number'?{gain:hit,mask:0,all:true}:hit;
  if(!Number.isInteger(j)||j<0||j>=result.cycle||!h||!Number.isFinite(h.gain)||(!noteMaskValue(h.mask)&&!h.all))continue;
  const existing=noteMaskValue(result.noteMask[j]);
  result.steps[j]=true;result.accents[j]=accentValue(h.gain);
  result.noteMask[j]=(existing||(h.all?15:0))|noteMaskValue(h.mask);
  if(Number.isFinite(h.decay))result.noteDecay[j]=noteDecayValue(h.decay);
 }return result;
}
// Intersection of a sampled pointer segment with a visible score cell. Return
// a midpoint inside the cell for DOM hit-testing, or null for a miss.
function brushIntersection(a,b,r){
 if(!(r.right>r.left&&r.bottom>r.top))return null;
 let lo=0,hi=1;
 for(const [k,min,max] of [['x',r.left,r.right],['y',r.top,r.bottom]]){
  const d=b[k]-a[k];if(!d){if(a[k]<min||a[k]>=max)return null;continue}
  const x=(min-a[k])/d,y=(max-a[k])/d;lo=Math.max(lo,Math.min(x,y));hi=Math.min(hi,Math.max(x,y));if(lo>=hi)return null;
 }
 const t=(lo+hi)/2;return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
}
// Score edits are reversible transactions, independent of mixer and audio state.
// Track identity and clock geometry prevent restoring a stale scene or cycle.
function createScoreHistory(limit=24){
 const past=[],future=[];
 const fields=['steps','accents','panMotion','noteMask','noteDecay','voicePulse','voicePulsePhase'];
 const snap=t=>Object.fromEntries(fields.filter(k=>Array.isArray(t[k])).map(k=>[k,t[k].slice()]));
 const same=(a,b)=>fields.every(k=>a[k]===undefined?b[k]===undefined:Array.isArray(b[k])&&a[k].length===b[k].length&&a[k].every((v,i)=>v===b[k][i]));
 const clock=t=>[t.cycle,t.phase,t.division];
 const sameClock=(t,c)=>clock(t).every((v,i)=>v===c[i]);
 const valid=(entry,state,side)=>!!entry&&entry.state===state&&entry.lanes.every(l=>state.tracks[l.id]===l.track&&sameClock(l.track,l.clock)&&same(l[side],snap(l.track)));
 function clear(){past.length=future.length=0}
 function begin(state){return {state,lanes:state.tracks.map((track,id)=>({id,track,clock:clock(track),before:snap(track)}))}}
 function commit(tx,state,label='Score edit'){
  if(!tx||tx.state!==state||!tx.lanes.every(l=>state.tracks[l.id]===l.track&&sameClock(l.track,l.clock)))return false;
  const lanes=tx.lanes.map(l=>({...l,after:snap(l.track)})).filter(l=>!same(l.before,l.after));
  if(!lanes.length)return false;
  // Validate previous history against the pre-edit view, not the new values.
  const prev=past.at(-1);
  if(prev&&(prev.state!==state||!prev.lanes.every(l=>{const t=tx.lanes[l.id];return t.track===l.track&&sameClock(t.track,l.clock)&&same(l.after,t.before)})))past.length=0;
  future.length=0;past.push({state,lanes,label});if(past.length>limit)past.shift();return true;
 }
 function move(state,from,to,side,next){const entry=from.at(-1);if(!valid(entry,state,side))return null;
  for(const l of entry.lanes)for(const k of fields)if(l[next][k]!==undefined)l.track[k]=l[next][k].slice();
  from.pop();to.push(entry);return {label:entry.label,lanes:entry.lanes.map(l=>l.id)};
 }
 return {begin,commit,clear,canUndo:(state,label)=>valid(past.at(-1),state,'after')&&(label===undefined||past.at(-1).label===label),canRedo:state=>valid(future.at(-1),state,'before'),undo:state=>move(state,past,future,'after','before'),redo:state=>move(state,future,past,'before','after')};
}
// A native voice stroke chooses a single paint polarity at its first cell.
// Direct keyboard/click toggles still use the original note-N brush.
function scoreStrokeMode(track,j,mode){
 if(mode==='auto')return track.steps[j]?'off':'on';
 const match=/^note-([1-4])$/.exec(mode);
 if(!match)return mode;
 if(!Array.isArray(track.noteMask))return null;
 const bit=1<<(Number(match[1])-1);
 return 'note-'+((noteMaskValue(track.noteMask[j])&bit)?'remove-':'add-')+match[1];
}
function brushStep(track,j,mode){if(!Number.isInteger(j)||j<0||j>=16)return;if(mode.startsWith('decay-')){if(!track.noteMask)return;const d={'decay-short':.5,'decay-natural':1,'decay-long':1.5}[mode];if(d===undefined)return;track.noteDecay??=Array(16).fill(1);track.noteDecay[j]=d;return}if(mode.startsWith('note-')){if(!track.noteMask)return;const paint=/^note-(add|remove)-([1-4])$/.exec(mode);if(paint){const bit=1<<(Number(paint[2])-1),mask=noteMaskValue(track.noteMask[j]);track.noteMask[j]=paint[1]==='add'?mask|bit:mask&~bit;return}const slot=Number(mode.slice(5));if(mode==='note-clear')track.noteMask[j]=0;else if(Number.isInteger(slot)&&slot>=1&&slot<=4)track.noteMask[j]=noteMaskValue(track.noteMask[j])^(1<<(slot-1));return}const motion={'pan-left':-.65,'pan-base':0,'pan-right':.65}[mode];if(typeof motion==='number'){if(!track.panMotion)track.panMotion=Array(16).fill(0);track.panMotion[j]=motion;return}const gain={soft:.35,medium:.65,full:1}[mode];if(typeof gain==='number'){if(!track.accents)track.accents=Array(16).fill(1);track.accents[j]=gain;track.steps[j]=true}else track.steps[j]=mode==='auto'?!track.steps[j]:mode==='on'}
// Cyclic accent permutation across enabled hits only, independent of all other score data.
// Change dynamics only at enabled hits; never open a gate or alter note articulation.
function editHitAccents(track,kind,random=Math.random){
 const result=track.accents.slice(),n=clamp(Math.round(track.cycle),1,16);
 if(!['fill','clear','invert','random'].includes(kind))return result;
 for(let j=0;j<n;j++)if(track.steps[j]){
  result[j]=kind==='fill'?1:kind==='clear'?.35:kind==='invert'?accentValue(1.35-stepAccent(track,j)):[.35,.65,1][Math.min(2,Math.floor(random()*3))];
 }
 return result;
}
function rotateHitAccents(track,direction){
 const result=track.accents.slice(),n=clamp(Math.round(track.cycle),1,16),hits=[];
 for(let j=0;j<n;j++)if(track.steps[j])hits.push(j);
 if(hits.length<2||!['left','right','reverse'].includes(direction))return result;
 const shift=direction==='right'?-1:1;
 hits.forEach((j,i)=>{result[j]=track.accents[hits[direction==='reverse'?hits.length-1-i:(i+shift+hits.length)%hits.length]]});
 return result;
}
function transformAccents(track,kind){const n=clamp(Math.round(track.cycle),1,16);return Array.from({length:16},(_,i)=>stepAccent(track,i>=n?i:kind==='reverse'?n-1-i:kind==='left'?(i+1)%n:kind==='right'?(i+n-1)%n:i))}
function gate(param,value,time){param.cancelScheduledValues(time);param.setTargetAtTime(value,time,.009)}
// Unity below the knee, symmetric smooth overload protection above it.
// This bounds digital samples, not reconstruction/true peaks. No auto makeup.
const ceilingStart=.8,ceilingPeak=.94;
function safetySample(x){const a=Math.abs(x);if(a<=ceilingStart)return x;const t=clamp((a-ceilingStart)/(1-ceilingStart),0,1);return Math.sign(x)*(ceilingStart+(ceilingPeak-ceilingStart)*(1-(1-t)**((1-ceilingStart)/(ceilingPeak-ceilingStart))))}
function safetyCurve(size=8193){const curve=new Float32Array(size);for(let i=0;i<size;i++)curve[i]=safetySample(i/(size-1)*2-1);return curve}
// The channel fader is squared in setMix, so a dB step uses 40 log10(fader).
function balanceStep(volume,db){
 if(!Number.isFinite(volume)||volume<=0||volume>1||!Number.isFinite(db))return null;
 const next=Math.max(.01,Math.min(1,Math.round(volume*10**(db/40)*100)/100));
 return next===volume||(db<0&&next>=volume)||(db>0&&next<=volume)||db===0?null:next;
}
function balanceUndoValid(receipt,tracks){return !!receipt&&receipt.tracks===tracks&&tracks[receipt.id]===receipt.track&&tracks.every((t,i)=>t.volume===receipt.volumes[i]);}
function amplitudeDb(x){return x>0?Math.max(-90,20*Math.log10(x)):-90}
// Manual headroom check: estimate a lower fader from observed pre-compressor samples.
// Never boost, mute, or change the fader automatically. This is not a true-peak measurement.
function headroomTrim(master,peak,targetDb=-6){
 if(!Number.isFinite(master)||master<=0||master>1||!Number.isFinite(peak)||peak<=0||!Number.isFinite(targetDb)||targetDb>=0)return null;
 const target=10**(targetDb/20);if(peak<=target)return master;
 const next=Math.floor((master*target/peak+1e-10)*100)/100;
 return next>=.01?Math.min(master,next):null;
}
function createHeadroomCheck(){
 let capture=null,result=null;
 return {
  get active(){return !!capture},get result(){return result},
  start(now,master){capture={start:now,last:now,master,peak:0,count:0};result=null},
  clear(){capture=null;result=null},
  sample(now,master,peak,valid){
   if(!capture)return null;const c=capture;
   if(!valid||master!==c.master||!Number.isFinite(peak)||peak<0||now<c.last||now-c.last>250){capture=null;return {status:'interrupted'}}
   c.peak=Math.max(c.peak,peak);c.count++;c.last=now;
   if(now-c.start<3000)return {status:'measuring',progress:Math.min(1,(now-c.start)/3000)};
   capture=null;if(c.count<12)return {status:'interrupted'};
   result={status:'ready',peak:c.peak,master:c.master,trim:headroomTrim(c.master,c.peak),expires:now+15000};return result;
  },
  suggestion(now,master,valid){return result&&valid&&now<=result.expires&&master===result.master&&result.trim!==null&&result.trim<master?result.trim:null}
 };
}
function createEngine(AudioCtor,{onChannel=()=>{},createFX=null,onFXStatus=()=>{}}={}){
 let ctx=null,master=null,masterMeter=null,recordDest=null,compressorInput=null,compressor=null,outputSafety=null,stereoMeters=[],inputTap=null,performanceFilter=null,performanceValue=0,fx=null,fxConfig=defaultFX(),tempo=92;
 const channels=new Map(),mixAutomation=new WeakMap(),trackMixHistory=new Map();
 function ensure(){if(ctx)return ctx;if(!AudioCtor)throw Error('Web Audio is not available in this browser');ctx=new AudioCtor({latencyHint:'interactive'});master=ctx.createGain();master.gain.value=0;compressorInput=ctx.createGain();compressorInput.gain.value=1;compressor=ctx.createDynamicsCompressor();compressorInput.connect(compressor);compressor.threshold.value=-14;compressor.knee.value=18;compressor.ratio.value=8;compressor.attack.value=.007;compressor.release.value=.24;masterMeter=ctx.createAnalyser();masterMeter.fftSize=256;masterMeter.smoothingTimeConstant=.72;if(typeof ctx.createBiquadFilter==='function'){
  const dry=ctx.createGain(),wet=ctx.createGain(),high=ctx.createBiquadFilter(),low=ctx.createBiquadFilter();
  high.type='highpass';low.type='lowpass';high.Q.value=low.Q.value=.55;
  const spec=filterSpec(performanceValue,ctx.sampleRate);high.frequency.value=spec.high;low.frequency.value=spec.low;dry.gain.value=1-spec.wet;wet.gain.value=spec.wet;
  master.connect(dry).connect(compressorInput);master.connect(high).connect(low).connect(wet).connect(compressorInput);performanceFilter={dry,wet,high,low};
 }else master.connect(compressorInput);
 // Both speakers and recorder share exactly the same post-compressor protection.
 outputSafety=ctx.createWaveShaper();outputSafety.curve=safetyCurve();outputSafety.oversample='none';compressor.connect(outputSafety).connect(masterMeter).connect(ctx.destination);
 if(ctx.createMediaStreamDestination){recordDest=ctx.createMediaStreamDestination();masterMeter.connect(recordDest)}
 // The old mono analyser remains for scope art; use separate L/R taps for peaks.
 const splitter=ctx.createChannelSplitter(2);masterMeter.connect(splitter);for(let i=0;i<2;i++){const a=ctx.createAnalyser();a.fftSize=4096;a.smoothingTimeConstant=0;splitter.connect(a,i);stereoMeters.push({a,data:new Float32Array(a.fftSize)})}return ctx}
 function ensureFX(){if(!fx&&createFX){try{fx=createFX(ctx,master,onFXStatus);fx.configure(fxConfig,tempo)}catch(e){onFXStatus('FX unavailable · dry audio preserved');fx=null}}return fx}
 function smooth(param,v,tc){if(param._studioTarget===v)return;param._studioTarget=v;param.setTargetAtTime(v,ctx.currentTime,tc)}
 // Three native linear segments approximate a decelerating transition, without
 // exponential residue. Track the scheduled envelope analytically so interruption
 // is continuous even where cancelAndHoldAtTime is unavailable.
 const glidePoints=[[.25,.5],[.6,.85],[1,1]],linearPoints=[[1,1]];
 // A symmetric smoothstep approximation: eight finite native ramps, no JS timer.
 const easePoints=Array.from({length:8},(_,i)=>{const x=(i+1)/8;return [x,x*x*(3-2*x)]});
 const points=mode=>mode==='ease'?easePoints:mode===true?linearPoints:glidePoints;
 function mixAt(a,now){
  const elapsed=Math.max(0,now-a.start);
  if(!a.duration)return a.target+(a.from-a.target)*Math.exp(-elapsed/a.tc);
  const x=elapsed/a.duration;if(x>=1)return a.target;
  let px=0,py=0;for(const [ex,ey] of points(a.linear)){if(x<=ex)return a.from+(a.target-a.from)*(py+(ey-py)*(x-px)/(ex-px));px=ex;py=ey}return a.target
 }
 function smoothMix(param,target,tc,duration,linear=false){
  const previous=mixAutomation.get(param);if(previous?.target===target)return;
  const now=ctx.currentTime,from=previous?mixAt(previous,now):param.value;
  if(duration||previous?.duration){
   // Cancel an active ramp without deleting the segment leading into this instant.
   // cancelScheduledValues + setValueAtTime alone can flatten that segment back
   // to its previous breakpoint (audible discontinuity in rapid cue changes).
   const activeRamp=previous?.duration>0&&now>previous.start&&now<previous.start+previous.duration;
   if(activeRamp&&typeof param.cancelAndHoldAtTime==='function')param.cancelAndHoldAtTime(now);
   else{param.cancelScheduledValues(now);if(activeRamp)param.linearRampToValueAtTime(from,now)}
   param.setValueAtTime(from,now)
  }
  if(duration){for(const [x,y] of points(linear))param.linearRampToValueAtTime(y===1?target:from+(target-from)*y,now+x*duration)}
  else param.setTargetAtTime(target,now,tc);
  mixAutomation.set(param,{start:now,from,target,tc,duration,linear})
 }
 // Keep a logical envelope for an unopened track so a performer can bring a
 // voice into a cue already in progress. Do not restart or shorten its curve.
 function rememberMix(previous,target,tc,duration,linear,now,initial){
  if(previous?.target===target)return previous;
  const from=previous?mixAt(previous,now):initial;
  if(!duration&&!previous)return {start:now,from:target,target,tc,duration:0,linear:false};
  return {start:now,from,target,tc,duration,linear};
 }
 function joinMix(param,envelope){
  if(!envelope?.duration)return;
  const now=ctx.currentTime;
  if(now>=envelope.start+envelope.duration)return;
  param.cancelScheduledValues(now);param.setValueAtTime(mixAt(envelope,now),now);
  for(const [x,y] of points(envelope.linear)){
   const time=envelope.start+x*envelope.duration;
   if(time>now)param.linearRampToValueAtTime(y===1?envelope.target:envelope.from+(envelope.target-envelope.from)*y,time);
  }
  mixAutomation.set(param,envelope);
 }
 function trackNode(id,node){const ch=channels.get(id);if(!ch||!node||typeof node.disconnect!=='function')return node;
  if(typeof WeakRef==='function'){ch.nodes.push(new WeakRef(node));if(ch.nodes.length>4096)ch.nodes=ch.nodes.filter(x=>x.deref())}
  else {ch.nodes.push({deref:()=>node});const disconnect=node.disconnect.bind(node);try{node.disconnect=function(...args){const result=disconnect(...args);if(!args.length)ch.nodes=ch.nodes.filter(x=>x.deref()!==node);return result}}catch{}}
  return node
 }
 function channel(id){ensure();if(channels.has(id))return channels.get(id);const input=ctx.createGain(),trim=ctx.createGain(),fade=ctx.createGain(),seq=ctx.createGain(),pan=ctx.createStereoPanner(),meter=ctx.createAnalyser();trim.gain.value=.8*.8;fade.gain.value=0;seq.gain.value=1;pan.pan.value=0;meter.fftSize=256;meter.smoothingTimeConstant=.65;input.connect(trim).connect(fade).connect(seq).connect(pan).connect(meter).connect(master);const sends=[];const effects=ensureFX();if(effects)for(const u of effects.units){const send=ctx.createGain();send.gain.value=0;meter.connect(send).connect(u.input);sends.push(send)}const ch={input,trim,fade,seq,pan,meter,sends,nodes:[],facade:null,basePan:0,panSequenced:false};channels.set(id,ch);const history=trackMixHistory.get(id);if(history){joinMix(trim.gain,history[0]);sends.forEach((send,i)=>joinMix(send.gain,history[i+1]))}onChannel(id,ch);return ch}
 function facade(id){const ch=channel(id);if(ch.facade)return ch.facade;ch.facade=new Proxy(ctx,{get(target,key){if(key==='destination')return ch.input;if(key==='constructor')return AudioCtor;if(key==='close'||key==='suspend')return()=>Promise.resolve();const value=Reflect.get(target,key,target);if(typeof value!=='function')return value;if(typeof key==='string'&&key.startsWith('create'))return (...args)=>trackNode(id,value.apply(target,args));return value.bind(target)},set(target,key,value){return Reflect.set(target,key,value,target)}});return ch.facade}
 function setMix(tracks,glide=0,linear=false){
  if(!ctx)return;const any=tracks.some(x=>x.solo),now=ctx.currentTime;
  tracks.forEach((t,id)=>{if(!t)return;const ch=channels.get(id);let history=trackMixHistory.get(id);
   if(!history){history=[];trackMixHistory.set(id,history)}
   const trim=t.volume*t.volume;
   if(ch){smoothMix(ch.trim.gain,trim,.07,glide,linear);history[0]=mixAutomation.get(ch.trim.gain);
    smooth(ch.fade.gain,t.mute||(any&&!t.solo)?0:1,t.mute||(any&&!t.solo)?.22:.16);ch.basePan=t.pan;if(!ch.panSequenced)smooth(ch.pan.pan,t.pan,.065);
   }else history[0]=rememberMix(history[0],trim,.07,glide,linear,now,.8*.8);
   for(let i=0;i<3;i++){const target=(t.sends?.[i]||0)**1.5*.85,send=ch?.sends[i];
    if(send){smoothMix(send.gain,target,.09,glide,linear);history[i+1]=mixAutomation.get(send.gain)}
    else history[i+1]=rememberMix(history[i+1],target,.09,glide,linear,now,0);
   }
  })
 }
 function outputStats(){let peak=0;const peaks=stereoMeters.map(({a,data})=>{a.getFloatTimeDomainData(data);let p=0;for(let i=0;i<data.length;i++){const v=Math.abs(data[i]);if(v>p)p=v}peak=Math.max(peak,p);return p});return {peak,peaks,db:amplitudeDb(peak),reduction:Math.max(0,-(Number(compressor?.reduction)||0))}}
 // Passive stereo tap after the performance filter, at the exact compressor input.
 // Allocate only while the explicit check runs; leave the speaker and recorder paths untouched.
 function startInputMeter(){if(!ctx||inputTap)return !!inputTap;const splitter=ctx.createChannelSplitter(2),meters=[];
  try{for(let i=0;i<2;i++){const a=ctx.createAnalyser();a.fftSize=8192;a.smoothingTimeConstant=0;splitter.connect(a,i);meters.push({a,data:new Float32Array(a.fftSize)})}compressorInput.connect(splitter);inputTap={splitter,meters};return true}
  catch{try{splitter.disconnect()}catch{}return false}}
 function stopInputMeter(){if(!inputTap)return;const {splitter,meters}=inputTap;inputTap=null;try{compressorInput.disconnect(splitter)}catch{}try{splitter.disconnect()}catch{}for(const {a} of meters)try{a.disconnect()}catch{}}
 function inputPeaks(){if(!inputTap)return null;const peaks=[];for(const {a,data} of inputTap.meters){a.getFloatTimeDomainData(data);let peak=0;for(const v of data){if(!Number.isFinite(v))return null;peak=Math.max(peak,Math.abs(v))}peaks.push(peak)}return peaks}
 function inputPeak(){const peaks=inputPeaks();return peaks?Math.max(...peaks):null}
 function setMaster(v,muted){if(ctx)smooth(master.gain,muted?0:clamp(v,0,1)*.8,muted?.23:.12)}
 function setPerformanceFilter(value){performanceValue=filterSpec(value,ctx?.sampleRate).value;if(!ctx||!performanceFilter)return;const s=filterSpec(value,ctx.sampleRate),{dry,wet,high,low}=performanceFilter;smooth(high.frequency,s.high,.055);smooth(low.frequency,s.low,.055);smooth(dry.gain,1-s.wet,.055);smooth(wet.gain,s.wet,.055)}
 function setFX(config,bpm){fxConfig=config;tempo=bpm;if(fx)fx.configure(config,bpm)}
 function fadeChannel(id){let ch=channels.get(id);if(ch)smooth(ch.fade.gain,0,.18)}
 function fadeAll(){for(const id of channels.keys())fadeChannel(id);fx?.fade()}
 function clearEffects(){if(fx){fx.dispose();fx=null}if(channels.size)throw Error('Clear effects only after releasing channels');trackMixHistory.clear()}
 function destroy(id){const ch=channels.get(id);if(!ch)return;channels.delete(id);for(const ref of ch.nodes){let n=ref.deref();if(!n)continue;try{if(typeof n.stop==='function')n.stop()}catch{}try{if(n.port)n.port.close()}catch{}try{if('onaudioprocess'in n)n.onaudioprocess=null}catch{}try{n.disconnect()}catch{}}for(const n of [ch.input,ch.trim,ch.fade,ch.seq,ch.pan,ch.meter,...ch.sends])try{n.disconnect()}catch{}}
 function resetGates(){if(!ctx)return;for(const ch of channels.values()){ch.seq.gain.cancelScheduledValues(ctx.currentTime);ch.seq.gain.setTargetAtTime(1,ctx.currentTime,.012);if(ch.panSequenced){const p=ch.pan.pan;if(typeof p.cancelAndHoldAtTime==='function')p.cancelAndHoldAtTime(ctx.currentTime);else p.cancelScheduledValues(ctx.currentTime);ch.panSequenced=false;p._studioTarget=undefined;smooth(p,ch.basePan,.065)}}}
 function scheduleChannelPan(ch,track,step,when,duration,after=-Infinity){
  if(!ch.panSequenced&&!panMotionActive(track))return;
  ch.panSequenced=true;schedulePan(ch.pan.pan,track,step,when,duration,after);
 }
 function schedule(tracks,step,when,duration=0){if(!ctx)return;for(const[id,ch]of channels){scheduleGate(ch.seq.gain,tracks[id],step,when,duration);scheduleChannelPan(ch,tracks[id],step,when,duration)}}
 // A new instrument joins the current automation position and only future events.
 function joinPan(id,played,queued,now){const ch=channels.get(id);if(!ch)return;
  if(played){const t=played.tracks[id];if(panMotionActive(t)){ch.panSequenced=true;ch.pan.pan.setTargetAtTime(stepPan(t,gateTickAt(t,played,now)),now,.012);scheduleChannelPan(ch,t,played.step,played.time,played.duration,now)}}
  for(const e of queued)scheduleChannelPan(ch,e.tracks[id],e.step,e.time,e.duration,now);
 }
 function worklet(id,name,options,NativeWorklet){if(!NativeWorklet)throw Error('AudioWorklet unavailable');ensure();return trackNode(id,new NativeWorklet(ctx,name,options))}
 return {ensure,facade,worklet,channel,channels,destroy,setMix,setMaster,outputStats,startInputMeter,stopInputMeter,inputPeak,inputPeaks,setPerformanceFilter,setFX,fadeChannel,fadeAll,clearEffects,resetGates,schedule,joinPan,get performanceFilterValue(){return performanceValue},get fxMeters(){return fx?.meters||[]},get context(){return ctx},get analyser(){return masterMeter},get recorder(){return recordDest}};
}
// Bounded, opt-in scheduler diagnostics. No samples or audio content stored.
// The shared audio clock supplies elapsed callback time, including browser
// scheduling jitter. Learn a small reserve from recent ordinary stalls; do not
// extrapolate a background-tab suspension into a huge scheduling horizon.
function createClockLookahead(){
 let previous=null,reserve=.12;
 return {reset(){previous=null;reserve=.12},update(now){
  if(!Number.isFinite(now))return reserve;
  if(previous!==null){const gap=now-previous;
   if(gap<0||gap>.25)reserve=.12;
   else if(gap>0)reserve=Math.max(.12,reserve-gap*.008,Math.min(.2,gap+.04));
  }
  previous=now;return reserve;
 }};
}
function createClockProfile(){
 const edges=[.25,.5,1,2,4,8,16,25,40,60,100,200,500];
 const names=['callback','timerGap','deadlineLead','lookahead','recoveryLate','recall','gate','prepare','orbital','suture','faultline','residue'];
 const fresh=()=>Object.fromEntries(names.map(k=>[k,{count:0,sum:0,min:Infinity,max:-Infinity,bins:Array(edges.length+1).fill(0)}]));
 let active=false,stats=fresh(),previous=null;
 function add(key,value){if(!active||!Number.isFinite(value)||!Object.hasOwn(stats,key))return;const x=stats[key];x.count++;x.sum+=value;x.min=Math.min(x.min,value);x.max=Math.max(x.max,value);let j=0;while(j<edges.length&&value>edges[j])j++;x.bins[j]++}
 function begin(now,lead){if(previous!==null)add('timerGap',now-previous);previous=now;add('deadlineLead',lead)}
 function read(){return Object.fromEntries(names.map(k=>{const x=stats[k];return [k,{count:x.count,mean:x.count?x.sum/x.count:null,min:x.count?x.min:null,max:x.count?x.max:null,bins:x.bins.slice()}]}))}
 return {get enabled(){return active},start(){stats=fresh();previous=null;active=true},stop(){active=false;previous=null;return this.snapshot()},add,begin,snapshot(){return {active,upperBoundsMs:edges.slice(),metrics:read()}}};
}
return{createClockLookahead,voicePulseValue,voicePulsePhaseValue,createClockProfile,carryVoiceRhythms,createScoreHistory,tapHoldSteps,tapLaneStep,tapScoreSnapshot,tapHit,mergeTapScore,createTapProfile,arrangementSize,arrangementMaxSize,resizeArrangement,cueHarmony,cueGlideDuration,cueMixGlide,arrangement,createArrangementHistory,moveCue,duplicateCue,previewCue,arrangementPreflight,createArrangement,createRecallQueue,morphVariation,euclidVoice,euclid,rotateCycle,transformCycle,filterSpec,bankSize,variation,variationBank,applyVariation,sceneFormats,sceneLimit,sessionScenes,recoveryScene,transportPreferences,names,short,colors,defaultTracks,defaultFX,sanitize,mixValue,nextBeat,clockRates,clockDivision,clockLabel,createLaneClock,gateOffsets,gateTickAt,gateTimeConstant,scheduleGate,laneStep,chanceValue,chancePass,stepGain,stepAccent,stepPanMotion,panMotionActive,stepPan,schedulePan,transformPanMotion,noteMaskValue,transformNoteMask,rotateHitVoices,rotateVoiceRhythm,editVoiceRhythm,editHitDecay,rotateHitDecay,noteDecayValue,stepNoteDecay,transformNoteDecay,noteEvents,brushIntersection,scoreStrokeMode,brushStep,transformAccents,rotateHitAccents,editHitAccents,safetySample,safetyCurve,amplitudeDb,balanceStep,balanceUndoValid,headroomTrim,createHeadroomCheck,createEngine};
});
