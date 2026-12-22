(function(){
// Puts a garment on the person's own picture. Only the clothing is taken from the AI picture, the person stays as uploaded.
const FITLIB=typeof module!=='undefined'?require('./fit.js'):window.FIT;
// Seen from the front, a body or a loosely worn garment is about this wide for its length all around.
const WIDE=.35;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

/* ---------- pictures are {w,h,data} with RGBA bytes ---------- */
function resize(im,w,h){
 const o={w,h,data:new Uint8ClampedArray(w*h*4)},kx=im.w/w,ky=im.h/h;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const x0=Math.floor(x*kx),x1=Math.max(x0+1,Math.min(im.w,Math.ceil((x+1)*kx))),y0=Math.floor(y*ky),y1=Math.max(y0+1,Math.min(im.h,Math.ceil((y+1)*ky)));let r=0,g=0,b=0,n=0;
  for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){const p=(j*im.w+i)*4;r+=im.data[p];g+=im.data[p+1];b+=im.data[p+2];n++}
  const q=(y*w+x)*4;o.data[q]=r/n;o.data[q+1]=g/n;o.data[q+2]=b/n;o.data[q+3]=255;
 }
 return o;
}
// Square brush, one direction at a time. on=1 grows a mask, on=0 shrinks it.
function brush(m,w,h,r,on){
 const pass=(a,n,k,sn,sk)=>{const o=new Uint8Array(a.length);for(let j=0;j<n;j++){let near=-1e9;for(let i=0;i<k;i++){const p=j*sn+i*sk;if(a[p]===on)near=i;o[p]=i-near<=r?on:1-on}near=1e9;for(let i=k-1;i>=0;i--){const p=j*sn+i*sk;if(a[p]===on)near=i;if(near-i<=r)o[p]=on}}return o};
 return pass(pass(m,h,w,w,1),w,h,1,w);
}
function parts(m,w,h){
 const id=new Int32Array(w*h).fill(-1),list=[],st=[];
 for(let s=0;s<m.length;s++){if(!m[s]||id[s]>=0)continue;const k=list.length;let n=0;st.push(s);id[s]=k;
  while(st.length){const p=st.pop(),x=p%w;n++;for(const q of[x>0?p-1:-1,x<w-1?p+1:-1,p-w,p+w])if(q>=0&&q<m.length&&m[q]&&id[q]<0){id[q]=k;st.push(q)}}
  list.push(n)}
 return{id,list};
}
function fillHoles(m,w,h){
 const out=new Uint8Array(m.length),st=[],add=p=>{if(!m[p]&&!out[p]){out[p]=1;st.push(p)}};
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x)}for(let y=0;y<h;y++){add(y*w);add(y*w+w-1)}
 while(st.length){const p=st.pop(),x=p%w;if(x>0)add(p-1);if(x<w-1)add(p+1);if(p>=w)add(p-w);if(p<m.length-w)add(p+w)}
 return out.map(v=>1-v);
}
// The person against a plain backdrop: the backdrop is what can be reached from the edges without a jump in colour.
function person(im){
 const{w,h,data:d}=im,bg=new Uint8Array(w*h),st=[];
 const seed=p=>{if(!bg[p]){bg[p]=1;st.push(p)}},far=(p,q)=>Math.max(Math.abs(d[p*4]-d[q*4]),Math.abs(d[p*4+1]-d[q*4+1]),Math.abs(d[p*4+2]-d[q*4+2]));
 for(let y=0;y<h;y++){seed(y*w);seed(y*w+w-1)}for(let x=0;x<w;x++)seed(x);
 while(st.length){const p=st.pop(),x=p%w,row=(p-x);for(const q of[x>0?p-1:-1,x<w-1?p+1:-1,p-w,p+w])if(q>=0&&q<bg.length&&!bg[q]&&far(p,q)<=6&&Math.min(far(q,q-q%w),far(q,q-q%w+w-1))<=22)seed(q)}
 let m=bg.map(v=>1-v);m=brush(brush(m,w,h,1,0),w,h,1,1);return m;
}
// Every person in the picture, left to right. Null when the backdrop is too busy to tell.
function views(im){
 const w=Math.min(420,im.w),h=Math.round(im.h*w/im.w),s=resize(im,w,h),m=person(s),{id,list}=parts(m,w,h),k=im.w/w,out=[];
 list.forEach((n,i)=>{if(n<w*h*.002)return;let x0=w,x1=0,y0=h,y1=0,sx=0;for(let p=0;p<id.length;p++)if(id[p]===i){const x=p%w,y=(p-x)/w;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);sx+=x}
  out.push({x0,x1:x1+1,y0,y1:y1+1,sx,n})});
 // A light shirt on a light backdrop can split a person, so parts above each other belong together.
 for(let i=0;i<out.length;i++)for(let j=out.length-1;j>i;j--){const a=out[i],b=out[j],both=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0);if(both>.5*Math.min(a.x1-a.x0,b.x1-b.x0)){out[i]={x0:Math.min(a.x0,b.x0),x1:Math.max(a.x1,b.x1),y0:Math.min(a.y0,b.y0),y1:Math.max(a.y1,b.y1),sx:a.sx+b.sx,n:a.n+b.n};out.splice(j,1);j=out.length}}
 const good=out.filter(v=>v.n>w*h*.02).map(v=>({x0:v.x0*k,x1:v.x1*k,y0:v.y0*k,y1:v.y1*k,cx:v.sx/v.n*k})).filter(v=>v.y1-v.y0>.55*im.h&&v.x1-v.x0<.75*(v.y1-v.y0)&&v.x1-v.x0<.93*im.w&&v.y0>1.5*k).sort((a,b)=>a.x0-b.x0);
 return good.length?good:null;
}

/* ---------- where this size ends on this person ---------- */
// pic {w,h,top,heel,cx} in pixels. Returns the outline of the garment and its lowest edge in the same pixels.
function plan(cat,g,body,pic){
 const L=FITLIB.landmarks(body),s=(pic.heel-pic.top)/L.H,Y=cm=>pic.heel-cm*s,X=cm=>pic.cx+cm*s,top=FITLIB.isTop(cat);
 const both=pts=>pts.map(([x,y])=>[X(x),Y(y)]).concat(pts.slice().reverse().map(([x,y])=>[X(-x),Y(y)]));
 if(top){
  if(!(g.length>0&&g.chest>0))return null;
  const wide=Math.max(g.chest*WIDE,(body.waist||0)*WIDE+1)/2,sh=(g.shoulder||body.shoulder||45)/2,hem=L.hps-g.length;
  return{top,s,hem:Y(hem),hemCm:hem,neck:Y(L.hps),half:wide*s,shape:[both([[7,L.hps+1],[sh,L.hps-5],[Math.max(wide,sh),L.hps-.19*g.chest],[wide,hem]])]};
 }
 const waist=L.waistW-FITLIB.beltDrop(body,L.H),len=g.pantlen||(g.inseam?waist-L.crotch+g.inseam:0);if(!(len>0&&g.hip>0))return null;
 const hem=Math.max(1,waist-len),wide=Math.max(g.hip,(body.hip||0)+2)*WIDE/2,leg=Math.max(9,(g.thigh||.6*g.hip)*WIDE*.9),one=sg=>[[0,waist],[wide*.92,waist],[wide,L.crotch+8],[Math.max(wide,1+leg),hem],[1,hem],[1,L.crotch]].map(([x,y])=>[X(sg*x),Y(y)]);
 return{top,s,hem:Y(hem),hemCm:hem,neck:Y(waist),half:wide*s,shape:[one(1),one(-1)]};
}

/* ---------- lining the AI picture up with the original ---------- */
const luma=im=>{const o=new Float32Array(im.w*im.h);for(let i=0;i<o.length;i++)o[i]=.3*im.data[i*4]+.59*im.data[i*4+1]+.11*im.data[i*4+2];return o};
// Parts of the person the new clothing never covers: head and lower legs for tops, everything above the waist for trousers.
function fixedPart(pl,pic){
 const H=pic.heel-pic.top,r=.17*H;
 return pl.top?(x,y)=>Math.abs(x-pic.cx)<r&&y>pic.top-.02*H&&(y<pic.top+.125*H||(y>pic.top+.74*H&&y<pic.heel)):(x,y)=>Math.abs(x-pic.cx)<1.6*r&&y>pic.top-.02*H&&y<pl.neck-.09*H;
}
function align(a,b,keep){
 // The AI picture may be a little wider or taller, so it is first scaled without stretching.
 const fit={k:1,x:0,y:0};let best={...fit,e:1e9};
 const level=(w,scales,shifts)=>{
  const h=Math.round(a.h*w/a.w),A=luma(resize(a,w,h)),small=resize(b,w,Math.round(b.h*w/b.w)),B=luma(small),bw=small.w,bh=small.h,pts=[],step=Math.max(1,Math.round(w/200));
  for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step)if(keep((x+.5)*a.w/w,(y+.5)*a.h/h))pts.push([x,y,A[y*w+x]]);
  const c={...best};let win={...best,e:1e9};
  for(const dk of scales)for(const dy of shifts)for(const dx of shifts){
   const k=c.k+dk,tx=c.x*w+dx,ty=c.y*w+dy;let e=0,n=0;
   for(const[x,y,v]of pts){const u=(x-w/2)*k+bw/2+tx,z=(y-h/2)*k+bh/2+ty;let q=128;const i=Math.floor(u),j=Math.floor(z);if(i>=0&&j>=0&&i<bw-1&&j<bh-1){const f=u-i,g=z-j,p=j*bw+i;q=(B[p]*(1-f)+B[p+1]*f)*(1-g)+(B[p+bw]*(1-f)+B[p+bw+1]*f)*g}e+=Math.min(50,Math.abs(q-v));n++}
   e/=n||1;if(e<win.e)win={k,x:tx/w,y:ty/w,e};
  }
  best=win;
 };
 const R=(n,s)=>Array.from({length:2*n+1},(_,i)=>(i-n)*s);
 level(90,R(9,.025),R(8,1.5));level(180,R(3,.01),R(3,1));level(360,R(3,.004),R(3,.8));level(480,R(2,.002),R(2,.5));
 return best;
}
function place(b,a,t){
 const o={w:a.w,h:a.h,data:new Uint8ClampedArray(a.w*a.h*4)},f=b.w/a.w;
 for(let y=0;y<a.h;y++)for(let x=0;x<a.w;x++){
  const u=clamp((((x+.5-a.w/2)*t.k+t.x*a.w)*f+b.w/2)-.5,0,b.w-1.001),v=clamp((((y+.5-a.h/2)*t.k+t.y*a.w)*f+b.h/2)-.5,0,b.h-1.001),i=u|0,j=v|0,fx=u-i,fy=v-j,p=(j*b.w+i)*4,q=(y*a.w+x)*4,s=b.w*4;
  for(let c=0;c<3;c++)o.data[q+c]=(b.data[p+c]*(1-fx)+b.data[p+4+c]*fx)*(1-fy)+(b.data[p+s+c]*(1-fx)+b.data[p+s+4+c]*fx)*fy;o.data[q+3]=255;
 }
 return o;
}

/* ---------- taking only the clothing ---------- */
function merge(a,b,pl,pic){
 const{w,h}=a,H=pic.heel-pic.top,keep=fixedPart(pl,pic),sum=[0,0,0],sum2=[0,0,0];
 for(let y=0;y<h;y+=3)for(let x=0;x<w;x+=3)if(keep(x,y)){const p=(y*w+x)*4;for(let c=0;c<3;c++){sum[c]+=a.data[p+c];sum2[c]+=b.data[p+c]}}
 const gain=sum.map((v,c)=>clamp(v/(sum2[c]||1),.85,1.18));for(let i=0;i<b.data.length;i++)if(i%4<3)b.data[i]*=gain[i%4];
 // Tops may reach from the hood at the neck to a little below the hem, trousers from the waist down.
 const from=pl.top?pl.neck-.035*H:pl.neck-.05*H,to=pl.top?Math.max(pl.hem,pic.top+.56*H)+.07*H:h;
 let m=new Uint8Array(w*h);
 for(let y=Math.max(1,Math.floor(from));y<Math.min(h-1,to);y++)for(let x=1;x<w-1;x++){
  const q=y*w+x;let e=0;for(let c=0;c<3;c++){let d=0;for(const o of[0,-1,1,-w,w])d+=a.data[(q+o)*4+c]-b.data[(q+o)*4+c];e=Math.max(e,Math.abs(d/5))}
  if(e>24)m[q]=1;
 }
 const r=Math.max(2,Math.round(h/210));m=brush(brush(m,w,h,1,0),w,h,1,1);m=brush(brush(m,w,h,r,1),w,h,r,0);m=fillHoles(m,w,h);
 const{id,list}=parts(m,w,h);for(let i=0;i<m.length;i++)if(m[i]&&list[id[i]]<w*h*.002)m[i]=0;
 const wide=brush(m,w,h,2,1),soft=new Float32Array(w*h);let S=Float32Array.from(wide);
 for(let n=0;n<2;n++){for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const q=y*w+x;soft[q]=(S[q]*4+(S[q-1]+S[q+1]+S[q-w]+S[q+w])*2+S[q-w-1]+S[q-w+1]+S[q+w-1]+S[q+w+1])/16}S=soft.slice()}
 const out={w,h,data:new Uint8ClampedArray(a.data)};
 for(let y=0;y<h;y++){const edge=clamp((y-from)/(.012*H),0,1);for(let x=0;x<w;x++){const q=y*w+x,t=S[q]*edge;if(t>0)for(let c=0;c<3;c++)out.data[q*4+c]=a.data[q*4+c]*(1-t)+b.data[q*4+c]*t}}
 return{out,mask:m};
}

/* ---------- did it follow the size? ---------- */
const GUIDES={pink:[255,0,190],green:[0,235,60]};
const like=(d,p,c)=>Math.abs(d[p]-c[0])<60&&Math.abs(d[p+1]-c[1])<60&&Math.abs(d[p+2]-c[2])<60;
function share(im,c){let n=0;for(let p=0;p<im.data.length;p+=4)if(like(im.data,p,c))n++;return n/(im.data.length/4)}
const guideColour=product=>share(product,GUIDES.pink)>.001?'green':'pink';
function check(a,b,res,pl,pic,colour){
 const{w,h}=a,{out,mask}=res,H=pic.heel-pic.top,cm=v=>v/pl.s,bad=[],notes=[];
 if(share(b,GUIDES[colour])>.0008)bad.push({k:'lines',text:'The guide lines ended up in the picture.'});
 let area=0;for(const v of mask)area+=v;if(area<w*h*.01)return{bad:[{k:'none',text:'The clothing did not change.'}],notes};
 // Length: the lowest row that is mostly new clothing around the middle.
 const x0=Math.round(clamp(pic.cx-pl.half*.6,0,w-1)),x1=Math.round(clamp(pic.cx+pl.half*.6,1,w)),row=y=>{let n=0;for(let x=x0;x<x1;x++)n+=mask[y*w+x];return n/(x1-x0)};
 let low=-1;for(let y=h-1;y>=0;y--)if(row(y)>.55){low=y;break}
 if(pl.top&&low>0){
  const off=cm(pl.hem-low),mean=(im,y)=>{const s=[0,0,0];for(let j=y;j<y+5;j++)for(let x=x0;x<x1;x++)for(let c=0;c<3;c++)s[c]+=im.data[(clamp(j,0,h-1)*w+x)*4+c];return s.map(v=>v/5/(x1-x0))};
  const above=mean(b,low-Math.round(5*pl.s)),under=mean(b,low+Math.round(2*pl.s)),same=Math.max(...above.map((v,c)=>Math.abs(v-under[c])))<26;
  // The old T-shirt can hang lower than a short item, so too long only counts below it.
  const over=cm(low-Math.max(pl.hem,pic.top+.5*H));
  if(off>5){if(same)notes.push('Length not checked: it has the same colour as the shorts');else bad.push({k:'short',cm:off,text:`It came out ${Math.round(off)} cm too short for this size.`})}
  else if(over>5)bad.push({k:'long',cm:over,text:`It came out ${Math.round(over)} cm too long for this size.`});
  else if(off<-5)notes.push('Length not checked: your own top hangs lower');
  else notes.push('Length matches the size chart');
 }else notes.push('Length not checked');
 // Width: with a plain backdrop the outline of the body must not get narrower.
 const sw=Math.min(300,w),sh=Math.round(h*sw/w),pa=person(resize(a,sw,sh)),pb=person(resize(out,sw,sh)),f=sw/w,span=(m,y)=>{let l=-1,r=-1;for(let x=0;x<sw;x++)if(m[y*sw+x]){if(l<0)l=x;r=x}return l<0?0:r-l+1};
 const y0=Math.round((pl.top?pl.neck+.1*H:pl.neck+.05*H)*f),y1=Math.round((pl.top?Math.min(pl.hem,pic.top+.5*H):pic.top+.7*H)*f);let A=0,B=0;
 for(let y=y0;y<y1;y++){A+=span(pa,y);B+=span(pb,y)}
 const plain=A/(y1-y0)<.62*sw&&A/(y1-y0)>.1*sw;
 if(!plain)notes.push('Width not checked: your picture needs a plain background');
 else if(B/A<.97)bad.push({k:'slim',pct:Math.round((1-B/A)*100),text:`It made you ${Math.round((1-B/A)*100)}% slimmer.`});
 else notes.push('You are not slimmer than in your picture');
 return{bad,notes};
}
// a: the person's picture, b: what the AI made. Everything outside the clothing comes from a.
function finish(a,b,pl,pic,colour){
 const t=align(a,b,fixedPart(pl,pic));
 if(t.e>17)return{bad:[{k:'moved',text:'It changed your face, pose or framing.'}],notes:[],match:t.e};
 const placed=place(b,a,t),H=pic.heel-pic.top;
 // The face is always kept from the original, but a different head means the neck and hair will not join up.
 let e=0,n=0;for(let y=Math.max(0,Math.round(pic.top));y<pic.top+.12*H;y+=2)for(let x=Math.max(0,Math.round(pic.cx-.07*H));x<Math.min(a.w,pic.cx+.07*H);x+=2){const p=(y*a.w+x)*4;e+=Math.min(80,Math.abs(a.data[p]-placed.data[p])*.3+Math.abs(a.data[p+1]-placed.data[p+1])*.59+Math.abs(a.data[p+2]-placed.data[p+2])*.11);n++}
 if(e/n>24)return{bad:[{k:'moved',text:'It changed your face or hair.'}],notes:[],match:e/n};
 const res=merge(a,placed,pl,pic);
 return{...check(a,placed,res,pl,pic,colour),out:res.out,mask:res.mask,match:t.e,shift:t};
}

const TRYON={views,plan,finish,align,place,person,resize,share,guideColour,GUIDES,WIDE};
if(typeof module!=='undefined')module.exports=TRYON;else window.TRYON=TRYON;
})();
