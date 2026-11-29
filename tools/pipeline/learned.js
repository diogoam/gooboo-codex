// learned.js — o que os estudos dos helpers descobriram e o gerador ainda não escreve (Codex 1.11.0).
// Último passo do pipeline: glossary → enrich → fill → guides → featguides → english → inline → learned.
// Uso:
//   node tools/pipeline/learned.js <pasta-gbx>   → edita <pasta-gbx>/glossary.json (antes do build com gbx)
//   node tools/pipeline/learned.js               → edita data/codex-data.json direto e recalcula o hash
// Idempotente: cada seção é trocada pelo título; o verbete novo é substituído se já existir.
// Fontes (todas conferidas no código v1.6.3): store/system.js (autosave), js/tick.js (sem autosave no resumo offline e
// na aba duplicada), main.js (BroadcastChannel 'tab'), js/savefile.js (checksum), js/init.js (import no lugar),
// js/modules/gallery.js (efeitos dos drums), store/mining.js (phosphorus e smoke), js/modules/mining/upgrade2.js
// (Smoke stabilizer), js/modules/event/snowdown/upgrade.js (preços). Números de simulação: claude/gooboo-gallery-
// subida-estudo.md, claude/gooboo-backlog-mining-adendo-2.md, claude/gooboo-backlog-eventos-adendo-2.md.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');

const gbx = process.argv[2];
const file = gbx ? path.join(gbx, 'glossary.json') : path.join(ROOT, 'data/codex-data.json');
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const G = gbx ? raw : raw.glossary;
const BY = Object.fromEntries(G.map(e => [e.id, e]));

// troca (ou insere depois de `after`) a seção de título h
function setSec(id, h, b, after) {
  const e = BY[id]; if (!e) { console.warn('learned: missing', id); return; }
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

// ── 1. Saving ────────────────────────────────────────────────────────────────
setEntry({ id: 'concept:saving', c: 'Concept', n: 'Saving', k: 'saving', f: 'meta', d: null, col: null, s: [
  { h: 'What it is', b: [
    'The game saves your progress in this browser on a timer: every 30 seconds by default (Settings → Autosave, from 10 seconds to 1 hour; you can also turn it off). Exporting a file is a separate copy that you keep yourself.',
  ] },
  { h: 'When the game does not save', b: [
    '**While the offline summary is open** (the screen you see when you come back). The game keeps running on that screen, and helper scripts keep playing, but nothing is saved until you close it. If the game closes while that screen is open, everything since you opened the game is lost.',
    '**In a second Gooboo tab.** The newer tab shows that the game is already open and never saves. The game still runs in it, and helper scripts keep playing there, so it can look like progress. Close one of the tabs.',
    '**With Autosave turned off**, until you save by hand.',
  ] },
  { h: 'Loading a save', b: [
    'Importing a file replaces your game at once, without reloading the page. The time since that file was saved then runs as offline time ({{concept:tick}}).',
    'Every save carries a checksum. A save file edited by hand fails the check: the game refuses it and starts a new game. Keep your own export before you try anything with save files.',
    'Your saves live in this browser only. Another browser or computer has its own save; move it with export and import.',
  ] },
  { h: 'The Codex progress log', b: [
    'The Codex Progress log checks every entry against the game\'s last save. Entries the game never saved are marked "not saved" and leave the totals. In a second tab the Codex records nothing and shows a warning.',
  ] },
] });

// ── 2. Gallery: drums ─────────────────────────────────────────────────────────
const COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'deep-orange', 'amber', 'light-green', 'teal', 'light-blue', 'pink', 'brown', 'lime', 'pink-purple', 'grey']; // store/gallery.js
COLORS.forEach((c, i) => {
  const id = 'cur:gallery_' + c + 'Drum'; if (!BY[id]) return;
  const below = i === 0 ? 'cur:gallery_beauty' : 'cur:gallery_' + COLORS[i - 1];
  const belowDrum = i === 0 ? null : 'cur:gallery_' + COLORS[i - 1] + 'Drum';
  const e = BY[id];
  const sec = e.s.find(x => x.h === 'What it does');
  const keep = (sec ? sec.b : []).filter(x => !/^Each drum (speeds up|gives)|^Drums cascade/.test(x));
  const main = i === 0
    ? ['Each drum gives ×(1 + 0.1 × drums)² to {{cur:gallery_beauty}} gain, and speeds up the canvas of {{cur:gallery_red}} by 10%.']
    : [`Each drum gives +10% to {{cur:gallery_beauty}} gain and +10% to {{${below}}} gain (both multiply), and speeds up the canvas of {{cur:gallery_${c}}} by 10%.`,
      `Drums cascade: each drum also raises the drum capacity of the color below by 1 ({{${belowDrum}}}). So a full drum of a high color lets the drums under it hold more.`];
  setSec(id, 'What it does', [...main, ...keep]);
});
setSec('guide:gallery', 'Climbing colors', [
  'Reaching the next color is what moves a run forward: each new color unlocks upgrades, ideas and a new drum.',
  'The color below usually limits each climb: a conversion needs a lot of it, and it is spent at once. When that color is scarce, keep part of it for the next conversion instead of spending all of it on upgrades. In the Gallery helper\'s 30-day test this gave about 1.5× more of the top color, with the same beauty.',
  'Drums stack on top of this: each drum multiplies beauty and the color below, and raises the drum cap of the color below (see any drum page, e.g. {{cur:gallery_tealDrum}}).',
], 'What to prioritize');

// ── 3. Mining: gas mine ───────────────────────────────────────────────────────
setSec('guide:mining', 'The gas mine', [
  'Each gas mine layer costs about 3× the one before. A run usually stalls around 165–170 m; {{upg:mining_smokeStabilizer}} only unlocks at 170 m, so the last meters before it are the slowest.',
  '{{cur:mining_phosphorus}} only drops at 150 m and deeper, on every 25th meter (150, 175, 200…). The chance per hit grows ×5 every 25 m: 5^((depth − 150) ÷ 25) × 0.000001. No {{cur:mining_smoke}} drops on those layers.',
  'When {{cur:mining_scrap}} runs short, mining a layer below your record pays more than pushing a new one: in the Mining helper\'s 50-day test, mixing phosphorus and scrap farming into the run gave about 7% more {{cur:mining_crystalYellow}} than pushing alone.',
], 'What to prioritize');
setSec('cur:mining_phosphorus', 'How to get it', [
  'Gas giant: breaking rocks at 150 m or deeper on every 25th meter (150, 175, 200…). The chance per hit is 5^((depth − 150) ÷ 25) × 0.000001, so each 25 m down gives ×5.',
  'No {{cur:mining_smoke}} drops on those layers.',
]);

// ── 4. Snowdown ───────────────────────────────────────────────────────────────
{
  const sn = BY['event:snowdown'];
  const st = sn && sn.s.find(x => x.h === 'Strategy');
  if (st) {
    st.b = st.b.map(x => /^Topaz:/.test(x)
      ? 'Topaz: {{upg:event_attackBoost}} and {{upg:event_healthBoost}} (+50% each per level). Worth roughly 26 fights over the event, but buying them only when a fight is out of reach ends up at the same place: in a simulation on a real save, buying all topaz early and buying it only when stuck reached the same fight.'
      : x);
    const add = [
      'Free upgrades ({{upg:event_pineTrees}}, {{upg:event_woolHat}}, {{upg:event_cookies}}) cost about 2× more each level, so they slow down quickly. What keeps your strength growing is winning: every win lets you pick a new producer.',
      'Losing with revenge is part of the plan: a strategy that never fights a hard fight gets stuck with snowballs left over. Waiting for the next free upgrade only pays when a fight costs several snowballs, and not for more than a few hours.',
    ];
    st.b = st.b.filter(x => !add.some(a => a.slice(0, 40) === x.slice(0, 40))).concat(add);
  }
}

// ── hash e gravação ───────────────────────────────────────────────────────────
if (!gbx) {
  const body = JSON.stringify({ ...raw, hash: undefined });
  raw.hash = crypto.createHash('sha1').update(body).digest('hex').slice(0, 12);
}
fs.writeFileSync(file, JSON.stringify(raw));
console.log('learned: ok', gbx ? file : 'data/codex-data.json hash ' + raw.hash);
