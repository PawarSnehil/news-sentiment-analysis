'use strict';

// Mirror train.py's tokenizer and sparse TF-IDF transform. All scoring is local.
function createEngine(model) {
  const owns = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const {features, labels, cues, bias} = model;
  const stop = new Set('a an the he she they is are was were there their in it on out for at if to and of by its his her from as has have been had or be with about then than into through but so up this that these those their what who our will would num'.split(' '));
  function tokenize(text) {
    return (text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
      .match(/[a-z]+|[0-9]+(?:[.,][0-9]+)*|%/g) || [])
      .map(t => /^[0-9]/.test(t) ? 'num' : t);
  }

  function predict(text) {
    const tokens = tokenize(text);
    const known = tokens.filter(t => !stop.has(t) && t.length > 1 &&
      (owns(features,t) || owns(cues,t)));
    const terms = new Map();
    const add = term => {
      if (owns(features,term)) terms.set(term,(terms.get(term) || 0) + 1);
    };
    const triggers = {upcue: new Set(), downcue: new Set()};
    tokens.forEach((word,i) => {
      add(word);
      if (i) add(tokens[i-1] + ' ' + word);
      if (owns(cues,word)) {
        add(cues[word]);
        triggers[cues[word]].add(word);
      }
    });
    const vector = [...terms].map(([term,n]) => [term, (1 + Math.log(n)) * features[term][0]]);
    const norm = Math.sqrt(vector.reduce((s,[,v]) => s + v*v,0)) || 1;
    const logits = [...bias];
    for (const [term,v] of vector) {
      for (let c = 0; c < labels.length; c++) logits[c] += features[term][c+1] * v / norm;
    }
    const exp = logits.map(s => Math.exp(s - Math.max(...logits)));
    const sum = exp.reduce((a,b) => a+b,0);
    const scores = exp.map(x => x/sum);
    const [winner, second] = [0,1,2].sort((a,b) => logits[b] - logits[a]);
    const evidence = vector.map(([term,v]) => {
      const weights = features[term];
      const value = v / norm * (weights[winner+1] - weights[second+1]);
      const cue = owns(triggers,term) && triggers[term].size;
      return {term: cue ? [...triggers[term]].join(', ') + ' (cue)' : term, value};
    }).sort((a,b) => Math.abs(b.value) - Math.abs(a.value));
    const available = known.length > 0;
    const label = available ? labels[winner] : 'unscored';
    const score = available ? scores[winner] : null;
    return {label, score, scores, evidence, known: new Set(known).size,
            second: labels[second], bias: bias[winner] - bias[second],
            review: !available || score < 0.60};
  }
  return {predict,tokenize};
}

function summarize(rows) {
  const counts = {positive:0,neutral:0,negative:0,unscored:0};
  let review = 0;
  for (const r of rows) {
    counts[r.label]++;
    review += Number(r.review);
  }
  const scored = rows.length - counts.unscored;
  return {counts, total:rows.length, review, scored,
          net: scored ? (counts.positive-counts.negative) * 100 / scored : null};
}

function monthsFor(rows,year) {
  const start = year === 'all' ? 2008 : Number(year);
  const buckets = Array.from({length:year === 'all' ? 36 : 12},(_,i) =>
    ({key:(start+Math.floor(i/12)) + '-' + String(i%12+1).padStart(2,'0'), rows:[]}));
  const months = new Map(buckets.map(b=>[b.key,b]));
  for (const row of rows) months.get(row.date.slice(0,7))?.rows.push(row);
  return buckets.map(b=>({key:b.key,...summarize(b.rows)}));
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^\s*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g,'""') + '"';
}
function exportCSV(rows) {
  const columns = ['date','topic','headline','sentiment','top_score','review','source_url'];
  return [columns, ...rows.map(r => [r.date,r.topic,r.title,r.label,r.score?.toFixed(6),r.review,r.url])]
    .map(row => row.map(csvCell).join(',')).join('\r\n');
}
if (typeof module !== 'undefined') module.exports = {createEngine,summarize,monthsFor,exportCSV};
