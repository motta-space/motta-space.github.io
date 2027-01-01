// Original polytwister-inspired glyphs. Geometry reference: https://polytwisters.com/
// A lobed curve on S² lifts to a family of Hopf circles on S³.
// Intersect with Im(z2)=w and project z1. Stylised sections, not catalogue meshes.
window.MottaTwist=(()=>{
 const tau=Math.PI*2, size=64, count=48, cache=new Map();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 // folds, depth, contour exponent, bias, secondary strand
 const profiles=[
  [2,.46,2,.21,1],[3,.47,1.4,.36,0],[3,.35,2,0,0],
  [2,.17,1,0,0],[4,.33,2.8,0,0],[5,.31,1,.18,0],
  [3,.39,1,0,1],[2,.52,1,0,0],[5,.45,1.5,0,1],[6,.33,1,0,0]
 ];
 function bake(k,color,j,sheet){
  const tile=scratch;
  const g=tile.getContext('2d'),[n,depth,power,bias,double]=profiles[k],phase=tau*j/count;
  g.clearRect(0,0,size,size);g.save();g.translate(32,32);g.lineJoin='round';
  const ink=g.createLinearGradient(-13,-27,14,26);
  ink.addColorStop(0,'#fff');ink.addColorStop(.28,color);ink.addColorStop(.52,'#102035');
  ink.addColorStop(.76,color);ink.addColorStop(1,'#efffff');
  function band(offset,scale){
   const path=new Path2D(),w=.36*Math.sin(phase+offset);
   for(let i=0;i<96;i++){
    const a=i*tau/96, u=a*n, fold=(1+Math.cos(u+bias*Math.sin(u+1)))*.5;
    const r=.90-depth*(1-Math.pow(fold,power))*(k===7?(.67+.33*Math.cos(phase)):1);
    const angle=a+offset+Math.asin(w/Math.sqrt(1-r*r))+.22*Math.sin(phase-.6)
       +bias*Math.sin(u+.4)-Math.PI/2;
    const x=29*r*scale*Math.cos(angle),y=29*r*scale*Math.sin(angle);
    if(i)path.lineTo(x,y);else path.moveTo(x,y);
   }
   path.closePath();g.fillStyle=color;g.globalAlpha=.23;g.fill(path);
   g.globalAlpha=1;g.lineWidth=double?7:9;g.strokeStyle=ink;g.stroke(path);
   g.lineWidth=double?3:4;g.strokeStyle=color;g.stroke(path);
   g.translate(-.7,-1.4);g.lineWidth=1.6;g.strokeStyle='#ffffffb0';g.stroke(path);g.translate(.7,1.4);
  }
  if(double)band(Math.PI/n,.81);
  band(0,1);
  g.fillStyle=color;g.beginPath();g.arc(0,0,5,0,tau);g.fill();
  g.fillStyle='#fff';g.beginPath();g.arc(-1,-1,2.4,0,tau);g.fill();
  g.restore();
  sheet.getContext('2d').drawImage(tile,(j%8)*size,(j>>3)*size);

 }
 const scratch=document.createElement('canvas');scratch.width=scratch.height=size;
 function draw(g,k,color,x,y,r,phase=0,spin=0){
  const key=k+':'+color;
  let frames=cache.get(key);
  if(!frames){
   if(cache.size>=12)cache.delete(cache.keys().next().value);
   const sheet=document.createElement('canvas');sheet.width=size*8;sheet.height=size*6;
   cache.set(key,frames={sheet,ready:new Uint8Array(count)});
  }
  const j=reduced.matches?4:((Math.round(phase*count/tau)%count)+count)%count;
  if(!frames.ready[j]){bake(k,color,j,frames.sheet);frames.ready[j]=1}
  g.save();g.translate(x,y);if(!reduced.matches)g.rotate(spin);
  g.drawImage(frames.sheet,(j%8)*size,(j>>3)*size,size,size,-r,-r,2*r,2*r);g.restore();
 }
 function node(g,k,x,y,r,seed=0){
  const t=performance.now()*.001;
  draw(g,k,g.fillStyle,x,y,r,t*.68+seed,t*.17+seed);
 }
 return {draw,node};
})();
