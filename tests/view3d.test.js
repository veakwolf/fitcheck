const test=require('node:test'),assert=require('node:assert');
const V=require('../view3d.js'),FIT=require('../fit.js');
const bodies=[
 {height:175,chest:100,shoulder:45,arm:60,waist:88,hip:100,thigh:58,inseam:79},
 {height:190,chest:92,shoulder:44,arm:66,waist:76,hip:92,thigh:52,inseam:88},
 {height:170,chest:112,shoulder:47,arm:58,waist:120,hip:114,thigh:66,inseam:74}
];
const near=(a,b,what)=>assert.ok(Math.abs(a-b)<=.5,`${what}: mesh ${a.toFixed(2)}, input ${b}`);
const around=(mesh,y,H)=>V.hull(V.slicer([mesh],H)(y).flat());
const fig=(body,cat,garment,o={})=>({cat,body,garment,zones:FIT.evaluate({cat,cut:'regular',body,garment,...o}).zones});

test('body mesh measures the same as the tape',()=>{
 for(const b of bodies){
  const{model:m,body}=V.build({cat:'top',body:b});
  near(around(body[0],m.chestY,m.H),b.chest,'chest');near(around(body[0],m.L.waistW,m.H),b.waist,'waist');near(around(body[0],m.hipY,m.H),b.hip,'hip');
  near(around(body[1],m.legTop,m.H),b.thigh,'thigh');
 }
});
test('garment mesh measures the same as the chart',()=>{
 const b=bodies[0],top=V.build(fig(b,'top',{chest:114,shoulder:47,length:66}));
 near(around(top.garment[0],top.model.chestY,175),114,'tee chest');
 near(Math.min(...top.garment[0].pos.filter((_,i)=>i%3===1)),top.model.L.hps-66,'tee hem height');
 const p=V.build(fig(b,'bottom',{waist:91.5,hip:109,thigh:67,pantlen:101}));
 near(around(p.garment[0],p.model.L.waistW,175),91.5,'jeans waist');near(around(p.garment[0],p.model.hipY,175),109,'jeans hip');near(around(p.garment[1],p.model.legTop,175),67,'jeans thigh');
});
test('a garment that is too small is drawn too small and the body turns red',()=>{
 const small=V.build(fig(bodies[0],'top',{chest:94,shoulder:45,length:66}));
 near(around(small.garment[0],small.model.chestY,175),94,'small tee');
 assert.ok(small.body[0].col.includes(V.COLOUR.poke));
 const ok=V.build(fig(bodies[0],'top',{chest:114,shoulder:47,length:66}));
 assert.ok(!ok.body.some(x=>x.col.includes(V.COLOUR.poke)));
});
test('no garment without its key measurements',()=>{
 assert.equal(V.build(fig(bodies[0],'top',{shoulder:47,length:66})).garment.length,0);
 assert.equal(V.build(fig(bodies[0],'bottom',{waist:90})).garment.length,0);
});
test('meshes contain only real numbers',()=>{
 for(const b of[...bodies,{height:175,chest:100}])for(const cat of['top','hoodie','outer','bottom','shorts']){
  const g=FIT.isTop(cat)?{chest:120,shoulder:50,length:70,sleeve:62,hem:96}:{waist:90,hip:110,thigh:66,pantlen:cat==='shorts'?50:101};
  const d=V.build(fig(b,cat,g));
  for(const x of[...d.body,...d.garment]){assert.ok(x.pos.every(Number.isFinite));assert.ok(x.idx.every(i=>i<x.pos.length/3))}
 }
});
