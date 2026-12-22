// Packs the CC0 MakeHuman base mesh into lib/body.bin.
// Usage: node tools/bake-body.js <folder with base.obj and the .target files>
const fs=require('fs'),path=require('path'),dir=process.argv[2];
const read=f=>fs.readFileSync(path.join(dir,f),'utf8').split(/\r?\n/);
const base=[],groups={};let g;
for(const l of read('base.obj')){
 const p=l.trim().split(/\s+/);
 if(p[0]==='v')base.push(p.slice(1,4).map(Number));else if(p[0]==='g')g=p[1];
 else if(p[0]==='f')(groups[g]=groups[g]||[]).push(p.slice(1).map(x=>parseInt(x)-1));
}
const faces=[...groups.body,...groups['helper-l-eye'],...groups['helper-r-eye']],used=[...new Set(faces.flat())].sort((a,b)=>a-b),at=new Map(used.map((v,i)=>[v,i]));
const index=faces.flatMap(f=>{const[a,b,c,d]=f.map(v=>at.get(v));return d==null?[a,b,c]:[a,b,c,a,c,d]});
const joint=(v,n)=>{const ids=[...new Set(groups['joint-'+n].flat())];return[0,1,2].map(a=>ids.reduce((s,i)=>s+v[i][a],0)/ids.length)};
const near=used.map(()=>new Set());for(const f of faces)f.forEach((v,i)=>{const w=f[(i+1)%f.length];near[at.get(v)].add(at.get(w));near[at.get(w)].add(at.get(v))});

function shape(targets){
 const v=base.map(p=>p.slice());
 for(const[f,w]of targets)for(const l of read(f)){if(!l||l[0]==='#')continue;const[i,...d]=l.trim().split(/\s+/).map(Number);d.forEach((x,a)=>{v[i][a]+=x*w})}
 const floor=Math.min(...used.map(i=>v[i][1]));for(const p of v){p[1]-=floor;for(let a=0;a<3;a++)p[a]*=10}
 return v;
}
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.sqrt(dot(a,a)),unit=a=>a.map(x=>x/len(a));
const bones=(v,n)=>{const S=joint(v,n+'-shoulder'),E=joint(v,n+'-elbow'),W=joint(v,n+'-hand');return{S,E,W,up:unit(sub(E,S)),low:unit(sub(W,E)),upLen:len(sub(E,S)),lowLen:len(sub(W,E))}};
const off=(q,u)=>Math.sqrt(Math.max(0,dot(q,q)-dot(q,u)**2));
const smooth=(w,times)=>{for(let k=0;k<times;k++){const o=w.slice();for(let i=0;i<w.length;i++){let s=o[i],n=1;for(const j of near[i]){s+=o[j];n++}w[i]=s/n}}return w};
// How much each vertex belongs to an arm: grown from the hand along the bones, then blurred so the shoulder bends smoothly.
function armWeights(v){
 const w=new Float32Array(used.length);
 for(const side of[1,-1]){
  const b=bones(v,side>0?'l':'r'),reach=i=>dot(sub(v[used[i]],b.E),b.low);
  const ok=i=>{const p=v[used[i]],s=dot(sub(p,b.S),b.up),t=reach(i);if(p[0]*side<=0||s<4)return false;return(s<b.upLen+4&&off(sub(p,b.S),b.up)<8)||(t>-4&&off(sub(p,b.E),b.low)<(t>b.lowLen-2?16:8))};
  let hand=0,best=99;used.forEach((id,i)=>{const d=len(sub(v[id],b.W));if(d<best){best=d;hand=i}});
  const todo=[hand],seen=new Set(todo);while(todo.length){const i=todo.pop();w[i]=1;for(const j of near[i])if(!seen.has(j)&&ok(j)){seen.add(j);todo.push(j)}}
 }
 return smooth(w,10);
}
// Rotation that takes direction a to direction b.
function turn(a,b){const c=dot(a,b),v=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],k=1/(1+c);
 return p=>{const x=[v[1]*p[2]-v[2]*p[1],v[2]*p[0]-v[0]*p[2],v[0]*p[1]-v[1]*p[0]],y=[v[1]*x[2]-v[2]*x[1],v[2]*x[0]-v[0]*x[2],v[0]*x[1]-v[1]*x[0]];return p.map((q,i)=>q+x[i]+y[i]*k)}}
const ease=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)};
function pose(v,w){
 const out=used.map(i=>v[i].slice()),info={};
 for(const side of[1,-1]){
  const b=bones(v,side>0?'l':'r'),upTo=unit([side*.31,-1,0]),lowTo=unit([side*.24,-1,.14]),r1=turn(b.up,upTo),r2=turn(b.low,lowTo),E=b.S.map((x,i)=>x+upTo[i]*b.upLen);
  used.forEach((id,i)=>{
   if(!w[i]||v[id][0]*side<=0)return;
   const p=v[id],a=r1(sub(p,b.S)).map((x,j)=>x+b.S[j]),c=r2(sub(p,b.E)).map((x,j)=>x+E[j]),t=ease((dot(sub(p,b.E),unit(b.up.map((x,j)=>x+b.low[j])))+5)/10);
   for(let j=0;j<3;j++)out[i][j]+=(a[j]+(c[j]-a[j])*t-p[j])*w[i];
  });
  if(side>0){info.shoulder=b.S;info.wrist=E.map((x,i)=>x+lowTo[i]*b.lowLen)}
 }
 let crotch=Infinity;used.forEach((id,i)=>{const p=v[id];if(Math.abs(p[0])<.6&&p[1]>40&&p[1]<110)crotch=Math.min(crotch,p[1])});
 return{out,info:Object.assign(info,{crotch,hps:joint(v,'neck')[1],knee:joint(v,'l-knee')[1],leg:joint(v,'l-knee')[0],top:Math.max(...out.map(p=>p[1]))})};
}
const M='universal-',J=[],bufs=[];let arms;
for(const sex of['male','female'])for(const mix of[[['averagemuscle-minweight',1]],[['averagemuscle-averageweight',1]],[['averagemuscle-maxweight',.4],['minmuscle-maxweight',.6]]]){
 const v=shape([[`caucasian-${sex}-young.target`,1],...mix.map(([m,w])=>[`${M}${sex}-young-${m}.target`,w])]);
 arms=arms||armWeights(v);const p=pose(v,arms);J.push(p.info);bufs.push(Buffer.from(Int16Array.from(p.out.flat(),x=>Math.round(x*180)).buffer));
}
const head=JSON.stringify({verts:used.length,index:index.length,scale:180,shapes:J.map(o=>JSON.parse(JSON.stringify(o,(k,x)=>typeof x==='number'?Math.round(x*100)/100:x)))});
const pad=head+' '.repeat((4-(Buffer.byteLength(head)+4)%4)%4),n=Buffer.alloc(4);n.writeUInt32LE(pad.length);
const file=Buffer.concat([n,Buffer.from(pad),Buffer.from(Uint16Array.from(index).buffer),...bufs,Buffer.from(Uint8Array.from(arms,x=>Math.round(x*255)))]);
fs.writeFileSync(path.join(__dirname,'../lib/body.bin'),file);
console.log(head,'\nbytes',file.length,'gzip',require('zlib').gzipSync(file).length);
