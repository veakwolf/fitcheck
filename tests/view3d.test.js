const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const B=require('../body.js'),V=require('../view3d.js'),FIT=require('../fit.js');
const file=fs.readFileSync(path.join(__dirname,'../lib/body.bin'));B.parse(file.buffer.slice(file.byteOffset,file.byteOffset+file.length));
const bodies=[
 {height:175,chest:100,shoulder:45,arm:60,waist:88,hip:100,thigh:58,inseam:79},
 {height:190,chest:92,shoulder:44,arm:66,waist:76,hip:92,thigh:52,inseam:88},
 {height:170,chest:112,shoulder:47,arm:58,waist:120,hip:114,thigh:66,inseam:74}
];
const near=(a,b,what,tol=.5)=>assert.ok(Math.abs(a-b)<=tol,`${what}: mesh ${a.toFixed(2)}, input ${b}`);
const around=(mesh,y,H,keep=()=>true)=>V.hull(V.slicer([mesh],H)(y).flat().filter(keep));
const fig=(body,cat,garment,o={})=>({cat,body,garment,zones:FIT.evaluate({cat,cut:'regular',body,garment,...o}).zones});
const tee={chest:114,shoulder:47,length:66};

for(const sex of['man','woman'])test('body measures the same as the tape: '+sex,()=>{
 for(const b of bodies){
  const m=B.person(b,null,sex),arm=B.arm(),idx=[];B.index().forEach((v,i,a)=>{const t=i-i%3;if([0,1,2].every(e=>arm[a[t+e]]<.5))idx.push(v)});
  const mesh={pos:m.pos,idx};
  for(const k of['chest','waist','hip'])near(around(mesh,m.Y[k],m.H),b[k],`${b.height} ${k}`);
  near(around(mesh,m.Y.thigh,m.H,p=>p[0]>0),b.thigh,`${b.height} thigh`);
  near(Math.max(...m.pos.filter((_,i)=>i%3===1)),b.height,'height');
 }
});
test('garment measures the same as the chart',()=>{
 const b=bodies[0],top=V.build(fig(b,'top',tee)),m=top.model;
 near(around(top.garment[0],m.Y.chest,175),114,'tee chest');
 near(Math.min(...top.garment[0].pos.filter((_,i)=>i%3===1)),m.L.hps-66,'tee hem height');
 const p=V.build(fig(b,'bottom',{waist:91.5,hip:109,thigh:67,pantlen:101})).garment[0];
 near(around(p,m.L.waistW-.1,175),91.5,'jeans waist');near(around(p,m.Y.hip,175),109,'jeans hip',1);near(around(p,m.Y.thigh,175,q=>q[0]>0),67,'jeans thigh',1);
});
test('a garment that is too small is drawn too small and the body turns red',()=>{
 const small=V.build(fig(bodies[0],'top',{...tee,chest:94}));
 near(around(small.garment[0],small.model.Y.chest,175),94,'small tee');
 assert.ok(small.body[0].col.includes(V.COLOUR.poke));
 assert.ok(!V.build(fig(bodies[0],'top',tee)).body[0].col.includes(V.COLOUR.poke));
});
test('no garment without its key measurements',()=>{
 assert.equal(V.build(fig(bodies[0],'top',{shoulder:47,length:66})).garment.length,0);
 assert.equal(V.build(fig(bodies[0],'bottom',{waist:90})).garment.length,0);
});
test('meshes contain only real numbers',()=>{
 for(const b of[...bodies,{height:175,chest:100},{}])for(const cat of['top','hoodie','outer','bottom','shorts']){
  const g=FIT.isTop(cat)?{chest:120,shoulder:50,length:70,sleeve:62,hem:96}:{waist:90,hip:110,thigh:66,pantlen:cat==='shorts'?50:101};
  const d=V.build(fig(b,cat,g));
  for(const x of[...d.body,...d.garment]){assert.ok(x.pos.length>100);assert.ok(x.pos.every(Number.isFinite),cat);assert.ok(x.idx.every(i=>i<x.pos.length/3))}
 }
});
test('the tape line sits where the body is measured',()=>{
 const b=bodies[0],at=k=>V.build({cat:'top',body:b,tape:k}).tape,ys=t=>t.pos.filter((_,i)=>i%3===1),span=t=>Math.max(...ys(t))-Math.min(...ys(t)),m=B.person(b);
 for(const k of['chest','waist','hip','thigh'])near((Math.max(...ys(at(k)))+Math.min(...ys(at(k))))/2,m.Y[k],k+' tape height');
 near(span(at('height')),b.height,'height tape');near(span(at('inseam')),b.inseam,'inseam tape',3);
 assert.equal(at('weight'),null);assert.equal(at(null),null);
});
