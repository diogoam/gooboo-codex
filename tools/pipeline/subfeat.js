// subfeat.js — uma página por subfeature (Codex 1.13.0).
// Passo do pipeline depois do keep.js: glossary → enrich → fill → guides → featguides → english → inline → learned → keep → subfeat.
// Lê data/subfeature-index.json (gerado por tools/pipeline/subfeat-extract.py a partir do jogo: nome de cada subfeature,
// unlock, parte do GL, upgrades por tipo e moedas que eles custam, ores e gases).
// Uso:
//   node tools/pipeline/subfeat.js <pasta-gbx>   → edita <pasta-gbx>/glossary.json
//   node tools/pipeline/subfeat.js               → edita data/codex-data.json direto e recalcula o hash
// Idempotente. Regras do jogo (v1.6.3): você joga uma subfeature por vez; o prestige paga a moeda da subfeature aberta e
// você escolhe qual a próxima run usa (`prestige(subfeature)` → `system/updateSubfeature`, store/mining.js, village.js,
// horde.js). Upgrades regular/building/shape têm `subfeature`; prestige e premium são da feature inteira (todos com
// subfeature 0). O que só aparece em uma subfeature vem das telas do jogo (components/view/Horde.vue, Village.vue).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');

const gbx = process.argv[2];
const file = gbx ? path.join(gbx, 'glossary.json') : path.join(ROOT, 'data/codex-data.json');
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const G = gbx ? raw : raw.glossary;
const BY = Object.fromEntries(G.map(e => [e.id, e]));
const X = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/subfeature-index.json'), 'utf8'));

const setEntry = e => { const i = G.findIndex(x => x.id === e.id); if (i >= 0) G[i] = e; else G.push(e); BY[e.id] = e; };
const has = id => !!BY[id];
const L = id => has(id) ? `{{${id}}}` : null;
const links = ids => ids.map(L).filter(Boolean);
const featName = f => (BY['feat:' + f] && BY['feat:' + f].n) || f;
const subId = s => `sub:${s.f}.${s.i}`;
const subsOf = f => X.subs.filter(s => s.f === f);
const prestigeId = s => has(`prestige:${s.f}.${s.i}`) ? `prestige:${s.f}.${s.i}` : (has('prestige:' + s.f) ? 'prestige:' + s.f : null);

// ── o que só existe em cada subfeature (texto à mão, conferido nas telas e no código do jogo) ──────────────────
const ore = X.ores.map(o => 'cur:mining_' + o), gas = X.gases.map(g => 'cur:mining_' + g);
const ONLY = {
  'mining.0': [
    `Your first mine. Ores drop here: ${links(ore).join(', ')}. The smeltery turns them into bars.`,
    `Rare earths of this mine: ${links(['cur:mining_granite', 'cur:mining_salt', 'cur:mining_coal', 'cur:mining_sulfur', 'cur:mining_niter', 'cur:mining_obsidian', 'cur:mining_deeprock']).join(', ')}.`,
    `Its depth dweller makes ${L('cur:mining_crystalGreen')} when you prestige.`,
  ],
  'mining.1': [
    `A second mine with its own depth record. Gases drop on the first break of each new layer: ${links(gas).join(', ')}.`,
    `Rare earths of this mine: ${links(['cur:mining_limestone', 'cur:mining_moonshard', 'cur:mining_phosphorus']).join(', ')}. Read “The gas mine” in ${L('guide:mining')} for how far a run goes and when to farm instead of pushing.`,
    `Its depth dweller makes ${L('cur:mining_crystalYellow')} when you prestige.`,
  ],
  'village.0': [
    'Buildings, jobs, offerings and policies only show while Workers is open.',
    `Housing buildings up to level 25 give ${L('concept:gl')}. Prestige turns ${L('cur:village_faith')} into ${L('cur:village_blessing')}.`,
  ],
  'village.1': [
    `Crafting (${L('concept:crafting')}) replaces jobs here: you make recipe items and sell or use them. Buildings, jobs, offerings and policies do not show.`,
    `Each crafting milestone gives +1 ${L('concept:gl')}. Prestige gives ${L('cur:village_shares')}.`,
  ],
  'horde.0': [
    'The Equipment tab (items you equip, their levels and mastery) only shows while Equipment is open.',
    `You fight through zones; your record zone gives ${L('concept:gl')}. Prestige turns ${L('cur:horde_soulCorrupted')} into ${L('cur:horde_soulEmpowered')}.`,
  ],
  'horde.1': [
    'You pick a class and level it up; the skill tree only shows while Classes is open. You fight in areas instead of zones, and area bosses drop trinkets.',
    `Class quests raise the ${L('concept:battlepass')}, which gives ${L('concept:gl')}. Prestige gives ${L('cur:horde_courage')}.`,
  ],
  'farm.0': [
    `The ${L('feat:farm')} has only this subfeature: crops, genes, farm buildings and fertilizers all live here.`,
    `Each crop's level (up to 25 per crop) adds to ${L('concept:gl')}. There is no feature-wide prestige: each crop prestiges on its own.`,
  ],
  'gallery.0': [
    `The ${L('feat:gallery')} has only this subfeature: colors, ideas, shapes, drums and the canvas all live here.`,
    `Total beauty gives ${L('concept:gl')} (log₄). Prestige gives ${L('cur:gallery_cash')}.`,
  ],
};
const TYPE = { regular: 'Upgrades', building: 'Buildings', shape: 'Shape upgrades' };
const ALIAS = { 'mining.0': 'mining 1, ore mine', 'mining.1': 'mining 2, gas giant, gas mine', 'village.0': 'village 1, workers', 'village.1': 'village 2, crafters guild, crafting', 'horde.0': 'horde 1, horde equipment', 'horde.1': 'horde 2, horde classes', 'farm.0': 'garden', 'gallery.0': 'freestyle' };

// ── 1. as páginas ─────────────────────────────────────────────────────────────
let made = 0;
for (const s of X.subs) {
  const k = `${s.f}.${s.i}`, subs = subsOf(s.f), others = subs.filter(o => o.i !== s.i);
  const what = [];
  if (subs.length > 1) {
    what.push(`One of the ${subs.length} parts (subfeatures) of ${L('feat:' + s.f)}: ${subs.map(o => o.i === s.i ? `**${o.name}**` : L(subId(o))).join(' and ')}. You play one at a time. When you prestige, the game pays the currency of the one that is open, and you pick which one the next run uses.`);
  }
  what.push(...ONLY[k] || []);
  const sec = [{ h: 'What it is', b: what }];
  sec.push({ h: 'How it unlocks', b: [s.unlock ? `${L('unl:' + s.unlock)}${(() => { const u = BY['unl:' + s.unlock]; const hw = u && u.s.find(x => x.h === 'How it unlocks'); return hw && hw.b[0] ? ': ' + hw.b[0] : ''; })()}` : `Open as soon as ${L('feat:' + s.f)} is.`] });
  const rel = [];
  if (others.length) rel.push(`Other part of ${L('feat:' + s.f)}: ${others.map(o => L(subId(o))).join(', ')}.`);
  rel.push(`Whole feature: ${L('feat:' + s.f)}${has('guide:' + s.f) ? ` · guide: ${L('guide:' + s.f)}` : ''}.`);
  const pid = prestigeId(s); if (pid) rel.push(`Prestige: ${L(pid)}.`);
  if (s.glPart) rel.push(`${L('concept:gl')} part: ${s.glLabel || s.glPart}.`);
  rel.push(`Prestige upgrades and gem (premium) upgrades belong to the whole ${featName(s.f)}, not to one part: see ${L('feat:' + s.f)}.`);
  sec.push({ h: 'Related pages', b: rel });
  for (const [t, title] of Object.entries(TYPE)) if (s.ups[t] && s.ups[t].length) sec.push({ h: `${title} (${s.ups[t].length})`, b: [links(s.ups[t].map(u => 'upg:' + u)).join(' · ')] });
  if (s.cur.length) sec.push({ h: 'Currencies its upgrades cost', b: [links(s.cur.map(c => 'cur:' + c)).join(' · ')] });
  setEntry({ id: subId(s), c: 'Subfeature', n: `${featName(s.f)} · ${s.name}`, k, al: (ALIAS[k] || '').split(', ').filter(Boolean), f: s.f, d: null, col: null, s: sec });
  made++;
}

// ── 2. links para as páginas novas ─────────────────────────────────────────────
// feature: seção Subfeatures com links
for (const f of [...new Set(X.subs.map(s => s.f))]) {
  const e = BY['feat:' + f]; if (!e) continue;
  const sec = e.s.find(x => x.h === 'Subfeatures');
  const lines = subsOf(f).map(s => `${L(subId(s))}${s.unlock ? ` — ${L('unl:' + s.unlock)}` : ' — open from the start'}`);
  if (sec) sec.b = lines; else e.s.push({ h: 'Subfeatures', b: lines });
}
// upgrades: "Upgrade in {{feat:mining}} · Gas giant." → link da subfeature; prestige/premium são da feature inteira
const subOfUpg = {};
for (const s of X.subs) for (const [t, ks] of Object.entries(s.ups)) for (const u of ks) subOfUpg[u] = { s, t };
let upFixed = 0;
for (const [u, { s, t }] of Object.entries(subOfUpg)) {
  const e = BY['upg:' + u]; const w = e && e.s.find(x => x.h === 'What it is'); if (!w) continue;
  const re = new RegExp(`\\{\\{feat:${s.f}\\}\\} · ${s.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.`);
  w.b = w.b.map(l => !re.test(l) ? l : l.replace(re, t === 'prestige' || t === 'premium' ? `{{feat:${s.f}}} (the whole feature).` : `{{${subId(s)}}}.`));
  upFixed++;
}
// prestige: nome sem {{…}} e link da subfeature
for (const s of X.subs) {
  const pid = prestigeId(s); const e = pid && BY[pid]; if (!e) continue;
  e.n = e.n.replace(/\{\{feat:(\w+)\}\}/g, (m, f) => featName(f));
  const w = e.s.find(x => x.h === 'What it is');
  const line = `Subfeature page: ${L(subId(s))}.`;
  if (w && !w.b.includes(line)) w.b.push(line);
}

if (!gbx) {
  const body = JSON.stringify({ ...raw, hash: undefined });
  raw.hash = crypto.createHash('sha1').update(body).digest('hex').slice(0, 12);
}
fs.writeFileSync(file, JSON.stringify(raw));
console.log(`subfeat: ok · ${made} subfeature pages, ${upFixed} upgrades linked`, gbx ? file : 'hash ' + raw.hash);
