(function(){
const FITLIB=typeof module!=='undefined'?require('./fit.js'):window.FIT;
const N=64;
const COLOUR={fail:'#e5484d',risky:'#e08a00',big:'#3e63dd',fine:'#c9ccd1',unmeasured:'#6f7378',skin:'#8d7466',poke:'#ff2d36'};

/* ---------- measuring meshes ---------- */
function hull(p){
 p=p.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
 const half=ps=>{const h=[];for(const q of ps){while(h.length>1&&cr(h[h.length-2],h[h.length-1],q)<=0)h.pop();h.push(q)}return h.slice(0,-1)};
 const h=half(p).concat(half(p.reverse()));
 return h.reduce((s,a,i)=>{const b=h[(i+1)%h.length];return s+Math.hypot(a[0]-b[0],a[1]-b[1])},0);
}
// geos: [{pos, idx, pts}] in cm. Returns y => clusters of [x,z] points where the mesh crosses that height.
function slicer(geos,H){
 const tris=[],pts=[],bins=[];
 for(const{pos,idx,pts:cloud}of geos){
  if(cloud){for(let i=0;i<pos.length;i++)pts.push(pos[i]);continue}
  const n=idx?idx.length:pos.length/3;for(let i=0;i<n;i++){const v=(idx?idx[i]:i)*3;tris.push(pos[v],pos[v+1],pos[v+2])}
 }
 const T=new Float32Array(tris);
 for(let t=0;t<T.length;t+=9){
  const lo=Math.floor(Math.min(T[t+1],T[t+4],T[t+7])),hi=Math.floor(Math.max(T[t+1],T[t+4],T[t+7]));
  for(let b=Math.max(0,lo);b<=Math.min(hi,Math.ceil(H)+2);b++)(bins[b]||(bins[b]=[])).push(t);
 }
 return y=>{
  const s=[];
  for(let i=0;i<pts.length;i+=3)if(Math.abs(pts[i+1]-y)<.8)s.push([pts[i],pts[i+2]]);
  for(const t of bins[Math.floor(y)]||[])for(let e=0;e<3;e++){
   const i=t+e*3,j=t+((e+1)%3)*3,y1=T[i+1],y2=T[j+1];
   if((y1<y)!==(y2<y)){const f=(y-y1)/(y2-y1);s.push([T[i]+(T[j]-T[i])*f,T[i+2]+(T[j+2]-T[i+2])*f])}
  }
  s.sort((a,b)=>a[0]-b[0]);const cl=[];let cur=[];
  for(const q of s){if(cur.length&&q[0]-cur[cur.length-1][0]>2.5){cl.push(cur);cur=[]}cur.push(q)}
  if(cur.length)cl.push(cur);return cl;
 };
}
const centre=cl=>cl.reduce((b,c)=>{const m=Math.abs(c[c.length>>1][0]);return!b||m<b.m?{c,m}:b},null)?.c;

/* ---------- shapes ---------- */
// One closed outline whose length is exactly `circ`. depth = front-to-back divided by side-to-side.
function outline(circ,depth,round){
 const p=[];for(let i=0;i<N;i++){const a=i/N*2*Math.PI,c=Math.cos(a),s=Math.sin(a),e=2/round;p.push([Math.sign(c)*Math.abs(c)**e,depth*Math.sign(s)*Math.abs(s)**e])}
 const len=p.reduce((t,a,i)=>{const b=p[(i+1)%N];return t+Math.hypot(a[0]-b[0],a[1]-b[1])},0);
 return p.map(([x,z])=>[x*circ/len,z*circ/len]);
}
function circOf(width,depth,round){const o=outline(100,depth,round);return 100*width/(2*Math.max(...o.map(p=>p[0])))}
function along(stops,y){
 const s=stops;if(y<=s[0][0])return s[0][1];
 for(let i=1;i<s.length;i++)if(y<=s[i][0]){const f=(y-s[i-1][0])/(s[i][0]-s[i-1][0]),e=f*f*(3-2*f);return s[i-1][1]+(s[i][1]-s[i-1][1])*e}
 return s[s.length-1][1];
}
const levels=(a,b,must=[],step=1.5)=>{const r=new Set([a,b,...must.filter(y=>y>a&&y<b)]);for(let y=a+step;y<b;y+=step)r.add(y);return[...r].sort((x,y)=>x-y)};
function loft(rings,caps){
 const pos=[],idx=[],col=[];
 for(const r of rings)for(const[x,z]of outline(r.circ,r.depth,r.round||2.2)){pos.push(r.x+x,r.y,(r.z||0)+z);col.push(r.colour)}
 for(let k=0;k<rings.length-1;k++)for(let i=0;i<N;i++){const a=k*N+i,b=k*N+(i+1)%N;idx.push(a,a+N,b,b,a+N,b+N)}
 if(caps)for(const k of[0,rings.length-1]){const r=rings[k],c=pos.length/3;pos.push(r.x,r.y,r.z||0);col.push(r.colour);for(let i=0;i<N;i++){const a=k*N+i,b=k*N+(i+1)%N;k?idx.push(c,b,a):idx.push(c,a,b)}}
 return{pos,idx,col};
}

function bodyModel(b,shape){
 const L=FITLIB.landmarks(b),H=L.H,chestY=.72*H,hipY=Math.min(L.waistW-6,Math.max(L.crotch+6,.51*H)),shoulderY=.818*H;
 const chest=b.chest||.55*H,waist=b.waist||.85*chest,hip=b.hip||Math.max(waist,.97*chest),thigh=b.thigh||.57*hip,shoulder=b.shoulder||.26*H,arm=b.arm||.34*H;
 const belly=Math.min(.95,Math.max(.72,.72+(waist/chest-.85)*.9));
 const depthStops=shape&&shape.length>2?shape.map(([t,d])=>[t*H,d]):[[L.crotch,.72],[hipY,.72],[L.waistW,belly],[chestY,.72]];
 const top=circOf(shoulder*.93,.5,2.2);
 const depth=y=>y<=chestY?along(depthStops,y):along([[chestY,along(depthStops,chestY)],[shoulderY,.5],[.845*H,1]],y);
 const circ=y=>along([[L.crotch,hip*.95],[hipY,hip],[L.waistW,waist],[chestY,chest],[shoulderY,Math.min(top,chest)],[.845*H,38]],y);
 const legX=circ(L.crotch)/(2*Math.PI)*.56+1,legTop=L.crotch-3;
 const leg=y=>along([[7,23],[L.knee*.72,thigh*.62],[L.knee,thigh*.66],[legTop,thigh]],y);
 const slope=Math.sin(14*Math.PI/180),fall=Math.cos(14*Math.PI/180),sx=shoulder/2-2.5;
 const armAt=s=>({x:sx+s*slope,y:shoulderY-s*fall}),armCirc=s=>along([[0,chest*.32],[arm*.5,chest*.27],[arm,17]],s);
 return{L,H,chestY,hipY,shoulderY,shoulder,arm,circ,depth,leg,legX,legTop,armAt,armCirc};
}
function mirror(m){return{pos:m.pos.map((v,i)=>i%3?v:-v),idx:m.idx.map((_,i,a)=>a[i-i%3+[0,2,1][i%3]]),col:m.col}}

function bodyMeshes(m,pokes){
 const S=COLOUR.skin,must=[m.hipY,m.L.waistW,m.chestY,m.shoulderY],out=[];
 out.push(loft(levels(m.L.crotch-1,.87*m.H,must).map(y=>({x:0,y,circ:m.circ(y),depth:m.depth(y),colour:pokes.torso(y)?COLOUR.poke:S})),true));
 const leg=loft(levels(4,m.L.crotch+2,[m.legTop,m.L.knee]).map(y=>({x:m.legX,y,circ:m.leg(y),depth:1,round:2,colour:pokes.leg(y)?COLOUR.poke:S})),true);
 const arm=loft(levels(0,m.arm+15).map(s=>({...m.armAt(s),circ:s>m.arm?along([[m.arm,17],[m.arm+7,21],[m.arm+15,9]],s):m.armCirc(s),depth:s>m.arm?.5:1,round:2,colour:S})).reverse(),true);
 const foot=loft([[0,48],[3,46],[6,30]].map(([y,c])=>({x:m.legX,y,z:c>40?5:1,circ:c,depth:2,colour:S})),true);
 const head=loft(levels(.855*m.H,m.H).map(y=>{const f=(y-.855*m.H)/(.145*m.H);return{x:0,y,z:1.5,circ:Math.max(4,57*Math.sqrt(Math.max(0,1-(2*f-1.05)**2/1.22))),depth:1.2,round:2,colour:S}}),true);
 return[...out,leg,mirror(leg),arm,mirror(arm),foot,mirror(foot),head];
}

const colourOf=z=>!z||z.status==='unknown'?COLOUR.unmeasured:z.status==='fail'?COLOUR.fail:z.status==='risky'||z.look==='small'?COLOUR.risky:z.look==='big'?COLOUR.big:COLOUR.fine;
// Real size where it fails, so the body shows through. Otherwise fabric cannot be inside the body, so it touches it.
const drawn=(g,b,z)=>g>b+.8||(z&&z.status==='fail')?g:b+.8;

function topMeshes(m,g,zone,cat){
 if(!g.chest||!g.length)return null;
 const hem=Math.max(2,m.L.hps-g.length),chestZ=zone('chest'),bellyZ=zone('belly'),hemZ=zone('hem'),armpit=m.chestY+1,top=.825*m.H,shoulder=g.shoulder||m.shoulder;
 const bellyY=Math.max(hem+.5,m.L.waistW),low=g.hem||g.waist||g.chest;
 const circ=y=>along([[hem,low],...(hem<bellyY-1?[[bellyY,g.waist||(g.hem?(g.hem+g.chest)/2:g.chest)]]:[]),[m.chestY,g.chest]],y);
 const at=y=>y>(m.chestY+m.L.waistW)/2?chestZ:hemZ&&y<(m.L.waistW+m.hipY)/2?hemZ:bellyZ;
 const yoke=circOf(shoulder,.48,2.2),rings=levels(hem,top,[m.hipY,m.L.waistW,m.chestY,armpit]).map(y=>{
  if(y>armpit){const f=(y-armpit)/(top-armpit),c=Math.max(m.circ(y)+1.5,circ(m.chestY)*(1-f)+Math.min(yoke,circ(m.chestY))*f);return{x:0,y,circ:c,depth:m.depth(y),colour:f>.55?colourOf(zone('shoulder')):colourOf(chestZ)}}
  return{x:0,y,circ:drawn(circ(y),m.circ(y),at(y)),depth:m.depth(y),colour:colourOf(at(y))};
 });
 rings.push({x:0,y:.84*m.H,circ:43,depth:1,colour:COLOUR.unmeasured});
 const out=[loft(rings)],from=Math.max(0,(shoulder-m.shoulder)/2),len=g.sleeve||(cat==='top'?20:m.arm),long=len>=40;
 const cuff=long?26:g.chest*.36,sleeveZ=zone('sleeve'),sc=g.sleeve?(long?colourOf(sleeveZ):COLOUR.fine):COLOUR.unmeasured;
 const sleeve=loft(levels(0,len).map(s=>({...m.armAt(from+s),circ:Math.max(m.armCirc(Math.min(from+s,m.arm))+1.5,along([[0,g.chest*.4],[len,cuff]],s)),depth:1,round:2,colour:sc})).reverse());
 out.push(sleeve,mirror(sleeve));
 return{meshes:out,pokes:{torso:y=>y>=hem&&y<=armpit&&at(y)&&at(y).status==='fail'&&circ(y)<m.circ(y),leg:()=>false}};
}
function bottomMeshes(m,g,zone,cat){
 if(!g.waist||!g.hip)return null;
 const waistZ=zone('waist'),hipZ=zone('hip'),thighZ=zone('thigh'),{crotch,waistW}=m.L;
 const thigh=g.thigh||g.hip*.6,length=g.pantlen||(g.inseam?g.inseam+waistW-crotch:cat==='shorts'?waistW-m.L.knee:waistW-3),hem=Math.max(1,waistW-length),opening=g.opening||thigh*.68;
 const circ=y=>along([[crotch,g.hip],[m.hipY,g.hip],[waistW,g.waist]],y),at=y=>y>(m.hipY+waistW)/2?waistZ:hipZ;
 const legCirc=y=>along([[hem,opening],[Math.max(hem+1,m.legTop),thigh]],y);
 const torso=loft(levels(crotch-1,waistW,[m.hipY]).map(y=>({x:0,y,circ:drawn(circ(y),m.circ(y),at(y)),depth:m.depth(y),colour:colourOf(at(y))})));
 const leg=loft(levels(hem,crotch+1,[m.legTop]).map(y=>({x:m.legX,y,circ:drawn(legCirc(y),m.leg(y),y>m.L.knee?thighZ:null),depth:1,round:2,colour:!g.thigh?COLOUR.unmeasured:y>m.L.knee+8?colourOf(thighZ):COLOUR.fine})));
 const fails=(z,small)=>!!z&&z.status==='fail'&&small;
 return{meshes:[torso,leg,mirror(leg)],pokes:{torso:y=>y>=crotch&&y<=waistW&&fails(at(y),circ(y)<m.circ(y)),leg:y=>y>m.L.knee&&y>=hem&&fails(thighZ,legCirc(y)<m.leg(y))}};
}
// fig: {cat, body, shape, garment (cm, all around), zones, ghost}
function build(fig){
 const m=bodyModel(fig.body,fig.shape),zone=k=>(fig.zones||[]).find(z=>z.k===k),make=FITLIB.isTop(fig.cat)?topMeshes:bottomMeshes;
 const none={torso:()=>false,leg:()=>false},g=fig.garment&&make(m,fig.garment,zone,fig.cat),ghost=fig.ghost&&make(m,fig.ghost,()=>null,fig.cat);
 return{model:m,body:bodyMeshes(m,g?g.pokes:none),garment:g?g.meshes:[],ghost:ghost?ghost.meshes:[]};
}

/* ---------- viewer ---------- */
function viewer(canvas){
 const T=window.THREE,scene=new T.Scene(),cam=new T.PerspectiveCamera(28,1,10,3000),gl=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
 gl.setPixelRatio(Math.min(2,devicePixelRatio));
 scene.add(new T.HemisphereLight(0xffffff,0x333333,.75));
 const sun=new T.DirectionalLight(0xffffff,.65);sun.position.set(120,260,300);scene.add(sun);
 const root=new T.Group();scene.add(root);
 let angle=.35,zoom=1,count=1,H=175,drag=null;
 function mesh(d,opts){
  const geo=new T.BufferGeometry(),c=new T.Color(),col=new Float32Array(d.col.length*3);
  d.col.forEach((h,i)=>{c.set(h);c.toArray(col,i*3)});
  geo.setAttribute('position',new T.Float32BufferAttribute(d.pos,3));geo.setAttribute('color',new T.BufferAttribute(col,3));geo.setIndex(d.idx);geo.computeVertexNormals();
  return new T.Mesh(geo,new T.MeshStandardMaterial(Object.assign({vertexColors:true,roughness:.85,side:T.DoubleSide},opts)));
 }
 function clear(){root.traverse(o=>{if(o.geometry){o.geometry.dispose();o.material.dispose()}});root.clear()}
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  gl.setSize(w,h,false);cam.aspect=w/h;
  const tall=H*1.52,wide=count*95,fov=Math.tan(cam.fov*Math.PI/360),dist=Math.max(tall/2/fov,wide/2/fov/cam.aspect)/zoom;
  cam.position.set(0,H*.57+dist*.06,dist);cam.lookAt(0,H*.57,0);cam.updateProjectionMatrix();
  root.children.forEach(g=>{g.rotation.y=angle});gl.render(scene,cam);
 }
 function show(figs){
  clear();count=figs.length||1;
  figs.forEach((f,i)=>{
   const d=build(f),g=new T.Group();H=d.model.H;
   d.body.forEach(x=>g.add(mesh(x)));
   d.garment.forEach(x=>g.add(mesh(x,{transparent:true,opacity:.86})));
   d.ghost.forEach(x=>g.add(mesh(x,{vertexColors:false,color:0xffffff,wireframe:true,transparent:true,opacity:.16})));
   g.position.x=(i-(figs.length-1)/2)*95;root.add(g);
  });
  draw();
 }
 canvas.addEventListener('pointerdown',e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId)});
 canvas.addEventListener('pointermove',e=>{if(drag==null)return;angle+=(e.clientX-drag)*.01;drag=e.clientX;draw()});
 for(const n of['pointerup','pointercancel'])canvas.addEventListener(n,()=>{drag=null});
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.min(4,Math.max(.8,zoom*(e.deltaY<0?1.1:.9)));draw()},{passive:false});
 new ResizeObserver(draw).observe(canvas);
 return{show,turn(a){angle=a;draw()}};
}

const VIEW3D={hull,slicer,centre,build,bodyModel,viewer,COLOUR};
if(typeof module!=='undefined')module.exports=VIEW3D;else window.VIEW3D=VIEW3D;
})();
