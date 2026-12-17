/* Motta Space: Dust / coalescence. Original stochastic microsonic field.
   No external sounds. All impulses have smooth, zero-ended envelopes. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MottaHeroSound=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
 const roots=[220,246.94,261.63,293.66,329.63],scales=[[1,1.5,2,2.25,3,4],[1,1.25,1.5,2,2.5,3],[1,1.33333,1.5,2,2.66667,3]];
 function tuning(r=Math.random,previous){let root=roots[Math.floor(r()*roots.length)];if(previous&&root===previous.root)root=roots[(roots.indexOf(root)+1)%roots.length];return {root,ratios:scales[Math.floor(r()*scales.length)]}}
 function fieldModel(f){let n=clip(f.count||1,1,48),fragment=Math.sqrt((n-1)/47),links=clip(f.links||0),v=0,m=0;for(const p of f.particles||[]){v+=Math.hypot(p.vx||0,p.vy||0)*(p.m||1);m+=p.m||1}const motion=clip(v/Math.max(1,m)/30);
  return {fragment,links,motion,density:fragment*(.45+5.0*fragment+2.7*links+3.1*motion),held:f.phase===1?1:Math.pow(1-fragment,7)*.30};
 }
 function eventModel(type,p,t,r=Math.random){const mass=clip(p.m||1,1,48),pan=clip(p.pan||0,-.8,.8),ratios=t.ratios;
  const i=type==='merge'?Math.floor(r()*ratios.length):Math.floor(r()*Math.min(3,ratios.length));
  return {type,pan,pitch:t.root*(type==='merge'&&mass===48?1.5:ratios[i])*(type==='click'?2:1),dust:type==='split'?1:type==='click'?.50:.12,amp:type==='merge'?.46+Math.sqrt(mass/48)*.35:type==='split'?.38+Math.sqrt(mass/48)*.48:.60,seconds:type==='merge'?.075+r()*.07:.045+r()*.035};
 }
 // Smooth finite pulses. A small band-limited noise component and a sine partial,
 // shaped by a raised-cosine onset and decay, give dust without digital edges.
 function envelope(i,n,attack){const x=i/(n-1);if(x===0||x===1)return 0;return x<attack?.5-.5*Math.cos(Math.PI*x/attack):Math.pow(.5+.5*Math.cos(Math.PI*(x-attack)/(1-attack)),2)}
 function dustData(rate,r=Math.random,duration=.025){const n=Math.max(2,Math.round(rate*duration)),a=new Float32Array(n);let slow=0,fast=0,phase=r()*2*Math.PI,f=1300+r()*2900;
  let a1=1-Math.exp(-2*Math.PI*850/rate),a2=1-Math.exp(-2*Math.PI*6200/rate);
  for(let i=0;i<n;i++){let w=r()*2-1;slow+=a1*(w-slow);fast+=a2*(w-fast);let shaped=(fast-slow)*.84+.16*Math.sin(phase+i*2*Math.PI*f/rate);a[i]=shaped*envelope(i,n,.18)}
  return a;
 }
 function toneData(rate,pitch,seconds){const n=Math.max(2,Math.round(rate*seconds)),a=new Float32Array(n);for(let i=0;i<n;i++){let t=i/rate,x=2*Math.PI*pitch*t;a[i]=(.82*Math.sin(x)+.10*Math.sin(x*2.005)+.035*Math.sin(x*3.01))*envelope(i,n,.12)}return a}
 function impulseData(rate,r=Math.random,seconds=.82){const n=Math.round(rate*seconds),a=new Float32Array(n);let low=0;for(let i=0;i<n;i++){low+=.22*(r()*2-1-low);let life=i/(n-1);a[i]=low*Math.exp(-6*life)*Math.min(1,i/(rate*.012))*Math.min(1,(n-1-i)/(rate*.035))}return a}
 function create(button,canvas,options={}){
  const A=options.AudioContext||(typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext)),r=options.random||Math.random,doc=options.document||(typeof document!=='undefined'?document:null),env=options.timers||globalThis;
  let requested=false,s=null,rev=0,field={phase:0,count:48,cycle:0,links:0,particles:[],width:1};
  function label(){button.setAttribute('aria-pressed',String(requested));button.setAttribute('aria-label',requested?'Sound on — mute':'Sound off — enable');button.title=requested?'Mute sound':'Enable sound'}
  function set(p,v,c,t=.10){p.setTargetAtTime(v,c.currentTime,t)}
  function buffer(ctx,data){const b=ctx.createBuffer(1,data.length,ctx.sampleRate);b.getChannelData(0).set(data);return b}
  function held(ctx,bus,freq){let osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.value=freq;gain.gain.value=0;osc.connect(gain);gain.connect(bus);osc.start();return{osc,gain}}
  function play(x,b,at,level,pan,rate=1){if(x.active.size>=24)return false;const c=x.ctx,src=c.createBufferSource(),g=c.createGain(),p=typeof c.createStereoPanner==='function'?c.createStereoPanner():null;src.buffer=b;src.playbackRate.value=rate;g.gain.value=level;src.connect(g);if(p){p.pan.value=pan;g.connect(p);p.connect(x.bus)}else g.connect(x.bus);x.active.add(src);src.onended=()=>{x.active.delete(src);src.disconnect();g.disconnect();p?.disconnect()};src.start(at);return true}
  function dust(x,t,amp,pan){let b=x.dust[Math.floor(r()*x.dust.length)];return play(x,b,t,amp,pan,.83+r()*.45)}
  function tone(x,t,e){return play(x,buffer(x.ctx,toneData(x.ctx.sampleRate,e.pitch,e.seconds)),t,e.amp*.052,e.pan)}
  function emit(x,e,t){if(e.type==='split'){dust(x,t,e.amp*.104,e.pan);if(e.first)tone(x,t+.009,{...e,pitch:e.pitch*1.5,amp:e.amp*.55})}else if(e.type==='merge'){tone(x,t,e);dust(x,t,e.amp*.012,e.pan)}else{tone(x,t,e);dust(x,t,e.amp*.038,e.pan)}}
  function tick(x){if(s!==x||!requested||x.ctx.state!=='running')return;const c=x.ctx,now=c.currentTime,a=fieldModel(field);
   x.phase=field.phase;
   set(x.hold[0].gain.gain,a.held*.045,c,.20);set(x.hold[1].gain.gain,a.held*.013,c,.32);
   // Events are queued in visual order; audio-clock staggering avoids a burst of coincident impulses.
   let start=Math.max(now+.006,x.eventNext);let batch=0;while(x.queue.length&&start<now+.065&&batch++<9){emit(x,x.queue.shift(),start);start+=.011}x.eventNext=x.queue.length?start:now;
   // Dust is a Poisson process (random inter-arrival times), with density inferred from the field.
   if(a.density<.1){x.next=now+.04;return}if(x.next<now-.10)x.next=now+.012;
   let cap=0;while(x.next<now+.07&&cap++<5){dust(x,Math.max(now+.006,x.next),(.022+.034*r())*(.5+.5*a.fragment),(r()-.5)*1.5);x.next+=Math.max(.018,-Math.log(Math.max(.0001,1-r()))/a.density)}
  }
  function dispose(x){if(!x||x.disposed)return;x.disposed=true;env.clearInterval(x.timer);x.queue.length=0;try{const t=x.ctx.currentTime;x.master.gain.cancelScheduledValues(t);x.master.gain.setTargetAtTime(0,t,.065);for(let v of x.hold)v.osc.stop(t+.5);for(let v of x.active)try{v.stop(t+.5)}catch{}}catch{}env.setTimeout(()=>{try{x.ctx.close().catch(()=>{})}catch{}},570)}
  function stop(){requested=false;rev++;let old=s;s=null;dispose(old);label()}
  async function start(){if(requested)return;if(!A){button.title='Audio unavailable';return}requested=true;let id=++rev,x;label();
   try{const c=new A(),bus=c.createGain(),hp=c.createBiquadFilter(),lp=c.createBiquadFilter(),dry=c.createGain(),wet=c.createGain(),master=c.createGain(),comp=c.createDynamicsCompressor();hp.type='highpass';hp.frequency.value=170;lp.type='lowpass';lp.frequency.value=5900;dry.gain.value=.78;wet.gain.value=.24;bus.gain.value=.85;master.gain.value=0;comp.threshold.value=-17;comp.knee.value=14;comp.ratio.value=2.2;comp.attack.value=.012;comp.release.value=.15;
    bus.connect(hp);hp.connect(lp);lp.connect(dry);dry.connect(comp);
    if(typeof c.createConvolver==='function'){const conv=c.createConvolver(),data=impulseData(c.sampleRate,r),ir=c.createBuffer(2,data.length,c.sampleRate);ir.getChannelData(0).set(data);ir.getChannelData(1).set(impulseData(c.sampleRate,r));conv.buffer=ir;lp.connect(conv);conv.connect(wet);wet.connect(comp)}
    comp.connect(master);master.connect(c.destination);let t=tuning(r);x={ctx:c,bus,master,t,hold:[],dust:[],active:new Set(),queue:[],phase:field.phase,cycle:field.phase===1?field.cycle:null,next:0,eventNext:0,timer:null};s=x;
    for(let i=0;i<8;i++)x.dust.push(buffer(c,dustData(c.sampleRate,r,.012+r()*.026)));x.hold=[held(c,bus,t.root*1.5),held(c,bus,t.root*2)];
    await c.resume();if(rev!==id||!requested||s!==x)return;set(master.gain,.54,c,.20);x.next=c.currentTime+.04;tick(x);x.timer=env.setInterval(()=>tick(x),25);
   }catch(e){if(rev===id){stop();button.title='Audio could not start; click to retry'}else if(x&&s!==x)dispose(x)}
  }
  function update(f){field=f}
  function event(type,p){if(!s||!requested||s.ctx.state!=='running')return;if(type==='split'&&p.first){s.t=tuning(r,s.t);set(s.hold[0].osc.frequency,s.t.root*1.5,s.ctx,.55);set(s.hold[1].osc.frequency,s.t.root*2,s.ctx,.65)}let e=eventModel(type,p,s.t,r);e.first=!!p.first;if(s.queue.length<96)s.queue.push(e)}
  button.addEventListener('click',()=>requested?stop():start());label();if(doc)doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop()});if(typeof window!=='undefined')window.addEventListener('pagehide',stop);
  return{update,event,start,stop,get enabled(){return requested}};
 }
 return {create,tuning,fieldModel,eventModel,envelope,dustData,toneData,impulseData};
});
