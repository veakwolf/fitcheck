(function(){
const KEYS={
 length:{l:'Length',a:['衣长','后中长','body length','length','长度','总长']},
 chest:{l:'Chest',a:['胸围','胸宽','pit to pit','p2p','chest','bust'],c:1},
 shoulder:{l:'Shoulder',a:['肩宽','shoulder width','shoulder','肩']},
 sleeve:{l:'Sleeve',a:['袖长','sleeve length','sleeve','袖']},
 hem:{l:'Hem',a:['下摆围','下摆宽','下摆','摆围','hem'],c:1},
 waist:{l:'Waist',a:['腰围','腰宽','waist','腰'],c:1},
 waistStretched:{l:'Waist stretched',a:['拉伸腰围','腰围拉伸','拉开腰围','腰围拉开','stretched waist','waist stretched'],c:1},
 hip:{l:'Hip',a:['臀围','臀宽','坐围','hips','hip','臀'],c:1},
 thigh:{l:'Thigh',a:['大腿围','大腿宽','大腿','腿围','腿宽','横档','横裆','thigh'],c:1},
 opening:{l:'Leg opening',a:['脚口','裤口','裤脚','leg opening','opening'],c:1},
 pantlen:{l:'Pants length',a:['裤长','outseam','pants length']},
 inseam:{l:'Inseam',a:['内裆长','内长','inseam length','inseam']},
 rise:{l:'Front rise',a:['前裆','前浪','front rise','rise']}
};
// Headers that contain a known word but measure something else.
const IGNORE=['腰头宽','腰头高','腰头','裤头','肩袖长','肩袖','袖口','袖肥','袖宽','袖围','袖笼','体重','身高','weight','height','cuff'];
const RANGE={chest:[76,170],hem:[70,170],waist:[50,150],waistStretched:[60,170],hip:[76,170],thigh:[40,100],opening:[24,70],
 length:[35,130],shoulder:[30,75],sleeve:[10,95],pantlen:[25,125],inseam:[5,100],rise:[15,50]};
const TOPK=['length','chest','shoulder','sleeve','hem','waist'],BOTK=['waist','waistStretched','hip','thigh','opening','pantlen','inseam','rise'];
const isTop=c=>c==='top'||c==='hoodie'||c==='outer';
const keysFor=c=>isTop(c)?TOPK:BOTK;
const ALIAS=[...IGNORE.map(a=>[a,null]),...Object.entries(KEYS).flatMap(([k,v])=>v.a.map(a=>[a,k]))].sort((x,y)=>y[0].length-x[0].length);
const LINE_RE=new RegExp('((?:1/2\\s*)?(?:'+ALIAS.map(a=>a[0]).join('|')+')(?:\\s*(?:width|flat))?(?:\\([^)]*\\))?)\\s*[:=]?\\s*(\\d+(?:\\.\\d+)?(?:~\\d+(?:\\.\\d+)?)?)','gi');
const NUM=/^(\d+(?:\.\d+)?)(?:~(\d+(?:\.\d+)?))?\s*(?:cm|厘米|公分|inch(?:es)?|in|英寸|")?$/i;
const r1=x=>Math.round(x*10)/10;
const mid=v=>v&&typeof v==='object'?(v.lo+v.hi)/2:+v;
const mapVal=(v,f)=>v&&typeof v==='object'?{lo:f(v.lo),hi:f(v.hi)}:f(+v);
const inRange=(k,v)=>v>=RANGE[k][0]&&v<=RANGE[k][1];
const colMids=(rows,k)=>rows.map(r=>mid(r.v[k])).filter(v=>v>0);
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];

function keyOf(label,cat){
 const t=label.toLowerCase(),hit=ALIAS.find(([a])=>t.includes(a));
 return hit&&hit[1]==='length'&&!isTop(cat)?'pantlen':hit?hit[1]:null;
}
function num(t){
 const m=t.trim().match(NUM);if(!m)return null;
 return m[2]?{lo:Math.min(+m[1],+m[2]),hi:Math.max(+m[1],+m[2])}:+m[1];
}
function clean(txt){
 let t=txt.replace(/[：]/g,':').replace(/[（]/g,'(').replace(/[）]/g,')').replace(/[，；;]/g,',').replace(/[“”″]/g,'"')
  .replace(/(\d) *(?:-|~|～|–|—|至) *(?=\d)/g,'$1~')
  .replace(/\(\s*(?:cm|厘米|公分|in|inch|inches|英寸)\s*\)|\/\s*(?:cm|厘米|公分|inch|inches|英寸)/gi,'');
 return t.split(/\r?\n/).filter(l=>l.trim());
}
function cells(lines){
 const sep=['\t','|',','].find(s=>lines.filter(l=>l.split(s).length>2).length>1);
 if(sep)return{exact:true,grid:lines.map(l=>(sep==='|'?l.trim().replace(/^\||\|$/g,''):l).split(sep).map(s=>s.trim()))};
 const spaced=ALIAS.map(a=>a[0]).filter(a=>a.includes(' '));
 return{exact:false,grid:lines.map(l=>{
  for(const a of spaced)l=l.replace(new RegExp(a,'gi'),m=>m.replace(/ /g,'_'));
  return l.trim().split(/[\s,]+/).map(s=>s.replace(/_/g,' '));
 })};
}

function fromHeader({grid,exact},cat,warn){
 const hi=grid.findIndex(c=>{const n=c.filter(x=>keyOf(x,cat)).length;return n>=1&&c.length>=2&&!c.some(x=>num(x)!=null)});
 if(hi<0)return null;
 const corner=keyOf(grid[hi][0],cat)?0:1,head=grid[hi].slice(corner),rows=[],labels={};
 const keys=head.map(h=>{const k=keyOf(h,cat);if(!k||labels[k])return null;labels[k]=h;return k});
 for(const c of grid.slice(hi+1)){
  const vals=c.slice(1);if(!vals.some(x=>num(x)!=null))continue;
  const v={};
  if(!exact&&vals.length!==head.length)warn.push(`Size ${c[0]} has a different number of values than the header. Fill it in by hand.`);
  else vals.forEach((x,i)=>{const n=num(x);if(keys[i]&&n!=null)v[keys[i]]=n});
  rows.push({s:c[0]||'?',v});
 }
 return rows.length?{rows,labels}:null;
}
function fromTransposed({grid},cat){
 const isRow=c=>c.length>1&&num(c[0])==null&&c.slice(1).some(x=>num(x)!=null)&&c.slice(1).every(x=>!x||num(x)!=null);
 const at=grid.findIndex(c=>isRow(c)&&keyOf(c[0],cat));if(at<1)return null;
 let hi=at-1;while(hi>0&&isRow(grid[hi])&&ALIAS.some(([a])=>grid[hi][0].toLowerCase().includes(a)))hi--;
 const n=grid[at].length-1,h=grid[hi],sizes=h.length===n+1?h.slice(1):h.length===n?h:null;if(!sizes)return null;
 const rows=sizes.map(s=>({s,v:{}})),labels={};
 for(const c of grid.slice(hi+1)){
  const k=keyOf(c[0],cat);if(!k||labels[k]||c.length!==n+1)continue;labels[k]=c[0];
  c.slice(1).forEach((x,i)=>{const v=num(x);if(v!=null)rows[i].v[k]=v});
 }
 return{rows,labels};
}
function fromLines(lines,cat){
 const rows=[],labels={};
 for(const ln of lines){
  const v={};let first=-1;
  for(const m of ln.matchAll(LINE_RE)){
   if(first<0)first=m.index;
   const k=keyOf(m[1],cat);if(!k||v[k]!=null)continue;
   v[k]=num(m[2]);labels[k]=labels[k]||m[1];
  }
  if(!Object.keys(v).length)continue;
  const s=ln.slice(0,first).replace(/尺码|size|[:,]/gi,' ').trim().replace(/^(?!均)(.+)码$/,'$1');
  rows.push({s:s&&s.length<=12?s:'?',v});
 }
 return rows.length?{rows,labels}:null;
}

const FLATW=/宽|1\/2|平铺|flat|width|p2p|pit to pit/i;
function labelFlat(k,label,med){
 if(FLATW.test(label))return inRange(k,med*2)?true:null;
 return/围/.test(label)&&inRange(k,med)?false:null;
}
function flatGuess(k,med){
 const half=inRange(k,med*2),full=inRange(k,med);
 return half===full?null:half;
}
// The only reading that is possible for a real garment in every size: true flat, false around, null when both or neither.
function reading(chart,k){
 const v=colMids(chart.rows,k),hips=k==='waist'&&chart.flat.hip!=null?chart.rows.map(r=>[mid(r.v.waist),mid(r.v.hip)*(chart.flat.hip?2:1)]).filter(([w,h])=>w>0&&h>0):[];
 // A waist is never far wider than the hips of the same pants, nor half as wide.
 const can=f=>v.length>0&&v.every(x=>inRange(k,x*f))&&hips.every(([w,h])=>w*f<1.25*h&&w*f>.55*h),flat=can(2),full=can(1);
 return flat===full?null:flat;
}
function settle(chart){
 chart.auto=chart.auto||{};chart.flat=chart.flat||{};
 for(const k of[...chart.cols].sort((a,b)=>(b==='hip')-(a==='hip'))){
  if(!KEYS[k]||!KEYS[k].c||(chart.odd||{})[k]||(chart.flat[k]!=null&&!chart.auto[k]))continue;
  chart.flat[k]=reading(chart,k);if(chart.flat[k]!=null)chart.auto[k]=true;else delete chart.auto[k];
 }
 return chart;
}
const elastic=txt=>/松紧|橡筋|elastic(?:ated)?[\s-]*(?:waist|band)|drawstring/i.test(txt);
function toInches(txt,rows,cat){
 const inch=/inch|英寸|\d\s*["“”″]|\d\s*in\b|\(in\)/i.test(txt),cm=/cm|厘米|公分/i.test(txt);
 if(inch!==cm)return{inch,inferred:false};
 const k=isTop(cat)?'length':'pantlen',vals=colMids(rows,k);
 return{inch:cat!=='shorts'&&vals.length>0&&median(vals)<(k==='length'?40:50),inferred:true};
}

function build(rows,labels,inch,warnings){
 rows=rows.filter((r,i)=>!rows.slice(0,i).some(q=>q.s===r.s&&JSON.stringify(q.v)===JSON.stringify(r.v)));
 if(inch)for(const r of rows)for(const k in r.v)r.v[k]=mapVal(r.v[k],x=>r1(x*2.54));
 const cols=Object.keys(KEYS).filter(k=>rows.some(r=>r.v[k]!=null)),flat={},odd={};
 for(const k of cols)if(KEYS[k].c){
  const t=String(labels[k]||''),med=median(colMids(rows,k));flat[k]=labelFlat(k,t,med);
  if(flat[k]==null&&FLATW.test(t)&&flatGuess(k,med)===false)odd[k]=true;
 }
 return settle({cols,rows,flat,odd,unit:inch?'in':'cm',warnings});
}
function parse(txt,cat){
 const lines=clean(txt),grid=cells(lines),warn=[];
 const got=fromHeader(grid,cat,warn)||fromTransposed(grid,cat)||fromLines(lines,cat);
 if(!got||!got.rows.some(r=>Object.keys(r.v).length))return null;
 const{rows,labels}=got,u=toInches(txt,rows,cat);
 if(u.inch&&u.inferred)warn.push('These numbers look like inches, so they were converted to cm. Check them against the listing.');
 return build(rows,labels,u.inch,warn);
}

const TOPW=/衣长|胸围|胸宽|肩宽|袖长|chest|bust|shoulder|sleeve|pit to pit|p2p/gi,BOTW=/裤长|裤口|裤脚|臀围|臀宽|坐围|大腿|腿围|脚口|前裆|前浪|横[档裆]|内裆?长|outseam|inseam|thigh|\bhips?\b|\brise\b/gi;
// Which type of clothing a chart describes. Keeps the current type unless the words say otherwise.
function typeOf(txt,cat){
 const named=[['shorts',/短裤|\bshorts\b/i],['hoodie',/卫衣|连帽|\bhoodie|\bsweatshirt/i],['outer',/外套|夹克|羽绒服|\bjacket|\bcoat\b/i]].find(([,re])=>re.test(txt));
 if(named)return named[0];
 const n=re=>new Set((txt.match(re)||[]).map(x=>x.toLowerCase())).size,top=n(TOPW),bottom=n(BOTW);
 if(top===bottom)return cat;
 if(top>bottom)return isTop(cat)?cat:'top';
 const c=parse(txt,'bottom'),len=c&&c.unit==='cm'?median(colMids(c.rows,'pantlen')):0;
 return len>0&&len<65?'shorts':len>=80||isTop(cat)?'bottom':cat;
}

function full(chart,row){
 const o={};
 for(const k of chart.cols){
  const v=row.v[k];if(!KEYS[k]||!(mid(v)>0))continue;
  if(!KEYS[k].c)o[k]=mapVal(v,x=>x);
  else if(chart.flat[k]===true)o[k]=mapVal(v,x=>x*2);
  else if(chart.flat[k]===false)o[k]=mapVal(v,x=>x);
 }
 return o;
}
const unclear=chart=>chart.cols.filter(k=>KEYS[k]&&KEYS[k].c&&chart.flat[k]==null&&colMids(chart.rows,k).length);

function warnings(chart){
 const out=[];let down=0,up=0;
 const twice=chart.rows.filter((r,i)=>r.s&&r.s!=='?'&&chart.rows.some((q,j)=>j<i&&q.s===r.s&&chart.cols.some(k=>r.v[k]!=null&&q.v[k]!=null&&mid(r.v[k])!==mid(q.v[k]))));
 for(const s of new Set(twice.map(r=>r.s)))out.push(`Size ${s} is listed twice with different numbers. Remove the wrong row.`);
 for(const row of chart.rows){const f=full(chart,row);for(const k in f)if(!inRange(k,mid(f[k])))out.push(`${KEYS[k].l} ${r1(mid(f[k]))} cm in size ${row.s} looks wrong.`)}
 for(const k of chart.cols){
  if(!KEYS[k])continue;
  const v=colMids(chart.rows,k),d=v.slice(1).map((x,i)=>x-v[i]),inc=d.some(x=>x>0),dec=d.some(x=>x<0);
  if(inc&&dec)out.push(`${KEYS[k].l} goes up and down between sizes. Check for a typo.`);
  else if(dec)down++;else if(inc)up++;
 }
 if(down&&up)out.push('Some measurements grow while others shrink between sizes. Check the columns.');
 else if(down)out.push('Sizes are listed largest first.');
 return out;
}

const CHART={typeOf,settle,elastic,KEYS,TOPK,BOTK,keysFor,keyOf,num,mid,parse,build,full,unclear,flatGuess,warnings};
if(typeof module!=='undefined')module.exports=CHART;else window.CHART=CHART;
})();
