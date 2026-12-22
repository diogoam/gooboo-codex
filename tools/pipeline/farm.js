// farm.js — fertilizantes (inclui Supplements) e crops especiais (Codex 1.15.0).
// Passo do pipeline depois do progress.js: … → keep → subfeat → progress → farm.
// Lê data/farm-index.json (gerado por tools/pipeline/farm-extract.py a partir do jogo).
// Uso: node tools/pipeline/farm.js [<pasta-gbx>]  (sem argumento edita data/codex-data.json e recalcula o hash).
// Regras do jogo (v1.6.3, conferidas no código):
//   • store/farm.js `plantCrop`: o fertilizante só entra se for type 'all' ou do mesmo tipo da crop; a tela
//     (components/partial/farm/Inventory.vue) só mostra fertilizantes 'special' (Supplements) para crops especiais e
//     não mostra os 'all' para elas.
//   • `cropFertilizerCost`: unidades por plantio = ceil(min(grow, 2880)^0.4 × max((grow/2880)^0.9, 1) × 0.12), giant ×
//     giantMult (especial) ou × (0.75·(giantMult−1)+1) (normal). `consumable/priceMultiple`: usa o estoque primeiro e
//     compra o que falta pelo preço por unidade; sem preço (Potato water, Rose water, Supplements XXL) só do estoque.
//   • Crop especial: na colheita não dá crops, gold nem rare drop (bloco `crop.type !== 'special'`); só exp: 1 por
//     colheita, giantMult se gigante; exp do próximo nível = baseExp × (0,25·nível + 1) × 1,15^nível; o nível aplica o
//     `specialEffect`; não conta no Global level (`updateCropGlobalLevel`); sem care stats, sprinkler nem overgrow.
//   • Gene Fertile (`farmFertileBoost`): fertilizante pago em sapphire dá crop gain ×(1 + 0,3 × preço em sapphire).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');
const gbx = process.argv[2];
const file = gbx ? path.join(gbx, 'glossary.json') : path.join(ROOT, 'data/codex-data.json');
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const G = gbx ? raw : raw.glossary;
const BY = Object.fromEntries(G.map(e => [e.id, e]));
const F = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/farm-index.json'), 'utf8'));

const ref = id => BY[id] ? `{{${id}}}` : id.split(':')[1];
const num = v => String(+(+v).toPrecision(4));
const setSec = (e, h, b) => { const i = e.s.findIndex(x => x.h === h); if (i >= 0) e.s[i].b = b; else e.s.push({ h, b }); };
const dur = m => { const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mi = m % 60; return [d && d + 'd', h && h + 'h', mi && mi + 'min'].filter(Boolean).join(' ') || '0min'; };
const priceTxt = p => Object.entries(p || {}).map(([c, v]) => `${num(v)} ${ref('cur:' + c)}`).join(' + ');
const crops = Object.entries(F.crops);
const special = crops.filter(([, c]) => c.type === 'special').map(([k]) => k);
const TYPES = { vegetable: 'vegetable', berry: 'berry', grain: 'grain', flower: 'flower' };
const fitsCrop = (f, c) => f.type === 'special' ? c.type === 'special' : f.type === 'all' ? c.type !== 'special' : c.type === f.type;
const EFF = {
  farmGrow: v => `Grow time ÷${num(1 / v)} (the crop is ready ${num(1 / v)}× faster)`,
  farmOvergrow: v => v === 1 ? `${ref('mult:farmOvergrow')} unchanged (×1)` : `${ref('mult:farmOvergrow')} ×${num(v)}`,
  farmCropGain: v => v === 0 ? `${ref('mult:farmCropGain')} ×0: the harvest gives no crops` : `${ref('mult:farmCropGain')} ×${num(v)}`,
  farmExperience: v => `${ref('mult:farmExperience')} ×${num(v)}`,
  farmGoldChance: v => v === 0 ? `${ref('mult:farmGoldChance')} ×0: no gold` : `${ref('mult:farmGoldChance')} ×${num(v)}`,
  farmRareDropChance: v => v === 0 ? `${ref('mult:farmRareDropChance')} ×0: no rare drops` : `${ref('mult:farmRareDropChance')} ×${num(v)}`,
};
const fertIds = Object.keys(F.fert).map(k => 'cons:farm_' + k);
BY['concept:fertilizer'] = BY['concept:fertilizer'] || { id: 'concept:fertilizer' }; // links resolve before the page is built (step 2)

// ── 1. cada fertilizante ──────────────────────────────────────────────────────
let fixed = 0;
for (const [k, f] of Object.entries(F.fert)) {
  const e = BY['cons:farm_' + k]; if (!e) { console.warn('no page cons:farm_' + k); continue; }
  const fits = crops.filter(([, c]) => fitsCrop(f, c)).map(([ck]) => ck);
  const scope = f.type === 'all' ? 'every crop except the special ones'
    : f.type === 'special' ? `special crops only: ${special.map(c => ref('crop:' + c)).join(', ')}`
    : `${TYPES[f.type] || f.type} crops only: ${fits.map(c => ref('crop:' + c)).join(', ')}`;
  setSec(e, 'What it is', [
    `A fertilizer for ${scope}. You pick it before planting, and it changes that planting only. More in ${ref('concept:fertilizer')}.`,
    ...(f.type === 'special' ? ['The game only offers Supplements when you plant a special crop, and never offers them for normal crops.'] : []),
    ...(f.type === 'all' ? ['The game does not offer it when you plant a special crop: those only take Supplements.'] : []),
  ]);
  const eff = Object.entries(f.effect).map(([m, v]) => (EFF[m] ? EFF[m](v) : `${m} ×${num(v)}`) + '.');
  if (f.price && f.price.gem_sapphire && f.type !== 'special') eff.push(`With the ${ref('gene:fertile')} gene, it also gives crop gain ×${num(1 + 0.3 * f.price.gem_sapphire)} (1 + 0.3 × its sapphire price).`);
  setSec(e, 'What it does', eff);
  const how = [];
  if (f.found) how.push('Available from the start.');
  for (const s of f.from) how.push(`Unlocked by ${ref('upg:' + s.upg)} level ${s.lvl}.`);
  for (const d of f.drops) how.push(`Rare drop when you harvest ${ref('crop:' + d.crop)}: ${d.value} per drop, base chance ${num(d.chance)}${d.chance < 0 ? ` (negative: it only drops once your base ${ref('mult:farmRareDropChance')} is above ${num(-d.chance)})` : ''}.`);
  if (!f.price && !f.drops.length && !f.from.length && !f.found) how.push('Nothing gives it in this version of the game (v1.6.3): it has no price, no drop and no upgrade. It is probably for a future update.');
  if (f.price) how.push(`Price: ${priceTxt(f.price)} per unit. Units you own are used first; the game buys the rest when you plant.`);
  else how.push('It cannot be bought: you can only use the units you have.');
  setSec(e, 'How to get it', how);
  const per = fits.map(c => { const cc = F.crops[c]; const tot = f.price ? Object.entries(f.price).map(([cur, v]) => `${num(v * cc.fc)} ${ref('cur:' + cur)}`).join(' + ') : null; return `${ref('crop:' + c)}: ${cc.fc} per planting${cc.fcGiant ? `, ${cc.fcGiant} for a giant one` : ''}${tot ? ` (${tot} if you have none)` : ''}`; });
  setSec(e, 'Cost', ['Each planting uses more units the longer the crop takes to grow: ceil(min(grow time, 2880 min)^0.4 × max((grow time ÷ 2880)^0.9, 1) × 0.12). A giant planting uses more.', ...per]);
  fixed++;
}

// ── 2. verbete novo: concept:fertilizer ───────────────────────────────────────
const rows = Object.entries(F.fert).map(([k, f]) => `${ref('cons:farm_' + k)} — ${f.type === 'all' ? 'all normal crops' : f.type === 'special' ? 'special crops' : f.type + ' crops'} · ${Object.entries(f.effect).map(([m, v]) => m === 'farmGrow' ? `grow ÷${num(1 / v)}` : `${m.replace(/^farm/, '').replace(/([A-Z])/g, ' $1').trim().toLowerCase()} ×${num(v)}`).join(', ')} · ${f.found ? 'from the start' : f.from.length ? f.from.map(s => ref('upg:' + s.upg)).join(', ') : f.drops.length ? 'rare drop of ' + f.drops.map(d => ref('crop:' + d.crop)).join(', ') : 'not obtainable yet'}${f.price ? ' · ' + priceTxt(f.price) + ' each' : ''}`);
const conc = {
  id: 'concept:fertilizer', c: 'Concept', n: 'Fertilizers and Supplements', k: 'fertilizer', f: 'farm', d: null, col: null, al: ['supplements', 'fertilizer', 'fertilizers'],
  s: [
    { h: 'What it is', b: [
      `In the ${ref('feat:farm')}, you can pick one fertilizer before you plant. It changes only that planting: grow time, crop gain, gold, rare drops, exp or overgrow.`,
      'Each fertilizer works on one kind of crop: “all” fertilizers on every normal crop, typed ones (vegetable, berry, grain, flower) on that type only, and **Supplements** on special crops only. Supplements only make the crop grow faster.',
      'A planting uses a number of units that grows with the crop’s grow time (a giant planting uses more). Units you own are used first; the game buys the rest at the unit price when you plant. Fertilizers with no price (Potato water, Rose water) can only come from rare drops.',
      `With the ${ref('gene:fertile')} gene, a fertilizer paid in sapphires also raises crop gain by 0.3× its sapphire price.`,
    ] },
    { h: 'All fertilizers', b: rows },
    { h: 'Special crops', b: [`Special crops (${special.map(c => ref('crop:' + c)).join(', ')}) give no crops, gold or rare drops: only crop exp, and their level gives a bonus. They only take Supplements.`] },
  ],
};
{ const i = G.findIndex(x => x.id === conc.id); if (i >= 0) G[i] = conc; else G.push(conc); BY[conc.id] = conc; }

// ── 3. crops especiais ────────────────────────────────────────────────────────
const supp = Object.entries(F.fert).filter(([, f]) => f.type === 'special').map(([k]) => ref('cons:farm_' + k));
for (const k of special) {
  const e = BY['crop:' + k]; if (!e) continue; const c = F.crops[k];
  setSec(e, 'What it is', [
    `A special crop: a harvest gives no crops, no gold and no rare drops. It only gives crop exp${c.special.length ? ', and its level gives the special effect below' : ''}.`,
    `Grows in ${dur(c.grow)}${c.giantGrow ? ` (giant: ${dur(c.giantGrow)})` : ''}. Planting it costs ${priceTxt(c.cost)}.`,
    `Each harvest gives 1 crop exp${c.giantMult ? ` (a giant harvest gives ${c.giantMult})` : ''}; gene and building boosts to exp do not apply.`,
    `Exp for the next level: ${c.baseExp} × (0.25 × level + 1) × 1.15^level (level 0: ${c.expNext[0]}, level 1: ${c.expNext[1]}, level 5: ${c.expNext[2]}, level 10: ${c.expNext[3]}).`,
    `It does not count for your ${ref('concept:gl')}, has no care stats, and sprinklers and overgrow do not work on it.`,
    `Only Supplements can be used on it: ${supp.join(', ')}. More in ${ref('concept:fertilizer')}.`,
    ...(c.special.length ? [] : ['It has no special effect in this version of the game (v1.6.3): its level gives nothing.']),
  ]);
  setSec(e, 'What it does', c.special.length ? ['Special crop: its level gives the special effect below, for every crop in the Farm.'] : ['Nothing in v1.6.3 besides its own level.']);
  fixed++;
}
// moedas de semente especial: só aparecem como prêmio depois de achar a semente
for (const [cur, crop] of [['farm_mixedSeeds', 'wildflower'], ['farm_cactusSeed', 'cactus'], ['farm_ancientSeed', 'ancientFern']]) {
  const e = BY['cur:' + cur]; if (!e) continue; const s = e.s.find(x => x.h === 'How to get it'); const line = `These prizes only show up after you have unlocked the ${ref('crop:' + crop)} seed.`;
  if (s && !s.b.includes(line)) s.b.unshift(line);
}
// crops normais: que fertilizantes aceitam
for (const [k, c] of crops) {
  if (c.type === 'special') continue; const e = BY['crop:' + k]; if (!e) continue;
  const ok = Object.entries(F.fert).filter(([, f]) => fitsCrop(f, c)).map(([fk]) => ref('cons:farm_' + fk));
  setSec(e, 'Fertilizers it can use', [`${ok.join(', ')}. Each planting uses ${c.fc} unit${c.fc > 1 ? 's' : ''}${c.fcGiant ? ` (${c.fcGiant} for a giant one)` : ''}. More in ${ref('concept:fertilizer')}.`]);
}

if (!gbx) { const body = JSON.stringify({ ...raw, hash: undefined }); raw.hash = crypto.createHash('sha1').update(body).digest('hex').slice(0, 12); }
fs.writeFileSync(file, JSON.stringify(raw));
console.log(`farm: ok · ${fixed} pages`, gbx ? file : 'hash ' + raw.hash);
