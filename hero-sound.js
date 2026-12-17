/* Motta Space — particle-field sonification. Original procedural sound, no external samples. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MottaHeroSound=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
 const smooth=n=>{n=clamp(n);return n*n*(3-2*n)};
 const midi=n=>440*Math.pow(2,(n-69)/12);
 const roots=[36,38,41,43,45],voicings=[[0,7,10,14],[0,3,7,12],[0,5,7,12],[0,7,12,15],[0,4,7,14]];
 function chooseChord(random=Math.random,previous=null){let r=roots[Math.floor(random()*roots.length)],v=voicings[Math.floor(random()*voicings.length)];if(previous&&r===previous[0])r=roots[(roots.indexOf(r)+1)%roots.length];return v.map(n=>r+n)}
 function derive(field){const n=clamp((field.count||1)-1,0,47),fragment=Math.sqrt(n/47),links=clamp(field.links||0),phase=field.phase;
  const texture=phase===1?0:phase===2?clamp(.12*smooth((field.clock||0)/1.6)+.88*fragment):fragment;
  return {texture,density:texture*(3+16*texture+5*links),chord:.64-.49*texture,grain:.72*texture,linkStrength:links};}
 function buildBuffer(ctx,notes){const length=Math.floor(ctx.sampleRate*1.6),b=ctx.createBuffer(1,length,ctx.sampleRate),d=b.getChannelData(0),freq=notes.map(midi);for(let i=0;i<length;i++){const t=i/ctx.sampleRate;let v=0;for(let j=0;j<freq.length;j++){let f=freq[j],a=t*2*Math.PI*f+j*.47;v+=Math.sin(a)*.78+.12*Math.sin(a*2+.6)+.035*Math.sin(a*3+Math.sin(t*2+j)*.5)}d[i]=v/freq.length*.75;}return b}
 function grainPan(field,random){let pts=field.particles||[];if(!pts.length||!field.width)return 0;let a=pts[Math.min(pts.length-1,Math.floor(random()*pts.length))],nearest=null,dist=100;for(let b of pts){if(b===a)continue;let d=Math.hypot(a.x-b.x,a.y-b.y);if(d<dist){dist=d;nearest=b}}let x=nearest?(a.x+nearest.x)/2:a.x;return clamp((x/field.width)*2-1,-.75,.75)}
 function create(button,canvas,options={}){
  const Audio=options.AudioContext||rootAudio(),random=options.random||Math.random,doc=options.document||(typeof document!=='undefined'?document:null),env=options.timers||globalThis;
  let requested=false,session=null,revision=0,visible=true,field={phase:0,count:48,clock:0,cycle:0,links:0,particles:[],width:1};
  function rootAudio(){return typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext)}
  function label(){button.textContent=requested?'Sound on':'Sound off';button.setAttribute('aria-pressed',String(requested));button.title=requested?'Turn portfolio sound off':'Turn portfolio sound on'}
  function target(param,value,ctx,time=.15){param.setTargetAtTime(value,ctx.currentTime,time)}
  function output(s,on){target(s.master.gain,on?.45:0,s.ctx,.075)}
  function voiceChord(s){s.notes=chooseChord(random,s.notes);s.buffer=buildBuffer(s.ctx,s.notes);for(let i=0;i<s.voices.length;i++)target(s.voices[i].frequency,midi(s.notes[i]),s.ctx,.30)}
  function addGrain(s,t,mix){if(!s.buffer||s.active.size>=12)return;const ctx=s.ctx,src=ctx.createBufferSource(),amp=ctx.createGain(),pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
   src.buffer=s.buffer;const rate=[.5,.75,1,1,1,1.5,2][Math.floor(random()*7)]*(.98+.04*random());src.playbackRate.value=rate;
   const duration=.065+random()*(.10+.08*(1-mix.texture)),offset=random()*Math.max(0,src.buffer.duration-duration*rate-.015),peak=(.095+.075*random())*(.65+.35*mix.texture);
   amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(peak,t+duration*.24);amp.gain.linearRampToValueAtTime(0,t+duration);
   src.connect(amp);if(pan){pan.pan.value=grainPan(field,random);amp.connect(pan);pan.connect(s.grain)}else amp.connect(s.grain);
   s.active.add(src);src.onended=()=>{s.active.delete(src);src.disconnect();amp.disconnect();pan?.disconnect()};src.start(t,offset,duration*rate);src.stop(t+duration+.01);
  }
  function tick(s){if(session!==s||!requested||s.ctx.state!=='running')return;const ctx=s.ctx,m=derive(field),now=ctx.currentTime;
   if(s.phase!==1&&field.phase===1&&s.cycle!==field.cycle){s.cycle=field.cycle;voiceChord(s)}else if(s.phase!==1&&field.phase===1&&s.cycle==null){s.cycle=field.cycle;voiceChord(s)}
   s.phase=field.phase;target(s.chord.gain,m.chord,ctx,.26);target(s.grain.gain,m.grain,ctx,.20);
   if(!visible||m.density<.25){s.next=now+.06;return}
   if(s.next<now-.10)s.next=now+.02;let cap=0;while(s.next<now+.09&&cap++<5){addGrain(s,Math.max(now+.005,s.next),m);s.next+=Math.max(.035,(.65+.7*random())/m.density)}
  }
  function dispose(s){if(!s)return;env.clearInterval(s.timer);const ctx=s.ctx;try{const now=ctx.currentTime;s.master.gain.cancelScheduledValues(now);s.master.gain.setTargetAtTime(0,now,.035);for(const v of s.voices)v.stop(now+.16);for(const src of s.active)try{src.stop(now+.16)}catch{} }catch{}env.setTimeout(()=>{try{ctx.close().catch(()=>{})}catch{}},220)}
  function stop(){requested=false;revision++;const s=session;session=null;dispose(s);label()}
  async function start(){if(requested)return;if(!Audio){button.title='Web Audio is not available in this browser';return}requested=true;const id=++revision;label();let s;
   try{const ctx=new Audio();const master=ctx.createGain(),chord=ctx.createGain(),grain=ctx.createGain(),hp=ctx.createBiquadFilter(),lp=ctx.createBiquadFilter(),comp=ctx.createDynamicsCompressor();hp.type='highpass';hp.frequency.value=32;lp.type='lowpass';lp.frequency.value=3300;comp.threshold.value=-19;comp.knee.value=12;comp.ratio.value=3;comp.attack.value=.012;comp.release.value=.24;
    master.gain.value=0;chord.gain.value=0;grain.gain.value=0;chord.connect(hp);grain.connect(hp);hp.connect(lp);lp.connect(comp);comp.connect(master);master.connect(ctx.destination);
    s={ctx,master,chord,grain,voices:[],active:new Set(),notes:chooseChord(random),phase:field.phase,cycle:field.phase===1?field.cycle:null,next:0,timer:null};session=s;
    s.buffer=buildBuffer(ctx,s.notes);for(let i=0;i<s.notes.length;i++){const v=ctx.createOscillator(),vg=ctx.createGain();v.type=i===0?'sine':i===1?'triangle':'sine';v.frequency.value=midi(s.notes[i]);vg.gain.value=[.095,.06,.045,.035][i];v.connect(vg);vg.connect(chord);v.start();s.voices.push(v)}
    await ctx.resume();if(id!==revision||!requested||session!==s)return;output(s,visible);s.next=ctx.currentTime+.05;tick(s);s.timer=env.setInterval(()=>tick(s),45);
   }catch(e){if(id===revision){stop();button.title='Sound could not start; click to retry'}else if(s&&session!==s)dispose(s)}
  }
  function update(f){field=f}
  function setVisible(v){visible=!!v;if(session){output(session,visible);if(!visible)session.next=session.ctx.currentTime+.06}}
  button.addEventListener('click',()=>requested?stop():start());label();if(doc)doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop()});if(typeof window!=='undefined')window.addEventListener('pagehide',stop);
  if(typeof IntersectionObserver!=='undefined'&&canvas){let observer=new IntersectionObserver(entries=>setVisible(entries[0].isIntersecting),{threshold:.02});observer.observe(canvas)}
  return {update,start,stop,setVisible,get enabled(){return requested}};
 }
 return {create,derive,chooseChord,buildBuffer,grainPan};
});
