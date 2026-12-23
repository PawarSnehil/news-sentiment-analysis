'use strict';

const $ = id => document.getElementById(id);
const symbols = {
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  pulse:'M2 12h5l3-8 4 16 3-8h5',
  chart:'M4 20v-7m6 7V5m6 15V9m5 11V3',
  arrow:'M6 18 18 6M6 6h12v12',
  git:'M8 21v-3c-4 1-4-2-6-2m14 5v-4a4 4 0 0 0-1-2c4-.5 6-2 6-6 0-1.6-.4-3-1.6-4 0-1 .3-2-.3-3-2 0-3 .8-4 1.5a12 12 0 0 0-6.2 0C7.8 2.8 6.6 2 4.9 2c-.6 1-.3 2-.3 3C3.4 6 3 7.4 3 9c0 4 2 5.5 6 6a4 4 0 0 0-1 2v4',
  layers:'M12 3 2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 3v4m8-4v4M3 10h18M8 14h1m3 0h1m3 0h1',
  down:'m6 9 6 6 6-6', download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  search:'M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5',
  sort:'M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4',
  left:'m14 6-6 6 6 6', right:'m10 6 6 6-6 6', close:'M6 6l12 12M6 18 18 6',
  flag:'M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0',
  lock:'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3',
  all:'M5 4h13v16H5zM8 8h7M8 12h7m-7 4h4M21 7v11',
  positive:'m3 17 6-6 4 4 8-9m-6 0h6v6', negative:'m3 7 6 6 4-4 8 9m-6 0h6v-6',
  neutral:'M4 12h16M15 7l5 5-5 5', unscored:'M4 12h16'
};
function icon(key) {
  return `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${symbols[key]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el => el.outerHTML = icon(el.dataset.icon));
const nice = str => str.charAt(0).toUpperCase() + str.slice(1);
const headlineCount = n => n + (n === 1 ? ' headline' : ' headlines');
const pct = (n, total=1) => !total || n == null ? '—' : (100*n/total).toFixed(1) + '%';
const colors = {positive:'#34e0b0', neutral:'#91a0ff', negative:'#ff7586', unscored:'#76869f', all:'#58d4ff'};
const labels = ['positive','neutral','negative'];
const legend = labels.map(k => `<span style="--ink:${colors[k]}"><i></i>${nice(k)}</span>`).join('');
const tag = k => `<span class="tag ${k}"><i></i>${nice(k)}</span>`;
const monthNames = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
function stamp(date) {
  const [year,m,d] = date.split('-');
  return (d ? d+' ' : '') + monthNames[Number(m)-1]+' '+year;
}

const engine = createEngine(MODEL);
const archive = HEADLINES.map(([id,date,topic,title])=>({
  id,date,topic,title, url:'https://en.wikinews.org/?curid=' + id, ...engine.predict(title)
}));
const topics = [...new Set(archive.map(r=>r.topic))].sort();
topics.forEach(topic => $('topic').add(new Option(topic,topic)));
let scope, months, filtered, selectedMonth = '', metric = 'volume', reviewOnly = false;
let page = 0, sortBy = 'date', descending = true;
const pageSize = 8;

// A monotone segment between each pair of observations keeps the curve inside
// the measured range. Missing net-tone points break the line.
function paths(values, width, height, lo, hi) {
  const step = width / Math.max(1, values.length - 1);
  const y = v => height * (hi-v)/(hi-lo);
  let line = '', fill = '', stroke = '', first = 0, previous = null;
  values.forEach((value,i) => {
    if (value == null) return;
    const x = i * step, next = y(value);
    if (!previous) {
      line = 'M' + x + ',' + next;
      first = x;
    } else {
      const middle = x-step/2;
      line += ` C${middle},${previous.y} ${middle},${next} ${x},${next}`;
    }
    previous = {y:next};
    if (values[i+1] == null) {
      stroke += line + ' ';
      fill += line + ' L' + x + ',' + y(0) + ' H' + first + 'Z ';
      previous = null;
    }
  });
  return {area:fill, stroke};
}

function graph(values,width,height,lo,hi,color,id) {
  const curve = paths(values,width,height,lo,hi);
  return `<defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1">
    <stop offset="0" stop-color="${color}" stop-opacity=".27"/>
    <stop offset="1" stop-color="${color}" stop-opacity=".012"/></linearGradient></defs>
    <path d="${curve.area}" fill="url(#${id})"/>
    <path d="${curve.stroke}" fill="none" stroke="${color}" stroke-width="2.15" vector-effect="non-scaling-stroke" stroke-linecap="round"/>`;
}

function drawStats() {
  const summary = summarize(scope);
  $('stats').innerHTML = ['all',...labels].map(k => {
    const total = k==='all', n = total ? summary.total : summary.counts[k];
    const series = months.map(m=>total ? m.total : m.counts[k]);
    return `<button class="stat panel" style="--ink:${colors[k]}" data-stat="${k}" aria-pressed="${$('sentiment').value===k}">
      <span class="statTitle">${icon(k)}${total?'Total headlines':nice(k)}</span>
      <span class="amount"><b>${n}</b><small>${total?months.length + ' months':pct(n,summary.total)}</small></span>
      <svg class="spark" viewBox="0 0 118 46" preserveAspectRatio="none" aria-hidden="true">${graph(series,118,42,0,Math.max(1,...series),colors[k],'s-'+k)}</svg>
    </button>`;
  }).join('');
  $('stats').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    $('sentiment').value = b.dataset.stat === $('sentiment').value ? 'all' : b.dataset.stat;
    applyList(true);
  });
  $('coverage').textContent = `${summary.scored} of ${summary.total} headlines scored. ${summary.counts.unscored} unscored due to limited vocabulary. Shares use all headlines. Review flags unscored items and scores below 60%.`;
}

function drawBreakdown(pool) {
  $('topicLegend').innerHTML = legend + '<span style="--ink:#76869f"><i></i>Unscored</span>';
  $('topicPeriod').textContent = $('year').value==='all'?'2008–10':$('year').value;
  const entries = topics.map(topic=>({topic,...summarize(pool.filter(r=>r.topic===topic))}));
  $('bars').innerHTML = entries.sort((a,b)=>b.total-a.total).map(s=>{
    const desc = Object.entries(s.counts).map(([k,n])=>`${n} ${k}`).join(', ');
    return `<button class="topicRow" data-topic="${s.topic}" title="${s.topic} · ${desc}" aria-pressed="${s.topic===$('topic').value}">
      <span>${s.topic}</span><span class="bar">${Object.entries(s.counts).map(([k,n])=>
        `<i style="width:${s.total ? 100*n/s.total : 0}%;background:${colors[k]}"></i>`).join('')}</span><b>${s.total}</b></button>`;
  }).join('');
  $('bars').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    $('topic').value = b.dataset.topic === $('topic').value ? 'all' : b.dataset.topic;
    refresh();
  });
}

function drawTrend() {
  const isNet = metric === 'net';
  $('volume').setAttribute('aria-pressed',!isNet);
  $('net').setAttribute('aria-pressed',isNet);
  $('legend').innerHTML = isNet ? 'Positive share minus negative share · scored headlines only' : legend;
  const plot = $('plot');
  const width = Math.max(plot.clientWidth,260);
  const height = plot.clientHeight || 190;
  const maxCount = Math.max(...months.flatMap(m=>labels.map(k=>m.counts[k])));
  const hi = isNet ? 100 : Math.max(4,4*Math.ceil(maxCount/4)), lo = isNet?-100:0;
  const keys = isNet ? ['net'] : ['neutral','negative','positive'];
  const series = keys.map(k=>({color:isNet?colors.all:colors[k],values:months.map(m=>isNet?m.net:m.counts[k])}));
  const lines = series.map((s,i)=>graph(s.values,width,height,lo,hi,s.color,'g'+i)).join('');
  const ticks = Array.from({length:5},(_,i)=>{
    const n = hi-i*(hi-lo)/4;
    return `<div class="tick ${isNet && !n?'zero':''}" style="top:${i*25}%"><span>${n}${isNet?'%':''}</span></div>`;
  });
  const every = width<415 ? (months.length===36 ? 9 : 3) : (months.length===36?6:2);
  const groups = months.map((m,i)=>{
    const left = 100*i/(months.length-1);
    const selected = selectedMonth===m.key;
    const points = series.map(s=>{
      if (s.values[i]==null) return '';
      const isolated = s.values[i-1]==null && s.values[i+1]==null;
      return `<i class="${isolated?'isolated':''}" style="top:${100*(hi-s.values[i])/(hi-lo)}%;--ink:${s.color}"></i>`;
    }).join('');
    const date = stamp(m.key);
    const tick = i%every===0 ? `<span>${months.length===36?date.slice(0,4)+'’'+date.slice(-2):date.slice(0,3)}</span>` : '';
    return `<button aria-label="${date}, ${headlineCount(m.total)}" aria-pressed="${selected}" style="left:${left}%;width:${100/(months.length-1)}%"${!m.total?' disabled':''}>${points}${tick}</button>`;
  });
  plot.innerHTML = ticks.join('') + `<svg width="${width}" height="${height}" aria-hidden="true">${lines}</svg>` + groups.join('');
  plot.querySelectorAll('button').forEach((b,i)=>{
    const m = months[i];
    function show() {
      const box = $('point');
      const values = labels.map(k=>`<span style="--ink:${colors[k]}">${nice(k)} <b>${m.counts[k]}</b></span>`).join('');
      box.innerHTML = `<strong>${stamp(m.key)} · ${m.total}</strong>${values}<span>Net tone <b>${m.net==null?'—':m.net.toFixed(1)+'%'} </b></span>`;
      box.hidden = false;
      const panel = plot.parentElement;
      const x = plot.offsetLeft+b.offsetLeft + b.offsetWidth/2;
      box.style.left = Math.max(5,Math.min(panel.clientWidth-box.offsetWidth-5, x>panel.clientWidth/2?x-box.offsetWidth-10:x+10))+'px';
      box.style.top = (plot.offsetTop+10)+'px';
    }
    b.onpointerenter = b.onfocus = show;
    b.onpointerleave = b.onblur = ()=>$('point').hidden=true;
    b.onclick = () => {
      selectedMonth = selectedMonth===m.key ? '' : m.key;
      $('point').hidden = true;
      applyList(true);
    };
  });
  monthSelection();
}
function monthSelection() {
  $('clearMonth').hidden = !selectedMonth;
  $('instruction').textContent = selectedMonth ? stamp(selectedMonth) + ' selected' : 'Select a month to filter the headlines';
  $('plot').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',months[i].key===selectedMonth));
}
function refresh() {
  selectedMonth = '';
  const year = $('year').value, topic = $('topic').value;
  const pool = archive.filter(r=>year==='all' || r.date.startsWith(year));
  scope = pool.filter(r=>topic==='all' || r.topic===topic);
  months = monthsFor(scope,year);
  drawStats();
  drawTrend();
  drawBreakdown(pool);
  applyList();
}
$('volume').onclick = () => {metric='volume'; drawTrend()};
$('net').onclick = () => {metric='net'; drawTrend()};
$('clearMonth').onclick = () => {selectedMonth=''; applyList()};
$('topic').onchange = $('year').onchange = refresh;

// Text from headlines and the user's batch is always inserted via textContent.
function element(tagName, text, cls='') {
  const el = document.createElement(tagName);
  el.className = cls;
  el.textContent = text;
  return el;
}

function exportList(rows, filename) {
  const blob = new Blob(['\ufeff', exportCSV(rows)], {type:'text/csv;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url), 5000);
}
$('export').onclick = () => exportList(filtered,'tonewire-archive.csv');

function applyList(jump=false) {
  const term = $('search').value.trim().toLowerCase(), sentiment = $('sentiment').value;
  const base = scope.filter(r => (!selectedMonth || r.date.startsWith(selectedMonth)) &&
    (sentiment==='all' || r.label===sentiment) && r.title.toLowerCase().includes(term));
  $('reviewCount').textContent = base.filter(r=>r.review).length;
  filtered = base.filter(r=>!reviewOnly || r.review);
  $('export').disabled = !filtered.length;
  $('review').setAttribute('aria-pressed', reviewOnly);
  $('stats').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.stat===sentiment));
  $('found').textContent = filtered.length;
  monthSelection();
  const current = [selectedMonth && stamp(selectedMonth), sentiment!=='all' && nice(sentiment),
    term && 'Search', reviewOnly && 'Needs review'].filter(Boolean);
  $('filterInfo').hidden = !current.length;
  $('filterInfo').replaceChildren(element('span',current.join(' · ')));
  const reset = element('button', 'Clear list filters', 'link');
  reset.onclick = () => {
    selectedMonth = '';
    $('search').value = '';
    $('sentiment').value = 'all';
    reviewOnly = false;
    applyList();
  };
  $('filterInfo').append(reset);
  page = 0;
  drawRows();
  if (jump) $('explorer').scrollIntoView({block:'start'});
}

function drawRows() {
  const sign = descending ? -1 : 1;
  filtered.sort((a,b)=>{
    if(sortBy==='date') return sign * a.date.localeCompare(b.date);
    if(a.score==null || b.score==null) return Number(a.score==null)-Number(b.score==null);
    return sign * (a.score-b.score);
  });
  $('sortScore').innerHTML = 'Score'+icon(sortBy==='score'?'down':'sort');
  $('sortDate').innerHTML = 'Date'+icon(sortBy==='date'?'down':'sort');
  for (const key of ['date','score']) {
    $('sort'+nice(key)).classList.toggle('asc',sortBy===key&&!descending);
  }
  const start = page*pageSize;
  $('stories').replaceChildren();
  for (const item of filtered.slice(start,start+pageSize)) {
    const b = document.createElement('button');
    b.className = 'table-row story';
    b.innerHTML = `<span class="date">${stamp(item.date)}</span><span class="headline"></span>
      <span class="topic">${item.topic}</span>${tag(item.label)}<span class="score">${pct(item.score)}</span>${icon('right')}`;
    b.querySelector('.headline').textContent = item.title;
    b.onclick = () => {
      explain($('detailBody'),item);
      $('detail').showModal();
    };
    $('stories').append(b);
  }
  if (!filtered.length) $('stories').append(element('p','No matching headlines. Adjust a filter or try a different search.','empty'));
  const total = Math.ceil(filtered.length/pageSize);
  $('prev').disabled = page===0;
  $('next').disabled = page+1>=total;
  $('page').textContent = total ? `${page+1} / ${total}` : '0 / 0';
  $('pageInfo').textContent = filtered.length > 1 ? `${start+1}–${Math.min(start+pageSize,filtered.length)} of ${headlineCount(filtered.length)}` : headlineCount(filtered.length);
}
$('search').oninput = () => applyList();
$('sentiment').onchange = () => applyList();
$('review').onclick = () => {reviewOnly=!reviewOnly; applyList()};
$('close').onclick = () => $('detail').close();
for (const key of ['date','score']) {
  $('sort'+nice(key)).onclick = () => {
    descending = sortBy===key ? !descending : true;
    sortBy = key;
    page = 0;
    drawRows();
  };
}
function changePage(delta) {
  page+=delta;
  drawRows();
  $('explorer').scrollIntoView({block:'start'});
}
$('prev').onclick = () => changePage(-1);
$('next').onclick = () => changePage(1);

function explain(el,item) {
  el.replaceChildren();
  const status = document.createElement('div');
  status.className = 'row';
  status.innerHTML = tag(item.label) + (item.review?'<span class="reviewLabel">Needs review</span>':'');
  el.append(status,element('h3',item.title));
  if (item.url) {
    const a = element('a', 'Wikinews · ' + stamp(item.date) + ' ↗');
    a.href = item.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    el.append(a);
  }
  if (item.score==null) {
    el.append(element('p','No informative terms in the model vocabulary. Try a more specific English business headline.'));
    return;
  }
  const bars = element('div','','class-scores');
  MODEL.labels.forEach((k,i)=>{
    const line = element('div','','class-line');
    line.innerHTML = `<span>${nice(k)}</span><span class="rail"><i style="width:${100*item.scores[i]}%;background:${colors[k]}"></i></span><b>${pct(item.scores[i])}</b>`;
    bars.append(line);
  });
  el.append(bars,element('h4','What influenced the label?'));
  const terms = element('div','','terms');
  item.evidence.slice(0,5).forEach(e=>{
    const value = (e.value>=0?'+':'') + e.value.toFixed(2);
    terms.append(element('span', e.term.replace(/\bnum\b/g,'[number]')+'  '+value, e.value>=0?'favor':'oppose'));
  });
  el.append(terms,element('p',`Positive values favor ${item.label} over ${item.second}. Negative values favor ${item.second}. These are the strongest effects before scores are converted to percentages. Scores are not calibrated probabilities.`));
}

let batch = [];
const samples = ['Quarterly profit rose by 18 percent as sales gained momentum',
  'The board will meet on Friday','The company reported an operating loss after sales declined'];

function blankBatch(note='') {
  batch=[];
  $('message').textContent=note;
  $('message').hidden=!note;
  $('batchCount').textContent='0';
  $('labDetail').replaceChildren(element('p','Analyze a headline to see its scores and the words that contributed to the result.','empty'));
  $('batchList').replaceChildren();
  $('batchExport').disabled=true;
}

function analyze() {
  const lines = $('input').value.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
  if (!lines.length) return blankBatch('Enter at least one headline.');
  if (lines.length>100 || lines.some(t=>t.length>500)) return blankBatch('Use at most 100 headlines with up to 500 characters each.');
  blankBatch();
  batch = lines.map(title=>({title,...engine.predict(title)}));
  $('batchCount').textContent = batch.length;
  $('batchExport').disabled = false;
  function choose(i) {
    explain($('labDetail'),batch[i]);
    [...$('batchList').children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  }
  batch.forEach((r,i)=>{
    const b=element('button','','batch-row');
    b.innerHTML = `<span class="headline"></span>${tag(r.label)}<span>${pct(r.score)}</span>${icon('right')}`;
    b.firstElementChild.textContent=r.title;
    b.onclick=()=>{choose(i);if(window.innerWidth<851) $('labDetail').scrollIntoView({block:'start'})};
    $('batchList').append(b);
  });
  choose(0);
}
$('example').onclick = () => {$('input').value=samples.join('\n'); analyze()};
$('clearInput').onclick = () => {$('input').value=''; blankBatch(); $('input').focus()};
$('input').oninput = () => blankBatch();
$('analyze').onclick = analyze;
$('batchExport').onclick = () => exportList(batch,'tonewire-analysis.csv');

function drawReport() {
  const {stats} = MODEL;
  const {matrix} = stats.model;
  $('sample').textContent = `Of ${stats.raw.toLocaleString('en-US')} sentences, ${stats.rows.toLocaleString('en-US')} remained after deduplication and removal of conflicting labels. Templates differing only by numbers stayed in the same fold. The browser model was refit on all retained sentences.`;
  for(const [key,name] of [['model','TF-IDF + logistic regression'],['rules','Keyword rules'],['majority','Majority class']]){
    const s=stats[key];
    const row=element('div','','result-row');
    row.innerHTML=`<div class="row"><b>${name}</b><strong>${s.macroF1.toFixed(3)}</strong></div><span class="rail"><i style="width:${100*s.macroF1}%"></i></span><div class="row"><span>${pct(s.accuracy)} accuracy</span><span>Macro F1</span></div>`;
    $('compareModels').append(row);
  }
  const headers = MODEL.labels.map(k=>'<span>'+nice(k)+'</span>').join('');
  $('matrix').innerHTML='<span>Label ↓</span>'+headers;
  $('perClass').innerHTML='<h2>Performance by class</h2><div class="per"><span>Class</span><span>Precision</span><span>Recall</span><span>F1</span></div>';
  matrix.forEach((row,i)=>{
    const actual = MODEL.labels[i], support = row.reduce((a,b)=>a+b,0);
    $('matrix').append(element('span',nice(actual)));
    row.forEach((v,j)=>{
      const b=element('button',v.toLocaleString('en-US'));
      b.style.setProperty('--opacity',String(.05+.45*Math.sqrt(v/support)));
      b.setAttribute('aria-label',`${actual} predicted ${MODEL.labels[j]}, ${v} sentences`);
      b.onclick=()=>{
        $('matrixNote').textContent=`${v} of ${support} human-labeled ${actual} sentences were predicted ${MODEL.labels[j]} (${pct(v,support)}).`;
        $('matrix').querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el===b));
      };
      $('matrix').append(b);
    });
    const p=row[i]/matrix.reduce((sum,r)=>sum+r[i],0), r=row[i]/support;
    const result=element('div','','per');
    result.innerHTML=`${tag(actual)}<span>${pct(p)}</span><span>${pct(r)}</span><b>${(2*p*r/(p+r)).toFixed(3)}</b>`;
    $('perClass').append(result);
  });
  $('matrix').querySelectorAll('button')[7].click();
}

function route() {
  const hash = ['#lab','#report'].includes(location.hash) ? location.hash : '#overview';
  if ($('detail').open) $('detail').close();
  document.querySelectorAll('nav a').forEach(a=>{
    const active = a.hash===hash;
    $(a.hash.slice(1)).hidden = !active;
    if(active) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  if(hash==='#overview') drawTrend();
  window.scrollTo(0,0);
}
$('input').value=samples.join('\n');
analyze();
drawReport();
refresh();
route();
window.addEventListener('hashchange',route);
const resizePlot = () => { if (!$('overview').hidden) drawTrend(); };
if (window.ResizeObserver) new ResizeObserver(resizePlot).observe($('plot'));
else window.addEventListener('resize',resizePlot);

// Leave the static example visible when startup fails or scripts are blocked.
document.getElementById('startup').remove();
