/* Stereo live grains. No input monitoring or third-party assets: only the studio send bus. */
class StudioGrains extends AudioWorkletProcessor {
 static get parameterDescriptors(){return[{name:'character',defaultValue:.5,minValue:0,maxValue:1,automationRate:'k-rate'}]}
 constructor(options){super();this.shimmer=options.processorOptions?.mode==='shimmer';this.size=Math.ceil(sampleRate*2.5);this.buffers=[new Float32Array(this.size),new Float32Array(this.size)];this.head=0;this.written=0;this.grains=[];this.until=0;this.seed=1234567;this.silence=0;this.port.onmessage=e=>{if(e.data==='clear'){this.buffers.forEach(b=>b.fill(0));this.grains=[];this.written=0;this.until=0}}}
 random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)|0;return(this.seed>>>0)/4294967296}
 read(b,pos){pos=(pos%this.size+this.size)%this.size;let i=Math.floor(pos),f=pos-i;return b[i]*(1-f)+b[(i+1)%this.size]*f}
 process(inputs,outputs,params){const input=inputs[0],out=outputs[0];if(!out?.length)return true;const k=params.character[0]??.5,L=input?.[0],R=input?.[1]||L;const n=out[0].length;for(let i=0;i<n;i++){
  const l=L?.[i]||0,r=R?.[i]||0;this.buffers[0][this.head]=l;this.buffers[1][this.head]=r;this.written=Math.min(this.written+1,this.size);this.silence=(Math.abs(l)+Math.abs(r)>.00003)?0:this.silence+1;
  if(--this.until<=0){const len=Math.round(sampleRate*(this.shimmer?.13+.07*k:.045+.22*k));const rate=this.shimmer?2:([.5,.75,1,1,1.5,2,-.75][Math.floor(this.random()*7)]*(1+(this.random()-.5)*k*.12));const behind=Math.ceil((Math.max(1,rate)*len)+sampleRate*(this.shimmer?.025:(.055+.42*k*this.random())));if(this.written>behind+2&&this.grains.length<18&&this.silence<sampleRate*1.3){this.grains.push({pos:this.head-behind,age:0,len,rate,pan:this.random()*.78+.11})}this.until=Math.max(256,Math.floor(sampleRate*(this.shimmer?.038:.065-.038*k)*(0.8+.4*this.random())))}
  let a=0,b=0;for(let j=this.grains.length-1;j>=0;j--){const g=this.grains[j];if(g.age>=g.len){this.grains.splice(j,1);continue}const env=.5-.5*Math.cos(2*Math.PI*g.age/g.len),v=(this.read(this.buffers[0],g.pos)+this.read(this.buffers[1],g.pos))*.5*env*.38;a+=v*Math.sqrt(1-g.pan);b+=v*Math.sqrt(g.pan);g.pos+=g.rate;g.age++}out[0][i]=a;if(out[1])out[1][i]=b;this.head=(this.head+1)%this.size;
 }return true}
}
registerProcessor('studio-live-grains',StudioGrains);
