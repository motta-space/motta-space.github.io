'use strict';
// An intentionally non-destructive performance surface: only continuous mixer controls morph.
(()=>{
const surface=$('morph-canvas'),wrap=$('morph-field'),xInput=$('morph-x'),yInput=$('morph-y'),cursor=$('morph-cursor'),filter=$('performance-filter'),panel=$('performance-editor');
let base=null,undo=null,pointer=null,raf=0,xy={x:.5,y:.5};
const clamp=v=>Math.max(0,Math.min(1,v));
function draw(){const r=surface.getBoundingClientRect();if(!r.width||!r.height)return;const d=Math.min(2,window.devicePixelRatio||1);surface.width=Math.round(r.width*d);surface.height=Math.round(r.height*d);const g=surface.getContext('2d');g.scale(d,d);const w=r.width,h=r.height;g.strokeStyle='#7b9b9b25';g.lineWidth=.8;for(let i=1;i<8;i++){g.beginPath();g.moveTo(w*i/8,0);g.lineTo(w*i/8,h);g.stroke();g.beginPath();g.moveTo(0,h*i/8);g.lineTo(w,h*i/8);g.stroke()}const x=xy.x*w,y=xy.y*h;const corners=[[0,0],[w,0],[0,h],[w,h]];corners.forEach(([cx,cy],i)=>{if(!variations[i])return;g.beginPath();g.moveTo(x,y);g.lineTo(cx,cy);g.strokeStyle='#db9d7966';g.stroke()});for(let i=1;i<=3;i++){g.beginPath();g.arc(x,y,10*i,0,Math.PI*2);g.strokeStyle='#d9ad9040';g.stroke()}}
function showPoint(){cursor.style.left=xy.x*100+'%';cursor.style.top=xy.y*100+'%';xInput.value=xy.x;yInput.value=xy.y;draw()}
window.refreshMorphCorners=()=>{wrap.querySelectorAll('.corner').forEach((el,i)=>el.classList.toggle('ready',!!variations[i]));draw()};
function releaseOwner(){const id=pointer;pointer=null;if(id!==null)try{surface.releasePointerCapture(id)}catch{}}
function stopDrag(){releaseOwner();if(raf){cancelAnimationFrame(raf);raf=0}}
function flushMorph(){if(raf){cancelAnimationFrame(raf);raf=0;apply()}}
function finishMorph(){releaseOwner();flushMorph();base=null}
function begin(){flushMorph();if(resetting||modules.some(m=>m.opening||m.activating)){alertStatus('Wait for instruments to finish opening');return false}if(!variations.some(Boolean)){alertStatus('Store a mix in Performance variations first');return false}base=StudioCore.variation(state);undo=base;$('morph-undo').disabled=false;return true}
function apply(){raf=0;if(!base||resetting)return;state=StudioCore.morphVariation(state,variations,xy.x,xy.y,base);
// Keep the full audio update and safety/undo invalidation. Do not rebuild unrelated score,
// arrangement, restore or module controls; their own event paths already refresh them.
if(variationLast!==-1){variationLast=-1;variationEls.forEach(({recall})=>recall.setAttribute('aria-pressed','false'))}
syncEngine();updateContinuousMix();showPoint()}
function move(x,y){xy={x:clamp(x),y:clamp(y)};if(!raf)raf=requestAnimationFrame(apply)}
function point(e){let r=surface.getBoundingClientRect();move((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}
surface.addEventListener('pointerdown',e=>{if(e.button!==0||pointer!==null||!begin())return;e.preventDefault();pointer=e.pointerId;try{surface.setPointerCapture(pointer)}catch{}point(e)});
surface.addEventListener('pointermove',e=>{if(e.pointerId===pointer)point(e)});
surface.addEventListener('pointerup',e=>{if(pointer!==e.pointerId)return;point(e);finishMorph()});
for(const type of ['pointercancel','lostpointercapture'])surface.addEventListener(type,e=>{if(pointer===e.pointerId)finishMorph()});
// Capture fallback and interruption: never let a queued frame outlive its gesture.
window.addEventListener('pointerup',e=>{if(pointer===e.pointerId){point(e);finishMorph()}});
window.addEventListener('pointercancel',e=>{if(pointer===e.pointerId)finishMorph()});
window.addEventListener('blur',finishMorph);
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishMorph()});
for(const input of [xInput,yInput]){input.addEventListener('pointerdown',()=>{if(pointer===null)finishMorph()});input.addEventListener('input',()=>{if(pointer!==null){showPoint();return}const x=+xInput.value,y=+yInput.value;if(!base&&!begin()){showPoint();return}move(x,y)});for(const type of ['change','blur'])input.addEventListener(type,()=>{if(pointer===null)finishMorph()})}
surface.addEventListener('keydown',e=>{const delta={ArrowLeft:[-.03,0],ArrowRight:[.03,0],ArrowUp:[0,-.03],ArrowDown:[0,.03]}[e.key];if(!delta)return;e.preventDefault();if(pointer!==null||(!base&&!begin()))return;move(xy.x+delta[0],xy.y+delta[1])});
surface.addEventListener('blur',finishMorph);
window.invalidateMorph=()=>{stopDrag();base=null;undo=null;$('morph-undo').disabled=true};
$('morph-undo').onclick=()=>{if(!undo||resetting)return;finishMorph();const previous=undo;undo=StudioCore.variation(state);state=StudioCore.morphVariation(state,[previous,previous,previous,previous],0,0,previous);base=null;updateTracks();updateTiles();syncEngine();alertStatus('Continuous mix restored · sequence and voices retained')};
function setFilter(v){filter.value=v;const s=StudioCore.filterSpec(v,engine.context?.sampleRate||48000);engine.setPerformanceFilter(v);$('filter-readout').textContent=v===0?'Bypass':(v<0?'LP ':'HP ')+Math.round(v<0?s.low:s.high)+' Hz'}
filter.oninput=()=>setFilter(+filter.value);filter.ondblclick=$('filter-reset').onclick=()=>setFilter(0);
window.resetPerformance=()=>{resetTap();window.invalidateMorph();xy={x:.5,y:.5};setFilter(0);showPoint()};
$('performance-open').onclick=()=>{panel.open=!panel.open;if(panel.open)panel.scrollIntoView({block:'nearest',behavior:reducedMotion?'instant':'smooth'})};
panel.addEventListener('toggle',()=>{if(panel.open)window.refreshMorphCorners();else finishMorph()});new ResizeObserver(draw).observe(wrap);window.refreshMorphCorners();
// Focus-scoped expressive input. Play the existing assigned native voices; do not
// mutate a pattern, insert an oscillator, bypass mixer gates or queue late taps.
const tapPad=$('expressive-pad'),tapTarget=$('expressive-target'),tapVoices=$('expressive-voices'),tapDecay=$('expressive-decay'),tapReadout=$('expressive-readout'),tapProfile=StudioCore.createTapProfile();
// A take is staged, never written into the running score until Apply.
const arm=$('tap-arm'),applyTake=$('tap-apply'),discard=$('tap-cancel'),undoTake=$('tap-undo'),captureStatus=$('tap-capture-status');
let take=null,heldTap=null,padPointer=null;const takeLabel='live polyphonic take';
const scoreKey=t=>JSON.stringify(StudioCore.tapScoreSnapshot(t));
// A transaction spans both expressive lanes, each using its own clock and snapshot.
function sessionValid(q){return q&&q.state===state&&!resetting&&!restoreQueue.busy()&&!recallQueue.pending&&!arrangementChain.active&&!arrangementStarting;}
function laneValid(q){return q.track===state.tracks[q.id]&&q.key===scoreKey(q.track)}
function touched(q){return [...q.lanes.values()].filter(l=>l.hits.size)}
function clockValid(q){return sessionValid(q)&&q.bpm===state.bpm&&q.clock===clockStats}
function refreshTake(message){arm.disabled=!!take;applyTake.disabled=!take||!touched(take).length;discard.disabled=!take;window.refreshScoreHistory?.();if(message)captureStatus.textContent=message;}
function cancelTake(message='Take discarded'){take=null;heldTap=null;refreshTake(message)}
function takeSummary(){const lanes=touched(take);return lanes.length?'Captured · '+lanes.map(l=>l.track.name+' '+[...l.hits.keys()].sort((a,b)=>a-b).map(j=>j+1).join(',')).join(' / ')+' · Apply or Discard':'Capturing · Suture / Orbital Tissue · switch target freely';}
arm.onclick=()=>{const id=+tapTarget.value;if(!running||!modules[id]?.started||engine.context?.state!=='running'||resetting||restoreQueue.busy()||recallQueue.pending||arrangementChain.active||arrangementStarting)return refreshTake('Start the instrument and pattern; finish any recall or arrangement first.');take={state,bpm:state.bpm,clock:clockStats,lanes:new Map([1,2].map(id=>{const track=state.tracks[id];return [id,{id,track,key:scoreKey(track),hits:new Map()}]}))};refreshTake(takeSummary());tapPad.focus();};
function captureTap(id,gesture,now,mask,explicit=false,holdKey=null,decay){if(!take)return;const l=take.lanes.get(id);if(!l||!clockValid(take)||!running||!laneValid(l)||!touched(take).every(laneValid)){cancelTake('Take discarded · clock, lane or session changed');return;}consumeClock(now);if(!clockValid(take)||!laneValid(l)||!touched(take).every(laneValid)){cancelTake('Take discarded · recall or score changed');return;}const event=playedGateEvent,t=event?.tracks[id];if(!t||t.cycle!==l.track.cycle||t.phase!==l.track.phase||t.division!==l.track.division)return;const j=StudioCore.tapLaneStep(t,event,now);if(j===null)return;l.hits.set(j,StudioCore.tapHit(l.hits.get(j),gesture.strength,mask,explicit,decay));if(holdKey&&!heldTap)heldTap={key:holdKey,take,id,l,gesture,mask,explicit,decay,start:now,events:[event],recoveries:clockStats.recoveries};refreshTake(takeSummary());}
// Scheduler hook: retain immutable played snapshots only while a key is held.
// At most one cycle of the slowest lane (plus initial interval) is needed.
globalThis.collectTakeBoundary=event=>{if(heldTap&&heldTap.events.length<132)heldTap.events.push(event)};
function finishHeldTap(key){
 const h=heldTap;if(!h||h.key!==key)return;
 const now=engine.context?.currentTime;consumeClock(now);heldTap=null;
 if(h.take!==take||!running||!clockValid(take)||!touched(take).every(laneValid)||clockStats.recoveries!==h.recoveries)return;
 for(const j of StudioCore.tapHoldSteps(h.events,h.id,h.start,now))h.l.hits.set(j,StudioCore.tapHit(h.l.hits.get(j),h.gesture.strength,h.mask,h.explicit,h.decay));
 refreshTake(takeSummary());
}
applyTake.onclick=()=>{finishBrush();if(!clockValid(take)){cancelTake('Take discarded · score or clock changed');return;}const lanes=touched(take);if(!lanes.length)return;if(!lanes.every(l=>laneValid(l)&&modules[l.id]?.started)){cancelTake('Take discarded · score or instrument changed');return;}const changes=lanes.map(l=>({...l,after:StudioCore.mergeTapScore(l.track,l.hits)})),tx=scoreHistory.begin(state);for(const l of changes)Object.assign(l.track,l.after);take=null;heldTap=null;const changed=commitScore(tx,takeLabel);scoreLane=+tapTarget.value;updateTracks();persist();refreshTake(changed?'Applied · '+changes.length+' lane'+(changes.length===1?'':'s')+' · '+changes.reduce((n,l)=>n+l.hits.size,0)+' touched steps · next unscheduled tick':'Take matches current score · no edit');};
discard.onclick=()=>cancelTake();
undoTake.onclick=()=>{if(take||historyBusy()||brush||!scoreHistory.canUndo(state,takeLabel))return;historyMove('undo');};
function resetTap(){heldTap=null;if(padPointer!==null){const id=padPointer;padPointer=null;try{tapPad.releasePointerCapture(id)}catch{}}tapProfile.reset();tapReadout.textContent='Ready';tapPad.style.removeProperty('--tap-strength')}
function selectionMask(id){try{const m=modules[id];return m?.started?StudioCore.noteMaskValue(m.frame.contentWindow.StudioModule.scoreSelectionMask?.()):0}catch{return 0}}
// Update only the option label, not the focus, selection, or gesture history.
function refreshSelectionTarget(){if(!panel.open)return;const opt=tapVoices.querySelector('[value="selection"]'),mask=selectionMask(+tapTarget.value),slots=[1,2,3,4].filter(i=>mask&(1<<(i-1)));const label='Canvas selection · '+(slots.length?slots.join(' + '):'no assigned slots');if(opt.textContent!==label)opt.textContent=label}
setInterval(refreshSelectionTarget,250);panel.addEventListener('toggle',refreshSelectionTarget);tapTarget.addEventListener('change',refreshSelectionTarget);
function playTap(accent=false,holdKey=null){
 if(resetting||restoreQueue.busy())return;
 const id=Number(tapTarget.value),m=modules[id];if(!m||![1,2].includes(id))return;
 if(!m.started){if(!m.opening&&!m.activating)openModule(id);resetTap();tapReadout.textContent='Opening instrument · tap again when active';return}
 const ctx=engine.context;
 if(!ctx||ctx.state!=='running'){startAudio();resetTap();tapReadout.textContent='Resuming audio · tap again';return}
 const t=state.tracks[id];if(muted||state.master<=0||t.volume<=0||t.mute||(state.tracks.some(x=>x.solo)&&!t.solo)){resetTap();tapReadout.textContent='Instrument is muted in the mix';return}
 const explicit=tapVoices.value==='selection',mask=explicit?selectionMask(id):StudioCore.noteMaskValue(Number(tapVoices.value));
 if(!mask){resetTap();tapReadout.textContent='Select a voice with an assigned score slot';return}
 const gesture=tapProfile.tap(performance.now(),accent);if(!gesture)return;
 // Read once per onset; held repetitions use the same articulation. Preserve
 // leaves the recorded step unchanged and previews the original native tail.
 const decay=tapDecay.value==='preserve'?undefined:StudioCore.noteDecayValue(Number(tapDecay.value));
 captureTap(id,gesture,ctx.currentTime,mask,explicit,holdKey,decay);
 const at=ctx.currentTime+.012;
 // A captured rest is still valuable; avoid allocating inaudible live sources.
 // Read the same immutable queued gate snapshot used by the audio scheduler.
 let period=gesture.period;
 if(running){consumeClock(ctx.currentTime);let event=playedGateEvent;for(const e of queued){if(e.time>at)break;event=e}const lane=event?.tracks[id];if(!lane||StudioCore.stepGain(lane,StudioCore.gateTickAt(lane,event,at))===0){tapPad.style.setProperty('--tap-strength',String(gesture.strength));tapReadout.textContent=take?'Captured · score gate closed':'Score gate closed · tap on an active step';return}period=Math.min(period,event.duration*StudioCore.clockDivision(lane.division));}
 let n=0;try{n=m.frame.contentWindow.StudioModule.scoreStroke(mask,at,gesture.strength,false,period,running,decay)}catch(e){tapReadout.textContent='Native stroke unavailable';return}
 tapPad.style.setProperty('--tap-strength',String(gesture.strength));
 tapReadout.textContent=n?`${n} voice${n===1?'':'s'} · ${gesture.rate?gesture.rate.toFixed(1)+' taps/s':'first tap'} · ${Math.round(gesture.strength*100)}% accent${running?' · score gates apply':''}`:(running?'No live stroke · score has priority or slots/mute unavailable':'No stroke · check assigned slots, native mute or event limit');
 if(n&&headroom.result)clearHeadroom('Performance changed · measure again');
}
// The native canvas owns Space only while explicitly targeting its selection.
// This does not replace the instrument's other shortcuts or change focus globally.
window.StudioAudio.canvasTapEnabled=id=>!resetting&&!restoreQueue.busy()&&panel.open&&!overview&&selected===id&&+tapTarget.value===id&&tapVoices.value==='selection'&&[1,2].includes(id)&&!!modules[id]?.started&&!!modules[id].frame?.contentWindow?.StudioModule?.getSelectionMode?.();
window.StudioAudio.canvasTap=(id,accent)=>{if(!window.StudioAudio.canvasTapEnabled(id))return false;playTap(accent,'canvas:'+id);return true};
window.StudioAudio.canvasTapRelease=id=>{if(window.StudioAudio.canvasTapEnabled(id))finishHeldTap('canvas:'+id);else if(heldTap?.key==='canvas:'+id)heldTap=null};
window.StudioAudio.canvasTapBlur=id=>{if(+tapTarget.value===id)resetTap()};
tapPad.addEventListener('keydown',e=>{
 if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||!(e.key.length===1||e.key==='Enter'))return;
 e.preventDefault();e.stopPropagation();if(!e.repeat)playTap(e.shiftKey,e.code||e.key);
});
tapPad.addEventListener('keyup',e=>{finishHeldTap(e.code||e.key);if(e.key===' '||e.key==='Enter')e.preventDefault()});
// Pointer starts the same staged onset/hold transaction as a key. Capturing the
// pointer preserves the release outside the pad. Cancellation keeps onset only.
tapPad.addEventListener('pointerdown',e=>{
 if(e.button!==0||e.isPrimary===false||padPointer!==null)return;
 e.preventDefault();tapPad.focus({preventScroll:true});padPointer=e.pointerId;
 try{tapPad.setPointerCapture(e.pointerId)}catch{padPointer=null;playTap(e.shiftKey);return}
 playTap(e.shiftKey,'pointer:'+e.pointerId);
});
tapPad.addEventListener('pointerup',e=>{
 if(padPointer!==e.pointerId)return;padPointer=null;finishHeldTap('pointer:'+e.pointerId);
});
for(const type of ['pointercancel','lostpointercapture'])tapPad.addEventListener(type,e=>{
 if(padPointer!==e.pointerId)return;padPointer=null;if(heldTap?.key==='pointer:'+e.pointerId)heldTap=null;
});
// Physical clicks follow pointerdown; detail 0 is keyboard/assistive/programmatic activation.
tapPad.addEventListener('click',e=>{if(e.detail===0)playTap(e.shiftKey)});
window.addEventListener('blur',()=>{if(padPointer!==null)resetTap()});
tapDecay.addEventListener('change',resetTap);tapVoices.addEventListener('change',resetTap);tapPad.addEventListener('blur',resetTap);tapTarget.addEventListener('change',()=>{resetTap();if(take)refreshTake(takeSummary())});
panel.addEventListener('toggle',()=>{if(!panel.open){resetTap();if(take)cancelTake('Take discarded · panel closed')}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetTap()});
// Editing the active portion of a lane never erases hidden steps outside its own cycle.
const euclidTarget=$('euclid-target'),euclidPulses=$('euclid-pulses'),euclidPhase=$('euclid-phase'),euclidButton=$('euclid');
function refreshEuclidTarget(){
 const t=state.tracks[scoreLane],native=Array.isArray(t.noteMask);
 $('euclid-target-control').hidden=!native;
 if(!native)euclidTarget.value='gates';
 const voice=euclidTarget.value!=='gates',n=voice?t.steps.slice(0,t.cycle).filter(Boolean).length:t.cycle;
 euclidPulses.max=String(n);
 $('euclid-phase-control').hidden=!voice;
 euclidPhase.max=String(Math.max(0,n-1));
 euclidPhase.disabled=n<=1;
 if(voice&&Number(euclidPhase.value)>n-1)euclidPhase.value=String(Math.max(0,n-1));
 euclidButton.textContent=voice?'Voice Euclid':'Euclid';
 euclidButton.title=voice?'Distribute Voice '+euclidTarget.value+' across '+n+' enabled gates; other marks unchanged':'Distribute lane gates across the active cycle';
 euclidButton.setAttribute('aria-label',voice?'Generate Euclidean rhythm for Voice '+euclidTarget.value:'Generate Euclidean lane gates');
}
euclidTarget.onchange=refreshEuclidTarget;
euclidButton.onclick=()=>{
 const t=state.tracks[scoreLane],slot=Number(euclidTarget.value),voice=Array.isArray(t.noteMask)&&slot>=1&&slot<=4;
 if(historyBusy()&&!(voice&&liveVoiceEditable()))return alertStatus('Finish the active arrangement or recall before generating rhythm');
 const n=voice?t.steps.slice(0,t.cycle).filter(Boolean).length:t.cycle,k=Math.max(0,Math.min(n,Math.round(Number(euclidPulses.value)||0)));
 if(voice&&!n)return alertStatus(t.name+' · enable gates before generating voice strokes');
 const phase=voice?Math.max(0,Math.min(n-1,Math.round(Number(euclidPhase.value)||0))):0;
 if(voice){t.noteMask=StudioCore.euclidVoice(t,slot,k,phase);euclidPhase.value=String(phase)}else t.steps=StudioCore.euclid(t,k);
 euclidPulses.value=k;updateTracks();alertStatus(t.name+' · '+(voice?'Voice '+slot+' · offset '+phase+' · ':'')+k+' / '+n+' pulses'+(liveVoiceEditable()&&voice?' · current cue only':''));
};
const rotationScope=$('score-rotate-scope');
const voiceScopes=['voice-1','voice-2','voice-3','voice-4'];
const voiceScopeSlot=()=>voiceScopes.indexOf(rotationScope.value)+1;
const carryVoiceButton=$('score-carry-voice'),voicePulseControl=$('voice-pulse-control'),voicePulse=$('voice-pulse'),voicePulsePhaseControl=$('voice-pulse-phase-control'),voicePulsePhase=$('voice-pulse-phase');
function refreshVoicePulse(){
 const t=state.tracks[scoreLane],slot=voiceScopeSlot(),visible=!!slot&&Array.isArray(t?.voicePulse);
 voicePulseControl.hidden=!visible;voicePulse.disabled=!visible||scoreTransitionBlocked();
 const divider=StudioCore.voicePulseValue(t?.voicePulse?.[slot-1]);
 voicePulse.value=String(divider);
 voicePulsePhaseControl.hidden=!visible||divider===1;voicePulsePhase.disabled=voicePulse.disabled||divider===1;
 for(const opt of voicePulsePhase.options)opt.disabled=Number(opt.value)>=divider;
 voicePulsePhase.value=String(StudioCore.voicePulsePhaseValue(t?.voicePulsePhase?.[slot-1],divider));
}
voicePulse.onchange=()=>{
 const t=state.tracks[scoreLane],slot=voiceScopeSlot(),n=StudioCore.voicePulseValue(Number(voicePulse.value));
 if(!slot||!Array.isArray(t?.voicePulse)||scoreTransitionBlocked()||(historyBusy()&&!liveVoiceEditable())){refreshVoicePulse();return;}
 window.performScoreEdit('Voice '+slot+' pulse',()=>{
  t.voicePulse=t.voicePulse.map((v,i)=>i===slot-1?n:v);t.voicePulsePhase=t.voicePulsePhase.map((p,i)=>i===slot-1?StudioCore.voicePulsePhaseValue(p,n):p);updateTracks();persist();
  alertStatus(t.name+' · Voice '+slot+' · '+(n===1?'every step':'every '+n+' lane steps')+' · next unscheduled tick');
 });
};
voicePulsePhase.onchange=()=>{
 const t=state.tracks[scoreLane],slot=voiceScopeSlot(),divider=StudioCore.voicePulseValue(t?.voicePulse?.[slot-1]),p=Number(voicePulsePhase.value);
 if(!slot||!Array.isArray(t?.voicePulsePhase)||divider===1||p!==StudioCore.voicePulsePhaseValue(p,divider)||scoreTransitionBlocked()||(historyBusy()&&!liveVoiceEditable())){refreshVoicePulse();return;}
 window.performScoreEdit('Voice '+slot+' pulse offset',()=>{t.voicePulsePhase=t.voicePulsePhase.map((v,i)=>i===slot-1?p:v);updateTracks();persist();alertStatus(t.name+' · Voice '+slot+' · offset '+p+' · next unscheduled tick');});
};
// Carry is transient performance state, not part of a stored score or variation.
const carryScopeLabels={accents:'Accents',motion:'Motion',decay:'Decay','voice-1':'Voice 1 rhythm','voice-2':'Voice 2 rhythm','voice-3':'Voice 3 rhythm','voice-4':'Voice 4 rhythm'};
function heldCarryScopes(i){
 if(!arrangementChain.active)return [];
 const keys=[];
 if(carriedAccents[i])keys.push('accents');
 if(carriedMotion[i])keys.push('motion');
 if(Array.isArray(state.tracks[i]?.noteMask)){
  if(carriedDecay[i])keys.push('decay');
  for(let j=0;j<4;j++)if(carriedVoices[i]&(1<<j))keys.push(voiceScopes[j]);
 }
 return keys;
}
function refreshCarryOverview(){
 const laneSelect=$('score-lane');let selectedKeys=[];
 for(const m of modules){
  const keys=heldCarryScopes(m.i),count=keys.length,description=keys.map(k=>carryScopeLabels[k]).join(', ');
  if(m.i===scoreLane)selectedKeys=keys;
  const option=laneSelect.options[m.i],badge=trackEls[m.i]?.carryBadge;
  if(option){const label=m.name+(count?' · '+count+' held':'');if(option.textContent!==label)option.textContent=label;}
  if(badge){const label=count?'C'+count:'',title=count?'Carried across cues: '+description:'';if(badge.textContent!==label)badge.textContent=label;if(badge.title!==title)badge.title=title;if(badge.hidden===!!count)badge.hidden=!count;}
 }
 for(const [key,base] of Object.entries(carryScopeLabels)){
  const option=rotationScope.querySelector('option[value="'+key+'"]'),label=base+(selectedKeys.includes(key)?' · held':'');
  if(option.textContent!==label)option.textContent=label;
 }
}
function refreshCarryVoice(){
 refreshCarryOverview();refreshVoicePulse();
 const accents=rotationScope.value==='accents',motion=rotationScope.value==='motion',decay=rotationScope.value==='decay',slot=voiceScopeSlot(),bit=slot?1<<(slot-1):0,held=accents?carriedAccents[scoreLane]:motion?carriedMotion[scoreLane]:decay?carriedDecay[scoreLane]:!!(carriedVoices[scoreLane]&bit);
 const visible=(accents||motion||((decay||!!bit)&&Array.isArray(state.tracks[scoreLane]?.noteMask)))&&arrangementChain.active;
 carryVoiceButton.hidden=!visible;carryVoiceButton.disabled=!visible||!liveVoiceEditable();
 carryVoiceButton.setAttribute('aria-pressed',String(held));
 carryVoiceButton.textContent=held?'Release carry':accents?'Carry accents':motion?'Carry motion':decay?'Carry decay':'Carry voice';
 carryVoiceButton.title=accents?(held?'Release accents at next cue; current dynamics stay':'Carry grid dynamics across cues; destination gates and clocks still apply'):motion?(held?'Release stereo motion at next cue; current motion stays':'Carry stereo motion across cues; destination base pan and clocks still apply'):decay?(held?'Release decay at next cue; current articulation stays':'Carry grid decay across cues; destination gates, masks and clocks still apply'):(held?'Release Voice '+slot+' at the next cue; current rhythm stays':'Carry Voice '+slot+' grid rhythm across cues; destination gates, clocks and pulse dividers still apply');
}
carryVoiceButton.onclick=()=>{
 if(!liveVoiceEditable())return;
 if(rotationScope.value==='accents'){
  carriedAccents[scoreLane]=!carriedAccents[scoreLane];refreshCarryVoice();
  return alertStatus(state.tracks[scoreLane].name+' · accents '+(carriedAccents[scoreLane]?'carried across cues':'released · next cue restores saved dynamics'));
 }
 if(rotationScope.value==='motion'){
  carriedMotion[scoreLane]=!carriedMotion[scoreLane];refreshCarryVoice();
  return alertStatus(state.tracks[scoreLane].name+' · stereo motion '+(carriedMotion[scoreLane]?'carried across cues':'released · next cue restores saved motion'));
 }
 if(!Array.isArray(state.tracks[scoreLane]?.noteMask))return;
 if(rotationScope.value==='decay'){
  carriedDecay[scoreLane]=!carriedDecay[scoreLane];refreshCarryVoice();
  return alertStatus(state.tracks[scoreLane].name+' · decay '+(carriedDecay[scoreLane]?'carried across cues':'released · next cue restores saved decay'));
 }
 const slot=voiceScopeSlot();if(!slot)return;
 const bit=1<<(slot-1);carriedVoices[scoreLane]^=bit;refreshCarryVoice();
 alertStatus(state.tracks[scoreLane].name+' · Voice '+slot+((carriedVoices[scoreLane]&bit)?' carried across cues':' released · next cue restores saved rhythm'));
};
function refreshRotationScope(){
 refreshEuclidTarget();
 const native=Array.isArray(state.tracks[scoreLane]?.noteMask);
 for(const key of ['voices','decay',...voiceScopes])rotationScope.querySelector('option[value="'+key+'"]').disabled=!native;
 if(!native&&['voices','decay',...voiceScopes].includes(rotationScope.value))rotationScope.value='phrase';
 const scope=rotationScope.value;
 refreshCarryVoice();
 // Density tools are lane-wide except when a single native voice is targeted.
 for(const [id,verb] of [['fill','Fill'],['clear','Clear'],['random','Scatter'],['score-invert','Invert']]){
  const b=$(id),decay=scope==='decay',accents=scope==='accents',action=decay?{fill:'Long',clear:'Natural',random:'Scatter','score-invert':'Invert'}[id]:accents?{fill:'Full',clear:'Soft',random:'Scatter','score-invert':'Invert'}[id]:verb;
  const label=decay?action+' note decay':accents?action+' hit accents':voiceScopeSlot()?verb+' Voice '+voiceScopeSlot()+' rhythm':verb+' lane gates';b.textContent=action;b.title=label;b.setAttribute('aria-label',label);
 }
 const mirror=$('score-reverse'),mirrorLabel=voiceScopeSlot()?'Mirror Voice '+voiceScopeSlot()+' rhythm':{phrase:'Mirror phrase',accents:'Mirror enabled hit accents',voices:'Mirror assigned chords',decay:'Mirror note decay',motion:'Mirror stereo motion'}[scope];mirror.title=mirrorLabel;mirror.setAttribute('aria-label',mirrorLabel);
 for(const [id,direction] of [['score-rotate-back','left'],['rotate','right']]){const b=$(id);b.title=voiceScopeSlot()?'Rotate Voice '+voiceScopeSlot()+' rhythm '+direction:scope==='decay'?'Rotate note decay '+direction:scope==='voices'?'Rotate assigned chords '+direction:scope==='accents'?'Rotate enabled hit accents '+direction:scope==='motion'?'Rotate stereo motion '+direction:'Rotate cycle '+direction;b.setAttribute('aria-label',b.title)}
}
window.refreshRotationScope=refreshRotationScope;
rotationScope.onchange=refreshRotationScope;refreshRotationScope();
function rotateAccents(direction){
 if(historyBusy()&&!liveVoiceEditable())return alertStatus('Wait for the cue transition or recall before shifting accents');
 const t=state.tracks[scoreLane],next=StudioCore.rotateHitAccents(t,direction);
 if(next.every((v,i)=>v===t.accents[i]))return alertStatus(t.name+' · no distinct hit accents to shift');
 t.accents=next;updateTracks();alertStatus(t.name+' · hit accents '+(direction==='reverse'?'mirrored':'shifted '+direction)+' · next unscheduled tick');
}
function editAccents(kind){
 if(historyBusy()&&!liveVoiceEditable())return alertStatus('Wait for the cue transition or recall before editing accents');
 const t=state.tracks[scoreLane],next=StudioCore.editHitAccents(t,kind);
 if(next.every((v,i)=>v===t.accents[i]))return alertStatus(t.name+' · no accent change');
 t.accents=next;updateTracks();alertStatus(t.name+' · hit accents '+{fill:'full',clear:'soft',invert:'inverted',random:'scattered'}[kind]+' · next unscheduled tick'+(liveVoiceEditable()?(carriedAccents[scoreLane]?' · carried across cues':' · current cue only'):''));
}
function rotateVoices(direction){
 if(historyBusy())return alertStatus('Finish the active arrangement or recall before shifting voices');
 const t=state.tracks[scoreLane],next=StudioCore.rotateHitVoices(t,direction);
 if(!next||next.every((v,i)=>v===t.noteMask[i]))return alertStatus(t.name+' · no distinct assigned chords to shift');
 t.noteMask=next;updateTracks();alertStatus(t.name+' · assigned chords '+(direction==='reverse'?'mirrored':'shifted '+direction)+' · next unscheduled tick');
}
function editVoiceRhythm(kind){
 if(historyBusy()&&!liveVoiceEditable())return alertStatus('Wait for the cue transition or recall before editing voice rhythm');
 const t=state.tracks[scoreLane],slot=voiceScopeSlot(),next=StudioCore.editVoiceRhythm(t,slot,kind);
 if(!next||next.every((v,i)=>v===t.noteMask[i]))return alertStatus(t.name+' · Voice '+slot+' · no rhythm change');
 t.noteMask=next;updateTracks();alertStatus(t.name+' · Voice '+slot+' rhythm '+{fill:'filled',clear:'cleared',invert:'inverted',random:'scattered'}[kind]+' · next unscheduled tick'+(liveVoiceEditable()?' · current cue only':''));
}
function editDecay(kind){
 if(historyBusy()&&!liveVoiceEditable())return alertStatus('Wait for the cue transition or recall before editing note decay');
 const t=state.tracks[scoreLane],next=StudioCore.editHitDecay(t,kind);
 if(!next||next.every((v,i)=>v===t.noteDecay[i]))return alertStatus(t.name+' · no note decay change');
 t.noteDecay=next;updateTracks();alertStatus(t.name+' · note decay '+{fill:'long',clear:'natural',invert:'inverted',random:'scattered'}[kind]+' · next unscheduled tick'+(liveVoiceEditable()?(carriedDecay[scoreLane]?' · carried across cues':' · current cue only'):''));
}
for(const [id,kind] of [['fill','fill'],['clear','clear'],['random','random']]){
 const b=$(id),original=b.onclick;b.onclick=e=>rotationScope.value==='decay'?editDecay(kind):rotationScope.value==='accents'?editAccents(kind):voiceScopeSlot()?editVoiceRhythm(kind):original.call(b,e);
}
function rotateVoiceRhythm(direction){
 if(historyBusy()&&!liveVoiceEditable())return alertStatus('Wait for the cue transition or recall before shifting voice rhythm');
 const t=state.tracks[scoreLane],slot=voiceScopeSlot(),next=StudioCore.rotateVoiceRhythm(t,slot,direction);
 if(!next||next.every((v,i)=>v===t.noteMask[i]))return alertStatus(t.name+' · Voice '+slot+' · no distinct rhythm to shift');
 t.noteMask=next;updateTracks();alertStatus(t.name+' · Voice '+slot+' rhythm '+(direction==='reverse'?'mirrored':'shifted '+direction)+' · next unscheduled tick'+(liveVoiceEditable()?' · current cue only':''));
}
function rotateDecay(direction){
 if(historyBusy()&&!liveVoiceEditable())return alertStatus('Wait for the cue transition or recall before shifting note decay');
 const t=state.tracks[scoreLane],next=StudioCore.rotateHitDecay(t,direction);
 if(!next||next.every((v,i)=>v===t.noteDecay[i]))return alertStatus(t.name+' · no distinct note decays to shift');
 t.noteDecay=next;updateTracks();alertStatus(t.name+' · note decay '+(direction==='reverse'?'mirrored':'shifted '+direction)+' · next unscheduled tick');
}
function rotateMotion(direction){
 if(historyBusy()&&!liveVoiceEditable())return alertStatus('Wait for the cue transition or recall before shifting stereo motion');
 const t=state.tracks[scoreLane],next=StudioCore.transformPanMotion(t,direction);
 if(next.every((v,i)=>v===t.panMotion[i]))return alertStatus(t.name+' · no distinct stereo motion to shift');
 t.panMotion=next;updateTracks();alertStatus(t.name+' · stereo motion '+(direction==='reverse'?'mirrored':'shifted '+direction)+' · next unscheduled tick'+(liveVoiceEditable()?(carriedMotion[scoreLane]?' · carried across cues':' · current cue only'):''));
}
$('rotate').onclick=()=>{if(resetting)return;if(voiceScopeSlot())return rotateVoiceRhythm('right');if(rotationScope.value==='decay')return rotateDecay('right');if(rotationScope.value==='voices')return rotateVoices('right');if(rotationScope.value==='accents')return rotateAccents('right');if(rotationScope.value==='motion')return rotateMotion('right');const t=state.tracks[scoreLane];t.accents=StudioCore.transformAccents(t,'right');t.panMotion=StudioCore.transformPanMotion(t,'right');if(t.noteMask){t.noteMask=StudioCore.transformNoteMask(t,'right');t.noteDecay=StudioCore.transformNoteDecay(t,'right');}t.steps=StudioCore.rotateCycle(t);updateTracks();alertStatus(t.name+' · cycle rotated')};
// Score view and active lane are independent of instrument focus.
const seq=document.querySelector('.sequencer'), view=$('score-view'), page=$('score-page'), lane=$('score-lane');
modules.forEach(m=>{const o=document.createElement('option');o.value=m.i;o.textContent=m.name;lane.append(o)});
lane.value=String(scoreLane);lane.onchange=()=>{scoreLane=+lane.value;updateTracks()};
const narrow=matchMedia('(max-width: 980px)'),phone=matchMedia('(max-width: 600px)');let viewChosen=false,pageChosen=false;
function setView(){seq.dataset.scoreView=view.value;seq.dataset.scorePage=page.value;$('score-page-control').hidden=view.value==='mixer'}
function responsive(){if(!viewChosen)view.value=narrow.matches?'score':'both';if(!pageChosen)page.value=phone.matches?'first':'all';setView()}
view.onchange=()=>{viewChosen=true;setView()};page.onchange=()=>{pageChosen=true;setView()};narrow.addEventListener('change',responsive);phone.addEventListener('change',responsive);responsive();
for(const [id,kind] of [['score-invert','invert'],['score-reverse','reverse'],['score-rotate-back','left']])$(id).onclick=()=>{if(resetting)return;if(kind==='invert'&&rotationScope.value==='decay')return editDecay(kind);if(kind==='invert'&&rotationScope.value==='accents')return editAccents(kind);if(kind==='invert'&&voiceScopeSlot())return editVoiceRhythm(kind);if((kind==='left'||kind==='reverse')&&voiceScopeSlot())return rotateVoiceRhythm(kind);if((kind==='left'||kind==='reverse')&&rotationScope.value==='decay')return rotateDecay(kind);if((kind==='left'||kind==='reverse')&&rotationScope.value==='voices')return rotateVoices(kind);if((kind==='left'||kind==='reverse')&&rotationScope.value==='accents')return rotateAccents(kind);if((kind==='left'||kind==='reverse')&&rotationScope.value==='motion')return rotateMotion(kind);const t=state.tracks[scoreLane];t.accents=StudioCore.transformAccents(t,kind);t.panMotion=StudioCore.transformPanMotion(t,kind);if(t.noteMask){t.noteMask=StudioCore.transformNoteMask(t,kind);t.noteDecay=StudioCore.transformNoteDecay(t,kind);}t.steps=StudioCore.transformCycle(t,kind);updateTracks();persist();alertStatus(t.name+' · '+kind)};
// Paint on/off states across the matrix. Preserve ordinary keyboard activation.
const tracks=$('tracks');let brush=null,suppress=0;
// Bounded score history: one entry per gesture or transformation.
const scoreHistory=StudioCore.createScoreHistory(),scoreUndo=$('score-undo'),scoreRedo=$('score-redo');
// A queued variation owns the next score; never edit a departing grid after recall is armed.
function scoreTransitionBlocked(){return resetting||restoreQueue.busy()||!!recallQueue.pending||arrangementStarting;}
function historyBusy(){return scoreTransitionBlocked()||arrangementChain.active;}
// A live voice edit is allowed only after the cue has committed and before the next recall is armed.
// Live and ordinary edits share a chronological history for the current score.
// A new cue replaces state; the history core rejects all stale entries.
function liveVoiceEditable(){return running&&arrangementChain.active&&!!arrangementCurrent&&!resetting&&!restoreQueue.busy()&&!recallQueue.pending&&!arrangementStarting;}
window.refreshScoreHistory=()=>{if(brush&&(!brushValid())){finishBrush();return;}refreshCarryVoice();const live=liveVoiceEditable(),history=scoreHistory,busy=(historyBusy()&&!live)||!!brush;scoreUndo.disabled=busy||!history.canUndo(state);scoreRedo.disabled=busy||!history.canRedo(state);undoTake.disabled=historyBusy()||!!brush||!!take||!scoreHistory.canUndo(state,takeLabel);};
function commitScore(tx,label){const changed=scoreHistory.commit(tx,state,label);window.refreshScoreHistory();return changed;}
window.performScoreEdit=(label,fn)=>{if(scoreTransitionBlocked())return alertStatus('Wait for the cue transition or recall before editing the score');finishBrush();const tx=scoreHistory.begin(state);fn();commitScore(tx,label)};
function historyMove(direction){const live=liveVoiceEditable();if((historyBusy()&&!live)||brush)return;const result=scoreHistory[direction](state);if(!result){window.refreshScoreHistory();return;}updateTracks();persist();alertStatus((direction==='undo'?'Undid ':'Redid ')+result.label+' · next unscheduled tick');if(take&&!touched(take).every(laneValid))cancelTake('Take discarded · score changed by history');else if(!take&&result.label===takeLabel)refreshTake(direction==='undo'?'Take undone · redo in Score':'Take restored · next unscheduled tick');}
scoreUndo.onclick=()=>historyMove('undo');scoreRedo.onclick=()=>historyMove('redo');

function cell(target){const b=target?.closest?.('.step');if(!b||!tracks.contains(b))return null;const i=Number(b.closest('.track').dataset.module),j=Number(b.dataset.step);return {b,i,j}}
function paint(c){if(!c||!brush)return false;const key=c.i+':'+c.j;if(brush.seen.has(key))return false;brush.seen.add(key);StudioCore.brushStep(state.tracks[c.i],c.j,brush.mode);return true}
const pointOf=e=>({x:e.clientX,y:e.clientY});
const layoutKey=()=>seq.dataset.scoreView+':'+seq.dataset.scorePage;
function brushValid(){return brush&&brush.state===state&&brush.layout===layoutKey()&&!scoreTransitionBlocked()}
function sweep(e){
 if(brush?.id!==e.pointerId)return;
 if(!brushValid()){finishBrush();return}
 const next=pointOf(e),a=brush.last;brush.last=next;
 if(a.x===next.x&&a.y===next.y)return;
 let changed=false;
 // A fast diagonal or horizontal drag may skip entire buttons between
 // delivered pointer events. Intersect the actual visible cell geometry,
 // then hit-test to respect clipped scroll areas and overlays.
 for(const [i,row] of trackEls.entries()){
  if(!StudioCore.brushIntersection(a,next,row.row.getBoundingClientRect()))continue;
  for(const [j,b] of row.cells.entries()){
   if(brush.seen.has(i+':'+j))continue;
   const q=StudioCore.brushIntersection(a,next,b.getBoundingClientRect());
   if(q&&document.elementFromPoint(q.x,q.y)?.closest('.step')===b)changed=paint({b,i,j})||changed;
  }
 }
 changed=paint(cell(document.elementFromPoint(next.x,next.y)))||changed;
 if(changed)updateTracks();
}
function finishBrush(){if(!brush)return;const {id,tx}=brush;brush=null;commitScore(tx,'score stroke');persist();suppress=performance.now()+350;try{if(tracks.hasPointerCapture(id))tracks.releasePointerCapture(id)}catch{}}
tracks.addEventListener('pointerdown',e=>{if(e.button!==0)return;const c=cell(e.target);if(!c)return;e.preventDefault();if(scoreTransitionBlocked()){finishBrush();suppress=performance.now()+350;alertStatus('Wait for the cue transition or recall before editing the score');return;}if(brush||e.isPrimary===false)return;const mode=StudioCore.scoreStrokeMode(state.tracks[c.i],c.j,$('score-brush').value);if(mode===null){suppress=performance.now()+350;return;}scoreLane=c.i;brush={id:e.pointerId,state,tx:scoreHistory.begin(state),layout:layoutKey(),last:pointOf(e),mode,seen:new Set()};c.b.focus({preventScroll:true});try{tracks.setPointerCapture(e.pointerId)}catch{}paint(c);updateTracks()},true);
function moveBrush(e){if(brush?.id!==e.pointerId)return;if(e.pointerType==='mouse'&&!(e.buttons&1)){finishBrush();return}const samples=e.getCoalescedEvents?.()||[];for(const sample of samples)sweep(sample);sweep(e)}
function endBrush(e){if(brush?.id!==e.pointerId)return;if(e.type==='pointerup')sweep(e);finishBrush()}
tracks.addEventListener('pointermove',moveBrush);
for(const type of ['pointerup','pointercancel','lostpointercapture'])tracks.addEventListener(type,endBrush);
// Keep ownership even when capture fails; a changed viewport must not draw
// an unintended line through the newly scrolled or resized score.
document.addEventListener('pointermove',e=>{if(!tracks.contains(e.target))moveBrush(e)},true);
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,e=>{if(!tracks.contains(e.target))endBrush(e)},true);
window.addEventListener('blur',finishBrush);window.addEventListener('resize',finishBrush);document.addEventListener('scroll',finishBrush,true);document.addEventListener('visibilitychange',()=>{if(document.hidden)finishBrush()});
tracks.addEventListener('keydown',e=>{const c=cell(e.target);if(!c)return;const move={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];if(!move)return;e.preventDefault();const i=Math.max(0,Math.min(trackEls.length-1,c.i+move[0])),j=Math.max(0,Math.min(15,c.j+move[1]));if(page.value==='first'&&j>=8){page.value='second';setView()}else if(page.value==='second'&&j<8){page.value='first';setView()}scoreLane=i;updateTracks();trackEls[i].cells[j].focus()});
tracks.addEventListener('click',e=>{if(e.detail!==0&&cell(e.target)&&(brush||performance.now()<suppress)){e.preventDefault();e.stopImmediatePropagation()}},true);
for(const [id,label] of [['fill','fill'],['clear','clear'],['random','scatter'],['euclid','Euclidean rhythm'],['rotate','right rotation'],['score-rotate-back','left rotation'],['score-reverse','mirror'],['score-invert','invert']]){
 const b=$(id),fn=b.onclick;b.onclick=e=>{const motionAction=rotationScope.value==='motion'&&['rotate','score-rotate-back','score-reverse'].includes(id);if(motionAction&&liveVoiceEditable()){finishBrush();const tx=scoreHistory.begin(state);fn.call(b,e);commitScore(tx,'live stereo motion '+label);return;}const voiceAction=id==='euclid'?Array.isArray(state.tracks[scoreLane]?.noteMask)&&euclidTarget.value!=='gates':!!voiceScopeSlot();const decayAction=id!=='euclid'&&rotationScope.value==='decay',accentAction=id!=='euclid'&&rotationScope.value==='accents';if((decayAction||accentAction)&&liveVoiceEditable()){finishBrush();const tx=scoreHistory.begin(state);fn.call(b,e);commitScore(tx,(accentAction?'live hit accents ':'live note decay ')+label);return;}if(voiceAction&&liveVoiceEditable()){finishBrush();const tx=scoreHistory.begin(state);fn.call(b,e);commitScore(tx,'live voice '+label);const slot=id==='euclid'?Number(euclidTarget.value):voiceScopeSlot();if(carriedVoices[scoreLane]&(1<<(slot-1)))alertStatus(state.tracks[scoreLane].name+' · Voice '+slot+' rhythm carried across cues');return;}window.performScoreEdit(accentAction?'hit accents '+label:decayAction?'note decay '+label:voiceScopeSlot()&&['fill','clear','random','score-invert'].includes(id)?'Voice '+voiceScopeSlot()+' rhythm '+label:['rotate','score-rotate-back','score-reverse'].includes(id)&&rotationScope.value!=='phrase'?((voiceScopeSlot()?'Voice '+voiceScopeSlot()+' rhythm':{decay:'note decay',voices:'assigned chord',motion:'stereo motion',accents:'hit accent'}[rotationScope.value])+(id==='score-reverse'?' mirror':' shift')):id==='euclid'&&euclidTarget.value!=='gates'?'Voice '+euclidTarget.value+' Euclidean rhythm':label,()=>{fn.call(b,e);persist()});};
}
for(const b of [...stepLabels,...trackEls.flatMap(t=>t.cells)]){const fn=b.onclick;b.onclick=e=>window.performScoreEdit('step edit',()=>fn.call(b,e))}
seq.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||e.repeat||!e.target.closest('.step,.step-label,.score-toolbar button'))return;const key=e.key.toLowerCase(),direction=key==='z'?(e.shiftKey?'redo':'undo'):key==='y'?'redo':null;if(!direction)return;e.preventDefault();e.stopPropagation();historyMove(direction)});
window.refreshScoreHistory();

})();
