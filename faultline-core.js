(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.Faultline=api})(typeof globalThis==='undefined'?this:globalThis,function(){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const voices=[
 {name:'Sub',kind:'Membrane',color:'#e4b79c',density:4,rotation:0,decay:.64,tone:.28,level:.78},
 {name:'Edge',kind:'Fractured metal',color:'#c6d6a5',density:3,rotation:4,decay:.27,tone:.54,level:.58},
 {name:'Dust',kind:'Grain / noise',color:'#b8b2df',density:7,rotation:2,decay:.18,tone:.72,level:.5},
 {name:'Wire',kind:'Resonant impulse',color:'#a9cacf',density:5,rotation:6,decay:.40,tone:.65,level:.48}
];
function euclidean(pulses,rotation=0,n=16){pulses=clamp(Math.round(pulses),0,n);return Array.from({length:n},(_,i)=>{let j=(i-rotation+n*4)%n;return pulses>0&&((j*pulses)%n)<pulses})}
function newLane(v,i){let cells=euclidean(v.density,v.rotation).map((on,j)=>({on,vel:j%4===0?.97:.7,chance:1,ratchet:1}));if(i===2){cells[10].on=true;cells[10].ratchet=2;cells[10].chance=.65}return {...v,cells}}
function fresh(){return voices.map(newLane)}
function clean(raw){const standard=fresh();return standard.map((lane,i)=>{const a=raw?.[i];if(!a)return lane;for(const k of ['decay','tone','level'])lane[k]=clamp(Number.isFinite(+a[k])?+a[k]:lane[k],0,1);lane.density=clamp(Math.round(Number.isFinite(+a.density)?+a.density:lane.density),0,16);lane.rotation=clamp(Math.round(Number.isFinite(+a.rotation)?+a.rotation:lane.rotation),0,15);if(Array.isArray(a.cells)&&a.cells.length===16)lane.cells=a.cells.map(c=>({on:!!c?.on,vel:clamp(Number.isFinite(+c?.vel)?+c.vel:.7,.05,1),chance:clamp(Number.isFinite(+c?.chance)?+c.chance:1,0,1),ratchet:clamp(Math.round(Number.isFinite(+c?.ratchet)?+c.ratchet:1),1,4)}));return lane})}
function mutate(lane,amount,rng=Math.random){const a=clamp(amount,0,1);if(a===0)return;const row=lane.cells;const shift=rng()<a*.5?(rng()<.5?1:15):0;if(shift)lane.cells=row.map((_,j)=>({...row[(j+shift)%16]}));let c=lane.cells[Math.floor(rng()*16)];if(rng()<a*.65)c.on=!c.on;if(rng()<a){c.ratchet=rng()<.45?2:1+(rng()>.7?2:0);c.chance=.5+rng()*.5;c.vel=.48+rng()*.52}if(lane.cells.every(x=>!x.on))lane.cells[Math.floor(rng()*16)].on=true}
function events(lanes,step,when,bpm,swing=0,scatter=0,rng=Math.random){const dur=60/clamp(bpm,8,360)/4,offset=(step%2)*clamp(swing,0,.7)*dur*.5;const out=[];lanes.forEach((lane,i)=>{const c=lane.cells[step%16];if(!c?.on||rng()>=c.chance)return;let r=c.ratchet;if(scatter>0&&rng()<scatter*.22)r=Math.min(4,r+1);for(let n=0;n<r;n++)out.push({lane:i,time:when+offset+n*(dur-offset)*.78/r,velocity:c.vel*(n?Math.pow(.72,n):1),tone:lane.tone,decay:lane.decay,level:lane.level})});return out}
// Separate local tempo from the host transport. Follow is the legacy default.
function createClock(){
 let local=92,host=92,active=false,mode='follow';
 const tempo=(v,f)=>v==null||v===''||!Number.isFinite(Number(v))?f:clamp(Number(v),8,360);
 const synced=()=>active&&mode==='follow';
 function change(fn){const before=synced();fn();return before!==synced()}
 return {get local(){return local},get host(){return host},get mode(){return mode},get synced(){return synced()},get bpm(){return synced()?host:local},
  setLocal(v){local=tempo(v,local)},setHost(on,v){return change(()=>{active=!!on;host=tempo(v,host)})},
  setMode(v){return change(()=>{mode=v==='free'?'free':'follow'})},
  restore(v){return change(()=>{local=tempo(v?.bpm,92);mode=v?.clockMode==='free'?'free':'follow'})},
  serialize(){return {bpm:local,clockMode:mode}}};
}
// Only pending rhythmic hits are canceled; sounding tails and manual hits survive.
function createHitRegistry(){const pending=new Set();return {add(hit){pending.add(hit)},remove(hit){pending.delete(hit)},cancelFuture(now){let count=0;for(const h of pending){if(h.pattern&&h.time>now){pending.delete(h);h.cancel();count++}}return count},get size(){return pending.size}}}
return {voices,euclidean,fresh,clean,mutate,events,clamp,createClock,createHitRegistry};
});
