(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.StudioCore=api})(typeof globalThis==='undefined'?this:globalThis,function(){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,f)=>Number.isFinite(Number(v))?Number(v):f;
const names=['Palimpsest','Orbital Tissue','Suture','Strata','Archipelago','Trace','Confluence','Morphology','Faultline','Residue'];
const short=['Score','Clocks','Threads','Memory','Islands','Gestures','Counterpoint','Morphing','Rhythm','Impulse'];
const colors=['#e6c8a9','#d9c46f','#efab97','#bfa9db','#8acbc8','#d7abc7','#9fbde5','#e8dcb9','#f4bd92','#b4c7cd'];
const defaultFX=()=>[{level:.76,character:.58},{level:.73,character:.48},{level:.71,character:.38}];
const defaultTracks=()=>names.map((name,i)=>({name,kind:short[i],color:colors[i],volume:.8,pan:0,mute:false,solo:false,sends:[0,0,0],steps:Array(16).fill(true),cycle:16,phase:0}));
function sanitize(raw){let result=defaultTracks(),fx=defaultFX();if(!raw||!Array.isArray(raw.tracks))return {bpm:92,master:.78,tracks:result,fx};result.forEach((v,i)=>{const a=raw.tracks[i];if(!a)return;v.volume=clamp(finite(a.volume,.8),0,1);v.pan=clamp(finite(a.pan,0),-1,1);v.mute=!!a.mute;v.solo=!!a.solo;if(Array.isArray(a.sends))v.sends=v.sends.map((_,j)=>clamp(finite(a.sends[j],0),0,1));if(Array.isArray(a.steps)&&a.steps.length===16)v.steps=a.steps.map(Boolean);v.cycle=clamp(Math.round(finite(a.cycle,16)),1,16);v.phase=clamp(Math.round(finite(a.phase,0)),0,v.cycle-1)});if(Array.isArray(raw.fx))fx.forEach((f,i)=>{f.level=clamp(finite(raw.fx[i]?.level,f.level),0,1);f.character=clamp(finite(raw.fx[i]?.character,f.character),0,1)});return{bpm:clamp(Math.round(finite(raw.bpm,92)),8,360),master:clamp(finite(raw.master,.78),0,1),tracks:result,fx}}
const sceneFormats=['palimpsest-1','orbital-tissue-02','suture-1','strata-1','archipelago-1','archipelago-1','archipelago-1','Morphology08','IntInt Faultline','residue-1'];
const sceneLimit=128*1024*1024;
function sessionScenes(raw){
 if(raw?.format!=='IntInt studio session'||![7,8].includes(raw.version)||!Array.isArray(raw.tracks)||raw.tracks.length!==(raw.version===7?9:10)||!Array.isArray(raw.scenes)||raw.scenes.length!==raw.tracks.length)throw Error('Unsupported or invalid studio session');
 const scenes=raw.scenes.map((entry,i)=>{if(entry===null)return null;if(!entry||entry.module!==i+1||!entry.data||entry.data.format!==sceneFormats[i]||typeof entry.data!=='object')throw Error('Invalid scene for '+names[i]);return entry});
 return scenes.length===9?[...scenes,null]:scenes;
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
const arrangementSize=8;
// Optional explicit per-cue harmony; legacy cues do not change linked harmony.
const harmonyQualities=['Major','Minor','Sus 2','Sus 4','Major 7','Minor 7','Dominant 7','Half diminished','Diminished 7','Augmented','Major 9','Minor 9','Dominant 9','Add 9','6','Minor 6','11','13','Quartal'];
function cueHarmony(h){
 if(h==null)return null;
 const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
 if(typeof h.enabled!=='boolean'||!int(h.root,0,11)||!harmonyQualities.includes(h.quality)||!['Close','Open','Drop 2'].includes(h.voicing)||!int(h.inversion,0,5)||!int(h.shift,-24,24))throw Error('Invalid cue harmony');
 return {enabled:h.enabled,root:h.root,quality:h.quality,voicing:h.voicing,inversion:h.inversion,shift:h.shift};
}
function arrangement(raw){
 if(raw==null)return {loop:true,cues:Array(arrangementSize).fill(null)};
 if(typeof raw.loop!=='boolean'||!Array.isArray(raw.cues)||raw.cues.length!==arrangementSize)throw Error('Invalid arrangement');
 return {loop:raw.loop,cues:raw.cues.map(c=>{if(c===null)return null;if(!c||!Number.isInteger(c.variation)||c.variation<0||c.variation>=bankSize||![1,2,4,8,16].includes(c.bars))throw Error('Invalid arrangement cue');const harmony=cueHarmony(c.harmony);return {variation:c.variation,bars:c.bars,...(harmony?{harmony}:{})}})};
}
function createArrangement(){
 let cues=[],cursor=0,next=0,active=false,current=null,cycle=false,complete=false;
 return {
  get active(){return active},get current(){return current},get nextStep(){return next},get complete(){return complete},
  start(plan,bank,step){const p=arrangement(plan);cues=p.cues.flatMap((c,slot)=>c&&bank[c.variation]?[{slot,index:c.variation,bars:c.bars,harmony:cueHarmony(c.harmony),snapshot:variation(bank[c.variation])}]:[]);if(!cues.length)return false;
   cycle=p.loop;cursor=0;current=null;complete=false;active=true;next=Math.ceil(Math.max(0,step)/16)*16;return true},
  stop(){active=false;complete=false;current=null;cues=[]},
  advance(step){if(!active||step%16!==0||step<next)return null;if(cursor===cues.length){if(!cycle){active=false;complete=true;return null}cursor=0}
   const cue=cues[cursor++];current={...cue,startStep:step,endStep:step+cue.bars*16};next=current.endStep;return current}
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
function rotateCycle(track){const n=track.cycle;return track.steps.map((v,i)=>i>=n?v:track.steps[(i+n-1)%n])}
function filterSpec(value,sampleRate=48000){const v=clamp(finite(value,0),-1,1),a=Math.abs(v),nyq=sampleRate*.47;return {low:v<0?Math.min(nyq,18000*Math.pow(125/18000,a)):Math.min(nyq,20000),high:v>0?24*Math.pow(4600/24,a):18,wet:Math.min(1,a*9),value:v}}
function mixValue(track,anySolo){return track.mute||(anySolo&&!track.solo)?0:track.volume*track.volume}
function nextBeat(t,bpm){return t+60/clamp(bpm,8,360)/4}
function laneStep(track,tick){const length=clamp(Math.round(finite(track.cycle,16)),1,16),phase=clamp(Math.round(finite(track.phase,0)),0,length-1);return ((tick+phase)%length+length)%length}
function stepGain(track,step){return track.steps[laneStep(track,step)]?1:0}
function gate(param,value,time){param.cancelScheduledValues(time);param.setTargetAtTime(value,time,.009)}
// Unity below the knee, symmetric smooth overload protection above it.
// This bounds digital samples, not reconstruction/true peaks. No auto makeup.
const ceilingStart=.8,ceilingPeak=.94;
function safetySample(x){const a=Math.abs(x);if(a<=ceilingStart)return x;const t=clamp((a-ceilingStart)/(1-ceilingStart),0,1);return Math.sign(x)*(ceilingStart+(ceilingPeak-ceilingStart)*(1-(1-t)**((1-ceilingStart)/(ceilingPeak-ceilingStart))))}
function safetyCurve(size=8193){const curve=new Float32Array(size);for(let i=0;i<size;i++)curve[i]=safetySample(i/(size-1)*2-1);return curve}
function amplitudeDb(x){return x>0?Math.max(-90,20*Math.log10(x)):-90}
// Manual headroom check: estimate a lower fader from observed pre-filter samples.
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
 let ctx=null,master=null,masterMeter=null,recordDest=null,compressor=null,outputSafety=null,stereoMeters=[],inputTap=null,performanceFilter=null,performanceValue=0,fx=null,fxConfig=defaultFX(),tempo=92;
 const channels=new Map();
 function ensure(){if(ctx)return ctx;if(!AudioCtor)throw Error('Web Audio is not available in this browser');ctx=new AudioCtor({latencyHint:'interactive'});master=ctx.createGain();master.gain.value=0;compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-14;compressor.knee.value=18;compressor.ratio.value=8;compressor.attack.value=.007;compressor.release.value=.24;masterMeter=ctx.createAnalyser();masterMeter.fftSize=256;masterMeter.smoothingTimeConstant=.72;if(typeof ctx.createBiquadFilter==='function'){
  const dry=ctx.createGain(),wet=ctx.createGain(),high=ctx.createBiquadFilter(),low=ctx.createBiquadFilter();
  high.type='highpass';low.type='lowpass';high.Q.value=low.Q.value=.55;
  const spec=filterSpec(performanceValue,ctx.sampleRate);high.frequency.value=spec.high;low.frequency.value=spec.low;dry.gain.value=1-spec.wet;wet.gain.value=spec.wet;
  master.connect(dry).connect(compressor);master.connect(high).connect(low).connect(wet).connect(compressor);performanceFilter={dry,wet,high,low};
 }else master.connect(compressor);
 // Both speakers and recorder share exactly the same post-compressor protection.
 outputSafety=ctx.createWaveShaper();outputSafety.curve=safetyCurve();outputSafety.oversample='none';compressor.connect(outputSafety).connect(masterMeter).connect(ctx.destination);
 if(ctx.createMediaStreamDestination){recordDest=ctx.createMediaStreamDestination();masterMeter.connect(recordDest)}
 // The old mono analyser remains for scope art; use separate L/R taps for peaks.
 const splitter=ctx.createChannelSplitter(2);masterMeter.connect(splitter);for(let i=0;i<2;i++){const a=ctx.createAnalyser();a.fftSize=4096;a.smoothingTimeConstant=0;splitter.connect(a,i);stereoMeters.push({a,data:new Float32Array(a.fftSize)})}return ctx}
 function ensureFX(){if(!fx&&createFX){try{fx=createFX(ctx,master,onFXStatus);fx.configure(fxConfig,tempo)}catch(e){onFXStatus('FX unavailable · dry audio preserved');fx=null}}return fx}
 function smooth(param,v,tc){if(param._studioTarget===v)return;param._studioTarget=v;param.setTargetAtTime(v,ctx.currentTime,tc)}
 function trackNode(id,node){const ch=channels.get(id);if(!ch||!node||typeof node.disconnect!=='function')return node;
  if(typeof WeakRef==='function'){ch.nodes.push(new WeakRef(node));if(ch.nodes.length>4096)ch.nodes=ch.nodes.filter(x=>x.deref())}
  else {ch.nodes.push({deref:()=>node});const disconnect=node.disconnect.bind(node);try{node.disconnect=function(...args){const result=disconnect(...args);if(!args.length)ch.nodes=ch.nodes.filter(x=>x.deref()!==node);return result}}catch{}}
  return node
 }
 function channel(id){ensure();if(channels.has(id))return channels.get(id);const input=ctx.createGain(),trim=ctx.createGain(),fade=ctx.createGain(),seq=ctx.createGain(),pan=ctx.createStereoPanner(),meter=ctx.createAnalyser();trim.gain.value=.8*.8;fade.gain.value=0;seq.gain.value=1;pan.pan.value=0;meter.fftSize=256;meter.smoothingTimeConstant=.65;input.connect(trim).connect(fade).connect(seq).connect(pan).connect(meter).connect(master);const sends=[];const effects=ensureFX();if(effects)for(const u of effects.units){const send=ctx.createGain();send.gain.value=0;meter.connect(send).connect(u.input);sends.push(send)}const ch={input,trim,fade,seq,pan,meter,sends,nodes:[],facade:null};channels.set(id,ch);onChannel(id,ch);return ch}
 function facade(id){const ch=channel(id);if(ch.facade)return ch.facade;ch.facade=new Proxy(ctx,{get(target,key){if(key==='destination')return ch.input;if(key==='constructor')return AudioCtor;if(key==='close'||key==='suspend')return()=>Promise.resolve();const value=Reflect.get(target,key,target);if(typeof value!=='function')return value;if(typeof key==='string'&&key.startsWith('create'))return (...args)=>trackNode(id,value.apply(target,args));return value.bind(target)},set(target,key,value){return Reflect.set(target,key,value,target)}});return ch.facade}
 function setMix(tracks){if(!ctx)return;let any=tracks.some(x=>x.solo);for(const[id,ch]of channels){const t=tracks[id];if(!t)continue;smooth(ch.trim.gain,t.volume*t.volume,.07);smooth(ch.fade.gain,t.mute||(any&&!t.solo)?0:1,t.mute||(any&&!t.solo)?.22:.16);smooth(ch.pan.pan,t.pan,.065);ch.sends.forEach((send,i)=>smooth(send.gain,(t.sends?.[i]||0)**1.5*.85,.09))}}
 function outputStats(){let peak=0;const peaks=stereoMeters.map(({a,data})=>{a.getFloatTimeDomainData(data);let p=0;for(let i=0;i<data.length;i++){const v=Math.abs(data[i]);if(v>p)p=v}peak=Math.max(peak,p);return p});return {peak,peaks,db:amplitudeDb(peak),reduction:Math.max(0,-(Number(compressor?.reduction)||0))}}
 // Passive stereo tap after the master fader, before the performance filter and compressor.
 // Allocate only while the explicit check runs; leave the speaker and recorder paths untouched.
 function startInputMeter(){if(!ctx||inputTap)return !!inputTap;const splitter=ctx.createChannelSplitter(2),meters=[];
  try{for(let i=0;i<2;i++){const a=ctx.createAnalyser();a.fftSize=8192;a.smoothingTimeConstant=0;splitter.connect(a,i);meters.push({a,data:new Float32Array(a.fftSize)})}master.connect(splitter);inputTap={splitter,meters};return true}
  catch{try{splitter.disconnect()}catch{}return false}}
 function stopInputMeter(){if(!inputTap)return;const {splitter,meters}=inputTap;inputTap=null;try{master.disconnect(splitter)}catch{}try{splitter.disconnect()}catch{}for(const {a} of meters)try{a.disconnect()}catch{}}
 function inputPeak(){if(!inputTap)return null;let peak=0;for(const {a,data} of inputTap.meters){a.getFloatTimeDomainData(data);for(const v of data){if(!Number.isFinite(v))return null;peak=Math.max(peak,Math.abs(v))}}return peak}
 function setMaster(v,muted){if(ctx)smooth(master.gain,muted?0:clamp(v,0,1)*.8,muted?.23:.12)}
 function setPerformanceFilter(value){performanceValue=filterSpec(value,ctx?.sampleRate).value;if(!ctx||!performanceFilter)return;const s=filterSpec(value,ctx.sampleRate),{dry,wet,high,low}=performanceFilter;smooth(high.frequency,s.high,.055);smooth(low.frequency,s.low,.055);smooth(dry.gain,1-s.wet,.055);smooth(wet.gain,s.wet,.055)}
 function setFX(config,bpm){fxConfig=config;tempo=bpm;if(fx)fx.configure(config,bpm)}
 function fadeChannel(id){let ch=channels.get(id);if(ch)smooth(ch.fade.gain,0,.18)}
 function fadeAll(){for(const id of channels.keys())fadeChannel(id);fx?.fade()}
 function clearEffects(){if(fx){fx.dispose();fx=null}if(channels.size)throw Error('Clear effects only after releasing channels')}
 function destroy(id){const ch=channels.get(id);if(!ch)return;channels.delete(id);for(const ref of ch.nodes){let n=ref.deref();if(!n)continue;try{if(typeof n.stop==='function')n.stop()}catch{}try{if(n.port)n.port.close()}catch{}try{if('onaudioprocess'in n)n.onaudioprocess=null}catch{}try{n.disconnect()}catch{}}for(const n of [ch.input,ch.trim,ch.fade,ch.seq,ch.pan,ch.meter,...ch.sends])try{n.disconnect()}catch{}}
 function resetGates(){if(!ctx)return;for(const ch of channels.values()){ch.seq.gain.cancelScheduledValues(ctx.currentTime);ch.seq.gain.setTargetAtTime(1,ctx.currentTime,.012)}}
 function schedule(tracks,step,when){if(!ctx)return;for(const[id,ch]of channels){const target=stepGain(tracks[id],step);ch.seq.gain.setTargetAtTime(target,when,.009)}}
 function worklet(id,name,options,NativeWorklet){if(!NativeWorklet)throw Error('AudioWorklet unavailable');ensure();return trackNode(id,new NativeWorklet(ctx,name,options))}
 return {ensure,facade,worklet,channel,channels,destroy,setMix,setMaster,outputStats,startInputMeter,stopInputMeter,inputPeak,setPerformanceFilter,setFX,fadeChannel,fadeAll,clearEffects,resetGates,schedule,get fxMeters(){return fx?.meters||[]},get context(){return ctx},get analyser(){return masterMeter},get recorder(){return recordDest}};
}
return{arrangementSize,cueHarmony,arrangement,createArrangement,createRecallQueue,morphVariation,euclid,rotateCycle,transformCycle,filterSpec,bankSize,variation,variationBank,applyVariation,sceneFormats,sceneLimit,sessionScenes,names,short,colors,defaultTracks,defaultFX,sanitize,mixValue,nextBeat,laneStep,stepGain,safetySample,safetyCurve,amplitudeDb,headroomTrim,createHeadroomCheck,createEngine};
});
