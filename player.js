'use strict';
// Sample cards grouped by task; one shared <audio>; waveform canvases from precomputed peaks.
const $ = q => document.querySelector(q), $$ = q => Array.from(document.querySelectorAll(q));
const icon = n => '<svg aria-hidden="true"><use href="#'+n+'"/></svg>';
const esc = t => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clock = t => Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const SYS = {ft:'Proposed-FT',pre:'Proposed',imm:'ImmersiveTTS',vl:'VoiceLDM-M',vs:'VoiceLDM-S',vd:'VoiceDiT',gt:'Ground truth'};
const STEM = {mix:'Full scene',speech:'Speech',env:'Environment'};
const TASKS = {scene:[...DEMO.sets.mos,...DEMO.sets.ac], clean:[...DEMO.sets.lt,...DEMO.sets.ls], consistency:DEMO.sets.stable};
const audio = $('#audio');
let active = null, frame = 0;
const source = key => { const e = document.getElementById('wav-'+key); return e ? 'data:audio/wav;base64,'+e.textContent : 'audio/'+key+'.wav'; };

function playerHTML(track, stem, label) {
  const key = track.audio[stem] || track.audio.mix, dur = DEMO.clips[key].dur;
  const range = track.on == null ? '' : ' data-from="'+track.on+'" data-to="'+track.off+'"';
  return '<div class="player" data-file="'+key+'" data-label="'+esc(label)+'"'+range+'>'+
    '<button class="play" aria-label="Play '+esc(label)+'">'+icon('play')+'</button>'+
    '<div class="timeline" role="slider" tabindex="0" aria-label="Seek '+esc(label)+'" aria-valuemin="0" aria-valuemax="'+dur+'" aria-valuenow="0"><canvas></canvas></div>'+
    '<span class="clock">'+clock(Math.round(dur))+'</span></div>';
}
function card(task, x, n) {
  const stems = task==='consistency' ? ['mix','env'] : x.tracks.some(t=>t.audio.speech) ? ['mix','speech','env'] : null;
  const tag = task==='clean' ? (x.split==='test-clean' ? 'LibriTTS test-clean' : 'LibriSpeech test-other') : task==='scene' ? 'AC-filtered' : 'VoiceDiT demo caption';
  const head = '<div class="cardhead"><span class="tag">'+tag+'</span>'+
    '<dl class="inputs"><div><dt>Scene description</dt><dd>'+esc(x.scene)+'</dd></div><div><dt>Speech content</dt><dd>“'+esc(x.text.replace(/^"|"$/g,''))+'”</dd></div></dl>'+
    (stems ? '<div class="segment" role="group" aria-label="Track">'+stems.map(s=>'<button data-stem="'+s+'" aria-pressed="'+(s==='mix')+'">'+STEM[s]+'</button>').join('')+'</div>'+
      (task==='scene' ? '<span class="note">Speech / Environment: proposed models only (decoded streams)</span>' : '') : '')+'</div>';
  return '<div class="card" data-task="'+task+'" data-n="'+n+'">'+head+'<div class="rows">'+rows(task,x,'mix')+'</div></div>';
}
function rows(task, x, stem) {
  return x.tracks.map(t => {
    const has = !!t.audio[stem];
    return '<div class="row'+(['ft','pre'].includes(t.model)?' ours':'')+'"><div class="name">'+SYS[t.model]+(stem!=='mix'&&!has?'<small>full scene</small>':'')+'</div>'+
      playerHTML(t, has ? stem : 'mix', SYS[t.model]+', '+STEM[has?stem:'mix'])+'</div>';
  }).join('');
}
function draw(p) {
  if (!p || !p.isConnected) return;
  const c = p.querySelector('canvas'), ctx = c.getContext('2d'), w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio||1, 3);
  if (c.width !== Math.round(w*dpr) || c.height !== Math.round(h*dpr)) { c.width = Math.round(w*dpr); c.height = Math.round(h*dpr); }
  ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,w,h);
  const clip = DEMO.clips[p.dataset.file], t = p===active ? audio.currentTime||0 : 0, pos = Math.min(w, w*t/clip.dur);
  const ours = !!p.closest('.ours'), played = '#c9592f', idle = ours ? '#2f7d6d' : '#94a7a1';
  if ('from' in p.dataset) { ctx.fillStyle = '#dcebe3'; ctx.fillRect(w*p.dataset.from/clip.dur, 0, w*(p.dataset.to-p.dataset.from)/clip.dur, h); }
  const n = Math.max(1, Math.min(clip.peaks.length, Math.round(w/3.5)));
  for (let i = 0; i < n; i++) {
    let v = 0; for (let j = Math.floor(i*clip.peaks.length/n); j < Math.floor((i+1)*clip.peaks.length/n); j++) v = Math.max(v, clip.peaks[j]);
    const bar = Math.max(2, v*(h-4)/100), x = (i+.5)*w/n;
    ctx.fillStyle = x < pos ? played : idle; ctx.fillRect(x-1, (h-bar)/2, 2, bar);
  }
  if (t > 0) { ctx.fillStyle = played; ctx.fillRect(pos-1, 0, 2, h); }
  p.querySelector('.clock').textContent = clock(t > 0 ? t : Math.round(clip.dur));
  p.querySelector('.timeline').setAttribute('aria-valuenow', Math.min(clip.dur,t).toFixed(2));
}
const resize = new ResizeObserver(es => es.forEach(e => draw(e.target.closest('.player'))));
const observe = root => root.querySelectorAll('canvas').forEach(c => { resize.observe(c); draw(c.closest('.player')); });
function buttons() {
  for (const p of $$('.player')) {
    const on = p===active && !audio.paused, b = p.querySelector('.play');
    b.classList.toggle('playing', on); b.innerHTML = icon(on?'pause':'play');
    b.setAttribute('aria-label', (on?'Pause ':'Play ')+p.dataset.label);
  }
}
function tick() { draw(active); if (!audio.paused) frame = requestAnimationFrame(tick); }
function stop() { const prev = active; active = null; cancelAnimationFrame(frame); audio.pause(); draw(prev); buttons(); }
function load(p, start=0, play=true) {
  const prev = active; active = p;
  if (p.dataset.file !== audio.dataset.file || audio.ended) { audio.pause(); audio.src = source(p.dataset.file); audio.dataset.file = p.dataset.file; audio.load(); }
  draw(prev);
  audio.currentTime = Math.max(0, Math.min(start, DEMO.clips[p.dataset.file].dur-.01));
  if (play) audio.play().catch(e => { if (e.name !== 'AbortError') stop(); });
  draw(p); buttons();
}
audio.addEventListener('playing', () => { cancelAnimationFrame(frame); tick(); buttons(); });
audio.addEventListener('pause', () => { cancelAnimationFrame(frame); draw(active); buttons(); });
audio.addEventListener('ended', stop);
audio.addEventListener('seeked', () => draw(active));

document.addEventListener('click', e => {
  const line = e.target.closest('.timeline');
  if (line) { const b = line.getBoundingClientRect(), p = line.parentNode;
    load(p, (e.clientX-b.left)/b.width*DEMO.clips[p.dataset.file].dur, active===p && !audio.paused); return; }
  const btn = e.target.closest('button'); if (!btn) return;
  if (btn.classList.contains('play')) { const p = btn.closest('.player');
    if (p !== active) load(p); else if (audio.paused) audio.play().catch(()=>{}); else audio.pause(); buttons(); return; }
  if (btn.dataset.stem) {
    const c = btn.closest('.card'), x = TASKS[c.dataset.task][c.dataset.n], stem = btn.dataset.stem;
    c.querySelectorAll('[data-stem]').forEach(b => b.setAttribute('aria-pressed', b===btn));
    let resume = null;
    if (active && c.contains(active)) { resume = {i: Array.from(c.querySelectorAll('.player')).indexOf(active), t: audio.currentTime, play: !audio.paused}; stop(); }
    const box = c.querySelector('.rows'); box.querySelectorAll('canvas').forEach(cv => resize.unobserve(cv));
    box.innerHTML = rows(c.dataset.task, x, stem); observe(box);
    if (resume) load(box.querySelectorAll('.player')[resume.i], resume.t, resume.play);
  }
});
document.addEventListener('keydown', e => {
  const line = e.target.closest && e.target.closest('.timeline'); if (!line) return;
  const p = line.parentNode, t = active===p ? audio.currentTime : 0;
  const k = {ArrowLeft:t-1, ArrowRight:t+1, Home:0}[e.key];
  if (k != null) { e.preventDefault(); load(p, k, active===p && !audio.paused); }
  else if (e.key===' ' || e.key==='Enter') { e.preventDefault(); p.querySelector('.play').click(); }
});
for (const [task, items] of Object.entries(TASKS)) {
  const root = $('.samples[data-task="'+task+'"]');
  root.innerHTML = items.map((x,i) => card(task,x,i)).join(''); observe(root);
}
