const test = require('node:test');
const assert = require('node:assert/strict');
const {createEngine, summarize, monthsFor, exportCSV} = require('../docs/engine');
const model = require('../docs/model');
const headlines = require('../docs/headlines');
const {predict} = createEngine(model);
const rows = headlines.map(([id,date,topic,title])=>({id,date,topic,title,...predict(title)}));

test('browser scores agree with independent scikit-learn outputs', () => {
  const references = [
    ['Quarterly profit rose by 18 percent as sales gained momentum', [0.00140384,0.00502826,0.99356790]],
    ['Profit fell 25% after lower demand', [0.999095485,0.000528037,0.000376478]],
    ['The board will meet on Friday', [0.01692942,0.86704033,0.11603025]],
    ['Revenue for 2023-24 was EUR 2,500.30m', [0.16512725,0.76686390,0.06800885]]
  ];
  for (const [title,expected] of references) {
    const {scores} = predict(title);
    expected.forEach((value,i)=>assert.ok(Math.abs(value-scores[i]) < 1e-7));
  }
});

test('empty and unknown texts are sent to review without a numeric score', () => {
  for(const input of ['', '   ', '12345 99%', 'qxzvvq', 'the and of', '🚀']) {
    const result = predict(input);
    assert.equal(result.label,'unscored');
    assert.equal(result.score,null);
    assert.equal(result.review,true);
  }
});

test('the direction of a change matters', () => {
  assert.equal(predict('Sales rose by 30%').label,'positive');
  assert.equal(predict('Sales fell by 30%').label,'negative');
});

test('feature contributions reconstruct the winning margin', () => {
  for(const row of rows.filter(r=>r.score!==null)) {
    const sum = row.evidence.reduce((a,e)=>a+e.value,row.bias);
    const runnerUp = row.scores[model.labels.indexOf(row.second)];
    assert.ok(Math.abs(sum-Math.log(row.score/runnerUp))<1e-8);
    assert.equal(row.review,row.score<0.6);
  }
});

test('archive is unique and covers 36 monthly buckets', () => {
  assert.equal(rows.length,752);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.equal(new Set(rows.map(r=>r.title.toLowerCase())).size,rows.length);
  const buckets = monthsFor(rows,'all');
  assert.equal(buckets.length,36);
  assert.equal(buckets.reduce((sum,b)=>sum+b.total,0),rows.length);
  const oct = buckets.find(m=>m.key==='2008-10');
  assert.equal(oct.total,33);
  assert.deepEqual(oct.counts,{positive:4,negative:14,neutral:15,unscored:0});
  assert.equal(monthsFor(rows,'2009').reduce((sum,b)=>sum+b.total,0),258);
});

test('net tone excludes unscored items and keeps missing months empty', () => {
  const sample = [{label:'positive'},{label:'unscored'}];
  assert.equal(summarize(sample).net,100);
  assert.equal(summarize([]).net,null);
  assert.equal(summarize([{label:'unscored'}]).net,null);
  assert.equal(summarize(rows).review,183);
  assert.equal(summarize(rows).scored,747);
});

test('export quotes commas, newlines and quotes, and guards formula prefixes', () => {
  const csv = exportCSV([{title:' =2+2',label:'unscored',score:null},
                         {title:'Profit, "up"\nagain',label:'positive',score:0.8}]);
  assert.ok(csv.includes("\"' =2+2\""));
  assert.ok(csv.includes('"Profit, ""up""\nagain"'));
  assert.ok(!csv.includes('undefined'));
});

test('class totals and macro F1 match the confusion matrices', () => {
  const {stats} = model;
  assert.equal(stats.folds.reduce((a,b)=>a+b),stats.rows);
  for (const key of ['rules','majority','model']) {
    const {matrix,macroF1,accuracy} = stats[key];
    const f1 = matrix.map((row,i)=> 2*row[i]/(row.reduce((a,b)=>a+b)+matrix.reduce((a,r)=>a+r[i],0)));
    assert.equal(matrix.flat().reduce((a,b)=>a+b),stats.rows);
    assert.ok(Math.abs(f1.reduce((a,b)=>a+b)/3-macroF1) < 1e-6);
    assert.ok(Math.abs(matrix.reduce((a,r,i)=>a+r[i],0)/stats.rows-accuracy)<1e-6);
  }
});
