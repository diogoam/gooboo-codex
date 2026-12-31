// ===== Gooboo Codex · app (montado dentro do jogo: painel em Shadow DOM ou janela separada) =====
// mountCodex(root, env)
//   root: ShadowRoot ou Document (precisa de getElementById/querySelector)
//   env:  { DATA, GBF, META, COLORS, GB, host, onPopout, onClose, isPopup, version }
// Só LÊ a store do jogo. Nada aqui despacha ação, cria moeda ou mexe em unlock.
function mountCodex(root, env) {
const { DATA, COLORS, GB } = env;
const $ = id => root.getElementById(id);
const LSK = k => 'gcodex_' + k;
const lsGet = k => { try { return localStorage.getItem(LSK(k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(LSK(k), v); } catch {} };

const BY = Object.fromEntries(DATA.map(e => [e.id, e]));
const FEAT_NAMES = {};
DATA.filter(e => e.c === 'Feature').forEach(e => FEAT_NAMES[e.k] = e.n);
const FEAT_VAR = {mining:'--mining',village:'--village',horde:'--horde',farm:'--farm',gallery:'--gallery'};
const CAT_ORDER = ['Guide','Concept','Feature','Subfeature','Prestige','Event','Snowdown item','Bloom flower','Bloom gene','Cinders candle','Summer festival building','Summer festival tile','Fish','Fishing location','Fishing rod','Bait','Weather','Potion','Currency','Gem','Stat','Upgrade','Building','Prestige upgrade','Premium upgrade','Shape upgrade','Unlock','Relic','Glyph','Card','Card collection','Card pack','Achievement','Book','General','Questline','Note','Enhancement','Beacon','Smeltery','Job','Policy','Offering','Recipe','Equipment','Heirloom','Trinket','Sigil','Class','Area','Tower','Crop','Gene','Farm building','Idea','Shape','Subject','Treasure effect','Consumable','Event upgrade'];
const cats = [...new Set(DATA.map(e => e.c))].sort((a,b) => (CAT_ORDER.indexOf(a)+1||99) - (CAT_ORDER.indexOf(b)+1||99));
const tok = id => id.replace(/:/g, '~');
const untok = t => decodeURIComponent(t).replace(/~/g, ':');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const featColor = f => FEAT_VAR[f] ? `var(${FEAT_VAR[f]})` : 'var(--meta)';
const swatch = e => e.col ? (COLORS[e.col] || '#9e9e9e') : null;
// ---------- game icons (1.16.0): the same Material Design Icons the game draws, read from the game's own stylesheet ----------
const GI0 = env.ICON || (() => null);
const GI = name => { const ch = GI0(name); return ch ? ch.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';') : ch; }; // glyph vem da folha de estilo do jogo
const gcolor = c => { if (!c) return ''; const b = String(c).split(' ')[0]; return COLORS[b] || (/^[a-z]+$/.test(b) ? b : ''); };
const gi = (name, color) => { const ch = name && GI(name); if (!ch) return ''; const col = gcolor(color); return `<i class="gi${col ? ' cl' : ''}"${col ? ` style="color:${col}"` : ''} aria-hidden="true">${ch}</i>`; };
const ICON_CACHE = new Map();
function entryIcon(e){
  if (!e) return null; if (ICON_CACHE.has(e.id)) return ICON_CACHE.get(e.id);
  let x = null; try { x = LAB.icon(e); } catch (err) { /* ignore */ }
  x = x || e.ic || null;
  if (x && (x.card || GI(x.i))) ICON_CACHE.set(e.id, x); // not cached while the game's stylesheet is not readable yet
  return x;
}
// card art: same positions as the game's card (CardItem.vue: 82 px frame, icons 24 px × size, centre at (x·50+50)%)
function cardArt(x, px){
  const s = px / 82, col = gcolor(x.c);
  const icons = x.card.map(([i, cx, cy, sz, r]) => { const ch = GI(i); if (!ch) return ''; const f = 24 * sz * s; return `<i class="gi" style="font-size:${f.toFixed(1)}px;left:calc(${cx * 50 + 50}% - ${(f / 2).toFixed(1)}px);top:calc(${cy * 50 + 50}% - ${(f / 2).toFixed(1)}px);rotate:${r}deg">${ch}</i>`; }).join('');
  return icons ? `<span class="cardart" title="The card's picture in the game"${col ? ` style="background:color-mix(in srgb, ${col} 45%, var(--panel))"` : ''}><span style="width:${px}px;height:${px}px">${icons}</span></span>` : '';
}
function iconHTML(e, big){
  const x = entryIcon(e); if (!x) return '';
  if (x.card) return !x.card.length ? '' : big ? cardArt(x, 66) : gi(x.card.slice().sort((a, b) => b[3] - a[3])[0][0]);
  return gi(x.i, x.c);
}

function rich(t){
  let h = esc(t);
  h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  h = h.replace(/\{\{([^}]+)\}\}/g, (m, id) => {
    const e = BY[id]; if (!e) return `<span class="miss">${esc(id)}</span>`;
    return `<a class="x" href="#${tok(id)}" title="${esc(e.c)}">${esc(e.n)}</a>`;
  });
  h = h.replace(/«([^»]+)»/g, '<span class="miss">$1</span>');
  h = h.replace(/\[\[(mdi-[a-z0-9-]+)(?:\|([a-z-]+))?\]\]/g, (m, n, c) => gi(n, c));
  return h;
}

const BACK = {};
for (const e of DATA) {
  const txt = JSON.stringify(e.s) + (e.d || '');
  for (const m of txt.matchAll(/\{\{([^}]+)\}\}/g)) { const t = m[1]; if (t !== e.id) (BACK[t] = BACK[t] || new Set()).add(e.id); }
}

/*__CALC__*/

// ---------- busca ----------
let activeCat = null; let currentId = null; let currentRoute = null;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// texto pesquisável de cada verbete: seções com os nomes no lugar dos {{id}}
const plain = t => String(t || '').replace(/\{\{([^}]+)\}\}/g, (m, id) => BY[id]?.n || id).replace(/\[\[[^\]]+\]\] ?/g, '').replace(/\*\*|«|»/g, '');
// cards: searchable by their number as the game prints it on the card (MI-0012, also MI12, MI 12, 12) and by deck
// ("Mining deck", "mining cards")
const CARD_RE = /^([A-Z]{2})-(\d+)$/;
const cardNum = e => { const m = e.c === 'Card' && String(e.k).match(CARD_RE); return m ? { p: m[1].toLowerCase(), n: +m[2] } : null; };
const deckName = e => FEAT_NAMES[e.f] || (e.f ? e.f[0].toUpperCase() + e.f.slice(1) : '');
function cardAlias(e){
  const c = cardNum(e); if (!c) return '';
  const d = norm(deckName(e));
  const d1 = d.replace(/s$/, ''); // "Gems deck" also as "gem deck"
  return [`${c.p}-${c.n}`, `${c.p}${c.n}`, `${c.p} ${c.n}`, `${d} deck`, `${d} card`, `${d} cards`, `${d1} deck`, `${d1} card`, `${d1} cards`, `#${c.n}`].join(' | ');
}
const INDEX = DATA.map(e => {
  const secs = e.s.map(s => ({ h: s.h, t: plain(s.b.join(' · ')) }));
  return { e, n: norm(e.n), k: norm(e.k), c: norm(e.c), d: norm(plain(e.d)), dRaw: plain(e.d), secs, t: secs.map(x => norm(x.t)), a: cardAlias(e) };
});
// guia do evento de cada verbete: pelo id (cinders…, bloom…, event_summerFestivalToken) ou por ser citado por um guia só
const EVENT_KEYS = DATA.filter(x => x.c === 'Event').map(x => x.k);
const guideFor = e => {
  if (!e || e.c === 'Event') return null;
  const k = String(e.k).replace(/^event_/, '');
  let g = EVENT_KEYS.find(ek => new RegExp('^' + ek + '(?=[A-Z_]|$)').test(k));
  if (!g) { const from = [...(BACK[e.id] || [])].filter(id => id.startsWith('event:')); if (from.length === 1) g = from[0].slice(6); }
  return g ? BY['event:' + g] : null;
};
const TOOLS = [{ id: 'guides', n: 'Guides', c: 'Tool', words: 'guides guias events eventos beginner iniciante concepts conceitos' }, { id: 'history', n: 'Progress log', c: 'Tool', words: 'progress log history histórico where did my level come from global level gl went up recent changes timeline' }, { id: 'missing', n: "What's missing", c: 'Tool', words: "what's missing o que falta closest to getting mais perto de sair everything tudo notes unlocks upgrades cards relics questlines achievements" }];
const snip = (raw, nq) => {
  const i = norm(raw).indexOf(nq); if (i < 0) return '';
  const a = Math.max(0, i - 40), b = Math.min(raw.length, i + nq.length + 60);
  return (a > 0 ? '…' : '') + raw.slice(a, b) + (b < raw.length ? '…' : '');
};
let lastHits = new Map();
function search(q){
  const nq = norm(q.trim());
  lastHits = new Map();
  let rows = INDEX.filter(r => !activeCat || r.e.c === activeCat);
  if (!nq) return rows.map(r => r.e).sort((a,b) => a.n.localeCompare(b.n, undefined, {numeric: true}));
  const scored = [];
  for (const r of rows) {
    let sc = 0, hit = null;
    // subfeature pages: "horde equipment", "mining 2", "gas giant" (aliases in the key, name without the ·)
    const subA = (r.e.c === 'Subfeature' || (r.e.al && r.e.al.length)) ? [norm(r.e.n).replace(/\s*·\s*/g, ' '), ...(r.e.al || []).map(norm)] : null;
    if (subA && (subA.includes(nq) || subA.some(x => x.replace(/\s+/g, '') === nq.replace(/\s+/g, '')))) sc = 110; else if (subA && subA.some(a => a.startsWith(nq) && nq.length >= 3)) sc = 85; else
    if (r.n === nq) sc = 100; else if (r.n.startsWith(nq)) sc = 80; else if (r.n.includes(nq)) sc = 60;
    else if (r.a && (() => { const c = cardNum(r.e); const m = nq.match(/^([a-z]{2})?[\s-]*#?0*(\d+)$/); return m && c && +m[2] === c.n && (!m[1] || m[1] === c.p); })()) sc = 90;
    else if (r.k.includes(nq)) sc = 40;
    else if (r.a && r.a.split(' | ').some(x => x.startsWith(nq) || (/ (deck|cards?)$/.test(x) && nq.startsWith(x)))) sc = 35;
    else if (r.d.includes(nq)) { sc = 15; hit = { h: 'Game text', s: snip(r.dRaw, nq) }; }
    else { const i = r.t.findIndex(t => t.includes(nq)); if (i >= 0) { sc = 12; hit = { h: r.secs[i].h, s: snip(r.secs[i].t, nq) }; } else if (r.c.includes(nq)) sc = 10; }
    if (!sc) continue;
    // guias e conceitos primeiro quando empatam
    sc += r.e.c === 'Event' ? 8 : (r.e.c === 'Concept' || r.e.c === 'Currency' || r.e.c === 'Gem') ? 5 : 0;
    if (hit) lastHits.set(r.e.id, hit);
    scored.push([sc, r.e]);
  }
  // o guia do evento vai primeiro quando a busca é o nome do evento (ou um termo que só aparece nele)
  for (const x of scored) if (x[1].c === 'Event' && (norm(x[1].n).includes(nq) || nq.includes(norm(x[1].n)) || norm(x[1].k).includes(nq))) x[0] = 200;
  if (!activeCat) for (const t of TOOLS) if (norm(t.n + ' ' + t.words).includes(nq)) scored.push([70, t]);
  return scored.sort((a,b) => b[0]-a[0] || (a[1].c === 'Card' && b[1].c === 'Card' ? String(a[1].k).localeCompare(String(b[1].k)) : a[1].n.localeCompare(b[1].n, undefined, {numeric: true}))).map(x => x[1]);
}
const listEl = $('list'), countEl = $('count'), qEl = $('q');
function listMark(e){
  let st = null; try { st = LAB.status(e); } catch (err) { /* ignore */ }
  return st ? `<span class="om ${st.ok === true ? 'yes' : st.ok === 'part' ? 'part' : 'no'}" title="${esc(st.t)}">${st.ok === true ? '✓' : st.ok === 'part' ? '◐' : '✗'}</span>` : '';
}
function renderList(){
  const res = search(qEl.value); const shown = res.slice(0, 400);
  countEl.textContent = `${res.length.toLocaleString('en-US')} entries${res.length > 400 ? ' · showing 400' : ''}`;
  listEl.innerHTML = shown.map(e => `<li><button type="button" data-id="${esc(e.id)}"${e.id === currentId ? ' aria-current="true"' : ''}><span class="li-ic">${iconHTML(e) || `<span class="dot" style="background:${swatch(e) || featColor(e.f)}"></span>`}</span><span class="nm">${esc(e.n)}</span>${listMark(e)}<span class="ct">${cardNum(e) ? `${esc(e.k)} · ${esc(deckName(e))} deck` : esc(e.c)}</span>${lastHits.has(e.id) ? `<span class="hit"><b>${esc(SEC_SLOT[lastHits.get(e.id).h] ? (SEC_TITLE[slotOf(lastHits.get(e.id).h)[0]] || lastHits.get(e.id).h) : lastHits.get(e.id).h)}:</b> ${esc(lastHits.get(e.id).s)}</span>` : ''}</button></li>`).join('');
}
listEl.addEventListener('click', ev => { const b = ev.target.closest('button[data-id]'); if (b) go(b.dataset.id); });
let t; qEl.addEventListener('input', () => { clearTimeout(t); t = setTimeout(renderList, 80); });
qEl.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') { const r = search(qEl.value)[0]; if (r) go(r.id); } });
const catsEl = $('cats');
function renderCats(){
  catsEl.innerHTML = [`<button type="button" class="cat" aria-pressed="${!activeCat}" data-c="">All</button>`].concat(cats.map(c => `<button type="button" class="cat" aria-pressed="${activeCat === c}" data-c="${esc(c)}">${esc(c)}</button>`)).join('');
}
catsEl.addEventListener('click', ev => { const b = ev.target.closest('button[data-c]'); if (!b) return; activeCat = b.dataset.c || null; lsSet('cat', activeCat || ''); renderCats(); renderList(); });

// ---------- páginas ----------
const pageEl = $('page'), mainEl = $('main'), appEl = $('app');
let dirty = false; // o usuário mexeu numa calculadora desta página → não sobrescrever com valores ao vivo
pageEl.addEventListener('input', () => { dirty = true; });
function ownHTML(e){
  let st = null; try { st = LAB.status(e); } catch (err) { /* ignore */ }
  let drop = ''; try { drop = LAB.dropCheck(e); } catch (err) { /* ignore */ }
  try { drop = (LAB.topBanner(e) || '') + drop; } catch (err) { /* ignore */ }
  // a locked pack (or unlock) that opens on the first gain of a farm rare drop: show that drop's live check here too
  try {
    if (!drop && st && st.ok === false && /^(pack|unl):/.test(e.id)) {
      const m = JSON.stringify(e.s).match(/Gain \{\{(cur:farm_[^}]+)\}\} for the first time/);
      if (m && BY[m[1]]) drop = LAB.dropCheck(BY[m[1]]);
    }
  } catch (err) { /* ignore */ }
  if (!st) return drop;
  const cls = st.ok === true ? 'yes' : st.ok === 'part' ? 'part' : 'no', ic = st.ok === true ? '✓' : st.ok === 'part' ? '◐' : '✗';
  return `<div class="own ${cls}" title="Read live from your save"><b>${ic} ${esc(st.t)}</b>${st.d ? ` <span>${esc(st.d)}</span>` : ''}</div>${drop}`;
}
// card → its deck: a line on the page and a button that lists the whole deck in the index
function deckLine(e){
  if (!cardNum(e)) return '';
  const deck = DATA.filter(x => cardNum(x) && x.f === e.f);
  let have = null; try { have = deck.filter(x => LAB.status(x)?.ok === true).length; } catch (err) { /* ignore */ }
  return `<div class="banner deck">🃏 Card <b>${esc(e.k)}</b> of the <button type="button" class="linkbtn" data-deck="${esc(deckName(e))} deck">${esc(deckName(e))} deck</button> (${deck.length} cards${have !== null ? `, you have ${have}` : ''}).</div>`;
}
function showDeck(q){
  activeCat = null; renderCats();
  qEl.value = q; renderList();
  listEl.scrollTop = 0;
  appEl.classList.remove('reading'); // on a narrow panel, go back to the list
}
function renderEntry(e){
  const fc = featColor(e.f), sw = swatch(e);
  const back = [...(BACK[e.id] || [])].map(id => BY[id]).filter(Boolean).sort((a,b) => a.c.localeCompare(b.c) || a.n.localeCompare(b.n, undefined, {numeric: true}));
  pageEl.innerHTML = `
    <button type="button" class="back-btn" id="toList">← Index</button>
    <div class="crumbs"><span class="tag">${esc(e.c)}</span>${FEAT_NAMES[e.f] ? `<a class="tag f" style="background:${fc}" href="#feat~${esc(e.f)}">${esc(FEAT_NAMES[e.f])}</a>` : ''}${cardNum(e) ? `<button type="button" class="tag deckbtn" data-deck="${esc(deckName(e))} deck" title="Show every card of this deck in the list">🃏 ${esc(deckName(e))} deck</button>` : ''}</div>
    <h2>${(ic => ic ? `<span class="h-ic" title="The icon the game shows for this">${ic}</span>` : sw ? `<span class="swatch" style="background:${sw}" title="color in the game: ${esc(e.col)}"></span>` : '')(iconHTML(e, true))}${esc(e.n)}</h2>
    ${ownHTML(e)}
    ${deckLine(e)}
    <div class="key">internal id: <button type="button" id="copyKey" title="Copy">${esc(e.k)}</button>${e.nui ? ' · descriptive name (the game shows no name for this)' : ''}</div>
    ${e.c === 'Feature' && BY['guide:' + e.k] ? `<div class="banner guide">📘 New here? <a class="x" href="#${tok('guide:' + e.k)}">Read the ${esc(e.n)} guide</a>: the loop, what limits you, what to prioritize and what the helpers measured.</div>` : ''}
    ${(g => g ? `<div class="banner guide">📘 Part of the <b>${esc(g.n)}</b> event. <a class="x" href="#${tok(g.id)}">Read the event guide</a>: what it is, what you'll see, the goal, strategy, bottlenecks and the shop.</div>` : '')(guideFor(e))}
    ${sectionsHTML(e)}
    ${appearsHTML(e, back)}`;
  pageEl.querySelectorAll('[data-deck]').forEach(b => b.onclick = () => showDeck(b.dataset.deck));
  $('copyKey').onclick = ev => { navigator.clipboard?.writeText(e.k).then(() => ev.target.textContent = 'copied ✓', () => {}); };
  $('toList').onclick = () => { appEl.classList.remove('reading'); };
  // the generated text says every upgrade goes back to 0; fix that line when an achievement keeps (or can keep) this one
  try { const kept = LAB.keptState(e); if (kept !== null) pageEl.querySelectorAll('section.s li').forEach(li => { if (/^Goes back to 0 when you prestige this feature/.test(li.textContent.trim())) li.textContent = kept ? 'Kept when you prestige: you already have what “Kept when you prestige” lists (see also the top of the page).' : 'Goes back to 0 when you prestige this feature, until you get what “Kept when you prestige” lists below.'; }); } catch (err) { /* ignore */ }
  try { LAB.bindEntry(pageEl); } catch (err) { console.warn('[Codex]', err); }
}
// Order (decided with the player): What it is (game text inside) → How to get it → What it does (+ specific sections)
// → How it's calculated → Gain affected by → Capacity affected by → Calculators → Groups → Appears in.
// The data keeps its original headings (calc.js reads them); here they are mapped to the canonical order and merged.
const SEC_SLOT = {
  'What it is': [1, null], 'What it measures': [1, 'What it measures'],
  'Where it comes from': [2, 'Where it comes from'], 'How it unlocks': [2, 'How it unlocks'], 'Cost': [2, 'Cost'], 'How to get it': [2, null], 'Cards needed': [2, 'Cards needed'],
  'What it does': [3, null], 'Effects': [3, 'Effects'], 'When equipped': [3, 'When equipped'], 'Used to buy': [3, 'Used to buy'], 'What it unlocks': [3, 'What it unlocks'],
  'Kept when you prestige': [1, 'Kept when you prestige'], 'Permanent rewards': [3, 'Permanent rewards'],
  'Levels': [3, 'Levels'], 'Effects per level': [3, 'Effects per level'], 'Effect per copy': [3, 'Effect per copy'], 'Stats (level 1)': [3, 'Stats (level 1)'], 'Base stats': [3, 'Base stats'],
  'Skills': [3, 'Skills'], 'Made per worker': [3, 'Made per worker'], 'Rare drops': [3, 'Rare drops'], 'Final boss': [3, 'Final boss'], 'Floor rewards': [3, 'Floor rewards'], 'Contents': [3, 'Contents'],
  'Questlines': [3, 'Questlines'], 'Stages': [3, 'Stages'], 'Milestones (+1 GL each)': [3, 'Milestones (+1 GL each)'], 'Subfeatures': [3, 'Subfeatures'], 'Extra copies': [3, 'Extra copies'],
  'Glyphs in the Museum': [3, 'Glyphs in the Museum'], 'Completion bonus': [3, 'Completion bonus'], 'Special effect': [3, 'Special effect'], 'Active ability': [3, 'Active ability'], 'Card bonuses': [3, 'Card bonuses'],
  'When to prestige': [8, null], "How it's calculated": [5, null], 'Formula': [5, 'Formula'],
  'Affected by': [6, null], 'Gain affected by': [6, null], 'Capacity affected by': [7, null],
  'Groups': [9, null], 'Group': [9, null], 'Mentioned by': [10, null],
};
const SEC_TITLE = { 8: 'When to prestige', 10: 'Appears in', 1: 'What it is', 2: 'How to get it', 3: 'What it does', 5: "How it's calculated", 6: 'Gain affected by', 7: 'Capacity affected by', 9: 'Groups' };
const slotOf = h => SEC_SLOT[h] || (/^Effects \(level/.test(h) ? [3, h] : [4, null]);
function appearsHTML(e, back){
  const men = e.s.filter(s => s.h === 'Mentioned by').flatMap(s => s.b);
  if (!back.length && !men.length) return '';
  const n = back.length;
  return `<details class="back"${n <= 12 ? ' open' : ''}><summary>Appears in${n ? ` ${n} entr${n > 1 ? 'ies' : 'y'}` : ''}</summary>${men.length ? `<ul class="men">${men.map(x => `<li>${rich(x)}</li>`).join('')}</ul>` : ''}${n ? `<ul>${back.slice(0, 300).map(b => `<li><a class="x" href="#${tok(b.id)}">${esc(b.n)}</a> <span class="key">${esc(b.c)}</span></li>`).join('')}</ul>` : ''}</details>`;
}
function sectionsHTML(e){
  const lis = b => `<ul>${b.map(x => `<li>${rich(x)}</li>`).join('')}</ul>`;
  const desc = e.d ? `<div class="desc"><small>Game text</small>${rich(e.d)}</div>` : '';
  // guides (Event) keep their narrative order
  if (e.c === 'Event' || e.c === 'Guide') return desc + e.s.map(s => `<section class="s"><h3>${esc(s.h)}</h3>${lis(s.b)}</section>`).join('') + labHTML(e);
  const slots = {};
  for (const s of e.s.filter(x => x.h !== 'Guide')) { const [n, sub] = slotOf(s.h); (slots[n] = slots[n] || []).push({ s, sub }); }
  const where = whereHTML(e);
  const merged = n => {
    const parts = slots[n] || [];
    if (n === 1 && !parts.length && !desc && !where) return '';
    if (n !== 1 && !parts.length) return '';
    const body = parts.map(({ s, sub }) => (parts.length > 1 && sub ? `<h4 class="sub">${esc(sub)}</h4>` : (sub && n !== 1 ? `<h4 class="sub">${esc(sub)}</h4>` : '')) + lis(s.b)).join('');
    return `<section class="s"><h3>${SEC_TITLE[n]}</h3>${n === 1 ? desc : ''}${body}${n === 1 ? where : ''}</section>`;
  };
  const other = (slots[4] || []).map(({ s }) => `<section class="s"><h3>${esc(s.h)}</h3>${lis(s.b)}</section>`).join('');
  if (e.c === 'Prestige' || e.id === 'concept:keep') return merged(1) + labHTML(e) + merged(2) + merged(3) + merged(8) + merged(5) + other + merged(6) + merged(7) + merged(9);
  return merged(1) + merged(2) + merged(3) + other + merged(5) + merged(8) + merged(6) + merged(7) + labHTML(e) + merged(9);
}
// 1.16.0: where it is on the game's screen, for the layout the game is using now (wide screen = columns, smaller = tabs)
function whereHTML(e){
  if (!e.wh) return '';
  let bp = 'xl'; try { bp = env.bp ? env.bp() : 'xl'; } catch (err) { /* ignore */ }
  const wide = bp === 'xl', lines = (wide ? e.wh.xl : e.wh.md) || [];
  if (!lines.length) return '';
  const same = e.wh.xl.join('|') === e.wh.md.join('|');
  const note = same ? '' : wide ? 'As your game shows it now (wide window: columns). A narrower window shows tabs instead.' : (bp === 'xs' || bp === 'sm') ? 'Written for a computer window; on a phone the game splits these into more tabs.' : 'As your game shows it now (tabs). A window 1904 px wide or more shows columns instead.';
  return `<h4 class="sub">Where in the game</h4><ul class="where">${lines.map(l => `<li>${rich(l)}</li>`).join('')}</ul>${note ? `<p class="hint">${note}</p>` : ''}`;
}
function labHTML(e){ try { return LAB.forEntry(e); } catch (err) { console.warn('[Codex]', err); return `<p class="hint">No calculator for this entry (${esc(err.message)}).</p>`; } }
function rerenderCurrent(){ if (!currentId) return; const y = mainEl.scrollTop; renderEntry(BY[currentId]); mainEl.scrollTop = y; }
function renderHome(){
  const counts = {}; DATA.forEach(e => counts[e.c] = (counts[e.c] || 0) + 1);
  const starts = ['concept:tick','concept:gl','concept:prestige','concept:events','concept:mult','concept:overcap','concept:dweller','concept:cards','concept:general','concept:cryolab','concept:keep','concept:fertilizer','concept:saving','feat:mining','feat:village','feat:horde','feat:farm','feat:gallery'].filter(id => BY[id]);
  const info = LAB.info();
  pageEl.innerHTML = `<div class="home">
    <button type="button" class="back-btn" id="toList">← Index</button>
    <h2>Gooboo Codex</h2>
    <p>Every term in the game, named as the game shows it: what it is, where it comes from, how it unlocks and what changes its value. Click any underlined name to go there.</p>
    ${LAB.ok ? `<div class="banner">${info && info.live ? `Reading <b>your live game</b> (GL ${info.gl}). Every currency, stat and upgrade has a calculator; features have the run planner. The Codex only reads your game and never changes anything.` : 'Game not found.'}</div>` : ''}
    <div class="chips"><a href="#guides" title="Beginner guides: every feature, every event and the core concepts">📘 Guides</a><a href="#concept~prestige" title="One page per prestige: formula, what resets and what stays, your live gain and when to prestige">⟳ Prestige</a><a href="#concept~cryolab" title="Cryo lab: what freezing pays, days to each level and where it gives the most Global level">❄ Cryo lab</a><a href="#history" title="What changed in your game and where each Global level point came from">📈 Progress log</a><a href="#guides" data-events="1" title="Event guides: Cinders, Bloom, Weather chaos, Summer festival, Night hunt, Snowdown, Merchant, Casino, Bank">🎪 Events</a></div>
    <div class="start" style="margin-top:14px"><a href="#missing">What's missing in each feature (notes, unlocks, upgrades, cards…)</a></div>
    <h3 style="font:800 20px var(--f-display);margin:20px 0 6px">Plan the next run</h3>
    <div class="start">${['mining','village','horde','farm','gallery'].map(f => `<a href="#feat~${f}">${esc(FEAT_NAMES[f] || f)}</a>`).join('')}</div>
    <h3 style="font:800 20px var(--f-display);margin:20px 0 6px">Each part of a feature</h3>
    <div class="start">${DATA.filter(x => x.c === 'Subfeature').map(x => `<a href="#${tok(x.id)}">${esc(x.n)}</a>`).join('')}</div>
    <h3 style="font:800 20px var(--f-display);margin:20px 0 6px">Start with</h3>
    <div class="start">${starts.map(id => `<a href="#${tok(id)}">${esc(BY[id].n)}</a>`).join('')}</div>
    <div class="grid">${cats.map(c => `<button type="button" class="tile" data-c="${esc(c)}"><b>${esc(c)}</b><span>${counts[c]} entries</span></button>`).join('')}</div></div>`;
  pageEl.querySelectorAll('.tile').forEach(b => b.onclick = () => { activeCat = b.dataset.c; renderCats(); renderList(); qEl.focus(); appEl.classList.remove('reading'); });
  $('toList').onclick = () => appEl.classList.remove('reading');
}
function renderGuides(){
  const first = e => { const s = e.s.find(x => /^(O que é|What it is)/.test(x.h)) || e.s[0]; return s ? plain(s.b[0] || '').slice(0, 140) : ''; };
  const tile = e => `<a class="tile" href="#${tok(e.id)}"><b>${esc(e.n)}</b><span>${esc(first(e))}${first(e).length >= 140 ? '…' : ''}</span></a>`;
  const evs = DATA.filter(e => e.c === 'Event'), cons = DATA.filter(e => e.c === 'Concept').sort((a, b) => a.n.localeCompare(b.n));
  pageEl.innerHTML = `<div class="guides"><button type="button" class="back-btn" id="toList">← Index</button>
    <div class="crumbs"><span class="tag">Tool</span></div><h2>Guides</h2>
    <p class="hint">Start here. Feature guides explain each feature's loop, what limits you and what to prioritize; event guides explain each event from zero (what it is, what you'll see, goal, strategy, bottlenecks, shop, reset); concept guides explain the systems every feature shares. Names as the game shows them.</p>
    <h3>🗺 Features</h3><div class="grid">${DATA.filter(e => e.c === 'Guide').map(tile).join('')}${BY['concept:cryolab'] ? tile(BY['concept:cryolab']) : ''}</div>
    <h3 id="g-events">🎪 Events</h3><div class="grid">${evs.map(tile).join('')}</div>
    <h3>🧭 Concepts</h3><div class="grid">${cons.map(tile).join('')}</div></div>`;
  $('toList').onclick = () => appEl.classList.remove('reading');
}
function renderHistory(){
  pageEl.innerHTML = '<button type="button" class="back-btn" id="toList">← Index</button>' + LAB.historyPage();
  $('toList').onclick = () => appEl.classList.remove('reading');
  const c = $('histClear'); if (c) c.onclick = () => { if (!c.dataset.sure) { c.dataset.sure = '1'; c.textContent = 'Click again to clear this save\'s log'; return; } env.HIST && env.HIST.clear(); renderHistory(); };
}
let missTab = lsGet('miss') || 'resumo';
function renderMissing(){
  const prevQ = $('missq')?.value || '';
  pageEl.innerHTML = '<button type="button" class="back-btn" id="toList">← Index</button>' + LAB.missingPage(missTab);
  $('toList').onclick = () => appEl.classList.remove('reading');
  pageEl.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { missTab = b.dataset.tab; renderMissing(); });
  pageEl.querySelectorAll('[data-goto]').forEach(a => a.onclick = ev => { ev.preventDefault(); missTab = a.dataset.goto; renderMissing(); mainEl.scrollTop = 0; });
  lsSet('miss', missTab);
  const f = $('missq');
  if (f) {
    f.oninput = () => { const q = norm(f.value); pageEl.querySelectorAll('.miss-item, .tudo tbody tr').forEach(a => { a.hidden = q && !norm(a.textContent).includes(q); }); pageEl.querySelectorAll('details.mgroup').forEach(d => { if (q) d.open = [...d.querySelectorAll('.miss-item')].some(x => !x.hidden); }); };
    f.onkeydown = ev => ev.stopPropagation();
    if (prevQ) { f.value = prevQ; f.oninput(); }
  }
}

// ---------- navegação interna (não mexe no endereço da página do jogo) ----------
const hist = [];
function show(id, push = true){
  if (push && currentRoute !== null && currentRoute !== id) hist.push(currentRoute);
  if (hist.length > 100) hist.shift();
  currentRoute = id; dirty = false;
  lsSet('route', id || '');
  $('backBtn').disabled = !hist.length;
  if (id === 'missing') { currentId = null; renderMissing(); appEl.classList.add('reading'); mainEl.scrollTop = 0; return; }
  if (id === 'history') { currentId = null; renderHistory(); appEl.classList.add('reading'); mainEl.scrollTop = 0; return; }
  if (id === 'guides') { currentId = null; renderGuides(); appEl.classList.add('reading'); mainEl.scrollTop = 0; return; }
  const e = BY[id];
  currentId = e ? id : null;
  if (e) { renderEntry(e); appEl.classList.add('reading'); } else renderHome();
  mainEl.scrollTop = 0;
  listEl.querySelectorAll('button[aria-current]').forEach(b => b.removeAttribute('aria-current'));
  const cur = listEl.querySelector(`button[data-id="${CSS.escape(id || '')}"]`); if (cur) cur.setAttribute('aria-current', 'true');
}
function go(id){ show(id); }
function back(){ if (!hist.length) return; show(hist.pop(), false); }
appEl.addEventListener('click', ev => {
  const a = ev.target.closest('a[href^="#"]'); if (!a) return;
  ev.preventDefault();
  const h = a.getAttribute('href').slice(1);
  if (h) go(untok(h));
  if (a.dataset.events) $('g-events')?.scrollIntoView();
});
$('homeBtn').onclick = () => show(null);
$('backBtn').onclick = back;
$('refreshBtn').onclick = () => refresh(true);
if ($('popBtn')) $('popBtn').onclick = () => env.onPopout && env.onPopout(currentRoute);
if ($('closeBtn')) $('closeBtn').onclick = () => env.onClose && env.onClose();
// teclas dentro do Codex não vão para os atalhos do jogo
appEl.addEventListener('keydown', ev => { if (ev.key === 'Escape' && env.onClose && !env.isPopup) env.onClose(); ev.stopPropagation(); });

// ---------- status do jogo ao vivo ----------
const liveDot = $('liveDot'), liveTxt = $('liveTxt');
function refreshStatus(){
  const i = LAB.info();
  if (!LAB.ok || !i) { liveTxt.textContent = 'Game not found'; liveDot.classList.remove('on'); return; }
  liveTxt.textContent = `Live · GL ${i.gl}`; liveDot.classList.add('on');
  // aviso: o jogo não está salvando nesta aba
  let w = null; try { w = env.HIST && env.HIST.status(); } catch (err) { /* ignore */ }
  const ns = w && (w.dup ? 'Not saving: another Gooboo tab is open. Progress in this tab is lost; close one of them.' : (w.summarySince && Date.now() - w.summarySince > 120000) ? 'Not saving: the offline summary is still open. Close it so the game saves again.' : null);
  if (ns) { liveTxt.textContent = '⚠ ' + ns; liveTxt.title = ns; liveDot.classList.remove('on'); liveTxt.style.color = '#dc2626'; } else { liveTxt.title = ''; liveTxt.style.color = ''; }
}
// Atualiza a página com os valores atuais do jogo. Não atualiza se você estiver editando uma calculadora.
function refresh(force){
  refreshStatus();
  if (!force) {
    if (dirty) return;
    const a = root.activeElement; if (a && pageEl.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) return;
    if (pageEl.querySelector('details[open].lab-keep')) return;
  }
  const y = mainEl.scrollTop;
  const openDetails = [...pageEl.querySelectorAll('details')].map(d => d.open);
  if (currentRoute === 'missing') renderMissing();
  else if (currentRoute === 'guides') renderGuides();
  else if (currentRoute === 'history') renderHistory();
  else if (currentId) renderEntry(BY[currentId]);
  else renderHome();
  pageEl.querySelectorAll('details').forEach((d, i) => { if (openDetails[i] !== undefined) d.open = openDetails[i]; });
  mainEl.scrollTop = y;
  if (force) dirty = false;
}

LAB.init(env.GBF, env.META);
activeCat = lsGet('cat') || null; if (activeCat && !cats.includes(activeCat)) activeCat = null;
renderCats(); renderList(); refreshStatus();
const startRoute = env.route !== undefined ? env.route : (lsGet('route') || null);
show(startRoute && (startRoute === 'missing' || startRoute === 'guides' || startRoute === 'history' || BY[startRoute]) ? startRoute : null, false);
return { show, refresh, back, get route(){ return currentRoute; } };
}
