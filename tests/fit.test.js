const test=require('node:test'),assert=require('node:assert');
const FIT=require('../fit.js');
const body={height:175,chest:100,shoulder:45,arm:60,waist:88,hip:100,thigh:58,inseam:79};
const tee={chest:114,shoulder:47,length:66},jeans={waist:92.5,hip:109,thigh:67,pantlen:101};
const run=(garment,o={})=>FIT.evaluate({cat:'top',cut:'regular',body,garment,...o});
const pants=(garment,o={})=>run(garment,{cat:'bottom',...o});
const zone=(r,k)=>r.zones.find(z=>z.k===k);

test('well fitting tee and jeans can be ordered',()=>{
 assert.equal(run(tee).verdict,'order');
 assert.equal(pants(jeans).verdict,'order');
});
test('garment smaller than the body is never wearable',()=>{
 for(const cut of FIT.CUTS){
  assert.equal(run({...tee,chest:99},{cut}).verdict,'no');
  assert.equal(pants({...jeans,hip:98},{cut}).verdict,'no');
 }
});
test('a known failure wins over missing data',()=>assert.equal(run({chest:99}).verdict,'no'));
test('missing chest is unknown and never recommended',()=>{
 const l=run({length:67,shoulder:47});
 assert.equal(l.verdict,'unknown');
 assert.deepEqual(l.missing,[{side:'garment',k:'chest'}]);
 assert.equal(FIT.best([l,run(tee)]),1);
 assert.equal(FIT.best([l,run({chest:99})]),-1);
});
test('missing body waist blocks the verdict',()=>assert.equal(run(tee,{body:{...body,waist:null}}).verdict,'unknown'));
test('big belly fails even when the chest fits',()=>{
 const r=run(tee,{body:{...body,waist:120}});
 assert.equal(r.verdict,'no');assert.equal(zone(r,'belly').status,'fail');
});
test('borderline room is risky because of measuring error',()=>assert.equal(run({...tee,chest:105},{cut:'slim'}).verdict,'risky'));
test('a wide range is judged by its low end',()=>assert.equal(zone(run({...tee,chest:{lo:104,hi:120}}),'chest').status,'risky'));
test('elastic waist',()=>{
 const o={elastic:true},g={...jeans,waist:80};
 assert.equal(pants(g,o).verdict,'risky');
 assert.equal(pants({...g,waistStretched:85},o).verdict,'no');
 assert.equal(pants({...g,waistStretched:110},o).verdict,'order');
 assert.equal(pants({...g,waist:55,waistStretched:110},o).verdict,'no');
});
test('elastic waistband of 88 cm follows the seller guide',()=>{
 const at=w=>zone(FIT.evaluate({cat:'shorts',cut:'regular',elastic:true,body:{...body,waist:w,hip:98},garment:{waist:88,hip:108}}),'waist');
 assert.equal(at(85).look,'big');assert.match(at(85).text,/drawstring/);
 for(const w of[89,92,96,100,101])assert.deepEqual([at(w).status,at(w).look],['pass','match'],String(w));
 for(const w of[103,107,110])assert.equal(at(w).status,'risky',String(w));
 assert.equal(at(112).status,'fail');
 const hips=zone(FIT.evaluate({cat:'shorts',elastic:true,body:{...body,waist:96,hip:118},garment:{waist:88,hip:128}}),'waist');
 assert.equal(hips.status,'risky');assert.match(hips.text,/over your hips/);
});
test('a waistband near its limit loses to a looser size',()=>{
 const o={cat:'shorts',cut:'regular',elastic:true,body:{...body,waist:108,hip:98}},all=[88,94,100,106].map((waist,i)=>FIT.evaluate({...o,garment:{waist,hip:112+4*i}}));
 assert.equal(FIT.best(all),2);
});
test('pants without a thigh number',()=>{
 const{thigh,...g}=jeans;assert.equal(pants(g).verdict,'order');
 const r=pants({...g,hip:106},{cut:'slim'});assert.equal(r.verdict,'risky');assert.deepEqual(r.ask,['thigh']);
});
test('pants use the waist where they are worn, tops use the belly',()=>{
 const b={...body,waist:104,belt:88};
 assert.equal(zone(pants(jeans,{body:b}),'waist').status,'pass');assert.equal(zone(pants(jeans,{body:{...b,belt:null}}),'waist').status,'fail');
 assert.equal(zone(run(tee,{body:b}),'belly').ease,10);
});
test('the target itself can always be ordered',()=>{
 for(const cut of FIT.CUTS)for(const waist of[76,88,100]){
  const o={cut,body:{...body,waist}},t=run(tee,o),p=pants(jeans,o),v=r=>Object.fromEntries(r.zones.filter(z=>z.target).map(z=>[z.k,z.target]));
  const{belly,...top}=v(t);assert.equal(run(top,o).verdict,'order',cut+waist);assert.equal(pants(v(p),o).verdict,'order',cut+waist);
 }
});
test('stretch lowers the minimum',()=>{
 const g={...jeans,hip:100};
 assert.equal(zone(pants(g),'hip').status,'fail');
 assert.equal(zone(pants(g,{stretch:'high'}),'hip').status,'pass');
 assert.equal(zone(pants(g,{stretch:'whatever'}),'hip').status,'fail');
});
test('own clothes',()=>{
 const own=(chest,r)=>[{id:'a',name:'grey tee',cat:'top',v:{...tee,chest},rate:{chest:r}}];
 assert.equal(run(tee,{owned:own(115,'tight')}).verdict,'no');
 const big=run({...tee,chest:124},{owned:own(124,'good')});
 assert.equal(run({...tee,chest:124}).verdict,'risky');
 assert.equal(big.verdict,'order');assert.equal(big.comparedWith,'grey tee');assert.ok(big.calibrated);
 assert.equal(run({...tee,chest:99},{owned:own(99,'good')}).verdict,'no');
 assert.equal(run(tee,{cat:'hoodie',owned:own(115,'good')}).calibrated,false);
});
test('hoodie needs sleeve and arm',()=>{
 const r=run(tee,{cat:'hoodie'});
 assert.ok(r.missing.some(m=>m.k==='sleeve'));
 assert.ok(run({...tee,sleeve:60},{cat:'hoodie',body:{...body,arm:0}}).missing.some(m=>m.k==='arm'));
});
test('short hoodie sleeves are still checked against the arm',()=>{
 const g={chest:122,shoulder:50,length:68};
 assert.equal(zone(run({...g,sleeve:38},{cat:'hoodie'}),'sleeve').status,'fail');
 assert.equal(zone(run({...tee,sleeve:22}),'sleeve'),undefined);
});
test('hem over the hips and ribbed hems',()=>{
 const wide={...body,hip:118};
 assert.equal(zone(run(tee,{body:wide}),'hem').status,'risky');
 assert.equal(zone(run({...tee,length:52},{body:wide}),'hem'),undefined);
 const h=run({chest:122,shoulder:50,length:68,sleeve:61,hem:92},{cat:'hoodie',cut:'regular'});
 assert.equal(zone(h,'belly').status,'pass');assert.equal(zone(h,'hem').status,'pass');
});
test('sweep: possibly smaller than the body is never an order',()=>{
 let seed=7,orders=0;const rnd=(a,b)=>{seed=(seed*1103515245+12345)%2147483648;return a+(b-a)*seed/2147483648},pick=a=>a[Math.floor(rnd(0,a.length))];
 const N=100000,near=(v,a,z)=>v+rnd(a,z);
 for(let i=0;i<N;i++){
  const b={height:rnd(155,200),chest:rnd(80,130),shoulder:rnd(38,54),arm:rnd(54,68),waist:rnd(65,125),belt:rnd(0,1)<.5?rnd(65,125):null,hip:rnd(82,130),thigh:rnd(45,75),inseam:rnd(70,90),layered:rnd(0,1)<.3};
  const cat=pick(['top','hoodie','outer','bottom','shorts']),L=FIT.landmarks(b);
  const mk=()=>FIT.isTop(cat)?{chest:near(Math.max(b.chest,b.waist),-6,30),shoulder:near(b.shoulder,-4,8),length:near(L.hps-L.crotch,-6,9),sleeve:near(b.arm,-5,6)}
   :{waist:near(b.belt||b.waist,-4,8),hip:near(b.hip,-4,20),thigh:near(b.thigh,-4,16),pantlen:near(L.waistW,-8,3)};
  const garment=mk(),rate={};if(rnd(0,1)<.3)delete garment.thigh;for(const k of Object.keys(garment))if(rnd(0,1)<.5)rate[k]=pick(['good','loose']);
  const r=FIT.evaluate({cat,cut:pick(FIT.CUTS),stretch:'none',body:b,garment,owned:rnd(0,1)<.4?[{id:'o',name:'o',cat,v:mk(),rate}]:[]});
  if(r.verdict!=='order')continue;
  orders++;
  const pairs=FIT.isTop(cat)?[['chest','chest'],['chest','waist']]:[['waist',b.belt?'belt':'waist'],['hip','hip'],...(garment.thigh?[['thigh','thigh']]:[])];
  for(const[gk,bk]of pairs)assert.ok(garment[gk]-3>=b[bk]+1,`${cat} ${gk} ${garment[gk]} vs ${b[bk]}`);
 }
 assert.ok(orders>500,`only ${orders} orders`);
 console.log('orders in sweep:',orders,'of',N);
});
