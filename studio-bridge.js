// A single pulse source per document. Drop delayed pulses instead of replaying a backlog.
const musicClock=(()=>{
 const jobs=new Set();let worker,interval;
 function tick(){for(const job of jobs)try{job()}catch(e){console.error(e)}}
 function sync(){
  clearInterval(interval);worker?.terminate();worker=null;
  if(!jobs.size)return;
  if(document.hidden)try{
   const url=URL.createObjectURL(new Blob(['let busy=false;onmessage=()=>busy=false;setInterval(()=>{if(!busy){busy=true;postMessage(0)}},25)'],{type:'text/javascript'}));
   try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
   const owner=worker;
   worker.onmessage=()=>{if(owner===worker&&document.hidden){worker.postMessage(0);tick()}};
   worker.onerror=()=>{if(worker!==owner)return;owner.terminate();worker=null;clearInterval(interval);interval=setInterval(tick,25)};
   return;
  }catch{}
  interval=setInterval(tick,25)
 }
 document.addEventListener?.('visibilitychange',sync);
 return {add(fn){jobs.add(fn);if(jobs.size===1)sync();return fn},remove(fn){jobs.delete(fn);if(!jobs.size)sync()}}
})();
'use strict';
(function(){
  const id=Number(document.currentScript.dataset.module);
  // 24 KiB is divisible by both the float size and the base64 input group.
  // Keep the historical little-endian Float32 wire format without whole-channel scratch copies.
  const PCM_BYTES=24576, PCM_TEXT=32768;
  function encodeChannel(src, sanitize=true){
    const scratch=new Uint8Array(PCM_BYTES),dv=new DataView(scratch.buffer),parts=[];
    for(let i=0;i<src.length;i+=PCM_BYTES/4){
      const n=Math.min(PCM_BYTES/4,src.length-i);
      for(let j=0;j<n;j++){const v=src[i+j];dv.setFloat32(j*4,sanitize&&!Number.isFinite(v)?0:v,true)}
      parts.push(btoa(String.fromCharCode(...scratch.subarray(0,n*4))));
    }
    return parts.join('');
  }
  function pcmPlan(text,maxFrames,maxText){
    if(typeof text!=='string'||text.length>maxText)throw Error('Scene audio exceeds duration limit');
    // atob accepts ASCII whitespace and an unpadded final group; preserve those legacy inputs.
    if(/[\t\n\f\r ]/.test(text))text=text.replace(/[\t\n\f\r ]/g,'');
    const pad=text.indexOf('=');
    if(pad!==-1&&(pad<text.length-2||!/^[=]{1,2}$/.test(text.slice(pad))||text.length%4))throw Error('Invalid scene audio padding');
    const finalStart=Math.max(0,Math.floor((text.length-1)/PCM_TEXT)*PCM_TEXT);
    const tail=atob(text.slice(finalStart));
    const bytes=finalStart/4*3+tail.length;
    if(!bytes||bytes%4||bytes/4>maxFrames)throw Error('Invalid scene audio size');
    return {text,frames:bytes/4};
  }
  // true retains legacy clipping; finite repairs NaN/Infinity without altering finite PCM.
  function fillChannel(plan,out,repair=false){
    const scratch=new Uint8Array(PCM_BYTES),dv=new DataView(scratch.buffer);let offset=0;
    for(let i=0;i<plan.text.length;i+=PCM_TEXT){
      const raw=atob(plan.text.slice(i,i+PCM_TEXT));
      for(let j=0;j<raw.length;j++)scratch[j]=raw.charCodeAt(j);
      for(let j=0;j<raw.length;j+=4){let x=dv.getFloat32(j,true);if(!Number.isFinite(x)){if(!repair)throw Error('Invalid sample');x=0}out[offset++]=repair===true?Math.max(-1,Math.min(1,x)):x}
    }
  }
  function decodeChannels(ctx,rate,texts,maxFrames,maxText,repair=false){
    const plans=texts.map(text=>pcmPlan(text,maxFrames,maxText));
    if(plans.some(p=>p.frames!==plans[0].frames))throw Error('Unequal audio channels');
    const b=ctx.createBuffer(plans.length,plans[0].frames,rate);
    plans.forEach((p,i)=>fillChannel(p,b.getChannelData(i),repair));return b;
  }
  window.StudioScenePCM={
    encodeChannel,decodeChannels,
    encode(b){if(!b)return null;return {rate:b.sampleRate,channels:Array.from({length:b.numberOfChannels},(_,ch)=>encodeChannel(b.getChannelData(ch)))}},
    decode(ctx,data,seconds,maxChannels=2){if(data===null)return null;if(!data||!Number.isInteger(data.rate)||data.rate<8000||data.rate>192000||!Array.isArray(data.channels)||!data.channels.length||data.channels.length>maxChannels)throw Error('Invalid scene audio');return decodeChannels(ctx,data.rate,data.channels,data.rate*seconds,Math.ceil(data.rate*seconds*4/3)*4+8)}
  };
  let studio=null;try{if(window.parent!==window)studio=window.parent.StudioAudio||null}catch{}
  const localSeed=window.StudioTimbre?.seed?.()??0;
  window.StudioTone={
    voice(context,osc,role,fallback){if(studio?.timbreFor)return studio.timbreFor(id,osc,role,fallback);return window.StudioTimbre?window.StudioTimbre.apply(context,osc,id,role,localSeed,fallback):(osc.type=fallback,false)},
    seed(){return studio?.seedFor?.(id)??localSeed}
  };
  if(!studio)return; // The same adapter is a self-contained playable module in its own tab.
  document.documentElement?.classList.add('studio-embedded');
  function StudioContext(){return studio.contextFor(id)}
  window.AudioContext=StudioContext;window.webkitAudioContext=StudioContext;
  // Nodes created in the shared parent realm must pass the original module's instanceof checks.
  for(const name of ['AudioBufferSourceNode','AudioBuffer','AudioNode','AudioParam','OscillatorNode']){
    if(window.parent[name])try{window[name]=window.parent[name]}catch{}
  }
  window.AudioWorkletNode=function StudioWorklet(_context,name,options){return studio.workletFor(id,name,options)};
  // Opt-in canvas performance: focus only the actual selected native field.
  // Capture before the native keybed, including repeat events, but leave all
  // other shortcuts, controls, modifiers and standalone modules unchanged.
  if(id===1||id===2){
    const field=()=>document.getElementById('field');
    const active=e=>e.target===field()&&studio.canvasTapEnabled?.(id);
    window.addEventListener('pointerdown',e=>{if(e.button!==0||e.isPrimary===false||!active(e))return;const c=field();if(!c.hasAttribute('tabindex'))c.tabIndex=-1;c.focus({preventScroll:true})},true);
    let canvasHold=false;
    window.addEventListener('keydown',e=>{if(e.key!==' '||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||!active(e))return;e.preventDefault();e.stopImmediatePropagation();if(!e.repeat){canvasHold=true;studio.canvasTap?.(id,e.shiftKey)}},true);
    window.addEventListener('keyup',e=>{if(e.key!==' '||(!canvasHold&&!active(e)))return;e.preventDefault();e.stopImmediatePropagation();if(canvasHold){canvasHold=false;studio.canvasTapRelease?.(id)}},true);
    document.addEventListener('focusout',e=>{if(e.target===field()){canvasHold=false;studio.canvasTapBlur?.(id)}},true);
    window.addEventListener('blur',()=>{if(canvasHold){canvasHold=false;studio.canvasTapBlur?.(id)}});
  }
  // Keep the selected instrument's keybed functional whether focus is in the host or frame.
  window.addEventListener('keydown',e=>{if(e.key==='Escape'){studio.closeMenu();if(e.shiftKey){e.preventDefault();studio.showOverview()}else if(studio.moduleKey(id,'escape'))e.preventDefault();return}if(e.repeat||e.altKey||/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName)||e.target?.isContentEditable)return;if(e.ctrlKey||e.metaKey){if(!e.shiftKey&&e.key.toLowerCase()==='d'&&studio.moduleKey(id,'duplicate-selection')){e.preventDefault();e.stopImmediatePropagation()}else if(!e.shiftKey&&e.key.toLowerCase()==='z'&&studio.moduleKey(id,'undo-selection')){e.preventDefault();e.stopImmediatePropagation()}return}if(studio.moduleKey(id,e.key)){e.preventDefault();e.stopImmediatePropagation()}},true);
  let drag=null,ignoreUntil=0,replay=false;
  window.addEventListener('pointerdown',e=>{if(e.button===0)studio.closeMenu();if(e.button!==2)return;drag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};try{e.target.setPointerCapture(e.pointerId)}catch{}e.preventDefault();e.stopImmediatePropagation()},true);
  window.addEventListener('pointermove',e=>{if(!drag||!(e.buttons&2))return;if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;drag.moved=true;studio.closeMenu();studio.gesture(id,e.clientX-drag.lastX,e.clientY-drag.lastY);drag.lastX=e.clientX;drag.lastY=e.clientY;ignoreUntil=performance.now()+400;e.preventDefault();e.stopImmediatePropagation()},true);
  window.addEventListener('pointerup',e=>{if(e.button===2){if(drag?.moved)ignoreUntil=performance.now()+400;drag=null;e.preventDefault();e.stopImmediatePropagation()}},true);
  window.addEventListener('pointercancel',()=>{drag=null},true);
  window.addEventListener('contextmenu',e=>{if(replay)return;e.preventDefault();e.stopImmediatePropagation();if(performance.now()<ignoreUntil)return;const x=e.clientX,y=e.clientY,target=e.target;let action=null;if(target.tagName==='CANVAS'&&['c','field','map'].includes(target.id)){action=()=>{if(window.StudioModule?.pointAction){window.StudioModule.pointAction(x,y,target);return}replay=true;try{target.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:x,clientY:y,button:2}))}finally{replay=false}}}studio.contextMenu(id,x,y,action)},true);
})();
