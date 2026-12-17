/* Motta Space: Dust / coalescence. Original stochastic microsonic field.
   No external sounds. All impulses have smooth, zero-ended envelopes. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MottaHeroSound=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
 const roots=[220,246.94,261.63,293.66,329.63],scales=[[1,1.5,2,2.25,3,4],[1,1.25,1.5,2,2.5,3],[1,1.33333,1.5,2,2.66667,3]];
 function tuning(r=Math.random,previous){let root=roots[Math.floor(r()*roots.length)];if(previous&&root===previous.root)root=roots[(roots.indexOf(root)+1)%roots.length];return {root,ratios:scales[Math.floor(r()*scales.length)]}}
 const smooth=x=>{x=clip(x);return x*x*(3-2*x)};
 function fieldModel(f){let n=clip(f.count||1,1,48),fragment=Math.sqrt((n-1)/47),links=clip(f.links||0),v=0,m=0,cx=0,cy=0;
  for(const p of f.particles||[]){const mass=p.m||1;v+=Math.hypot(p.vx||0,p.vy||0)*mass;m+=mass;cx+=(p.x||0)*mass;cy+=(p.y||0)*mass}
  const motion=clip(v/Math.max(1,m)/30),x=m&&f.width?clip(cx/m/f.width):.5,y=m&&f.height?clip(cy/m/f.height):.5;
  const web=smooth((n-15)/29),dustMix=1-web*.93;
  return {fragment,links,motion,x,y,web,density:fragment*(.45+5.0*fragment+2.7*links+3.1*motion)*dustMix,held:f.phase===1?1:Math.pow(1-fragment,7)*.30,webLevel:web*(.014+.008*links+.006*motion),webCutoff:1300+1900*(1-y)+500*links,drift:(y-.5)*5};
 }
 function eventModel(type,p,t,r=Math.random){const mass=clip(p.m||1,1,48),pan=clip(p.pan||0,-.8,.8),ratios=t.ratios;
  const i=type==='merge'?Math.floor(r()*ratios.length):Math.floor(r()*Math.min(3,ratios.length));
  return {type,pan,mass,pitch:t.root*(type==='merge'&&mass===48?1.5:ratios[i])*(type==='click'?2:1),dust:type==='split'?1:type==='click'?.50:.12,amp:type==='merge'?.46+Math.sqrt(mass/48)*.35:type==='split'?.38+Math.sqrt(mass/48)*.48:.60,seconds:type==='merge'?(mass===48?.19+r()*.08:.090+r()*.075):.045+r()*.035};
 }
 // Smooth finite pulses. A small band-limited noise component and a sine partial,
 // shaped by a raised-cosine onset and decay, give dust without digital edges.
 function envelope(i,n,attack){const x=i/(n-1);if(x===0||x===1)return 0;return x<attack?.5-.5*Math.cos(Math.PI*x/attack):Math.pow(.5+.5*Math.cos(Math.PI*(x-attack)/(1-attack)),2)}
 function dustData(rate,r=Math.random,duration=.025,pure=false){const n=Math.max(2,Math.round(rate*duration)),a=new Float32Array(n);let slow=0,fast=0,phase=r()*2*Math.PI,f=1300+r()*2900;
  let a1=1-Math.exp(-2*Math.PI*850/rate),a2=1-Math.exp(-2*Math.PI*6200/rate);
  for(let i=0;i<n;i++){let w=r()*2-1;slow+=a1*(w-slow);fast+=a2*(w-fast);let shaped=pure?(fast-slow)*.75:(fast-slow)*.84+.16*Math.sin(phase+i*2*Math.PI*f/rate);a[i]=shaped*envelope(i,n,.18)}
  return a;
 }
 function toneData(rate,pitch,seconds){const n=Math.max(2,Math.round(rate*seconds)),a=new Float32Array(n);for(let i=0;i<n;i++){let t=i/rate,x=2*Math.PI*pitch*t;a[i]=(.89*Math.sin(x)+.045*Math.sin(x*2.005)+.012*Math.sin(x*3.01))*envelope(i,n,.21)}return a}
 function impulseData(rate,r=Math.random,seconds=.82){const n=Math.round(rate*seconds),a=new Float32Array(n);let low=0;for(let i=0;i<n;i++){low+=.22*(r()*2-1-low);let life=i/(n-1);a[i]=low*Math.exp(-6*life)*Math.min(1,i/(rate*.012))*Math.min(1,(n-1-i)/(rate*.035))}return a}
 // Long noise loop, crossfaded across its seam; each channel has independent noise.
 function webData(rate,r=Math.random){const n=Math.round(rate*2.4),overlap=Math.round(rate*.08),raw=new Float32Array(n+overlap);let low=0;
  for(let i=0;i<raw.length;i++){low+=.21*(r()*2-1-low);raw[i]=low}
  const out=new Float32Array(n);for(let i=0;i<n;i++){if(i<overlap){const t=i/(overlap-1),w=.5-.5*Math.cos(Math.PI*t);out[i]=raw[n+i]*(1-w)+raw[i]*w}else out[i]=raw[i]}return out;
 }
 function create(button,canvas,options={}){
  const A=options.AudioContext||(typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext)),r=options.random||Math.random,doc=options.document||(typeof document!=='undefined'?document:null),env=options.timers||globalThis;
  let requested=false,s=null,rev=0,field={phase:0,count:48,cycle:0,links:0,particles:[],width:1};
  function label(){button.setAttribute('aria-pressed',String(requested));button.setAttribute('aria-label',requested?'Sound on — mute':'Sound off — enable');button.title=requested?'Mute sound':'Enable sound'}
  function set(p,v,c,t=.10){p.setTargetAtTime(v,c.currentTime,t)}
  function buffer(ctx,data){const b=ctx.createBuffer(1,data.length,ctx.sampleRate);b.getChannelData(0).set(data);return b}
  function held(ctx,bus,freq){let osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.value=freq;gain.gain.value=0;osc.connect(gain);gain.connect(bus);osc.start();return{osc,gain}}
  function play(x,b,at,level,pan,rate=1){if(x.active.size>=24)return false;const c=x.ctx,src=c.createBufferSource(),g=c.createGain(),p=typeof c.createStereoPanner==='function'?c.createStereoPanner():null;src.buffer=b;src.playbackRate.value=rate;g.gain.value=level;src.connect(g);if(p){p.pan.value=pan;g.connect(p);p.connect(x.bus)}else g.connect(x.bus);x.active.add(src);src.onended=()=>{x.active.delete(src);src.disconnect();g.disconnect();p?.disconnect()};src.start(at);return true}
  function dust(x,t,amp,pan){let b=x.dust[Math.floor(r()*x.dust.length)];return play(x,b,t,amp,pan,.83+r()*.45)}
  function tone(x,t,e){return play(x,buffer(x.ctx,toneData(x.ctx.sampleRate,e.pitch,e.seconds)),t,e.amp*(e.mass===48?.015:.030),e.pan*.8)}
  function webPulse(x,t,amp,pan){return play(x,x.webPulses[Math.floor(r()*x.webPulses.length)],t,amp,pan,.9+r()*.22)}
  function emit(x,e,t){if(e.type==='split'){const small=e.mass<=2;if(small)webPulse(x,t,e.amp*.060,e.pan);else dust(x,t,e.amp*.084,e.pan);if(e.first)tone(x,t+.009,{...e,pitch:e.pitch*1.5,amp:e.amp*.42})}else if(e.type==='merge'){tone(x,t,e);if(e.mass<=3)webPulse(x,t,e.amp*.020,e.pan);else dust(x,t,e.amp*.009,e.pan)}else{tone(x,t,e);dust(x,t,e.amp*.031,e.pan)}}
  function tick(x){if(s!==x||!requested||x.ctx.state!=='running')return;const c=x.ctx,now=c.currentTime,a=fieldModel(field);
   x.phase=field.phase;
   const drift=Math.pow(2,a.drift/1200);
   x.hold.forEach((v,i)=>{set(v.osc.frequency,x.t.root*[1.25,1.5,2][i]*drift,c,.50);set(v.gain.gain,a.held*[.007,.014,.004][i]*(.96+.08*a.x),c,.55+i*.12)});
   if(x.holdPan)set(x.holdPan.pan,(a.x-.5)*.54,c,.38);
   set(x.webGain.gain,a.webLevel,c,.48);set(x.webFilter.frequency,a.webCutoff,c,.32);
   if(x.webPan)set(x.webPan.pan,(a.x-.5)*.64,c,.28);
   // Events are queued in visual order; audio-clock staggering avoids a burst of coincident impulses.
   let start=Math.max(now+.006,x.eventNext);let batch=0;while(x.queue.length&&start<now+.065&&batch++<9){emit(x,x.queue.shift(),start);start+=.011}x.eventNext=x.queue.length?start:now;
   // Dust is a Poisson process (random inter-arrival times), with density inferred from the field.
   if(a.density<.1){x.next=now+.04;return}if(x.next<now-.10)x.next=now+.012;
   let cap=0;while(x.next<now+.07&&cap++<5){dust(x,Math.max(now+.006,x.next),(.022+.034*r())*(.5+.5*a.fragment),(r()-.5)*1.5);x.next+=Math.max(.018,-Math.log(Math.max(.0001,1-r()))/a.density)}
  }
  function dispose(x){if(!x||x.disposed)return;x.disposed=true;env.clearInterval(x.timer);x.queue.length=0;try{const t=x.ctx.currentTime;x.master.gain.cancelScheduledValues(t);x.master.gain.setTargetAtTime(0,t,.065);for(let v of x.hold)v.osc.stop(t+.5);x.webSource.stop(t+.5);for(let v of x.active)try{v.stop(t+.5)}catch{}}catch{}env.setTimeout(()=>{try{x.ctx.close().catch(()=>{})}catch{}},570)}
  function stop(){requested=false;rev++;let old=s;s=null;dispose(old);label()}
  async function start(){if(requested)return;if(!A){button.title='Audio unavailable';return}requested=true;let id=++rev,x;label();
   try{const c=new A(),bus=c.createGain(),hp=c.createBiquadFilter(),lp=c.createBiquadFilter(),dry=c.createGain(),wet=c.createGain(),master=c.createGain(),comp=c.createDynamicsCompressor();hp.type='highpass';hp.frequency.value=170;lp.type='lowpass';lp.frequency.value=5900;dry.gain.value=.78;wet.gain.value=.20;bus.gain.value=.85;master.gain.value=0;comp.threshold.value=-17;comp.knee.value=14;comp.ratio.value=2.2;comp.attack.value=.012;comp.release.value=.15;
    bus.connect(hp);hp.connect(lp);lp.connect(dry);dry.connect(comp);
    let reverb=null;if(typeof c.createConvolver==='function'){const conv=c.createConvolver(),data=impulseData(c.sampleRate,r),ir=c.createBuffer(2,data.length,c.sampleRate);ir.getChannelData(0).set(data);ir.getChannelData(1).set(impulseData(c.sampleRate,r));conv.buffer=ir;reverb=conv;lp.connect(conv);conv.connect(wet);wet.connect(comp)}
    comp.connect(master);master.connect(c.destination);let t=tuning(r);x={ctx:c,bus,master,t,hold:[],dust:[],webPulses:[],active:new Set(),queue:[],phase:field.phase,cycle:field.phase===1?field.cycle:null,next:0,eventNext:0,timer:null};s=x;
    for(let i=0;i<8;i++){x.dust.push(buffer(c,dustData(c.sampleRate,r,.012+r()*.026)));x.webPulses.push(buffer(c,dustData(c.sampleRate,r,.012+r()*.012,true)))}
    const holdBus=c.createGain();holdBus.gain.value=1;x.holdPan=typeof c.createStereoPanner==='function'?c.createStereoPanner():null;
    if(x.holdPan){holdBus.connect(x.holdPan);x.holdPan.connect(bus)}else holdBus.connect(bus);
    x.hold=[1.25,1.5,2].map(ratio=>held(c,holdBus,t.root*ratio));
    const data=webData(c.sampleRate,r),webBuffer=c.createBuffer(2,data.length,c.sampleRate);webBuffer.getChannelData(0).set(data);webBuffer.getChannelData(1).set(webData(c.sampleRate,r));
    x.webSource=c.createBufferSource();x.webSource.buffer=webBuffer;x.webSource.loop=true;x.webSource.playbackRate.value=1;
    x.webFilter=c.createBiquadFilter();x.webFilter.type='bandpass';x.webFilter.frequency.value=2200;x.webFilter.Q.value=.55;
    x.webGain=c.createGain();x.webGain.gain.value=0;x.webPan=typeof c.createStereoPanner==='function'?c.createStereoPanner():null;
    x.webSource.connect(x.webFilter);x.webFilter.connect(x.webGain);let webOut=x.webGain;if(x.webPan){x.webGain.connect(x.webPan);webOut=x.webPan}
    // The full web is mostly a diffuse reflection, not a foreground hiss.
    const webDirect=c.createGain();webDirect.gain.value=reverb?.22:.40;webOut.connect(webDirect);webDirect.connect(bus);
    if(reverb){const webSend=c.createGain();webSend.gain.value=.78;webOut.connect(webSend);webSend.connect(reverb)}
    x.webSource.start();
    await c.resume();if(rev!==id||!requested||s!==x)return;set(master.gain,.54,c,.20);x.next=c.currentTime+.04;tick(x);x.timer=env.setInterval(()=>tick(x),25);
   }catch(e){if(rev===id){stop();button.title='Audio could not start; click to retry'}else if(x&&s!==x)dispose(x)}
  }
  function update(f){field=f}
  function event(type,p){if(!s||!requested||s.ctx.state!=='running')return;if(type==='split'&&p.first){s.t=tuning(r,s.t)}let e=eventModel(type,p,s.t,r);e.first=!!p.first;if(s.queue.length<96)s.queue.push(e)}
  button.addEventListener('click',()=>requested?stop():start());label();if(doc)doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop()});if(typeof window!=='undefined')window.addEventListener('pagehide',stop);
  return{update,event,start,stop,get enabled(){return requested}};
 }
 return {create,tuning,fieldModel,eventModel,envelope,dustData,toneData,impulseData,webData};
});
