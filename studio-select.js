(function(root){
// Intersect the permitted translations of every selected object on each axis.
// A restored group can start outside the movement rectangle. If it fits,
// translate it back as a unit; if it is too wide, keep legacy per-object
// clamping on that axis only (there is no feasible rigid translation).
function groupDelta(objects,dx,dy,bounds){
 if(!bounds||objects.length<2)return {x:dx,y:dy};
 function axis(k,delta,min,max){
  let lo=-Infinity,hi=Infinity;
  for(const item of objects){if(!Number.isFinite(item[k]))return delta;lo=Math.max(lo,min-item[k]);hi=Math.min(hi,max-item[k])}
  if(lo>hi){if(lo-hi>1e-12)return delta;return (lo+hi)/2}
  return Math.max(lo,Math.min(hi,delta));
 }
 return {x:axis('x',dx,bounds.minX,bounds.maxX),y:axis('y',dy,bounds.minY,bounds.maxY)};
}
function install(api,o){
 const canvas=o.canvas,doc=canvas.ownerDocument,button=doc.createElement('button'),box=doc.createElement('i');let enabled=false,chosen=[],drag=null,rings=[];
 button.type='button';button.textContent='Select';button.className='c4-select-local';button.setAttribute('aria-pressed','false');button.title='Drag empty space to select multiple · Shift to add · drag selection to move';
 const anchor=doc.getElementById(o.anchor);if(anchor)anchor.before(button);
 const style=doc.createElement('style');style.textContent='.c4-select-local[aria-pressed=true]{color:#eac18a!important;border-color:#eac18a!important}html.studio-embedded .c4-select-local{display:none}.c4-selection-ring,.c4-marquee{position:fixed;z-index:90;pointer-events:none;border:1px dashed #e2a353}.c4-selection-ring{width:30px;height:30px;border-radius:50%;transform:translate(-50%,-50%)}.c4-marquee{background:#e2a35318}.c4-selection-ring[hidden],.c4-marquee[hidden]{display:none}';doc.head.append(style);box.className='c4-marquee';box.hidden=true;doc.body.append(box);
 const key=v=>o.key?o.key(v):v, includes=(list,v)=>list.some(x=>key(x)===key(v)), pos=v=>o.pos?o.pos(v):v;
 const set=on=>{enabled=!!on;button.setAttribute('aria-pressed',String(enabled));canvas.dataset.selection=String(enabled);canvas.style.cursor=enabled?'crosshair':'';if(!enabled){finish();chosen=[];box.hidden=true}o.onMode?.(enabled);redraw();try{if(parent!==window)parent.StudioAudio?.selectionChanged?.()}catch{}};
 // Expose temporary gesture ownership, not persistent selection or pin state.
 api.isSelectionDragging=v=>!!(drag&&!drag.marquee&&drag.objects.some(item=>item.v===v));
 api.cancelSelectionGesture=finish;
 api.setSelectionMode=set;api.getSelectionMode=()=>enabled;api.getSelectedItems=()=>enabled?chosen.filter(o.valid):[];button.onclick=()=>set(!enabled);
 for(const id of o.modes||[])doc.getElementById(id)?.addEventListener('click',()=>set(false));
 const coords=e=>{let r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height,r}};
 const stop=e=>{e.preventDefault();e.stopImmediatePropagation()};
 // A gesture belongs to exactly one pointer. Clear ownership before releasing
 // capture, since release can itself dispatch lostpointercapture.
 function finish(){const active=drag;drag=null;box.hidden=true;if(active){try{if(canvas.hasPointerCapture(active.id))canvas.releasePointerCapture(active.id)}catch{}redraw()}}
 function end(e){if(!drag||drag.id!==e.pointerId)return;stop(e);finish()}
 const view=doc.defaultView;
 view?.addEventListener('blur',finish);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)finish()});
 function redraw(){chosen=chosen.filter(o.valid);const r=canvas.getBoundingClientRect();while(rings.length<chosen.length){let ring=doc.createElement('i');ring.className='c4-selection-ring';doc.body.append(ring);rings.push(ring)}rings.forEach((ring,i)=>{const p=chosen[i]&&pos(chosen[i]);ring.hidden=!enabled||!p;if(p){ring.style.left=r.left+p.x*r.width+'px';ring.style.top=r.top+p.y*r.height+'px'}})}
 canvas.addEventListener('pointerdown',e=>{if(!enabled||!o.ready())return;if(e.button!==0)return;stop(e);if(drag||e.isPrimary===false)return;chosen=chosen.filter(o.valid);const p=coords(e),hit=o.pick(p,p.r)||null; if(hit){if(e.shiftKey){if(includes(chosen,hit))chosen=chosen.filter(v=>key(v)!==key(hit));else chosen.push(hit)}else if(!includes(chosen,hit))chosen=[hit];o.select?.(hit);drag={id:e.pointerId,p,moved:false,objects:chosen.map(v=>({v,x:pos(v).x,y:pos(v).y}))}}else{if(!e.shiftKey)chosen=[];o.select?.(null);drag={id:e.pointerId,p,moved:false,base:chosen.slice(),marquee:true}}try{canvas.setPointerCapture(e.pointerId)}catch{}redraw()},true);
 function move(e){if(!enabled)return;stop(e);if(!drag||drag.id!==e.pointerId)return;if(e.pointerType==='mouse'&&!(e.buttons&1)){finish();return}const p=coords(e),a=drag.p,dx=p.x-a.x,dy=p.y-a.y;if(!drag.moved&&Math.hypot(dx*p.r.width,dy*p.r.height)<3)return;if(!drag.moved){drag.moved=true;if(!drag.marquee&&drag.objects.length){const first=drag.objects.find(x=>o.beginMovePreferred?.(x.v))||drag.objects[0];o.beginMove?.(first.v)}}if(drag.marquee){const x=Math.min(p.x,a.x),y=Math.min(p.y,a.y),X=Math.max(p.x,a.x),Y=Math.max(p.y,a.y);chosen=drag.base.slice();for(const v of o.items?.()||[]){const q=pos(v);if(o.valid(v)&&q.x>=x&&q.x<=X&&q.y>=y&&q.y<=Y&&!includes(chosen,v))chosen.push(v)}box.hidden=false;Object.assign(box.style,{left:p.r.left+x*p.r.width+'px',top:p.r.top+y*p.r.height+'px',width:(X-x)*p.r.width+'px',height:(Y-y)*p.r.height+'px'})}else{const objects=drag.objects.filter(item=>o.valid(item.v)),d=groupDelta(objects,dx,dy,o.bounds);for(const item of objects)o.move(item.v,{x:item.x+d.x,y:item.y+d.y})}redraw()}
 canvas.addEventListener('pointermove',move,true);
 // If capture was unavailable, continue tracking within the document; do
 // not intercept unrelated gestures elsewhere in the instrument UI.
 doc.addEventListener('pointermove',e=>{if(drag&&drag.id===e.pointerId&&e.target!==canvas)move(e)},true);
 for(const evt of ['pointerup','pointercancel'])doc.addEventListener(evt,e=>{if(e.target!==canvas)end(e)},true);
 for(const evt of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(evt,end,true);
 canvas.addEventListener('dblclick',e=>{if(enabled)stop(e)},true);setInterval(redraw,80);
}
root.C4Select={install,groupDelta};
})(window);
