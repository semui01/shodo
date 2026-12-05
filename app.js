/* app.js: Shodo Studio.
   Loads stroke data, asks Claude for a design (inside claude.ai through the page's own Claude access,
   elsewhere through the Claude API with the visitor's key), paints it with ink.js, and can send the
   sketch to an image model (Gemini) for a painted version. */
{
'use strict';
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('shodo.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('shodo.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
const DEFAULTS = { anthropicKey: '', model: 'claude-opus-5-5', effort: 'high', geminiKey: '', imageModel: 'gemini-3-pro-image-preview' };
const settings = Object.assign({}, DEFAULTS, store.get('settings', {}));
const EXAMPLES = window.SHODO_EXAMPLES || [];
const S = { ch: '舞', script: 'cn', glyph: null, design: null, seed: 5, paper: 'rice', weight: 1, seal: '', refs: [], ideas: {}, ctl: null, painted: null, source: 'example' };
const inClaude = !!(window.claude && typeof window.claude.use === 'function');

/* ---------- stroke data ---------- */
const shards = {};
function shard(src, key) {
  const url = `data/${src}-${key}.json`;
  if (!shards[url]) shards[url] = fetch(url).then(r => (r.ok ? r.json() : [])).then(rows => new Map(rows.filter(r => r && r.c).map(r => [r.c, r]))).catch(() => new Map());
  return shards[url];
}
async function loadGlyph(ch, script) {
  const key = (ch.codePointAt(0) >> 10).toString(16).padStart(2, '0');
  for (const src of script === 'jp' ? ['jp', 'cn'] : ['cn', 'jp']) {
    const rec = (await shard(src, key)).get(ch);
    if (rec) {
      const strokes = rec.s.map(f => { const P = []; for (let i = 0; i + 1 < f.length; i += 2) P.push([Math.round(500 + (f[i] - 500) * 0.86), Math.round(500 + (f[i + 1] - 500) * 0.86)]); return P; });
      return { ch, src, rad: rec.r || [], strokes };
    }
  }
  return null;
}
const bbox = strokes => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const P of strokes) for (const [x, y] of P) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d].map(Math.round); };

/* ---------- design: tolerant parsing and strict cleaning of Claude's answer ---------- */
const ENDS = ['taper', 'press', 'hook', 'round', 'line', 'na', 'dot', 'rise'];
const COLORS = ['ink', 'red', 'gray', 'white'];
const PATH_OK = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\-\s]{1,8000}$/;
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
function pts(v, max) {
  if (!Array.isArray(v)) return null;
  const P = [];
  if (Array.isArray(v[0])) for (const p of v) P.push([num(p && p[0], -200, 1200, NaN), num(p && p[1], -200, 1200, NaN)]);
  else for (let i = 0; i + 1 < v.length; i += 2) P.push([num(v[i], -200, 1200, NaN), num(v[i + 1], -200, 1200, NaN)]);
  const out = P.filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1])).slice(0, max || 80);
  return out.length ? out : null;
}
function parseJSON(text) {
  let s = String(text || '').trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) s = fence[1];
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw { code: 'invalid_json' };
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { throw { code: 'invalid_json' }; }
}
function clean(raw, n) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const out = { meaning: str(d.meaning, 60), idea: str(d.idea, 400), caption: str(d.caption, 160), paint_prompt: str(d.paint_prompt, 2000), seal: Array.from(str(d.seal, 16).replace(/\s/g, '')).slice(0, 4).join(''), strokes: [], art: [] };
  if (Array.isArray(d.sealAt)) out.sealAt = [num(d.sealAt[0], 60, 940, 905), num(d.sealAt[1], 60, 940, 905)];
  if (d.weight != null) out.weight = num(d.weight, 0.4, 1.6, 1);
  for (const s of (Array.isArray(d.strokes) ? d.strokes : []).slice(0, 80)) {
    if (!s || typeof s !== 'object') continue;
    const i = Math.round(num(s.i, -1, n - 1, -1));
    if (i < 0) continue;
    const op = { i };
    if (s.do === 'hide') op.do = 'hide';
    else if (s.do === 'reshape') { const P = pts(s.pts); if (P && P.length > 1) { op.do = 'reshape'; op.pts = P; } }
    if (s.w != null) op.w = num(s.w, 0.3, 2.5, 1);
    if (s.ink != null) op.ink = num(s.ink, 0.1, 1, 1);
    if (COLORS.includes(s.color)) op.color = s.color;
    if (ENDS.includes(s.end)) op.end = s.end;
    out.strokes.push(op);
  }
  for (const a of (Array.isArray(d.art) ? d.art : []).slice(0, 150)) {
    if (!a || typeof a !== 'object') continue;
    const it = { t: a.t };
    if (a.ink != null) it.ink = num(a.ink, 0.03, 1, 1);
    if (COLORS.includes(a.color)) it.color = a.color;
    if (a.z === 'back' || a.z === 'front') it.z = a.z;
    if (a.t === 'brush' || a.t === 'line') {
      const P = pts(a.pts); if (!P) continue;
      it.pts = P; it.w = num(a.w, 0.8, 140, a.t === 'line' ? 4 : 24);
      if (ENDS.includes(a.end)) it.end = a.end;
    } else if (a.t === 'shape' || a.t === 'wash') {
      if (typeof a.d === 'string' && PATH_OK.test(a.d)) it.d = a.d;
      else { const P = pts(a.pts, 120); if (!P || P.length < 3) continue; it.pts = P; }
      if (a.sharp === true) it.sharp = true;
      if (a.t === 'wash') it.blur = num(a.blur, 0, 60, 10);
    } else if (a.t === 'dot') {
      it.x = num(a.x, -100, 1100, NaN); it.y = num(a.y, -100, 1100, NaN); it.r = num(a.r, 0.5, 200, 8);
      if (!Number.isFinite(it.x) || !Number.isFinite(it.y)) continue;
    } else if (a.t === 'motif' && Ink.MOTIFS.includes(a.name)) {
      Object.assign(it, { name: a.name, x: num(a.x, -100, 1100, 500), y: num(a.y, -100, 1100, 500), s: num(a.s, 10, 900, 100), r: num(a.r, -360, 360, 0), flip: a.flip === true });
    } else continue;
    out.art.push(it);
  }
  return out;
}

/* ---------- the prompt ---------- */
const FORMAT_EXAMPLE = JSON.stringify((({ paint_prompt, ...rest }) => rest)((EXAMPLES.find(e => e.ch === '笑') || EXAMPLES[0] || { design: {} }).design));
function buildPrompt(mode, extra) {
  const g = S.glyph, ch = g.ch, box = bbox(g.strokes);
  const lines = g.strokes.map((P, i) => `${i}  ${Ink.describe(P)}: ${P.map(p => p[0] + ',' + p[1]).join(' ')}`);
  const task = mode === 'revise'
    ? `REVISE the current design below. The user asks: "${extra.note}". Keep what already works and change only what the request needs.\nCURRENT DESIGN:\n${JSON.stringify(extra.design)}`
    : `DESIGN one new piece for ${ch}.` + (extra.hint ? ` The user's direction: "${extra.hint}".` : '') +
      (extra.avoid && extra.avoid.length ? `\nIdeas already tried for this character; find a different one:\n- ${extra.avoid.join('\n- ')}` : '');
  return [
    "You are a master of 字画 / 文字絵 (moji-e): calligraphy in which a character's own brush strokes become a picture of what it means, while the character stays readable at a glance.",
    '',
    `CHARACTER: ${ch} (${S.script === 'jp' ? 'Japanese' : 'Chinese'} stroke forms)`,
    `CANVAS: 1000 x 1000 units, origin top-left, x to the right, y DOWN. The character's strokes span x ${box[0]}-${box[2]}, y ${box[1]}-${box[3]}; the paper outside that is free for scenery.`,
    '',
    'STROKES in writing order. Each line: index, kind, then the centre-line points (x,y) the brush follows from start to end:',
    ...lines,
    g.rad.length ? `Strokes of the radical: ${g.rad.join(', ')}.` : null,
    '',
    'IMAGES: image 1 shows the character with each stroke index at its starting point, on a 100-unit grid.' + (S.refs.length ? ` Images 2-${S.refs.length + 1} are the user's style references: follow their spirit, not their content.` : ''),
    '',
    "WHAT THE BEST PIECES DO (from the user's reference collection):",
    '- 舞 dance: the first stroke becomes a tiny ballerina with arms raised; the long final vertical becomes her leg ending in a pointe shoe. Everything else stays calligraphy.',
    '- 骂 scold: the two 口 become glaring eyes under slanted brows; the bottom of 马 sags into a scowl.',
    '- 武 martial: the strokes become a kung-fu fighter in a deep stance; the long hook is the extended leg, the dot a topknot.',
    '- 仙 immortal: the person radical becomes a robed immortal with flowing sleeves on auspicious clouds, a crane flying past.',
    '- 怨 resentment: heavy, blunt strokes; the 心 underneath doubles as a face.',
    '- A small character perched on a long ruled line, with wide empty paper around it.',
    'They share one clear idea tied to the meaning or a pun on the shape. Only one to four strokes change, and a changed stroke keeps the position and direction of the stroke it replaces, so the skeleton still reads. Everything else is confident brush calligraphy.',
    '',
    task,
    '',
    'TOOLS (all coordinates in canvas units):',
    '"strokes": edits to the character\'s own strokes; list only the strokes you change.',
    '  {"i": 3, "do": "hide"} removes a stroke (redraw it as art in the same place).',
    '  {"i": 7, "do": "reshape", "pts": [[x,y],...]} same brush, new path: bend a stroke into a tail, stretch it into a leg.',
    '  Any edit may add "w" (width factor 0.4-2), "ink" (0.3-1), "color": "red", "end".',
    '"art": new elements, painted in order. Each has "t":',
    '  "brush": {"pts": [[x,y],...], "w": 6-90, "end": "taper"|"press"|"hook"|"round"} an expressive brush stroke along 2-14 points (curves need several points). taper ends in a point, press in a blunt blob.',
    '  "line": {"pts": [...], "w": 1.5-10} a fine ink line for faces, fingers, feathers, outlines.',
    '  "shape": {"pts": [...] or "d": "absolute SVG path using M L C Q Z", "color": "ink"|"red"|"gray"|"white"} a solid filled shape (points are joined by a smooth closed curve): hair, silhouettes, shoes, eyes. "white" paints paper over ink.',
    '  "wash": {"pts" or "d", "ink": 0.06-0.35, "blur": 4-40} soft ink wash for mist, clouds, shadow, water. With "color": "white" it veils strokes like mist.',
    '  "dot": {"x", "y", "r"} an ink dot: eyes, seeds, raindrops.',
    `  "motif": {"name", "x", "y", "s": size 30-600, "r": degrees, "flip": true|false} a ready-made ink-painting element centred on x,y. Names: ${Ink.MOTIFS.join(', ')}.`,
    '  Any art item may have "ink" (0.05-1), "color", and "z": "back" to paint it under the character.',
    '"weight": optional factor 0.5-1.4 for all character strokes (thinner strokes leave room for detail).',
    '"seal": 1-2 characters for the red name seal; "sealAt": [x, y] in a quiet corner clear of every stroke.',
    '',
    'RULES: The character must stay instantly legible: keep at least two thirds of its strokes. Draw figures with few, confident strokes, like sumi-e: a head is a small dot or shape, limbs are tapered brush strokes, robes are long sweeps. Use the stroke coordinates above so new elements join exactly where the strokes they continue begin or end. No letters or text in the art. Keep everything inside 20-980.',
    '',
    'FORMAT EXAMPLE (for 笑, a different character; its strokes 2 and 5 are the dots under the bamboo, 7 is the crossbar):',
    FORMAT_EXAMPLE,
    '',
    `Reply with only one JSON object and no prose: {"meaning": "1-4 English words", "idea": "one sentence: which strokes become what", "weight": 1, "strokes": [...], "art": [...], "seal": "${ch}", "sealAt": [x, y], "caption": "a short poetic line in English", "paint_prompt": "60-120 words for an image model that will repaint this sketch as a finished ink painting: name the character and its meaning, say exactly which strokes became what, the paper and the palette, and that the character must stay legible"}`
  ].filter(l => l !== null).join('\n');
}

/* ---------- images ---------- */
const toBlob = (canvas, type, q) => new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('canvas'))), type, q));
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
async function shrink(file, max) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return toBlob(c, 'image/jpeg', 0.9);
}
async function guideImage() {
  const c = document.createElement('canvas'); c.width = c.height = 768;
  Ink.guide(c, S.glyph);
  return toBlob(c, 'image/png');
}

/* ---------- asking Claude ---------- */
let samplePromise = null, sdkPromise = null;
const claudeSample = () => samplePromise || (samplePromise = inClaude ? Promise.resolve(window.claude.use('sample')).catch(() => null) : Promise.resolve(null));
const loadSDK = () => sdkPromise || (sdkPromise = import('./vendor/anthropic-sdk.js').then(m => m.default));

async function askClaude(prompt, images, onProgress, signal) {
  const sample = await claudeSample();
  if (sample) {
    const caps = await sample.limits().catch(() => null);
    const max = caps && caps.images ? caps.images.maxCount : 0;
    const opts = { modelTier: 'complex', signal, cache: false, onText: ({ text }) => onProgress('text', text) };
    if (max) opts.images = images.slice(0, max);
    return sample.json(prompt, opts);
  }
  if (inClaude) throw { code: 'not_granted' }; // claude.ai pages cannot reach the API directly
  if (!settings.anthropicKey) throw { code: 'no_key' };
  const Anthropic = await loadSDK();
  const client = new Anthropic({ apiKey: settings.anthropicKey, dangerouslyAllowBrowser: true });
  const content = [];
  for (const blob of images) content.push({ type: 'image', source: { type: 'base64', media_type: blob.type, data: await b64(blob) } });
  content.push({ type: 'text', text: prompt });
  const body = {
    model: settings.model || DEFAULTS.model, max_tokens: 64000,
    thinking: { type: 'adaptive', display: 'summarized' },
    output_config: { effort: settings.effort || 'high' },
    messages: [{ role: 'user', content }]
  };
  const run = async extra => {
    const stream = client.beta.messages.stream(Object.assign({}, body, extra), { signal });
    stream.on('thinking', (delta, snap) => onProgress('thinking', snap));
    stream.on('text', (delta, snap) => onProgress('text', snap));
    return stream.finalMessage();
  };
  let msg;
  try {
    // if Claude declines, the API retries on a fallback model inside the same call
    msg = await run({ betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (e) {
    if (!(e instanceof Anthropic.BadRequestError)) throw e;
    msg = await run({}); // a model that does not take fallbacks: ask once without them
  }
  if (msg.stop_reason === 'refusal') throw { code: 'refused' };
  return parseJSON(msg.content.filter(b => b.type === 'text').map(b => b.text).join(''));
}
async function explain(e) {
  const code = e && e.code;
  if (code === 'no_key') return 'Add a Claude API key in Settings to design new characters. The examples work without one.';
  if (code === 'cancelled') return 'Stopped.';
  if (code === 'invalid_json') return "Claude's answer wasn't a usable design. Try again.";
  if (code === 'refused') return 'Claude declined this one. Try another character or direction.';
  if (code === 'rate_limited') return 'Too many requests right now. Wait a minute, then try again.';
  if (code === 'not_granted' || code === 'sampling_disabled') return 'Claude is not allowed for this page here.';
  if (code === 'session_expired') return 'Sign in to Claude again, then retry.';
  if (code === 'image_rejected') return 'One of the reference images was rejected. Remove it and retry.';
  if (sdkPromise) {
    const A = await sdkPromise.catch(() => null);
    if (A) {
      if (e instanceof A.APIUserAbortError) return 'Stopped.';
      if (e instanceof A.AuthenticationError) return 'That Claude API key was rejected. Check it in Settings.';
      if (e instanceof A.PermissionDeniedError) return 'This API key cannot use that model. Pick another in Settings.';
      if (e instanceof A.NotFoundError) return 'Model not found. Check the model name in Settings.';
      if (e instanceof A.RateLimitError) return 'Rate limited by the Claude API. Wait a minute, then try again.';
      if (e instanceof A.APIConnectionError) return 'Could not reach the Claude API. Check your connection.';
      if (e instanceof A.APIError) return `Claude API error ${e.status || ''}: ${String(e.message).slice(0, 160)}`;
    }
  }
  return 'Something went wrong. Try again.';
}

/* ---------- painting and panels ---------- */
const art = $('art');
const sealFont = () => (S.script === 'jp' ? '"Noto Serif JP", serif' : '"Noto Serif SC", serif');
async function paint() {
  if (!S.glyph) return;
  const design = Object.assign({}, S.design || {}, S.seal ? { seal: S.seal } : {});
  if (design.seal) { try { await document.fonts.load(`900 40px ${sealFont()}`, design.seal); } catch (e) { /* fallback font */ } }
  try { Ink.render(art, S.glyph, design, { paper: S.paper, weight: S.weight, seed: S.seed, sealFont: sealFont() }); }
  catch (e) { status('This design could not be painted. Try another idea.', 'err'); }
  art.setAttribute('aria-label', `Brush-ink artwork of ${S.ch}${S.design && S.design.meaning ? ', ' + S.design.meaning : ''}`);
}
function concept() {
  const d = S.design || {};
  $('mChar').textContent = S.ch;
  $('mWord').textContent = d.meaning || '';
  $('idea').textContent = d.idea || (S.glyph ? 'Plain calligraphy. Press Design with Claude to turn its strokes into a picture.' : '');
  $('caption').textContent = d.caption || '';
  const ops = {};
  ((S.design && S.design.strokes) || []).forEach(o => { ops[o.i] = o; });
  const list = $('chips');
  list.textContent = '';
  (S.glyph ? S.glyph.strokes : []).forEach((P, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), op = ops[i] || {};
    b.type = 'button';
    b.textContent = `${i + 1} ${Ink.describe(P)}`;
    if (op.do) b.className = op.do;
    b.setAttribute('aria-pressed', op.do === 'hide' ? 'true' : 'false');
    b.title = op.do === 'hide' ? 'Hidden: click to show' : op.do === 'reshape' ? 'Reshaped by Claude: click to hide' : 'Click to hide';
    b.addEventListener('click', () => toggleStroke(i));
    li.appendChild(b); list.appendChild(li);
  });
}
function toggleStroke(i) {
  if (!S.design) S.design = { strokes: [], art: [] };
  const list = S.design.strokes || (S.design.strokes = []), k = list.findIndex(o => o.i === i);
  if (k >= 0 && list[k].do === 'hide') list.splice(k, 1);
  else if (k >= 0) list[k] = { i, do: 'hide' };
  else list.push({ i, do: 'hide' });
  paint(); concept();
}
let timer = null;
function status(msg, kind) {
  const el = $('status');
  el.classList.toggle('on', !!msg);
  el.classList.toggle('err', kind === 'err');
  $('statusMsg').textContent = msg || '';
}
function busy(on, label) {
  const b = $('busy'), t0 = Date.now();
  clearInterval(timer);
  $('stop').hidden = !on;
  ['go', 'revise', 'another', 'paint'].forEach(id => { $(id).disabled = on; });
  $('sheet').classList.toggle('fade', on);
  b.classList.toggle('on', on);
  if (on) {
    const tick = () => { b.textContent = `${label} ${Math.round((Date.now() - t0) / 1000)} s${S.thought ? ' · ' + S.thought : ''}`; };
    S.thought = ''; tick(); timer = setInterval(tick, 1000);
  }
}
function progress(kind, text) {
  if (kind === 'thinking') { const t = String(text).replace(/\s+/g, ' ').trim(); S.thought = t.length > 110 ? '…' + t.slice(-110) : t; }
  else { const m = String(text).match(/"idea"\s*:\s*"([^"]{8,})/); S.thought = m ? m[1].slice(0, 110) : `drawing (${String(text).length} characters received)`; }
}

/* ---------- character selection ---------- */
async function setCharacter(ch, script, design, extra) {
  const glyph = await loadGlyph(ch, script);
  if (!glyph) {
    const hint = location.protocol === 'file:' ? ' Serve the folder over http (see README) so the stroke data can load.' : '';
    status(`No stroke data for ${ch}. Try another character.${hint}`, 'err');
    return false;
  }
  Object.assign(S, { ch, script, glyph, design: design || null, seed: (extra && extra.seed) || 5, painted: null, source: (extra && extra.source) || 'plain' });
  if (extra && extra.paper) { S.paper = extra.paper; $('paper').value = extra.paper; }
  $('ch').value = ch;
  document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.script === script)));
  $('paintedWrap').hidden = true;
  await paint(); concept();
  return true;
}
const firstChar = v => (Array.from(String(v || '').trim())[0] || '');
const isHan = ch => /[⺀-⿟々〇〡-〩぀-ヿ㐀-䶿一-鿿豈-﫿]|[\uD840-\uD87F][\uDC00-\uDFFF]/.test(ch);

async function design(mode) {
  const ch = firstChar($('ch').value);
  if (!ch || !isHan(ch)) { status('Type one kanji, hanzi or kana character.', 'err'); $('ch').focus(); return; }
  if (!S.glyph || S.glyph.ch !== ch) {
    if (!(await setCharacter(ch, S.script, null))) return;
  }
  if (mode === 'revise' && !S.design) mode = 'new';
  const note = $('note').value.trim();
  if (mode === 'revise' && !note) { status('Write what to change first, e.g. "add a moon".', 'err'); $('note').focus(); return; }
  const avoid = (S.ideas[S.ch] || []).slice(-4);
  if (mode === 'another' && S.design && S.design.idea && !avoid.includes(S.design.idea)) avoid.push(S.design.idea);
  const prompt = buildPrompt(mode === 'revise' ? 'revise' : 'new', { hint: $('hint').value.trim().slice(0, 300), note: note.slice(0, 300), design: S.design, avoid: mode === 'another' ? avoid : [] });
  const ctl = S.ctl = new AbortController(), t0 = Date.now();
  status(inClaude ? 'Asking Claude. The first request asks you to allow it.' : 'Asking Claude…');
  busy(true, mode === 'revise' ? 'Revising' : 'Designing');
  try {
    const images = [await guideImage(), ...S.refs];
    const raw = await askClaude(prompt, images, progress, ctl.signal);
    const d = clean(raw, S.glyph.strokes.length);
    if (!d.strokes.length && !d.art.length) throw { code: 'invalid_json' };
    S.design = d; S.seed = 1 + Math.floor(Math.random() * 9999); S.source = 'claude'; S.painted = null;
    (S.ideas[S.ch] = S.ideas[S.ch] || []).push(d.idea);
    $('paintedWrap').hidden = true;
    await paint(); concept(); remember();
    if (mode === 'revise') $('note').value = '';
    status(`Designed in ${Math.round((Date.now() - t0) / 1000)} s. Click strokes to tweak it, or ask for a change.`);
  } catch (e) {
    const stopped = ctl.signal.aborted || (e && e.code === 'cancelled');
    status(stopped ? 'Stopped.' : await explain(e), stopped ? '' : 'err');
    if (e && e.code === 'no_key') openSettings();
  } finally {
    busy(false); S.ctl = null;
  }
}

/* ---------- painting with an image model ---------- */
function paintPrompt() {
  const d = S.design || {}, n = S.refs.length;
  return `${d.paint_prompt || `Ink-wash calligraphy of the character ${S.ch} on rice paper, bold brush strokes with dry-brush texture, a small red seal.`}\n\n` +
    `Image 1 is the composition sketch: keep its layout, keep every calligraphy stroke where it is, and keep the character ${S.ch} clearly legible. ` +
    (n ? `Image${n > 1 ? 's' : ''} 2${n > 1 ? '-' + (n + 1) : ''} ${n > 1 ? 'are style references' : 'is a style reference'}: match the brushwork, ink tones, paper and mood, not the content. ` : 'Paint it as a refined East Asian ink-wash work on paper. ') +
    'Square format. No added text, letters or signatures besides the small red seal.';
}
async function paintWithGemini() {
  if (inClaude) { status('Painting needs the GitHub version: claude.ai pages cannot reach other services. Copy the painting prompt instead.', 'err'); return; }
  if (!settings.geminiKey) { status('Add a Gemini API key in Settings to paint.', 'err'); openSettings(); return; }
  const ctl = S.ctl = new AbortController();
  busy(true, 'Painting');
  status('Painting with ' + settings.imageModel + '…');
  try {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    c.getContext('2d').drawImage(art, 0, 0, 1024, 1024);
    const parts = [{ text: paintPrompt() }, { inline_data: { mime_type: 'image/png', data: await b64(await toBlob(c, 'image/png')) } }];
    for (const r of S.refs) parts.push({ inline_data: { mime_type: r.type || 'image/jpeg', data: await b64(r) } });
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.imageModel || DEFAULTS.imageModel)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.geminiKey },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '1:1' } } })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.error && data.error.message) || `Image model error ${res.status}`);
    const out = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
    const part = out.find(p => p.inlineData || p.inline_data);
    if (!part) throw new Error('The image model returned no image' + (out[0] && out[0].text ? ': ' + String(out[0].text).slice(0, 160) : '.'));
    const inl = part.inlineData || part.inline_data;
    const mime = /^image\/(png|jpeg|webp)$/.test(inl.mimeType || inl.mime_type) ? (inl.mimeType || inl.mime_type) : 'image/png';
    S.painted = await (await fetch(`data:${mime};base64,${inl.data}`)).blob();
    $('painted').src = URL.createObjectURL(S.painted);
    $('paintedNote').textContent = `Painted by ${settings.imageModel} from this sketch${S.refs.length ? ' and your references' : ''}.`;
    $('paintedWrap').hidden = false;
    status('');
  } catch (e) {
    status(ctl.signal.aborted ? 'Stopped.' : String(e && e.message || e).slice(0, 220), 'err');
  } finally {
    busy(false); S.ctl = null;
  }
}

/* ---------- saving ---------- */
let downloadsPromise = null;
const claudeDownloads = () => downloadsPromise || (downloadsPromise = inClaude ? Promise.resolve(window.claude.use('downloads')).catch(() => null) : Promise.resolve(null));
async function saveBlob(blob, name) {
  const dl = await claudeDownloads();
  if (dl) { try { await dl.save({ filename: name, data: blob }); } catch (e) { if (e && e.code !== 'declined') status('This view cannot save files. Open the page in a browser to download.', 'err'); } return; }
  if (inClaude) { status('Downloads are not available in this view.', 'err'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// ASCII only: some browsers drop a download name that holds CJK characters
const fileName = suffix => {
  const word = S.design && S.design.meaning ? S.design.meaning.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '';
  return `shodo-${word ? word + '-' : ''}u${S.ch.codePointAt(0).toString(16)}${suffix}.png`;
};
async function copyText(text, done) {
  try { await navigator.clipboard.writeText(text); status(done); }
  catch (e) {
    const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (x) { ok = false; }
    t.remove(); status(ok ? done : 'Copy was blocked. The prompt is in the design JSON of your piece.', ok ? '' : 'err');
  }
}

/* ---------- history and gallery ---------- */
let history = store.get('history', []);
if (!Array.isArray(history)) history = [];
function remember() {
  history.unshift({ ch: S.ch, script: S.script, paper: S.paper, seed: S.seed, design: S.design, at: Date.now() });
  history = history.slice(0, 30);
  if (!store.set('history', history)) history = history.slice(0, 10);
  gallery();
}
let galleryRun = 0;
async function gallery() {
  const run = ++galleryRun, box = $('gallery');
  box.textContent = '';
  const items = history.map(h => Object.assign({ mine: true }, h)).concat(EXAMPLES.map(e => Object.assign({ mine: false, seed: 5 }, e)));
  $('clearHistory').hidden = !history.length;
  for (const it of items) {
    const b = document.createElement('button'), c = document.createElement('canvas'), label = document.createElement('span'), small = document.createElement('small');
    b.type = 'button'; b.className = 'card';
    c.width = c.height = 332;
    label.textContent = `${it.ch} ${it.design && it.design.meaning ? it.design.meaning : ''}`;
    small.textContent = it.mine ? new Date(it.at).toLocaleDateString() : 'Example';
    label.appendChild(small);
    b.append(c, label);
    b.addEventListener('click', async () => {
      await setCharacter(it.ch, it.script, JSON.parse(JSON.stringify(it.design)), { seed: it.seed, paper: it.paper, source: it.mine ? 'mine' : 'example' });
      status(it.mine ? '' : 'Example design. Type any character and press Design with Claude.');
      document.querySelectorAll('.card').forEach(x => x.classList.toggle('on', x === b));
      $('sheet').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    box.appendChild(b);
  }
  // paint the thumbnails one by one so the first screen stays responsive
  const cards = box.querySelectorAll('canvas');
  for (let i = 0; i < items.length; i++) {
    if (run !== galleryRun) return;
    const it = items[i], g = await loadGlyph(it.ch, it.script);
    if (!g || run !== galleryRun) continue;
    try { Ink.render(cards[i], g, it.design, { paper: it.paper, seed: it.seed, sealFont: it.script === 'jp' ? '"Noto Serif JP", serif' : '"Noto Serif SC", serif' }); } catch (e) { /* skip a broken thumbnail */ }
    await new Promise(r => setTimeout(r, 0));
  }
}

/* ---------- reference images ---------- */
function drawRefs() {
  const box = $('refs');
  box.querySelectorAll('figure').forEach(f => { URL.revokeObjectURL(f.dataset.url); f.remove(); });
  S.refs.forEach((blob, i) => {
    const f = document.createElement('figure'), img = document.createElement('img'), x = document.createElement('button');
    f.dataset.url = img.src = URL.createObjectURL(blob);
    img.alt = `Style reference ${i + 1}`;
    x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', `Remove reference ${i + 1}`);
    x.addEventListener('click', () => { S.refs.splice(i, 1); drawRefs(); });
    f.append(img, x);
    box.insertBefore(f, $('drop'));
  });
  $('drop').textContent = S.refs.length >= 3 ? 'Three references is the limit' : 'Drop images here or choose files';
}
async function addRefs(files) {
  for (const f of Array.from(files || [])) {
    if (S.refs.length >= 3) break;
    if (!/^image\//.test(f.type)) continue;
    try { S.refs.push(await shrink(f, 1280)); } catch (e) { status(`Could not read ${f.name}.`, 'err'); }
  }
  drawRefs();
}

/* ---------- settings ---------- */
function openSettings() {
  $('anthropicKey').value = settings.anthropicKey; $('model').value = settings.model; $('effort').value = settings.effort;
  $('geminiKey').value = settings.geminiKey; $('imageModel').value = settings.imageModel;
  if (inClaude) $('settingsMode').textContent = 'Inside claude.ai, designs use your Claude account and need no key. Painting with Gemini only works on the GitHub version, where keys stay in your browser.';
  if (typeof $('settings').showModal === 'function') $('settings').showModal();
}

/* ---------- wiring ---------- */
$('charForm').addEventListener('submit', e => { e.preventDefault(); design('new'); });
$('reviseForm').addEventListener('submit', e => { e.preventDefault(); design('revise'); });
$('another').addEventListener('click', () => design('another'));
$('stop').addEventListener('click', () => { if (S.ctl) S.ctl.abort(); });
$('ch').addEventListener('focus', () => $('ch').select());
$('ch').addEventListener('change', async () => {
  const ch = firstChar($('ch').value);
  if (S.ctl || !ch || !isHan(ch) || ch === S.ch) return;
  if (await setCharacter(ch, S.script, null)) status('Plain calligraphy. Press Design with Claude.');
});
document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', async () => {
  const script = b.dataset.script, ch = firstChar($('ch').value) || S.ch;
  if (script === S.script && S.glyph) return;
  S.script = script;
  document.querySelectorAll('.seg button').forEach(x => x.setAttribute('aria-checked', String(x === b)));
  const keep = S.glyph && S.glyph.ch === ch ? S.design : null;
  const g = await loadGlyph(ch, script);
  // a design refers to stroke numbers, so it only carries over when both forms share the same data
  await setCharacter(ch, script, g && S.glyph && g.src === S.glyph.src ? keep : null, { seed: S.seed });
}));
$('paper').addEventListener('change', () => { S.paper = $('paper').value; paint(); });
$('weight').addEventListener('input', () => { S.weight = Number($('weight').value); paint(); });
$('seal').addEventListener('input', () => { S.seal = Array.from($('seal').value.trim()).slice(0, 4).join(''); paint(); });
$('save').addEventListener('click', async () => saveBlob(await toBlob(art, 'image/png'), fileName('')));
$('savePainted').addEventListener('click', () => { if (S.painted) saveBlob(S.painted, fileName('-painted')); });
$('copyPrompt').addEventListener('click', () => copyText(paintPrompt(), 'Painting prompt copied. Give it to an image model with the downloaded PNG and your references.'));
$('paint').addEventListener('click', paintWithGemini);
$('settingsBtn').addEventListener('click', openSettings);
$('settings').addEventListener('close', () => {
  if ($('settings').returnValue !== 'save') return;
  Object.assign(settings, {
    anthropicKey: $('anthropicKey').value.trim(), model: $('model').value.trim() || DEFAULTS.model, effort: $('effort').value,
    geminiKey: $('geminiKey').value.trim(), imageModel: $('imageModel').value.trim() || DEFAULTS.imageModel
  });
  status(store.set('settings', settings) ? 'Settings saved in this browser.' : 'Settings apply until you reload: this browser blocks storage.');
});
$('clearHistory').addEventListener('click', () => { history = []; store.set('history', history); gallery(); });
$('refFile').addEventListener('change', e => { addRefs(e.target.files); e.target.value = ''; });
const drop = $('drop');
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => addRefs(e.dataTransfer && e.dataTransfer.files));
drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('refFile').click(); } });
drop.tabIndex = 0;
if (inClaude) { $('paint').hidden = true; }

/* ---------- start: open mid-use on the first example ---------- */
(async () => {
  const ex = EXAMPLES[0];
  if (ex) {
    await setCharacter(ex.ch, ex.script, JSON.parse(JSON.stringify(ex.design)), { seed: 5, paper: ex.paper, source: 'example' });
    status('Example design. Type any character and press Design with Claude.');
  } else {
    await setCharacter('舞', 'cn', null);
  }
  gallery();
})();
}
