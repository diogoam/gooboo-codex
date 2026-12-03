// keep.js — "Kept when you prestige" (Codex 1.12.0).
// Passo do pipeline depois do learned.js: glossary → enrich → fill → guides → featguides → english → inline → learned → keep.
// Lê data/keep-sources.json (gerado por tools/pipeline/keep-extract.py a partir do jogo: todo efeito keepUpgrade de
// upgrades, relics e achievements, os upgrades persistentes por padrão e as recompensas por nível dos achievements).
// Uso:
//   node tools/pipeline/keep.js <pasta-gbx>   → edita <pasta-gbx>/glossary.json
//   node tools/pipeline/keep.js               → edita data/codex-data.json direto e recalcula o hash
// Idempotente: seções trocadas pelo título, verbete novo substituído.
// Regras do jogo (v1.6.3): store/upgrade.js — no prestige, upgrades regular/building da subfeature voltam a 0, menos os
// `persistent`; `makePersistent` (system/applyEffect 'keepUpgrade') marca o upgrade e, se a subfeature dele estiver
// aberta, devolve o nível ao maior já alcançado (`raiseLevel`). Upgrades prestige/premium nunca voltam a 0.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');

const gbx = process.argv[2];
const file = gbx ? path.join(gbx, 'glossary.json') : path.join(ROOT, 'data/codex-data.json');
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const G = gbx ? raw : raw.glossary;
const BY = Object.fromEntries(G.map(e => [e.id, e]));
const K = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/keep-sources.json'), 'utf8'));

function setSec(e, h, b, after) {
  const i = e.s.findIndex(x => x.h === h);
  if (i >= 0) { e.s[i].b = b; return; }
  const j = after ? e.s.findIndex(x => x.h === after) : -1;
  e.s.splice(j >= 0 ? j + 1 : e.s.length, 0, { h, b });
}
function setEntry(e) {
  const i = G.findIndex(x => x.id === e.id);
  if (i >= 0) G[i] = e; else G.push(e);
  BY[e.id] = e;
}
const has = id => !!BY[id];
const missing = new Set();
const ref = id => { if (!has(id)) missing.add(id); return `{{${id}}}`; };

// condição em texto, por fonte
const relicFrom = r => { const e = BY['relic:' + r]; const s = e && e.s.find(x => x.h === 'Where it comes from'); return s && s.b[0] ? s.b[0] : null; };
function condText(x) {
  if (x.kind === 'ach') return `Reach level ${x.lvl} of the achievement ${ref('ach:' + x.src)}.`;
  if (x.kind === 'relic') { const w = relicFrom(x.src); return `Find the relic ${ref('relic:' + x.src)}${w ? ` (${w.replace(/\.$/, '')})` : ''}.`; }
  return `Buy ${ref('upg:' + x.src)} level ${x.lvl}${x.uncap ? '. It also removes the level cap of this upgrade' : ''}.`;
}

// ── 1. cada upgrade que pode ser mantido: a condição na página ────────────────
const byTarget = {};
for (const x of K.src) (byTarget[x.target] = byTarget[x.target] || []).push(x);
let targets = 0;
for (const [t, list] of Object.entries(byTarget)) {
  const e = BY['upg:' + t]; if (!e) { missing.add('upg:' + t); continue; }
  targets++;
  const wi = e.s.find(x => x.h === 'What it is');
  if (wi) wi.b = wi.b.map(l => /^Goes back to 0 when you prestige this feature/.test(l)
    ? 'Goes back to 0 when you prestige this feature, until you get what “Kept when you prestige” lists below. Then it stays.'
    : l);
  setSec(e, 'Kept when you prestige', [
    ...(list.length > 1 ? ['Any one of these:'] : []),
    ...list.map(condText),
    `Once kept, it also goes back up to the highest level you ever had. More in ${ref('concept:keep')}.`,
  ], 'What it is');
}
// persistentes por padrão
for (const t of K.def) {
  const e = BY['upg:' + t]; if (!e) { missing.add('upg:' + t); continue; }
  setSec(e, 'Kept when you prestige', [`Always: this upgrade never goes back to 0 when you prestige. More in ${ref('concept:keep')}.`], 'What it is');
}

// ── 2. relics: o texto saía "Keeps X when you prestige true" ──────────────────
for (const e of G) for (const s of e.s) s.b = s.b.map(l => l.replace(/(when you prestige) (true|false)\b/g, '$1'));

// ── 3. achievements: o que cada nível dá para sempre ──────────────────────────
const rewardText = r => r.type === 'relic' ? `the relic ${ref('relic:' + r.name)}`
  : r.type === 'keepUpgrade' ? `keeps ${ref('upg:' + r.name)} when you prestige`
  : r.type === 'galleryIdea' ? `unlocks the idea ${ref('idea:' + r.name)}`
  : `${r.type} ${r.name}`;
for (const [a, lv] of Object.entries(K.achRewards)) {
  const e = BY['ach:' + a]; if (!e) { missing.add('ach:' + a); continue; }
  const lines = Object.entries(lv).sort((x, y) => +x[0] - +y[0]).map(([L, rs]) => `Level ${L}: ${rs.map(rewardText).join(', ')}.`);
  setSec(e, 'Permanent rewards', lines, 'Levels');
}

// ── 4. verbete novo: concept:keep ─────────────────────────────────────────────
const FEAT = ['mining', 'village', 'horde', 'farm', 'gallery'];
const featName = f => (BY['feat:' + f] && BY['feat:' + f].n) || f;
const byFeat = {};
for (const [t, list] of Object.entries(byTarget)) { const f = (K.tinfo[t] || {}).feature || 'other'; (byFeat[f] = byFeat[f] || []).push([t, list]); }
const kindOrder = { upg: 0, relic: 1, ach: 2 };
const sections = [
  { h: 'What it is', b: [
    'When you prestige a feature, its regular upgrades and buildings go back to level 0. Prestige upgrades and premium (gem) upgrades never do.',
    'Some upgrades are **kept**: they skip that reset. A few are kept from the start. The others become kept for good when you get something that says “Keeps X when you prestige”: an achievement level, a relic or another upgrade.',
    'The moment an upgrade becomes kept, it also goes back up to the highest level you ever had (if that subfeature is the open one), so you do not have to buy those levels again.',
    'Each page of a keepable upgrade has a “Kept when you prestige” part with its condition, and shows live at the top whether you have it.',
  ] },
  { h: 'Always kept', b: K.def.filter(t => has('upg:' + t)).map(t => `${ref('upg:' + t)} (${featName((K.tinfo[t] || {}).feature)})`) },
];
for (const f of FEAT.concat(Object.keys(byFeat).filter(f => !FEAT.includes(f)))) {
  const rows = byFeat[f]; if (!rows) continue;
  rows.sort((a, b) => kindOrder[a[1][0].kind] - kindOrder[b[1][0].kind] || String(a[1][0].src).localeCompare(String(b[1][0].src)) || (a[1][0].lvl || 0) - (b[1][0].lvl || 0));
  sections.push({ h: `${featName(f)}: kept once you get`, b: rows.map(([t, list]) => `${ref('upg:' + t)} ← ${list.map(x => x.kind === 'ach' ? `${ref('ach:' + x.src)} level ${x.lvl}` : x.kind === 'relic' ? `relic ${ref('relic:' + x.src)}` : `${ref('upg:' + x.src)} level ${x.lvl}${x.uncap ? ' (also uncapped)' : ''}`).join(' or ')}`) });
}
setEntry({ id: 'concept:keep', c: 'Concept', n: 'Kept when you prestige', k: 'keep', f: 'meta', d: null, col: null, s: sections });
// o conceito Prestige aponta para cá
{
  const p = BY['concept:prestige'];
  if (p) { const s = p.s.find(x => x.h === 'What it is'); const line = 'Some upgrades are kept when you prestige; see {{concept:keep}} for which ones and how.'; if (s && !s.b.includes(line)) s.b.push(line); }
}

const miss = [...missing].filter(id => !has(id));
if (miss.length) console.warn('keep: missing entries', miss);
if (!gbx) {
  const body = JSON.stringify({ ...raw, hash: undefined });
  raw.hash = crypto.createHash('sha1').update(body).digest('hex').slice(0, 12);
}
fs.writeFileSync(file, JSON.stringify(raw));
console.log(`keep: ok · ${targets} keepable upgrades, ${K.def.length} always kept, ${Object.keys(K.achRewards).length} achievements`, gbx ? file : 'hash ' + raw.hash);
