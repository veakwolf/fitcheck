(function(){
const CUTS=['slim','regular','relaxed','oversized'];
// Room in cm (garment minus body) that gives each look.
const LOOK={
 chest:{slim:[4,10],regular:[10,17],relaxed:[17,24],oversized:[24,40]},
 hip:{slim:[2,7],regular:[7,12],relaxed:[12,18],oversized:[18,32]},
 thigh:{slim:[2,7],regular:[7,13],relaxed:[13,20],oversized:[20,34]},
 shoulder:{slim:[-2,2],regular:[-1.5,3],relaxed:[0,6],oversized:[3,15]}
};
const LENGTH_OFFSET={slim:-3,regular:-1,relaxed:1,oversized:2};
// Least room in cm needed to wear it comfortably in fabric that does not stretch.
const MIN={chest:{top:4,hoodie:6,outer:8},belly:{top:2,hoodie:4,outer:6},shoulder:-3,sleeve:-4,waist:0,hip:2,thigh:2};
const STRETCH={some:.03,high:.07};
// Shops state 1-3 cm of error, so the worst of it is assumed.
const MARGINS={body:1,len:3,circ:3};
// Body waist divided by the relaxed elastic waistband.
const ELASTIC={snug:1.045,best:1.15,max:1.25};
// How much each measurement counts when choosing between sizes: chest first for tops, hips first for pants.
const WEIGHT={chest:4,shoulder:2.5,length:1.5,sleeve:1,hip:4,waist:2,thigh:1,pantlen:1,inseam:1};
// An elastic waistband decides on its own, hips and length follow.
const ELASTIC_WEIGHT={...WEIGHT,waist:4,hip:1};
const LEAN={slim:[1,1.3],regular:[1.15,1],relaxed:[1.3,1],oversized:[1.3,1]};
const WIDEN=2,OWNED_WINDOW=3;
const NAMES={chest:'chest',belly:'belly',shoulder:'shoulders',sleeve:'arms',waist:'waist',hip:'hips',thigh:'thighs'};
const isTop=c=>c==='top'||c==='hoodie'||c==='outer';
const r1=x=>Math.round(x*10)/10;
const landmarks=b=>{const H=b.height;return{H,crotch:b.inseam||.45*H,hps:.828*H,waistW:.595*H,knee:.285*H}};
// Pants worn below the belly sit lower than the natural waist.
const beltDrop=(b,H)=>b.belt>0&&b.waist>0&&Math.abs(b.belt-b.waist)>3?.03*H:0;
const layerShift=(cat,b)=>cat==='hoodie'?(b.layered?0:3):cat==='outer'?(b.layered?3:6):0;

function span(x){
 const lo=typeof x==='object'&&x?+x.lo:+x,hi=typeof x==='object'&&x?+x.hi:+x;
 return isFinite(lo)&&isFinite(hi)&&lo>0&&hi>=lo?{lo,hi,mid:(lo+hi)/2}:null;
}
function spans(v){const o={};for(const k in v||{}){const s=span(v[k]);if(s)o[k]=s}return o}
// A hem clearly narrower than the chest on a hoodie or jacket is ribbing, which stretches.
const RIB=1.2,ribbed=(g,cat)=>cat!=='top'&&!!g.hem&&!!g.chest&&g.hem.mid<.92*g.chest.mid;
function bellySpan(g,cat){const c=[g.waist,ribbed(g,cat)?null:g.hem].filter(Boolean);return c.length?c.reduce((a,b)=>b.mid<a.mid?b:a):g.chest}
const longSleeve=(g,cat)=>!!g.sleeve&&(cat!=='top'||g.sleeve.mid>=40);
const garmentAt=(g,k,cat)=>k==='belly'?bellySpan(g,cat):g[k];

function requirements(cat,g,b){
 const top=isTop(cat),need={garment:[],body:['height']};
 if(top){
  need.garment.push('chest','shoulder','length');need.body.push('chest','shoulder','waist');
  if(cat!=='top')need.garment.push('sleeve');
  if(longSleeve(g,cat))need.body.push('arm');
 }else{
  need.garment.push('waist','hip');need.body.push('belt','hip');if(g.thigh)need.body.push('thigh');
  if(cat==='bottom'){if(!g.pantlen&&!g.inseam)need.garment.push('pantlen');if(g.inseam&&!g.pantlen)need.body.push('inseam')}
 }
 return[...need.garment.filter(k=>!g[k]).map(k=>({side:'garment',k})),...need.body.filter(k=>!(b[k]>0)).map(k=>({side:'body',k}))];
}

function ownedInfo(cat,owned){
 const list=(owned||[]).filter(o=>o.cat===cat&&o.rate&&Object.keys(o.rate).length).map(o=>({o,g:spans(o.v)}));
 const goods=x=>Object.values(x.o.rate).filter(r=>r==='good').length;
 const ref=list.reduce((a,x)=>goods(x)>(a?goods(a):0)?x:a,null);
 return{
  ref,
  good:k=>{const s=ref&&ref.o.rate[k]==='good'&&garmentAt(ref.g,k,cat);return s?s.mid:null},
  tight:k=>list.reduce((m,x)=>{const s=x.o.rate[k]==='tight'&&garmentAt(x.g,k,cat);return s&&s.mid>m?s.mid:m},-Infinity)
 };
}

function evaluate(q){
 const{cat,elastic}=q,cut=CUTS.includes(q.cut)?q.cut:'regular',b=Object.assign({},q.body),g=spans(q.garment),m=Object.assign({},MARGINS,q.margins);
 b.belt=b.belt>0?b.belt:b.waist;
 const own=ownedInfo(cat,q.owned),L=landmarks(b),zones=[],ask=[],missing=requirements(cat,g,b);L.waistW-=beltDrop(b,L.H);
 const stretch=v=>v*(STRETCH[q.stretch]||0);

 function lookOf(k,value,window){
  const good=own.good(k),[lo,hi]=good!=null?[good-OWNED_WINDOW,good+OWNED_WINDOW]:window;
  const dist=value<lo?value-lo:value>hi?value-hi:0;
  return{look:dist<-WIDEN?'small':dist>WIDEN?'big':'match',dist:Math.abs(dist),target:(lo+hi)/2};
 }
 function room(e,worst,k){
  const n=NAMES[k];
  if(k==='shoulder')return Math.abs(e)<1?'Seams sit on your shoulders':`Seams ${r1(Math.abs(e)/2)} cm ${e>0?'past':'inside'} each shoulder`;
  if(k==='sleeve')return`Ends ${r1(Math.abs(e))} cm ${e>=0?'past':'short of'} your wrist`;
  return e<0?`${r1(-e)} cm smaller than your ${n}`:`${r1(e)} cm of room at your ${n}, could be ${r1(worst)} after measuring error`;
 }
 function sized(k,s,bodyV,min,margin,window){
  if(!s||!(bodyV>0)){zones.push({k,status:'unknown',ease:null,look:null,dist:0,text:'Not measured'});return null}
  const tight=own.tight(k);min=Math.max(min,tight-bodyV+.5);
  const ease=s.mid-bodyV,worst=s.lo-margin-bodyV-m.body,best=s.hi+margin-bodyV+m.body;
  const status=ease<min?'fail':worst<min?'risky':'pass';
  const z={k,status,ease,worst,best,min,...lookOf(k,s.mid,window.map(x=>x+bodyV)),text:room(ease,worst,k)};
  z.target=Math.max(z.target,bodyV+min+margin+m.body);z.miss=s.mid-z.target;
  if(s.mid<=tight)z.text+=', no bigger than your piece that is too tight';
  zones.push(z);return z;
 }
 function lengthZone(k,s,ideal,below,above,short,text){
  if(!s||!isFinite(ideal))return;
  const good=own.good(k),target=good!=null?good:ideal;
  zones.push({k,status:s.mid<target-short?'risky':'pass',ease:s.mid-target,...lookOf(k,s.mid,[ideal-below,ideal+above]),target,miss:s.mid-target,text});
 }

 if(isTop(cat)){
  const sh=layerShift(cat,b),shifted=LOOK.chest[cut].map(x=>x+sh);
  sized('chest',g.chest,b.chest,MIN.chest[cat]-(b.layered&&cat!=='top'?2:0)-stretch(b.chest),m.circ,shifted);
  const belly=sized('belly',bellySpan(g,cat),b.waist,MIN.belly[cat]-stretch(b.waist),m.circ,shifted);
  if(belly){
   // Most waists are narrower than the chest, so extra room here is normal.
   if(belly.look==='big'&&own.good('belly')==null){belly.look='match';belly.dist=0}
   if(!g.waist&&(!g.hem||ribbed(g,cat))){
    belly.text+=' (assumes a straight cut)';
    const c=zones.find(z=>z.k==='chest');if(c&&c.target){c.target=Math.max(c.target,b.waist+belly.min+m.circ+m.body);c.miss=g.chest.mid-c.target}
   }
  }
  hemZone();
  sized('shoulder',g.shoulder,b.shoulder,MIN.shoulder,m.len,LOOK.shoulder[cut]);
  if(longSleeve(g,cat)){
   const drop=g.shoulder&&b.shoulder?Math.max(0,(g.shoulder.mid-b.shoulder)/2):0,s={lo:g.sleeve.lo+drop,hi:g.sleeve.hi+drop,mid:g.sleeve.mid+drop};
   const good=own.good('sleeve'),z=sized('sleeve',s,b.arm,MIN.sleeve,m.len,cut==='oversized'?[0,8]:[-1.5,3.5]);
   if(z&&good!=null)Object.assign(z,lookOf('sleeve',g.sleeve.mid,[0,0]));else if(z)z.target-=drop;
   if(z)z.miss=g.sleeve.mid-z.target;
  }
  const rel=g.length?L.hps-g.length.mid-L.crotch:0;
  lengthZone('length',g.length,L.hps-L.crotch+LENGTH_OFFSET[cut]+(cat==='hoodie'?2:cat==='outer'?5:0),3.5,3.5,8,`Ends about ${r1(Math.abs(rel))} cm ${rel>=0?'above':'below'} your crotch`);
 }else{
  if(elastic)elasticWaist();
  else sized('waist',g.waist,b.belt,MIN.waist-stretch(b.belt),m.circ,[-1.5,5]);
  sized('hip',g.hip,b.hip,MIN.hip-stretch(b.hip),m.circ,LOOK.hip[cut]);
  if(g.thigh)sized('thigh',g.thigh,b.thigh,MIN.thigh-stretch(b.thigh),m.circ,LOOK.thigh[cut]);
  else if(g.hip&&b.hip>0){
   // Thighs are cut in proportion to the hips, so normal room there is a fair sign.
   const roomy=g.hip.mid-b.hip>=LOOK.hip.regular[0]&&!(b.thigh>.61*b.hip)&&own.tight('thigh')<0;if(!roomy)ask.push('thigh');
   zones.push({k:'thigh',status:roomy?'pass':'risky',ease:null,look:null,dist:0,unmeasured:true,text:roomy?'Not in the chart. The hips have normal room, so it should fit':'Not in the chart, and it could be tight. Ask the seller'});
  }
  if(cat==='bottom'){
   if(g.pantlen){const bot=L.waistW-g.pantlen.mid;lengthZone('pantlen',g.pantlen,L.waistW-3,3,2,7,bot>1?`Hem about ${r1(bot)} cm above the floor`:`About ${r1(-bot)} cm too long, stacks on your shoes`)}
   if(g.inseam&&b.inseam>0){const d=g.inseam.mid-b.inseam;lengthZone('inseam',g.inseam,b.inseam,3,1.5,7,`${r1(Math.abs(d))} cm ${d>=0?'longer':'shorter'} than your inseam`)}
  }
 }

 // Tops that reach the hips have to clear them too. They can ride up, so this never fails a size alone.
 function hemZone(){
  const s=g.hem||g.chest,rib=ribbed(g,cat);
  if(!s||!g.length||!(b.hip>0)||L.hps-g.length.mid>.52*L.H)return;
  const f=rib?RIB:1,ease=s.mid*f-b.hip,worst=(s.lo-m.circ)*f-b.hip-m.body;
  zones.push({k:'hem',status:worst<-stretch(b.hip)?'risky':'pass',ease,worst,look:null,dist:0,text:ease<0?`${r1(-ease)} cm too small to sit over your hips${rib?', even stretched':''}`:`${rib?'Ribbed hem stretches over':r1(ease)+' cm of room over'} your hips`});
 }

 function elasticWaist(){
  const k='waist',W=b.belt,s=g.waist,pull=b.hip-4;
  if(!s||!(W>0)||!(b.hip>0)){zones.push({k,status:'unknown',ease:null,look:null,dist:0,text:'Not measured'});return}
  const given=g.waistStretched,limit=given||{lo:s.lo*ELASTIC.max,mid:s.mid*ELASTIC.max},bad=given?given.lo-m.circ:(s.lo-m.circ)*ELASTIC.max,ratio=W/s.mid,good=own.good(k);
  const band=good!=null?lookOf(k,s.mid,[0,0]):{look:s.mid-W>0?'big':'match',dist:Math.max(0,s.mid-W),target:W/((ELASTIC.snug+ELASTIC.best)/2)};
  let status='pass',text=ratio<1?'Loose without a drawstring':ratio<ELASTIC.snug?'Fits, a drawstring helps':'Elastic holds well on your waist';
  if(ratio>ELASTIC.best){status='risky';text='Tight, and it wears out the elastic'}
  if(bad<W+m.body){status='risky';text='Close to the most this elastic can stretch'}
  if(bad<pull+m.body){status='risky';text=given?'May be hard to pull over your hips':'May not stretch over your hips. Ask the seller for the stretched waist';if(!given)ask.push('waistStretched')}
  if(limit.mid<W){status='fail';text=`Stretches to ${given?'':'about '}${r1(limit.mid)} cm, less than your waist`}
  else if(given&&given.mid<pull){status='fail';text=`Stretches to ${r1(given.mid)} cm, too little to pull over your hips`}
  if(s.mid<.7*W){status='fail';text='Elastic is far smaller than your waist'}
  if(s.mid<=own.tight(k)){status='fail';text='No bigger than your piece that is too tight'}
  zones.push({k,status,ease:s.mid-W,worst:bad-W,...band,miss:s.mid-band.target,text});
 }

 const has=s=>zones.some(z=>z.status===s);
 const hard=has('fail')?'fail':missing.length||has('unknown')?'unknown':has('risky')?'risky':'pass';
 const look=zones.some(z=>z.look&&z.look!=='match')?'off':'match';
 const verdict=hard==='fail'?'no':hard==='unknown'?'unknown':hard==='risky'||look==='off'?'risky':'order';
 return{verdict,hard,look,zones,missing,calibrated:!!own.ref,comparedWith:own.ref?own.ref.o.name:null,comparedId:own.ref?own.ref.o.id:null,ask,distance:zones.reduce((s,z)=>s+(z.miss==null?0:Math.abs(z.miss)*((elastic&&!isTop(cat)?ELASTIC_WEIGHT:WEIGHT)[z.k]||0)*LEAN[cut][z.miss<0?0:1]),0)};
}

// The closest size among those that can be worn. A size that is too small is never picked.
function best(results){
 // A size that might be too tight comes after one that is only looser or shorter than wanted.
 const tight=r=>r.zones.some(z=>z.status==='risky'&&['chest','belly','waist','hip','thigh'].includes(z.k)),rank=r=>r.verdict==='order'?0:tight(r)?2:1;let at=-1;
 results.forEach((r,i)=>{
  if(r.verdict!=='order'&&r.verdict!=='risky')return;
  const a=results[at];
  if(!a||rank(r)<rank(a)||(rank(r)===rank(a)&&r.distance<a.distance))at=i;
 });
 return at;
}

const FIT={evaluate,best,landmarks,beltDrop,layerShift,isTop,CUTS,LOOK,MARGINS};
if(typeof module!=='undefined')module.exports=FIT;else window.FIT=FIT;
})();
