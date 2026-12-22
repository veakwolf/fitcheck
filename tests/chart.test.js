const test=require('node:test'),assert=require('node:assert');
const C=require('../chart.js'),FIT=require('../fit.js');
const v=(c,i=0)=>c.rows[i].v;

test('header table with an ignored weight column in the middle',()=>{
 const c=C.parse('尺码 衣长 体重 胸围 肩宽\nM 70 120-135斤 112 48\nL 72 135-150斤 116 50','top');
 assert.deepEqual(v(c),{length:70,chest:112,shoulder:48});
 assert.equal(c.rows[1].s,'L');assert.equal(c.flat.chest,false);
});
test('empty cells keep their column',()=>{
 const c=C.parse('Size\tLength\tChest\tShoulder\nM\t70\t\t48\nL\t72\t116\t50','top');
 assert.deepEqual(v(c),{length:70,shoulder:48});
});
test('a short row in a spaced table is not guessed',()=>{
 const c=C.parse('尺码 衣长 胸围 肩宽\nM 70 48\nL 72 116 50','top');
 assert.deepEqual(v(c),{});assert.match(c.warnings[0],/Size M/);
});
test('transposed table, also with numeric sizes',()=>{
 assert.deepEqual(v(C.parse('尺码 M L\n衣长 70 72\n胸围 112 116','top'),1),{length:72,chest:116});
 const c=C.parse('尺码 30 32\n体重 60 70\n腰围 78 82\n裤长 100 102','bottom');
 assert.equal(c.rows[1].s,'32');assert.deepEqual(v(c,1),{waist:82,pantlen:102});
});
test('one size per line',()=>{
 const c=C.parse('M： 衣长70 胸围112 肩宽50\n170/92A 衣长72cm，胸围116cm，肩宽52cm','top');
 assert.deepEqual(v(c),{length:70,chest:112,shoulder:50});
 assert.equal(c.rows[0].s,'M');assert.equal(c.rows[1].s,'170/92A');
});
test('inches, stated and inferred',()=>{
 const a=C.parse('size chest length\nL 44 28','top');
 assert.deepEqual(v(a),{chest:111.8,length:71.1});assert.equal(a.unit,'in');assert.equal(a.warnings.length,1);
 const b=C.parse('size chest(inch) length(inch)\nL 44 28','top');
 assert.deepEqual(v(b),{chest:111.8,length:71.1});assert.equal(b.warnings.length,0);
 assert.equal(C.parse('size chest length\nL 112cm 70cm','top').unit,'cm');
});
test('ranges stay ranges',()=>{
 for(const r of['112-116','112~116','112至116','112 – 116'])assert.deepEqual(v(C.parse(`尺码 胸围 衣长\nL ${r} 68`,'top')).chest,{lo:112,hi:116});
});
test('flat or around',()=>{
 const one=(h,n)=>{const c=C.parse(`尺码 ${h} 衣长\nL ${n} 70`,'top');return[c.flat.chest,C.full(c,c.rows[0]).chest,C.unclear(c)]};
 assert.deepEqual(one('胸宽',58),[true,116,[]]);
 assert.deepEqual(one('胸围',116),[false,116,[]]);
 assert.deepEqual(one('胸围',58),[null,undefined,['chest']]);
 assert.deepEqual(one('chest',58),[null,undefined,['chest']]);
 assert.deepEqual(one('胸宽',116),[null,undefined,['chest']]);
 assert.deepEqual(one('pit to pit',58),[true,116,[]]);
 assert.equal(C.flatGuess('chest',58),true);assert.equal(C.flatGuess('chest',116),false);assert.equal(C.flatGuess('chest',80),null);
});
test('lookalike headers are not measurements',()=>{
 for(const h of['腰头宽','袖口','肩袖长','体重'])assert.equal(C.keyOf(h,'top'),null);
 assert.equal(C.keyOf('sleeve length','top'),'sleeve');assert.equal(C.keyOf('长度','bottom'),'pantlen');
 assert.equal(C.keyOf('拉伸腰围','bottom'),'waistStretched');
});
test('warnings',()=>{
 const w=t=>C.warnings(C.parse(t,'top')).join(' ');
 assert.match(w('尺码 衣长 胸围\nL 72 116\nM 70 112'),/largest first/);
 assert.match(w('尺码 衣长 胸围\nM 70 112\nL 72 161\nXL 74 120'),/up and down/);
 assert.match(w('尺码 衣长 胸围\nM 170 112'),/looks wrong/);
 assert.equal(w('尺码 衣长 胸围\nM 70 112\nL 72 116'),'');
});
test('text without a chart',()=>{assert.equal(C.parse('nice shirt, 100% cotton','top'),null);assert.equal(C.parse('','top'),null)});
test('an unclear chest blocks the verdict',()=>{
 const c=C.parse('尺码 胸围 衣长 肩宽\nL 58 66 47','top');
 const r=FIT.evaluate({cat:'top',cut:'regular',body:{height:175,chest:100,shoulder:45,waist:88},garment:C.full(c,c.rows[0])});
 assert.equal(r.verdict,'unknown');assert.equal(r.missing[0].k,'chest');
});

test('the chart words decide between tops and pants',()=>{
 const jeans='尺码 腰围 臀围 大腿围 裤长\nM 78 100 60 102',tee='尺码 衣长 胸围 肩宽\nM 70 112 48';
 assert.equal(C.typeOf(jeans,'top'),'bottom');assert.equal(C.typeOf(tee,'bottom'),'top');
 assert.equal(C.typeOf(tee,'hoodie'),'hoodie');assert.equal(C.typeOf(jeans,'shorts'),'shorts');
 assert.equal(C.typeOf('尺码 腰围 臀围 裤长\nM 78 100 54','top'),'shorts');
 assert.equal(C.typeOf('size waist hip inseam\nM 32 40 30 inch','top'),'bottom');
 assert.equal(C.typeOf('卫衣 '+tee,'top'),'hoodie');assert.equal(C.typeOf('M 70 112','outer'),'outer');
});
