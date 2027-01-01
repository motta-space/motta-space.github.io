'use strict';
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
const $=id=>document.getElementById(id);
const {names,short,colors,defaultTracks,defaultFX,sanitize,nextBeat,laneStep,stepGain,createEngine}=StudioCore;
const num=i=>String(i+1).padStart(2,'0'), previewPath=i=>'lab/constil8t0r-lab-'+num(i)+(i<2?'-study.png':'-preview.png');
const standalonePath=i=>'studio-modules/constil8t0r-lab-'+num(i)+'.html';
const modules=names.map((name,i)=>({name,i,frame:null,ready:false,started:false,opening:false,level:0,tile:null}));
let palettePinned=false,paletteSeeds=StudioTimbre.seeds();
let scoreHarmonyOverride=null;
let entered=false,pendingRhythm=null,pendingScenes=Array(10).fill(null);
// Restore staged scenes one at a time; cancelling never discards a scene.
function createSceneRestoreQueue({prepare,restore,render=()=>{}}){
 let active=false,stop=false;
 async function run(ids){
  if(active||!ids.length)return null;
  active=true;stop=false;const result={total:ids.length,done:0,failed:[],cancelled:false,error:null};
  try{
   render({...result,current:null,active,stop});
   if(!await prepare())throw Error('Audio could not start');
   for(const id of ids){
    if(stop)break;
    render({...result,current:id,active,stop});
    try{if(await restore(id))result.done++;else result.failed.push(id)}catch(e){result.failed.push(id)}
   }
   result.cancelled=stop;
  }catch(e){result.error=e.message||String(e)}finally{active=false;render({...result,current:null,active,stop})}
  return result;
 }
 return {run,busy:()=>active,stopping:()=>active&&stop,cancel(){if(active){stop=true;return true}return false}};
}
const restoreQueue=createSceneRestoreQueue({
 prepare:async()=>{let timeout;try{return await Promise.race([startAudio(),new Promise(resolve=>timeout=setTimeout(()=>resolve(null),12000))])}finally{clearTimeout(timeout)}},
 restore:restoreStagedModule,
 render(info){restoreInfo=info;updateRestorePanel()}
});
let restoreInfo=null,sessionReview=null;
// Store only the module IDs and original file size, not a second copy of PCM data.
function sessionReadiness(review,scenes,mods){
 const counts={ready:0,waiting:0,failed:0,opening:0,unavailable:0},states={};
 for(const id of review?.ids||[]){const m=mods[id];const status=m.opening||m.activating?'opening':scenes[id]?(m.restoreError?'failed':'waiting'):m.started?'ready':'unavailable';states[id]=status;counts[status]++}
 return {states,...counts,total:review?.ids.length||0};
}
function arrangementReady(plan,bank){const cues=plan.cues.filter(Boolean);return cues.length>0&&cues.every(c=>!!bank[c.variation])}
function arrangementIntent(plan,bank){return arrangementReady(plan,bank)?JSON.stringify([plan,bank]):null}
function mayLaunchRestoredArrangement(result,readiness,intent,currentIntent){
 return !!(intent&&intent===currentIntent&&result&&!result.cancelled&&!result.error&&!result.failed.length&&result.done===result.total&&readiness.total>0&&readiness.ready===readiness.total);
}
const restoreItems=[],recoveryItems=[],recoveryBackups=new WeakSet();
let recoveryTarget=null;
function recoveryBlocked(){return restoreQueue.busy()||running||resetting||arrangementStarting||!!recallQueue.pending||mixRecorder.busy()||modules.some(m=>m.opening||m.activating)}
function failedScene(id){const m=modules[id];return m&&!m.started&&m.restoreError&&pendingScenes[id]||null}
function recoveryAvailable(id,entry){return !!entry&&failedScene(id)===entry&&!recoveryBlocked()}
function exportFailedScene(id){
 const entry=failedScene(id);if(!recoveryAvailable(id,entry))return;
 try{const blob=new Blob([JSON.stringify({format:'IntInt studio scene recovery',version:1,scene:entry})],{type:'application/json'});if(blob.size>StudioCore.sceneLimit)throw Error('Scene exceeds recovery file limit');download(blob,'motta-space-recovery-'+num(id)+'.json');recoveryBackups.add(entry);updateRestorePanel();alertStatus('Recovery download requested · keep this original before replacing '+modules[id].name)}catch(e){alertStatus('Recovery export failed: '+e.message)}
}
function chooseRecovery(id){
 const entry=failedScene(id);if(!recoveryAvailable(id,entry)||!recoveryBackups.has(entry))return;
 recoveryTarget={id,entry};$('recovery-file').value='';$('recovery-file').click();
}
async function readRecovery(file,target){
 if(!file||!target)return;
 const {id,entry}=target;
 try{
  if(!recoveryAvailable(id,entry)||!recoveryBackups.has(entry))throw Error('Recovery target changed or is busy');
  if(file.size>StudioCore.sceneLimit)throw Error('File exceeds 128 MiB');
  const next=StudioCore.recoveryScene(JSON.parse(await file.text()),id);
  if(!recoveryAvailable(id,entry)||!recoveryBackups.has(entry))throw Error('Recovery target changed or is busy');
  if(!confirm('Replace the staged '+modules[id].name+' scene only? Confirm that you saved its original recovery download. The replacement will be staged, not played.'))return;
  pendingScenes[id]=next;modules[id].restoreError='';restoreInfo=null;updateTiles();alertStatus(modules[id].name+' replacement staged · restore it when ready');
 }catch(e){alertStatus('Scene replacement rejected: '+e.message)}
}
function updateRecoveryPanel(blocked){
 for(const m of modules){const row=recoveryItems[m.i];if(!row)continue;const entry=failedScene(m.i);row.box.hidden=!entry;row.backup.disabled=blocked||!entry;row.replace.disabled=blocked||!entry||!recoveryBackups.has(entry);if(entry)row.backup.textContent=recoveryBackups.has(entry)?'Export original again':'Export original';}
}

function makeRestorePanel(){
 for(const m of modules){const b=element('button','small-button restore-scene',m.name);b.type='button';b.onclick=()=>openModule(m.i);$('restore-items').append(b);restoreItems.push(b)}
 for(const m of modules){const box=element('div','restore-actions recovery-row'),label=element('span','restore-size',m.name+' recovery'),backup=element('button','small-button','Export original'),replace=element('button','small-button','Replace from file');box.hidden=true;backup.type=replace.type='button';backup.setAttribute('aria-label','Export original '+m.name+' scene');replace.setAttribute('aria-label','Replace '+m.name+' scene from file');backup.onclick=()=>exportFailedScene(m.i);replace.onclick=()=>chooseRecovery(m.i);box.append(label,backup,replace);$('recovery-items').append(box);recoveryItems.push({box,backup,replace})}
 $('recovery-file').onchange=e=>{const target=recoveryTarget;recoveryTarget=null;void readRecovery(e.target.files[0],target);e.target.value=''};
 $('restore-all').onclick=()=>runRestoreAll(false);$('restore-arrange').onclick=()=>runRestoreAll(true);$('restore-dismiss').onclick=()=>{sessionReview=null;restoreInfo=null;updateRestorePanel()};$('restore-cancel').onclick=()=>{if(restoreQueue.cancel()){$('restore-cancel').disabled=true;$('restore-status').textContent='Stopping after current scene…'}};
 updateRestorePanel();
}
function updateRestorePanel(){
 globalThis.refreshScoreHistory?.();
 globalThis.refreshArrangementPreflight?.();
 globalThis.refreshArrangementHistory?.();
 if(!restoreItems.length)return;
 const count=pendingScenes.filter(Boolean).length,busy=restoreQueue.busy(),opening=modules.some(m=>m.opening||m.activating);
 const summary=sessionReadiness(sessionReview,pendingScenes,modules),blocked=busy||opening||running||resetting||arrangementStarting||!!recallQueue.pending||mixRecorder.busy();
 $('restore-panel').hidden=!count&&!busy&&!sessionReview;
 $('restore-all').hidden=!count&&!busy;$('restore-all').disabled=blocked||!count;
 $('restore-all').textContent='Restore all · '+count;
 const canArrange=!!count&&arrangementReady(arrangementPlan,variations);
 $('restore-arrange').hidden=!count||!canArrange;$('restore-arrange').disabled=blocked||!count;
 $('restore-dismiss').hidden=!!count||busy||opening||!sessionReview;
 $('restore-cancel').hidden=!busy;$('restore-cancel').disabled=restoreQueue.stopping();
 const current=restoreInfo?.current;
 const label=busy?(restoreQueue.stopping()?'Stopping after current scene…':current==null?'Preparing audio…':'Restoring '+modules[current].name+' · '+(restoreInfo.done+restoreInfo.failed.length+1)+' / '+restoreInfo.total):summary.total?summary.ready+' / '+summary.total+' ready · '+summary.waiting+' waiting'+(summary.opening?' · '+summary.opening+' loading':'')+(summary.failed?' · '+summary.failed+' failed, retry':'')+(summary.unavailable?' · '+summary.unavailable+' unavailable':'')+(summary.ready===summary.total?' · session ready':count?' · restoration can start sound':''):count?count+' staged · restoration can start sound':'No instrument scenes in this session';
 if($('restore-status').textContent!==label)$('restore-status').textContent=label;
 $('restore-size').textContent=sessionReview?(sessionReview.bytes/1048576).toFixed(1)+' MiB session file':'';
 updateRecoveryPanel(blocked);
 for(const m of modules){const b=restoreItems[m.i],status=summary.states[m.i]||(pendingScenes[m.i]?'waiting':null);b.hidden=!status;b.disabled=busy||opening||resetting||status==='unavailable';b.dataset.readiness=status||'';b.textContent=(status==='ready'?'✓ ':status==='failed'?'Retry ':status==='opening'?'Opening ':'')+m.name;b.title=m.restoreError||(status==='ready'?'Open restored instrument':status==='unavailable'?'Scene not available':'Restore this saved scene')}
}
async function restoreStagedModule(i){
 const m=modules[i];if(!pendingScenes[i]||m.started)return true;
 m.restoreError='';m.restoring=true;m.opening=true;
 try{
  mountModule(m);
  if(m.frame?.contentWindow?.StudioModule)void activate(m);
  const deadline=performance.now()+30000;
  while(m.opening||m.activating){if(performance.now()>=deadline)throw Error('Scene restore timed out');await new Promise(resolve=>setTimeout(resolve,80))}
  if(!m.started||pendingScenes[i])throw Error(m.restoreError||'Scene could not start');
  return true;
 }catch(e){m.restoreError=e.message||String(e);destroyModule(m);syncEngine();setFrameVisibility();updateCenter();updateTiles();return false}
}
async function runRestoreAll(playArrangement=false){
 if(restoreQueue.busy()||resetting||running||arrangementStarting||recallQueue.pending||mixRecorder.busy()||modules.some(m=>m.opening||m.activating))return alertStatus('Stop transport / recording and finish instrument loading before restoring all');
 const ids=modules.filter(m=>pendingScenes[m.i]&&!m.started).map(m=>m.i);if(!ids.length)return;
 const intent=playArrangement?arrangementIntent(arrangementPlan,variations):null;
 if(playArrangement&&!intent)return alertStatus('Complete the arrangement cues before starting');
 closeMenu();
 const result=await restoreQueue.run(ids);if(!result)return;
 if(result.done){entered=true;updateCenter()}updateTiles();alertStatus(result.error?'Restore paused · '+result.error:'Restored '+result.done+' / '+result.total+(result.failed.length?' · '+result.failed.length+' failed; retry individually':'')+(result.cancelled?' · remaining scenes retained':''));
 if(playArrangement){
  if(mayLaunchRestoredArrangement(result,sessionReadiness(sessionReview,pendingScenes,modules),intent,arrangementIntent(arrangementPlan,variations))&&!running&&!resetting&&!arrangementChain.active&&!arrangementStarting&&!recallQueue.pending&&!mixRecorder.busy()&&!modules.some(m=>m.opening||m.activating))await $('arrangement-run').onclick();
  else alertStatus('Arrangement not started · restoration incomplete, cancelled or arrangement changed. Play manually when ready.');
 }
}
function rhythmAPI(){return modules[8]?.frame?.contentWindow?.StudioModule}
function syncRhythm(){for(let i of [8,9])modules[i]?.frame?.contentWindow?.StudioModule?.transport?.(running,state.bpm)}
let state=sanitize(null),resetting=false,selected=0,scoreLane=0,overview=true,running=false,muted=false,position=-1,step=0,nextTime=0,timer=null,queued=[],observedContext=null;
const alertStatus=t=>$('message').textContent=t;
const nativeAudio=window.AudioContext||window.webkitAudioContext,nativeWorklet=window.AudioWorkletNode;
const engine=createEngine(nativeAudio,{createFX:StudioFX.create,onFXStatus(t){$('fx-status').textContent=t},onChannel(id,ch){
 modules[id].ready=true;updateTiles();if(resetting)engine.fadeChannel(id);else engine.setMix(mixTracks());
 // A newly activated module joins the current and upcoming transport steps.
 if(running){const now=engine.context.currentTime;joinGate(id,ch.seq.gain,now);engine.joinPan(id,playedGateEvent,queued,now)}
 updateCenter();
}});
function persist(){} // Only the explicit Save/Load JSON restores a session.
function updateAudioStatus(){}
function mixTracks(){return state.tracks.map((t,i)=>modules[i].restoring?{...t,mute:true}:t)}
function syncEngine(glide=0,linear=false){invalidateHeadroomMix();validateBalanceUndo();if(resetting)return;engine.setMix(mixTracks(),glide,linear);engine.setMaster(state.master,muted);engine.setFX(state.fx,state.bpm);syncRhythm()}
function getContext(){const audio=engine.ensure();if(audio!==observedContext){observedContext=audio;audio.addEventListener?.('statechange',updateAudioStatus)}updateAudioStatus();syncEngine();return audio}
async function startAudio(){try{const audio=getContext();await audio.resume();updateAudioStatus();return audio}catch(e){alertStatus('Audio could not start: '+e.message);return null}}
// Render-only budget for embedded modules. Never gate simulation or audio timers.
const modulePaintLast=Array(names.length).fill(-Infinity);
function modulePaintDue(id,t){
 if(!Number.isInteger(id)||id<0||id>=names.length||!Number.isFinite(t))return true;
 if(overview||selected!==id){if(t>=modulePaintLast[id]&&t-modulePaintLast[id]<80)return false}
 modulePaintLast[id]=t;return true;
}
window.StudioAudio={
 modulePaintDue,
 harmonyState(){return scoreHarmonyOverride||window.Gravi7yHarmony?.state()},
 sutureScoreVisible(){return state.tracks[2].noteMask.some(Boolean)||$('score-brush').value.startsWith('note-')||$('score-brush').value.startsWith('decay-')},
 tempoState(){return state.bpm},
 clockStats(){return {...clockStats,queued:queued.length,position,nextStep:step}},
 setTempo(v){state.bpm=Math.max(8,Math.min(360,Math.round(+v)||92));$('bpm').value=state.bpm;syncEngine();},
 contextFor(id){if(!Number.isInteger(id)||!modules[id])throw Error('Unknown studio module');getContext();const result=engine.facade(id);syncEngine();return result},
 workletFor(id,name,options){return engine.worklet(id,name,options,nativeWorklet)},
 seedFor(id){return paletteSeeds[id]},
 timbreFor(id,osc,role,fallback){return StudioTimbre.apply(engine.context,osc,id,role,paletteSeeds[id],fallback)},
 showOverview(){showBoard()},
 selectionChanged(){syncSelection()},
 moduleKey(id,key){return moduleKey(id,key)},
 contextMenu(id,x,y,nativeAction){const f=modules[id].frame,r=f.getBoundingClientRect();showMenu(id,r.left+x,r.top+y,nativeAction)},
 closeMenu(){closeMenu()},
 gesture(id,dx,dy){mixGesture(id,dx,dy)},
 escape(){if(!$("context-menu").hidden)closeMenu();else showBoard()}
};
const tileEls=[],trackEls=[],stepLabels=[],fxEls=[],cycleEls=[];
// Reject clock edits while a cue owns the next scheduled score. Never reset the live clock during recall.
function laneClockEditAllowed(){if(!resetting&&!restoreQueue.busy()&&!recallQueue.pending&&!arrangementStarting)return true;updateCycles();$('lane-chance').value=StudioCore.chanceValue(state.tracks[scoreLane].chance);$('lane-phase-lock').checked=keepLanePhase;alertStatus('Wait for the cue transition or recall before editing lane clocks');return false;}
function makeCycles(){for(let i=0;i<names.length;i++){const row=element('div','cycle-row'),name=element('span','cycle-name',names[i]);row.style.setProperty('--c',colors[i]);const length=element('select'),phase=element('select'),division=element('select');division.setAttribute('aria-label',names[i]+' gate step duration');division.title='Gate step duration relative to the shared transport';for(const d of StudioCore.clockRates){const opt=element('option','',StudioCore.clockLabel(d));opt.value=d;division.append(opt)}division.onchange=()=>{if(!laneClockEditAllowed())return;state.tracks[i].division=StudioCore.clockDivision(+division.value);updateTracks();syncStep();persist();alertStatus(names[i]+' · gate step '+StudioCore.clockLabel(state.tracks[i].division)+' · next unscheduled tick')};length.setAttribute('aria-label',names[i]+' cycle length');phase.setAttribute('aria-label',names[i]+' phase offset');for(let n=1;n<=16;n++){const opt=element('option','',n+' steps');opt.value=n;length.append(opt)}length.onchange=()=>{if(!laneClockEditAllowed())return;state.tracks[i].cycle=+length.value;state.tracks[i].phase%=state.tracks[i].cycle;updateTracks();syncStep();alertStatus(names[i]+' · cycle updated; takes effect on the next unscheduled step')};phase.onchange=()=>{if(!laneClockEditAllowed())return;state.tracks[i].phase=+phase.value;updateTracks();syncStep();alertStatus(names[i]+' · phase shifted')};row.append(name,length,phase,division);$('cycle-grid').append(row);cycleEls.push({length,phase,division})}$('lane-phase-lock').onchange=()=>{if(!laneClockEditAllowed())return;keepLanePhase=$('lane-phase-lock').checked;alertStatus(keepLanePhase?'Live rate edits preserve lane phase':'Lanes realign to transport at next unscheduled tick')};$('cycle-reset').onclick=()=>{if(!laneClockEditAllowed())return;liveLaneClock.reset();state.tracks.forEach(t=>{t.cycle=16;t.phase=0;t.division=1});updateTracks();syncStep();persist();alertStatus('All lanes restored to 16 sixteenth-note steps · patterns preserved')}}
function updateCycles(){cycleEls.forEach(({length,phase,division},i)=>{const t=state.tracks[i];length.value=t.cycle;division.value=StudioCore.clockDivision(t.division);if(phase.options.length!==t.cycle){phase.replaceChildren();for(let n=0;n<t.cycle;n++){const opt=element('option','',n?'+'+n:'0 phase');opt.value=n;phase.append(opt)}}phase.value=t.phase});const n=state.tracks.filter(t=>t.cycle!==16||t.phase!==0||StudioCore.clockDivision(t.division)!==1).length;$('cycle-summary').textContent=n?'Lane cycles · '+n+' varied':'Lane cycles'}
function element(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el}
function makeTiles(){modules.forEach(m=>{const box=element('div','module-shell');box.dataset.module=m.i;box.style.setProperty('--c',colors[m.i]);const b=element('button','module');b.type='button';b.style.setProperty('--c',colors[m.i]);b.setAttribute('aria-label','Open '+m.name);const img=element('img');img.src=previewPath(m.i);img.alt='';const live=element('canvas','module-live');live.width=240;live.height=140;live.setAttribute('aria-hidden','true');const strip=element('span','module-clock');for(let j=0;j<16;j++)strip.append(element('i'));const top=element('span','module-top'),n=element('span','',num(m.i)),status=element('span','module-state','Idle');top.append(n,status);const title=element('span','module-name',m.name),kind=element('span','module-kind',short[m.i]),meter=element('span','module-meter'),bar=element('i');meter.append(bar);b.dataset.module=m.i;b.append(img,live,top,strip,title,kind,meter);b.onclick=()=>tileClick(m.i);const power=element('button','module-power','⏻');power.type='button';power.title='Enable or fade out '+m.name;power.setAttribute('aria-label','Enable or mute '+m.name);power.onclick=()=>toggleModule(m.i);const level=element('input','module-level');level.type='range';level.min='0';level.max='1';level.step='.01';level.setAttribute('aria-label',m.name+' tile volume');level.title=m.name+' volume';level.oninput=()=>setVolume(m.i,+level.value);level.ondblclick=()=>setVolume(m.i,.8);box.append(b,power,level);$(m.i<5?'left':'right').append(box);tileEls.push({b,box,status,bar,live,ctx:live.getContext('2d'),strip,power,level});m.tile=b})}
// A compact secondary view of the existing mixer, never a new gain stage.
const balanceRows=[];let balanceReceipt=null;
function validateBalanceUndo(){if(balanceReceipt&&!StudioCore.balanceUndoValid(balanceReceipt,state.tracks))balanceReceipt=null;}
function balanceBlocked(){return resetting||restoreQueue.busy()||!!recallQueue.pending||arrangementStarting;}
function balanceAdjust(id,db){if(balanceBlocked())return;const track=state.tracks[id],before=track.volume,next=StudioCore.balanceStep(before,db);if(next===null)return;
 if(headroom.active||headroom.result)clearHeadroom('Mix changed · measure again');balanceReceipt=null;setVolume(id,next);balanceReceipt={id,track,tracks:state.tracks,volumes:state.tracks.map(t=>t.volume),before};renderBalance();alertStatus(names[id]+' · '+(40*Math.log10(next/before)).toFixed(1)+' dB relative trim');}
function undoBalance(){validateBalanceUndo();if(!balanceReceipt||balanceBlocked())return;const {id,before}=balanceReceipt;if(headroom.active||headroom.result)clearHeadroom('Mix changed · measure again');balanceReceipt=null;setVolume(id,before);renderBalance();alertStatus(names[id]+' · previous level restored');}
function makeBalance(){for(const m of modules){const row=element('div','balance-row');row.style.setProperty('--c',colors[m.i]);const name=element('span','balance-name',m.name),meter=element('span','balance-meter'),bar=element('i'),read=element('output','balance-read'),down=element('button','small-button','−2'),up=element('button','small-button','+2');meter.title='Relative channel activity after pan, mute and sequencer gate; not a calibrated peak meter';meter.setAttribute('aria-hidden','true');meter.append(bar);for(const [b,db] of [[down,-2],[up,2]]){b.type='button';b.setAttribute('aria-label',m.name+' '+(db>0?'+':'')+db+' dB');b.onclick=()=>balanceAdjust(m.i,db)}row.append(name,meter,read,down,up);$('balance-rows').append(row);balanceRows.push({row,bar,read,down,up});} $('balance-undo').onclick=undoBalance;$('balance-menu').ontoggle=renderBalance;}
function renderBalance(){if(!$('balance-menu').open)return;validateBalanceUndo();const blocked=balanceBlocked(),any=state.tracks.some(t=>t.solo),audio=engine.context?.state==='running';balanceRows.forEach((v,i)=>{const t=state.tracks[i],m=modules[i],silent=t.mute||(any&&!t.solo),label=t.volume>0?(40*Math.log10(t.volume)).toFixed(1)+' dB':'−∞ dB',status=!m.started?'idle':silent?'muted':!audio?'paused':'live';const text=label+' · '+status;if(v.read.textContent!==text)v.read.textContent=text;v.bar.style.width=(audio&&m.started&&!silent?Math.min(100,Math.sqrt(Math.max(0,m.level))*100):0)+'%';v.down.disabled=blocked||StudioCore.balanceStep(t.volume,-2)===null;v.up.disabled=blocked||StudioCore.balanceStep(t.volume,2)===null;});$('balance-undo').disabled=blocked||!balanceReceipt;}
function setVolume(i,v){state.tracks[i].volume=v;const t=trackEls[i],tile=tileEls[i];t.level.value=v;t.out.textContent=Math.round(v*100);tile.level.value=v;tile.level.style.setProperty('--fill',Math.round(v*100)+'%');syncEngine();persist()}
function setMute(i,mute){state.tracks[i].mute=mute;syncEngine();updateTracks();updateTiles();persist()}
function toggleModule(i){const m=modules[i];if(resetting||restoreQueue.busy())return;if(!m.started){if(!pendingScenes[i])setMute(i,false);openModule(i)}else{setMute(i,!state.tracks[i].mute)}}
function tileClick(i){if(resetting)return;const m=modules[i];if(m.started&&!overview&&selected===i){toggleModule(i);return}openModule(i)}
function makeTracks(){for(let step=0;step<16;step++){let label=element('button','step-label quick-reset',String(step+1));label.type='button';label.title='Toggle step '+(step+1)+' across all lanes';label.setAttribute('aria-label',label.title);label.onclick=()=>{let on=!state.tracks.every(t=>t.steps[step]);state.tracks.forEach(t=>t.steps[step]=on);updateTracks();persist();alertStatus('Step '+(step+1)+' · '+(on?'all lanes enabled':'all lanes off'))};$('step-numbers').append(label);stepLabels.push(label)}
 modules.forEach(m=>{const i=m.i,row=element('div','track');row.dataset.module=i;row.style.setProperty('--c',colors[i]);const name=element('button','track-title');name.type='button';const cycleBadge=element('span','track-cycle','16');const carryBadge=element('span','track-carry');carryBadge.hidden=true;carryBadge.setAttribute('aria-hidden','true');name.append(element('span','track-number',num(i)),element('span','track-name',m.name),carryBadge,cycleBadge);name.title='Open '+m.name;name.onclick=()=>openModule(i);const stepGroup=element('div','steps'),cells=[];for(let j=0;j<16;j++){let b=element('button','step');b.type='button';b.dataset.step=j;b.title=m.name+' · step '+(j+1);b.setAttribute('aria-label',b.title);const motion=element('span','step-pan-motion');motion.setAttribute('aria-hidden','true');b.append(motion);if(state.tracks[i].noteMask){const notes=element('span','step-note-mask');notes.setAttribute('aria-hidden','true');b.append(notes)}b.onclick=()=>{scoreLane=i;if(resetting||restoreQueue.busy())return;StudioCore.brushStep(state.tracks[i],j,$('score-brush').value);updateTracks();persist()};stepGroup.append(b);cells.push(b)}
 const volume=element('label','level-control'),level=element('input'),out=element('output');level.type='range';level.min='0';level.max='1';level.step='.01';level.setAttribute('aria-label',m.name+' level');volume.append(level,out);level.oninput=()=>setVolume(i,+level.value);level.ondblclick=()=>setVolume(i,.8);
 const panLabel=element('label','pan-control'),pan=element('input');pan.type='range';pan.min='-1';pan.max='1';pan.step='.02';pan.setAttribute('aria-label',m.name+' pan');panLabel.append(pan);pan.oninput=()=>{state.tracks[i].pan=+pan.value;syncEngine();persist()};pan.ondblclick=()=>{state.tracks[i].pan=0;updateTracks();syncEngine();persist()};
 const sends=['Halo','Fragments','Orbit'].map((name,j)=>{const label=element('label','send-control fx-'+j),input=element('input');input.type='range';input.min='0';input.max='1';input.step='.01';input.setAttribute('aria-label',m.name+' '+name+' send');input.title=name+' send';input.oninput=()=>{state.tracks[i].sends[j]=+input.value;input.style.setProperty('--fill',Math.round(+input.value*100)+'%');syncEngine();persist()};input.ondblclick=()=>{state.tracks[i].sends[j]=0;updateTracks();syncEngine();persist()};label.append(input);return{label,input}});const mute=element('button','mini-toggle','M'),solo=element('button','mini-toggle solo','S');mute.type=solo.type='button';mute.setAttribute('aria-label','Mute '+m.name);solo.setAttribute('aria-label','Solo '+m.name);mute.onclick=()=>setMute(i,!state.tracks[i].mute);solo.onclick=()=>{state.tracks[i].solo=!state.tracks[i].solo;syncEngine();updateTracks();updateTiles();persist()};
 row.append(name,stepGroup,volume,panLabel,...sends.map(s=>s.label),mute,solo);$('tracks').append(row);trackEls.push({row,cells,level,out,pan,mute,solo,sends,cycleBadge,carryBadge})})}
// XY morph changes only continuous mixer fields, not score, transport, or module state.
function paintContinuousTrack(v,t,i){v.level.value=t.volume;v.out.textContent=Math.round(t.volume*100);v.pan.value=t.pan;tileEls[i].level.value=t.volume;tileEls[i].level.style.setProperty('--fill',Math.round(t.volume*100)+'%');v.sends.forEach((s,j)=>{s.input.value=t.sends[j];s.input.style.setProperty('--fill',Math.round(t.sends[j]*100)+'%')});}
function updateContinuousMix(){trackEls.forEach((v,i)=>paintContinuousTrack(v,state.tracks[i],i));updateFX()}
// Only score cells whose underlying lane data changed need repainting.
// Mixer sliders, selection, transport markers and the accessible labels keep
// their own update paths. Values (not track identity) survive session recall.
function scorePaintKey(t){return JSON.stringify([t.name,t.cycle,t.steps,t.accents,t.panMotion,t.noteMask,t.noteDecay])}
function updateTracks(){invalidateHeadroomMix();trackEls.forEach((v,i)=>{const t=state.tracks[i];v.row.classList.toggle('selected',i===scoreLane);v.cycleBadge.textContent=t.cycle;v.cycleBadge.title='Cycle '+t.cycle+' steps · '+StudioCore.clockLabel(t.division)+' note per gate · '+StudioCore.chanceValue(t.chance)+'% chance';v.cycleBadge.classList.toggle('slow-clock',StudioCore.clockDivision(t.division)!==1);v.row.classList.toggle('silent',t.mute||(state.tracks.some(q=>q.solo)&&!t.solo));paintContinuousTrack(v,t,i);v.mute.setAttribute('aria-pressed',String(t.mute));v.solo.setAttribute('aria-pressed',String(t.solo));const key=scorePaintKey(t);if(v.scorePaintKey===key)return;v.scorePaintKey=key;v.cells.forEach((b,j)=>{b.classList.toggle('on',t.steps[j]);b.classList.toggle('link-next',j+1<t.cycle&&t.steps[j]&&t.steps[j+1]);b.classList.toggle('link-prev',j>0&&j<t.cycle&&t.steps[j]&&t.steps[j-1]);b.classList.toggle('outside-cycle',j>=t.cycle);b.setAttribute('aria-pressed',String(t.steps[j]));const a=StudioCore.stepAccent(t,j);b.dataset.decay=t.noteDecay?(StudioCore.stepNoteDecay(t,j)<1?'short':StudioCore.stepNoteDecay(t,j)>1?'long':'natural'):'natural';b.dataset.accent=a<.5?'soft':a<.85?'medium':'full';const p=StudioCore.stepPanMotion(t,j);b.dataset.panMotion=p<0?'left':p>0?'right':'base';const motion=b.querySelector('.step-pan-motion');if(motion)motion.textContent=p<0?'‹':p>0?'›':'';const mask=StudioCore.noteMaskValue(t.noteMask?.[j]),slots=[1,2,3,4].filter(n=>mask&(1<<(n-1))).join('');const noteLabel=b.querySelector('.step-note-mask');if(noteLabel)noteLabel.textContent=slots;b.title=t.name+' · step '+(j+1)+' · '+(t.steps[j]?Math.round(a*100)+'% gate':'off')+(p?' · pan '+(p<0?'left ':'right ')+Math.round(Math.abs(p)*100)+'% travel':'')+(slots?' · '+t.name+' voices '+slots.split('').join(', '):'')+(t.noteDecay&&b.dataset.decay!=='natural'?' · '+b.dataset.decay+' native decay':'')+(j>=t.cycle?' · stored, outside current cycle':'');b.setAttribute('aria-label',b.title)})});if($('score-lane'))$('score-lane').value=String(scoreLane);if($('lane-chance'))$('lane-chance').value=String(StudioCore.chanceValue(state.tracks[scoreLane].chance));$('bpm').value=state.bpm;$('master').value=state.master;updateCycles();updateFX();document.querySelector('[data-reset="mute"]').classList.toggle('has-active',state.tracks.some(t=>t.mute));document.querySelector('[data-reset="solo"]').classList.toggle('has-active',state.tracks.some(t=>t.solo));globalThis.refreshRotationScope?.();globalThis.refreshScoreHistory?.()}
function updateTiles(){updateRestorePanel();const any=state.tracks.some(t=>t.solo);modules.forEach((m,i)=>{let {b,status,power,box}=tileEls[i],t=state.tracks[i];let silent=t.mute||(any&&!t.solo);b.classList.toggle('selected',!overview&&i===selected);b.classList.toggle('active',m.started);box.classList.toggle('muted',silent);box.classList.toggle('active',m.started);power.setAttribute('aria-pressed',String(m.started&&!t.mute));power.title=m.started?(t.mute?'Fade in ':'Fade out ')+m.name:'Start '+m.name;b.setAttribute('aria-pressed',String(!overview&&i===selected));status.textContent=silent?'Muted':m.started?'Active':m.opening?'Opening':pendingScenes[i]?'Scene ready':m.frame?'Loaded':'Idle'});$('active-count').textContent=modules.filter((m,i)=>m.started&&!state.tracks[i].mute&&(!any||state.tracks[i].solo)).length+' / '+modules.length+' active';syncMutedView()}
function syncMutedView(){const any=state.tracks.some(t=>t.solo);modules.forEach((m,i)=>{const t=state.tracks[i];if(m.frame)m.frame.classList.toggle('channel-muted',t.mute||(any&&!t.solo))});const t=state.tracks[selected],m=modules[selected],silent=!overview&&(t.mute||(any&&!t.solo));document.querySelector('.center').classList.toggle('is-muted',silent);$('module-status').textContent=overview?'Select an instrument to play.':m.started?(t.mute?'Muted · edit silently':any&&!t.solo?'Excluded by solo · edit silently':'Live · right-click for actions'):m.opening?'Opening instrument…':'Audio needs a gesture to resume.'}
function updateCenter(){const m=modules[selected];const entry=overview&&!entered;document.querySelector('.center').classList.toggle('is-entry',entry);$('enter-studio').hidden=!entry;$('module-index').textContent=overview?'':num(selected);$('module-name').textContent=overview?'Overview':m.name;$('overview').setAttribute('aria-pressed',String(overview));$('overview').textContent=overview?(m.started?'Return to instrument':'Open instrument'):'Overview';$('reload').disabled=overview;$('standalone').hidden=overview;$('standalone').href=standalonePath(selected);$('module-description').textContent=overview?'':StudioTimbre.profiles[selected].name;syncMutedView();syncSelection()}
const editLabels=['Select all','Deselect','Delete','Clear all'];
function editVoices(id,label){
 const api=modules[id].frame?.contentWindow.StudioModule;
 if(!api?.selectEvery||!modules[id].started||resetting||restoreQueue.busy())return;
 if(selected!==id||overview)openModule(id);
 if(label==='Deselect')api.setSelectionMode(false);
 if(label==='Select all')api.selectEvery();
 if(label==='Delete'&&api.getSelectionMode())api.key('backspace');
 if(label==='Clear all'&&confirm('Clear all editable voices or steps in '+modules[id].name+'?')){
 api.selectEvery();api.key('backspace');api.setSelectionMode(false)}
 syncSelection()
}
const editBar=document.createElement('div');editBar.id='voice-actions';
$('select-mode').after(editBar);
for(const label of editLabels){const b=element('button','small-button',label);b.type='button';b.onclick=()=>editVoices(selected,label);editBar.append(b)}
function syncSelection(){const b=$('select-mode'),api=modules[selected]?.frame?.contentWindow?.StudioModule;editBar.hidden=overview||!modules[selected].started||!api?.selectEvery;b.disabled=overview||!modules[selected].started||!api?.setSelectionMode;b.setAttribute('aria-pressed',String(!b.disabled&&!!api.getSelectionMode?.()))}
function toggleSelection(){const api=modules[selected]?.frame?.contentWindow?.StudioModule;if(!overview&&api?.setSelectionMode){api.setSelectionMode(!api.getSelectionMode());syncSelection();return true}return false}
function setFrameVisibility(){const m=modules[selected];modules.forEach(m=>{if(!m.frame)return;const visible=!overview&&m.i===selected&&m.started;m.frame.classList.toggle('shown',visible);m.frame.inert=!visible;m.frame.tabIndex=visible?0:-1;m.frame.setAttribute('aria-hidden',String(!visible))});$('overview-board').hidden=!overview;$('module-loading').hidden=overview||m.started;$('retry-start').hidden=m.opening||m.started;$('module-loading').classList.toggle('waiting',!m.opening);$('module-loading').querySelector('span').textContent=m.opening?'Opening instrument':'Audio paused';renderKeyboard()}
async function activate(m){if(resetting||m.started||m.activating||!m.frame?.contentWindow?.StudioModule)return;m.opening=true;m.activating=true;const pending=pendingScenes[m.i];m.restoring=!!pending;setFrameVisibility();const f=m.frame;try{const a=engine.context; if(a&&a.state!=='running')await a.resume();if(m.frame!==f||resetting)return;const api=f.contentWindow.StudioModule;if(m.i>=8)api.transport(running,state.bpm);const ok=pending?await api.importScene(pending.data):await api.begin();if(m.frame!==f||resetting)return;if(pending){if(!ok)throw Error('Scene did not start');pendingScenes[m.i]=null;m.restoreError='';alertStatus(m.name+' · scene restored')}if(m.i===8&&pendingRhythm&&!pending){api.restore(pendingRhythm);pendingRhythm=null}if(m.frame!==f||resetting)return;m.started=!!ok;if(!ok)alertStatus('Audio could not start · select Resume audio to retry.')}catch(e){if(m.frame===f){if(pending){m.restoreError=e.message||String(e);destroyModule(m);setFrameVisibility();updateCenter();updateTiles();alertStatus(m.name+' scene not restored · retained for retry: '+e.message)}else alertStatus(m.name+': '+e.message)}}finally{if(m.frame===f){m.activating=false;m.opening=false;m.restoring=false;syncEngine();setFrameVisibility();updateCenter();updateTiles();}}}
function mountModule(m){const i=m.i;if(!m.frame){const f=document.createElement('iframe');f.title=m.name+' instrument';f.dataset.module=i;f.src=standalonePath(i)+'?v=3747-twist1';f.allow='autoplay; fullscreen';f.allowFullscreen=true;f.addEventListener('load',()=>{if(m.frame!==f)return;if(!f.contentWindow?.StudioModule){m.restoreError='Instrument page could not load';destroyModule(m);syncEngine();setFrameVisibility();updateCenter();updateTiles();alertStatus(m.name+' could not load');return}activate(m)});m.frame=f;$('rack').append(f)}}
function openModule(i){if(resetting||restoreQueue.busy())return;entered=true;closeMenu();selected=i;scoreLane=i;overview=false;const m=modules[i];if(!m.started){m.opening=true;m.restoreError='';const audio=startAudio();mountModule(m);const f=m.frame;audio.then(()=>{if(m.frame===f&&f?.contentWindow?.StudioModule)activate(m)})}setFrameVisibility();updateCenter();updateTiles();updateTracks()}
function showBoard(){closeMenu();if(overview){openModule(selected);return}overview=true;setFrameVisibility();updateCenter();updateTracks();updateTiles()}
function resetModule(){if(overview||restoreQueue.busy())return;const m=modules[selected];if(resetting)return;if(m.ready&&!confirm('Reset '+m.name+'? Its current instrument state will be lost.'))return;resetting=true;engine.fadeChannel(m.i);$('reload').disabled=true;setTimeout(()=>{destroyModule(m);if(!palettePinned)paletteSeeds[m.i]=StudioTimbre.seed();resetting=false;openModule(m.i);updateTiles()},m.ready?850:0)}
$('retry-start').onclick=()=>openModule(selected);
// Paint only changed clock cells. Audio time and queued gate events remain authoritative.
function singleClock(cells,previous,next,cls){if(previous===next)return next;if(previous>=0)cells[previous]?.classList.remove(cls);if(next>=0)cells[next]?.classList.add(cls);return next}
let globalClock=-1;const laneClocks=Array(names.length).fill(-1);
// Drain the queue from the audio scheduler as well as the painter. The last
// played snapshot is authoritative for modules activated between visual frames.
let playedGateEvent=null;
const liveLaneClock=StudioCore.createLaneClock();let keepLanePhase=false,carryCuePhase=false;
// Developer-only diagnostics, off by default. Inspect from the studio frame.
const clockProfile=StudioCore.createClockProfile(),clockLookahead=StudioCore.createClockLookahead();
globalThis.GravityClockDiagnostics=Object.freeze({start:()=>clockProfile.start(),stop:()=>clockProfile.stop(),snapshot:()=>clockProfile.snapshot()});
let clockStats={recoveries:0,maxLateMs:0,maxQueue:0,lateFollowers:0,lateScore:0,followerErrors:0};
// Scheduled recalls must not repaint the score inside the audio timer.
let transportPaint=0;
function queueTransportPaint(bits){transportPaint|=bits}
function flushTransportPaint(){
 if(!transportPaint)return;
 const bits=transportPaint;transportPaint=0;
 if(bits&4){updateTracks();updateTiles();refreshVariations();return}
 if(bits&1)refreshRecall();
 if(bits&2)refreshArrangement();
}
function consumeClock(now){while(queued.length&&queued[0].time<=now){playedGateEvent=queued.shift();position=playedGateEvent.step;globalThis.collectTakeBoundary?.(playedGateEvent)}}
function lanePlayTick(id,now=engine.context?.currentTime??0){const track=playedGateEvent?.tracks?.[id];return position<0?-1:track?StudioCore.gateTickAt(track,playedGateEvent,now):position}
function joinGate(id,param,now){consumeClock(now);param.value=playedGateEvent?stepGain(playedGateEvent.tracks[id],lanePlayTick(id,now)):1;
 // A late join can be inside an already started base tick. Schedule only its
 // still-future substep, then all queued base intervals; never replay the past.
 if(playedGateEvent){const e=playedGateEvent;StudioCore.scheduleGate(param,e.tracks[id],e.step,e.time,e.duration,now)}
 for(const e of queued)StudioCore.scheduleGate(param,e.tracks[id],e.step,e.time,e.duration,now)}
function clockTitle(){const el=$('position');el.title='Audio clock · '+clockStats.recoveries+' timing '+(clockStats.recoveries===1?'recovery':'recoveries')+' · worst deadline lateness '+Math.round(clockStats.maxLateMs)+' ms · '+clockStats.lateFollowers+' missed rhythm dispatches · '+clockStats.lateScore+' missed score dispatches · '+clockStats.followerErrors+' follower errors';}
function resetClockStats(){clockLookahead.reset();liveLaneClock.reset();carryCuePhase=false;playedGateEvent=null;clockStats={recoveries:0,maxLateMs:0,maxQueue:0,lateFollowers:0,lateScore:0,followerErrors:0};clockTitle()}
function syncStep(){const audio=engine.context;if(!audio)return;const now=audio.currentTime;if(running)consumeClock(now);else position=-1;const current=position>=0?position%16:-1;globalClock=singleClock(stepLabels,globalClock,current,'playing');trackEls.forEach((t,i)=>{laneClocks[i]=singleClock(t.cells,laneClocks[i],position>=0?laneStep(playedGateEvent?.tracks?.[i]||state.tracks[i],lanePlayTick(i,now)):-1,'now')});arrangementProgress();const label=position<0?'1.1':(Math.floor(current/4)+1)+'.'+(current%4+1);if($('position').textContent!==label)$('position').textContent=label}
// A missed deadline reanchors the next unscheduled tick, without replaying it
// in the past. This is a musical pause, not wall-clock catch-up.
function recoverClock(now){
 if(nextTime>=now+.004)return;
 const late=Math.max(0,now-nextTime);if(clockProfile.enabled)clockProfile.add('recoveryLate',late*1000);nextTime=now+.04;clockStats.recoveries++;clockStats.maxLateMs=Math.max(clockStats.maxLateMs,late*1000);clockTitle();alertStatus('Clock recovered · score and arrangement position retained')
}
// A cue can become audible while expensive native jobs are running. Commit
// the due snapshot once, before any subsequent tick, even inside one callback.
function commitClockRecall(now){
 const due=recallQueue.take(now);if(!due)return false;const prof=clockProfile.enabled?performance.now():null;
 const cue=arrangementPending;arrangementPending=false;if(cue?.bpm!=null)state.bpm=cue.bpm;if(cue?.harmony)window.Gravi7yHarmony?.restoreCue(cue.harmony);applyRecall(due.snapshot,due.index,true,StudioCore.cueMixGlide(cue,state.bpm),cue?.glideEase===true?'ease':cue?.glideLinear===true);if(cue&&arrangementChain.active){arrangementCurrent=cue;queueTransportPaint(2)}if(prof!==null)clockProfile.add('recall',performance.now()-prof);return true;
}
function schedule(){
 if(!clockProfile.enabled)return scheduleTick();
 const ctx=engine.context;if(!ctx||ctx.state!=='running'||!running)return;
 const start=performance.now();clockProfile.begin(start,(nextTime-ctx.currentTime)*1000);
 try{return scheduleTick()}finally{clockProfile.add('callback',performance.now()-start)}
}
function scheduleTick(){
 const ctx=engine.context;if(!ctx||ctx.state!=='running'||!running)return;
 let now=ctx.currentTime;const lookahead=clockLookahead.update(now);if(clockProfile.enabled)clockProfile.add('lookahead',lookahead*1000);consumeClock(now);
 if(commitClockRecall(now)){now=ctx.currentTime;consumeClock(now)}recoverClock(now);
 const horizon=now+lookahead; // fixed per callback: 120–200 ms, at most five base ticks at 360 BPM
 while(nextTime<horizon){
  now=ctx.currentTime;consumeClock(now);if(commitClockRecall(now)){now=ctx.currentTime;consumeClock(now)}
  advanceArrangement(step); // state only; re-read audio time before dispatch
  now=ctx.currentTime;consumeClock(now);recoverClock(now);if(nextTime>=horizon)break;
  const when=nextTime,tick=step,before=recallQueue.pending?.time;
  const recall=recallQueue.forStep(tick,when);
  // Use the target tempo from the very first scheduled cue tick, not the later UI commit.
  const bpm=(recall?arrangementPending?.bpm:null)??state.bpm,duration=nextBeat(when,bpm)-when;
  // An incoming cue can retain each lane's fractional clock position.
  // The recall is locked at its first scheduled tick; do not rebase it on every lookahead tick.
  const enteringRecall=!!recall&&before===null;
  if(enteringRecall)carryCuePhase=arrangementPending?.carryPhase===true;
  const prepStart=clockProfile.enabled?performance.now():null;
  const gates=liveLaneClock.prepare(recall?.tracks||state.tracks,tick,keepLanePhase||(enteringRecall&&carryCuePhase),enteringRecall&&!carryCuePhase,carryCuePhase);
  if(prepStart!==null)clockProfile.add('prepare',performance.now()-prepStart);
  const gateStart=clockProfile.enabled?performance.now():null;
  engine.schedule(gates,tick,when,duration);
  if(gateStart!==null)clockProfile.add('gate',performance.now()-gateStart);
  // Native rhythm and polyphonic score share a single deadline order. A
  // future fast-lane substep must not consume the budget of another onset.
  const jobs=[],cue=arrangementPending?.harmony;
  for(const i of [8,9])if(modules[i].started&&!modules[i].restoring){
   jobs.push({i,time:when,rhythm:true});
  }
  for(const i of [1,2])if(modules[i].started&&!modules[i].restoring){
   for(const e of StudioCore.noteEvents(gates[i],tick,when,duration))jobs.push({i,time:e.time,mask:e.mask,decay:e.decay,period:duration*StudioCore.clockDivision(gates[i].division)});
  }
  // At equal deadlines give base rhythm followers priority over the more
  // expensive polyphonic strokes. Within each family lane order is stable.
  jobs.sort((a,b)=>a.time-b.time||Number(!!b.rhythm)-Number(!!a.rhythm)||a.i-b.i);
  queued.push({time:when,step:tick,duration,tracks:gates.map(t=>({...t,steps:t.steps.slice(),accents:t.accents?.slice(),panMotion:t.panMotion?.slice(),...(t.noteMask?{noteMask:t.noteMask.slice(),noteDecay:t.noteDecay.slice(),voicePulse:t.voicePulse.slice(),voicePulsePhase:t.voicePulsePhase.slice()}:{})}))});clockStats.maxQueue=Math.max(clockStats.maxQueue,queued.length);
  // Advance exactly once, even if an individual instrument fails to dispatch.
  step++;nextTime=nextBeat(when,bpm);
  for(const job of jobs){
   const {i,time,rhythm,mask,period,decay}=job;
   if(ctx.currentTime>time){if(rhythm)clockStats.lateFollowers++;else clockStats.lateScore++;clockTitle();continue}
   const nativeStart=clockProfile.enabled?performance.now():null;
   try{
    const api=modules[i].frame?.contentWindow?.StudioModule;
    if(rhythm)api?.transportStep?.(tick%16,time,bpm);
    else{
     // Resolve the queued chord for this stroke without changing live harmony early.
     if(cue)scoreHarmonyOverride={...window.Gravi7yHarmony?.state(),...cue};
     api?.scoreStroke?.(mask,time,1,!!cue,period,false,decay);
    }
   }catch(e){clockStats.followerErrors++;clockTitle();if(clockStats.followerErrors===1)alertStatus(modules[i].name+' clock dispatch failed · other lanes continue')}
   finally{if(!rhythm)scoreHarmonyOverride=null;if(nativeStart!==null)clockProfile.add(i===1?'orbital':i===2?'suture':i===8?'faultline':'residue',performance.now()-nativeStart)}
  }
  if(before===null&&recallQueue.pending?.time!==null)queueTransportPaint(1);
 }
 // A final dispatch may cross the cue boundary after the horizon is full.
 // Do not wait for the next timer callback to apply its audible mix/harmony.
 now=ctx.currentTime;if(recallQueue.pending?.time!=null&&recallQueue.pending.time<=now){consumeClock(now);commitClockRecall(now)}
}
function setTransportButtons(on){for(const id of ['run','run-seq']){const b=$(id);b.textContent=on?'■ Stop pattern':'▶ Play pattern';b.setAttribute('aria-pressed',String(on))}updateRestorePanel()}
async function togglePattern(){if(resetting||restoreQueue.busy())return;if(running){stopPattern();alertStatus('Pattern stopped · instruments play freely');return}const audio=await startAudio();if(!audio||running||restoreQueue.busy()||resetting)return;if(!entered)openModule(2);running=true;syncRhythm();position=-1;step=0;nextTime=audio.currentTime+.065;queued=[];resetClockStats();setTransportButtons(true);alertStatus('Pattern running · shared output gates · Faultline can follow or run independently');schedule();timer=musicClock.add(schedule)}
$('lane-chance').onchange=()=>{if(!laneClockEditAllowed())return;const t=state.tracks[scoreLane];t.chance=StudioCore.chanceValue(+$('lane-chance').value);updateTracks();persist();alertStatus(t.name+' · '+t.chance+'% gate chance · next unscheduled tick')};
function setPattern(kind){let t=state.tracks[scoreLane];t.steps=t.steps.map((v,j)=>j>=t.cycle?v:kind==='fill'?true:kind==='clear'?false:j===0||Math.random()<.54);updateTracks();persist()}
function download(blob,name){const url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
// A take owns its recorder, chunks and finalization. Never reuse mutable state
// across the asynchronous resume/start/dataavailable/stop sequence.
function createMixRecorder({startAudio,getStream,getRecorder,download,notify,render,now=()=>new Date(),setTimer=setTimeout,clearTimer=clearTimeout,limit=128*1024*1024}){
 let current=null,last=null,phase='idle';
 const busy=()=>phase!=='idle';
 function view(){render(phase,!!last)}
 function setPhase(p){phase=p;view()}
 function clearDeadline(t){if(t.timer!=null){clearTimer(t.timer);t.timer=null}}
 function detach(t){clearDeadline(t);if(t.rec){t.rec.ondataavailable=t.rec.onerror=t.rec.onstop=null;try{if(t.rec.state!=='inactive')t.rec.stop()}catch(e){}}
  // Each take owns cloned tracks, never the shared master destination. Release
  // them even if a native recorder throws or fails to deliver its stop event.
  if(t.stream){for(const track of t.stream.getTracks()){try{track.stop()}catch(e){}}t.stream=null}
 }
 function save(){if(!last)return false;try{download(last.blob,last.name);return true}catch(e){notify('Download unavailable · use Save take to retry: '+e.message);return false}}
 function finish(t,timeout=false){if(current!==t)return;detach(t);current=null;
  if(t.chunks.length){const type=t.chunks[0].type||t.rec?.mimeType||'audio/webm',ext=/mp4|m4a/i.test(type)?'m4a':/ogg/i.test(type)?'ogg':/wav/i.test(type)?'wav':/mpeg/i.test(type)?'mp3':'webm';
   last={blob:new Blob(t.chunks,{type}),name:'motta-mix-'+t.date.toISOString().replace(/[:.]/g,'-')+'.'+ext};
   t.chunks=[];setPhase('idle');const partial=timeout||t.error||t.unexpected;
   notify(partial?'Partial take retained · check the audio before use':t.capped?'Recording size limit reached · take ready':'Mix take ready · use Save take to download again');save();
  }else{setPhase('idle');notify(t.error?'Recording error: '+t.error:'No audio data received · previous take retained')}
 }
 function stop(){const t=current;if(!t)return false;if(phase==='starting'){detach(t);current=null;setPhase('idle');notify('Recording cancelled');return true}if(phase==='stopping')return false;
  setPhase('stopping');t.timer=setTimer(()=>finish(t,true),15000);
  try{if(t.rec.state!=='inactive')t.rec.stop()}catch(e){t.error=e.message;finish(t,true)}return true;
 }
 async function toggle(){if(busy()){stop();return}const t={rec:null,chunks:[],bytes:0,date:now(),timer:null,error:null,capped:false,stream:null,unexpected:false};current=t;setPhase('starting');
  try{const R=getRecorder();if(!R)throw Error('Recording is not supported in this browser');t.timer=setTimer(()=>{if(current!==t||phase!=='starting')return;detach(t);current=null;setPhase('idle');notify('Audio start timed out · retry Record mix')},12000);const audio=await startAudio();if(current!==t)return;clearDeadline(t);if(!audio)throw Error('Audio could not start');const masterStream=getStream();if(!masterStream)throw Error('No master recording stream');const stream=typeof masterStream.clone==='function'?(t.stream=masterStream.clone()):masterStream;
   const types=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].filter(m=>R.isTypeSupported?.(m));let failure;
   for(const mime of [...types,undefined]){try{t.rec=new R(stream,mime?{mimeType:mime}:undefined);break}catch(e){failure=e}}if(!t.rec)throw failure||Error('No supported recording format');
   t.rec.ondataavailable=e=>{if(current!==t||!e.data?.size)return;t.chunks.push(e.data);t.bytes+=e.data.size;if(t.bytes>=limit&&phase==='recording'){t.capped=true;stop()}};
   t.rec.onerror=e=>{if(current!==t)return;t.error=e.error?.message||'unknown error';if(phase!=='stopping')stop()};
   t.rec.onstop=()=>{t.unexpected=phase!=='stopping';finish(t)};t.rec.start(500);setPhase('recording');notify('Recording the master mix');
  }catch(e){if(current!==t)return;detach(t);current=null;setPhase('idle');notify('Unable to record: '+e.message)}
 }
 return {toggle,stop,save,busy,get phase(){return phase}};
}
// A running master already owns the recording stream. Attaching a take must
// not reapply the mixer or rhythm state during performance.
const mixRecorder=createMixRecorder({startAudio:()=>engine.context?.state==='running'?Promise.resolve(engine.context):startAudio(),getStream:()=>engine.recorder?.stream,getRecorder:()=>window.MediaRecorder,download,notify:alertStatus,render(phase,hasTake){const b=$('record'),s=$('save-take');b.setAttribute('aria-pressed',String(phase==='recording'));b.disabled=phase==='stopping';b.innerHTML='<span class="record-dot"></span> '+({idle:'Record mix',starting:'Cancel start',recording:'Stop recording',stopping:'Saving take…'}[phase]);s.hidden=!hasTake;if(restoreItems.length)updateRestorePanel();}});
function recordMix(){if(!resetting&&!restoreQueue.busy())return mixRecorder.toggle()}
const sample=new Float32Array(256);
let peakHold=0,peakHoldUntil=0,previousMeterTime=0;
const outputMeter=$('output-meter'),outputPeak=$('output-peak'),outputGR=$('output-gr');
function resetOutputMeter(){peakHold=0;peakHoldUntil=0;previousMeterTime=0;outputPeak.textContent='−∞';outputGR.textContent='GR 0';outputMeter.classList.remove('hot','working');outputMeter.querySelectorAll('i').forEach(el=>el.style.width='0%')}
outputMeter.onclick=resetOutputMeter;
const headroom=StudioCore.createHeadroomCheck(),headroomMenu=$('headroom-menu'),headroomStatus=$('headroom-status'),headroomMeasure=$('headroom-measure'),headroomApply=$('headroom-apply');
let headroomFilterValue=null,headroomMixSignature=null;
// A measurement belongs to the audible mixer/score configuration, not just its master fader.
// Compare values rather than object identity: ordinary redraws and clock progress are not edits.
function headroomSignature(){return JSON.stringify([state.master,state.bpm,state.tracks,state.fx,running,keepLanePhase,modules.map(m=>[m.started,m.opening,m.restoring,engine.channels.has(m.i)]),window.Gravi7yHarmony?.state()])}
function invalidateHeadroomMix(){if(headroomMixSignature!==null&&headroomMixSignature!==headroomSignature()){clearHeadroom('Mix or score changed · measure again');return true}return false}
function headroomValid(){return !resetting&&!muted&&state.master>0&&engine.context?.state==='running'&&!document.hidden&&(headroomFilterValue===null||headroomFilterValue===engine.performanceFilterValue)}
function clearHeadroom(message='Ready to measure'){headroom.clear();headroomFilterValue=null;headroomMixSignature=null;engine.stopInputMeter();headroomMeasure.disabled=false;headroomApply.disabled=true;headroomApply.textContent='Trim to −6 dB';headroomStatus.textContent=message}
headroomMenu.ontoggle=()=>{if(!headroomMenu.open)clearHeadroom()};
headroomMeasure.onclick=()=>{clearHeadroom();if(!headroomValid()){headroomStatus.textContent='Start audio and unmute the master first';return}if(!engine.startInputMeter()){headroomStatus.textContent='Input meter unavailable';return}headroomFilterValue=engine.performanceFilterValue;headroomMixSignature=headroomSignature();headroom.start(performance.now(),state.master);headroomMeasure.disabled=true;headroomStatus.textContent='Measuring… 0%'};
headroomApply.onclick=()=>{if(invalidateHeadroomMix())return;const v=headroom.suggestion(performance.now(),state.master,headroomValid());if(v===null){clearHeadroom('Measure again');return}const prior=state.master;state.master=v;mixerUpdate('Master trim '+(20*Math.log10(v/prior)).toFixed(1)+' dB');clearHeadroom('Trim applied · measure again to verify')};
function renderHeadroom(){if(!headroomMenu.open)return;const t=performance.now();if(headroomFilterValue!==null&&headroomFilterValue!==engine.performanceFilterValue){clearHeadroom('Filter changed · measure again');return}if(invalidateHeadroomMix())return;
 if(headroom.active){const p=engine.inputPeak(),r=headroom.sample(t,state.master,p,headroomValid());if(!r)return;
  if(r.status==='measuring'){const label='Measuring… '+Math.floor(r.progress*10)*10+'%';if(headroomStatus.textContent!==label)headroomStatus.textContent=label;return}
  engine.stopInputMeter();headroomMeasure.disabled=false;
  if(r.status==='interrupted'){clearHeadroom('Check interrupted · measure again');return}
  const db=StudioCore.amplitudeDb(r.peak);headroomStatus.textContent=r.peak<=0.0001?'No signal detected':db.toFixed(1)+' dBFS observed · '+(r.trim===null?'lower instrument levels first':r.trim<r.master?'trim suggested':'headroom available');
  if(r.trim!==null&&r.trim<r.master)headroomApply.textContent='Trim '+(20*Math.log10(r.trim/r.master)).toFixed(1)+' dB';
 }
 if(headroom.result){const r=headroom.result;if(!headroomValid()||r.master!==state.master||t>r.expires){clearHeadroom('Measure again');return}headroomApply.disabled=headroom.suggestion(t,state.master,true)===null}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(headroom.active||headroom.result))clearHeadroom('Check interrupted · measure again')});
function renderOutputMeter(t){renderHeadroom();const s=engine.outputStats();const dt=previousMeterTime?Math.min(250,t-previousMeterTime):0;previousMeterTime=t;if(s.peak>=peakHold&&s.peak>0){peakHold=s.peak;peakHoldUntil=t+1500}else if(t>peakHoldUntil)peakHold=Math.max(s.peak,peakHold*10**(-dt*.012/20));
 const db=StudioCore.amplitudeDb(peakHold);outputPeak.textContent=db<=-89?'−∞':db.toFixed(1);outputGR.textContent='GR '+s.reduction.toFixed(1);outputMeter.classList.toggle('hot',db>=-1.5);outputMeter.classList.toggle('working',s.reduction>=3);outputMeter.querySelectorAll('i').forEach((el,i)=>el.style.width=Math.max(0,Math.min(100,(StudioCore.amplitudeDb(s.peaks[i])+60)/60*100))+'%')}

function measure(analyser){if(!analyser)return 0;analyser.getFloatTimeDomainData(sample);let sum=0;for(const x of sample)sum+=x*x;return Math.min(1,Math.sqrt(sum/sample.length)*5)}
const canvas=$('constellation'),g=canvas.getContext('2d');let points=[];
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function drawEntry(t,w,h){
  const time=reducedMotion?0:t/1000;points=[];g.fillStyle='#111416';g.fillRect(0,0,w,h);
  const left=w*.19,right=w*.81,cy=h*.43,step=(right-left)/15,amp=Math.min(h*.10,45),phase=time*.28;
  const nodes=Array.from({length:16},(_,i)=>({x:left+i*step,y:cy+Math.sin(i*.65-phase)*amp*.55+Math.sin(i*.24+phase*.6)*amp*.3}));
  g.strokeStyle='#9bbab747';g.lineWidth=.85;g.beginPath();for(let i=0;i<nodes.length;i++){let p=nodes[i];i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y)}g.stroke();
  let pos=(time*.48)%16;nodes.forEach((p,i)=>{const a=Math.max(0,1-Math.min(Math.abs(i-pos),16-Math.abs(i-pos))*.65);g.beginPath();g.strokeStyle='#95a3a12b';g.moveTo(p.x,cy-amp*1.6);g.lineTo(p.x,cy+amp*1.6);g.stroke();g.beginPath();g.arc(p.x,p.y,2.4+a*2.7,0,Math.PI*2);g.fillStyle=a>.5?'#efab97':i%4===0?'#b4d2cc':'#687f80';g.fill();if(a>.15){g.beginPath();g.arc(p.x,p.y,7+a*8,0,Math.PI*2);g.strokeStyle=`rgba(239,171,151,${a*.23})`;g.stroke()}});
}
function drawBoard(t){if(!overview)return;const r=canvas.getBoundingClientRect(),D=Math.min(2,devicePixelRatio||1),w=r.width,h=r.height;if(!w||!h)return;if(canvas.width!==Math.round(w*D)||canvas.height!==Math.round(h*D)){canvas.width=Math.round(w*D);canvas.height=Math.round(h*D)}g.setTransform(D,0,0,D,0,0);if(!entered){drawEntry(t,w,h);return}const bg=g.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#252a2d');bg.addColorStop(.58,'#1d2225');bg.addColorStop(1,'#171a1c');g.fillStyle=bg;g.fillRect(0,0,w,h);const pad=Math.max(16,w*.04),top=32,footer=60,rh=(h-top-footer)/modules.length,left=pad+Math.min(w*.24,140),right=w-pad-20,span=right-left;g.strokeStyle='#d7c6bb15';g.lineWidth=.6;for(let k=0;k<=16;k++){const x=left+k*span/16;g.beginPath();g.moveTo(x,top);g.lineTo(x,h-footer);g.stroke()}points=[];const any=state.tracks.some(t=>t.solo);modules.forEach((m,i)=>{const y=top+rh*(i+.5),active=m.started&&!state.tracks[i].mute&&(!any||state.tracks[i].solo),analyser=engine.channels.get(i)?.meter,signal=active&&analyser;const accent=colors[i];g.fillStyle=i%2?'#fff7ec05':'#0e0a110a';g.fillRect(pad,y-rh*.48,w-pad*2,rh*.96);g.strokeStyle='#c6b6c315';g.beginPath();g.moveTo(pad,y+rh*.5);g.lineTo(w-pad,y+rh*.5);g.stroke();g.font='12px system-ui';g.textAlign='left';g.textBaseline='middle';g.fillStyle=active?'#f0e2d7':'#c2c9ca';g.fillText(m.name,pad+9,y);g.fillStyle=active?accent:'#756a79';g.fillRect(pad,y-4,3,8);const stepW=span/16,playing=running&&position>=0?laneStep(playedGateEvent?.tracks?.[i]||state.tracks[i],lanePlayTick(i)):-1;for(let j=0;j<16;j++){let x=left+j*stepW+stepW*.5;g.fillStyle=j>=state.tracks[i].cycle?'#c8bbc308':state.tracks[i].steps[j]?(active?accent+'95':'#c2afc22c'):'#c8bbc314';g.beginPath();g.arc(x,y,active?2.45:1.75,0,Math.PI*2);g.fill();if(j===playing){g.fillStyle=active&&state.tracks[i].steps[j]?'#f5e4d8':'#a79ba9';g.beginPath();g.arc(x,y,4.2,0,Math.PI*2);g.fill()}}g.strokeStyle=active?'#e6c6b6':'#aab7b970';g.lineWidth=active?1.6:.8;g.beginPath();let peak=0;if(signal){analyser.getFloatTimeDomainData(sample);for(const q of sample)peak=Math.max(peak,Math.abs(q))}const scopeGain=Math.min(450,Math.max(1,rh*.34/Math.max(.0005,peak)));for(let x=0;x<=span;x+=3){const v=signal?sample[Math.min(255,Math.floor(x/span*255))]*scopeGain:0;const yy=y+v; x===0?g.moveTo(left+x,yy):g.lineTo(left+x,yy)}g.stroke();if(active){g.fillStyle=accent;g.fillRect(right+7,y-rh*.28,Math.max(1,Math.min(10,m.level*80)),rh*.56)}points.push({x:pad,y:y-rh*.5,w:w-2*pad,h:rh,m})});const y=h-30;g.strokeStyle='#b4a1b744';g.beginPath();g.moveTo(pad,h-footer+8);g.lineTo(w-pad,h-footer+8);g.stroke();g.font='11px ui-monospace, monospace';g.fillStyle='#c9bac5';g.fillText('MASTER',pad,y);const a=engine.analyser;let p=0;if(a){a.getFloatTimeDomainData(sample);for(const q of sample)p=Math.max(p,Math.abs(q))}const scale=Math.min(420,13/Math.max(.0005,p));g.strokeStyle='#e7c9b8';g.lineWidth=1.5;g.beginPath();for(let x=left;x<right;x+=2){const u=(x-left)/span,amp=a?sample[Math.min(255,Math.floor(u*255))]*scale:0,yy=y+amp;x===left?g.moveTo(x,yy):g.lineTo(x,yy)}g.stroke();if(running&&position>=0){g.strokeStyle='#e7c9b88c';g.lineWidth=1;let x=left+(position%16+.5)*span/16;g.beginPath();g.moveTo(x,top);g.lineTo(x,h-footer);g.stroke()}}
canvas.onclick=e=>{if(!overview||resetting)return;if(!entered){openModule(2);return;}const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let lane=points.find(p=>x>=p.x&&x<=p.x+p.w&&y>=p.y&&y<=p.y+p.h);if(lane)tileClick(lane.m.i)};canvas.onpointermove=e=>{const r=canvas.getBoundingClientRect(),y=e.clientY-r.top;canvas.style.cursor=!entered||points.some(p=>y>=p.y&&y<=p.y+p.h)?'pointer':'default'};
function drawTile(m){const v=tileEls[m.i],{ctx:c,live}=v,w=live.width,h=live.height;if(!m.started)return;const source=m.frame?.contentWindow?.StudioModule?.canvases();if(!source?.length)return;const a=source[0];c.clearRect(0,0,w,h);try{const detail=source.slice(1).filter(x=>x.width>0&&x.height>0),mainH=detail.length?Math.round(h*.74):h;const scale=Math.min(w/a.width,mainH/a.height);c.fillStyle='#16191c';c.fillRect(0,0,w,h);c.drawImage(a,(w-a.width*scale)/2,(mainH-a.height*scale)/2,a.width*scale,a.height*scale);if(detail.length){let dw=w/detail.length;detail.forEach((q,i)=>{c.drawImage(q,i*dw,mainH,dw,h-mainH)})}}catch{}const analyser=engine.channels.get(m.i)?.meter;if(analyser){analyser.getFloatTimeDomainData(sample);c.strokeStyle=colors[m.i];c.globalAlpha=.78;c.lineWidth=1;c.beginPath();for(let x=0;x<w;x++){let q=sample[Math.min(255,Math.floor(x/w*sample.length))];let y=mainWave(h,q);x?c.lineTo(x,y):c.moveTo(x,y)}c.stroke();c.globalAlpha=1}}
function mainWave(h,q){return h*.79+q*h*1.6}
// A viewport-only rendering budget: never pause audio, clocks, or module simulation.
const previewVisibility=new WeakMap();
const previewObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const entry of entries)previewVisibility.set(entry.target,entry.isIntersecting)}, {rootMargin:'24px'}):null;
function visiblePreview(el){return !!el&&previewVisibility.get(el)!==false}
function watchPreviews(){if(!previewObserver)return;for(const tile of tileEls)previewObserver.observe(tile.box);for(const fx of fxEls)previewObserver.observe(fx.graphic);previewObserver.observe(canvas)}
const tileClocks=names.map(()=>({mask:-1,now:-1,passing:-1}));
function syncTileClock(tile,tr,started,tick,cache){let mask=0;for(let i=0;i<tr.cycle;i++)if(tr.steps[i])mask|=1<<i;if(mask!==cache.mask){const changed=cache.mask<0?65535:cache.mask^mask;for(let i=0;i<16;i++)if(changed&(1<<i))tile.strip.children[i].classList.toggle('on',!!(mask&(1<<i)));cache.mask=mask}const here=tick>=0?laneStep(tr,tick):-1;cache.now=singleClock(tile.strip.children,cache.now,here,'now');cache.passing=singleClock(tile.strip.children,cache.passing,here>=0&&started&&!tr.mute&&(mask&(1<<here))?here:-1,'passing')}
let previewCursor=0;
function paintLivePreviews(){
 const count=modules.length,limit=running?3:count;let painted=0,visited=0;
 while(visited<count&&painted<limit){
  const i=previewCursor;previewCursor=(previewCursor+1)%count;visited++;
  const m=modules[i];if(!m.started||!visiblePreview(tileEls[i].box))continue;
  drawTile(m);painted++;
 }
}
let time=0;function frame(t){requestAnimationFrame(frame);if(t-time<70)return;
 // Skip nonessential paint when the next unscheduled onset is close. The
 // audio timer keeps running even when requestAnimationFrame is suspended.
 if(running&&engine.context?.state==='running'&&nextTime-engine.context.currentTime<.045)return;
 time=t;flushTransportPaint();if(engine.context){syncStep();modules.forEach(m=>{const c=engine.channels.get(m.i),v=measure(c?.meter);m.level=m.level*.55+v*.45;const tile=tileEls[m.i];if(visiblePreview(tile.box)){tile.bar.style.width=(Math.sqrt(m.level)*100)+'%';tile.b.style.setProperty('--energy',Math.min(1,m.level*4))}});paintLivePreviews();renderOutputMeter(t)}renderBalance();modules.forEach(m=>syncTileClock(tileEls[m.i],(running&&playedGateEvent?.tracks?.[m.i])||state.tracks[m.i],m.started,running?lanePlayTick(m.i):-1,tileClocks[m.i]));if(overview&&visiblePreview(canvas))drawBoard(t);drawFX()}

$('run-seq').onclick=togglePattern;$('run').onclick=togglePattern;$('record').onclick=recordMix;$('save-take').onclick=()=>mixRecorder.save();$('masterMute').onclick=()=>{if(headroom.active||headroom.result)clearHeadroom('Master changed · measure again');muted=!muted;$('masterMute').setAttribute('aria-pressed',String(muted));syncEngine()};$('master').oninput=e=>{if(headroom.active||headroom.result)clearHeadroom('Master changed · measure again');state.master=+e.target.value;syncEngine();persist()};$('bpm').onchange=e=>{state.bpm=sanitize({...state,bpm:e.target.value}).bpm;updateTracks();syncEngine();persist()};
$('select-mode').onclick=toggleSelection;$('enter-studio').onclick=()=>openModule(2);$('overview').onclick=showBoard;$('reload').onclick=resetModule;$('fill').onclick=()=>setPattern('fill');$('clear').onclick=()=>setPattern('clear');$('random').onclick=()=>setPattern('random');
// Local, non-destructive performance snapshots. Full V7 scenes retain their own lifecycle.
let variations=Array(StudioCore.bankSize).fill(null),variationUndo=null,variationLast=-1;
let arrangementPlan=StudioCore.arrangement(null),arrangementPending=false,arrangementCurrent=null,arrangementStarting=false,arrangementPage=0;const arrangementChain=StudioCore.createArrangement(),arrangementEls=[],arrangementHistory=StudioCore.createArrangementHistory();
const variationEls=[],recallQueue=StudioCore.createRecallQueue();
const carriedVoices=Array(10).fill(0),carriedDecay=Array(10).fill(false),carriedAccents=Array(10).fill(false),carriedMotion=Array(10).fill(false);
function resetScoreCarry(){carriedVoices.fill(0);carriedDecay.fill(false);carriedAccents.fill(false);carriedMotion.fill(false)}
function refreshRecall(){window.refreshScoreHistory?.();const p=recallQueue.pending;const label=p?.index===-1?'Undo':String.fromCharCode(65+(p?.index??0));$('recall-status').textContent=p?(p.time===null?label+' queued · bar '+(Math.floor(p.step/16)+1):label+' · switching'):'No recall queued';$('recall-cancel').disabled=!p||p.time!==null||!!arrangementPending;variationEls.forEach(({recall},i)=>recall.classList.toggle('queued',p?.index===i));arrangementEls.forEach(({earlier,later,duplicate},i)=>{const locked=arrangementChain.active||arrangementStarting||!!recallQueue.pending||!arrangementPlan.cues[i];earlier.disabled=locked||i===0;later.disabled=locked||i===arrangementPlan.cues.length-1;duplicate.disabled=locked||!arrangementPlan.cues.includes(null)});updateRestorePanel()}
function cancelRecall(force=false){if(recallQueue.cancel(force)){arrangementPending=false;refreshRecall();return true}return false}
$('recall-cancel').onclick=()=>{if(!arrangementPending&&cancelRecall())alertStatus('Queued recall cancelled')};
$('recall-mode').onchange=()=>{if((arrangementPending||!cancelRecall())&&recallQueue.pending)$('recall-mode').value='bar'};
function recallVariation(snapshot,index){if(restoreQueue.busy()||resetting||modules.some(m=>m.opening||m.activating))return alertStatus('Wait for instruments to finish opening');if(recallQueue.pending?.time!=null)return alertStatus('Recall already entering the audio scheduling window');stopArrangement();if(running&&$('recall-mode').value==='bar'){recallQueue.arm(snapshot,index,step);refreshRecall();alertStatus('Recall queued · changes apply at next unscheduled bar');return}cancelRecall();liveLaneClock.reset();carryCuePhase=false;applyRecall(snapshot,index)}

function refreshVariations(){window.refreshMorphCorners?.();variationEls.forEach(({recall,store},i)=>{const saved=!!variations[i];recall.disabled=!saved;recall.textContent=String.fromCharCode(65+i)+(saved?' · Recall':' · Empty');recall.setAttribute('aria-pressed',String(variationLast===i));store.textContent=saved?'Replace':'Store';store.title=(saved?'Replace ':'Store ')+'variation '+String.fromCharCode(65+i)});$('variation-summary').textContent='Performance variations · '+variations.filter(Boolean).length+' / '+StudioCore.bankSize;$('variation-undo').disabled=!variationUndo;$('variation-clear').disabled=!variations.some(Boolean);refreshRecall();refreshArrangement()}
function applyRecall(snapshot,index,scheduled=false,glide=0,linear=false){window.invalidateMorph?.();const before=StudioCore.variation(state);state=StudioCore.applyVariation(state,snapshot);variationUndo=before;variationLast=index;syncEngine(glide,linear);if(scheduled)queueTransportPaint(4);else{updateTracks();updateTiles();syncStep();refreshVariations()}persist();alertStatus(index<0?'Previous variation recalled · Undo toggles between the two states':'Variation '+String.fromCharCode(65+index)+' recalled · audio memories preserved')}
function makeVariations(){for(let i=0;i<StudioCore.bankSize;i++){const slot=element('div','variation-slot'),recall=element('button','small-button variation-recall'),store=element('button','small-button');recall.type=store.type='button';recall.setAttribute('aria-label','Recall variation '+String.fromCharCode(65+i));store.setAttribute('aria-label','Store variation '+String.fromCharCode(65+i));recall.onclick=()=>{if(variations[i])recallVariation(variations[i],i)};store.onclick=()=>{if(resetting)return;if(variations[i]&&!confirm('Replace variation '+String.fromCharCode(65+i)+'?'))return;variations[i]=StudioCore.variation(state);variationLast=-1;refreshVariations();alertStatus('Variation '+String.fromCharCode(65+i)+' stored · no instrument state changed')};slot.append(recall,store);$('variation-slots').append(slot);variationEls.push({recall,store})}$('variation-undo').onclick=()=>{if(variationUndo)recallVariation(variationUndo,-1)};$('variation-clear').onclick=()=>{if(recallQueue.pending?.time!=null)return alertStatus('Wait for the queued recall to finish');if(!confirm('Clear all four performance variations? Current mix and instruments stay unchanged.'))return;stopArrangement();cancelRecall();variations=Array(StudioCore.bankSize).fill(null);variationLast=-1;refreshVariations();alertStatus('Variation bank cleared · current mix retained')};refreshVariations()}
// Arrangement uses the same recall queue and transport clock, not a second timer.
function harmonyLabel(h){if(!h)return 'Capture chord';if(!h.enabled)return 'Unlinked';return ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][h.root]+' '+h.quality}
let previewSlot=-1,previewKey='',frozenPreviewKey='',cueLaunchAction=null,cueLaunchPress=null;
function cueRotationLabel(c){return c?.rotation?({phrase:'Phrase',accents:'Accents',voices:'Voices'}[c.rotationMode||'phrase']+' '+(c.rotation>0?'+':'')+c.rotation):'No rotation'}
function cueRotationValue(c){return c?.rotation&&c.rotationMode&&c.rotationMode!=='phrase'?c.rotationMode+':'+c.rotation:String(c?.rotation||0)}
function cueForPreview(i){return arrangementChain.active?arrangementChain.preview(i):StudioCore.previewCue(arrangementPlan,variations,i)}
function closeCuePreview(returnFocus=false){const i=previewSlot;previewSlot=-1;refreshCuePreview();if(returnFocus&&i>=0&&arrangementEls[i]&&!arrangementEls[i].box.hidden&&!arrangementEls[i].inspect.disabled)arrangementEls[i].inspect.focus()}
function refreshCueLaunch(){
 const b=$('cue-preview-play');if(!b)return;
 const active=arrangementChain.active;
 const unavailable=active?!arrangementChain.hasCue(previewSlot):!arrangementPlan.cues[previewSlot]||!variations[arrangementPlan.cues[previewSlot].variation];
 const disabled=resetting||restoreQueue.busy()||arrangementStarting||(!active&&!!recallQueue.pending)||(active&&(!running||(recallQueue.pending&&!arrangementPending)))||modules.some(m=>m.opening||m.activating)||previewSlot<0||unavailable;
 if(b.disabled!==disabled)b.disabled=disabled;
 const queued=active?arrangementChain.queuedJump:null,cancel=queued?.slot===previewSlot;
 const label=cancel?'Cancel launch':active?'Launch next bar':'Play from here';if(b.textContent!==label)b.textContent=label;
 const slot=previewSlot,generation=arrangementChain.generation;cueLaunchAction=()=>{
  if(slot!==previewSlot||active!==arrangementChain.active||generation!==arrangementChain.generation){refreshArrangement();return}
  if(cancel){const ok=arrangementChain.cancelJump(queued.slot,queued.step);refreshQueuedLaunch();alertStatus(ok?'Launch cancelled · arrangement continues':'Launch already entered scheduling window')}
  else launchArrangement(slot);
 };
 const title=cancel?'Cancel this unscheduled launch and retain the original arrangement.':active?'Launch this frozen cue at the next unscheduled bar. Already queued audio is retained; the latest request wins.':'Start from this cue using current tempo, harmony and clock state unless specified. Loop wraps to the first saved cue.';if(b.title!==title)b.title=title;
}
function refreshCuePreview(){
 const panel=$('cue-preview');if(!panel)return;refreshCueLaunch();
 const frozen=arrangementChain.active;
 // A frozen arrangement is immutable for its whole playback generation.
 // Do not sanitize/clone every cue just to enable its inspect button.
 const available=i=>frozen?arrangementChain.hasCue(i):!!(arrangementPlan.cues[i]&&variations[arrangementPlan.cues[i].variation]);
 if(previewSlot>=0&&!available(previewSlot)){previewSlot=-1;refreshCueLaunch()}
 arrangementEls.forEach(({inspect},i)=>{const expanded=String(i===previewSlot),disabled=!available(i);if(inspect.getAttribute('aria-expanded')!==expanded)inspect.setAttribute('aria-expanded',expanded);if(inspect.disabled!==disabled)inspect.disabled=disabled});
 panel.hidden=previewSlot<0;
 if(previewSlot<0){previewKey='';frozenPreviewKey='';return}
 const frozenKey=frozen?arrangementChain.generation+':'+previewSlot:'';
 if(frozenKey&&frozenKey===frozenPreviewKey)return;
 const cue=cueForPreview(previewSlot);
 if(!cue){previewSlot=-1;panel.hidden=true;previewKey='';frozenPreviewKey='';return}
 frozenPreviewKey=frozenKey;
 const key=JSON.stringify([cue,frozen]);if(key===previewKey)return;previewKey=key;
 $('cue-preview-title').textContent='Cue '+(cue.slot+1)+' · '+String.fromCharCode(65+cue.index)+' · '+(frozen?'Frozen playback':'Saved score');
 const h=cue.harmony;
 $('cue-preview-meta').textContent=[cue.bars+' bar'+(cue.bars===1?'':'s'),cue.bpm!=null?cue.bpm+' BPM':'Inherited tempo',h?(harmonyLabel(h)+(h.enabled?' · '+h.voicing+' · inv '+h.inversion+' · shift '+h.shift:'')):'Inherited harmony',cueRotationLabel(cue),cue.carryPhase?'Carry lane clocks':'Align lane clocks',cue.glideFull?'Level/send glide · whole cue ('+cue.bars+' bars)'+(cue.glideEase?' · eased':cue.glideLinear?' · linear':''):cue.glide?'Level/send glide '+(cue.glide===.5?'½':'1')+' bar':'Normal mix response'].join(' / ');
 const grid=$('cue-preview-score');grid.replaceChildren();const solo=cue.snapshot.tracks.some(t=>t.solo);
 for(const t of cue.snapshot.tracks){
  const row=element('div','cue-preview-lane'),silent=t.mute||(solo&&!t.solo),label=element('span','cue-preview-name',t.name),cells=element('div','cue-preview-steps'),info=element('span','cue-preview-info',StudioCore.clockLabel(t.division)+' · φ'+t.phase+' · '+t.chance+'%');
  row.dataset.silent=String(silent);row.style.setProperty('--ac',t.color);cells.setAttribute('role','img');
  const summary=[];
  for(let j=0;j<16;j++){const hit=j<t.cycle&&t.steps[j],accent=StudioCore.stepAccent(t,j),mask=StudioCore.noteMaskValue(t.noteMask?.[j]),slots=[1,2,3,4].filter(n=>mask&(1<<(n-1))).join(''),cell=element('span','cue-preview-step',hit?slots:'');cell.dataset.hit=String(hit);cell.dataset.outside=String(j>=t.cycle);if(hit){cell.style.setProperty('--accent',String(.25+.75*accent));summary.push((j+1)+': '+Math.round(accent*100)+'%'+(slots?' voices '+slots:''))}cell.setAttribute('aria-hidden','true');cells.append(cell)}
  const pulse=t.voicePulse?.some(n=>n>1)?' · pulses '+t.voicePulse.map((n,i)=>n+(t.voicePulsePhase?.[i]?'+'+t.voicePulsePhase[i]:'')).join(':'):'';info.title=pulse?'Voice pulses (divider + offset) '+t.voicePulse.map((n,i)=>n+'+'+(t.voicePulsePhase?.[i]||0)).join(', '):'';if(pulse)info.textContent+=pulse;cells.setAttribute('aria-label',t.name+', '+t.cycle+' steps, '+(silent?'silent, ':'')+(summary.length?summary.join('; '):'no gates')+pulse);row.append(label,cells,info);grid.append(row)
 }
}
let preflightKey='';
function refreshArrangementPreflight(){
 const panel=$('arrangement-preflight');if(!panel)return;
 const visible=$('arrangement-editor').open&&!arrangementChain.active&&!arrangementStarting&&arrangementPlan.cues.some(Boolean);
 panel.hidden=!visible;if(!visible){preflightKey='';return}
 const report=StudioCore.arrangementPreflight(arrangementPlan,variations,modules,pendingScenes),key=JSON.stringify(report);
 if(key===preflightKey)return;preflightKey=key;
 const ready=report.lanes.filter(l=>l.status==='started').length;
 $('preflight-summary').textContent=ready+' / '+report.lanes.length+' potential lanes started · '+report.cues+' playable cue'+(report.cues===1?'':'s')+(report.missing.length?' · empty variation: cue '+report.missing.map(i=>i+1).join(', '):'');
 const list=$('preflight-lanes');list.replaceChildren();
 const status={started:'Started',loading:'Loading',staged:'Scene staged',retry:'Restore failed', 'not-started':'Not started · no staged scene'};
 for(const l of report.lanes){const item=element('li','preflight-lane');item.dataset.state=l.status;
  item.append(element('span','',modules[l.id].name),element('span','',status[l.status]+(l.embedded?' · embedded audio pending':'')+' · cue '+l.slots.map(i=>i+1).join(', ')));list.append(item)}
}
// A live request changes only transient transport metadata. Do not rewrite
// the cue editor, reset its playing progress or repaint its frozen score.
function refreshArrangementStatus(){
 const out=$('arrangement-status'),active=arrangementChain.active||arrangementStarting;let label;
 if(active&&arrangementCurrent)label='Cue '+(arrangementCurrent.slot+1)+' · '+String.fromCharCode(65+arrangementCurrent.index)+' · '+arrangementCurrent.bars+' bar'+(arrangementCurrent.bars===1?'':'s')+(arrangementCurrent.harmony?' · '+harmonyLabel(arrangementCurrent.harmony):'')+(arrangementCurrent.bpm!=null?' · '+arrangementCurrent.bpm+' BPM':'')+(arrangementCurrent.rotation?' · '+cueRotationLabel(arrangementCurrent):'')+(arrangementCurrent.carryPhase?' · Carry clocks':'');
 else if(active)label='Armed · next bar';
 else if(arrangementChain.complete)label='Complete · final mix retained';
 else label=arrangementPlan.cues.some(c=>c&&variations[c.variation])?'Ready':'Store variations to arrange';
 const jump=arrangementChain.queuedJump;if(active&&arrangementPending)label+=' · Cue '+(arrangementPending.slot+1)+' switching';if(active&&jump)label+=' · Cue '+(jump.slot+1)+' queued · bar '+(Math.floor(jump.step/16)+1);
 if(out.textContent!==label)out.textContent=label;
}
function refreshQueuedLaunch(){refreshArrangementStatus();refreshCueLaunch()}
function refreshArrangement(){
 if(!$('arrangement-run')||!arrangementEls.length)return;
 ensureArrangementRows();refreshArrangementPage();
 const active=arrangementChain.active||arrangementStarting;
 $('arrangement-run').textContent=active?'Stop arrangement':'Play arrangement';
 $('arrangement-run').setAttribute('aria-pressed',String(active));
 $('arrangement-run').disabled=!active&&!arrangementPlan.cues.some(c=>c&&variations[c.variation]);
 $('arrangement-fill').disabled=active||!variations.some(Boolean);$('arrangement-clear').disabled=active||!arrangementPlan.cues.some(Boolean);
 $('arrangement-loop').checked=arrangementPlan.loop;$('arrangement-loop').disabled=active;
 arrangementEls.forEach(({box,sel,bars,progress,chord,clearChord,tempo,clearTempo,rotation,glide,phaseCarry,earlier,later,duplicate},i)=>{
  if(box.hidden)return;const c=arrangementPlan.cues[i],ready=!!(c&&variations[c.variation]);sel.value=c?String(c.variation):'';bars.value=String(c?.bars||1);sel.disabled=active;bars.disabled=active||!c;box.dataset.ready=String(ready);box.dataset.active=String(active&&arrangementCurrent?.slot===i);
  earlier.disabled=active||!!recallQueue.pending||!c||i===0;later.disabled=active||!!recallQueue.pending||!c||i===arrangementPlan.cues.length-1;duplicate.disabled=active||!!recallQueue.pending||!c||!arrangementPlan.cues.includes(null);
  chord.disabled=active||!c;chord.textContent=harmonyLabel(c?.harmony);chord.dataset.captured=String(!!c?.harmony);chord.title=c?.harmony?'Replace captured harmony with current Harmony panel state':'Capture current Harmony panel state';clearChord.disabled=active||!c?.harmony;clearChord.hidden=!c?.harmony;
  tempo.disabled=active||!c;tempo.textContent=c?.bpm!=null?c.bpm+' BPM':'Capture BPM';tempo.dataset.captured=String(c?.bpm!=null);tempo.title='Capture current studio tempo for this cue';clearTempo.disabled=active||c?.bpm==null;clearTempo.hidden=c?.bpm==null;rotation.disabled=active||!c;rotation.value=cueRotationValue(c);phaseCarry.disabled=active||!c;phaseCarry.value=c?.carryPhase?'carry':'align';glide.disabled=active||!c;glide.value=c?.glideFull?(c.glideEase?'ease':c.glideLinear?'linear':'full'):String(c?.glide||0);
  box.style.setProperty('--ac',c?['#dbbf9c','#d5c77f','#83c2bf','#bda7df'][c.variation]:'#899497');const fraction=active&&arrangementCurrent?.slot===i&&position>=0?Math.max(0,Math.min(1,(position-arrangementCurrent.startStep+1)/(arrangementCurrent.endStep-arrangementCurrent.startStep))):0;const width=(fraction*100)+'%';if(progress.style.width!==width)progress.style.width=width;
  Array.from(sel.options).forEach(o=>{if(o.value!=='')o.textContent=String.fromCharCode(65+Number(o.value))+(variations[Number(o.value)]?'':' · empty')})
 });
 refreshArrangementStatus();
 refreshCuePreview();updateRestorePanel();
}
function stopArrangement(){if(arrangementChain.active||arrangementStarting||arrangementChain.complete){resetScoreCarry();arrangementChain.stop();arrangementStarting=false;arrangementCurrent=null;if(arrangementPending&&recallQueue.pending?.time===null){cancelRecall();arrangementPending=false}refreshArrangement()}}
function advanceArrangement(tick){
 if(!arrangementChain.active||recallQueue.pending||tick%16!==0)return;
 const cue=arrangementChain.advance(tick);
 if(cue){const snapshot=(carriedVoices.some(Boolean)||carriedDecay.some(Boolean)||carriedAccents.some(Boolean)||carriedMotion.some(Boolean))?StudioCore.carryVoiceRhythms(cue.snapshot,state,carriedVoices,carriedDecay,carriedAccents,carriedMotion):cue.snapshot;if(recallQueue.arm(snapshot,cue.index,tick)){arrangementPending=cue;queueTransportPaint(3)}}
 else if(!arrangementChain.active){resetScoreCarry();arrangementCurrent=null;queueTransportPaint(2)}
}
function arrangementProgress(){
 if(!arrangementChain.active||!arrangementCurrent||position<0)return;
 const {slot,startStep,endStep}=arrangementCurrent;
 const pct=Math.max(0,Math.min(1,(position-startStep+1)/(endStep-startStep)));
 if(arrangementEls[slot])arrangementEls[slot].progress.style.width=(pct*100)+'%';
}
function moveArrangementCue(i,direction){
 if(resetting||restoreQueue.busy()||arrangementChain.active||arrangementStarting||recallQueue.pending)return;
 const next=StudioCore.moveCue(arrangementPlan,i,direction);if(!next)return;
 arrangementPlan=next;arrangementPage=Math.floor((i+direction)/StudioCore.arrangementSize);if(previewSlot===i)previewSlot=i+direction;else if(previewSlot===i+direction)previewSlot=i;refreshArrangement();persist();
 const dest=i+direction,target=arrangementEls[dest];
 const same=direction<0?target.earlier:target.later,other=direction<0?target.later:target.earlier;
 (same.disabled?other:same).focus({preventScroll:true});
 alertStatus('Cue '+(i+1)+' moved to '+(dest+1)+' · saved mixes unchanged');
}
function duplicateArrangementCue(i){
 if(resetting||restoreQueue.busy()||arrangementChain.active||arrangementStarting||recallQueue.pending)return;
 const result=StudioCore.duplicateCue(arrangementPlan,i);if(!result)return;
 arrangementPlan=result.plan;arrangementPage=Math.floor(result.slot/StudioCore.arrangementSize);if(previewSlot>=0)previewSlot=result.map[previewSlot];refreshArrangement();persist();
 arrangementEls[result.slot].sel.focus();
 alertStatus('Cue '+(i+1)+' copied to '+(result.slot+1)+' · saved mixes unchanged');
}
function arrangementEditBlocked(){return resetting||restoreQueue.busy()||arrangementChain.active||arrangementStarting||!!recallQueue.pending}
function refreshArrangementHistory(){
 if(!arrangementEls.length)return;
 refreshCueLaunch();
 const blocked=arrangementEditBlocked(),undo=arrangementHistory.undoLabel(arrangementPlan),redo=arrangementHistory.redoLabel(arrangementPlan);
 for(const [id,label,verb] of [['arrangement-undo',undo,'Undo'],['arrangement-redo',redo,'Redo']]){
  const b=$(id);b.disabled=blocked||!label;b.title=label?verb+' '+label:verb+' unavailable';
 }
 // Editing locks follow queued recall and staged restore, not just playback.
 refreshArrangementPage();$('arrangement-loop').disabled=blocked;$('arrangement-fill').disabled=blocked||!variations.some(Boolean);$('arrangement-clear').disabled=blocked||!arrangementPlan.cues.some(Boolean);
 arrangementEls.forEach(({sel,bars,chord,clearChord,tempo,clearTempo,rotation,glide,phaseCarry,earlier,later,duplicate},i)=>{
  const c=arrangementPlan.cues[i];sel.disabled=blocked;
  for(const el of [bars,chord,tempo,rotation,glide,phaseCarry])el.disabled=blocked||!c;
  clearChord.disabled=blocked||!c?.harmony;clearTempo.disabled=blocked||c?.bpm==null;
  earlier.disabled=blocked||!c||i===0;later.disabled=blocked||!c||i===arrangementPlan.cues.length-1;duplicate.disabled=blocked||!c||!arrangementPlan.cues.includes(null);
 });
}
function arrangementEdit(label,action){return event=>{
 if(arrangementEditBlocked()){refreshArrangement();return;}
 const before=StudioCore.arrangement(arrangementPlan);action(event);
 arrangementHistory.record(before,arrangementPlan,label);refreshArrangementHistory();
}}
function travelArrangementHistory(redo){
 if(arrangementEditBlocked())return;
 const entry=redo?arrangementHistory.redo(arrangementPlan):arrangementHistory.undo(arrangementPlan);if(!entry)return;
 arrangementPlan=entry.plan;previewSlot=-1;refreshArrangement();persist();
 alertStatus((redo?'Redid ':'Undid ')+entry.label+' · saved mixes unchanged');
 // The initiating button may become disabled on the last undo/redo.
 const other=$(redo?'arrangement-undo':'arrangement-redo'),current=$(redo?'arrangement-redo':'arrangement-undo');if(current.disabled&&!other.disabled)other.focus({preventScroll:true});
}
function refreshArrangementPage(){
 const size=StudioCore.arrangementSize,n=arrangementPlan.cues.length,blocked=arrangementEditBlocked();
 arrangementPage=Math.max(0,Math.min(arrangementPage,n/size-1));
 const start=arrangementPage*size;
 arrangementEls.forEach(({box},i)=>{const hidden=i<start||i>=start+size||i>=n;if(box.hidden!==hidden)box.hidden=hidden});
 const current=arrangementCurrent?.slot;
 const label='Cues '+(start+1)+'–'+(start+size)+' / '+n+(current!=null&&arrangementChain.active?' · playing '+(current+1):'');
 if($('arrangement-page').textContent!==label)$('arrangement-page').textContent=label;
 $('arrangement-prev').disabled=start===0;$('arrangement-next').disabled=start+size>=n;
 $('arrangement-add-page').disabled=blocked||n>=StudioCore.arrangementMaxSize;
 $('arrangement-remove-page').hidden=n===size;
 $('arrangement-remove-page').disabled=blocked||n===size||arrangementPlan.cues.slice(-size).some(Boolean);
}
function changeArrangementPage(delta){
 arrangementPage+=delta;refreshArrangement();
 const b=$(delta<0?'arrangement-prev':'arrangement-next');if(b.disabled)$(delta<0?'arrangement-next':'arrangement-prev').focus({preventScroll:true});
}
function resizeArrangementPage(delta){
 const plan=StudioCore.resizeArrangement(arrangementPlan,delta);if(!plan)return;
 arrangementPlan=plan;if(delta>0)arrangementPage=plan.cues.length/StudioCore.arrangementSize-1;
 if(previewSlot>=plan.cues.length)previewSlot=-1;
 refreshArrangement();persist();
 if(delta>0)arrangementEls[arrangementPage*StudioCore.arrangementSize].sel.focus({preventScroll:true});
 else if($('arrangement-remove-page').hidden||$('arrangement-remove-page').disabled)$('arrangement-add-page').focus({preventScroll:true});
}
function ensureArrangementRows(){
 while(arrangementEls.length>arrangementPlan.cues.length)arrangementEls.pop().box.remove();
 for(let i=arrangementEls.length;i<arrangementPlan.cues.length;i++){
  const box=element('div','arrangement-cue'),sel=element('select'),bars=element('select'),progress=element('div','arrangement-progress'),chordRow=element('div','cue-harmony'),chord=element('button','small-button cue-chord'),clearChord=element('button','small-button cue-clear','×');
  const tempoRow=element('div','cue-harmony'),tempo=element('button','small-button cue-chord'),clearTempo=element('button','small-button cue-clear','×');
  const order=element('div','cue-order'),number=element('span','cue-number',String(i+1)),earlier=element('button','small-button','←'),later=element('button','small-button','→'),inspect=element('button','small-button cue-inspect','View score'),duplicate=element('button','small-button cue-copy','Copy'),actions=element('div','cue-actions');
  duplicate.type='button';duplicate.setAttribute('aria-label','Duplicate cue '+(i+1));duplicate.title='Insert a copy after this cue; shift occupied slots without overwriting';duplicate.onclick=()=>duplicateArrangementCue(i);actions.append(inspect,duplicate);
  inspect.type='button';inspect.setAttribute('aria-label','View score for cue '+(i+1));inspect.setAttribute('aria-controls','cue-preview');inspect.onclick=()=>{previewSlot=previewSlot===i?-1:i;refreshCuePreview()};
  earlier.type=later.type='button';earlier.setAttribute('aria-label','Move cue '+(i+1)+' earlier');later.setAttribute('aria-label','Move cue '+(i+1)+' later');earlier.title='Swap with preceding slot';later.title='Swap with following slot';
  earlier.onclick=()=>moveArrangementCue(i,-1);later.onclick=()=>moveArrangementCue(i,1);order.append(number,earlier,later);
  const rotationRow=element('div','cue-harmony'),rotation=element('select');rotation.setAttribute('aria-label','Cue '+(i+1)+' score rotation');rotation.title='Phrase shifts events by lane steps; Accents shifts enabled-hit dynamics; Voices shifts assigned chords only (Orbital Tissue and Suture). Positive moves later.';
  const off=element('option','','Rotation off');off.value='0';rotation.append(off);
  for(const [kind,label] of [['phrase','Phrase · lane steps'],['accents','Accents · enabled hits'],['voices','Voices · assigned chords']]){
   const group=element('optgroup');group.label=label;
   for(const n of [...Array.from({length:8},(_,j)=>j+1),...Array.from({length:8},(_,j)=>-j-1)]){const opt=element('option','',label.split(' · ')[0]+' '+(n>0?'+':'')+n);opt.value=kind==='phrase'?String(n):kind+':'+n;group.append(opt)}rotation.append(group);
  }
  rotation.onchange=()=>{const c=arrangementPlan.cues[i];if(c&&!arrangementChain.active&&!arrangementStarting){const [kind,value]=rotation.value.includes(':')?rotation.value.split(':'):['phrase',rotation.value],n=Number(value);if(n)c.rotation=n;else delete c.rotation;if(n&&kind!=='phrase')c.rotationMode=kind;else delete c.rotationMode;refreshArrangement();persist()}};
  rotationRow.append(rotation);
  const glideRow=element('div','cue-harmony'),glide=element('select');glide.setAttribute('aria-label','Cue '+(i+1)+' level and send glide');glide.title='Level and send gains reach their exact target in the selected time. Whole cue uses cue length and tempo at entry. Linear uses constant gain slope; the standard glide moves faster at first; Eased moves slowly at both ends. Stopping leaves the current glide running; manual mix changes override affected gains. Existing effect tails remain. Score, mute, pan and effects keep normal response.';
  for(const [v,label] of [[0,'Glide off'],[.5,'Glide ½ bar'],[1,'Glide 1 bar'],['full','Glide whole cue'],['linear','Whole cue · linear'],['ease','Whole cue · eased']]){const opt=element('option','',label);opt.value=v;glide.append(opt)}
  glide.onchange=()=>{const c=arrangementPlan.cues[i];if(c&&!arrangementChain.active&&!arrangementStarting){const linear=glide.value==='linear',ease=glide.value==='ease',full=linear||ease||glide.value==='full',v=full?1:Number(glide.value);if(v)c.glide=v;else delete c.glide;if(full)c.glideFull=true;else delete c.glideFull;if(linear)c.glideLinear=true;else delete c.glideLinear;if(ease)c.glideEase=true;else delete c.glideEase;refreshArrangement();persist()}};glideRow.append(glide);
  const phaseRow=element('div','cue-harmony'),phaseCarry=element('select');phaseCarry.setAttribute('aria-label','Cue '+(i+1)+' lane clock phase');phaseCarry.title='Align to transport (default), or carry each lane clock position into this cue even if its rate changes. Live rate edits still follow the global Keep phase setting. Native instrument clocks are unchanged.';
  for(const [v,label] of [['align','Align clocks'],['carry','Carry clocks']]){const opt=element('option','',label);opt.value=v;phaseCarry.append(opt)}
  phaseCarry.onchange=()=>{const c=arrangementPlan.cues[i];if(c&&!arrangementChain.active&&!arrangementStarting){if(phaseCarry.value==='carry')c.carryPhase=true;else delete c.carryPhase;refreshArrangement();persist()}};phaseRow.append(phaseCarry);
  tempo.type=clearTempo.type='button';tempo.setAttribute('aria-label','Capture tempo for cue '+(i+1));clearTempo.setAttribute('aria-label','Clear tempo for cue '+(i+1));clearTempo.title='Keep current tempo instead';
  chord.type=clearChord.type='button';chord.setAttribute('aria-label','Capture or replace harmony for cue '+(i+1));clearChord.setAttribute('aria-label','Clear captured harmony for cue '+(i+1));clearChord.title='Keep current harmony instead';
  sel.setAttribute('aria-label','Cue '+(i+1)+' variation');bars.setAttribute('aria-label','Cue '+(i+1)+' bars');
  for(const [v,label] of [['','—'],...Array.from({length:StudioCore.bankSize},(_,j)=>[String(j),String.fromCharCode(65+j)])]){const opt=element('option','',label);opt.value=v;sel.append(opt)}
  for(const n of [1,2,4,8,16]){const opt=element('option','',n+' bar'+(n===1?'':'s'));opt.value=n;bars.append(opt)}
  sel.onchange=()=>{arrangementPlan.cues[i]=sel.value===''?null:{...arrangementPlan.cues[i],variation:Number(sel.value),bars:Number(bars.value)||1};refreshArrangement();persist()};
  bars.onchange=()=>{if(arrangementPlan.cues[i])arrangementPlan.cues[i].bars=Number(bars.value);refreshArrangement();persist()};
  chord.onclick=()=>{const c=arrangementPlan.cues[i],h=window.Gravi7yHarmony?.state();if(!c||!h||arrangementChain.active||arrangementStarting)return;c.harmony=StudioCore.cueHarmony(h);refreshArrangement();persist()};
  clearChord.onclick=()=>{const c=arrangementPlan.cues[i];if(c&&!arrangementChain.active&&!arrangementStarting){delete c.harmony;refreshArrangement();persist()}};
  tempo.onclick=()=>{const c=arrangementPlan.cues[i];if(c&&!arrangementChain.active&&!arrangementStarting){c.bpm=state.bpm;refreshArrangement();persist()}};
  clearTempo.onclick=()=>{const c=arrangementPlan.cues[i];if(c&&!arrangementChain.active&&!arrangementStarting){delete c.bpm;refreshArrangement();persist()}};
  for(const [control,prop,label] of [[sel,'onchange','cue variation'],[bars,'onchange','cue duration'],[rotation,'onchange','score rotation'],[glide,'onchange','cue glide'],[phaseCarry,'onchange','cue clock phase'],[chord,'onclick','harmony capture'],[clearChord,'onclick','clear harmony'],[tempo,'onclick','tempo capture'],[clearTempo,'onclick','clear tempo'],[earlier,'onclick','cue move'],[later,'onclick','cue move'],[duplicate,'onclick','cue copy']])control[prop]=arrangementEdit(label,control[prop]);
  tempoRow.append(tempo,clearTempo);chordRow.append(chord,clearChord);box.append(sel,bars,chordRow,tempoRow,rotationRow,glideRow,phaseRow,order,actions,progress);$('arrangement-cues').append(box);arrangementEls.push({box,sel,bars,progress,chord,clearChord,tempo,clearTempo,rotation,glide,phaseCarry,earlier,later,inspect,duplicate})
 }
}
// Start at a saved cue without deleting or rearranging earlier cues. Looping wraps to the first saved cue.
async function launchArrangement(slot=null){
 if(resetting||restoreQueue.busy()||arrangementStarting)return;
 if(arrangementChain.active){
  if(slot===null||!running||modules.some(m=>m.opening||m.activating)|| (recallQueue.pending&&!arrangementPending))return;
  const jump=arrangementChain.requestJump(slot,step,recallQueue.pending?.step??null);
  if(!jump)return alertStatus('Select a frozen playable cue first');
  refreshQueuedLaunch();alertStatus('Cue '+(jump.slot+1)+' queued · bar '+(Math.floor(jump.step/16)+1));return;
 }
 if(recallQueue.pending)return alertStatus('Finish or cancel the queued recall first');if(modules.some(m=>m.opening||m.activating))return alertStatus('Wait for instruments to finish opening');
 if(!arrangementChain.start(arrangementPlan,variations,running?step:0,slot))return alertStatus(slot===null?'Store and select at least one variation':'Select a saved cue first');
 resetScoreCarry();arrangementCurrent=null;arrangementStarting=!running;refreshArrangement();if(!running){await togglePattern();arrangementStarting=false;if(!running)stopArrangement();refreshArrangement()}
}
function makeArrangement(){
 ensureArrangementRows();
 $('arrangement-prev').onclick=()=>changeArrangementPage(-1);$('arrangement-next').onclick=()=>changeArrangementPage(1);
 $('arrangement-add-page').onclick=arrangementEdit('add cue page',()=>resizeArrangementPage(1));
 $('arrangement-remove-page').onclick=arrangementEdit('remove empty cue page',()=>resizeArrangementPage(-1));
 globalThis.refreshArrangementPreflight=refreshArrangementPreflight;globalThis.refreshArrangementHistory=refreshArrangementHistory;
 $('arrangement-editor').addEventListener('toggle',refreshArrangementPreflight);
 $('cue-preview-close').onclick=()=>closeCuePreview(true);
 $('arrangement-loop').onchange=e=>{arrangementPlan.loop=e.target.checked;persist()};
 $('arrangement-fill').onclick=()=>{if(arrangementPlan.cues.some(Boolean)&&!confirm('Replace the arrangement cues and their settings? Saved mixes remain unchanged.'))return;const saved=variations.flatMap((v,i)=>v?[{variation:i,bars:1}]:[]);arrangementPlan.cues=Array.from({length:arrangementPlan.cues.length},(_,i)=>saved[i]||null);refreshArrangement();persist()};
 $('arrangement-clear').onclick=()=>{if(!confirm('Clear arrangement cues and their settings? Saved mixes remain unchanged.'))return;arrangementPlan=StudioCore.arrangement(null);refreshArrangement();persist()};
 for(const [id,prop,label] of [['arrangement-loop','onchange','loop toggle'],['arrangement-fill','onclick','fill cues'],['arrangement-clear','onclick','clear arrangement']]){const el=$(id);el[prop]=arrangementEdit(label,el[prop]);}
 $('arrangement-undo').onclick=()=>travelArrangementHistory(false);$('arrangement-redo').onclick=()=>travelArrangementHistory(true);
 const launchButton=$('cue-preview-play');
 // A label can change at the scheduling deadline during a held press.
 // Keep the action that was visible at pointerdown; keyboard clicks use the current action.
 launchButton.onpointerdown=e=>{if(e.isPrimary&&e.button===0)cueLaunchPress=cueLaunchAction};
 launchButton.onpointercancel=e=>{if(e.isPrimary)cueLaunchPress=null};
 launchButton.onclick=e=>{const action=(e.detail>0&&cueLaunchPress)||cueLaunchAction;cueLaunchPress=null;action?.()};
 $('arrangement-run').onclick=async()=>{if(resetting||restoreQueue.busy())return;if(arrangementChain.active||arrangementStarting){stopArrangement();alertStatus(arrangementPending?'Arrangement stopped · scheduled transition will finish':'Arrangement stopped · current mix retained');return}return launchArrangement()};
 refreshArrangement()
}
function applyTransportPreferences(raw){const p=StudioCore.transportPreferences(raw);keepLanePhase=p.keepLanePhase;$('lane-phase-lock').checked=p.keepLanePhase;$('recall-mode').value=p.recallMode}
function patternData(){return {transportPreferences:StudioCore.transportPreferences({keepLanePhase,recallMode:$('recall-mode').value}),format:'constil8t0R studio mixer/pattern',version:6,...state,harmony:window.Gravi7yHarmony?.state(),paletteSeeds,variations,arrangement:StudioCore.arrangement(arrangementPlan),rhythm:rhythmAPI()?.serialize?.()||pendingScenes[8]?.data||pendingRhythm}}
function savePattern(){palettePinned=true;download(new Blob([JSON.stringify(patternData(),null,2)],{type:'application/json'}),'constil8t0r-studio-pattern.json');alertStatus('Mixer and pattern saved · no instrument scenes')}
$('save-pattern').onclick=savePattern;
$('save').onclick=()=>{try{if(restoreQueue.busy()||resetting||modules.some(m=>m.opening||m.activating))throw Error('Wait for instruments to finish opening');const scenes=modules.map((m,i)=>{if(!m.started)return pendingScenes[i];const api=m.frame.contentWindow.StudioModule;if(!api?.exportScene)throw Error('No scene exporter for '+m.name);return {module:i+1,data:api.exportScene()}});const data={...patternData(),format:'IntInt studio session',version:8,masterMuted:muted,scenes};StudioCore.sessionScenes(data);const blob=new Blob([JSON.stringify(data)],{type:'application/json'});if(blob.size>StudioCore.sceneLimit)throw Error('Session exceeds 128 MiB; export individual large memories');palettePinned=true;download(blob,'constil8t0r-session-'+new Date().toISOString().slice(0,10)+'.json');alertStatus('Session saved · '+scenes.filter(Boolean).length+' instrument scenes + mixer and pattern')}catch(e){alertStatus('Session not saved: '+e.message)}};
$('load').onclick=()=>{if(!restoreQueue.busy())$('file').click()};$('file').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>StudioCore.sceneLimit)throw Error('File exceeds 128 MiB');const v=JSON.parse(await f.text());if(restoreQueue.busy())throw Error('Wait for scene restoration to finish');if(recallQueue.pending?.time!=null)throw Error('Wait for the queued recall to finish');if(resetting||modules.some(m=>m.opening||m.activating))throw Error('Wait for instruments to finish opening');const isSession=v.format==='IntInt studio session';let staged=null;if(isSession){staged=StudioCore.sessionScenes(v);if(running||modules.some(m=>m.frame)||pendingScenes.some(Boolean)||mixRecorder.busy())throw Error('Save your current session, then reset workspace before loading a full session')}else if(!Array.isArray(v.tracks)||![8,9,10].includes(v.tracks.length))throw Error('Not a valid studio pattern');const importedBank=v.variations===undefined?null:StudioCore.variationBank(v.variations),importedArrangement=StudioCore.arrangement(v.arrangement);const nextState=sanitize(v),savedSeeds=StudioTimbre.normalizeSeeds(v.paletteSeeds);if(isSession){pendingScenes=staged;sessionReview={ids:staged.flatMap((scene,i)=>scene?[i]:[]),bytes:f.size};restoreInfo=null;modules.forEach(m=>m.restoreError='');muted=!!v.masterMuted;$('masterMute').setAttribute('aria-pressed',String(muted));pendingRhythm=staged[8]?null:v.rhythm||null}else{pendingRhythm=v.rhythm||null;if(pendingScenes[8])pendingRhythm=null;if(modules[8].started&&pendingRhythm){rhythmAPI()?.restore?.(pendingRhythm);pendingRhythm=null}}stopArrangement();arrangementHistory.clear();previewSlot=-1;arrangementPlan=importedArrangement;arrangementPage=0;state=nextState;window.Gravi7yHarmony?.restore(v.harmony);window.resetPerformance?.();cancelRecall();if(importedBank)variations=importedBank;else if(isSession)variations=Array(StudioCore.bankSize).fill(null);if(isSession||v.transportPreferences!==undefined)applyTransportPreferences(v.transportPreferences);variationUndo=null;variationLast=-1;refreshVariations();palettePinned=!!savedSeeds;paletteSeeds=savedSeeds||StudioTimbre.seeds();updateTracks();updateTiles();syncEngine();persist();alertStatus(isSession?'Session staged · '+staged.filter(Boolean).length+' scenes · choose Restore all or individual scenes':'Mixer and pattern restored · timbres apply to new voices / reopened modules.')}catch(err){alertStatus('Unable to load: '+err.message)}finally{e.target.value=''}};
const keyMaps=[
 ['A:low mark','S:mark','D:mark','F:mark','G:mark','H:mark','J:mark','K:high mark'],
 ['A:½ orbit','S:¾ orbit','D:1 orbit','F:1¼ orbit','G:1½ orbit','H:2 orbit','J:½ orbit','K:¾ orbit'],
 ['A:thread 1','S:thread 2','D:thread 3','F:thread 4','G:thread 5','H:thread 6','J:thread 7','K:thread 8'],
 ['A:low voice','S:mid voice','D:high voice','F:capture I','G:capture II','H:capture III','J:play I','K:play II','L:play III'],
 ['A:east seed','S:south seed','D:west seed','F:north seed','G:capture','H:drift','J:split','K:blend'],
 ['A:path I','S:path II','D:path III','F:trace','G:capture','H:paths','J:duplicate','K:seed'],
 ['A:path I','S:path II','D:path III','F:duet','G:branch','H:paths','J:capture','K:seed'],
 ['A:state A','S:state B','D:state C','F:A + B','G:B + C','H:C + A','J:run / pause','K:pitch lock'],
 ['A:sub','S:edge','D:dust','F:wire','G:new rhythm','H:fracture','J:pause / play','K:next lane'],['A:sub','S:tone','D:noise','F:metal','E:record','G:generate','J:pause / play','Backspace:delete']
];let renderedKeys=-1;function renderKeyboard(){const el=$('keyboard');el.hidden=overview;if(overview||renderedKeys===selected)return;renderedKeys=selected;$('keycaps').replaceChildren();for(const spec of [...keyMaps[selected],...(selected===9?[]:[selected===8?'R:pause':'R:release','Backspace:delete']),'V:select']){const [key,label]=spec.split(':');const b=element('button','keycap');b.type='button';b.dataset.key=key.toLowerCase();b.append(element('kbd','',key==='Backspace'?'⌫':key),element('span','',label));b.title=key+' · '+label;b.onclick=()=>moduleKey(selected,key.toLowerCase());$('keycaps').append(b)}}
function moduleKey(id,key){if(resetting||overview||selected!==id||!modules[id].started)return false;const k=key.toLowerCase();if(k==='v')return toggleSelection();let ok=false;try{ok=!!modules[id].frame.contentWindow.StudioModule.key(k)}catch(e){alertStatus(names[id]+': '+e.message)}if(ok){const b=[...$('keycaps').children].find(x=>x.dataset.key===k);if(b){b.classList.add('hit');clearTimeout(b._hit);b._hit=setTimeout(()=>b.classList.remove('hit'),180)}}return ok}
function closeMenu(){$('context-menu').hidden=true}
function showMenu(id,x,y,nativeAction=null,stepIndex=null){const m=modules[id],menu=$('context-menu');menu.replaceChildren();menu.style.setProperty('--c',colors[id]);const h=element('div','context-title',m.name);menu.append(h);const item=(label,fn)=>{const b=element('button','',label);b.type='button';b.setAttribute('role','menuitem');b.onclick=()=>{closeMenu();fn()};menu.append(b)};item(m.started?'Open instrument':'Start instrument',()=>openModule(id));if(nativeAction)item(id===7?'Lock / unlock pitch at pointer':id<4?'Release / erase at pointer':'Inspect / release at pointer',nativeAction);if(m.started){const api=m.frame.contentWindow.StudioModule;if(api.setSelectionMode)item(api.getSelectionMode()?'Perform · V':'Select · V',()=>{if(selected!==id||overview)openModule(id);api.setSelectionMode(!api.getSelectionMode());syncSelection()});if(api.selectEvery)for(const label of editLabels)item(label,()=>editVoices(id,label));if(api.getSelectionMode?.()&&selected===id&&!overview){item('Duplicate selection',()=>moduleKey(id,'duplicate-selection'));if(id>=4)item('Undo edit',()=>moduleKey(id,'undo-selection'))}for(const [label,action] of api.menu)item(label,()=>api.action(action));if(id!==9)item(id>=8?'Pause rhythm · R':'Release voices  ·  R',()=>api.action('release'));if(id===3)item('Pause all memory layers',()=>api.action('pause-layers'));if(id>=4&&id<=6)item('Clear captured islands',()=>api.action('erase-memories'))}if(stepIndex!==null)item('Toggle step '+(stepIndex+1),()=>window.performScoreEdit('step edit',()=>{state.tracks[id].steps[stepIndex]=!state.tracks[id].steps[stepIndex];updateTracks();persist()}));item(state.tracks[id].mute?'Unmute channel':'Mute channel',()=>trackEls[id].mute.click());item(state.tracks[id].solo?'Unsolo channel':'Solo channel',()=>trackEls[id].solo.click());item('Randomize lane',()=>window.performScoreEdit('scatter lane',()=>{state.tracks[id].steps=state.tracks[id].steps.map((_,j)=>j===0||Math.random()<.54);updateTracks();persist()}));item('Fill lane',()=>window.performScoreEdit('fill lane',()=>{state.tracks[id].steps.fill(true);updateTracks();persist()}));item('Clear lane',()=>window.performScoreEdit('clear lane',()=>{state.tracks[id].steps.fill(false);updateTracks();persist()}));const hint=element('div','context-hint','Right-drag · pan / level');menu.append(hint);menu.hidden=false;menu.style.left=Math.max(6,Math.min(x,innerWidth-menu.offsetWidth-6))+'px';menu.style.top=Math.max(6,Math.min(y,innerHeight-menu.offsetHeight-6))+'px'}
function mixGesture(id,dx,dy){let t=state.tracks[id];t.pan=Math.max(-1,Math.min(1,t.pan+dx/110));t.volume=Math.max(0,Math.min(1,t.volume-dy/160));updateTracks();syncEngine();persist();alertStatus(names[id]+' · pan '+Math.round(t.pan*100)+' · level '+Math.round(t.volume*100)+'%')}
let rightDrag=null,ignoreContextUntil=0;document.addEventListener('pointerdown',e=>{if(e.button===0&&!e.target.closest('#context-menu'))closeMenu();if(e.button!==2)return;const target=e.target.closest('[data-module]');rightDrag={id:target?+target.dataset.module:selected,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};try{e.target.setPointerCapture(e.pointerId)}catch{}e.preventDefault()},true);document.addEventListener('pointermove',e=>{if(!rightDrag||!(e.buttons&2))return;const d=rightDrag;if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<7)return;d.moved=true;closeMenu();mixGesture(d.id,e.clientX-d.lastX,e.clientY-d.lastY);d.lastX=e.clientX;d.lastY=e.clientY;ignoreContextUntil=performance.now()+400},true);document.addEventListener('pointerup',e=>{if(e.button===2){if(rightDrag?.moved)ignoreContextUntil=performance.now()+400;rightDrag=null}},true);document.addEventListener('pointercancel',()=>{rightDrag=null},true);document.addEventListener('contextmenu',e=>{e.preventDefault();if(performance.now()<ignoreContextUntil)return;const target=e.target.closest('[data-module]'),step=e.target.closest('[data-step]');showMenu(target?+target.dataset.module:selected,e.clientX,e.clientY,null,step?+step.dataset.step:null)},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('context-menu').hidden){closeMenu();e.preventDefault()}else if(e.shiftKey){showBoard();e.preventDefault()}else if(moduleKey(selected,'escape'))e.preventDefault();return}if(e.target?.closest?.('.step,.step-label,#expressive-pad'))return;if(e.repeat||e.altKey||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName)||e.target?.isContentEditable)return;if(e.ctrlKey||e.metaKey){if(e.key.toLowerCase()==='d'&&moduleKey(selected,'duplicate-selection'))e.preventDefault();return}if(/^[1-9]$/.test(e.key)){e.preventDefault();openModule(+e.key-1)}else if(e.key===' '&&e.target===document.body){e.preventDefault();togglePattern()}else if(moduleKey(selected,e.key)){e.preventDefault();e.stopPropagation()}},true);
const fxNames=['Halo','Fragments','Orbit'],fxLabels=['Shimmer / space','Grain / scatter','Stereo / tempo echo'],fxChars=['Lift','Scatter','Feedback'];
function makeFX(){for(let i=0;i<3;i++){const card=element('article','fx-unit fx-'+i),graphic=element('canvas','fx-graphic');graphic.width=180;graphic.height=68;graphic.setAttribute('aria-hidden','true');const head=element('div','fx-unit-head');head.append(element('strong','',fxNames[i]),element('span','',fxLabels[i]));const controls=element('div','fx-controls'),values=[];for(const [id,title] of [['character',fxChars[i]],['level','Return']]){const label=element('div','fx-control'),caption=element('button','quick-reset',title),r=element('input'),out=element('output');caption.type='button';caption.title='Reset '+fxNames[i]+' '+title;caption.setAttribute('aria-label',caption.title);caption.onclick=()=>resetFXParam(i,id);r.type='range';r.min='0';r.max='1';r.step='.01';r.setAttribute('aria-label',fxNames[i]+' '+title);r.oninput=()=>{state.fx[i][id]=+r.value;out.textContent=Math.round(+r.value*100);syncEngine();persist()};r.ondblclick=()=>resetFXParam(i,id);label.append(caption,r,out);controls.append(label);values.push({id,r,out})}const meter=element('div','fx-meter'),bar=element('i');meter.append(bar);card.append(head,graphic,controls,meter);$('fx-units').append(card);fxEls.push({values,meter:bar,graphic,g:graphic.getContext('2d')})}}
function updateFX(){fxEls.forEach((e,i)=>e.values.forEach(({id,r,out})=>{r.value=state.fx[i][id];out.textContent=Math.round(state.fx[i][id]*100)}))}
function drawFX(){for(let i=0;i<3;i++){const e=fxEls[i];if(!e||!visiblePreview(e.graphic))continue;const c=e.g,w=e.graphic.width,h=e.graphic.height,k=state.fx[i].character;c.clearRect(0,0,w,h);const a=engine.fxMeters[i],energy=measure(a);e.meter.style.width=Math.min(100,energy*280)+'%';const color=['#bacfbd','#d2b4a1','#b6c4df'][i];c.strokeStyle=color;c.fillStyle=color;c.lineWidth=.7;if(i===0){for(let j=0;j<7;j++){c.globalAlpha=.6-j*.065;const r=9+j*(4+k*3);c.beginPath();c.ellipse(w*.5,h*.5,r*1.65,r*.65,0,0,Math.PI*2);c.stroke()}c.globalAlpha=1;c.beginPath();c.arc(w*.5,h*.5,2+energy*16,0,Math.PI*2);c.fill()}else if(i===1){for(let j=0;j<21;j++){let x=9+j*8,hh=5+(Math.sin(j*2.7)*.5+.5)*(12+k*30);c.globalAlpha=.35+energy*.4;c.fillRect(x,h*.5-hh/2,2+k*2,hh)}c.globalAlpha=1}else{for(let j=0;j<8;j++){const x=16+j*21,hh=(1-j/9)*(14+k*27);c.globalAlpha=1-j*.1;c.beginPath();c.moveTo(x,h*.5-hh);c.lineTo(x,h*.5+hh);c.stroke();c.beginPath();c.arc(x,h*.5,2+energy*5,0,Math.PI*2);c.fill()}c.globalAlpha=1}if(a){c.strokeStyle='#e2edda';c.beginPath();for(let x=0;x<w;x++){let y=h*.5+sample[Math.floor(x/w*sample.length)]*h*1.8;x?c.lineTo(x,y):c.moveTo(x,y)}c.stroke()}}}
function destroyModule(m){if(m.frame){m.frame.remove();m.frame=null}engine.destroy(m.i);Object.assign(m,{ready:false,started:false,opening:false,activating:false,restoring:false,level:0});let tile=tileEls[m.i];tile.bar.style.width='0%';tile.ctx.clearRect(0,0,tile.live.width,tile.live.height)}
function stopPattern(){stopArrangement();arrangementPending=false;cancelRecall(true);running=false;for(const i of [1,2])modules[i].frame?.contentWindow?.StudioModule?.cancelScoreStrokes?.();syncRhythm();musicClock.remove(timer);timer=null;queued=[];playedGateEvent=null;position=-1;engine.resetGates();setTransportButtons(false);syncStep()}
function mixerUpdate(message){updateTracks();updateTiles();updateCenter();syncEngine();persist();alertStatus(message)}
function resetColumn(key){const defaults=defaultTracks();if(key.startsWith('send')){let j=+key.slice(-1);state.tracks.forEach(t=>t.sends[j]=Math.round((Math.random()**1.5)*.8*100)/100);mixerUpdate(fxNames[j]+' sends randomized');return}if(!['volume','pan','mute','solo'].includes(key))return;state.tracks.forEach((t,i)=>t[key]=key==='pan'?Math.round((Math.random()*1.8-.9)*50)/50:defaults[i][key]);mixerUpdate({volume:'Channel levels restored',pan:'Channel pans randomized',mute:'All mutes cleared',solo:'All solos cleared'}[key])}
function resetFXParam(i,id){state.fx[i][id]=defaultFX()[i][id];mixerUpdate(fxNames[i]+' '+(id==='level'?'return':'character')+' restored')}
function newPalette(){palettePinned=false;paletteSeeds=StudioTimbre.seeds();persist();alertStatus('New timbres for new voices · reset a module to replace its existing palette. Loops retained.')}
function resetLevels(){state.master=.78;state.tracks.forEach(t=>t.volume=.8);const defaults=defaultFX();state.fx.forEach((f,i)=>f.level=defaults[i].level);muted=false;$('masterMute').setAttribute('aria-pressed','false');updateTracks();syncEngine();persist();alertStatus('Levels restored')}
function resetMixer(){if(recallQueue.pending?.time!=null)return alertStatus('Wait for the queued recall to finish');cancelRecall();window.resetPerformance?.();const fresh=defaultTracks();state.tracks.forEach((t,i)=>{Object.assign(t,{...fresh[i],steps:t.steps,accents:t.accents,panMotion:t.panMotion,chance:t.chance,...(t.noteMask?{noteMask:t.noteMask,noteDecay:t.noteDecay,voicePulse:t.voicePulse,voicePulsePhase:t.voicePulsePhase}:{}),cycle:t.cycle,phase:t.phase,division:t.division})});state.fx=defaultFX();state.master=.78;muted=false;$('masterMute').setAttribute('aria-pressed','false');updateTracks();updateTiles();syncEngine();persist();alertStatus('Mixer and effects restored · patterns retained')}
function resetWorkspace(all=false){if(resetting)return;if(restoreQueue.busy())return alertStatus('Stop scene restoration before resetting');if(!confirm(all?'Reset everything? All instrument scenes, mixer settings and patterns will be cleared.':'Reset workspace? Running instruments and their unsaved scenes will be cleared. Mixer and patterns will be retained.'))return;resetting=true;if(mixRecorder.phase==='starting')mixRecorder.stop();document.body.classList.add('resetting');stopPattern();engine.fadeAll();alertStatus('Fading out workspace…');setTimeout(()=>{modules.forEach(destroyModule);engine.clearEffects();mixRecorder.stop();pendingRhythm=null;pendingScenes=Array(10).fill(null);sessionReview=null;restoreInfo=null;modules.forEach(m=>m.restoreError='');if(all){window.resetPerformance?.();applyTransportPreferences(null);variations=Array(StudioCore.bankSize).fill(null);arrangementHistory.clear();previewSlot=-1;arrangementPlan=StudioCore.arrangement(null);variationUndo=null;variationLast=-1;refreshVariations();state=sanitize(null);window.Gravi7yHarmony?.restore(null);palettePinned=false;paletteSeeds=StudioTimbre.seeds();muted=false;$('masterMute').setAttribute('aria-pressed','false')}selected=0;scoreLane=0;overview=true;entered=false;resetting=false;document.body.classList.remove('resetting');updateTracks();updateTiles();updateCenter();setFrameVisibility();syncEngine();persist();$('fx-status').textContent='Send effects';fxEls.forEach(e=>e.meter.style.width='0%');resetOutputMeter();alertStatus(all?'Studio reset':'Workspace reset · mixer and patterns retained')},engine.context?1050:0)}
for(const [id,fn] of [['reset-levels',resetLevels],['reset-mixer',resetMixer],['reset-palette',newPalette],['reset-workspace',()=>resetWorkspace(false)],['reset-all',()=>resetWorkspace(true)]])$(id).onclick=()=>{$('reset-menu').open=false;fn()};document.addEventListener('pointerdown',e=>{if(!e.target.closest('#reset-menu'))$('reset-menu').open=false},true);
makeTiles();makeRestorePanel();makeTracks();makeBalance();makeFX();makeCycles();makeVariations();makeArrangement();document.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>resetColumn(b.dataset.reset));$('reset-master').onclick=()=>{state.master=.78;mixerUpdate('Master level restored')};$('master').ondblclick=$('reset-master').onclick;$('reset-bpm').onclick=()=>{state.bpm=92;mixerUpdate('Tempo restored')};$('bpm').ondblclick=$('reset-bpm').onclick;updateTracks();setFrameVisibility();updateCenter();updateTiles();watchPreviews();requestAnimationFrame(frame);
