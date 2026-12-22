// Made-up person and garments only.
const test=require('node:test'),assert=require('node:assert'),T=require('../tryon.js');
const W=450,H=600,BODY={height:175,chest:100,waist:92,hip:102,shoulder:45,arm:60,inseam:80,belt:90,thigh:58};
const PIC={w:W,h:H,top:30,heel:570,cx:225},S=540/175,Y=cm=>570-cm*S;
let seed=1;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
function canvas(w,h,back){const im={w,h,data:new Uint8ClampedArray(w*h*4)};for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=(y*w+x)*4,v=back-12*y/h+(rnd()-.5)*3;im.data.set([v,v,v+1,255],p)}return im}
function box(im,x0,x1,y0,y1,c,tex=0){for(let y=Math.max(0,Math.round(y0));y<Math.min(im.h,y1);y++)for(let x=Math.max(0,Math.round(x0));x<Math.min(im.w,x1);x++){const n=tex*Math.sin(x*.35)*Math.cos(y*.21);im.data.set([c[0]+n,c[1]+n,c[2]+n,255],(y*im.w+x)*4)}}
function oval(im,cx,cy,rx,ry,c){for(let y=cy-ry|0;y<cy+ry;y++)for(let x=cx-rx|0;x<cx+rx;x++)if(((x-cx)/rx)**2+((y-cy)/ry)**2<1)im.data.set([...c,255],(y*im.w+x)*4)}
const SKIN=[205,160,135],SHORTS=[60,64,90];
// slim narrows the torso and arms, item {hem (cm above the floor), half (cm), c}
function draw({slim=1,item,face=1,cx=225,im=canvas(W,H,200)}={}){
 const X=v=>cx+v*S;
 oval(im,cx,Y(164),10*S*face,11*S,SKIN);oval(im,cx,Y(171),11*S*face,6*S,[60,40,30]);for(const s of[-1,1])oval(im,cx+s*4*S,Y(166),4,3,[30,25,25]);box(im,cx-3*S,cx+3*S,Y(158),Y(157),[150,70,70]);
 box(im,X(-6),X(6),Y(156),Y(144),SKIN);
 for(const s of[-1,1]){const a=X(s*17*slim),b=X(s*27*slim);box(im,Math.min(a,b),Math.max(a,b),Y(143),Y(74),SKIN);const l=X(s*2),m=X(s*16);box(im,Math.min(l,m),Math.max(l,m),Y(80),Y(0),SKIN,14)}
 box(im,X(-17*slim),X(17*slim),Y(145),Y(86),[235,236,238],3);box(im,X(-18*slim),X(18*slim),Y(88),Y(52),SHORTS);
 if(item){box(im,X(-item.half),X(item.half),Y(148),Y(item.hem),item.c,8);for(const s of[-1,1]){const a=X(s*(item.half-2)),b=X(s*(item.half+9));box(im,Math.min(a,b),Math.max(a,b),Y(145),Y(82),item.c,8)}}
 return im;
}
// The AI picture comes back in another size, slightly zoomed, shifted and brighter.
function returned(im,{w=600,zoom=1.03,dx=6,dy=-5,gain=1.06}={}){
 const h=Math.round(w*H/W),o={w,h,data:new Uint8ClampedArray(w*h*4)};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=Math.min(W-1,Math.max(0,Math.round((x/w*W-W/2)/zoom+W/2-dx))),v=Math.min(H-1,Math.max(0,Math.round((y/h*H-H/2)/zoom+H/2-dy))),p=(v*W+u)*4,q=(y*w+x)*4;for(let c=0;c<3;c++)o.data[q+c]=im.data[p+c]*gain;o.data[q+3]=255}
 return o;
}
const G={chest:124,length:70,shoulder:52,sleeve:62},pl=T.plan('hoodie',G,BODY,PIC),me=draw(),HEM=.828*175-70,RED=[150,30,40];
const run=(o,r)=>T.finish(me,returned(draw(o),r),pl,PIC,'pink');
const kinds=r=>r.bad.map(b=>b.k);

test('finds the people in a picture with three views, or gives up on a busy one',()=>{
 const im=canvas(1350,H,200);for(const cx of[225,675,1125])draw({im,cx});const v=T.views(im);
 assert.equal(v.length,3);assert.ok(Math.abs(v[0].cx-225)<6&&Math.abs(v[0].y0-29)<8&&Math.abs(v[0].y1-570)<8,JSON.stringify(v[0]));
 const busy=canvas(W,H,200);for(let i=0;i<400;i++)box(busy,rnd()*W,rnd()*W,rnd()*H,rnd()*H,[rnd()*255,rnd()*255,rnd()*255]);assert.equal(T.views(busy),null);
});
test('bigger sizes get a longer and wider outline, at the length in the chart',()=>{
 assert.ok(Math.abs(pl.hem-Y(HEM))<.6);
 const xl=T.plan('hoodie',{...G,chest:140,length:76},BODY,PIC);assert.ok(xl.half>pl.half+5);assert.ok(Math.abs(xl.hem-pl.hem-6*S)<.6);
 const p=T.plan('bottom',{waist:92,hip:116,pantlen:100},BODY,PIC);assert.ok(p.hem>Y(12)&&p.hem<=PIC.heel);assert.equal(T.plan('hoodie',{chest:120},BODY,PIC),null);
});
test('a good picture passes and the person stays exactly the same',()=>{
 const r=run({item:{hem:HEM,half:22,c:RED}});assert.deepEqual(r.bad,[],JSON.stringify(r.bad)+r.match);assert.ok(r.notes.includes('Length matches the size chart'),r.notes.join());
 for(const[x0,x1,y0,y1]of[[170,280,30,Y(156)],[120,330,Y(45),575],[0,60,0,600]])for(let y=y0|0;y<y1;y++)for(let x=x0;x<x1;x++)for(let c=0;c<3;c++)assert.equal(r.out.data[(y*W+x)*4+c],me.data[(y*W+x)*4+c]);
 const p=((Y(110)|0)*W+225)*4;assert.ok(r.out.data[p]>120&&r.out.data[p+1]<70,'the garment is in the picture');
});
test('a slimmer body is rejected',()=>assert.ok(kinds(run({slim:.86,item:{hem:HEM,half:14,c:RED}})).includes('slim')));
test('the wrong length is rejected both ways',()=>{
 assert.ok(kinds(run({item:{hem:HEM+11,half:22,c:RED}})).includes('short'));
 assert.ok(kinds(run({item:{hem:HEM-14,half:22,c:RED}})).includes('long'));
 const long=T.plan('hoodie',{...G,length:84},BODY,PIC);assert.ok(kinds(T.finish(me,returned(draw({item:{hem:HEM,half:22,c:RED}})),long,PIC,'pink')).includes('short'));
});
test('an item the colour of the shorts is not called too short',()=>{
 const long=T.plan('hoodie',{...G,length:78},BODY,PIC),r=T.finish(me,returned(draw({item:{hem:.828*175-78,half:22,c:SHORTS}})),long,PIC,'pink');
 assert.deepEqual(kinds(r),[]);assert.ok(r.notes.some(n=>/Length/.test(n)));
});
test('another face, no clothes and leftover guide lines are rejected',()=>{
 const other=draw({face:1.7,item:{hem:HEM,half:22,c:RED}});oval(other,225,Y(164),60,45,[20,90,20]);assert.deepEqual(kinds(T.finish(me,returned(other),pl,PIC,'pink')),['moved']);
 assert.deepEqual(kinds(run({})),['none']);
 const lines=draw({item:{hem:HEM,half:22,c:RED}});box(lines,150,300,Y(HEM)-2,Y(HEM)+2,T.GUIDES.pink);assert.ok(kinds(T.finish(me,returned(lines),pl,PIC,'pink')).includes('lines'));
});
test('the guide colour avoids the colour of the item',()=>{
 const pink=canvas(60,60,250);box(pink,10,50,10,50,T.GUIDES.pink);assert.equal(T.guideColour(pink),'green');assert.equal(T.guideColour(canvas(60,60,250)),'pink');
});
