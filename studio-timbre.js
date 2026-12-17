(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.StudioTimbre=api})(typeof globalThis==='undefined'?this:globalThis,function(){
'use strict';
const profiles=[
 {name:'Paper & graphite',body:[1,.025,.17,.018,.065],edge:[1,.02,.28,.018,.13,.01,.055]},
 {name:'Clockwork',body:[1,.08,.07,.015,.025],edge:[1,.06,.36,.025,.16,.03,.075]},
 {name:'Silken thread',body:[1,.04,.055,.013,.018],edge:[1,.035,.28,.02,.12,.02,.055]},
 {name:'Hollow wood',body:[1,.035,.44,.03,.12,.012,.075],edge:[1,.025,.57,.03,.24,.02,.085]},
 {name:'Submerged bass',body:[1,.025,.02,.008,.003],edge:[1,.05,.18,.04,.018]},
 {name:'Bright plucked metal',body:[1,.28,.09,.66,.07,.4,.035,.18,.04],edge:[1,.13,.78,.08,.44,.03,.24,.05]},
 {name:'Hollow reed ensemble',body:[1,.018,.77,.018,.42,.016,.23,.012,.12],edge:[1,.015,.52,.025,.30,.02,.19]},
 {name:'Granular air',body:[1,.008,.025,.045,.30,.54,.27,.12,.02],edge:[1,.025,.04,.06,.61,.48,.32,.11,.05]},
 {name:"Fractured rhythm",body:[1,.03,.22,.07],edge:[1,.29,.12,.43,.09]},
 {name:"Impulse residues",body:[1,.03,.18],edge:[1,.1,.4,.12]}
];
function seed(){try{return crypto.getRandomValues(new Uint32Array(1))[0]}catch{return (Math.random()*4294967296)>>>0}}
function seeds(){return profiles.map(()=>seed())}
function normalizeSeeds(v){return Array.isArray(v)&&([8,9,10].includes(v.length))&&v.every(x=>Number.isSafeInteger(x)&&x>=0&&x<=4294967295)?[...v.map(x=>x>>>0),...Array.from({length:10-v.length},(_,i)=>0x42c4c411+i)]:null}
function randomFor(seed){let n=seed>>>0;return ()=>{n=(n+0x6D2B79F5)>>>0;let t=n;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
function harmonics(id,role,seed){const p=profiles[id]||profiles[0],r=randomFor((seed^(role==='edge'?0x71d2ce49:0x9e3779b9))>>>0);const a=p[role==='edge'?'edge':'body'];return [0,...a.map((v,i)=>i===0?1:v*(.85+r()*.30))]}
const cache=new WeakMap();
function apply(ctx,osc,id,role,seed,fallback){try{if(!ctx?.createPeriodicWave||!osc?.setPeriodicWave)throw Error('Wave unavailable');let c=cache.get(ctx);if(!c){c=new Map();cache.set(ctx,c)}const k=id+':'+role+':'+seed;let wave=c.get(k);if(!wave){const coefficients=harmonics(id,role,seed);wave=ctx.createPeriodicWave(new Float32Array(coefficients.length),Float32Array.from(coefficients));if(c.size>=64)c.delete(c.keys().next().value);c.set(k,wave)}osc.setPeriodicWave(wave);return true}catch{osc.type=fallback;return false}}
return {profiles,seed,seeds,normalizeSeeds,randomFor,harmonics,apply};
});
