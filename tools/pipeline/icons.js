// icons.js — ícone do jogo e "onde fica na tela" para cada verbete (Codex 1.16.0).
// Passo do pipeline depois do farm.js: … → progress → farm → icons.
// Lê data/icon-index.json (gerado por tools/pipeline/icons-extract.py a partir do jogo) e os componentes .vue do jogo
// (GAME_SRC, padrão /root/gooboo/src) para achar em que tela cada moeda é desenhada.
// Uso: node tools/pipeline/icons.js [<pasta-gbx>]  (sem argumento edita data/codex-data.json e recalcula o hash).
// Grava em cada verbete:
//   e.ic = { i: 'mdi-…', c: cor do jogo }            ícone que o jogo desenha para aquilo (ou)
//   e.ic = { card: [[ícone, x, y, tamanho, giro]…], c } a arte da carta (mesmas posições do CardItem.vue)
//   e.wh = { xl: [...], md: [...] }                   onde fica, com os rótulos do jogo; xl = tela larga (≥ 1904 px,
//          layout de colunas), md = tela de computador menor (abas). O app mostra o que vale para a tela do jogador.
//          `[[mdi-x]]` no texto vira o ícone do jogo (as abas podem estar só com ícone, pela configuração do jogo).
// Layouts lidos dos componentes v1.6.3: components/view/{Mining,Village,Horde,Farm,Gallery,…}.vue (blocos xlOnly e mdAndUp).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');
const SRC = process.env.GAME_SRC || '/root/gooboo/src';
const gbx = process.argv[2];
const file = gbx ? path.join(gbx, 'glossary.json') : path.join(ROOT, 'data/codex-data.json');
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const G = gbx ? raw : raw.glossary;
const BY = Object.fromEntries(G.map(e => [e.id, e]));
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/icon-index.json'), 'utf8'));
const LB = D.labels;
const lab = k => LB[k] || k.split('.').pop();
const ico = i => i ? `[[${i}]]` : '';
const tab = (i, k) => `${ico(i)} **${lab(k)}** tab`;
const featName = f => LB['feature.' + f] || f;
const FP = f => { const F = D.feats[f]; return F ? `${ico('mdi-apps')} **${lab('gooboo.features')}** → ${F.main ? lab('gooboo.mainFeatures') : lab('gooboo.sideFeatures')} → ${ico(F.icon)} **${featName(f)}**` : `**${featName(f)}**`; };
const both = t => ({ xl: t, md: t });
const W = (xl, md) => ({ xl, md });
const subName = (f, i) => D.feats[f]?.subNames?.[i] || String(i);

// ---------- lugares de cada tela (xl = colunas, md = abas) ----------
const UPG = tab('mdi-arrow-up-bold', 'gooboo.upgrades'), INV = tab('mdi-inbox', 'gooboo.inventory');
const P = {
  mining: (() => { const M = tab('mdi-pickaxe', 'mining.mine'), DW = tab('mdi-elevator-down', 'mining.depthDweller'); return {
    status: W(`${M}, left column`, M), inv: W(`${M}, middle column`, `${UPG}, left side`), upg: W(`${M}, right column`, `${UPG}, right side`),
    pinv: W(`${DW}, middle column`, `${DW}, left side`), pupg: W(`${DW}, right column`, `${DW}, right side`), ptab: both(DW) }; })(),
  village: (() => { const V = tab('mdi-home-group', 'village.village'), PR = tab('mdi-hands-pray', 'village.pray'); return {
    res: W(`${V}, first column`, `${V}, left side`), jobs: W(`${V}, second column`, `${V}, right side`), craft: W(`${V}, middle columns`, `${V}, right side`),
    build: W(`${V}, third column`, `${UPG}, left side`), upg: W(`${V}, last column`, `${UPG}, right side`),
    offer: both(tab('mdi-candle', 'village.offering.name')), policy: both(tab('mdi-script-text', 'village.policy.name')),
    pinv: W(`${PR}, middle column`, `${PR}, left side`), pupg: W(`${PR}, right column`, `${PR}, right side`), ptab: both(PR) }; })(),
  horde: (() => { const H = tab('mdi-account-group', 'horde.horde'), BP = tab('mdi-passport', 'horde.battlePass.name'), SO = tab('mdi-ghost', 'horde.souls'); return {
    status: W(`${H}, left half`, H), equip: W(`${H}, middle column`, `${UPG}, left side`), upg: W(`${H}, right column`, `${UPG}, right side`),
    heir: both(tab('mdi-necklace', 'horde.heirloom.tabName')), bp: both(BP), trinket: both(`${BP}, left side`),
    pinv: W(`${SO}, middle column`, `${SO}, left side`), pstat: W(`${SO}, left column`, `${SO}, left side`), pupg: W(`${SO}, right column`, `${SO}, right side`), ptab: both(SO) }; })(),
  farm: (() => { const FA = tab('mdi-barn', 'farm.farm'); return {
    field: W('the field, left half of the screen', FA), inv: W('middle column', `${INV}, left side`), upg: W('right column', `${INV}, right side`) }; })(),
  gallery: (() => { const GA = tab('mdi-image-frame', 'gallery.gallery'), SH = tab('mdi-shape-plus', 'gallery.shapes.name'), AU = tab('mdi-gavel', 'gallery.auction'); return {
    idea: W(`${GA}, left column`, GA), inv: W(`${GA}, middle column`, `${UPG}, left side`), upg: W(`${GA}, right column`, `${UPG}, right side`),
    shapes: W(`${SH}, the board`, SH), supg: W(`${SH}, right column`, tab('mdi-arrow-up-bold-circle', 'gallery.shapes.upgrades')),
    pinv: W(`${AU}, middle column`, `${AU}, left side`), pupg: W(`${AU}, right column`, `${AU}, right side`), ptab: both(AU) }; })(),
};
// "Features → Mining → Mine tab, middle column: what"
const at = (f, place, what) => { const p = P[f][place]; return { xl: `${FP(f)} → ${p.xl}${what ? ': ' + what : ''}.`, md: `${FP(f)} → ${p.md}${what ? ': ' + what : ''}.` }; };
const side = (f, rest) => both(`${FP(f)}${rest ? ' → ' + rest : ''}.`);
const add = (e, ...ws) => { const w = e.wh || { xl: [], md: [] }; for (const x of ws) { if (!x) continue; w.xl.push(x.xl); w.md.push(x.md); } e.wh = w; };
const evOf = k => { const kk = k.replace(/^event_/, ''); return Object.keys(D.eventIcon).find(ev => kk.startsWith(ev)); };
const evTab = ev => `${ico(D.eventIcon[ev])} **${LB['event.' + ev + '.name'] || ev}** tab (only while the event runs; the ${ico('mdi-calendar')} **${lab('event.calendar')}** tab shows when)`;
const EVP = require('./event-places.js')(D);
// parte de um evento (inventário, upgrades, …) → linha "onde" com os dois layouts
const evAt = (ev, part, what) => { const w = EVP.place(ev, part, what); return { xl: w.xl[0], md: w.md[0] }; };

// ---------- em que componente cada moeda é desenhada (varredura dos .vue) ----------
const COMP = { 'partial/mining/Inventory.vue': ['mining', 'inv'], 'partial/mining/PrestigeInventory.vue': ['mining', 'pinv'], 'partial/mining/Status.vue': ['mining', 'status'],
  'partial/horde/Status.vue': ['horde', 'status'], 'partial/horde/PrestigeInventory.vue': ['horde', 'pinv'], 'partial/village/Resources.vue': ['village', 'res'],
  'partial/village/PrestigeInventory.vue': ['village', 'pinv'], 'partial/village/OfferingInventory.vue': ['village', 'offer'], 'partial/gallery/Inventory.vue': ['gallery', 'inv'],
  'partial/gallery/PrestigeInventory.vue': ['gallery', 'pinv'], 'partial/gallery/ShapeMinigame.vue': ['gallery', 'shapes'], 'partial/farm/Inventory.vue': ['farm', 'inv'],
  'partial/horde/PlayerStatus.vue': ['horde', 'status'], 'partial/prestige/InventoryTemplate.vue': ['*', 'ptab'], 'view/Treasure.vue': ['side', 'treasure'] };
const compSrc = Object.fromEntries(Object.keys(COMP).map(f => { try { return [f, fs.readFileSync(path.join(SRC, 'components', f), 'utf8')]; } catch { return [f, '']; } }));
// só conta onde a moeda é desenhada: <currency … name="k"> / <consumable … name="k"> ou numa lista literal só de nomes (`currencies: [...]`, `subfeatureCurrencies`, …)
// (price-tag, getters e textos citam a moeda sem desenhá-la).
const drawnIn = (src, k, feat) => { const [, pre, short] = k.match(/^([a-z]+)_(.+)$/) || [, '', k];
  if (new RegExp(`<(currency|consumable)\\b[^>]*\\bname="${k}"`).test(src)) return true;
  const lists = src.match(/\[\s*'[\w]+'(\s*,\s*'[\w]+')*\s*,?\s*\]/g) || []; // listas literais só de nomes
  return lists.some(l => l.includes(`'${k}'`) || (feat === pre && l.includes(`'${short}'`))); };
const curPlaces = k => Object.entries(compSrc).filter(([f, s]) => drawnIn(s, k, COMP[f][0])).map(([f]) => COMP[f]);
// um lugar achado na varredura → linha "onde"
const placeLine = ([f, pl], sfx) => {
  if (f === 'side') return side(pl);
  if (f === '*') { const t = ['mining', 'village', 'horde', 'gallery'].map(x => P[x].ptab.md).join(', '); return both(`The prestige tab of each main feature (${t}), next to the prestige button.`); }
  return suffix(at(f, pl), sfx);
};
// moedas da Horde que só aparecem numa subfeature (blocos `subfeature === 0` / `=== 1` do Status.vue)
const HORDE_SUB = (() => { const src = compSrc['partial/horde/Status.vue'], o = {}; const a = src.indexOf('v-if="subfeature === 0" class="d-flex flex-wrap justify-center">'), b = src.indexOf('v-else-if="subfeature === 1"', a), c = src.indexOf('</div>', b);
  if (a < 0 || b < 0) return o; for (const m of src.slice(a, b).matchAll(/name="(horde_\w+)"/g)) o[m[1]] = 0; for (const m of src.slice(b, c).matchAll(/name="(horde_\w+)"/g)) o[m[1]] = 1; return o; })();
// moedas que só aparecem numa subfeature: listas por subfeature do Inventory.vue do Mining (+ ores e barras, só na mina
// principal) e as categorias da Village (Resources.vue: comida, mental e loot só em Workers; special ingredients só no guild)
const MINE_SUB = (() => { const m = compSrc['partial/mining/Inventory.vue'].match(/subfeatureCurrencies:\s*\[([\s\S]*?)\]\s*\]/); if (!m) return {}; const o = {}; m[1].split(/\]\s*,\s*\[/).forEach((part, i) => { for (const x of part.match(/'([\w]+)'/g) || []) o[x.slice(1, -1)] = i; }); return o; })();
for (const k of D.mineSub?.ore || []) MINE_SUB['mining_' + k] = 0;
for (const k of D.mineSub?.bar || []) MINE_SUB['mining_' + k] = 0;
const curSub = (k, c) => {
  if (c.feature === 'mining' && MINE_SUB[k] !== undefined) return ` (only while ${subName('mining', MINE_SUB[k])} is open)`;
  if (c.feature === 'horde' && HORDE_SUB[k] !== undefined) return ` (only while ${subName('horde', HORDE_SUB[k])} is open${k === 'horde_lockpick' ? ', with the ' + (BY['class:pirate']?.n || 'Pirate') + ' class' : ''})`;
  if (c.feature === 'village') { if (['food', 'mental', 'loot'].includes(c.subtype) || k === 'village_coin') return ` (only while ${subName('village', 0)} is open)`; if (c.subtype === 'specialIngredient' || k === 'village_copperCoin') return ` (only while ${subName('village', 1)} is open)`; }
  return '';
};
const suffix = (w, sfx) => sfx ? { xl: w.xl.replace(/\.$/, sfx + '.'), md: w.md.replace(/\.$/, sfx + '.') } : w;
const PAGES = ' (maxed upgrades leave the list; the list can have more than one page)';

let nIc = 0, nWh = 0;
const setIc = (e, i, c) => { if (!i) return; e.ic = { i, ...(c ? { c } : {}) }; nIc++; };
for (const e of G) {
  const [p, ...rest] = e.id.split(':'); const k = rest.join(':');
  if (['sditem', 'bflower', 'bgene', 'candle', 'sfbuild', 'sftile', 'fish', 'rod', 'bait', 'fishloc', 'weather', 'potion'].includes(p)) continue; // feitos pelo events.js
  delete e.ic; delete e.wh;
  try {
    switch (p) {
      case 'feat': { const F = D.feats[k]; if (!F) break; setIc(e, F.icon); add(e, both(`${FP(k)}.`)); break; }
      case 'sub': { const [f, s] = k.split('.'); const F = D.feats[f]; if (!F) break; setIc(e, F.icon);
        const pt = P[f]?.ptab; add(e, both(`${FP(f)}${+s ? '' : ''}.`), pt ? { xl: `You pick ${subName(f, +s)} or ${subName(f, +s ? 0 : 1)} in the ${pt.xl} before you prestige ${featName(f)}.`, md: `You pick ${subName(f, +s)} or ${subName(f, +s ? 0 : 1)} in the ${pt.md} before you prestige ${featName(f)}.` } : null); break; }
      case 'prestige': { const [f] = k.split('.'); const pt = P[f]?.ptab; if (pt) { const i = pt.xl.match(/\[\[(mdi-[\w-]+)\]\]/)[1]; setIc(e, i); add(e, at(f, 'ptab', 'the prestige button, what you get and what resets')); }
        else if (f === 'farm') add(e, at('farm', 'inv', 'select a crop; its card has the prestige button')); break; }
      case 'cur': { const c = D.cur[k]; if (!c) break; setIc(e, c.icon, c.color);
        const f = c.feature; const found = curPlaces(k); const sfx = curSub(k, c);
        if (k === 'school_goldenDust') add(e, both(`Top bar of the game: the ${ico('mdi-timer-sand-full')} **${lab('hourglass.title')}** (hover it to see the amount, click it to spend).`));
        else if (f === 'gem') { add(e, side('gem')); for (const fp of found) add(e, placeLine(fp, sfx)); }
        else if (found.length) { for (const fp of found) add(e, placeLine(fp, sfx)); }
        else if (f === 'event') { const ev = D.eventIcon[c.type] ? c.type : evOf(k);
          if (c.type === 'token') add(e, ev ? evAt(ev, 'inv', `the event's currencies; you spend it in the ${ico('mdi-store')} **${lab('event.rewards')}** tab`) : side('event', `${ico('mdi-store')} **${lab('event.rewards')}** tab (the event shop)`));
          else add(e, ev ? evAt(ev, 'inv') : side('event')); }
        else if (f === 'mining') add(e, suffix(at('mining', c.type === 'prestige' ? 'pinv' : 'inv'), sfx));
        else if (f === 'village') add(e, suffix(at('village', c.type === 'prestige' ? 'pinv' : 'res'), sfx));
        else if (f === 'horde') add(e, at('horde', c.type === 'prestige' ? 'pinv' : 'status'));
        else if (f === 'farm') add(e, at('farm', 'inv'));
        else if (f === 'gallery') add(e, at('gallery', c.type === 'shape' ? 'shapes' : c.type === 'prestige' ? 'pinv' : 'inv'));
        else if (D.feats[f]) add(e, side(f));
        break; }
      case 'cons': { const c = D.cons[k]; if (!c) break; setIc(e, c.icon, c.color); const f = k.split('_')[0]; const found = curPlaces(k);
        if (f === 'farm') add(e, at('farm', 'inv', 'pick a crop in the list first; the fertilizers that fit it show up under the list'));
        else if (found.length) for (const fp of found) add(e, placeLine(fp, k === 'mining_goldenHammer' ? ` (pickaxe crafting, only while ${subName('mining', 0)} is open)` : k === 'village_ingredientBox' ? ` (only while ${subName('village', 1)} is open)` : k === 'horde_manaPotion' ? ', under your fighter when it has mana' : ''));
        else if (f === 'treasure') add(e, side('treasure', 'when you look at a treasure (modifiers)'));
        else if (D.feats[f]) add(e, side(f));
        break; }
      case 'upg': { const u = D.upg[k]; if (!u) break; setIc(e, u.icon); const f = u.feature; const sub = D.feats[f]?.subs?.length && u.type === 'regular' ? ` (only while ${subName(f, u.subfeature)} is open)` : '';
        if (u.type === 'premium') add(e, side('gem', `pick **${featName(f)}** in the **${lab('gooboo.feature')}** list of the shop${PAGES}`));
        else if (u.type === 'building') add(e, suffix(at('village', 'build', 'buildings list'), ` (only while ${subName('village', 0)} is open; maxed buildings leave the list, and it can have more than one page)`));
        else if (u.type === 'prestige' && P[f]?.pupg) add(e, suffix(at(f, 'pupg'), PAGES));
        else if (u.type === 'shape') add(e, suffix(at('gallery', 'supg'), PAGES));
        else if (f === 'event') { const ev = u.type.replace(/Producer$/, ''); add(e, /Producer$/.test(u.type) ? evAt(ev, 'inv', 'the producer list') : evAt(ev, 'upg')); }
        else if (P[f]?.upg) add(e, suffix(at(f, 'upg'), sub ? sub.replace(/\)$/, '; maxed upgrades leave the list, and it can have more than one page)') : PAGES));
        break; }
      case 'crop': { const c = D.crop[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('farm', 'inv', 'the crop and building list under the currencies (pick it, then click an empty field)'), at('farm', 'field', 'where it grows')); break; }
      case 'gene': { const c = D.gene[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('farm', 'inv', 'pick a crop in the list; its card below lists the genes (they unlock with the crop level)')); break; }
      case 'fbuild': { const c = D.fbuild[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('farm', 'inv', 'the crop and building list under the currencies, while you still have some to place (pick it, then click an empty field)'), at('farm', 'field', 'once placed')); break; }
      case 'idea': { const c = D.idea[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('gallery', 'idea', 'idea list')); break; }
      case 'shape': { const c = D.shape[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('gallery', 'shapes', c.special ? 'a special shape: it only shows up on the board now and then' : '')); break; }
      case 'area': { const c = D.area[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('horde', 'status', `area map (only in ${subName('horde', 1)})`)); break; }
      case 'class': { const c = D.class[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('horde', 'bp', 'class list with its quests'), at('horde', 'pstat', `pick the class for the next ${subName('horde', 1)} run`)); break; }
      case 'heir': { const c = D.heir[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('horde', 'heir')); break; }
      case 'equip': { const c = D.equip[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('horde', 'equip', `equipment list (only while ${subName('horde', 0)} is open)`)); break; }
      case 'sigil': { const c = D.sigil[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('horde', 'status', 'under the enemy, while you fight')); break; }
      case 'trinket': { const c = D.trinket[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('horde', 'trinket', 'trinket list')); break; }
      case 'tower': add(e, at('horde', 'status', `the ${lab('horde.tower.name')} button above the fight`)); break;
      case 'glyph': { const c = D.glyph[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, side('relic', `${ico('mdi-bank')} **${lab('relic.museum')}** tab`)); break; }
      case 'relic': { const c = D.relic[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, side('relic', `${ico('mdi-ring')} **${lab('relic.relics')}** tab`)); break; }
      case 'tre': { const c = D.tre[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, side('treasure', 'on your treasures (each treasure shows its effects)')); break; }
      case 'craft': { const c = D.craft[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('village', 'craft', `crafting list (only in ${subName('village', 1)})`)); break; }
      case 'policy': { const c = D.policy[k]; if (!c) break; setIc(e, c.icon, c.color); add(e, at('village', 'policy')); break; }
      case 'job': add(e, at('village', 'jobs', `job list (only in ${subName('village', 0)})`)); break;
      case 'offer': { const c = D.cur['village_' + k]; if (c) setIc(e, c.icon, c.color); add(e, at('village', 'offer')); break; }
      case 'beacon': { const c = D.beacon[k]; if (!c) break; setIc(e, 'mdi-spotlight', c.color); add(e, at('mining', 'status', 'beacon map under the depth (the spotlight shows the beacon of the current depth)')); break; }
      case 'smelt': { const c = D.cur[D.smelt[k]?.output]; if (c) setIc(e, c.icon, c.color); add(e, suffix(at('mining', 'inv', `${lab('mining.smeltery')}, at the bottom`), ` (only while ${subName('mining', 0)} is open)`)); break; }
      case 'enh': { const c = D.cur['mining_' + k]; if (c) setIc(e, c.icon, c.color); add(e, suffix(at('mining', 'inv', `bar row; click a bar to pick it for the ${lab('mining.enhancement.title')} below`), ` (only while ${subName('mining', 0)} is open)`)); break; }
      case 'card': { const c = D.card[k]; if (!c) break; if (c.icons.length) { e.ic = { card: c.icons.map(x => [x.icon, x.x, x.y, x.size || 1, x.rotate || 0]), c: c.color }; nIc++; }
        const col = c.collection && BY['col:' + c.collection] ? BY['col:' + c.collection].n : null;
        add(e, side('card', col ? `the **${col}** collection (open it in the list)` : 'collection list'), c.feature !== 'event' && P[c.feature]?.ptab ? at(c.feature, 'ptab', 'equip it for the next run before you prestige') : null); break; }
      case 'pack': add(e, side('card', `**${lab('card.cardPack')}** list at the top, then Buy`)); break;
      case 'col': add(e, side('card', 'collection list (click it to open the cards)')); break;
      case 'ach': { const a = D.ach[k]; if (!a) break; setIc(e, 'mdi-trophy'); const f = a.feature; add(e, side('achievement', f === 'meta' ? `${ico('mdi-earth')} **${featName('meta')}** tab` : `${ico(D.feats[f]?.icon)} **${featName(f)}** tab`)); break; }
      case 'book': { const b = D.book[k]; if (!b) break; setIc(e, 'mdi-book'); add(e, side('school', `${ico('mdi-book')} **${lab('school.library')}** tab → ${ico(D.feats[b.feature]?.icon)} ${featName(b.feature)}${D.feats[b.feature]?.subs?.length ? ' (' + subName(b.feature, b.subfeature) + ')' : ''}`)); break; }
      case 'subject': add(e, side('school', `${ico('mdi-school')} **${lab('school.school')}** tab`)); break;
      case 'note': { const n = D.note[k]; if (!n) break; add(e, side('note', n.feature === 'meta' ? `the ${ico('mdi-earth')} ${featName('meta')} row` : `the ${ico(D.feats[n.feature]?.icon)} ${featName(n.feature)} row`)); break; }
      case 'gen': { const i = D.generalIcon[k]; setIc(e, i); add(e, side('general', `${ico(i)} **${LB['general.' + k + '.name'] || k}** tab`)); break; }
      case 'quest': { const g = k.split('.')[0]; const i = D.generalIcon[g]; setIc(e, i); add(e, side('general', `${ico(i)} **${LB['general.' + g + '.name'] || g}** tab → click the questline to open its steps`)); break; }
      case 'event': { const i = D.eventIcon[k]; setIc(e, i); break; } // a página do evento já diz onde ele fica
    }
  } catch (err) { console.warn('icons:', e.id, err.message); }
  if (e.wh) nWh++;
}

if (!gbx) { const body = JSON.stringify({ ...raw, hash: undefined }); raw.hash = crypto.createHash('sha1').update(body).digest('hex').slice(0, 12); }
fs.writeFileSync(file, JSON.stringify(raw));
const noIcon = {}; for (const e of G) if (!e.ic) { const p = e.id.split(':')[0]; noIcon[p] = (noIcon[p] || 0) + 1; }
console.log(`icons: ok · ${nIc} icons · ${nWh} with where`, gbx ? file : 'hash ' + raw.hash);
console.log('without icon:', JSON.stringify(noIcon));
