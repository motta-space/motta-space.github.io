'use strict';
// An intentionally non-destructive performance surface: only continuous mixer controls morph.
(()=>{
const surface=$('morph-canvas'),wrap=$('morph-field'),xInput=$('morph-x'),yInput=$('morph-y'),cursor=$('morph-cursor'),filter=$('performance-filter'),panel=$('performance-editor');
let base=null,undo=null,pointer=null,raf=0,xy={x:.5,y:.5};
const clamp=v=>Math.max(0,Math.min(1,v));
function draw(){const r=surface.getBoundingClientRect();if(!r.width||!r.height)return;const d=Math.min(2,window.devicePixelRatio||1);surface.width=Math.round(r.width*d);surface.height=Math.round(r.height*d);const g=surface.getContext('2d');g.scale(d,d);const w=r.width,h=r.height;g.strokeStyle='#7b9b9b25';g.lineWidth=.8;for(let i=1;i<8;i++){g.beginPath();g.moveTo(w*i/8,0);g.lineTo(w*i/8,h);g.stroke();g.beginPath();g.moveTo(0,h*i/8);g.lineTo(w,h*i/8);g.stroke()}const x=xy.x*w,y=xy.y*h;const corners=[[0,0],[w,0],[0,h],[w,h]];corners.forEach(([cx,cy],i)=>{if(!variations[i])return;g.beginPath();g.moveTo(x,y);g.lineTo(cx,cy);g.strokeStyle='#db9d7966';g.stroke()});for(let i=1;i<=3;i++){g.beginPath();g.arc(x,y,10*i,0,Math.PI*2);g.strokeStyle='#d9ad9040';g.stroke()}}
function showPoint(){cursor.style.left=xy.x*100+'%';cursor.style.top=xy.y*100+'%';xInput.value=xy.x;yInput.value=xy.y;draw()}
window.refreshMorphCorners=()=>{wrap.querySelectorAll('.corner').forEach((el,i)=>el.classList.toggle('ready',!!variations[i]));draw()};
function stopDrag(){if(pointer!==null){try{surface.releasePointerCapture(pointer)}catch{}pointer=null}if(raf){cancelAnimationFrame(raf);raf=0}}
function begin(){if(raf){cancelAnimationFrame(raf);raf=0;apply()}if(resetting||modules.some(m=>m.opening||m.activating)){alertStatus('Wait for instruments to finish opening');return false}if(!variations.some(Boolean)){alertStatus('Store a mix in Performance variations first');return false}base=StudioCore.variation(state);undo=base;$('morph-undo').disabled=false;return true}
function apply(){raf=0;if(!base||resetting)return;state=StudioCore.morphVariation(state,variations,xy.x,xy.y,base);variationLast=-1;updateTracks();updateTiles();syncEngine();refreshVariations();showPoint()}
function move(x,y){xy={x:clamp(x),y:clamp(y)};if(!raf)raf=requestAnimationFrame(apply)}
function point(e){let r=surface.getBoundingClientRect();move((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}
surface.addEventListener('pointerdown',e=>{if(e.button!==0||pointer!==null||!begin())return;e.preventDefault();pointer=e.pointerId;surface.setPointerCapture(pointer);point(e)});
surface.addEventListener('pointermove',e=>{if(e.pointerId===pointer)point(e)});
for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,e=>{if(pointer===e.pointerId)pointer=null});
for(const input of [xInput,yInput]){input.addEventListener('pointerdown',()=>{base=null});input.addEventListener('input',()=>{const x=+xInput.value,y=+yInput.value;if(!base&&!begin()){showPoint();return}move(x,y)});input.addEventListener('change',()=>{if(raf){cancelAnimationFrame(raf);apply()}base=null});input.addEventListener('blur',()=>{if(raf){cancelAnimationFrame(raf);apply()}base=null})}
surface.addEventListener('keydown',e=>{const delta={ArrowLeft:[-.03,0],ArrowRight:[.03,0],ArrowUp:[0,-.03],ArrowDown:[0,.03]}[e.key];if(!delta)return;e.preventDefault();if(!base&&!begin())return;move(xy.x+delta[0],xy.y+delta[1])});
surface.addEventListener('blur',()=>{if(raf){cancelAnimationFrame(raf);apply()}base=null});
window.invalidateMorph=()=>{stopDrag();base=null;undo=null;$('morph-undo').disabled=true};
$('morph-undo').onclick=()=>{if(!undo||resetting)return;stopDrag();const previous=undo;undo=StudioCore.variation(state);state=StudioCore.morphVariation(state,[previous,previous,previous,previous],0,0,previous);base=null;updateTracks();updateTiles();syncEngine();alertStatus('Continuous mix restored · sequence and voices retained')};
function setFilter(v){filter.value=v;const s=StudioCore.filterSpec(v,engine.context?.sampleRate||48000);engine.setPerformanceFilter(v);$('filter-readout').textContent=v===0?'Bypass':(v<0?'LP ':'HP ')+Math.round(v<0?s.low:s.high)+' Hz'}
filter.oninput=()=>setFilter(+filter.value);filter.ondblclick=$('filter-reset').onclick=()=>setFilter(0);
window.resetPerformance=()=>{window.invalidateMorph();xy={x:.5,y:.5};setFilter(0);showPoint()};
$('performance-open').onclick=()=>{panel.open=!panel.open;if(panel.open)panel.scrollIntoView({block:'nearest',behavior:reducedMotion?'instant':'smooth'})};
panel.addEventListener('toggle',()=>{if(panel.open)window.refreshMorphCorners()});new ResizeObserver(draw).observe(wrap);window.refreshMorphCorners();
// Editing the active portion of a lane never erases hidden steps outside its own cycle.
$('euclid').onclick=()=>{if(resetting)return;const t=state.tracks[scoreLane],n=t.cycle,k=Math.max(0,Math.min(n,Math.round(Number($('euclid-pulses').value)||0)));t.steps=StudioCore.euclid(t,k);$('euclid-pulses').value=k;updateTracks();alertStatus(t.name+' · '+k+' / '+n+' pulses')};
$('rotate').onclick=()=>{if(resetting)return;const t=state.tracks[scoreLane];t.steps=StudioCore.rotateCycle(t);updateTracks();alertStatus(t.name+' · cycle rotated')};
// Score view and active lane are independent of instrument focus.
const seq=document.querySelector('.sequencer'), view=$('score-view'), page=$('score-page'), lane=$('score-lane');
modules.forEach(m=>{const o=document.createElement('option');o.value=m.i;o.textContent=m.name;lane.append(o)});
lane.value=String(scoreLane);lane.onchange=()=>{scoreLane=+lane.value;updateTracks()};
const narrow=matchMedia('(max-width: 980px)'),phone=matchMedia('(max-width: 600px)');let viewChosen=false,pageChosen=false;
function setView(){seq.dataset.scoreView=view.value;seq.dataset.scorePage=page.value;$('score-page-control').hidden=view.value==='mixer'}
function responsive(){if(!viewChosen)view.value=narrow.matches?'score':'both';if(!pageChosen)page.value=phone.matches?'first':'all';setView()}
view.onchange=()=>{viewChosen=true;setView()};page.onchange=()=>{pageChosen=true;setView()};narrow.addEventListener('change',responsive);phone.addEventListener('change',responsive);responsive();
for(const [id,kind] of [['score-invert','invert'],['score-reverse','reverse'],['score-rotate-back','left']])$(id).onclick=()=>{if(resetting)return;const t=state.tracks[scoreLane];t.steps=StudioCore.transformCycle(t,kind);updateTracks();persist();alertStatus(t.name+' · '+kind)};
// Paint on/off states across the matrix. Preserve ordinary keyboard activation.
const tracks=$('tracks');let brush=null,suppress=0;
function cell(target){const b=target?.closest?.('.step');if(!b||!tracks.contains(b))return null;const i=Number(b.closest('.track').dataset.module),j=Number(b.dataset.step);return {b,i,j}}
function paint(c){if(!c||!brush)return;const key=c.i+':'+c.j;if(brush.seen.has(key))return;brush.seen.add(key);state.tracks[c.i].steps[c.j]=brush.on;updateTracks()}
tracks.addEventListener('pointerdown',e=>{if(e.button!==0||resetting)return;let c=cell(e.target);if(!c)return;e.preventDefault();scoreLane=c.i;const mode=$('score-brush').value;brush={id:e.pointerId,on:mode==='auto'?!state.tracks[c.i].steps[c.j]:mode==='on',seen:new Set()};tracks.setPointerCapture(e.pointerId);paint(c)},true);
tracks.addEventListener('pointermove',e=>{if(brush?.id===e.pointerId)paint(cell(document.elementFromPoint(e.clientX,e.clientY)))});
function end(e){if(brush?.id!==e.pointerId)return;brush=null;persist();suppress=performance.now()+350;try{tracks.releasePointerCapture(e.pointerId)}catch{}}
for(const type of ['pointerup','pointercancel','lostpointercapture'])tracks.addEventListener(type,end);
tracks.addEventListener('keydown',e=>{const c=cell(e.target);if(!c)return;const move={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];if(!move)return;e.preventDefault();const i=Math.max(0,Math.min(trackEls.length-1,c.i+move[0])),j=Math.max(0,Math.min(15,c.j+move[1]));if(page.value==='first'&&j>=8){page.value='second';setView()}else if(page.value==='second'&&j<8){page.value='first';setView()}scoreLane=i;updateTracks();trackEls[i].cells[j].focus()});
tracks.addEventListener('click',e=>{if(e.detail!==0&&cell(e.target)&&(brush||performance.now()<suppress)){e.preventDefault();e.stopImmediatePropagation()}},true);
})();
