/* Motta Space — particle-event sonification.
   One visual birth or collision equals one finite sound particle. No autonomous clock. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MottaHeroSound=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
 const roots=[164.81,174.61,196,220,246.94];
 const harmonies=[[1,1.25,1.5],[1,1.33333,1.66667],[1,1.2,1.5],[1,1.5,2]];
 function tuning(r=Math.random,previous){let root=roots[Math.floor(r()*roots.length)];if(previous&&root===previous.root)root=roots[(roots.indexOf(root)+1)%roots.length];return{root,harmony:harmonies[Math.floor(r()*harmonies.length)]}}
 function fieldModel(f){let mass=0,x=0,y=0,speed=0;for(const p of f.particles||[]){const m=p.m||1;mass+=m;x+=(p.x||0)*m;y+=(p.y||0)*m;speed+=Math.hypot(p.vx||0,p.vy||0)*m}return{held:f.phase===1?1:Math.pow(1-Math.sqrt((clip(f.count||1,1,48)-1)/47),8)*.22,x:mass&&f.width?clip(x/mass/f.width):.5,y:mass&&f.height?clip(y/mass/f.height):.5,motion:clip(speed/Math.max(1,mass)/32),links:clip(f.links||0)}}
 function eventModel(type,p,t,r=Math.random){const mass=clip(p.m||1,1,48),m=Math.sqrt(mass/48),x=clip(p.x==null?(p.pan||0)*.5+.5:p.x,0,1),y=clip(p.y==null?.5:p.y),speed=clip((p.speed||0)/35),small=mass<=2;
  const ratio=t.harmony[Math.floor(r()*t.harmony.length)],vertical=Math.pow(2,(.5-y)*1.25),pitch=t.root*ratio*vertical*(small?1.5:1);
  return{type,mass,pan:(x-.5)*1.55,pitch,duration:type==='merge'?.055+.095*m:type==='click'?.045:.012+.052*m+.012*r(),noise:type==='split'?clip(.28+.62*(1-m)+.10*speed):type==='click'?.25:.07,amp:type==='merge'?.018+.018*m:type==='click'?.025:.014+.020*m,send:type==='merge'?(mass===48?.18:.07):type==='click'?.12:small?.14:.05,brightness:clip(.25+.55*(1-y)+.20*speed),speed};
 }
 function envelope(i,n,attack=.24){const x=i/(n-1);if(x<=0||x>=1)return 0;return x<attack?.5-.5*Math.cos(Math.PI*x/attack):.5+.5*Math.cos(Math.PI*(x-attack)/(1-attack))}
 function grainData(rate,e,r=Math.random){const n=Math.max(16,Math.round(rate*e.duration)),out=new Float32Array(n);let low=0,phase=r()*Math.PI*2,mod=r()*Math.PI*2;const cut=500+e.brightness*6500,a=1-Math.exp(-2*Math.PI*cut/rate);
  for(let i=0;i<n;i++){const t=i/rate,w=r()*2-1;low+=a*(w-low);const high=w-low*.72;phase+=2*Math.PI*e.pitch/rate*(1+.012*e.speed*Math.sin(mod+i*.011));const tonal=.91*Math.sin(phase)+.09*Math.sin(phase*1.997+.4);out[i]=(tonal*(1-e.noise)+high*e.noise*.72)*envelope(i,n,e.type==='merge'?.32:.18)}return out;
 }
 function impulseData(rate,r=Math.random){const n=Math.round(rate*.46),out=new Float32Array(n);let low=0;for(let i=0;i<n;i++){const life=i/(n-1);low+=.18*(r()*2-1-low);out[i]=low*Math.exp(-8*life)*Math.min(1,i/(rate*.008))*Math.min(1,(n-1-i)/(rate*.025))}out[0]=0;out[n-1]=0;return out}
 function create(button,canvas,options={}){
  const A=options.AudioContext||(typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext)),r=options.random||Math.random,doc=options.document||(typeof document!=='undefined'?document:null),env=options.timers||globalThis;
  let enabled=false,session=null,revision=0,field={phase:0,count:48,particles:[],width:1,height:1};
  function label(){button.setAttribute('aria-pressed',String(enabled));button.setAttribute('aria-label',enabled?'Sound on — mute':'Sound off — enable');button.title=enabled?'Mute sound':'Enable sound'}
  function set(p,v,c,t=.12){p.setTargetAtTime(v,c.currentTime,t)}
  function held(c,bus,f){const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=f;g.gain.value=0;o.connect(g);g.connect(bus);o.start();return{osc:o,gain:g}}
  function buffer(c,data){const b=c.createBuffer(1,data.length,c.sampleRate);b.getChannelData(0).set(data);return b}
  function play(s,e){if(s.active.size>=32)return false;const c=s.ctx,src=c.createBufferSource(),amp=c.createGain(),pan=typeof c.createStereoPanner==='function'?c.createStereoPanner():null,dry=c.createGain(),send=c.createGain(),at=c.currentTime+.003+r()*.004;
   src.buffer=buffer(c,grainData(c.sampleRate,e,r));amp.gain.value=e.amp;dry.gain.value=1;send.gain.value=e.send;src.connect(amp);if(pan){pan.pan.value=e.pan;amp.connect(pan);pan.connect(dry);pan.connect(send)}else{amp.connect(dry);amp.connect(send)}dry.connect(s.dry);send.connect(s.reverb);s.active.add(src);src.onended=()=>{s.active.delete(src);src.disconnect();amp.disconnect();pan?.disconnect();dry.disconnect();send.disconnect()};src.start(at);return true;
  }
  function tick(s){if(session!==s||!enabled||s.ctx.state!=='running')return;const c=s.ctx,a=fieldModel(field),bend=Math.pow(2,((a.y-.5)*-7+a.motion*2)/1200);s.hold.forEach((v,i)=>{set(v.osc.frequency,s.t.root*s.t.harmony[i]*bend,c,.42);set(v.gain.gain,a.held*[.006,.010,.0035][i]*(.96+.08*a.x),c,.48+i*.09)});if(s.pan)set(s.pan.pan,(a.x-.5)*.42,c,.35);set(s.filter.frequency,750+1100*(1-a.y)+350*a.motion,c,.38)}
  function dispose(s){if(!s||s.disposed)return;s.disposed=true;env.clearInterval(s.timer);try{const t=s.ctx.currentTime;s.master.gain.cancelScheduledValues(t);s.master.gain.setTargetAtTime(0,t,.055);for(const v of s.hold)v.osc.stop(t+.4);for(const src of s.active)try{src.stop(t+.4)}catch{}}catch{}env.setTimeout(()=>{try{s.ctx.close().catch(()=>{})}catch{}},470)}
  function stop(){enabled=false;revision++;const old=session;session=null;dispose(old);label()}
  async function start(){if(enabled)return;if(!A){button.title='Audio unavailable';return}enabled=true;const id=++revision;label();let s;try{const c=new A(),master=c.createGain(),dry=c.createGain(),reverb=c.createGain(),filter=c.createBiquadFilter(),comp=c.createDynamicsCompressor();master.gain.value=0;dry.gain.value=.88;reverb.gain.value=.22;filter.type='lowpass';filter.frequency.value=1200;comp.threshold.value=-18;comp.knee.value=16;comp.ratio.value=2;comp.attack.value=.018;comp.release.value=.18;dry.connect(filter);filter.connect(comp);
    if(typeof c.createConvolver==='function'){const conv=c.createConvolver(),data=impulseData(c.sampleRate,r),ir=c.createBuffer(2,data.length,c.sampleRate);ir.getChannelData(0).set(data);ir.getChannelData(1).set(impulseData(c.sampleRate,r));conv.buffer=ir;reverb.connect(conv);conv.connect(comp)}else reverb.connect(comp);comp.connect(master);master.connect(c.destination);
    const t=tuning(r);s={ctx:c,master,dry,reverb,filter,comp,t,hold:[],pan:null,active:new Set(),timer:null};session=s;const holdBus=c.createGain();holdBus.gain.value=1;s.pan=typeof c.createStereoPanner==='function'?c.createStereoPanner():null;if(s.pan){holdBus.connect(s.pan);s.pan.connect(dry)}else holdBus.connect(dry);s.hold=t.harmony.map(q=>held(c,holdBus,t.root*q));await c.resume();if(id!==revision||!enabled||session!==s)return;set(master.gain,.48,c,.20);tick(s);s.timer=env.setInterval(()=>tick(s),35)}catch(e){if(id===revision){stop();button.title='Audio could not start; click to retry'}else if(s&&session!==s)dispose(s)}}
  function update(f){field=f}
  function event(type,p){if(!session||!enabled||session.ctx.state!=='running')return;if(type==='split'&&p.first)session.t=tuning(r,session.t);play(session,eventModel(type,p,session.t,r))}
  button.addEventListener('click',()=>enabled?stop():start());label();if(doc)doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop()});if(typeof window!=='undefined')window.addEventListener('pagehide',stop);return{update,event,start,stop,get enabled(){return enabled}}
 }
 return{create,tuning,fieldModel,eventModel,envelope,grainData,impulseData};
});
