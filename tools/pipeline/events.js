// events.js — verbetes das coisas de cada evento (Codex 1.17.0; lugares por layout em event-places.js desde a 1.17.1).
// Passo do pipeline depois do icons.js: … → farm → icons → events (o events.js põe ícone e "onde" nos verbetes que cria).
// Lê data/event-index.json (gerado por tools/pipeline/events-extract.py a partir do jogo).
// Uso: node tools/pipeline/events.js [<pasta-gbx>]  (sem argumento edita data/codex-data.json e recalcula o hash).
// Regras do jogo (v1.6.3, conferidas no código):
//   • Snowdown (store/snowdown.js): cada vitória dá um produtor à escolha; itens/pets: vitória nas 5 primeiras lutas e a cada
//     5ª até a 50ª (`winItemGain`), "Buy item" com snow (1000·(10n+10)^n, n = já comprados) ou topaz (100 + 10n), "Reroll"
//     troca um item por outro por 30 snowballs; produtores nunca saem nos sorteios; no máx. 3 pets; até a 1ª vitória contar (o sorteio dela incluído) só pets.
//     Efeito de item = valor no nível = quantidade que você tem.
//   • Bloom (store/bloom.js, js/modules/event/bloom/tick.js): flor comprada com humus (tier 0); valor = baseValue × 1,75^tier
//     (× 3 com Valuable) × Blossom gain; tier novo recorde de uma flor dá tokens × tier; gene: 10% por flor nascida (20% com
//     Mutating), no máx. 3 genes.
//   • Cinders (store/cinders.js, tick.js): uma vela por vez, paga em wax; enquanto queima a luz vale × (1 + (lightMult − 1) ×
//     Candle power); soot ao acabar.
//   • Summer festival (store/summerFestival.js, SummerFestivalIsland.vue): building liberado quando o nível máximo do Main stage
//     (`summerFestivalMaxStage`) ≥ stageLevel; preço e tempo por nível; efeito usa o nível − 1.
//   • Weather chaos (store/weatherChaos.js): peixe só com power ≥ minPower e o clima certo (condição null = qualquer); peso
//     cresce até 2× minPower; tamanho até size × Max fish size; recorde de tamanho dá tokens; vara: tesouro (power > 75·2^k) ou
//     400 + 150n topaz; isca: tesouro (+1 pilha) ou 90 cloud (+10 pilhas); próximo local: tesouro com power ≥ minPower.
//   • Night hunt (store/nightHunt.js): receita sorteada por evento; acertar a receita no ritual sobe a poção de nível.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');
const gbx = process.argv[2];
const file = gbx ? path.join(gbx, 'glossary.json') : path.join(ROOT, 'data/codex-data.json');
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const G = gbx ? raw : raw.glossary;
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/event-index.json'), 'utf8'));
const I = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/icon-index.json'), 'utf8'));
const PFX = ['sditem', 'bflower', 'bgene', 'candle', 'sfbuild', 'sftile', 'fish', 'rod', 'bait', 'fishloc', 'weather', 'potion'];
for (let i = G.length - 1; i >= 0; i--) if (PFX.includes(G[i].id.split(':')[0])) G.splice(i, 1); // idempotente
const BY = Object.fromEntries(G.map(e => [e.id, e]));
const ref = id => BY[id] ? `{{${id}}}` : id.split(':').slice(1).join(':');
const num = v => v === null || v === undefined ? '?' : Math.abs(v) >= 1e6 ? (+v).toExponential(2).replace('e+', 'e') : String(+(+v).toPrecision(4));
const dur = s => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return [d && d + 'd', h && h + 'h', m && m + 'min', x && x + 's'].filter(Boolean).join(' ') || '0s'; };
const cur = k => BY['cur:' + k] ? `{{cur:${k}}}` : (D.curName[k] || k);
const price = p => Object.entries(p || {}).map(([k, v]) => `${num(v)} ${cur(k)}`).join(' + ') || 'free';
const lc = s => s.charAt(0).toLowerCase() + s.slice(1);
const multRef = n => {
  if (BY['mult:' + n]) return `{{mult:${n}}}`;
  const m = n.match(/^currency([A-Z][a-z]+)([A-Z]\w*?)(Gain|Cap)$/);
  if (m) { const k = `${m[1].toLowerCase()}_${m[2][0].toLowerCase()}${m[2].slice(1)}`; return `${cur(k)} ${m[3] === 'Gain' ? 'gain' : 'capacity'}`; }
  return D.sfEff[n] || D.mult[n] || n;
};
const effTxt = (e, i = 0) => { const v = e.v[i]; if (v === null || v === undefined) return null; return e.type === 'mult' ? `×${num(v)} ${multRef(e.name)}` : (e.type === 'base' || e.type === 'bonus') ? `+${num(v)} ${multRef(e.name)}` : `${multRef(e.name)}: ${num(v)}`; };
const LB = I.labels, ico = i => i ? `[[${i}]]` : '';
const evName = ev => LB['event.' + ev + '.name'] || ev;
const EVP = require('./event-places.js')(I);
// onde fica: a parte do evento (event-places.js tem as colunas/abas de cada layout) + o que procurar ali
const evPath = (ev, part, what) => EVP.place(ev, part, what);
const evRef = ev => ref('event:' + ev);
let made = 0;
const mk = (id, c, n, k, o) => { const e = { id, c, n, k, f: 'event', s: [], ...o }; G.push(e); BY[id] = e; made++; return e; };
const sec = (e, h, b) => { b = b.filter(Boolean); if (b.length) e.s.push({ h, b }); };
// os ids precisam existir antes dos textos (links entre verbetes deste passo)
const NAMES = [];
for (const [k, x] of Object.entries(D.sd)) NAMES.push(['sditem:' + k, 'Snowdown item', x.name || x.petName || k, k]);
for (const [k, x] of Object.entries(D.bf)) NAMES.push(['bflower:' + k, 'Bloom flower', x.name, k]);
for (const [k, x] of Object.entries(D.bg)) NAMES.push(['bgene:' + k, 'Bloom gene', x.name, k]);
for (const [k, x] of Object.entries(D.cc)) NAMES.push(['candle:' + k, 'Cinders candle', x.name, k]);
for (const [k, x] of Object.entries(D.sfb)) NAMES.push(['sfbuild:' + k, 'Summer festival building', x.name, k]);
for (const [k, x] of Object.entries(D.sft)) NAMES.push(['sftile:' + k, 'Summer festival tile', x.name, k]);
for (const [k, x] of Object.entries(D.wf)) NAMES.push(['fish:' + k, 'Fish', x.name, k]);
for (const [k, x] of Object.entries(D.wr)) NAMES.push(['rod:' + k, 'Fishing rod', `${D.wrLabel}: ${x.name}`, k]); // forma do jogo (tooltip da vara)
for (const [k, x] of Object.entries(D.wb)) NAMES.push(['bait:' + k, 'Bait', x.name, k]);
for (const [k, x] of Object.entries(D.wl)) NAMES.push(['fishloc:' + k, 'Fishing location', x.name, k]);
const WNAME = k => k.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, c => c.toUpperCase());
for (const k of Object.keys(D.ww)) NAMES.push(['weather:' + k, 'Weather', WNAME(k), k]);
for (const [k, x] of Object.entries(D.np)) NAMES.push(['potion:' + k, 'Potion', x.name, k]);
const ENT = {}; for (const [id, c, n, k] of NAMES) ENT[id] = mk(id, c, n, k, {});

// ---------- Snowdown ----------
const SDT = { producer: 'Producer', pet: 'Pet', petBoost: 'Pet item', tank: 'Item (tank)', crit: 'Item (critical hits)', regular: 'Item' };
const STAT = { attack: 'attack', health: 'health', defense: 'defense', critRating: 'crit rating', blockRating: 'block rating' };
for (const [k, x] of Object.entries(D.sd)) {
  const e = ENT['sditem:' + k]; e.ic = { i: x.icon }; e.wh = evPath('snowdown', 'main', x.type === 'producer' ? 'the producer list (the ones you own; after a win you pick a new one there)' : 'your item list (only the ones you own; new ones are offered there after a win or with Buy item)'); if (x.desc) e.d = x.desc;
  sec(e, 'What it is', [`${SDT[x.type] || 'Item'} in the ${evRef('snowdown')} event.`, x.max ? `You can have at most ${x.max}.` : null, x.type === 'pet' ? 'Pets fight next to you; you can have at most 3 pets at once.' : null]);
  const eff = x.effect.length ? x.lvls.map((l, i) => `With ${l}: ${x.effect.map(ef => effTxt(ef, i)).filter(Boolean).join(', ')}`) : [];
  const pet = x.pet ? [`Base stats: ${Object.entries(STAT).map(([s, n]) => `${num(x.pet[s])} ${n}`).join(', ')}.`] : [];
  sec(e, 'What it does', [...pet, ...eff, !eff.length && !pet.length && !x.desc ? 'No effect of its own in this version.' : null, x.type === 'producer' ? 'Each one you own raises the level of this producer: the value uses how many you have.' : (eff.length ? 'The value uses how many copies you own.' : null)]);
  sec(e, 'How to get it', x.type === 'producer'
    ? [`Win a snowball fight (${num(D.sdConst.fightCost)} ${cur('event_snowball')} each): every win lets you pick a producer.`, 'Producers never show up in the item draws.']
    : [`A win in one of your first 5 fights, and every 5th fight up to the 50th, lets you pick 1 of 3 random items.`, `You never get more than 3 pets: with 3, pets leave the picks.`, `**Buy item** gives 1 of 3 random items: ${cur('event_snow')} (1000 × (10n + 10)^n, n = items already bought with snow this event) or ${cur('gem_topaz')} (100 + 10n, n = items already bought with topaz; a separate count).`, `**Reroll** (${num(D.sdConst.rerollCost)} ${cur('event_snowball')}) trades an item you own for 1 of 3 others.`, x.type === 'pet' ? 'Until your first win counts, only pets are offered (the pick after your first win included).' : 'Not offered until your first win counts: the pick after your first win, and any Buy item before it, offer only pets.']);
}
// ---------- Bloom ----------
for (const [k, x] of Object.entries(D.bf)) {
  const e = ENT['bflower:' + k]; e.ic = { i: x.icon, c: x.color }; e.col = x.color; e.wh = evPath('bloom', 'inv', 'flower shop and breeder');
  const cap = k[0].toUpperCase() + k.slice(1);
  sec(e, 'What it is', [`Flower of the ${evRef('bloom')} event. Flowers grow in the breeder and can be merged into a higher tier.`, `Merging two flowers of the same kind and tier gives tier + 1, or tier + 2 when one of them carries the ${ref('bgene:huge')} gene. The ${ref('bgene:huge')} gene is lost in the merge unless both flowers carry it.`]);
  sec(e, 'What it does', [`Sold, it gives ${num(x.baseValue)} ${cur('event_blossom')} at tier 0, × 1.75 per tier (× 3 with the ${ref('bgene:valuable')} gene), × your blossom gain and × 1.01 per Event level (it compounds: 100 Event levels ≈ × 2.7).`, `Each new highest tier of this flower gives ${x.tokens} ${cur('event_bloomToken')} per tier.`, BY[`mult:bloom${cap}Chance`] ? `Chance to show up: ${ref(`mult:bloom${cap}Chance`)}; time to breed: ${ref(`mult:bloom${cap}BreedTime`)}.` : null]);
  sec(e, 'How to get it', [`Buy it for ${x.humusPrice} ${cur('event_humus')} (tier 0).`, x.unlock ? `Needs ${ref('unl:' + x.unlock)} first.` : 'Available from the start of the event.']);
}
for (const [k, x] of Object.entries(D.bg)) {
  const e = ENT['bgene:' + k]; e.ic = { i: x.icon }; e.wh = evPath('bloom', 'inv', 'shown on the flowers that carry it'); if (x.desc) e.d = x.desc;
  sec(e, 'What it is', [`Gene a flower of the ${evRef('bloom')} event can carry (up to 3 per flower).`]);
  sec(e, 'How to get it', [`Each new flower has a 10% chance to get a random gene (20% if its parent has ${ref('bgene:mutating')}). Merging keeps the genes of both flowers (up to 3).`]);
}
// ---------- Cinders ----------
for (const [k, x] of Object.entries(D.cc)) {
  const e = ENT['candle:' + k]; e.ic = { i: x.icon }; e.wh = evPath('cinders', 'inv', 'candles');
  sec(e, 'What it is', [`Candle of the ${evRef('cinders')} event. One candle burns at a time.`]);
  sec(e, 'What it does', [`Burns for ${dur(x.duration)}. While it burns, light is × (1 + ${num(x.lightMult - 1)} × ${ref('mult:cindersCandlePower')}) (×${num(x.lightMult)} with no bonus).`, `When it burns out: +${x.soot} ${cur('event_soot')}.`]);
  sec(e, 'How to get it', [`Light it for ${x.cost} ${cur('event_wax')}.`]);
}
// ---------- Summer festival ----------
const tileName = t => t === 'land' ? D.sftLand : (D.sft[t] ? `{{sftile:${t}}}` : t);
for (const [k, x] of Object.entries(D.sfb)) {
  const e = ENT['sfbuild:' + k]; e.ic = { i: x.icon }; e.wh = evPath('summerFestival', 'main', 'the building list under the island (only the ones your stage allows), then on the island once built'); if (x.desc) e.d = x.desc;
  const tiles = Object.values(x.shape || {}); const tc = {}; tiles.forEach(t => tc[t] = (tc[t] || 0) + 1);
  sec(e, 'What it is', [`Building of the ${evRef('summerFestival')} event. It takes ${tiles.length} tile${tiles.length > 1 ? 's' : ''}: ${Object.entries(x.shape || {}).map(([pos, t]) => `${tileName(t)}${D.sfPos?.[pos] ? ' (' + D.sfPos[pos] + ')' : ''}`).join(', ')}.`, x.maxAmount ? `You can build at most ${x.maxAmount}.` : null, x.maxLevel ? `Highest level: ${x.maxLevel}.` : null]);
  const acts = Object.values(x.action || {}).map(a => `${ico(a.icon)} **${a.name}**: ${price(a.input)} → ${price(a.output)}${a.minLevel ? ` (from building level ${a.minLevel})` : ''}; speed ${a.speed.map(num).join(' / ')} per second at building level${a.speed.length > 1 ? 's' : ''} ${a.speed.map((_, n) => (a.speedFrom || 1) + n).join(' / ')}.`);
  const eff = x.effect.length ? [0, 1, 2].map(i => `Level ${i + 1}: ${x.effect.map(ef => effTxt(ef, i)).filter(Boolean).join(', ')}`) : [];
  sec(e, 'What it does', [...eff, ...acts, acts.length ? 'These speeds are what the game runs. The time shown on the building card is the one for the next level.' : null, k === 'mainStage' ? 'Its highest level is the festival stage: buildings with a higher stage stay locked until then.' : null]);
  sec(e, 'How to get it', [x.stageLevel ? `Unlocked when your ${ref('sfbuild:mainStage')} reaches level ${x.stageLevel}.` : 'Available from the start of the event.', ...x.price.map((p, i) => p ? `${i ? 'Level ' + (i + 1) : 'Build'}: ${price(p)}, ${dur(x.time[i])}.` : null)]);
}
for (const [k, x] of Object.entries(D.sft)) {
  const e = ENT['sftile:' + k]; if (x.icon) e.ic = { i: x.icon, c: x.color }; e.col = x.color; e.wh = evPath('summerFestival', 'main', 'the island');
  sec(e, 'What it is', [`Tile of the ${evRef('summerFestival')} island. ${x.isLand ? 'Counts as land for buildings.' : 'Not land: only buildings made for it can go here.'}`]);
  sec(e, 'What it does', [x.produces ? `Drops ${cur('event_' + x.produces)} when you collect it (or a Collector next to it does).` : 'Drops nothing.', ...Object.entries(x.terraform || {}).map(([t, tf]) => `Can be turned into ${tileName(t)} for ${price(tf.price)}${Object.keys(tf.reward || {}).length ? `, giving ${price(tf.reward)}` : ''}.`)]);
}
// ---------- Weather chaos ----------
const COND = ['sun', 'rain', 'snow', 'thunder', 'wind'];
const condTxt = o => { const need = COND.filter(c => o[c] === true), no = COND.filter(c => o[c] === false); return [need.length ? 'needs ' + need.map(c => `${ico(D.wcond[c].on)} ${c}`).join(', ') : '', no.length ? 'no ' + no.map(c => `${ico(D.wcond[c].off)} ${c}`).join(', ') : ''].filter(Boolean).join('; '); };
for (const [k, x] of Object.entries(D.wf)) {
  const e = ENT['fish:' + k]; e.ic = { i: x.icon, c: x.color }; e.col = x.color; e.wh = evPath('weatherChaos', 'main', 'the fish list (the fish of the location you are at)');
  const c = condTxt(x);
  sec(e, 'What it is', [`Fish of the ${evRef('weatherChaos')} event, found in the ${ref('fishloc:' + x.location)}.`]);
  sec(e, 'How to get it', [`Fish in the ${ref('fishloc:' + x.location)} with ${ref('mult:weatherChaosFishingPower')} ${x.minPower} or more; ${x.minPower > 0 ? `its share of catches grows until ${x.minPower * 2} power.` : 'it always bites at its full share.'}`, c ? `Weather: ${c}. Without that weather it only bites with ${ref('mult:weatherChaosIgnoreWeather')}.` : 'Any weather.', `Weight ${num(x.weight)} (higher = more common among the fish you can catch).`]);
  sec(e, 'What it does', [`Size up to ${num(x.size)} × ${ref('mult:weatherChaosFishSizeMax')}; average size from ${ref('mult:weatherChaosFishSizeAverage')}. Each catch gives ${cur('event_slime')} equal to its size.`, `A new size record for this fish gives the difference in ${cur('event_weatherChaosToken')}.`]);
}
for (const [k, x] of Object.entries(D.wr)) {
  const e = ENT['rod:' + k]; e.ic = { i: x.icon }; e.wh = evPath('weatherChaos', 'main', 'fishing rods');
  sec(e, 'What it is', [`${D.wrLabel} of the ${evRef('weatherChaos')} event. You use one at a time.`]);
  sec(e, 'What it does', [x.effect.length ? x.effect.map(ef => effTxt(ef)).join(', ') + '.' : 'No bonus.']);
  sec(e, 'How to get it', x.ownedDefault ? ['You have it from the start of the event.'] : [`A treasure catch can give a random fishing rod you do not have (only while your fishing power is above 75 × 2^k, k = rods found this way).`, `Or buy it for ${D.wConst.rodCostBase} + ${D.wConst.rodCostStep} × (rods already bought) ${cur('gem_topaz')}.`]);
}
for (const [k, x] of Object.entries(D.wb)) {
  const e = ENT['bait:' + k]; e.ic = { i: x.icon }; e.wh = evPath('weatherChaos', 'main', 'bait');
  sec(e, 'What it is', [`Bait of the ${evRef('weatherChaos')} event: one is used up per catch while it is selected.`]);
  sec(e, 'What it does', [x.effect.map(ef => effTxt(ef)).join(', ') + '.']);
  sec(e, 'How to get it', [`A treasure catch gives ${x.stackSize} of a random bait.`, `Buy ${x.stackSize * 10} for ${D.wConst.baitCost} ${cur('event_cloud')}.`]);
}
const locBy = {}; for (const [k, x] of Object.entries(D.wl)) if (x.next) locBy[x.next.name] = { from: k, minPower: x.next.minPower };
for (const [k, x] of Object.entries(D.wl)) {
  const e = ENT['fishloc:' + k]; e.wh = evPath('weatherChaos', 'main', 'location buttons');
  const fish = Object.entries(D.wf).filter(([, f]) => f.location === k).map(([f]) => `{{fish:${f}}}`);
  sec(e, 'What it is', [`Fishing location of the ${evRef('weatherChaos')} event.`, fish.length ? `Fish here: ${fish.join(', ')}.` : null]);
  sec(e, 'What it does', [x.effect.length ? x.effect.map(ef => effTxt(ef)).join(', ') + '.' : 'No bonus.']);
  const p = locBy[k]; sec(e, 'How to get it', [x.ownedDefault ? 'Open from the start of the event.' : p ? `A treasure catch in the ${ref('fishloc:' + p.from)} with ${p.minPower}+ fishing power can open it.` : null]);
}
for (const [k, x] of Object.entries(D.ww)) {
  const e = ENT['weather:' + k]; e.nui = true; e.ic = { i: x.icon }; e.wh = evPath('weatherChaos', 'main', 'the weather forecast (the next weathers)');
  const on = COND.filter(c => x[c]);
  sec(e, 'What it is', [`Weather of the ${evRef('weatherChaos')} event. ${on.length ? 'Counts as ' + on.map(c => `${ico(D.wcond[c].on)} ${c}`).join(', ') + '.' : 'Counts as none of sun, rain, snow, thunder or wind.'}`, `Can change into: ${x.next.map(n => `{{weather:${n}}}`).join(', ')}.`]);
  const fish = Object.entries(D.wf).filter(([, f]) => COND.every(c => f[c] === null || f[c] === x[c])).map(([f]) => `{{fish:${f}}}`);
  sec(e, 'What it does', [`Fish that bite in this weather: ${fish.join(', ') || 'none'}.`]);
}
// ---------- Night hunt ----------
for (const [k, x] of Object.entries(D.np)) {
  const e = ENT['potion:' + k]; e.col = x.color; e.wh = evPath('nightHunt', 'potion', 'the potion list');
  sec(e, 'What it is', [`Potion of the ${evRef('nightHunt')} event. Its recipe has ${x.recipeSeed.length} ingredient${x.recipeSeed.length > 1 ? 's' : ''} and is drawn at random for each event.`]);
  sec(e, 'What it does', [1, 2, 3].map((l, i) => `Level ${l}: ${x.effect.map(ef => effTxt(ef, i)).filter(Boolean).join(', ')}`));
  sec(e, 'How to get it', ['Find the recipe with a ritual; each ritual with the right recipe raises the potion one level (and costs one more of each ingredient per level).', `A ritual does not always work: its ${BY['mult:nightHuntRitualSuccessChance'] ? ref('mult:nightHuntRitualSuccessChance') : 'success chance'} gets lower with each ingredient you add.`]);
}
// guias dos eventos: lista do que existe
const LIST = { snowdown: ['sditem'], bloom: ['bflower', 'bgene'], cinders: ['candle'], summerFestival: ['sfbuild', 'sftile'], weatherChaos: ['fishloc', 'fish', 'rod', 'bait', 'weather'], nightHunt: ['potion'] };
const CAT = { sditem: 'Items', bflower: 'Flowers', bgene: 'Genes', candle: 'Candles', sfbuild: 'Buildings', sftile: 'Tiles', fishloc: 'Locations', fish: 'Fish', rod: 'Fishing rods', bait: 'Bait', weather: 'Weather', potion: 'Potions' };
for (const [ev, ps] of Object.entries(LIST)) {
  const g = BY['event:' + ev]; if (!g) continue;
  g.s = g.s.filter(s => s.h !== 'Everything in this event');
  g.s.push({ h: 'Everything in this event', b: ps.map(p => `**${CAT[p]}**: ${G.filter(e => e.id.startsWith(p + ':')).map(e => `{{${e.id}}}`).join(', ')}`) });
}

if (!gbx) { const body = JSON.stringify({ ...raw, hash: undefined }); raw.hash = crypto.createHash('sha1').update(body).digest('hex').slice(0, 12); }
fs.writeFileSync(file, JSON.stringify(raw));
const miss = []; for (const e of G) if (PFX.includes(e.id.split(':')[0])) for (const m of JSON.stringify(e.s).matchAll(/\{\{([^}]+)\}\}/g)) if (!BY[m[1]]) miss.push(e.id + '→' + m[1]);
console.log(`events: ok · ${made} entries`, gbx ? file : 'hash ' + raw.hash, miss.length ? 'BROKEN ' + miss.slice(0, 10).join(' ') : 'no broken links');
