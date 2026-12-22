(function(){
const FITLIB=typeof module!=='undefined'?require('./fit.js'):window.FIT;
const N=96,TAU=2*Math.PI;
let DATA=null;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)},mix=(a,b,t)=>a+(b-a)*t;
function along(stops,y,linear){
 if(y<=stops[0][0])return stops[0][1];
 for(let i=1;i<stops.length;i++)if(y<=stops[i][0]){const[a,b]=[stops[i-1],stops[i]],t=(y-a[0])/(b[0]-a[0]);return mix(a[1],b[1],linear?t:t*t*(3-2*t))}
 return stops[stops.length-1][1];
}

/* ---------- mesh file (see tools/bake-body.js) ---------- */
function parse(buf){
 const n=new DataView(buf).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)));let o=4+n;
 const index=new Uint16Array(buf,o,h.index);o+=h.index*2;
 const shapes=h.shapes.map(info=>{const q=new Int16Array(buf,o,h.verts*3);o+=h.verts*6;return{info,pos:Float32Array.from(q,x=>x/h.scale)}});
 const arm=Float32Array.from(new Uint8Array(buf,o,h.verts),x=>x/255);
 const tris=[];for(let i=0;i<index.length;i+=3)if(arm[index[i]]<.5&&arm[index[i+1]]<.5&&arm[index[i+2]]<.5)tris.push(i);
 DATA={index,shapes,arm,tris,verts:h.verts};
}

/* ---------- slices ---------- */
function hullPoints(p){
 p.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
 const half=ps=>{const h=[];for(const q of ps){while(h.length>1&&cr(h[h.length-2],h[h.length-1],q)<=0)h.pop();h.push(q)}return h.slice(0,-1)};
 return half(p).concat(half(p.slice().reverse()));
}
const lengthOf=p=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+Math.hypot(a[0]-b[0],a[1]-b[1])},0);
// Hull of the body without arms at height y. side 1 or -1 keeps one leg only.
function slice(pos,y,side){
 const pts=[],{index,tris}=DATA;
 for(const t of tris)for(let e=0;e<3;e++){
  const i=index[t+e]*3,j=index[t+(e+1)%3]*3,a=pos[i+1],b=pos[j+1];
  if((a<y)===(b<y))continue;
  const f=(y-a)/(b-a),x=mix(pos[i],pos[j],f);if(side&&x*side<0)continue;
  pts.push([x,mix(pos[i+2],pos[j+2],f)]);
 }
 return pts.length>2?hullPoints(pts):null;
}
// An outline is a centre plus N radii at equal angles.
function polar(h){
 const xs=h.map(p=>p[0]),zs=h.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2,r=new Float64Array(N);
 for(let k=0;k<N;k++){
  const dx=Math.cos(k/N*TAU),dz=Math.sin(k/N*TAU);
  for(let i=0;i<h.length;i++){
   const a=h[i],b=h[(i+1)%h.length],ex=b[0]-a[0],ez=b[1]-a[1],den=dx*ez-dz*ex;if(Math.abs(den)<1e-9)continue;
   const t=((a[0]-cx)*ez-(a[1]-cz)*ex)/den,u=((a[0]-cx)*dz-(a[1]-cz)*dx)/den;if(t>0&&u>=-1e-6&&u<=1+1e-6)r[k]=Math.max(r[k],t);
  }
 }
 return{cx,cz,r};
}
const points=o=>Array.from(o.r,(r,k)=>[o.cx+r*Math.cos(k/N*TAU),o.cz+r*Math.sin(k/N*TAU)]);
const circOf=o=>lengthOf(points(o));
function resize(o,circ){
 const add=Math.max(0,(circ-circOf(o))/TAU),r=o.r.map(x=>x+add),s=circ/circOf({...o,r});
 return{...o,r:r.map(x=>x*s)};
}
function radiusAt(o,x,z){const a=(Math.atan2(z-o.cz,x-o.cx)/TAU*N+N)%N,i=Math.floor(a);return mix(o.r[i%N],o.r[(i+1)%N],a-i)}

/* ---------- the person ---------- */
const FALLBACK=(b,H)=>{
 const chest=b.chest||.55*H,waist=b.waist||.85*chest,hip=b.hip||Math.max(.95*waist,.97*chest);
 return{chest,waist,hip,thigh:b.thigh||.57*hip,shoulder:b.shoulder||.255*H,arm:b.arm||.34*H};
};
const cache=new Map();
function person(b,scan,sex){
 const key=JSON.stringify([b.height,b.inseam,b.chest,b.waist,b.hip,b.thigh,b.shoulder,b.arm,scan,sex]);
 if(!cache.has(key)){if(cache.size>4)cache.clear();cache.set(key,solve(b,scan,sex))}
 return cache.get(key);
}
function solve(b,scan,sex){
 const L=FITLIB.landmarks({height:b.height||175,inseam:b.inseam}),H=L.H,want=FALLBACK(b,H);
 const Y={thigh:L.crotch-3,hip:clamp(.515*H,L.crotch+5,L.waistW-5),waist:L.waistW,chest:.72*H};
 const set=DATA.shapes.slice(sex==='woman'?3:0,sex==='woman'?6:3),n=DATA.verts,arm=DATA.arm;
 function blend(w){
  const a=set[1],o=set[w<0?0:2],t=Math.abs(w),info={};
  for(const k in a.info)info[k]=Array.isArray(a.info[k])?a.info[k].map((x,i)=>mix(x,o.info[k][i],t)):mix(a.info[k],o.info[k],t);
  return{info,pos:a.pos.map((x,i)=>mix(x,o.pos[i],t))};
 }
 const loops=s=>({thigh:lengthOf(slice(s.pos,s.info.crotch-3,1)),hip:lengthOf(slice(s.pos,.515*s.info.top,0)),waist:lengthOf(slice(s.pos,.595*s.info.top,0)),chest:lengthOf(slice(s.pos,.72*s.info.top,0))});
 let best=null;
 for(const w of[-1,-.5,0,.5,1]){
  const s=blend(w),c=loops(s),k=H/s.info.top,err=['hip','waist','chest'].reduce((e,q)=>e+Math.log(want[q]/(c[q]*k))**2,0);
  if(!best||err<best.err)best={err,s,c,k};
 }
 const{s:{pos:src,info},c,k}=best,S0=info.shoulder,armVec=info.wrist.map((x,i)=>x-S0[i]),arm0=Math.hypot(...armVec),u=armVec.map(x=>x/arm0);
 // The neck joint sits inside the neck, a little above the point where a shirt collar starts.
 const yStops=[[0,0],[info.knee,L.knee],[info.crotch,L.crotch],[S0[1],.8*H],[info.hps-3,L.hps+1.5],[info.top,H]];
 const mid=[],leg=[];
 for(let y=2;y<info.hps;y+=4){
  const t=slice(src,y,0),l=y<info.crotch-1?slice(src,y,1):null,p=t&&polar(t),q=l&&polar(l);
  if(p)mid.push([y,p.cz]);if(q)leg.push([y,q.cx,q.cz]);
 }
 const legX=leg.map(l=>[l[0],l[1]]),legZ=leg.map(l=>[l[0],l[2]]);
 const f={thigh:want.thigh/c.thigh,hip:want.hip/c.hip,waist:want.waist/c.waist,chest:want.chest/c.chest},fs=(want.shoulder/2-2.5)/S0[0],armLen=want.arm-2;
 const out=new Float32Array(n*3),deep=y=>{
  if(!scan||scan.length<3)return 1;
  const o=polar(slice(src,y,0)),r=o.r[N/4]/o.r[0],now=along(scan,along(yStops,y,true)/H);return Math.sqrt(clamp(now/r,.6,1.6));
 };
 const deepStops=[info.crotch,.515*info.top,.595*info.top,.66*info.top,.72*info.top].map(y=>[y,deep(y)]).concat([[S0[1],1]]);
 let fx,fz,fl,fa;
 function torso(x,y,z,oy){const d=along(deepStops,oy),cz=along(mid,oy,true);return[x*fx(y)/d,y,cz*k+(z-cz)*fz(y)*d]}
 function deform(){
  const st=(a,z)=>[[L.crotch,f.hip],[Y.hip,f.hip],[Y.waist,f.waist],[Y.chest,f.chest],[.8*H,a],[L.hps+1,k],[H,k]],sx=st(fs),sz=st((f.chest+k)/2),sl=[[.05*H,k],[L.knee,(k+f.thigh)/2],[Y.thigh,f.thigh],[L.crotch+8,f.hip]],spread=[[0,k],[L.crotch,f.hip]];
  fx=y=>along(sx,y);fz=y=>along(sz,y);fl=y=>along(sl,y);
  const sa=[[0,(clamp(f.chest,.8*k,1.35*k)+k)/2],[arm0,k]];fa=s=>along(sa,s);
  const S=torso(S0[0],.8*H,S0[2],S0[1]);
  for(let i=0;i<n;i++){
   const x=src[i*3],oy=src[i*3+1],z=src[i*3+2],y=along(yStops,oy,true),side=x<0?-1:1;let p=torso(x,y,z,oy);
   if(y<L.crotch+8){
    const ax=along(legX,oy,true),az=along(legZ,oy,true),g=fl(y),t=(1-ease(L.crotch-1,L.crotch+8,y))*(y<L.crotch?1:ease(0,5,Math.abs(x)));
    p=[mix(p[0],side*(ax*along(spread,y)+(Math.abs(x)-ax)*g),t),y,mix(p[2],az*k+(z-az)*g,t)];
   }
   if(arm[i]){
    const q=[Math.abs(x)-S0[0],oy-S0[1],z-S0[2]],s=q[0]*u[0]+q[1]*u[1]+q[2]*u[2],s2=s<0?s*k:s<=arm0?s*armLen/arm0:armLen+(s-arm0)*k,g=fa(s),a=S.map((v,j)=>v+u[j]*s2+(q[j]-u[j]*s)*g);
    p=[mix(p[0],side*a[0],arm[i]),mix(p[1],a[1],arm[i]),mix(p[2],a[2],arm[i])];
   }
   out.set(p,i*3);
  }
  return S;
 }
 let S=deform();
 for(let r=0;r<7;r++){for(const q in f)f[q]*=want[q]/lengthOf(slice(out,Y[q],q==='thigh'?1:0));S=deform()}
 const memo=new Map(),outline=(y,side)=>{const id=side+'|'+y.toFixed(1);if(!memo.has(id))memo.set(id,polar(slice(out,y,side)));return memo.get(id)};
 return{L,H,Y,want,pos:out,shoulder:S,armDir:u,armLen,normals:normals(out,DATA.index),torso:y=>outline(y,0),leg:(y,side)=>outline(Math.max(9,y),side)};
}
function normals(pos,index){
 const n=new Float32Array(pos.length);
 for(let t=0;t<index.length;t+=3){
  const[a,b,c]=[index[t]*3,index[t+1]*3,index[t+2]*3],e=[0,1,2].map(i=>pos[b+i]-pos[a+i]),g=[0,1,2].map(i=>pos[c+i]-pos[a+i]),v=[e[1]*g[2]-e[2]*g[1],e[2]*g[0]-e[0]*g[2],e[0]*g[1]-e[1]*g[0]];
  for(const q of[a,b,c])for(let i=0;i<3;i++)n[q+i]+=v[i];
 }
 for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;n[i]/=l;n[i+1]/=l;n[i+2]/=l}
 return n;
}

/* ---------- cloth pieces cut from the body surface ---------- */
// move(i) gives a vertex its new place, colour and a list of cut values; parts with a negative value are cut off.
function cut(move,cuts){
 let pos=[],col=[],val=[],idx=[];const seen=new Map();
 const id=i=>{if(!seen.has(i)){const v=move(i);seen.set(i,v?pos.length:-1);if(v){pos.push(v.p);col.push(v.c);val.push(v.v)}}return seen.get(i)};
 for(let t=0;t<DATA.index.length;t+=3){const a=id(DATA.index[t]),b=id(DATA.index[t+1]),c=id(DATA.index[t+2]);if(a>=0&&b>=0&&c>=0)idx.push(a,b,c)}
 for(let q=0;q<cuts;q++){
  const next=[],edge=new Map();
  const cross=(a,b)=>{const k=a<b?a+'_'+b:b+'_'+a;if(!edge.has(k)){const t=val[a][q]/(val[a][q]-val[b][q]);edge.set(k,pos.length);pos.push(pos[a].map((x,i)=>mix(x,pos[b][i],t)));col.push(val[a][q]>=0?col[a]:col[b]);val.push(val[a].map((x,i)=>mix(x,val[b][i],t)))}return edge.get(k)};
  for(let t=0;t<idx.length;t+=3){
   const tri=idx.slice(t,t+3),poly=[];
   for(let e=0;e<3;e++){const a=tri[e],b=tri[(e+1)%3],ia=val[a][q]>=0,ib=val[b][q]>=0;if(ia)poly.push(a);if(ia!==ib)poly.push(cross(a,b))}
   for(let e=1;e+1<poly.length;e++)next.push(poly[0],poly[e],poly[e+1]);
  }
  idx=next;
 }
 const keep=[...new Set(idx)],to=new Map(keep.map((v,i)=>[v,i]));
 return{pos:keep.flatMap(i=>pos[i]),col:keep.map(i=>col[i]),idx:idx.map(i=>to.get(i))};
}
function tube(ys,outline,colour){
 const pos=[],col=[],idx=[];
 ys.forEach(y=>{const c=colour(y);for(const[x,z]of points(outline(y))){pos.push(x,y,z);col.push(c)}});
 for(let k=0;k<ys.length-1;k++)for(let i=0;i<N;i++){const a=k*N+i,b=k*N+(i+1)%N;idx.push(a,a+N,b,b,a+N,b+N)}
 return{pos,col,idx};
}
// Trousers, shorts and underwear: torsoCirc(y) and legCirc(y) are exact lengths all around.
function trousers(m,{top,hem,torsoCirc,legCirc,colour}){
 const memo=new Map(),sized=(y,side,circ)=>{const k=side+'|'+y.toFixed(1);if(!memo.has(k)){const o=side?m.leg(y,side):m.torso(y);memo.set(k,[o,resize(o,circ(y))])}return memo.get(k)};
 const onto=([o,g],x,z)=>{const d=Math.hypot(x-o.cx,z-o.cz)||1e-6,rho=d/radiusAt(o,x,z),r=mix(rho,1,ease(.7,.93,rho))*radiusAt(g,x,z)/d;return[o.cx+(x-o.cx)*r,o.cz+(z-o.cz)*r]};
 return cut(i=>{
  if(DATA.arm[i]>.4)return null;
  const x=m.pos[i*3],y=m.pos[i*3+1],z=m.pos[i*3+2],c=m.L.crotch;if(y>top+4||y<hem-6)return null;
  const t=(1-ease(c-2,c+6,y))*(y<c?1:ease(0,4,Math.abs(x)));let p=[x,z];
  if(t<1)p=onto(sized(Math.max(y,c),0,torsoCirc),x,z);
  if(t>0){const q=onto(sized(Math.min(y,c-1),x<0?-1:1,legCirc),x,z);p=[mix(p[0],q[0],t),mix(p[1],q[1],t)]}
  return{p:[p[0],y,p[1]],c:colour(y),v:[top-y,y-hem]};
 },2);
}
// The part of a top above the armpits, with sleeves.
function yoke(m,{from,gap,sleeveEnd,sleeveCirc,torsoColour,sleeveColour}){
 const top=m.L.hps,S=m.shoulder,u=m.armDir,neck=m.torso(top+4);
 // Crew neck: an egg-shaped opening around the base of the neck.
 const collar=(x,y,z)=>Math.min(top+6-y,(Math.hypot(x/8.6,(z-neck.cz-1)/8.8,(y-top-3)/7.5)-1)*8);
 return cut(i=>{
  const w=DATA.arm[i],x=m.pos[i*3],y=m.pos[i*3+1],z=m.pos[i*3+2],side=x<0?-1:1,nx=m.normals[i*3],ny=m.normals[i*3+1],nz=m.normals[i*3+2];
  if(y>top+9||(w<.02&&y<from-5))return null;
  const o=m.torso(clamp(y,m.Y.chest,top-2)),dx=x-o.cx,dz=z-o.cz,d=Math.hypot(dx,dz)||1e-6,t=ease(from,top-3,y),g=mix(gap,.8,t);
  const dir=[mix(dx/d,nx,t),ny*t,mix(dz/d,nz,t)],hull=(1-t)*ease(.7,.95,d/radiusAt(o,x,z))*(radiusAt(o,x,z)-d);
  let p=[x+dir[0]*g+dx/d*hull,y+dir[1]*g,z+dir[2]*g+dz/d*hull];
  const q=[Math.abs(x)-S[0],y-S[1],z-S[2]],s=q[0]*u[0]+q[1]*u[1]+q[2]*u[2];
  if(w>0){
   const e=q.map((v,j)=>v-u[j]*s),l=Math.hypot(...e)||1e-6,r=Math.max(l+.8,sleeveCirc(Math.max(0,s))/TAU),a=S.map((v,j)=>v+u[j]*s+e[j]/l*r),ww=w*ease(-2,7,s);
   p=[mix(p[0],side*a[0],ww),mix(p[1],a[1],ww),mix(p[2],a[2],ww)];
  }
  return{p,c:w>.5&&s>1?sleeveColour:torsoColour(y),v:[w>.35?sleeveEnd-s:20,collar(x,y,z),w>.5?20:y-from+.4]};
 },3);
}

const BODY={parse,ready:()=>!!DATA,person,slice,lengthOf,points,circOf,resize,tube,trousers,yoke,along,ease,clamp,index:()=>DATA.index,arm:()=>DATA.arm};
if(typeof module!=='undefined')module.exports=BODY;else window.BODY=BODY;
})();
