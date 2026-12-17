// progress.js — recompensas por progresso em cada subfeature e feature (Codex 1.14.0).
// Passo do pipeline depois do subfeat.js: … → learned → keep → subfeat → progress.
// Lê data/progress-rewards.json (gerado por tools/pipeline/progress-extract.py a partir do jogo) e:
//   • escreve, na página de cada subfeature (sub:f.n), uma seção por trilha de progresso (record depth, zone, battle pass,
//     torres, crafting, nível de crop, níveis de upgrade, parte do GL…) com cada limiar e o que ele dá, tudo linkado;
//   • na página da feature, uma seção que aponta para as partes e lista os achievements da feature;
//   • guarda a tabela em meta.progress para a página ao vivo (próximas recompensas, ✓/✗ pelo seu save).
// Uso: node tools/pipeline/progress.js [<pasta-gbx>]  (sem argumento edita data/codex-data.json e recalcula o hash).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');
const gbx = process.argv[2];
const file = gbx ? path.join(gbx, 'glossary.json') : path.join(ROOT, 'data/codex-data.json');
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const G = gbx ? raw : raw.glossary;
const BY = Object.fromEntries(G.map(e => [e.id, e]));
const P = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/progress-rewards.json'), 'utf8'));

const ref = id => BY[id] ? `{{${id}}}` : null;
const cap = s => s[0].toUpperCase() + s.slice(1);
// "currencyHordeBoneGain" → {{cur:horde_bone}} gain
function multRef(name) {
  if (BY['mult:' + name]) return `{{mult:${name}}}`;
  const m = name.match(/^currency([A-Z][a-z]+)([A-Z]\w*?)(Gain|Cap)$/);
  if (m) { const id = `cur:${m[1].toLowerCase()}_${m[2][0].toLowerCase()}${m[2].slice(1)}`; if (BY[id]) return `${ref(id)} ${m[3] === 'Gain' ? 'gain' : 'capacity'}`; }
  return name;
}
const fmtV = v => v === null || v === undefined ? '' : String(+(+v).toPrecision(4));
const PRE = { unl: 'unl', upg: 'upg', cur: 'cur', equip: 'equip', heir: 'heir', sigil: 'sigil', job: 'job', craft: 'craft', crop: 'crop', fbuild: 'fbuild', cons: 'cons', shape: 'shape', idea: 'idea', gene: 'gene', book: 'book' };
const WORD = { job: 'job', craft: 'recipe', crop: 'seed', shape: 'shape', idea: 'idea', gene: 'gene', sigil: 'sigil' };
function rew(r) {
  if (!r) return null;
  if (r.t === 'text') return r.x;
  if (r.t === 'mult') return `×${fmtV(r.v)} ${multRef(r.id)}`;
  if (r.t === 'base' || r.t === 'bonus') return `+${fmtV(r.v)} ${multRef(r.id)}`;
  const id = (PRE[r.t] || r.t) + ':' + r.id; const l = ref(id) || r.id;
  if (r.t === 'upg') return `unlocks ${r.x ? 'the ' + r.x + ' ' : ''}${l}`;
  if (r.t === 'unl') return `${l}${r.x ? ` (${r.x})` : ''}`;
  if (r.t === 'book') return `${l} shows up in the School`;
  return `${WORD[r.t] ? WORD[r.t] + ' ' : ''}${l}${r.x ? ' ' + r.x : ''}`;
}
const UNIT = { mining_maxDepth0: 'Depth', mining_maxDepth1: 'Depth', mining_depthDwellerCap0: 'Dweller', mining_depthDwellerCap1: 'Dweller', horde_maxZone: 'Zone', custom_hordeBattlepass: 'Level', farm_seedBox: 'Seed box level', cropLevel: 'Level', village_faith: 'Faith', books: 'GL part' };
function condText(conds) {
  return conds.map(c => c.k === 'unl' ? `once you have ${ref('unl:' + c.id) || c.id}`
    : c.k === 'stat' ? (c.first ? `the first time you get ${ref('cur:' + c.id) || c.id}` : `${ref('cur:' + c.id) || c.id} total ${c.need}+`)
    : c.k === 'upg' ? (c.each ? `${ref('upg:' + c.id) || c.id} level 1 (each gem level needs one more level of it)` : `${ref('upg:' + c.id) || c.id} level ${c.need}`)
    : c.k === 'shape' ? `once the shape ${ref('shape:' + c.id) || c.id} is unlocked`
    : c.k === 'heir' ? `once you find the heirloom ${ref('heir:' + c.id) || c.id}` : JSON.stringify(c)).join(' and ');
}
const subName = k => (BY['sub:' + k] && BY['sub:' + k].n) || k;

function trackSection(k, t) {
  const lines = [];
  if (t.key === 'upgLevels') {
    const by = {}; for (const it of t.items) (by[it.upg] = by[it.upg] || []).push(it);
    for (const [u, its] of Object.entries(by)) lines.push(`${ref('upg:' + u) || u}: ${its.sort((a, b) => a.need - b.need).map(it => `level ${it.need} → ${it.r.map(rew).filter(Boolean).join(', ')}`).join(' · ')}`);
    return { h: 'Rewards: upgrade and building levels', b: lines };
  }
  if (t.key === 'opens') {
    for (const it of t.items) lines.push(`${cap(condText(it.conds))}: opens ${it.r.map(r => (ref('upg:' + r.id) || r.id) + (r.x ? ` (${r.x})` : '')).join(', ')}.`);
    return { h: 'Rewards: what opens upgrades', b: lines };
  }
  if (t.key === 'areas') { for (const it of t.items) lines.push(`Beat the final boss of ${ref('area:' + it.area) || it.area}: ${it.r.map(r => ref('unl:' + r.id) || r.id).join(', ')}.`); return { h: 'Rewards: area final bosses', b: lines }; }
  if (t.live.kind === 'flags') { for (const it of t.items) for (const r of it.r) lines.push(`${cap(r.x)}: ${ref('unl:' + r.id) || r.id}.`); return { h: 'Rewards: first time', b: lines }; }
  if (t.tower) { for (const it of t.items) lines.push(`Floor ${it.show}: ${it.r.map(rew).filter(Boolean).join(', ')}`); return { h: `Rewards: ${ref('tower:' + t.tower) ? (BY['tower:' + t.tower].n) : t.tower} floors`, b: [`In ${ref('tower:' + t.tower) || t.tower}:`, ...lines] }; }
  const unit = UNIT[t.key] || 'At';
  for (const it of t.items) lines.push(`${unit} ${it.show}: ${it.r.map(rew).filter(Boolean).join(' · ')}`);
  if (t.note) lines.push(t.note);
  const h = t.key === 'books' ? `Rewards: Global level from ${subName(k)}` : `Rewards: ${t.label.charAt(0).toLowerCase() + t.label.slice(1)}`;
  return { h, b: lines };
}

let secs = 0;
for (const [k, s] of Object.entries(P.subs)) {
  const e = BY['sub:' + k]; if (!e) { console.warn('no page sub:' + k); continue; }
  e.s = e.s.filter(x => !/^Rewards: /.test(x.h));
  const crafts = s.tracks.filter(t => t.craft);
  for (const t of s.tracks.filter(t => !t.craft)) { const sec = trackSection(k, t); if (sec.b.length) { e.s.push(sec); secs++; } }
  if (crafts.length) {
    e.s.push({ h: 'Rewards: crafting milestones', b: ['Each milestone also gives +1 Global level (the best number crafted in one run counts).', ...crafts.map(t => `${ref('craft:' + t.craft) || t.craft}: ${t.items.map(it => `${it.show} → ${it.r.filter(r => r.x !== '+1 Global level').map(rew).join(', ')}`).join(' · ')}`)] });
    secs++;
  }
  if (s.unobtainable && s.unobtainable.length) e.s.push({ h: 'Rewards: not obtainable yet', b: [`Nothing in this version of the game unlocks these: ${s.unobtainable.map(u => `${ref(u.id) || u.id} (${ref('unl:' + u.unl) || u.unl})`).join(', ')}. They are probably for a future update.`] });
  // a linha "o que é" aponta para as recompensas
  const wi = e.s.find(x => x.h === 'What it is');
  const line = 'Everything this part gives as you progress is listed under “Rewards” below; the live table shows what you already have and what comes next.';
  if (wi && !wi.b.includes(line)) wi.b.push(line);
}
// feature: aponta para as partes + achievements
for (const f of ['mining', 'village', 'horde', 'farm', 'gallery']) {
  const e = BY['feat:' + f]; if (!e) continue;
  e.s = e.s.filter(x => x.h !== 'Progress rewards' && x.h !== 'Achievements');
  const subs = Object.keys(P.subs).filter(k => k.startsWith(f + '.')).map(k => ref('sub:' + k)).filter(Boolean);
  e.s.push({ h: 'Progress rewards', b: [`What each record, level and milestone gives is on the page of each part: ${subs.join(', ')}.`, 'Prestige upgrades that wait on a record are listed there too.'] });
  if (P.ach[f]) e.s.push({ h: 'Achievements', b: [`Each level gives +1% gem growth; some levels also give a relic or keep an upgrade when you prestige (see each page): ${P.ach[f].map(a => ref('ach:' + a)).filter(Boolean).join(' · ')}.`] });
}
// tabela para a página ao vivo
if (!gbx) { raw.meta = raw.meta || {}; raw.meta.progress = P; }
else fs.writeFileSync(path.join(gbx, 'progress-meta.json'), JSON.stringify(P));

if (!gbx) { const body = JSON.stringify({ ...raw, hash: undefined }); raw.hash = crypto.createHash('sha1').update(body).digest('hex').slice(0, 12); }
fs.writeFileSync(file, JSON.stringify(raw));
console.log(`progress: ok · ${secs} reward sections`, gbx ? file : 'hash ' + raw.hash);
