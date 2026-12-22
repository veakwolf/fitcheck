(function(){
const FITLIB=typeof module!=='undefined'?require('./fit.js'):window.FIT;
const B=typeof module!=='undefined'?require('./body.js'):window.BODY;
const COLOUR={fail:'#e5484d',risky:'#e08a00',big:'#3e63dd',fine:'#c9ccd1',unmeasured:'#858a91',skin:'#c3a893',under:'#2b2e33',poke:'#ff2d36'};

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

/* ---------- figure ---------- */
const levels=(a,b,must)=>{const r=new Set([a,b,...must.filter(y=>y>a&&y<b)]);for(let y=a+1.5;y<b-.4;y+=1.5)r.add(y);return[...r].sort((x,y)=>x-y)};
const colourOf=z=>!z||z.status==='unknown'?COLOUR.unmeasured:z.status==='fail'?COLOUR.fail:z.status==='risky'||z.look==='small'?COLOUR.risky:z.look==='big'?COLOUR.big:COLOUR.fine;
// Real size where it fails, so the body shows through. Otherwise fabric cannot be inside the body, so it touches it.
const drawn=(g,b,z)=>g>b+2||(z&&z.status==='fail')?g:b+2;
const failing=z=>!!z&&z.status==='fail';

function topPieces(m,g,zone,cat){
 if(!g.chest||!g.length)return null;
 const{L,Y,H}=m,hem=Math.max(2,L.hps-g.length),chestZ=zone('chest'),bellyZ=zone('belly'),hemZ=zone('hem'),armpit=Math.max(Y.chest+1,m.shoulder[1]-10),bellyY=L.waistW;
 const low=g.hem||g.waist||g.chest,circ=y=>B.along([[hem,low],...(hem<bellyY-1?[[bellyY,g.waist||(g.hem?(g.hem+g.chest)/2:g.chest)]]:[]),[Math.max(hem+1,Y.chest),g.chest]],y);
 const at=y=>y>(Y.chest+bellyY)/2?chestZ:hemZ&&y<(bellyY+Y.hip)/2?hemZ:bellyZ;
 const size=y=>drawn(circ(y),B.circOf(m.torso(y)),at(y)),body=B.tube(levels(hem,armpit,[Y.hip,bellyY,Y.chest]),y=>B.resize(m.torso(y),size(y)),y=>colourOf(at(y)));
 const len=g.sleeve||(cat==='top'?20:m.armLen),long=len>=40,start=Math.max(0,((g.shoulder||m.want.shoulder)-m.want.shoulder)/2),end=start+len-2;
 const upper=B.yoke(m,{from:armpit,gap:(size(armpit)-B.circOf(m.torso(armpit)))/(2*Math.PI),sleeveEnd:end,sleeveCirc:s=>B.along([[0,g.chest*.41],[end,long?25:g.chest*.36]],s),
  torsoColour:y=>y>armpit+.6*(L.hps-armpit)?colourOf(zone('shoulder')):colourOf(chestZ),sleeveColour:!g.sleeve?COLOUR.unmeasured:long||cat!=='top'?colourOf(zone('sleeve')):COLOUR.fine});
 const S=m.shoulder,u=m.armDir;
 return{hem,meshes:[body,upper],
  poke:(y,arm)=>!arm&&y>=hem&&y<=armpit+7&&failing(at(y))&&circ(y)<B.circOf(m.torso(y)),
  hidden:(x,y,z,arm)=>arm>.5?(Math.abs(x)-S[0])*u[0]+(y-S[1])*u[1]+(z-S[2])*u[2]<end-1.5:y>hem+1&&y<L.hps-3&&!(y<=armpit+7&&failing(at(Math.min(y,armpit))))};
}
function bottomPieces(m,g,zone,cat,b){
 if(!g.waist||!g.hip)return null;
 const{Y}=m,L={...m.L,waistW:m.L.waistW-FITLIB.beltDrop(b,m.H)},waistZ=zone('waist'),hipZ=zone('hip'),thighZ=zone('thigh'),thigh=g.thigh||g.hip*.6,opening=g.opening||thigh*.68;
 const length=g.pantlen||(g.inseam?g.inseam+L.waistW-L.crotch:cat==='shorts'?L.waistW-L.knee:L.waistW-3),hem=Math.max(4,L.waistW-length);
 const circ=y=>B.along([[Y.hip,g.hip],[L.waistW,g.waist]],y),legCirc=y=>B.along([[hem,opening],[Math.max(hem+1,Y.thigh),thigh]],y),at=y=>y>(Y.hip+L.waistW)/2?waistZ:hipZ,round=y=>B.circOf(m.torso(y)),legRound=y=>B.circOf(m.leg(y,1));
 const legZ=y=>y>L.knee?thighZ:null;
 return{meshes:[B.trousers(m,{top:L.waistW,hem,torsoCirc:y=>drawn(circ(y),round(y),at(y)),legCirc:y=>drawn(legCirc(y),legRound(y),legZ(y)),
   colour:y=>y>=L.crotch?colourOf(at(y)):!g.thigh?COLOUR.unmeasured:y>L.knee+8?colourOf(thighZ):COLOUR.fine})],
  poke:(y,arm)=>!arm&&y<=L.waistW&&y>=hem&&(y>=L.crotch?failing(at(y))&&circ(y)<round(y):y>L.knee&&failing(thighZ)&&legCirc(y)<legRound(y)),
  hidden:(x,y,z,arm)=>arm<.5&&y<L.waistW-1&&y>hem+1&&!failing(y>=L.crotch-2?at(Math.max(y,L.crotch)):legZ(y))};
}
// A straight tape from a to b.
function bar(a,b,r=.55){
 const d=b.map((x,i)=>x-a[i]),l=Math.hypot(...d),u=d.map(x=>x/l),s=Math.abs(u[1])>.9?[1,0,0]:[0,1,0],cross=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];
 const n=cross(u,s),k=Math.hypot(...n),v=n.map(x=>x/k*r),w=cross(u,v),pos=[];
 for(const e of[a,b])for(const[i,j]of[[1,1],[1,-1],[-1,-1],[-1,1]])pos.push(...e.map((x,q)=>x+v[q]*i+w[q]*j));
 return{pos,idx:[0,1,2,0,2,3,4,6,5,4,7,6,...[0,1,2,3].flatMap(i=>{const j=(i+1)%4;return[i,i+4,j,j,i+4,j+4]})],col:Array(8).fill('#ffffff'),over:true};
}
// Where the tape goes for one body measurement.
function tape(m,k){
 const{L,Y,H}=m,S=m.shoulder,u=m.armDir,ring=(y,o)=>B.tube([y-.7,y+.7],h=>B.resize(o(h),B.circOf(o(h))+3),()=>'#ffffff');
 if(k==='chest'||k==='waist'||k==='hip')return ring(Y[k],m.torso);
 if(k==='belt')return ring(L.waistW-.03*H,m.torso);
 if(k==='thigh')return ring(Y.thigh,y=>m.leg(y,1));
 if(k==='height')return bar([-H*.3,0,0],[-H*.3,H,0]);
 if(k==='inseam')return bar([0,0,0],[0,L.crotch,0]);
 if(k==='shoulder')return bar([-S[0],S[1]+2,S[2]],[S[0],S[1]+2,S[2]]);
 if(k==='arm')return bar(S,S.map((x,i)=>x+u[i]*m.armLen));
 return null;
}
// fig: {cat, body, sex, shape, garment (cm, all around), zones, ghost, tape}
function build(fig){
 const m=B.person(fig.body,fig.shape,fig.sex),zone=k=>(fig.zones||[]).find(z=>z.k===k),top=FITLIB.isTop(fig.cat),make=top?topPieces:bottomPieces;
 const g=fig.garment&&make(m,fig.garment,zone,fig.cat,fig.body),ghost=fig.ghost&&make(m,fig.ghost,()=>null,fig.cat,fig.body),arm=B.arm(),pos=Array.from(m.pos),col=[];
 const shorts=(!g||top&&g.hem>m.L.crotch-8)&&{top:Math.min(m.L.waistW-7,g?g.hem+1.5:Infinity),hem:m.L.crotch-(fig.sex==='woman'?3:12)};
 for(let i=0;i<arm.length;i++){
  const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2],inShorts=shorts&&arm[i]<.5&&y<shorts.top-1&&y>shorts.hem+1,poke=g&&g.poke(y,arm[i]>.5);
  col.push(poke?COLOUR.poke:inShorts?COLOUR.under:COLOUR.skin);
  if(inShorts&&!poke||g&&g.hidden(x,y,z,arm[i]))for(let a=0;a<3;a++)pos[i*3+a]-=m.normals[i*3+a]*1.2;
 }
 const wear=[];
 if(shorts)wear.push(B.trousers(m,{...shorts,torsoCirc:y=>B.circOf(m.torso(y))+1.2,legCirc:y=>B.circOf(m.leg(y,1))+1.2,colour:()=>COLOUR.under}));
 if(fig.sex==='woman'&&(!g||!top))wear.push(B.tube(levels(m.Y.chest-7,m.Y.chest+4,[m.Y.chest]),y=>B.resize(m.torso(y),B.circOf(m.torso(y))+1.2),()=>COLOUR.under));
 return{model:m,body:[{pos,idx:B.index(),col},...wear],garment:g?g.meshes:[],ghost:ghost?ghost.meshes:[],tape:fig.tape?tape(m,fig.tape):null};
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
  geo.setAttribute('position',new T.Float32BufferAttribute(d.pos,3));geo.setAttribute('color',new T.BufferAttribute(col,3));geo.setIndex(Array.from(d.idx));geo.computeVertexNormals();
  return new T.Mesh(geo,new T.MeshStandardMaterial(Object.assign({vertexColors:true,roughness:.85,side:T.DoubleSide},opts)));
 }
 function clear(){root.traverse(o=>{if(o.geometry){o.geometry.dispose();o.material.dispose()}});root.clear()}
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  gl.setSize(w,h,false);cam.aspect=w/h;
  const tall=H*1.14,wide=count*95,fov=Math.tan(cam.fov*Math.PI/360),dist=Math.max(tall/2/fov,wide/2/fov/cam.aspect)/zoom;
  cam.position.set(0,H*.5+dist*.06,dist);cam.lookAt(0,H*.5,0);cam.updateProjectionMatrix();
  root.children.forEach(g=>{g.rotation.y=angle});gl.render(scene,cam);
 }
 function show(figs){
  clear();count=figs.length||1;
  figs.forEach((f,i)=>{
   const d=build(f),g=new T.Group();H=d.model.H;
   d.body.forEach(x=>g.add(mesh(x)));
   d.garment.forEach(x=>g.add(mesh(x)));
   d.ghost.forEach(x=>g.add(mesh(x,{vertexColors:false,color:0xffffff,wireframe:true,transparent:true,opacity:.16})));
   if(d.tape){const t=mesh(d.tape,{emissive:0xffffff,depthTest:!d.tape.over});t.renderOrder=1;g.add(t)}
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

let loading=null;
const load=url=>loading=loading||fetch(url).then(r=>{if(!r.ok)throw new Error('Could not load the 3D body');return r.arrayBuffer()}).then(B.parse);
const VIEW3D={hull,slicer,centre,build,load,viewer,COLOUR};
if(typeof module!=='undefined')module.exports=VIEW3D;else window.VIEW3D=VIEW3D;
})();
