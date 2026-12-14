// Voiced words, and caption groups cut from them.
// A word is { w, s, e } in milliseconds on the reel clock.

// ElevenLabs "with timestamps" alignment -> words (split on whitespace)
function wordsFromAlignment(al) {
  const a = al.alignment || al.normalized_alignment || al;
  const ch = a.characters, st = a.character_start_times_seconds, en = a.character_end_times_seconds;
  if (!ch || !st || !en) throw new Error('alignment.json needs characters, character_start_times_seconds, character_end_times_seconds');
  const words = []; let cur = null;
  for (let i = 0; i < ch.length; i++) {
    if (/\s/.test(ch[i])) { if (cur) { words.push(cur); cur = null; } continue; }
    if (!cur) cur = { w: '', s: st[i] * 1000, e: en[i] * 1000 };
    cur.w += ch[i]; cur.e = en[i] * 1000;
  }
  if (cur) words.push(cur);
  return words;
}

// No voice yet: time the script from its own lines (default 165 words a minute, spec.wpm to change).
// A line may carry start/end (ms) to pin it; otherwise lines run one after another.
function wordsFromLines(lines, lead = 250, wpm = 165) {
  const words = []; let cursor = lead;
  const MS = 60000 / wpm;               // ms for an average 5-letter word
  lines.forEach(line => {
    if (line.start != null) cursor = line.start;
    const toks = String(line.text).split(/\s+/).filter(Boolean);
    const raw = toks.map(w => {
      let d = MS * (w.replace(/[^A-Za-z0-9]/g, '').length + 1.5) / 6.5;
      if (/\d/.test(w)) d *= 2.2;       // numbers are spoken long
      const pause = /[.?!]$/.test(w) ? 300 : /[,;:]$/.test(w) ? 150 : 0;
      return { d, pause };
    });
    const total = raw.reduce((s, x) => s + x.d + x.pause, 0) - (raw.length ? raw[raw.length - 1].pause : 0);
    const k = line.end != null ? (line.end - cursor) / total : 1;
    let c = cursor;
    toks.forEach((w, i) => {
      const d = raw[i].d * k;
      words.push({ w, s: c, e: c + d });
      c += d + raw[i].pause * k;
    });
    cursor = line.end != null ? line.end : c + 260;
  });
  return words;
}

// Display text for captions: [spoken phrase, shown text] pairs, longest phrase first.
// "six hundred thousand euro" -> "€600,000". Only the captions change; scene anchors keep the spoken words.
const nrm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
function applyDisplay(words, pairs) {
  if (!pairs || !pairs.length) return words;
  const ps = pairs.map(([a, b]) => ({ toks: String(a).split(/\s+/).map(nrm).filter(Boolean), shown: b })).sort((x, y) => y.toks.length - x.toks.length);
  const out = []; let i = 0;
  while (i < words.length) {
    let hit = null;
    for (const p of ps) {
      if (i + p.toks.length > words.length) continue;
      if (p.toks.every((t, j) => nrm(words[i + j].w) === t)) { hit = p; break; }
    }
    if (hit) { const last = words[i + hit.toks.length - 1]; const punct = (last.w.match(/[.?!,;:]+$/) || [''])[0]; out.push({ w: hit.shown + punct, s: words[i].s, e: last.e }); i += hit.toks.length; }
    else { out.push(words[i]); i++; }
  }
  return out;
}

// Two to four words at a time, never more than ~24 characters (two lines at 76 px),
// broken at punctuation, spread evenly so the last group is not a stray word.
const chars = ws => ws.reduce((t, x) => t + x.w.length + 1, -1);
function captionGroups(words) {
  const clauses = []; let cur = [];
  words.forEach(w => { cur.push(w); if (/[.?!,;:—–]$/.test(w.w)) { clauses.push(cur); cur = []; } });
  if (cur.length) clauses.push(cur);
  // a clause of one or two words ("One:") joins the clause after it
  for (let i = 0; i < clauses.length - 1; i++) {
    const merged = clauses[i].concat(clauses[i + 1]);
    if (clauses[i].length <= 2 && !/[.?!]$/.test(clauses[i][clauses[i].length - 1].w) && merged.length <= 4 && chars(merged) <= 24) { clauses.splice(i, 2, merged); i--; }
  }
  const groups = [];
  clauses.forEach(cl => {
    let n = Math.max(1, Math.ceil(cl.length / 4));
    const sizes = n => { const base = Math.floor(cl.length / n), extra = cl.length % n; return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0)); };
    for (;;) {
      let ok = true, at = 0;
      sizes(n).forEach(sz => { if (sz > 1 && chars(cl.slice(at, at + sz)) > 24) ok = false; at += sz; });
      if (ok || n >= cl.length) break;
      n++;
    }
    let at = 0;
    sizes(n).forEach(sz => { groups.push(cl.slice(at, at + sz)); at += sz; });
  });
  return groups.map((g, i) => ({ id: i, words: g.map(x => ({ w: x.w, s: Math.round(x.s), e: Math.round(x.e) })), s: g[0].s, e: g[g.length - 1].e }));
}

// the group on the caption band at time T: the latest one that has started (held through
// pauses for up to `hold` ms), or the first one a moment before it starts, shown dimmed
function groupAt(groups, T, hold = 1100, lead = 500) {
  if (!groups.length) return null;
  if (T < groups[0].s) return T > groups[0].s - lead ? groups[0] : null;
  let g = null;
  for (let i = 0; i < groups.length; i++) if (T >= groups[i].s) g = groups[i];
  return T < g.e + hold ? g : null;
}

module.exports = { wordsFromAlignment, wordsFromLines, applyDisplay, captionGroups, groupAt };
