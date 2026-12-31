// ==UserScript==
// @name         Gooboo Codex
// @namespace    gooboo-assist
// @version      1.17.1
// @description  Fan wiki clicável do Gooboo dentro do jogo: todo termo com o nome da interface, de onde vem, como destrava, calculadoras ligadas ao seu jogo ao vivo, planejador de run e "o que falta" por feature. Só lê o jogo.
// @author       diogoam
// @icon         https://tendsty.github.io/gooboo/favicon-32x32.png
// @homepageURL  https://github.com/diogoam/gooboo-codex
// @match        https://tendsty.github.io/gooboo/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/diogoam/gooboo-codex/main/dist/gooboo-codex.user.js
// @downloadURL  https://raw.githubusercontent.com/diogoam/gooboo-codex/main/dist/gooboo-codex.user.js
// ==/UserScript==

(function () {
  'use strict';
  if (window.__goobooCodex) return; // já carregado (script instalado duas vezes)
  window.__goobooCodex = true;

  // ════════════════════════════════════════════════════════════════════════
  // NÚCLEO COMPARTILHADO GooAssist v2 (idêntico aos scripts de Mining/Gallery/School)
  // O Codex não automatiza nada; usa o núcleo para os timers em Worker (seguem rodando com a
  // aba do jogo em 2º plano enquanto a janela do Codex está na frente) e para o dock no topo.
  // ════════════════════════════════════════════════════════════════════════
  const CORE_V = 2;

  function makeCore() {
    const core = { version: 1, modules: {} };

    core.vue = () => document.querySelector('#app')?.__vue__ || null;
    core.store = () => core.vue()?.$store || window.__vue_store__ || null;

    const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'O', 'N', 'D', 'UD', 'DD', 'TD', 'QaD', 'QiD', 'SxD', 'SpD', 'OD', 'ND', 'V', 'UV', 'DV', 'TV'];
    core.fmt = (n, dec = 2) => {
      if (n === null || n === undefined || Number.isNaN(n)) return '?';
      if (!isFinite(n)) return n > 0 ? '∞' : '-∞';
      const s = n < 0 ? '-' : '';
      n = Math.abs(n);
      if (n === 0) return '0';
      if (n < 0.01) return s + n.toExponential(1);
      if (n < 1000) return s + (Number.isInteger(n) ? String(n) : n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2));
      const e = Math.floor(Math.log10(n) / 3);
      if (e < SUF.length) return s + (n / Math.pow(1000, e)).toFixed(dec) + SUF[e];
      return s + n.toExponential(2);
    };
    core.fmtTime = secs => {
      if (secs === null || secs === undefined || Number.isNaN(secs)) return '?';
      if (!isFinite(secs)) return '∞';
      if (secs <= 0) return 'now';
      secs = Math.round(secs);
      const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600),
        m = Math.floor((secs % 3600) / 60), s = secs % 60;
      if (d > 0) return `${d}d ${h}h`;
      if (h > 0) return `${h}h ${m}m`;
      if (m > 0) return `${m}m ${s}s`;
      return `${s}s`;
    };
    core.pct = r => (r >= 1 ? '+' : '') + core.fmt((r - 1) * 100, 1) + '%';
    core.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    core.rates = {};
    core.sample = () => {
      const st = core.store();
      if (!st?.state?.currency) return;
      const now = Date.now();
      for (const [key, c] of Object.entries(st.state.currency)) {
        const v = c?.value;
        if (typeof v !== 'number') continue;
        const r = core.rates[key];
        if (!r) { core.rates[key] = { last: v, t: now, ema: null }; continue; }
        const dt = (now - r.t) / 1000;
        if (dt <= 0) continue;
        const delta = (v - r.last) / dt;
        if (dt < 120 && delta >= 0) r.ema = r.ema === null ? delta : r.ema * 0.75 + delta * 0.25;
        r.last = v; r.t = now;
      }
    };
    setInterval(core.sample, 4000);
    core.rate = key => core.rates[key]?.ema ?? null;

    const trCache = {};
    core.humanize = s => String(s).replace(/^[a-z]+_/, '').replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase()).trim();
    core.tr = (paths, fallback) => {
      const key = paths.join('|');
      if (key in trCache) return trCache[key] || fallback;
      let out = null;
      const lang = core.vue()?.$vuetify?.lang;
      for (const p of paths) {
        try {
          const t = lang?.t?.('$vuetify.' + p);
          if (typeof t === 'string' && t && !t.startsWith('$vuetify')) { out = t; break; }
        } catch (e) { /* ignore */ }
      }
      trCache[key] = out;
      return out || fallback;
    };

    core.dockItems = [];
    core.dock = el => { core.dockItems.push(el); core.ensureDock(); };
    core.ensureDock = () => {
      let dock = document.getElementById('ga-dock');
      if (!dock) {
        const spacer = document.querySelector('.v-app-bar .v-toolbar__content > .spacer, .v-app-bar .v-toolbar__content > .v-spacer');
        if (!spacer) return;
        dock = document.createElement('div');
        dock.id = 'ga-dock';
        dock.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin-left:8px;';
        spacer.insertAdjacentElement('afterend', dock);
      }
      for (const el of core.dockItems) if (el.parentElement !== dock) dock.appendChild(el);
    };
    setInterval(core.ensureDock, 1500);
    new MutationObserver(() => core.ensureDock()).observe(document.body, { childList: true, subtree: false });

    return core;
  }

  // ── v2 (idêntico ao script de Mining 2.3): funciona minimizado / em segundo plano ─────────
  // O jogo avança via requestAnimationFrame (src/js/tick.js → advance), que o navegador PAUSA com a
  // janela minimizada, aba em 2º plano ou janela coberta (às vezes até com visibilityState 'visible').
  // Timers comuns também são estrangulados (1/min). Solução:
  //   • timers rodam num Web Worker (não estrangulados) → GA.sleep / GA.every
  //   • watchdog: se o relógio do jogo (system.timestamp) atrasar ≥2s, chama o PRÓPRIO advance() do jogo
  //     com o rAF neutralizado. É exatamente o tick normal (tempo real, com autosave), não cria nada.
  //   • segura um Web Lock para o navegador não "congelar" a aba.
  function upgradeCoreV2(core) {
    if (!core.fmtCountdown) core.fmtCountdown = secs => {
      if (secs === null || secs === undefined || Number.isNaN(secs)) return '?';
      if (!isFinite(secs)) return '∞';
      if (secs <= 0) return '0s';
      secs = Math.ceil(secs);
      const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600),
        m = Math.floor((secs % 3600) / 60), s = secs % 60, p2 = n => String(n).padStart(2, '0');
      if (d > 0) return `${d}d ${p2(h)}h ${p2(m)}m`;
      if (h > 0) return `${h}h ${p2(m)}m ${p2(s)}s`;
      if (m > 0) return `${m}m ${p2(s)}s`;
      return `${s}s`;
    };

    // Timers em Worker
    const waiters = new Map();
    let seq = 0, worker = null;
    try {
      const src = 'const t={};onmessage=e=>{const d=e.data;if(d.op==="set"){t[d.id]=setTimeout(()=>{delete t[d.id];postMessage(d.id)},d.ms)}else if(d.op==="every"){t[d.id]=setInterval(()=>postMessage(d.id),d.ms)}else{clearTimeout(t[d.id]);clearInterval(t[d.id]);delete t[d.id]}}';
      worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      worker.onmessage = e => { const w = waiters.get(e.data); if (!w) return; if (!w.repeat) waiters.delete(e.data); try { w.fn(); } catch (err) { console.error('[GooAssist]', err); } };
    } catch (e) { worker = null; }
    core.workerTimers = !!worker;
    core.setTimeout = (fn, ms) => {
      if (!worker) return { cancel: (h => () => clearTimeout(h))(setTimeout(fn, ms)) };
      const id = ++seq; waiters.set(id, { fn, repeat: false }); worker.postMessage({ op: 'set', id, ms: Math.max(0, ms) });
      return { cancel: () => { waiters.delete(id); worker.postMessage({ op: 'clear', id }); } };
    };
    core.every = (ms, fn) => {
      if (!worker) return { cancel: (h => () => clearInterval(h))(setInterval(fn, ms)) };
      const id = ++seq; waiters.set(id, { fn, repeat: true }); worker.postMessage({ op: 'every', id, ms });
      return { cancel: () => { waiters.delete(id); worker.postMessage({ op: 'clear', id }); } };
    };
    core.sleep = (ms, signal) => new Promise((res, rej) => {
      if (signal?.aborted) return rej(new DOMException('Aborted', 'AbortError'));
      const h = core.setTimeout(res, ms);
      signal?.addEventListener('abort', () => { h.cancel(); rej(new DOMException('Aborted', 'AbortError')); }, { once: true });
    });

    // Função advance() do jogo, achada pelo runtime do webpack (nomes minificados mudam a cada build)
    core.findAdvance = () => {
      if (core._advance !== undefined) return core._advance;
      core._advance = null;
      try {
        let req = null;
        const chunk = Object.keys(window).find(k => /^webpackChunk/.test(k));
        window[chunk].push([['ga_core_' + Date.now()], {}, r => { req = r; }]);
        for (const id of Object.keys(req?.m || {})) {
          const src = String(req.m[id]);
          if (!src.includes('requestAnimationFrame') || !src.includes('longestOfflineTime')) continue;
          const ex = req(id);
          for (const k of Object.keys(ex)) {
            const f = ex[k];
            if (typeof f === 'function' && f.length === 0 && String(f).includes('requestAnimationFrame')) core._advance = f;
          }
        }
      } catch (e) { /* ignore */ }
      return core._advance;
    };
    core.bg = { enabled: true, ticks: 0, lastLag: 0, last: null, error: null };
    core.bgAdvance = () => {
      const st = core.store();
      const ts = st?.state?.system?.timestamp;
      if (!core.bg.enabled || ts === null || ts === undefined) return;
      const lag = Math.floor(Date.now() / 1000) - ts;
      core.bg.lastLag = lag;
      if (lag < 2) return;
      const adv = core.findAdvance();
      if (!adv) return;
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = () => 0;
      try { adv(); core.bg.ticks++; core.bg.last = Date.now(); } catch (e) { core.bg.error = e.message; } finally { window.requestAnimationFrame = raf; }
    };
    if (!core._bgTimer) core._bgTimer = core.every(1000, core.bgAdvance);
    try { if (navigator.locks && !core._lock) { core._lock = true; navigator.locks.request('gooassist-keepalive', () => new Promise(() => {})); } } catch (e) { /* ignore */ }
    // amostragem de taxas e dock também pelo Worker
    if (!core._sampleTimer) core._sampleTimer = core.every(4000, () => core.sample?.());
    core.version = Math.max(core.version || 0, 2);
    return core;
  }

  if (!window.GooAssist) window.GooAssist = makeCore();
  // Atualiza no lugar (outros scripts guardaram a referência ao objeto)
  if ((window.GooAssist._v2 || 0) < 1) { upgradeCoreV2(window.GooAssist); window.GooAssist._v2 = 1; }
  const GA = window.GooAssist;
  // ── Ordem dos chips no dock (peça comum a todos os scripts Gooboo Assist; quem carregar primeiro instala) ──
  // Ordem = ordem das features no menu do jogo; Sorteios logo à esquerda do Codex; Codex sempre o último.
  // Cada chip vale pelo atributo data-ga-order (scripts novos) ou, nos scripts antigos, pelo emoji do texto.
  // Botão ▶/⏸ (classe com "play") anda junto com o chip que ficou antes dele. Idempotente: só mexe se a ordem estiver errada.
  (function installDockSort() {
    const V = 1;
    if ((window.__gaDockSort || 0) >= V) return;
    window.__gaDockSort = V;
    const BY_EMOJI = [['⛏', 10], ['🏘', 20], ['🔨', 21], ['⚔', 30], ['🛡', 30], ['🌾', 40], ['🎨', 50], ['🎓', 60], ['🎲', 90], ['📖', 100]];
    const isPlay = el => /play/.test(el.className || '') || /^[▶⏸]$/.test((el.textContent || '').trim());
    const orderOf = el => {
      if (el.dataset.gaOrder) return +el.dataset.gaOrder;
      const t = (el.textContent || '').trim();
      for (const [e, o] of BY_EMOJI) if (t.startsWith(e)) return o;
      return 80; // chip desconhecido: depois da School, antes de Sorteios/Codex
    };
    let busy = false;
    function sortDock() {
      const dock = document.getElementById('ga-dock');
      if (!dock || busy) return;
      const kids = [...dock.children];
      // grupos: chip + os botões ▶/⏸ que vêm logo depois dele (o par fica marcado para as próximas vezes)
      const groups = [];
      for (const el of kids) if (!isPlay(el)) groups.push({ head: el, els: [el], o: orderOf(el) });
      let prev = null;
      for (const el of kids) {
        if (!isPlay(el)) { prev = el; continue; }
        if (!(el.__gaOwner && kids.includes(el.__gaOwner))) el.__gaOwner = prev;
        const g = groups.find(x => x.head === el.__gaOwner);
        if (g) g.els.push(el); else groups.push({ head: el, els: [el], o: 85 });
      }
      const want = groups.map((g, i) => ({ ...g, i })).sort((a, b) => a.o - b.o || a.i - b.i).flatMap(g => g.els);
      if (want.every((el, i) => el === kids[i])) return;
      busy = true;
      try { for (const el of want) dock.appendChild(el); } finally { busy = false; }
    }
    let obs = null, watched = null;
    function watch() {
      const dock = document.getElementById('ga-dock');
      if (dock && dock !== watched) {
        if (obs) obs.disconnect();
        obs = new MutationObserver(() => { if (!busy) sortDock(); });
        obs.observe(dock, { childList: true });
        watched = dock;
      }
      sortDock();
    }
    setInterval(watch, 1500); // só arruma a UI; o dock é recriado pelo núcleo quando a barra do jogo é refeita
    watch();
  })();
  // ─── Histórico de progresso (1.10) ─────────────────────────────────────────
  // A cada 20 s (timer do Worker, roda com o painel fechado e o jogo minimizado) tira uma foto pequena do save e
  // compara com a anterior. Cada diferença vira um registro: de onde veio cada ponto de Global level (as 8 partes do
  // meta.globalLevelParts e a causa de cada uma) e o resto que mudou (achievement, relic, note, card, shiny, livro,
  // unlock, prestige). Na 1ª foto depois de abrir o jogo, a diferença é o que aconteceu com o jogo fechado.
  // 1.10.2: um log por save (playerId). Quando um save é carregado (abrir o jogo, importar, outro save), compara a hora
  // em que aquele save foi gravado (agora − system.offlineTime) com a última foto: mais antigo → os registros depois dele
  // são marcados como linha do tempo abandonada (não apaga, sai dos totais); mais novo → "save from elsewhere".
  // Só lê o jogo; guarda em localStorage (gcodex_hsnap2 = última foto por save, gcodex_hist2 = registros por save, 600 cada).
  const HISTORY = (() => {
    const K_SNAP = 'gcodex_hsnap', K_LOG = 'gcodex_hist', K_SINCE = 'gcodex_hsince', MAX = 600;
    const lsJ = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
    const lsP = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço: segue */ } };
    let log = lsJ(K_LOG, []);
    const cropGL = l => Math.min(l, Math.floor(l / 2) + 5, 25);
    function snap() {
      const S = GA.store()?.state;
      if (!S?.meta?.globalLevel || !S.system?.playerId) return null;
      const st = k => S.stat[k]?.total ?? 0;
      const o = { t: Date.now(), pid: S.system.playerId, gl: S.meta.globalLevel, parts: { ...S.meta.globalLevelParts } };
      o.depth = [st('mining_maxDepth0'), st('mining_maxDepth1')];
      o.zone = st('horde_maxZone');
      o.beauty = st('gallery_beauty') > 0 ? Math.floor(Math.log(st('gallery_beauty')) / Math.log(4)) : 0;
      o.crop = {}; for (const [k, c] of Object.entries(S.farm?.crop || {})) if (c.type !== 'special') o.crop[k] = Math.max(c.level, c.levelMax);
      o.house = {}; for (const [k, u] of Object.entries(S.upgrade?.item || {})) if (u.feature === 'village' && u.type === 'building' && u.subtype === 'housing') o.house[k] = Math.min(25, u.level);
      o.mile = {}; for (const [k, c] of Object.entries(S.village?.crafting || {})) o.mile[k] = Object.keys(c.milestone || {}).filter(n => c.crafted >= +n).length;
      o.bp = {}; for (const [k, c] of Object.entries(S.horde?.fighterClass || {})) for (const [q, n] of Object.entries(c.questsCompleted || {})) if (n) o.bp[k + '.' + q] = n;
      o.ach = {}; for (const [k, a] of Object.entries(S.achievement || {})) if (a.level) o.ach[k] = a.level;
      o.relic = Object.keys(S.relic?.item || {}).filter(k => S.relic.item[k].found);
      o.note = Object.keys(S.note || {}).filter(k => S.note[k].found);
      o.card = Object.keys(S.card?.card || {}).filter(k => S.card.card[k].amount > 0);
      o.shiny = Object.keys(S.card?.card || {}).filter(k => S.card.card[k].foundShiny);
      o.book = Object.keys(S.school?.book || {}).filter(k => S.school.book[k].owned);
      o.unl = Object.keys(S.unlock || {}).filter(k => S.unlock[k].use);
      // 1.16.1: itens (o que o jogador acha ou sobe de nível fora do Global level)
      const keysIf = (obj, f) => Object.keys(obj || {}).filter(k => { try { return f(obj[k]); } catch { return false; } });
      const lvls = (obj, f) => { const r = {}; for (const [k, x] of Object.entries(obj || {})) { let v = 0; try { v = f(x); } catch { /* ignore */ } if (v > 0) r[k] = v; } return r; };
      o.equip = keysIf(S.horde?.items, x => x.found);
      o.mast = lvls(S.horde?.items, x => x.found ? x.masteryLevel : 0);
      o.heir = keysIf(S.horde?.heirloom, x => x.amount > 0);
      o.trink = keysIf(S.horde?.trinket, x => x.amount > 0);
      o.tower = lvls(S.horde?.tower, x => x.highest);
      o.idea = keysIf(S.gallery?.idea, x => x.owned);
      o.shape = keysIf(S.gallery?.shape, x => x.unlocked);
      o.seed = keysIf(S.farm?.crop, x => x.found);
      o.fbuild = keysIf(S.farm?.building, x => x.max > 0);
      o.cons = keysIf(S.consumable, x => x.found);
      o.craft = keysIf(S.village?.crafting, x => x.unlocked);
      o.glyph = lvls(S.relic?.glyph, x => Math.floor(x.progress));
      o.cryo = {}; for (const [f, c] of Object.entries(S.cryolab || {})) (c.level || []).forEach((l, i) => { if (l > 0) o.cryo[f + '.' + i] = l; });
      o.pres = {}; for (const k of Object.keys(S.stat || {})) if (/_prestigeCount$/.test(k)) o.pres[k] = st(k);
      o.off = S.system.offlineTime ?? 0; // muda a cada save carregado (abrir o jogo ou importar)
      o.tot = {}; for (const [k, v] of Object.entries(S.stat || {})) if (v.total > 0) o.tot[k] = v.total; // totais só sobem numa mesma linha do tempo
      o.scr = S.system.screen;
      o.asv = S.system.settings?.general?.items?.autosaveTimer?.value ?? 30;
      return o;
    }
    // 1.17.1: o jogo zera alguns itens (equipamento "found" no prestige da Horde com maestria < 1, receitas da Village
    // no reset do upgrade, …). A foto guardada é a união de tudo já visto nesta linha do tempo (níveis: o maior), então
    // achar de novo não vira "New …" outra vez.
    const EVER_LIST = ['equip', 'heir', 'trink', 'idea', 'shape', 'seed', 'fbuild', 'cons', 'craft'], EVER_LV = ['mast', 'tower', 'glyph', 'cryo'];
    function carry(prev, s) {
      for (const k of EVER_LIST) if (prev[k] && s[k]) s[k] = [...new Set([...prev[k], ...s[k]])];
      for (const k of EVER_LV) if (prev[k] && s[k]) { const m = { ...prev[k] }; for (const [x, v] of Object.entries(s[k])) m[x] = Math.max(m[x] ?? 0, v); s[k] = m; }
      return s;
    }
    // causas de cada parte do Global level
    // as partes do GL só sobem: uma queda é um save mais antigo carregado e não entra
    function diff(a, b) {
      const parts = {}, items = [];
      for (const p of new Set([...Object.keys(a.parts || {}), ...Object.keys(b.parts || {})])) { const x = a.parts?.[p] ?? 0, y = b.parts?.[p] ?? 0; if (y > x) parts[p] = [x, y]; }
      const add = (kind, part, id, x, y, extra) => items.push({ k: kind, p: part, id, a: x, b: y, ...(extra || {}) });
      [0, 1].forEach(i => { if (b.depth[i] > a.depth[i]) add('depth', 'mining_' + i, 'mining_maxDepth' + i, a.depth[i] - 1, b.depth[i] - 1); });
      if (b.zone > a.zone) add('zone', 'horde_0', 'horde_maxZone', a.zone - 1, b.zone - 1);
      if (b.beauty > a.beauty) add('beauty', 'gallery_0', 'gallery_beauty', a.beauty, b.beauty);
      for (const [k, v] of Object.entries(b.crop)) { const u = a.crop?.[k] ?? 0; if (v > u) { const g = cropGL(v) - cropGL(u); add('crop', g > 0 ? 'farm_0' : null, k, u, v, { g }); } }
      // housing e milestones voltam a 0 no prestige da Village: a parte do GL guarda o recorde, então só contam quando ela sobe
      if (parts.village_0) for (const [k, v] of Object.entries(b.house)) { const u = a.house?.[k] ?? 0; if (v > u) add('house', 'village_0', k, u, v); }
      if (parts.village_1) for (const [k, v] of Object.entries(b.mile)) { const u = a.mile?.[k] ?? 0; if (v > u) add('mile', 'village_1', k, u, v); }
      for (const [k, v] of Object.entries(b.bp)) { const u = a.bp?.[k] ?? 0; if (v > u) add('bp', 'horde_1', k, u, v); }
      for (const [k, v] of Object.entries(b.ach)) { const u = a.ach?.[k] ?? 0; if (v > u) add('ach', null, k, u, v); }
      for (const [k, v] of Object.entries(b.pres)) { const u = a.pres?.[k] ?? 0; if (v > u) add('pres', null, k, u, v); }
      const news = (kind, key) => { const old = new Set(a[key] || []); for (const k of b[key] || []) if (!old.has(k)) add(kind, null, k); };
      news('relic', 'relic'); news('note', 'note'); news('card', 'card'); news('shiny', 'shiny'); news('book', 'book'); news('unl', 'unl');
      // itens: listas que só crescem e níveis que só sobem (snapshots antigos sem o campo não geram nada)
      const newsIf = (kind, key) => { if (a[key]) news(kind, key); };
      newsIf('equip', 'equip'); newsIf('heir', 'heir'); newsIf('trink', 'trink'); newsIf('idea', 'idea'); newsIf('shape', 'shape'); newsIf('seed', 'seed'); newsIf('fbuild', 'fbuild'); newsIf('cons', 'cons'); newsIf('craft', 'craft');
      const ups = (kind, key) => { if (!a[key]) return; for (const [k, v] of Object.entries(b[key] || {})) { const u = a[key][k] ?? 0; if (v > u) add(kind, null, k, u, v); } };
      ups('mast', 'mast'); ups('tower', 'tower'); ups('glyph', 'glyph'); ups('cryo', 'cryo');
      return { parts, items };
    }
    // ── um log por save (playerId). Formato: gcodex_hist2 = { pid: { since, ev: [...] } }, gcodex_hsnap2 = { pid: última foto }
    const K_LOGS = 'gcodex_hist2', K_SNAPS = 'gcodex_hsnap2';
    let books = lsJ(K_LOGS, null), snaps = lsJ(K_SNAPS, null);
    if (!books) { // migra a 1.10.0/1.10.1 (um log só) para o save da última foto
      books = {}; snaps = {};
      const old = lsJ(K_SNAP, null);
      if (old && old.pid) { books[old.pid] = { since: lsJ(K_SINCE, old.t), ev: log }; snaps[old.pid] = old; }
      lsP(K_LOGS, books); lsP(K_SNAPS, snaps);
      try { localStorage.removeItem(K_LOG); localStorage.removeItem(K_SNAP); localStorage.removeItem(K_SINCE); } catch { /* ignore */ }
    }
    let curPid = null;
    const book = pid => (books[pid] = books[pid] || { since: Date.now(), ev: [] });
    const saveAll = () => { lsP(K_LOGS, books); lsP(K_SNAPS, snaps); };
    const pushEv = (pid, e) => { const b = book(pid); b.ev.push(e); if (b.ev.length > MAX) b.ev = b.ev.slice(-MAX); };
    // algum total de estatística caiu = estado de antes do último registro (save mais antigo)
    const wentBack = (a, b) => { for (const [k, v] of Object.entries(a.tot || {})) if ((b.tot?.[k] ?? 0) < v * (1 - 1e-9) - 1e-9) return true; return b.gl < a.gl; };
    // 1.10.3: a aba sabe se o jogo está salvando. O jogo não salva numa aba duplicada ("already open", main.js) nem com o
    // resumo offline aberto (js/tick.js). Lê a hora do último save gravado no navegador (goobooSavefile) para confirmar.
    const st = { dup: false, summarySince: null, lastSave: null, savePid: null };
    const readSave = () => { try { const raw = localStorage.getItem('goobooSavefile'); if (!raw) return; const f = JSON.parse(raw[0] === '{' ? raw : atob(raw)); st.lastSave = (f.timestamp || 0) * 1000; st.savePid = f.playerId ?? null; } catch { /* ignore */ } };
    function tick() {
      const S0 = GA.store()?.state;
      st.dup = S0?.system?.screen === 'tab-duplicate';
      st.summarySince = S0?.system?.screen === 'offlineSummary' ? (st.summarySince ?? Date.now()) : null;
      readSave();
      // aba duplicada: não grava nada (o progresso dela não é salvo e o log é dividido com a outra aba)
      if (st.dup) return;
      // relê o que outra aba possa ter gravado antes de mexer
      books = lsJ(K_LOGS, books) || books; snaps = lsJ(K_SNAPS, snaps) || snaps;
      const s = snap(); if (!s) return;
      const first = !tick.ran; tick.ran = true;
      const prev = snaps[s.pid];
      const switched = curPid !== null && curPid !== s.pid;
      curPid = s.pid;
      if (!prev) { book(s.pid); snaps[s.pid] = s; saveAll(); return; } // save novo: só a base
      // um save foi carregado: abrir o jogo, importar um arquivo ou trocar de save
      const loaded = first || switched || s.off !== prev.off;
      let src;
      if (loaded) {
        const tSave = s.t - (s.off || 0) * 1000;           // quando aquele save foi gravado
        const tol = Math.max(90, (s.asv || 30) + 30) * 1000; // intervalo de autosave + folga
        const older = tSave < prev.t - tol || wentBack(prev, s);
        if (older) {
          // save mais antigo: o que foi registrado depois dele ficou numa linha do tempo abandonada (não apaga)
          const cut = Math.min(tSave, prev.t);
          for (const e of book(s.pid).ev) if (e.t > cut && !e.gone && !e.mark) e.gone = s.t;
          pushEv(s.pid, { t: s.t, t0: cut, gl: [prev.gl, s.gl], mark: 'older', parts: {}, items: [] });
          snaps[s.pid] = s; saveAll(); return;
        }
        src = tSave > prev.t + tol ? 'elsewhere' : first ? 'closed' : 'load';
      } else if (s.gl < prev.gl) { snaps[s.pid] = carry(prev, s); saveAll(); return; } // queda sem save carregado: só rebase (mantém o já visto)
      const d = diff(prev, s);
      if (Object.keys(d.parts).length || d.items.length) pushEv(s.pid, { t: s.t, t0: prev.t, gl: [prev.gl, s.gl], src: loaded ? src : undefined, summary: s.scr === 'offlineSummary' ? 1 : undefined, parts: d.parts, items: d.items.slice(0, 200) });
      // registro confirmado quando o jogo grava um save com hora igual ou depois dele
      if (st.lastSave && st.savePid === s.pid) for (const e of book(s.pid).ev) if (!e.saved && !e.mark && !e.gone && e.t <= st.lastSave + 1000) e.saved = 1;
      snaps[s.pid] = carry(prev, s); saveAll();
    }
    const cur = () => curPid ? book(curPid) : { since: null, ev: [] };
    return { tick, status: () => ({ ...st, pid: curPid }), events: () => cur().ev, since: () => cur().since, clear: () => { if (curPid) { books[curPid] = { since: Date.now(), ev: [] }; saveAll(); } }, others: () => Object.keys(books).filter(p => p !== curPid && books[p].ev.length).length };
  })();
  GA.every(20000, () => { try { HISTORY.tick(); } catch (e) { console.warn('[Codex] history', e); } });
  setTimeout(() => { try { HISTORY.tick(); } catch (e) { /* ignore */ } }, 8000);

  const VERSION = '1.17.1';
  const DATA_HASH = '89428ddb4fd3';
  const DATA_URLS = [
    'https://raw.githubusercontent.com/diogoam/gooboo-codex/main/data/codex-data.json',
    'https://cdn.jsdelivr.net/gh/diogoam/gooboo-codex@main/data/codex-data.json',
  ];
  const CSS_DOC = "\n/* Layout: two-pane codex — searchable index rail on the left, the entry \"page\" on the right; stacks on phones. */\n:root{\n  --bg:#eef1ef; --panel:#f8faf9; --ink:#17201c; --muted:#5b6862; --line:#d5ddd8;\n  --accent:#1d6f62; --accent-ink:#ffffff; --link:#16655a; --chip:#e2e8e5; --hl:#fff3c4;\n  --good:#2c7a3f; --bad:#b0403b; --mining:#a0612a; --village:#3f8a3a; --horde:#b23a3a; --farm:#7a9a1c; --gallery:#7c4bb3; --meta:#4f6a86;\n  --f-display:\"Baloo 2\", \"Trebuchet MS\", system-ui, sans-serif;\n  --f-body:\"Nunito Sans\", system-ui, -apple-system, \"Segoe UI\", sans-serif;\n  --f-mono:\"JetBrains Mono\", ui-monospace, SFMono-Regular, Menlo, monospace;\n  color-scheme:light;\n}\n@media (prefers-color-scheme: dark){ :root:not([data-theme=\"light\"]){\n  --bg:#111614; --panel:#18201d; --ink:#e3ebe7; --muted:#97a69f; --line:#2b3632;\n  --accent:#5cc2ae; --accent-ink:#0b1412; --link:#7fd6c4; --chip:#222c28; --hl:#4a4220;\n  --good:#6fcf86; --bad:#f08a84; --mining:#e0975a; --village:#7cc56f; --horde:#ec7b7b; --farm:#b9d55a; --gallery:#b58ff0; --meta:#93add0;\n  color-scheme:dark; } }\n:root[data-theme=\"dark\"]{\n  --bg:#111614; --panel:#18201d; --ink:#e3ebe7; --muted:#97a69f; --line:#2b3632;\n  --accent:#5cc2ae; --accent-ink:#0b1412; --link:#7fd6c4; --chip:#222c28; --hl:#4a4220;\n  --good:#6fcf86; --bad:#f08a84; --mining:#e0975a; --village:#7cc56f; --horde:#ec7b7b; --farm:#b9d55a; --gallery:#b58ff0; --meta:#93add0;\n  color-scheme:dark; }\n*{box-sizing:border-box}\nhtml,body{height:100%}\nbody{background:var(--bg);color:var(--ink);font:15px/1.55 var(--f-body);}\nbody::before{content:\"\";position:fixed;inset:0 0 auto;height:env(safe-area-inset-top,0px);z-index:10;background:var(--bg)}\na{color:var(--link)}\n:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}\n.app{display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);height:100%;padding-left:max(0px,env(safe-area-inset-left,0px));padding-right:max(0px,env(safe-area-inset-right,0px))}\n.rail{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--line);background:var(--panel)}\n.brand{padding:18px 16px 10px;display:flex;align-items:baseline;gap:10px}\n.brand h1{font:800 26px/1 var(--f-display);margin:0;letter-spacing:-.01em}\n.brand h1 button{all:unset;cursor:pointer}\n.brand span{font-size:12px;color:var(--muted)}\n.search{padding:0 16px 10px}\n.search input{width:100%;font:15px var(--f-body);padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)}\n.cats{display:flex;gap:6px;flex-wrap:wrap;padding:0 16px 10px;max-height:118px;overflow:auto}\n.cat{font:600 12px var(--f-body);border:1px solid var(--line);background:transparent;color:var(--muted);padding:3px 9px;border-radius:999px;cursor:pointer}\n.cat[aria-pressed=\"true\"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}\n.count{font:12px var(--f-mono);color:var(--muted);padding:0 16px 6px}\n.list{overflow:auto;flex:1;min-height:0;padding:0 8px 16px;list-style:none;margin:0}\n.list li button{all:unset;display:flex;gap:10px;align-items:center;width:100%;box-sizing:border-box;padding:7px 8px;border-radius:8px;cursor:pointer}\n.list li button:hover,.list li button[aria-current=\"true\"]{background:var(--chip)}\n.list .nm{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}\n.list .ct{font-size:11px;color:var(--muted);white-space:nowrap}\n.dot{width:10px;height:10px;border-radius:50%;flex:none;background:var(--meta)}\n.main{overflow:auto;min-width:0}\n.page{max-width:820px;padding-block:28px 64px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));margin:0 auto}\n.crumbs{display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:13px;color:var(--muted)}\n.tag{font:700 11px var(--f-body);letter-spacing:.06em;text-transform:uppercase;padding:2px 8px;border-radius:6px;background:var(--chip);color:var(--ink)}\n.tag.f{color:#fff}\n.page h2{font:800 clamp(28px,5vw,40px)/1.05 var(--f-display);margin:12px 0 4px;text-wrap:balance;display:flex;gap:12px;align-items:center}\n.swatch{width:22px;height:22px;border-radius:7px;flex:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}\n.key{font:12px var(--f-mono);color:var(--muted)}\n.key button{all:unset;cursor:pointer;border-bottom:1px dashed var(--line)}\n.desc{font-size:16px;margin:16px 0 4px;padding:12px 14px;background:var(--panel);border:1px solid var(--line);border-radius:12px;max-width:65ch}\n.desc small{display:block;font-size:11px;color:var(--muted);letter-spacing:.05em;text-transform:uppercase;margin-bottom:4px}\nsection.s{margin-top:22px}\nsection.s h3{font:700 13px var(--f-body);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0 0 8px;padding-bottom:6px;border-bottom:1px solid var(--line)}\nsection.s ul{margin:0;padding-left:18px}\nsection.s li{margin:3px 0;max-width:72ch;overflow-wrap:anywhere}\nsection.s li::marker{color:var(--muted)}\n.num{font-family:var(--f-mono);font-size:.92em}\na.x{text-decoration:none;border-bottom:1px solid color-mix(in srgb,var(--link) 40%,transparent);font-weight:600}\na.x:hover{border-bottom-color:var(--link)}\n.miss{color:var(--muted);font-style:italic}\ndetails.back{margin-top:26px}\ndetails.back summary{cursor:pointer;font:700 13px var(--f-body);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}\ndetails.back ul{columns:2;column-gap:24px;padding-left:18px}\n.home h2{font:800 clamp(34px,6vw,52px)/1 var(--f-display);margin:8px 0 10px}\n.home p{max-width:62ch;color:var(--muted);font-size:16px}\n.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-top:18px}\n.tile{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:2px;padding:12px 14px;border-radius:12px;background:var(--panel);border:1px solid var(--line)}\n.tile:hover{border-color:var(--accent)}\n.tile b{font:700 17px var(--f-display)}\n.tile span{font:12px var(--f-mono);color:var(--muted)}\n.start{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}\n.start a{padding:6px 12px;border-radius:999px;background:var(--chip);text-decoration:none;color:var(--ink);font-weight:600}\nmark{background:var(--hl);color:inherit;border-radius:3px}\n.back-btn{display:none}\n@media (max-width:760px){\n  .app{grid-template-columns:1fr;height:auto}\n  .rail{border-right:0;border-bottom:1px solid var(--line);position:static}\n  .list{max-height:42vh}\n  .app.reading .rail{display:none}\n  .back-btn{display:inline-block;all:unset;cursor:pointer;color:var(--link);font-weight:700;margin-bottom:6px}\n  details.back ul{columns:1}\n}\n@media (prefers-reduced-motion: no-preference){ .tile,.list li button{transition:background .15s,border-color .15s} }\n\n.btn{font:700 13px var(--f-body);border:0;border-radius:8px;padding:6px 12px;cursor:pointer;background:var(--accent);color:var(--accent-ink)}\n.btn.ghost{background:transparent;color:var(--muted);border:1px solid var(--line)}\nsection.lab{margin-top:22px;padding:14px 16px 16px;border:1px solid var(--line);border-radius:14px;background:var(--panel)}\nsection.lab h3{font:800 20px/1.2 var(--f-display);margin:0 0 10px;color:var(--ink)}\nsection.lab h4{font:700 12px var(--f-body);letter-spacing:.07em;text-transform:uppercase;color:var(--muted);margin:16px 0 6px}\n.kpis{display:flex;flex-wrap:wrap;gap:10px}\n.kpis>div{display:flex;flex-direction:column;gap:1px;padding:8px 12px;border-radius:10px;background:var(--bg);min-width:140px;flex:1 1 140px}\n.kpis small{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}\n.kpis b{font:800 20px/1.2 var(--f-display);font-variant-numeric:tabular-nums}\n.kpis span{font-size:12px;color:var(--muted)}\n.kpis .sim{outline:2px solid var(--accent)}\n.fields{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;margin-bottom:10px}\n.fld{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--muted)}\n.ni,.fld select{font:14px var(--f-mono);padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);width:100%}\n.tbl{overflow-x:auto;margin-top:6px}\n.tbl.tall{max-height:360px;overflow-y:auto}\n.tbl table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}\n.tbl th{text-align:left;font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);padding:6px 8px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--panel)}\n.tbl td{padding:5px 8px;border-bottom:1px solid var(--line);vertical-align:top}\n.tbl tr.dim td{opacity:.55}\n.tbl tr.best td{background:color-mix(in srgb,var(--good) 14%,transparent)}\n.up{color:var(--good)} .down{color:var(--bad)}\n.nowrap{white-space:nowrap}\nbutton.st{font:700 14px var(--f-mono);width:26px;height:26px;border-radius:6px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer;margin-left:4px}\n.reset{margin-top:10px;font:600 12px var(--f-body);background:transparent;border:1px solid var(--line);color:var(--muted);border-radius:8px;padding:4px 10px;cursor:pointer}\n.hint{font-size:12px;color:var(--muted);margin:8px 0 0}\n.verdict{font-weight:700;margin:10px 0 0}\n.advice{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:12px}\n.advice>div{padding:10px 12px;border-radius:10px;background:var(--bg);border-left:3px solid var(--accent)}\n.advice b{font:700 14px var(--f-display)}\n.advice p{margin:4px 0 0;font-size:13.5px}\nul.plain{margin:0;padding-left:18px}\n.plan .goals{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}\n.plan article{padding:10px 12px;border-radius:10px;background:var(--bg)}\n.plan article h4{margin-top:0;color:var(--ink)}\n.plan article ul{padding-left:18px;margin:4px 0;font-size:13.5px}\n.plan article p{margin:6px 0 2px;font-size:13.5px}\n.mh{font:800 20px var(--f-display);margin:22px 0 8px}\ndetails.mgroup{margin-top:12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);padding:0 12px}\ndetails.mgroup>summary{cursor:pointer;padding:10px 0;display:flex;flex-wrap:wrap;gap:10px;align-items:center}\ndetails.mgroup>summary b{font:700 16px var(--f-display)}\ndetails.mgroup .miss-list{padding-bottom:12px}\ndetails.mgroup .miss-item{background:var(--bg)}\n.tag.near{background:var(--good);color:var(--accent-ink)}\n.rail-links{padding:0 16px 10px}\n.rail-links a{display:block;text-align:center;text-decoration:none}\n.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}\n.miss-filter{max-width:320px;margin-bottom:10px}\n.miss-list{display:grid;gap:8px}\n.miss-item{padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel);font-size:14px}\n.miss-item h4{margin:0 0 4px;font:700 16px var(--f-display)}\n.pbar{display:inline-block;width:120px;height:8px;border-radius:4px;background:var(--chip);vertical-align:middle;overflow:hidden}\n.pbar i{display:block;height:100%;background:var(--accent)}\n.banner{margin-top:14px;padding:10px 14px;border-radius:10px;background:var(--chip);font-size:14px}\n\n/* Extras do userscript: barra de ferramentas, status ao vivo, mensagens, painel embutido */\n.brand{justify-content:space-between;align-items:center}\n.brand .tools{display:inline-flex;gap:4px}\n.ib{font:700 14px var(--f-body);width:30px;height:30px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer;display:inline-grid;place-items:center;padding:0}\n.ib:disabled{opacity:.35;cursor:default}\n.live{display:flex;gap:8px;align-items:center;margin:0 16px 10px;font:600 13px var(--f-body);color:var(--muted)}\n.st-dot{width:8px;height:8px;border-radius:50%;background:var(--muted);flex:none}\n.st-dot.on{background:var(--good);box-shadow:0 0 0 3px color-mix(in srgb,var(--good) 25%,transparent)}\n.rail-links{padding:0 16px 10px}\n.msgbox{padding:32px 24px;font:15px/1.55 var(--f-body);color:var(--ink)}\n.wrap{height:100%;background:var(--bg);color:var(--ink);font:15px/1.55 var(--f-body)}\nbody{margin:0}\n.brand h1{font-size:22px}\n.brand h1 .ver{font:500 11px var(--f-body);color:var(--ink-3,#888);margin-left:4px;vertical-align:middle}\n/* 1.3: full-text search, merged sections, \"What's missing\" */\n.list li button{flex-wrap:wrap}\n.list .hit{flex-basis:100%;font-size:12px;line-height:1.35;color:var(--muted);padding-left:18px;white-space:normal}\n.list .hit b{font-weight:700}\n.s h4.sub{margin:10px 0 2px;font:700 12px var(--f-body);text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}\ndetails.back ul.men{columns:1;margin-bottom:8px}\n.chip-i{display:inline-block;font:600 11px var(--f-body);padding:1px 7px;border-radius:999px;background:var(--chip);color:var(--ink);margin-left:4px;white-space:nowrap}\n.chip-i.now{background:var(--good);color:var(--accent-ink)}\n.chip-i.warn{background:color-mix(in srgb,#e8a33d 35%,transparent)}\n.tudo tr.done td{opacity:.6}\n.tudo tr.done td .tt{text-decoration:line-through}\n.tudo details summary{cursor:pointer}\n.tudo details ul{margin:6px 0 2px 16px;padding:0;font-size:13px}\n.tudo details li{margin:2px 0}\n/* 1.4: new-version notice, minimized strip, event guide banner, guides page */\n.brand h1 .ver.new a{color:var(--good);font-weight:700}\n.mini{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;gap:10px;padding-top:10px;background:var(--panel);border-left:1px solid var(--line)}\n.mini span{writing-mode:vertical-rl;font:700 13px var(--f-body);color:var(--muted);letter-spacing:.04em}\n.banner.guide{margin:12px 0 0;border-left:3px solid var(--accent)}\n.home .chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}\n.home .chips a{padding:8px 14px;border-radius:999px;background:var(--accent);color:var(--accent-ink);text-decoration:none;font-weight:700}\n.guides h3{font:800 20px var(--f-display);margin:20px 0 6px}\n.guides .tile{text-decoration:none;color:inherit}\n.guides .tile span{font:13px var(--f-body);white-space:normal}\n\n.own{display:inline-flex;flex-wrap:wrap;gap:6px;align-items:baseline;margin:6px 0 2px;padding:4px 10px;border-radius:999px;font-size:13px;border:1px solid}\n.own span{font-size:12px;opacity:.85}\n.own.yes{color:#16a34a;border-color:rgba(34,197,94,.5);background:rgba(34,197,94,.12)}\n.own.no{color:#dc2626;border-color:rgba(239,68,68,.5);background:rgba(239,68,68,.1)}\n.own.part{color:#ca8a04;border-color:rgba(234,179,8,.5);background:rgba(234,179,8,.12)}\n.banner.own{display:block;border-radius:10px;font-size:13px}\n.om{margin-left:4px;font-size:11px;font-weight:700}.om.yes{color:#16a34a}.om.no{color:#dc2626}.om.part{color:#ca8a04}\n/* Progress log (1.10) */\n.hist-ev{border:1px solid var(--line,rgba(127,127,127,.25));border-radius:10px;padding:8px 12px;margin:8px 0}\n.hist-ev .hist-h{margin-bottom:4px}\n.hist-ev ul{margin:2px 0 2px 18px;padding:0}\n.hist-ev li{margin:2px 0}\n.hist-ev .up{color:#2e9d5b}\n.hist-gone{opacity:.5}\n.hist-gone li,.hist-gone .hist-h b{text-decoration:line-through}\n.hist-mark{border-style:dashed}\n.hist-un{border-color:rgba(239,68,68,.6)}\n/* 1.11.1: card → deck */\n.tag.deckbtn{border:0;cursor:pointer;font:700 11px var(--f-body)}\n.tag.deckbtn:hover{background:var(--accent);color:var(--accent-ink)}\n.banner.deck{margin:8px 0 0;padding:6px 12px;font-size:13px}\n.linkbtn{all:unset;cursor:pointer;color:var(--link);font-weight:700;border-bottom:1px solid currentColor}\n/* 1.16.0: game icons (Material Design Icons, the game's own font) */\n.gi{font-family:\"Material Design Icons\";font-style:normal;font-weight:400;line-height:1;display:inline-block;vertical-align:-.14em;font-size:1.15em;-webkit-font-smoothing:antialiased;speak:never}\n.gi.cl{filter:drop-shadow(0 0 .6px rgba(0,0,0,.8))}\n.list .li-ic{width:18px;flex:none;display:inline-flex;justify-content:center;font-size:15px;color:var(--muted)}\n.list .li-ic .gi{font-size:17px;vertical-align:middle}\n.page h2 .h-ic{display:inline-flex;align-items:center;flex:none}\n.page h2 .h-ic>.gi{font-size:.95em}\n.cardart{display:inline-block;flex:none;padding:5px;border-radius:9px;border:2px solid var(--ink);background:var(--chip);line-height:0}\n.cardart>span{position:relative;display:block}\n.cardart .gi{position:absolute;color:var(--ink)}\nul.where li{margin:4px 0}\nul.where .gi{color:var(--muted)}\n\n.kpis .hist-items{display:block;margin-top:4px}\n";
  const CSS_SHADOW = "\n/* Layout: two-pane codex — searchable index rail on the left, the entry \"page\" on the right; stacks on phones. */\n:host{\n  --bg:#eef1ef; --panel:#f8faf9; --ink:#17201c; --muted:#5b6862; --line:#d5ddd8;\n  --accent:#1d6f62; --accent-ink:#ffffff; --link:#16655a; --chip:#e2e8e5; --hl:#fff3c4;\n  --good:#2c7a3f; --bad:#b0403b; --mining:#a0612a; --village:#3f8a3a; --horde:#b23a3a; --farm:#7a9a1c; --gallery:#7c4bb3; --meta:#4f6a86;\n  --f-display:\"Baloo 2\", \"Trebuchet MS\", system-ui, sans-serif;\n  --f-body:\"Nunito Sans\", system-ui, -apple-system, \"Segoe UI\", sans-serif;\n  --f-mono:\"JetBrains Mono\", ui-monospace, SFMono-Regular, Menlo, monospace;\n  color-scheme:light;\n}\n@media (prefers-color-scheme: dark){ :host(:not([data-theme=\"light\"])){\n  --bg:#111614; --panel:#18201d; --ink:#e3ebe7; --muted:#97a69f; --line:#2b3632;\n  --accent:#5cc2ae; --accent-ink:#0b1412; --link:#7fd6c4; --chip:#222c28; --hl:#4a4220;\n  --good:#6fcf86; --bad:#f08a84; --mining:#e0975a; --village:#7cc56f; --horde:#ec7b7b; --farm:#b9d55a; --gallery:#b58ff0; --meta:#93add0;\n  color-scheme:dark; } }\n:host([data-theme=\"dark\"]){\n  --bg:#111614; --panel:#18201d; --ink:#e3ebe7; --muted:#97a69f; --line:#2b3632;\n  --accent:#5cc2ae; --accent-ink:#0b1412; --link:#7fd6c4; --chip:#222c28; --hl:#4a4220;\n  --good:#6fcf86; --bad:#f08a84; --mining:#e0975a; --village:#7cc56f; --horde:#ec7b7b; --farm:#b9d55a; --gallery:#b58ff0; --meta:#93add0;\n  color-scheme:dark; }\n*{box-sizing:border-box}\n\n\n\na{color:var(--link)}\n:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}\n.app{display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);height:100%;padding-left:max(0px,env(safe-area-inset-left,0px));padding-right:max(0px,env(safe-area-inset-right,0px))}\n.rail{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--line);background:var(--panel)}\n.brand{padding:18px 16px 10px;display:flex;align-items:baseline;gap:10px}\n.brand h1{font:800 26px/1 var(--f-display);margin:0;letter-spacing:-.01em}\n.brand h1 button{all:unset;cursor:pointer}\n.brand span{font-size:12px;color:var(--muted)}\n.search{padding:0 16px 10px}\n.search input{width:100%;font:15px var(--f-body);padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink)}\n.cats{display:flex;gap:6px;flex-wrap:wrap;padding:0 16px 10px;max-height:118px;overflow:auto}\n.cat{font:600 12px var(--f-body);border:1px solid var(--line);background:transparent;color:var(--muted);padding:3px 9px;border-radius:999px;cursor:pointer}\n.cat[aria-pressed=\"true\"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}\n.count{font:12px var(--f-mono);color:var(--muted);padding:0 16px 6px}\n.list{overflow:auto;flex:1;min-height:0;padding:0 8px 16px;list-style:none;margin:0}\n.list li button{all:unset;display:flex;gap:10px;align-items:center;width:100%;box-sizing:border-box;padding:7px 8px;border-radius:8px;cursor:pointer}\n.list li button:hover,.list li button[aria-current=\"true\"]{background:var(--chip)}\n.list .nm{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}\n.list .ct{font-size:11px;color:var(--muted);white-space:nowrap}\n.dot{width:10px;height:10px;border-radius:50%;flex:none;background:var(--meta)}\n.main{overflow:auto;min-width:0}\n.page{max-width:820px;padding-block:28px 64px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));margin:0 auto}\n.crumbs{display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:13px;color:var(--muted)}\n.tag{font:700 11px var(--f-body);letter-spacing:.06em;text-transform:uppercase;padding:2px 8px;border-radius:6px;background:var(--chip);color:var(--ink)}\n.tag.f{color:#fff}\n.page h2{font:800 clamp(28px,5vw,40px)/1.05 var(--f-display);margin:12px 0 4px;text-wrap:balance;display:flex;gap:12px;align-items:center}\n.swatch{width:22px;height:22px;border-radius:7px;flex:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}\n.key{font:12px var(--f-mono);color:var(--muted)}\n.key button{all:unset;cursor:pointer;border-bottom:1px dashed var(--line)}\n.desc{font-size:16px;margin:16px 0 4px;padding:12px 14px;background:var(--panel);border:1px solid var(--line);border-radius:12px;max-width:65ch}\n.desc small{display:block;font-size:11px;color:var(--muted);letter-spacing:.05em;text-transform:uppercase;margin-bottom:4px}\nsection.s{margin-top:22px}\nsection.s h3{font:700 13px var(--f-body);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0 0 8px;padding-bottom:6px;border-bottom:1px solid var(--line)}\nsection.s ul{margin:0;padding-left:18px}\nsection.s li{margin:3px 0;max-width:72ch;overflow-wrap:anywhere}\nsection.s li::marker{color:var(--muted)}\n.num{font-family:var(--f-mono);font-size:.92em}\na.x{text-decoration:none;border-bottom:1px solid color-mix(in srgb,var(--link) 40%,transparent);font-weight:600}\na.x:hover{border-bottom-color:var(--link)}\n.miss{color:var(--muted);font-style:italic}\ndetails.back{margin-top:26px}\ndetails.back summary{cursor:pointer;font:700 13px var(--f-body);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}\ndetails.back ul{columns:2;column-gap:24px;padding-left:18px}\n.home h2{font:800 clamp(34px,6vw,52px)/1 var(--f-display);margin:8px 0 10px}\n.home p{max-width:62ch;color:var(--muted);font-size:16px}\n.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-top:18px}\n.tile{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:2px;padding:12px 14px;border-radius:12px;background:var(--panel);border:1px solid var(--line)}\n.tile:hover{border-color:var(--accent)}\n.tile b{font:700 17px var(--f-display)}\n.tile span{font:12px var(--f-mono);color:var(--muted)}\n.start{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}\n.start a{padding:6px 12px;border-radius:999px;background:var(--chip);text-decoration:none;color:var(--ink);font-weight:600}\nmark{background:var(--hl);color:inherit;border-radius:3px}\n.back-btn{display:none}\n@media (prefers-reduced-motion: no-preference){ .tile,.list li button{transition:background .15s,border-color .15s} }\n\n.btn{font:700 13px var(--f-body);border:0;border-radius:8px;padding:6px 12px;cursor:pointer;background:var(--accent);color:var(--accent-ink)}\n.btn.ghost{background:transparent;color:var(--muted);border:1px solid var(--line)}\nsection.lab{margin-top:22px;padding:14px 16px 16px;border:1px solid var(--line);border-radius:14px;background:var(--panel)}\nsection.lab h3{font:800 20px/1.2 var(--f-display);margin:0 0 10px;color:var(--ink)}\nsection.lab h4{font:700 12px var(--f-body);letter-spacing:.07em;text-transform:uppercase;color:var(--muted);margin:16px 0 6px}\n.kpis{display:flex;flex-wrap:wrap;gap:10px}\n.kpis>div{display:flex;flex-direction:column;gap:1px;padding:8px 12px;border-radius:10px;background:var(--bg);min-width:140px;flex:1 1 140px}\n.kpis small{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}\n.kpis b{font:800 20px/1.2 var(--f-display);font-variant-numeric:tabular-nums}\n.kpis span{font-size:12px;color:var(--muted)}\n.kpis .sim{outline:2px solid var(--accent)}\n.fields{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;margin-bottom:10px}\n.fld{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--muted)}\n.ni,.fld select{font:14px var(--f-mono);padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);width:100%}\n.tbl{overflow-x:auto;margin-top:6px}\n.tbl.tall{max-height:360px;overflow-y:auto}\n.tbl table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}\n.tbl th{text-align:left;font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);padding:6px 8px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--panel)}\n.tbl td{padding:5px 8px;border-bottom:1px solid var(--line);vertical-align:top}\n.tbl tr.dim td{opacity:.55}\n.tbl tr.best td{background:color-mix(in srgb,var(--good) 14%,transparent)}\n.up{color:var(--good)} .down{color:var(--bad)}\n.nowrap{white-space:nowrap}\nbutton.st{font:700 14px var(--f-mono);width:26px;height:26px;border-radius:6px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer;margin-left:4px}\n.reset{margin-top:10px;font:600 12px var(--f-body);background:transparent;border:1px solid var(--line);color:var(--muted);border-radius:8px;padding:4px 10px;cursor:pointer}\n.hint{font-size:12px;color:var(--muted);margin:8px 0 0}\n.verdict{font-weight:700;margin:10px 0 0}\n.advice{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:12px}\n.advice>div{padding:10px 12px;border-radius:10px;background:var(--bg);border-left:3px solid var(--accent)}\n.advice b{font:700 14px var(--f-display)}\n.advice p{margin:4px 0 0;font-size:13.5px}\nul.plain{margin:0;padding-left:18px}\n.plan .goals{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}\n.plan article{padding:10px 12px;border-radius:10px;background:var(--bg)}\n.plan article h4{margin-top:0;color:var(--ink)}\n.plan article ul{padding-left:18px;margin:4px 0;font-size:13.5px}\n.plan article p{margin:6px 0 2px;font-size:13.5px}\n.mh{font:800 20px var(--f-display);margin:22px 0 8px}\ndetails.mgroup{margin-top:12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);padding:0 12px}\ndetails.mgroup>summary{cursor:pointer;padding:10px 0;display:flex;flex-wrap:wrap;gap:10px;align-items:center}\ndetails.mgroup>summary b{font:700 16px var(--f-display)}\ndetails.mgroup .miss-list{padding-bottom:12px}\ndetails.mgroup .miss-item{background:var(--bg)}\n.tag.near{background:var(--good);color:var(--accent-ink)}\n.rail-links{padding:0 16px 10px}\n.rail-links a{display:block;text-align:center;text-decoration:none}\n.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}\n.miss-filter{max-width:320px;margin-bottom:10px}\n.miss-list{display:grid;gap:8px}\n.miss-item{padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel);font-size:14px}\n.miss-item h4{margin:0 0 4px;font:700 16px var(--f-display)}\n.pbar{display:inline-block;width:120px;height:8px;border-radius:4px;background:var(--chip);vertical-align:middle;overflow:hidden}\n.pbar i{display:block;height:100%;background:var(--accent)}\n.banner{margin-top:14px;padding:10px 14px;border-radius:10px;background:var(--chip);font-size:14px}\n\n/* Extras do userscript: barra de ferramentas, status ao vivo, mensagens, painel embutido */\n.brand{justify-content:space-between;align-items:center}\n.brand .tools{display:inline-flex;gap:4px}\n.ib{font:700 14px var(--f-body);width:30px;height:30px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer;display:inline-grid;place-items:center;padding:0}\n.ib:disabled{opacity:.35;cursor:default}\n.live{display:flex;gap:8px;align-items:center;margin:0 16px 10px;font:600 13px var(--f-body);color:var(--muted)}\n.st-dot{width:8px;height:8px;border-radius:50%;background:var(--muted);flex:none}\n.st-dot.on{background:var(--good);box-shadow:0 0 0 3px color-mix(in srgb,var(--good) 25%,transparent)}\n.rail-links{padding:0 16px 10px}\n.msgbox{padding:32px 24px;font:15px/1.55 var(--f-body);color:var(--ink)}\n.wrap{height:100%;background:var(--bg);color:var(--ink);font:15px/1.55 var(--f-body)}\n\n.brand h1{font-size:22px}\n.brand h1 .ver{font:500 11px var(--f-body);color:var(--ink-3,#888);margin-left:4px;vertical-align:middle}\n/* 1.3: full-text search, merged sections, \"What's missing\" */\n.list li button{flex-wrap:wrap}\n.list .hit{flex-basis:100%;font-size:12px;line-height:1.35;color:var(--muted);padding-left:18px;white-space:normal}\n.list .hit b{font-weight:700}\n.s h4.sub{margin:10px 0 2px;font:700 12px var(--f-body);text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}\ndetails.back ul.men{columns:1;margin-bottom:8px}\n.chip-i{display:inline-block;font:600 11px var(--f-body);padding:1px 7px;border-radius:999px;background:var(--chip);color:var(--ink);margin-left:4px;white-space:nowrap}\n.chip-i.now{background:var(--good);color:var(--accent-ink)}\n.chip-i.warn{background:color-mix(in srgb,#e8a33d 35%,transparent)}\n.tudo tr.done td{opacity:.6}\n.tudo tr.done td .tt{text-decoration:line-through}\n.tudo details summary{cursor:pointer}\n.tudo details ul{margin:6px 0 2px 16px;padding:0;font-size:13px}\n.tudo details li{margin:2px 0}\n/* 1.4: new-version notice, minimized strip, event guide banner, guides page */\n.brand h1 .ver.new a{color:var(--good);font-weight:700}\n.mini{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;gap:10px;padding-top:10px;background:var(--panel);border-left:1px solid var(--line)}\n.mini span{writing-mode:vertical-rl;font:700 13px var(--f-body);color:var(--muted);letter-spacing:.04em}\n.banner.guide{margin:12px 0 0;border-left:3px solid var(--accent)}\n.home .chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}\n.home .chips a{padding:8px 14px;border-radius:999px;background:var(--accent);color:var(--accent-ink);text-decoration:none;font-weight:700}\n.guides h3{font:800 20px var(--f-display);margin:20px 0 6px}\n.guides .tile{text-decoration:none;color:inherit}\n.guides .tile span{font:13px var(--f-body);white-space:normal}\n\n.own{display:inline-flex;flex-wrap:wrap;gap:6px;align-items:baseline;margin:6px 0 2px;padding:4px 10px;border-radius:999px;font-size:13px;border:1px solid}\n.own span{font-size:12px;opacity:.85}\n.own.yes{color:#16a34a;border-color:rgba(34,197,94,.5);background:rgba(34,197,94,.12)}\n.own.no{color:#dc2626;border-color:rgba(239,68,68,.5);background:rgba(239,68,68,.1)}\n.own.part{color:#ca8a04;border-color:rgba(234,179,8,.5);background:rgba(234,179,8,.12)}\n.banner.own{display:block;border-radius:10px;font-size:13px}\n.om{margin-left:4px;font-size:11px;font-weight:700}.om.yes{color:#16a34a}.om.no{color:#dc2626}.om.part{color:#ca8a04}\n/* Progress log (1.10) */\n.hist-ev{border:1px solid var(--line,rgba(127,127,127,.25));border-radius:10px;padding:8px 12px;margin:8px 0}\n.hist-ev .hist-h{margin-bottom:4px}\n.hist-ev ul{margin:2px 0 2px 18px;padding:0}\n.hist-ev li{margin:2px 0}\n.hist-ev .up{color:#2e9d5b}\n.hist-gone{opacity:.5}\n.hist-gone li,.hist-gone .hist-h b{text-decoration:line-through}\n.hist-mark{border-style:dashed}\n.hist-un{border-color:rgba(239,68,68,.6)}\n/* 1.11.1: card → deck */\n.tag.deckbtn{border:0;cursor:pointer;font:700 11px var(--f-body)}\n.tag.deckbtn:hover{background:var(--accent);color:var(--accent-ink)}\n.banner.deck{margin:8px 0 0;padding:6px 12px;font-size:13px}\n.linkbtn{all:unset;cursor:pointer;color:var(--link);font-weight:700;border-bottom:1px solid currentColor}\n/* 1.16.0: game icons (Material Design Icons, the game's own font) */\n.gi{font-family:\"Material Design Icons\";font-style:normal;font-weight:400;line-height:1;display:inline-block;vertical-align:-.14em;font-size:1.15em;-webkit-font-smoothing:antialiased;speak:never}\n.gi.cl{filter:drop-shadow(0 0 .6px rgba(0,0,0,.8))}\n.list .li-ic{width:18px;flex:none;display:inline-flex;justify-content:center;font-size:15px;color:var(--muted)}\n.list .li-ic .gi{font-size:17px;vertical-align:middle}\n.page h2 .h-ic{display:inline-flex;align-items:center;flex:none}\n.page h2 .h-ic>.gi{font-size:.95em}\n.cardart{display:inline-block;flex:none;padding:5px;border-radius:9px;border:2px solid var(--ink);background:var(--chip);line-height:0}\n.cardart>span{position:relative;display:block}\n.cardart .gi{position:absolute;color:var(--ink)}\nul.where li{margin:4px 0}\nul.where .gi{color:var(--muted)}\n\n.kpis .hist-items{display:block;margin-top:4px}\n\n/* painel embutido no jogo */\n:host{display:block;font:15px/1.55 var(--f-body);color:var(--ink)}\n.root{height:100%}\n.grip{position:absolute;left:-3px;top:0;bottom:0;width:7px;cursor:ew-resize;z-index:2}\n.grip:hover{background:color-mix(in srgb,var(--accent) 35%,transparent)}\n.wrap{container:codex/inline-size;overflow:hidden;border-left:1px solid var(--line)}\n.app{height:100%}\n@container codex (max-width:680px){\n  .app{grid-template-columns:1fr}\n  .app:not(.reading) .main{display:none}\n  .app.reading .rail{display:none}\n  .rail{border-right:0}\n  .back-btn{display:inline-block;all:unset;cursor:pointer;color:var(--link);font-weight:700;margin-bottom:6px}\n  details.back ul{columns:1}\n}";
  const SHELL = (popup) => `
<div class="wrap"><div class="app" id="app">
  <aside class="rail">
    <div class="brand">
      <h1><button id="homeBtn" type="button" title="Home">Gooboo Codex</button> <span class="ver" id="verTag" title="Installed script version">v${VERSION}</span></h1>
      <span class="tools">
        <button type="button" class="ib" id="backBtn" title="Voltar" disabled>←</button>
        <button type="button" class="ib" id="refreshBtn" title="Refresh with the current game values">↻</button>
        ${popup ? '' : '<button type="button" class="ib" id="minBtn" title="Minimize: the panel turns into a thin strip at the edge (click ▢ to open it again)">−</button><button type="button" class="ib" id="popBtn" title="Open in a separate window">⧉</button><button type="button" class="ib" id="closeBtn" title="Close (Esc)">✕</button>'}
      </span>
    </div>
    <div class="live"><span class="st-dot" id="liveDot"></span><span id="liveTxt">…</span></div>
    <div class="rail-links"><a href="#missing" class="btn ghost">What's missing (all features)</a> <a href="#history" class="btn ghost" title="Where each Global level point came from">Progress log</a></div>
    <div class="search"><input id="q" type="search" placeholder="Search: Scrap, Depth dweller, MI-0012, Farm deck…" autocomplete="off" aria-label="Search the Codex"></div>
    <div class="cats" id="cats" role="group" aria-label="Filter by type"></div>
    <div class="count" id="count"></div>
    <ul class="list" id="list"></ul>
  </aside>
  <main class="main" id="main"><div class="page" id="page"></div></main>
</div></div>`;

  // ─── app (gerado de src/app.js + src/calc.js) ─────────────────────────────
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

  // ===== Gooboo Codex · Laboratório (calculadoras ligadas ao motor real do jogo) =====
  const LAB = (() => {
    const ok = !!GB;
    const store = ok ? GB.store : null;
    const S = ok ? store.state : null;
    const G = ok ? store.getters : null;
    let saveInfo = null;

    // ---------- formatting ----------
    const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
    const fmt = (n, d = 2) => {
      if (n === null || n === undefined || Number.isNaN(n)) return '—';
      if (!isFinite(n)) return n > 0 ? '∞' : '−∞';
      const a = Math.abs(n);
      if (a === 0) return '0';
      if (a < 1e-3) return n.toExponential(2);
      if (a < 1000) return String(+n.toFixed(a < 10 ? d + 1 : d));
      const e = Math.floor(Math.log10(a) / 3);
      if (e < SUF.length) return (n / Math.pow(1000, e)).toFixed(2).replace(/\.?0+$/, '') + SUF[e];
      return n.toExponential(2).replace('e+', 'e');
    };
    const pct = (r) => (r >= 1 ? '+' : '') + fmt((r - 1) * 100, 1) + '%';
    const mulx = (r) => '×' + fmt(r, 3);
    const time = (s) => {
      if (s === null || s === undefined || !isFinite(s)) return '∞';
      if (s < 1) return '< 1s';
      const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = Math.floor(s % 60);
      return (d ? d + 'd ' : '') + (d || h ? h + 'h ' : '') + (d ? '' : m + 'm') + (!d && !h ? ' ' + sec + 's' : '');
    };
    const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const link = (id, label) => BY[id] ? `<a class="x" href="#${tok(id)}">${esc(label ?? BY[id].n)}</a>` : esc(label ?? id);
    const curLink = (k) => k === 'farm_exp' ? 'crop exp' : link('cur:' + k, BY['cur:' + k]?.n ?? k);
    const num = (id, v, step = 'any', attrs = '') => `<input class="ni" type="number" id="${id}" value="${v}" step="${step}" ${attrs}>`;

    // ---------- multiplier engine ----------
    const KEYMAP = [
      [/^upgrade_(.+)$/, m => 'upg:' + m[1]], [/^relicGlyph_(.+)$/, m => 'glyph:' + m[1]], [/^relic_(.+)$/, m => 'relic:' + m[1]],
      [/^cardCollection_(.+)$/, m => 'col:' + m[1]], [/^cardPower_(.+)$/, m => ['feat:' + m[1], 'Card power']], [/^cardsShiny_(.+)$/, m => ['feat:' + m[1], 'Shiny cards']],
      [/^cards_(.+)$/, m => ['feat:' + m[1], 'Card collection']], [/^card_(.+)$/, m => 'card:' + m[1]], [/^schoolBook_(.+)$/, m => 'book:' + m[1]],
      [/^villageMilestone_(.+?)_(\d+)$/, m => ['craft:' + m[1], 'milestone ' + m[2]]], [/^villageSpecialCraft_(.+)$/, m => 'craft:' + m[1]], [/^villageJob_(.+)$/, m => 'job:' + m[1]],
      [/^villagePolicy_(.+)$/, m => 'policy:' + m[1]], [/^miningEnhancement_(.+)$/, m => 'enh:' + m[1]], [/^miningBeacon_(.+)$/, m => 'beacon:' + m[1]],
      [/^hordeHeirloom_(.+)$/, m => 'heir:' + m[1]], [/^hordeTower_(.+?)_(\d+)$/, m => ['tower:' + m[1], 'floor ' + m[2]]], [/^hordeBattlePass/, () => 'concept:battlepass'],
      [/^galleryIdea_(.+)$/, m => 'idea:' + m[1]], [/^cryolab_(.+)$/, () => 'concept:cryolab'], [/^farmSpecialCrop_(.+)$/, m => 'crop:' + m[1]], [/^trinket_(.+)$/, m => 'trinket:' + m[1]],
      [/^hordeEquipment_(.+)$/, m => 'equip:' + m[1]], [/^achievementReward_(.+)$/, m => 'ach:' + m[1]], [/^schoolSubject_(.+)$/, m => 'subject:' + m[1]], [/^globalLevel$/, () => 'concept:gl'],
    ];
    const srcLabel = (key) => {
      for (const [re, f] of KEYMAP) { const m = key.match(re); if (m) { const r = f(m); const [id, extra] = Array.isArray(r) ? r : [r, null]; return { id, html: link(id) + (extra ? ` <span class="key">${esc(extra)}</span>` : '') }; } }
      return { id: null, html: `<span class="key">${esc(key)}</span>` };
    };
    const neutral = t => t === 'mult' ? 1 : 0;
    const total = (it, ov = {}) => {
      let b = it.baseValue, m = 1, bo = 0;
      const pick = (dict, t) => { const o = { ...dict }; for (const [k, v] of Object.entries(ov)) if (v.type === t) { if (v.value === null) delete o[k]; else o[k] = v.value; } return o; };
      for (const v of Object.values(pick(it.baseValues, 'base'))) b += v;
      for (const v of Object.values(pick(it.multValues, 'mult'))) m *= v;
      for (const v of Object.values(pick(it.bonusValues, 'bonus'))) bo += v;
      let val = b * m + bo;
      const pureMult = it.baseValue === 0 && !Object.keys(pick(it.baseValues, 'base')).length && !Object.keys(pick(it.bonusValues, 'bonus')).length;
      if (pureMult) val = m; // mults whose base comes from elsewhere (ex.: Damage = pickaxe power × isto)
      if (!pureMult) { if (it.min !== null) val = Math.max(val, it.min); if (it.max !== null) val = Math.min(val, it.max); }
      return { val, base: b, mult: m, bonus: bo, pureMult };
    };
    // groups: which group mults feed this one
    const parentsOf = (name) => Object.entries(S.mult.items).filter(([, it]) => (it.group || []).includes(name)).map(([n]) => n);
    // upgrades that touch a mult (directly or via a group)
    const upgradesFor = (name) => {
      const names = new Set([name, ...parentsOf(name)]);
      const out = [];
      for (const [k, u] of Object.entries(S.upgrade.item)) u.effect.forEach((e, i) => { if (names.has(e.name) && ['mult', 'base', 'bonus'].includes(e.type)) out.push({ k, u, e, i }); });
      return out;
    };

    // ---------- generic multiplier calculator ----------
    const multState = {}; // name -> overlay levels {upgradeKey: level}
    function multCalc(name, title) {
      const it = S.mult.items[name]; if (!it) return '';
      const ov = multState[name] = multState[name] || {};
      const overlay = {};
      const ups = upgradesFor(name);
      for (const { k, u, e } of ups) if (ov[k] !== undefined) { const L = ov[k]; overlay['upgrade_' + k] = { type: e.type, value: L > 0 ? e.value(L) : null }; }
      const now = total(it), sim = total(it, overlay);
      const rows = [];
      const seen = new Set();
      const pushRow = (key, type, value) => {
        seen.add(key);
        const without = total(it, { ...overlay, [key]: { type, value: null } }).val;
        const imp = sim.val !== 0 && without !== 0 ? sim.val / without : null;
        rows.push({ key, type, value, imp });
      };
      for (const [t, dict] of [['base', it.baseValues], ['mult', it.multValues], ['bonus', it.bonusValues]]) for (const [k, v] of Object.entries(dict)) { const o = overlay[k]; if (o && o.type === t && o.value === null) continue; pushRow(k, t, o && o.type === t ? o.value : v); }
      for (const [k, o] of Object.entries(overlay)) if (!seen.has(k) && o.value !== null) pushRow(k, o.type, o.value);
      rows.sort((a, b) => (b.imp ?? 0) - (a.imp ?? 0));
      // next-level suggestions
      const sugg = [];
      for (const { k, u, e } of ups) {
        const L = ov[k] ?? u.level; if (u.cap !== null && L >= u.cap) continue;
        const nv = e.value(L + 1);
        const r = total(it, { ...overlay, ['upgrade_' + k]: { type: e.type, value: nv } }).val / (sim.val || 1);
        const price = (() => { try { return u.price(L); } catch { return {}; } })();
        const req = (() => { try { return u.requirement(L); } catch { return true; } })();
        sugg.push({ k, u, L, r, price, req });
      }
      sugg.sort((a, b) => b.r - a.r);
      const changed = Object.keys(ov).length > 0;
      const formula = now.pureMult ? `total multiplier ${mulx(sim.mult)}` : `(${fmt(sim.base)}) × ${fmt(sim.mult, 3)} + ${fmt(sim.bonus)}`;
      return `<section class="lab" data-mult="${esc(name)}">
        <h3>Calculator · ${esc(title || BY['mult:' + name]?.n || name)}</h3>
        <div class="kpis"><div><small>Value now</small><b>${fmt(now.val)}</b></div>${changed ? `<div class="sim"><small>Simulated</small><b>${fmt(sim.val)}</b><span>${pct(sim.val / (now.val || 1))}</span></div>` : ''}<div><small>Formula</small><span class="num">${formula}</span></div>${!sim.pureMult && sim.mult ? `<div><small>Value of +1 base</small><b>${pct(total(it, { ...overlay, __probe: { type: 'base', value: 1 } }).val / (sim.val || 1))}</b><span>a ×1.10 is worth +10%</span></div>` : ''}</div>
        ${sugg.length ? `<h4>Next level that raises this value the most</h4><div class="tbl"><table><thead><tr><th>Upgrade</th><th>Level</th><th>+1 level</th><th>Next level cost</th><th></th></tr></thead><tbody>${sugg.slice(0, 12).map(s => `<tr class="${s.req ? '' : 'dim'}"><td>${link('upg:' + s.k)}${s.req ? '' : ' <span class="key">(still locked)</span>'}</td><td class="num">${s.L}${s.u.cap !== null ? '/' + s.u.cap : ''}</td><td class="num ${s.r > 1.0001 ? 'up' : ''}">${pct(s.r)}</td><td class="num">${Object.entries(s.price).map(([c, v]) => fmt(v) + ' ' + curLink(c)).join(' + ')}</td><td class="nowrap"><button type="button" class="st" data-up="${esc(s.k)}" data-d="-1" aria-label="less">−</button><button type="button" class="st" data-up="${esc(s.k)}" data-d="1" aria-label="more">+</button></td></tr>`).join('')}</tbody></table></div>` : ''}
        ${rows.length ? `<h4>Where the value comes from (${rows.length} sources)</h4><div class="tbl"><table><thead><tr><th>Source</th><th>Type</th><th>Value</th><th>Share of the total</th></tr></thead><tbody>${rows.map(r => `<tr><td>${srcLabel(r.key).html}</td><td>${r.type}</td><td class="num">${r.type === 'mult' ? mulx(r.value) : (r.value >= 0 ? '+' : '') + fmt(r.value)}</td><td class="num">${r.imp ? mulx(r.imp) : '—'}</td></tr>`).join('')}</tbody></table></div><p class="hint">"Share of the total" = how much the final value would drop without this source (×2 = half without it). Use the − / + buttons to try other levels; nothing changes in your game.</p>` : `<p class="hint">No active source${saveInfo ? '' : ' in a fresh example game — load your save'}.</p>`}
        ${changed ? `<button type="button" class="reset" data-reset="${esc(name)}">Undo the simulation</button>` : ''}
      </section>`;
    }
    function bindMult(root, rerender) {
      root.querySelectorAll('.lab[data-mult]').forEach(sec => {
        const name = sec.dataset.mult; const ov = multState[name];
        sec.querySelectorAll('button.st').forEach(b => b.onclick = () => { const k = b.dataset.up; const u = S.upgrade.item[k]; const L = (ov[k] ?? u.level) + (+b.dataset.d); ov[k] = Math.max(0, u.cap !== null ? Math.min(u.cap, L) : L); if (ov[k] === u.level) delete ov[k]; rerender(); });
        const r = sec.querySelector('button.reset'); if (r) r.onclick = () => { multState[name] = {}; rerender(); };
      });
    }

    // ---------- upgrade calculator ----------
    const upState = {};
    function upgradeCalc(k) {
      const u = S.upgrade.item[k]; if (!u) return '';
      const cur = u.level, tgt = upState[k] ?? Math.min(u.cap ?? cur + 5, cur + 5);
      const cost = {};
      for (let l = u.bought; l < tgt; l++) { let p = {}; try { p = u.price(l); } catch {} for (const [c, v] of Object.entries(p)) cost[c] = (cost[c] || 0) + v; }
      const effRows = u.effect.filter(e => ['mult', 'base', 'bonus'].includes(e.type)).map(e => {
        const it = S.mult.items[e.name];
        const a = cur > 0 ? e.value(cur) : (e.type === 'mult' ? 1 : 0), b = tgt > 0 ? e.value(tgt) : (e.type === 'mult' ? 1 : 0);
        let r = null; if (it) { const t0 = total(it).val; const t1 = total(it, { ['upgrade_' + k]: { type: e.type, value: tgt > 0 ? b : null } }).val; r = t0 ? t1 / t0 : null; }
        const tgtId = (BY['mult:' + e.name] ? 'mult:' + e.name : null);
        return `<tr><td>${tgtId ? link(tgtId) : esc(BY['mult:' + e.name]?.n || e.name)}</td><td class="num">${e.type === 'mult' ? mulx(a) : fmt(a)}</td><td class="num">${e.type === 'mult' ? mulx(b) : fmt(b)}</td><td class="num ${r > 1.0001 ? 'up' : ''}">${r ? pct(r) : '—'}</td></tr>`;
      });
      const have = Object.entries(cost).map(([c, v]) => { const cu = S.currency[c]; const val = cu ? cu.value : 0; return `<li>${fmt(v)} ${curLink(c)} — you have ${fmt(val)}${cu && cu.cap ? ` (cap ${fmt(cu.cap)})` : ''}${val >= v ? ' <b class="up">✓ you can pay</b>' : ` · you need ${fmt(v - val)}`}</li>`; });
      return `<section class="lab" data-up="${esc(k)}">
        <h3>Calculator · buying levels</h3>
        <div class="kpis"><div><small>Current level</small><b>${cur}${u.cap !== null ? ' / ' + u.cap : ''}</b></div><div><small>Try up to level</small>${num('lvl-' + k, tgt, 1, `min="0" ${u.cap !== null ? `max="${u.cap}"` : ''}`)}</div></div>
        ${have.length ? `<h4>Total cost up to level ${tgt}</h4><ul class="plain">${have.join('')}</ul>` : ''}
        ${effRows.length ? `<h4>Effect on the final value</h4><div class="tbl"><table><thead><tr><th>Value</th><th>Now</th><th>At level ${tgt}</th><th>Change in total</th></tr></thead><tbody>${effRows.join('')}</tbody></table></div>` : ''}
      </section>`;
    }
    function bindUp(root, rerender) {
      root.querySelectorAll('.lab[data-up]').forEach(sec => { const k = sec.dataset.up; const inp = sec.querySelector('input'); if (inp) inp.onchange = () => { upState[k] = Math.max(0, Math.round(+inp.value || 0)); rerender(); }; });
    }

    // ---------- formula calculators ----------
    const F = {}; // id -> {html(state), bind}
    const st = (k, f = 'value') => S.stat[k]?.[f] ?? 0;
    const mg = (n, b) => { try { return G['mult/get'](n, b); } catch { return null; } };
    const field = (id, label, v, step = 'any') => `<label class="fld"><span>${label}</span>${num(id, v, step)}</label>`;
    const read = (root, id) => +(root.querySelector('#' + CSS.escape(id))?.value ?? 0);
    const formState = {};
    const keep = (key, defaults) => formState[key] = Object.assign({}, defaults, formState[key] || {});
    const advice = (items) => `<div class="advice">${items.map(([h, b]) => `<div><b>${h}</b><p>${b}</p></div>`).join('')}</div>`;

    // Gallery cash
    const cashBase = B => B < 1e12 ? 0 : Math.pow(10, Math.pow(Math.log(B / 1e11) / Math.log(8), 0.7));
    F.cash = () => {
      const bps = mg('currencyGalleryBeautyGain') ?? 0;
      const s = keep('cash', { B: st('gallery_beauty') || 1e15, M: mg('currencyGalleryCashGain', 1) ?? 1, T: Math.max(st('gallery_timeSpent') / 3600, 0.1), B1: 0 });
      if (!s.B1) s.B1 = s.B + Math.max(bps, 0) * 3600 || s.B * 2;
      const c0 = Math.floor(cashBase(s.B) * s.M), c1 = Math.floor(cashBase(s.B1) * s.M);
      const x = Math.log(Math.max(s.B, 1e12) / 1e11) / Math.log(8);
      const el = 0.7 / (Math.log10(8) * Math.pow(x, 0.3));
      const avg = c0 / s.T, marg = c1 - c0;
      return `<section class="lab" data-f="cash"><h3>Calculator · prestige Cash</h3>
        <div class="fields">${field('cash-B', 'Beauty gained this run', s.B)}${field('cash-M', 'Cash gain (multiplier)', s.M)}${field('cash-T', 'Hours of run so far', s.T)}${field('cash-B1', 'Beauty 1 h from now (default: current gain/s × 3600)', s.B1)}</div>
        <div class="kpis"><div><small>Cash if you prestige now</small><b>${fmt(c0)}</b></div><div><small>Average cash per hour this run</small><b>${fmt(avg)}</b></div><div><small>Extra cash in the next hour</small><b class="${marg > avg ? 'up' : 'down'}">${fmt(marg)}</b></div></div>
        <p class="verdict ${marg > avg ? 'up' : 'down'}">${s.B < 1e12 ? 'Still under 1e12 beauty: a prestige gives no cash yet.' : marg > avg ? 'Keep going: the next hour pays more than this run\'s average.' : 'Prestige: the next hour pays less than this run\'s average.'}</p>
        ${advice([
          ['How it works', `cash = 10^(log₈(beauty ÷ 1e11)^0.7) × Cash gain. It uses the beauty <b>gained this run</b> (spending beauty does not lower your cash).`],
          ['What to change', `Right now, doubling beauty only gives ${mulx(Math.pow(2, el))} cash (elasticity ${fmt(el, 3)}), and this gets smaller every run. Doubling <b>Cash gain</b> gives ×2. So put first anything that multiplies Cash gain (${link('idea:advertise')}, ${link('mult:allPrestigeIncome')}, Gallery shiny cards, ${link('concept:cryolab')}) and use beauty only to reach the useful range quickly.`],
          ['A run for cash', `Short, frequent runs. Buy what speeds up beauty early on, and prestige when "extra cash in the next hour" drops below the "average cash per hour". Select your cards first.`],
        ])}
        <div class="tbl"><table><thead><tr><th>Beauty</th><th>Cash</th><th>vs now</th></tr></thead><tbody>${[1, 2, 10, 100, 1e3, 1e6].map(k => { const c = Math.floor(cashBase(s.B * k) * s.M); return `<tr><td class="num">${fmt(s.B * k)}</td><td class="num">${fmt(c)}</td><td class="num">${c0 ? mulx(c / c0) : '—'}</td></tr>`; }).join('')}</tbody></table></div></section>`;
    };
    F.cash.bind = (r) => { const s = formState.cash; ['B', 'M', 'T', 'B1'].forEach(k => { s[k] = read(r, 'cash-' + k); }); };

    // Mining dweller
    const dwellGain = (steps) => Math.pow(1.15, steps / 2) * steps * 7;
    F.dweller = (sub = 0) => {
      const D = st('mining_maxDepth' + sub) || 50;
      const s = keep('dw' + sub, { D, P: mg('miningDepthDwellerMax') ?? 0.1, V: mg('miningDepthDwellerSpeed') ?? 0.000065, X: st('mining_depthDweller' + sub), T: st('mining_timeSpent') / 3600, M: mg(sub ? 'currencyMiningCrystalYellowGain' : 'currencyMiningCrystalGreenGain', 1) ?? 1 });
      const L = s.D * s.P, v = s.V / L;
      const at = (t) => {
        let x = s.X, left = t;
        if (x < L) { const tL = Math.log(5 / (5 + L - x)) / Math.log(1 - v); if (left < tL) return 5 + L - (5 + L - x) * Math.pow(1 - v, left); x = L; left -= tL; }
        let prog = v * 5 * left; // overcap: velocidade cai ×0.9 a cada 10% do limite
        while (prog > 1e-12) { const bp = Math.floor(10 * (x + 1e-12) / L) - 10; const target = ((bp + 1) / 10) * L; const m = Math.pow(0.9, bp + 1); const step = Math.min(prog * m, (bp + 11) / 10 * L - x); x += step; prog -= step / m; if (step <= 1e-12) break; }
        return x;
      };
      const gainAt = (x) => { const cap = Math.min(Math.max(x, Math.min(L, x)), L); const steps = Math.floor(cap * 2); return dwellGain(steps) * s.M * (steps ? Math.floor(x * 2) / steps : 1); };
      const g0 = gainAt(s.X);
      const pts = [0, 0.5, 1, 2, 4, 8, 12, 24, 48].map(h => { const x = at(h * 3600); const g = gainAt(x); return { h, x, g, rate: g / Math.max(s.T + h, 0.01) }; });
      const best = pts.reduce((a, b) => b.rate > a.rate ? b : a);
      const meter = dwellGain(Math.floor(L * 2)) ? dwellGain(Math.floor(L * 2) + 2) / dwellGain(Math.floor(L * 2)) : 1;
      return `<section class="lab" data-f="dw${sub}"><h3>Calculator · Depth dweller and crystals (${sub ? 'Gas giant' : 'Ore mine'})</h3>
        <div class="fields">${field(`dw${sub}-D`, 'Highest depth this run', s.D, 1)}${field(`dw${sub}-P`, 'Maximum dweller depth (fraction)', s.P)}${field(`dw${sub}-V`, 'Dweller speed', s.V)}${field(`dw${sub}-X`, 'Dweller now (m)', s.X)}${field(`dw${sub}-T`, 'Hours of run so far', s.T)}${field(`dw${sub}-M`, 'Crystal gain (mult.)', s.M)}</div>
        <div class="kpis"><div><small>Dweller limit</small><b>${fmt(L)} m</b></div><div><small>Crystals now</small><b>${fmt(g0)}</b></div><div><small>Best moment (crystals/h)</small><b>+${best.h}h</b><span>${fmt(best.rate)}/h</span></div></div>
        <div class="tbl"><table><thead><tr><th>Esperar</th><th>Dweller</th><th>Cristais</th><th>Crystals per hour this run</th></tr></thead><tbody>${pts.map(p => `<tr class="${p === best ? 'best' : ''}"><td>+${p.h}h</td><td class="num">${fmt(p.x)} m</td><td class="num">${fmt(p.g)}</td><td class="num">${fmt(p.rate)}</td></tr>`).join('')}</tbody></table></div>
        ${advice([
          ['How it works', `Limit = highest depth this run × Maximum dweller depth. The dweller gets closer to the limit more and more slowly. Crystals = 7·s·1.15^(s/2) × Crystal gain, where s = 2 × dweller metres.`],
          ['What to change', `Each extra dweller metre is worth ${mulx(meter)} in crystals. With ${fmt(s.P * 100)}% as the maximum, every ${fmt(1 / s.P)} of run depth = +1 m of limit. So: <b>push your depth first, then let the dweller run</b> pays much more than waiting. Maximum dweller depth upgrades grow your crystals fast; Dweller speed only saves time.`],
          ['A run for crystals', `1) Go as deep as you can (until each layer takes minutes). 2) Buy Depth Dweller. 3) Wait for the highlighted row (best crystals per hour). 4) Select cards and prestige.`],
        ])}</section>`;
    };
    F.dweller.bind = (r, sub = 0) => { const s = formState['dw' + sub]; ['D', 'P', 'V', 'X', 'T', 'M'].forEach(k => s[k] = read(r, `dw${sub}-${k}`)); };

    // Village faith / blessing
    const faithAfter = (F0, g, C, t, om = 0.9, os = 0.9) => {
      let f = F0, left = t;
      while (left > 0) { const stage = Math.floor(f / C); const mult = stage > 0 ? om * Math.pow(os, stage - 1) : 1; const need = (C * (stage + 1) - f) / (g * mult); if (need >= left) { f += g * mult * left; left = 0; } else { f = C * (stage + 1); left -= need; } if (stage > 200) break; }
      return f;
    };
    F.faith = () => {
      const c = S.currency.village_faith;
      const s = keep('faith', { F: c.value, C: c.cap || 200, g: mg('currencyVillageFaithGain', 0) ?? 0.02, H: 4, T: Math.max(st('village_timeSpent') / 3600, 0.1) });
      const after = faithAfter(s.F, s.g, s.C, s.H * 3600);
      const gUp = faithAfter(s.F, s.g * 1.5, s.C, s.H * 3600), cUp = faithAfter(s.F, s.g, s.C * 1.5, s.H * 3600);
      const avg = s.F / s.T, nextH = faithAfter(s.F, s.g, s.C, 3600) - s.F;
      return `<section class="lab" data-f="faith"><h3>Calculator · Faith → Blessing</h3>
        <div class="fields">${field('faith-F', 'Faith now', s.F)}${field('faith-C', 'Faith capacity', s.C)}${field('faith-g', 'Faith gain per second', s.g)}${field('faith-T', 'Hours of run so far', s.T)}${field('faith-H', 'Try for (hours)', s.H)}</div>
        <div class="kpis"><div><small>Blessing if you prestige now</small><b>${fmt(s.F)}</b></div><div><small>In ${fmt(s.H)} h</small><b>${fmt(after)}</b></div><div><small>Next hour vs average</small><b class="${nextH > avg ? 'up' : 'down'}">${fmt(nextH)}</b><span>average ${fmt(avg)}/h</span></div></div>
        ${advice([
          ['How it works', `Blessing = the Faith you hold. Above the cap, gain drops to ×0.9, then ×0.81, ×0.73… at each multiple of the cap. You are now at step ${Math.floor(s.F / s.C)} (real gain ${mulx(Math.floor(s.F / s.C) ? 0.9 * Math.pow(0.9, Math.floor(s.F / s.C) - 1) : 1)}).`],
          ['What to change', `In the next ${fmt(s.H)} h: +50% <b>Faith gain</b> rende ${fmt(gUp)}; +50% de <b>Faith capacity</b> rende ${fmt(cUp)}. ${gUp >= cUp ? 'Right now, more gain is worth more' : 'Right now, more capacity is worth more'} (Church, Mosque, Lighthouse and the Religion policy give gain; Temple, Lost pages, Holy book and Worship give capacity).`],
          ['A run for Blessing', `Build up your economy, raise the Religion policy near the end (it trades resources for faith), and prestige when the next hour pays less than the average.`],
        ])}</section>`;
    };
    F.faith.bind = (r) => { const s = formState.faith; ['F', 'C', 'g', 'T', 'H'].forEach(k => s[k] = read(r, 'faith-' + k)); };

    // Horde souls
    const soulDrop = z => z < 21 ? 0 : Math.pow(1.1, z - 21) * (z - 20);
    F.souls = () => {
      const inClasses = S.system.features.horde.currentSubfeature === 1;
      const s = keep('souls', { z: (!inClasses && st('horde_maxZone')) || st('horde_maxZone', 'total') || 25, Z: st('horde_maxZone', 'total') || 25, M: mg('currencyHordeSoulCorruptedGain', 1) ?? 1, R: mg('hordeRareLootTime') ?? 60, have: S.currency.horde_soulCorrupted.value, cap: S.currency.horde_soulCorrupted.cap || 200 });
      const per = soulDrop(s.z) * s.M, perH = per * 3600 / s.R;
      return `<section class="lab" data-f="souls"><h3>Calculator · Souls (Corrupted → Empowered)</h3>${inClasses ? '<p class="hint">You are in Horde Classes now; the default zone below is your record (this simulates an Equipment run).</p>' : ''}
        <div class="fields">${field('souls-z', 'Highest zone this run', s.z, 1)}${field('souls-Z', 'Record zone', s.Z, 1)}${field('souls-M', 'Corrupted soul gain (mult.)', s.M)}${field('souls-R', 'Seconds per rare loot', s.R)}${field('souls-have', 'Souls now', s.have)}${field('souls-cap', 'Capacity', s.cap)}</div>
        <div class="kpis"><div><small>Per rare loot</small><b>${fmt(per)}</b></div><div><small>Per hour (fast kills)</small><b>${fmt(perH)}</b></div><div><small>Until the cap</small><b>${time(Math.max(0, s.cap - s.have) / perH * 3600)}</b></div></div>
        <div class="tbl"><table><thead><tr><th>Run zone</th><th>Souls per hour</th><th>vs now</th></tr></thead><tbody>${[0, 1, 2, 5, 10, 20].map(d => { const v = soulDrop(s.z + d) * s.M * 3600 / s.R; return `<tr><td>${s.z + d}</td><td class="num">${fmt(v)}</td><td class="num">${perH ? mulx(v / perH) : '—'}</td></tr>`; }).join('')}</tbody></table></div>
        ${advice([
          ['How it works', `Each rare loot gives 1.1^(zone − 21) × (zone − 20) × gain, using this run's highest zone. The cap uses your record: round(1.1^(Z − 21)·(Z − 20)·200) × cap mult. Prestige = the souls you hold.`],
          ['What to change', `Each extra zone gives ${mulx(soulDrop(s.z + 1) / Math.max(soulDrop(s.z), 1e-9))}. Pushing zones is the biggest multiplier; after that, gain multipliers and faster rare loot. A new zone record also raises the cap for every later run.`],
          ['A run for souls', `Climb to the zone where the boss gets slow, farm there until you reach the cap (overcap ×0.75), then prestige. If a new zone is close, it pays: +1 zone ≈ ${pct(soulDrop(s.z + 1) / Math.max(soulDrop(s.z), 1e-9))} on the cap, for good.`],
        ])}</section>`;
    };
    F.souls.bind = (r) => { const s = formState.souls; ['z', 'Z', 'M', 'R', 'have', 'cap'].forEach(k => s[k] = read(r, 'souls-' + k)); };

    // Horde class leveling (like the user's sheet)
    F.classes = () => {
      const base = mg('hordeExpBase', 1) ?? 1, incM = mg('hordeExpIncrement', 1) ?? 1;
      const s = keep('cls', { cls: S.horde.selectedClass || 'adventurer', to: Math.floor(S.horde.expLevel || 0) + 10, edu: S.upgrade.item.horde_education?.level ?? 0, uni: S.upgrade.item.horde_university?.level ?? 0, from: Math.floor(S.horde.expLevel || 0) });
      const c = S.horde.fighterClass[s.cls];
      const eduNow = Math.pow(1 / 1.1, S.upgrade.item.horde_education.level), uniNow = Math.pow(1 / 1.05, S.upgrade.item.horde_university.level) / (S.upgrade.item.horde_university.level * 0.05 + 1);
      const eduSim = Math.pow(1 / 1.1, s.edu), uniSim = Math.pow(1 / 1.05, s.uni) / (s.uni * 0.05 + 1);
      const lo = s.cls === 'scholar' ? 1.12 : 1.15;
      const timeTo = (b, inc, from, to) => { let t = 0; for (let l = from; l < to; l++) t += Math.pow(inc, l) * b; return t; };
      const mk = (eduF, uniF) => ({ b: base / eduNow * eduF * c.exp.base, inc: lo + (incM / uniNow * uniF) * (c.exp.increment - lo) });
      const now = mk(eduNow, uniNow), sim = mk(eduSim, uniSim);
      const eduNext = mk(Math.pow(1 / 1.1, s.edu + 1), uniSim), uniNext = mk(eduSim, Math.pow(1 / 1.05, s.uni + 1) / ((s.uni + 1) * 0.05 + 1));
      if (s.to <= s.from) s.to = s.from + 1;
      const T = timeTo(sim.b, sim.inc, s.from, s.to);
      if (s.to <= s.from) s.to = s.from + 1;
      const T2 = timeTo(sim.b, sim.inc, s.from, s.to);
      const eduGain = T2 / timeTo(eduNext.b, eduNext.inc, s.from, s.to), uniGain = T2 / timeTo(uniNext.b, uniNext.inc, s.from, s.to);
      const pe = (() => { try { return S.upgrade.item.horde_education.price(s.edu).horde_courage; } catch { return 0; } })(), pu = (() => { try { return S.upgrade.item.horde_university.price(s.uni).horde_courage; } catch { return 0; } })();
      const rows = []; let acc = 0; for (let l = s.from; l < Math.min(s.to, s.from + 60); l++) { const one = Math.pow(sim.inc, l) * sim.b; acc += one; rows.push(`<tr><td>${l + 1}</td><td class="num">${time(one)}</td><td class="num">${time(acc)}</td></tr>`); }
      return `<section class="lab" data-f="cls"><h3>Calculator · class level (Horde Classes)</h3>
        <div class="fields"><label class="fld"><span>Class</span><select id="cls-cls">${Object.keys(S.horde.fighterClass).map(k => `<option value="${k}"${k === s.cls ? ' selected' : ''}>${esc(BY['class:' + k]?.n || k)}</option>`).join('')}</select></label>${field('cls-from', 'From level', s.from, 1)}${field('cls-to', 'To level', s.to, 1)}${field('cls-edu', 'Education (level)', s.edu, 1)}${field('cls-uni', 'University (level)', s.uni, 1)}</div>
        <div class="kpis"><div><small>Base time / growth</small><b>${time(sim.b)}</b><span>×${fmt(sim.inc, 4)} per level</span></div><div><small>Time to level ${s.to}</small><b>${time(T)}</b></div><div><small>Now (your real levels)</small><b>${time(timeTo(now.b, now.inc, s.from, s.to))}</b></div></div>
        ${advice([
          ['How it works', `Time for level n = base exp × growth^n. ${link('upg:horde_education')} divides the base by 1.1 per level. ${link('upg:horde_university')} lowers the growth above ${lo} (÷1.05^n ÷ (1+0.05n)).`],
          ['What to buy now', `+1 Education: time to level ${s.to} ${mulx(1 / eduGain)} (custa ${fmt(pe)} courage). +1 University: ${mulx(1 / uniGain)} (custa ${fmt(pu)} courage). Per courage spent, ${Math.log(eduGain) / (pe || 1) > Math.log(uniGain) / (pu || 1) ? '<b>Education</b>' : '<b>University</b>'} pays more. University matters more the higher your target level.`],
        ])}
        <div class="tbl tall"><table><thead><tr><th>Level</th><th>Time for this level</th><th>Total so far</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></section>`;
    };
    F.classes.bind = (r) => { const s = formState.cls; s.cls = r.querySelector('#cls-cls').value; ['from', 'to', 'edu', 'uni'].forEach(k => s[k] = Math.round(read(r, 'cls-' + k))); r.querySelector('#cls-cls').onchange = () => { s.cls = r.querySelector('#cls-cls').value; rerenderCurrent(); }; };

    // Farm crop prestige
    F.crops = () => {
      const crops = Object.entries(S.farm.crop).filter(([, c]) => c.found || c.levelMax > 0);
      const sum = crops.reduce((a, [, c]) => a + c.levelMax, 0);
      const rows = crops.map(([k, c]) => { const gain = c.level > c.levelMax && c.level >= 4 ? Math.pow(1.04, c.level - c.levelMax) : 1; const gl = Math.min(Math.max(c.level, c.levelMax), Math.floor(Math.max(c.level, c.levelMax) / 2) + 5, 25); let need = null; try { need = G['farm/expNeeded'](k); } catch {} return { k, c, gain, gl, need }; }).sort((a, b) => b.gain - a.gain);
      return `<section class="lab"><h3>Calculator · crop prestige</h3>
        <div class="kpis"><div><small>Σ record levels (prestige)</small><b>${sum}</b></div><div><small>Crop gain bonus now</small><b>${mulx(Math.pow(1.04, sum))}</b></div></div>
        <div class="tbl"><table><thead><tr><th>Crop</th><th>Level / record</th><th>Prestige now</th><th>This crop's GL</th><th>Exp to next</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.gain > 1 ? 'best' : ''}"><td>${link('crop:' + r.k)}</td><td class="num">${r.c.level} / ${r.c.levelMax}</td><td class="num">${r.gain > 1 ? mulx(r.gain) + ' on all crops' : r.c.level < 4 ? 'needs level 4' : 'below its record'}</td><td class="num">${r.gl}/25</td><td class="num">${r.need ? fmt(r.c.exp) + ' / ' + fmt(r.need) : '—'}</td></tr>`).join('')}</tbody></table></div>
        ${advice([
          ['How it works', 'Bonus for all crops = ×1.04 per record level, added up over every crop. Prestiging a crop only raises it if the crop is above its own record.'],
          ['What to change', 'Crops under level 10 give +1 GL per level (the cheapest GL in the Farm). Crops with the Prestige gene come back at level − 5, so you can prestige them more often. Remember to select the crop\'s cards again first.'],
        ])}</section>`;
    };

    // Prestige pages: what you would get right now (read-only, from the game's own getters)
    F.prestige = (f, sub = 0) => {
      const cur = S.system.features[f]?.currentSubfeature ?? 0;
      const here = f === 'farm' || f === 'gallery' || cur === sub;
      const bestKey = { mining: 'mining_bestPrestige' + sub, village: 'village_bestPrestige' + sub, horde: 'horde_bestPrestige' + sub, farm: 'farm_bestPrestige', gallery: 'gallery_bestPrestige' }[f];
      const curKey = { mining: ['mining_crystalGreen', 'mining_crystalYellow'][sub], village: ['village_blessing', 'village_shares'][sub], horde: ['horde_soulEmpowered', 'horde_courage'][sub], gallery: 'gallery_cash' }[f];
      let gain = null, extra = '';
      try {
        if (f === 'mining') { gain = [G['mining/dwellerGreenCrystal'], G['mining/dwellerYellowCrystal']][sub]; const em = Math.floor((mg('currencyMiningEmberGain') || 0) * st('mining_depthDweller' + sub)); extra = `<div><small>+ Ember</small><b>${fmt(em)}</b></div>`; }
        if (f === 'village') gain = sub ? G['village/sharesGain'] : S.currency.village_faith.value;
        if (f === 'horde') gain = sub ? mg('currencyHordeCourageGain', S.horde.courageScore) : S.currency.horde_soulCorrupted.value;
        if (f === 'gallery') gain = G['gallery/prestigeGain'];
      } catch {}
      const best = st(bestKey, 'total');
      const run = f === 'farm' ? 0 : st(f + '_timeSpent');
      const stones = S.consumable?.gem_prestigeStone?.amount ?? 0;
      let cryo = null; try { const pg = G['cryolab/prestigeGain'](f); cryo = curKey && pg[curKey] !== undefined ? pg[curKey] : null; } catch {}
      if (f === 'farm') {
        const crops = Object.entries(S.farm.crop).filter(([, c]) => c.level >= 4 && c.level > c.levelMax);
        const add = crops.reduce((a, [, c]) => a + c.level - c.levelMax, 0); let lvl = 0; try { lvl = G['farm/currentPrestigeLevel']; } catch {}
        return `<section class="lab"><h3>Your Farm prestige now</h3>
          <div class="kpis"><div><small>Farm prestige level</small><b>${lvl}</b><span>${mulx(Math.pow(1.04, lvl))} crop gain</span></div><div><small>Crops above their record</small><b>${crops.length}</b><span>${crops.length ? '+' + add + ' levels if you prestige them' : 'none yet'}</span></div><div><small>After those prestiges</small><b>${mulx(Math.pow(1.04, lvl + add))}</b><span>${add ? pct(Math.pow(1.04, add)) + ' crop gain' : ''}</span></div><div><small>Best crop prestige</small><b>${fmt(best)}</b></div></div>
          ${crops.length ? `<p class="hint">Ready: ${crops.map(([k, c]) => `${link('crop:' + k)} ${c.levelMax} → ${c.level}`).join(' · ')}</p>` : ''}</section>`;
      }
      const ratio = best > 0 && gain !== null ? gain / best : null;
      return `<section class="lab"><h3>If you prestige now</h3>
        ${here ? '' : `<p class="hint">You are in the other subfeature (${esc(GB.en?.subfeature?.[f]?.[cur] || cur)}): this prestige's gain shows when it is open.</p>`}
        <div class="kpis">
          <div><small>Gain now</small><b>${here && gain !== null ? fmt(gain) : '—'}</b><span>${curKey ? curLink(curKey) : ''}</span></div>${here ? extra : ''}
          <div><small>Best prestige</small><b>${fmt(best)}</b><span>${ratio !== null && here ? (ratio >= 1 ? 'now beats it ' : 'now = ') + fmt(ratio * 100, 1) + '%' : ''}</span></div>
          ${run && here ? `<div><small>This run</small><b>${time(run)}</b><span>${gain ? '≈ ' + fmt(gain / (run / 3600)) + '/h on average' : ''}</span></div>` : ''}
          <div><small>You hold</small><b>${curKey ? fmt(S.currency[curKey]?.value) : '—'}</b></div>
          <div><small>Prestige stones</small><b>${fmt(stones)}</b><span>${stones ? 'each = ' + fmt(best) + ' (best prestige), no reset' : ''}</span></div>
          ${cryo ? `<div><small>Cryo lab</small><b>${fmt(cryo)}/day</b><span>${S.cryolab?.[f]?.active ? 'frozen' : 'passive'}</span></div>` : ''}
        </div>
        ${advice([['Reading this', `"Gain now" is exactly what the game's prestige button would give. Compare it with the average per hour: when the gain grows slower than the average, a new run usually pays more. A new best prestige also raises the prestige stone value and the cryo lab income.`]])}</section>`;
    };

    // Global level
    F.gl = () => {
      const parts = S.meta.globalLevelParts; const gl = S.meta.globalLevel;
      const next = Object.entries(S.meta.globalLevelUnlocks).filter(([, v]) => v > gl).sort((a, b) => a[1] - b[1]).slice(0, 4);
      return `<section class="lab"><h3>Your Global level</h3>
        <div class="kpis"><div><small>Global level</small><b>${gl}</b></div>${next[0] ? `<div><small>Next feature</small><b>${link('unl:' + next[0][0])}</b><span>${next[0][1] - gl} GL to go</span></div>` : ''}<div><small>Exam pass</small><span>next in ${10 - gl % 10} GL</span></div></div>
        <div class="tbl"><table><thead><tr><th>Part</th><th>Value</th></tr></thead><tbody>${S.meta.globalLevelList.map(p => `<tr><td>${esc(GB.en.globalLevel[p] || p)}</td><td class="num">${parts[p] ?? 0}</td></tr>`).join('')}</tbody></table></div>
        ${next.length ? `<p class="hint">Next: ${next.map(([u, v]) => `${link('unl:' + u)} (GL ${v})`).join(' · ')}</p>` : ''}</section>`;
    };

    // Cryolab
    F.cryo = () => {
      const rows = Object.entries(S.cryolab).map(([f, c]) => { const sub = S.system.features[f]?.currentSubfeature ?? 0; let pg = {}, eg = 0, need = 0; try { pg = G['cryolab/prestigeGain'](f); eg = G['cryolab/expGain'](f, sub); need = G['cryolab/expNeeded'](c.level[sub]); } catch {} return `<tr><td>${link('feat:' + f)}</td><td>${c.active ? '❄ congelada' : '—'}</td><td class="num">${c.level.join(' / ')}</td><td class="num">${fmt(c.exp[sub])} / ${fmt(need)}</td><td class="num">${eg ? fmt(eg) + '/day' : '—'}</td><td class="num">${Object.entries(pg).map(([k, v]) => fmt(v) + ' ' + curLink(k) + '/day').join('<br>') || '—'}</td></tr>`; });
      return `<section class="lab"><h3>Your Cryo lab</h3><div class="tbl"><table><thead><tr><th>Feature</th><th>State</th><th>Levels</th><th>Exp</th><th>Exp per day if frozen</th><th>Prestige currency per day</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
        ${advice([['What to change', 'Exp per day only depends on that feature\'s part of your GL. Currency per day depends on your best prestige: a new prestige record raises the passive income for good. Freeze the feature you least need to play and whose cryolab level is closest to going up.']])}</section>`;
    };

    // Cryo lab page: every subfeature, live (read-only)
    const CRYO_E = { 'mining.0': 1.45, 'mining.1': 1.1, 'village.0': 0, 'village.1': 0.2, 'horde.0': 1.1, 'horde.1': 2.47, 'farm.0': 28.5, 'gallery.0': 0.72 }; // GL per ln of the prestige channel (progress model, player's save)
    F.cryolab = () => {
      const rows = [];
      let frozen = 0; for (const c of Object.values(S.cryolab)) if (c.active) frozen++;
      const slots = mg('cryolabMaxFeatures') ?? 1;
      for (const [f, c] of Object.entries(S.cryolab)) {
        if (!c.data) continue;
        const open = S.system.features[f]?.currentSubfeature ?? 0;
        c.data.forEach((data, sub) => {
          const lvl = c.level[sub] ?? 0, exp = c.exp[sub] ?? 0;
          let need = null, eg = 0; try { need = G['cryolab/expNeeded'](lvl); eg = G['cryolab/expGain'](f, sub); } catch {}
          const act = mg(`${f}CryolabActive${sub}`) || 0, pas = mg(`${f}CryolabPassive${sub}`) || 0;
          const pay = Object.entries(data).map(([cur, stat]) => { const rec = S.stat[stat]?.total ?? 0; const k = stat === 'farm_bestPrestige' ? 200 : 1; return { cur, rec, act: rec * act * k, pas: rec * pas * k }; });
          const days = eg > 0 && need ? Math.max(0, need - exp) / eg : Infinity;
          const glv = (CRYO_E[f + '.' + sub] ?? 0.1) * Math.log(1.15);
          const name = (GB.en?.subfeature?.[f]?.[sub]) || BY['feat:' + f]?.n || f;
          rows.push({ f, sub, name, lvl, exp, need, eg, days, pay, glv, gld: isFinite(days) && days > 0 ? glv / days : 0, active: c.active && open === sub, open: open === sub });
        });
      }
      rows.sort((a, b) => b.gld - a.gld);
      const best = rows.find(r => r.gld > 0);
      const curName = k => k === 'farm_exp' ? 'crop exp' : curLink(k);
      return `<section class="lab"><h3>Your Cryo lab</h3>
        <div class="kpis"><div><small>Frozen slots</small><b>${frozen} / ${fmt(slots)}</b></div>${best ? `<div><small>Best freeze for Global level</small><b>${link('feat:' + best.f, best.name)}</b><span>level ${best.lvl + 1} in ${time(best.days * 86400)} · ≈ +${fmt(best.glv, 2)} GL</span></div>` : ''}</div>
        <div class="tbl"><table><thead><tr><th>Subfeature</th><th>Level</th><th>Exp</th><th>Exp/day frozen</th><th>Next level</th><th>≈ GL per level</th><th>GL per day frozen</th><th>Pays per day frozen</th><th>Passive per day</th></tr></thead><tbody>${rows.map(r => `<tr class="${r === best ? 'best' : ''}"><td>${link('feat:' + r.f, r.name)}${r.active ? ' ❄' : ''}${r.open ? '' : ' <span class="key">(not open)</span>'}</td><td class="num">${r.lvl}</td><td class="num">${fmt(r.exp)} / ${fmt(r.need)}</td><td class="num">${r.eg ? fmt(r.eg) : '—'}</td><td class="num">${isFinite(r.days) ? time(r.days * 86400) : '—'}</td><td class="num">${fmt(r.glv, 2)}</td><td class="num">${r.gld ? fmt(r.gld, 3) : '—'}</td><td class="num">${r.pay.map(p => `${fmt(p.act)} ${curName(p.cur)}`).join('<br>')}</td><td class="num">${r.pay.map(p => `${fmt(p.pas)} ${curName(p.cur)}`).join('<br>')}</td></tr>`).join('')}</tbody></table></div>
        ${advice([
          ['Reading this', 'Exp only comes while frozen and only to the subfeature that is open in that feature — switch subfeature (at prestige) before freezing if you want that level. "Pays per day frozen" replaces that feature\'s own run while frozen; compare it with what your run makes per day now. Farm pays crop exp that only rebuilds crops up to their record.'],
          ['GL per level', 'Uses the progress model measured on your save (Crop experience ≈ 28.5 GL per ln, Courage 2.47, green crystals 1.45, souls/yellow ≈ 1.1, cash 0.72, Shares 0.2, Blessing ≈ 0 with the Village GL near its ceiling). It is an estimate of long-term Global level, not an exact value.'],
          ['The helpers never freeze for you', 'Freezing is your decision (the game\'s button). Freezing Mining also pauses the Stonepiercer.'],
        ])}</section>`;
    };

    // ---------- run planner ----------
    const STATFEAT = { mining: ['mining_maxDepth0', 'mining_maxDepth1', 'mining_depthDwellerCap0', 'mining_depthDwellerCap1'], horde: ['horde_maxZone'], farm: [], village: [], gallery: [] };
    const nextUpgrades = (f) => {
      const out = [];
      for (const [k, u] of Object.entries(S.upgrade.item)) {
        if (u.feature !== f || !u.requirementStat || u.requirementStat.startsWith('custom')) continue;
        let cur = 0; try { cur = u.requirementStat === 'farm_seedBox' ? S.upgrade.item.farm_seedBox.highestLevel : S.stat[u.requirementStat].total; } catch {}
        if (cur < u.requirementValue) out.push({ k, u, cur, need: u.requirementValue });
      }
      return out.sort((a, b) => (a.need - a.cur) / Math.max(a.need, 1) - (b.need - b.cur) / Math.max(b.need, 1)).slice(0, 8);
    };
    const evalTask = (t) => {
      let cur = 0;
      try {
        switch (t.type) {
          case 'subfeature': cur = S.system.features[t.name].currentSubfeature; break;
          case 'stat': cur = S.stat[t.name][t.subtype === 'current' ? 'value' : 'total']; break;
          case 'unlock': cur = S.unlock[t.name].see; break;
          case 'cardEquipped': cur = S.card.feature[t.feature].cardEquipped.includes(t.name); break;
          case 'upgrade': cur = S.upgrade.item[t.name][t.subtype === 'current' ? 'level' : 'highestLevel']; break;
          case 'cropLevel': cur = Math.max(S.farm.crop[t.name].level, S.farm.crop[t.name].levelMax); break;
          case 'equipmentMastery': cur = S.horde.items[t.name].masteryLevel; break;
        }
      } catch {}
      const okk = t.operator === undefined ? !!cur : t.operator === '>=' ? cur >= t.value : t.operator === '>' ? cur > t.value : t.operator === '<=' ? cur <= t.value : t.operator === '<' ? cur < t.value : cur === t.value;
      return { cur, ok: okk };
    };
    const questsFor = (f) => {
      const out = [];
      for (const [g, gen] of Object.entries(S.general)) {
        if (gen.unlock && !S.unlock[gen.unlock]?.see) continue;
        for (const [q, qu] of Object.entries(gen.quests)) {
          if (qu.unlock && !S.unlock[qu.unlock]?.see) continue;
          if (qu.stage >= qu.stages.length) continue;
          const sg = qu.stages[qu.stage];
          const raw = DATA_GBF[g]?.quests?.[q]?.stages?.[qu.stage];
          if (!raw || !raw.features.includes(f)) continue;
          out.push({ g, q, stage: qu.stage + 1, of: qu.stages.length, tasks: sg.tasks.map((t, i) => ({ txt: raw.tasks[i], ...evalTask(t) })), challenge: raw.isChallenge });
        }
      }
      return out;
    };
    const PLAN = {
      mining: { goal: 'crystals (mine prestige)', calc: () => F.dweller(S.system.features.mining.currentSubfeature || 0), tips: ['Go down until each layer takes a few minutes: this run\'s depth sets the dweller limit.', 'Buy Depth Dweller as soon as you can and let it run; the calculator shows the best moment for crystals per hour.', 'Before you prestige: select Mining cards and check whether a depth or dweller record is close.'] },
      village: { goal: 'Blessing (Village prestige)', calc: () => F.faith(), tips: ['Housing up to level 25 gives GL; do the missing ones first.', 'Faith keeps growing above the cap (×0.9 per step). Raise Religion at the end of the run.', 'Before you prestige: select Village cards.'] },
      horde: { goal: 'Empowered souls (Horde prestige)', calc: () => F.souls(), tips: ['Push zones: each zone multiplies souls by about 1.15, and records raise the cap.', 'Items close to mastery 3 lose their levels when you prestige — wait if they are close.', 'Before you prestige: select Horde cards.'] },
      farm: { goal: 'crop prestige', calc: () => F.crops(), tips: ['Only prestige crops that are above their own record.', 'Crops under level 10 are the cheapest GL.', 'Pick genes with the next cycle in mind: the ones you use now are blocked next time.'] },
      gallery: { goal: 'Cash (Gallery prestige)', calc: () => F.cash(), tips: ['Cash grows slowly with beauty: do short, frequent runs.', 'Put Cash gain multipliers first.', 'New colors open new systems: making the next color once is worth a longer run.'] },
    };
    function planner(f) {
      const p = PLAN[f]; if (!p) return '';
      const ups = nextUpgrades(f), qs = questsFor(f);
      const statLabel = k => GB.en.stat?.[k]?.description || k;
      return `<section class="lab plan">
        <h3>Plan the next run · ${esc(BY['feat:' + f]?.n || f)}</h3>
        <div class="goals">
          <article><h4>A run for ${esc(p.goal)}</h4><ul>${p.tips.map(t => `<li>${t}</li>`).join('')}</ul></article>
          <article><h4>A run to unlock the next upgrade</h4>${ups.length ? `<ul>${ups.map(x => `<li>${link('upg:' + x.k)} — ${esc(statLabel(x.u.requirementStat))}: <span class="num">${fmt(x.cur)} / ${fmt(x.need)}</span>${x.need - x.cur <= Math.max(5, x.need * 0.05) ? ' <b class="up">close</b>' : ''}</li>`).join('')}</ul><p class="hint">Requirements use your all-time record: you only need to reach them once.</p>` : '<p class="hint">Nothing in this feature waits on a record.</p>'}</article>
          <article><h4>A run for a questline (Generals)</h4>${qs.length ? qs.map(q => `<p>${link('quest:' + q.g + '.' + q.q)} · stage ${q.stage}/${q.of}${q.challenge ? ' <span class="tag">⚔ inside one run</span>' : ''}</p><ul>${q.tasks.map(t => `<li class="${t.ok ? 'up' : ''}">${t.ok ? '✓' : '○'} ${esc(t.txt)} <span class="num key">(now: ${typeof t.cur === 'boolean' ? (t.cur ? 'yes' : 'no') : fmt(t.cur)})</span></li>`).join('')}</ul>`).join('') : '<p class="hint">No current stage depends on this feature.</p>'}</article>
        </div>
      </section>${p.calc()}`;
    }

    // ---------- achievement rewards (1.10.1): relics, upgrades kept on prestige, Gallery ideas ----------
    // Read live from the game: achievement.relic[i] and achievement.reward[i] are given when level i+1 is reached.
    const rewardHTML = (r) => r.type === 'keepUpgrade' ? `keeps ${link('upg:' + r.name)} when you prestige` : r.type === 'galleryIdea' ? `unlocks the idea ${link('idea:' + r.name)}` : `${esc(r.type)} ${esc(r.name)}`;
    const achRewards = (a, lvl) => { const i = lvl - 1, out = []; if (a.relic?.[i]) out.push(`relic ${link('relic:' + a.relic[i])}`); for (const r of a.reward?.[i] || []) out.push(rewardHTML(r)); return out; };
    const achRewardLevels = (a) => [...new Set([...Object.keys(a.relic || {}), ...Object.keys(a.reward || {})].map(n => +n + 1))].sort((x, y) => x - y);
    // 1.12.0: every source of keepUpgrade, read live — achievement levels, relics and upgrades (Crystal safe, Warehouse…)
    let KEEP = null; // upgrade key -> [{ kind: 'ach'|'relic'|'upg', src, lvl, uncap }]
    const keepIndex = () => {
      if (KEEP) return KEEP; KEEP = {};
      const add = (t, x) => (KEEP[t] = KEEP[t] || []).push(x);
      for (const [k, a] of Object.entries(S.achievement)) for (const [i, rs] of Object.entries(a.reward || {})) for (const r of rs) if (r.type === 'keepUpgrade') add(r.name, { kind: 'ach', src: k, lvl: +i + 1 });
      for (const [k, r] of Object.entries(S.relic.item)) { let ef = []; try { ef = r.effect() || []; } catch { /* ignore */ } for (const x of ef) if (x.type === 'keepUpgrade') add(x.name, { kind: 'relic', src: k }); }
      for (const [k, u] of Object.entries(S.upgrade.item)) for (const x of u.effect || []) if (x.type === 'keepUpgrade') {
        let L = null; for (let l = 1; l <= (u.cap ?? 60); l++) { try { if (x.value(l)) { L = l; break; } } catch { /* ignore */ } }
        add(x.name, { kind: 'upg', src: k, lvl: L, uncap: (u.effect || []).some(y => y.type === 'uncapUpgrade' && y.name === x.name) });
      }
      return KEEP;
    };
    // one source: is it met, and how far
    const keepSrc = (x) => {
      if (x.kind === 'ach') { const a = S.achievement[x.src]; const have = !!a && a.level >= x.lvl; return { have, html: `${link('ach:' + x.src)} level ${x.lvl}`, prog: have ? '' : `you are at level ${a?.level ?? 0}; ${bar(tryv(() => a.value(), 0), tryv(() => a.milestones(x.lvl - 1), 0))}`, r: have ? 1 : ratio(a?.level ?? 0, x.lvl) }; }
      if (x.kind === 'relic') { const r = S.relic.item[x.src]; const have = !!r?.found; const w = secText('relic:' + x.src, 'Where it comes from'); return { have, html: `relic ${link('relic:' + x.src)}`, prog: have ? '' : (w ? 'from ' + w : 'not found yet'), r: have ? 1 : 0 }; }
      const u = S.upgrade.item[x.src]; const lv = u ? Math.max(u.level, u.highestLevel || 0) : 0; const have = lv >= x.lvl;
      return { have, html: `${link('upg:' + x.src)} level ${x.lvl}${x.uncap ? ' (also removes the level cap)' : ''}`, prog: have ? '' : `you have level ${u?.level ?? 0}${u && u.highestLevel > u.level ? ` (best ${u.highestLevel})` : ''}`, r: have ? 1 : ratio(lv, x.lvl) };
    };
    function achCalc(k) {
      const a = S.achievement[k]; if (!a) return '';
      const rl = achRewardLevels(a);
      const want = L => L <= 3 || Math.abs(L - (a.level + 1)) <= 1 || rl.includes(L);
      const top = Math.min(a.cap ?? Infinity, Math.max(a.level + 2, 8, ...rl));
      const v = tryv(() => a.value(), 0);
      const rows = [];
      for (let L = 1; L <= top; L++) {
        if (!want(L)) continue;
        const need = tryv(() => a.milestones(L - 1), null), rw = achRewards(a, L), got = a.level >= L;
        rows.push(`<tr class="${got ? '' : 'dim'}${L === a.level + 1 ? ' best' : ''}"><td class="nowrap">${got ? '✓' : '✗'} ${L}</td><td class="num">${fmt(need)}</td><td>${rw.length ? rw.join('<br>') : '<span class="key">only the gem bonus</span>'}</td></tr>`);
      }
      const nxt = rl.find(L => L > a.level);
      return `<section class="lab"><h3>What each level gives (live)</h3>
        <div class="kpis"><div><small>Your level</small><b>${a.level}${a.cap !== null ? ' / ' + a.cap : ''}</b></div><div><small>Value now</small><b>${fmt(v)}</b></div>${nxt ? `<div><small>Next permanent reward</small><b>Level ${nxt}</b><span>${achRewards(a, nxt).map(x => x.replace(/<[^>]+>/g, '')).join(', ')} · goal ${fmt(tryv(() => a.milestones(nxt - 1), 0))}</span></div>` : '<div><small>Next permanent reward</small><b>none left</b></div>'}</div>
        <div class="tbl"><table><thead><tr><th>Level</th><th>Goal</th><th>What it gives for good</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
        <p class="hint">${a.secret ? 'Secret achievement: no gem bonus.' : 'Every level also makes gems grow 1% faster.'} "Keeps X when you prestige" means that upgrade no longer goes back to 0 at that feature's prestige. Levels that give only the gem bonus are hidden after level 3, except the ones next to yours.</p></section>`;
    }
    function keepCalc(k) {
      const u = S.upgrade.item[k]; if (!u) return '';
      if (u.persistentDefault) return `<div class="banner own yes">✓ <b>Always kept when you prestige.</b> ${link('concept:keep', 'How keeping works')}</div>`;
      const src = keepIndex()[k] || []; if (!src.length) return '';
      const rows = src.map(keepSrc);
      const lines = rows.map(r => `${src.length > 1 ? (r.have ? '✓ ' : '✗ ') : ''}${r.html}${r.prog ? ` (${r.prog})` : ''}`);
      return `<div class="banner own ${u.persistent ? 'yes' : 'no'}">${u.persistent ? '✓ <b>Kept when you prestige</b>, thanks to' : `✗ <b>Goes back to 0 when you prestige</b> until you get${src.length > 1 ? ' one of' : ''}`} ${lines.join(' · ')}</div>`;
    }
    // pages that give "keep" (relics and upgrades): what they keep, live
    function keepGiverBanner(e) {
      let list = [];
      const idx = keepIndex();
      if (e.id.startsWith('relic:')) for (const [t, xs] of Object.entries(idx)) for (const x of xs) if (x.kind === 'relic' && x.src === e.k) list.push([t, x]);
      if (e.id.startsWith('upg:')) for (const [t, xs] of Object.entries(idx)) for (const x of xs) if (x.kind === 'upg' && x.src === e.k) list.push([t, x]);
      if (!list.length) return '';
      list.sort((a, b) => (a[1].lvl || 0) - (b[1].lvl || 0));
      const items = list.map(([t, x]) => { const r = keepSrc(x); const kept = !!S.upgrade.item[t]?.persistent; return `${kept ? '✓' : '✗'} ${link('upg:' + t)}${x.lvl ? ` (level ${x.lvl})` : ''}`; });
      const n = list.filter(([t]) => S.upgrade.item[t]?.persistent).length;
      return `<div class="banner own">🔒 <b>Keeps when you prestige</b> (${n} of ${list.length} kept now): ${items.join(' · ')}</div>`;
    }
    // concept:keep — every keepable upgrade, live, closest first
    function keepPage() {
      const idx = keepIndex();
      const all = Object.entries(idx).filter(([t]) => S.upgrade.item[t]);
      const kept = all.filter(([t]) => S.upgrade.item[t].persistent);
      const def = Object.entries(S.upgrade.item).filter(([, u]) => u.persistentDefault).length;
      const open = all.filter(([t]) => !S.upgrade.item[t].persistent).map(([t, xs]) => { const rs = xs.map(x => ({ x, ...keepSrc(x) })).sort((a, b) => b.r - a.r); return { t, best: rs[0], rs }; }).sort((a, b) => b.best.r - a.best.r || natural(a.t, b.t));
      return `<section class="lab"><h3>Your kept upgrades (live)</h3>
        <div class="kpis"><div><small>Kept by something you got</small><b>${kept.length} / ${all.length}</b></div><div><small>Always kept</small><b>${def}</b></div><div><small>Still reset</small><b>${open.length}</b></div></div>
        ${open.length ? `<h4>Not kept yet, closest first</h4><div class="tbl tall"><table><thead><tr><th>Upgrade</th><th>Feature</th><th>Needs</th><th>Progress</th></tr></thead><tbody>${open.map(o => `<tr><td>${link('upg:' + o.t)}</td><td>${esc(nm('feat:' + S.upgrade.item[o.t].feature))}</td><td>${o.rs.map(r => r.html).join('<br>or ')}</td><td>${o.rs.map(r => r.prog || '—').join('<br>')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="verdict up">Every keepable upgrade is kept.</p>'}
        <p class="hint">Read live from your save. The lists below are the full table from the game's code.</p></section>`;
    }


    // ---------- progress rewards (1.14.0): what each record gives, read from META.progress, checked against your save ----------
    const PRE_R = { unl: 'unl', upg: 'upg', cur: 'cur', equip: 'equip', heir: 'heir', sigil: 'sigil', job: 'job', craft: 'craft', crop: 'crop', fbuild: 'fbuild', cons: 'cons', shape: 'shape', idea: 'idea', gene: 'gene', book: 'book' };
    const multLink = (name) => { if (BY['mult:' + name]) return link('mult:' + name); const m = name.match(/^currency([A-Z][a-z]+)([A-Z]\w*?)(Gain|Cap)$/); if (m) { const id = `cur:${m[1].toLowerCase()}_${m[2][0].toLowerCase()}${m[2].slice(1)}`; if (BY[id]) return `${link(id)} ${m[3] === 'Gain' ? 'gain' : 'capacity'}`; } return esc(name); };
    const rewHTML = (r) => { if (!r) return ''; if (r.t === 'text') return rich(r.x); if (r.t === 'mult') return `×${fmt(r.v)} ${multLink(r.id)}`; if (r.t === 'base' || r.t === 'bonus') return `+${fmt(r.v)} ${multLink(r.id)}`; const id = (PRE_R[r.t] || r.t) + ':' + r.id; return `${r.t === 'upg' ? 'unlocks ' : ''}${link(id, BY[id]?.n ?? r.id)}${r.x && r.t !== 'upg' ? ' ' + rich(r.x) : ''}`; };
    const trackNow = (t, it) => {
      const L = t.live || {};
      switch (L.kind) {
        case 'stat': return S.stat[L.key]?.total ?? 0;
        case 'bp': return tryv(() => G['horde/battlePassCurrentLevel'], 0);
        case 'upgBest': return S.upgrade.item[L.key]?.highestLevel ?? 0;
        case 'tower': return S.horde.tower[L.key]?.highest ?? 0;
        case 'cropMax': return Math.max(0, ...Object.values(S.farm.crop).map(c => Math.max(c.level, c.levelMax)));
        case 'crafted': return S.village.crafting[L.key]?.crafted ?? 0;
        case 'glPart': return S.meta.globalLevelParts[L.key] ?? 0;
        case 'upgLevel': { const u = it && S.upgrade.item[it.upg]; return u ? Math.max(u.level, u.highestLevel || 0) : 0; }
        default: return null;
      }
    };
    const itemGot = (t, it) => {
      if (it.r.some(r => r && r.t === 'unl' && S.unlock[r.id]?.use)) return true;
      if (t.live?.kind === 'opens') return it.r.every(r => { const u = S.upgrade.item[r.id]; return u && tryv(() => u.requirement(u.bought), false); });
      if (t.live?.kind === 'flags' || t.live?.kind === 'areas') return it.r.some(r => r && S.unlock[r.flag || r.id]?.use);
      const v = trackNow(t, it); return v !== null && it.need !== null && v >= it.need;
    };
    const condHTML = (conds) => conds.map(c => c.k === 'unl' ? link('unl:' + c.id) : c.k === 'stat' ? (c.first ? `first ${link('cur:' + c.id)}` : `${link('cur:' + c.id)} ${fmt(c.need)}+`) : c.k === 'upg' ? `${link('upg:' + c.id)} level ${c.need}` : c.k === 'shape' ? `shape ${link('shape:' + c.id)}` : c.k === 'heir' ? `heirloom ${link('heir:' + c.id)}` : '').join(' + ');
    const TRACK_NAME = (t) => t.key === 'opens' ? 'What opens upgrades' : t.key === 'upgLevels' ? 'Upgrade and building levels' : t.key === 'books' ? 'Global level from this part (School books)' : t.tower ? `${BY['tower:' + t.tower]?.n || t.tower} floors` : t.craft ? `${BY['craft:' + t.craft]?.n || t.craft} crafted (this run)` : t.label;
    function progressHTML(f, sub) {
      const P = META.progress?.subs?.[f + '.' + sub]; if (!P) return '';
      const rows = [];
      for (const t of P.tracks) {
        const its = t.items; if (!its.length) continue;
        const got = its.filter(it => itemGot(t, it)).length;
        const next = its.filter(it => !itemGot(t, it));
        const nx = next[0];
        const now = ['upgLevel', 'flags', 'areas', 'opens'].includes(t.live?.kind) ? null : trackNow(t);
        const nextHTML = !nx ? '<span class="up">all done</span>' : `${t.key === 'upgLevels' ? `${link('upg:' + nx.upg)} level ${nx.need}` : t.live?.kind === 'opens' ? `when ${condHTML(nx.conds)}` : t.live?.kind === 'areas' ? `final boss of ${link('area:' + nx.area)}` : t.live?.kind === 'flags' ? esc(nx.show) : `at ${fmt(nx.show)}`}: ${nx.r.filter(r => r && r.x !== '+1 Global level').map(rewHTML).join(', ')}${next.length > 1 ? ` <span class="key">(+${next.length - 1} more)</span>` : ''}`;
        const r = nx && now !== null && nx.need ? Math.min(1, now / nx.need) : (nx ? 0 : 1);
        rows.push({ r: nx ? r : 2, html: `<tr class="${nx ? '' : 'dim'}"><td>${esc(TRACK_NAME(t))}</td><td class="num">${now !== null ? fmt(now) : '—'}</td><td class="num">${got} / ${its.length}</td><td>${nextHTML}${nx && now !== null && nx.need ? '<br>' + bar(now, nx.need) : ''}</td></tr>` });
      }
      rows.sort((a, b) => b.r - a.r);
      return rows.length ? `<h4>Progress rewards: what comes next</h4><div class="tbl tall"><table><thead><tr><th>Track</th><th>You now</th><th>Got</th><th>Next reward</th></tr></thead><tbody>${rows.sort((a, b) => (a.r === 2) - (b.r === 2) || b.r - a.r).map(x => x.html).join('')}</tbody></table></div><p class="hint">Every reward of every track is listed under “Rewards” on this page. Records count your best ever; crafting counts this run.</p>` : '';
    }

    // ---------- subfeature pages (1.13.0): live state and this part's upgrades ----------
    function subPage(f, sub) {
      const F0 = S.system.features[f]; if (!F0) return '';
      const name = s2 => GB.en?.subfeature?.[f]?.[s2] || String(s2);
      const unl = sub ? F0.subfeatures[sub - 1] : null;
      const open = (F0.currentSubfeature ?? 0) === sub;
      const unlocked = !unl || !!S.unlock[unl]?.use;
      const ups = Object.entries(S.upgrade.item).filter(([, u]) => u.feature === f && (u.subfeature || 0) === sub && !['prestige', 'premium'].includes(u.type));
      const bought = ups.filter(([, u]) => u.level > 0).length, maxed = ups.filter(([, u]) => u.cap !== null && u.level >= u.cap).length, kept = ups.filter(([, u]) => u.persistent).length;
      const rows = ups.map(([k, u]) => { const req = tryv(() => u.requirement(u.level), true); return `<tr class="${!req ? 'dim' : ''}"><td>${link('upg:' + k)}</td><td class="num">${u.level}${u.cap !== null ? ' / ' + u.cap : ''}</td><td class="num">${u.highestLevel || 0}</td><td>${u.persistent ? '✓' : '—'}</td><td>${req ? (u.cap !== null && u.level >= u.cap ? 'maxed' : 'available') : 'locked'}</td></tr>`; });
      const cryo = S.cryolab?.[f]?.level?.[sub];
      return `<section class="lab"><h3>${esc(name(sub))} in your game (live)</h3>
        <div class="kpis"><div><small>State</small><b>${!unlocked ? 'Locked' : open ? 'Open now' : 'Not open'}</b><span>${unlocked && !open ? `you are in ${esc(name(F0.currentSubfeature ?? 0))}; pick it at your next ${esc(nm('feat:' + f))} prestige` : ''}</span></div>
        <div><small>Upgrades bought this run</small><b>${bought} / ${ups.length}</b><span>${maxed} maxed · ${kept} kept when you prestige</span></div>
        ${cryo !== undefined ? `<div><small>Cryo lab level</small><b>${cryo}</b></div>` : ''}</div>
        ${progressHTML(f, sub)}
        ${ups.length ? `<h4>Upgrades of this part</h4><div class="tbl tall"><table><thead><tr><th>Upgrade</th><th>Level</th><th>Best</th><th>Kept</th><th>Now</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="hint">Levels are this run's${open ? '' : ' (this part is not open, so most are 0)'}. Prestige and gem upgrades belong to the whole feature: see ${link('feat:' + f)}.</p>` : ''}</section>`;
    }

    // ---------- which calculators go where ----------
    let DATA_GBF = {};
    const forEntry = (e) => {
      if (!ok) return '';
      const id = e.id; const parts = [];
      if (id.startsWith('mult:')) parts.push(multCalc(e.k));
      if (id.startsWith('cur:')) {
        const [f, ...r] = e.k.split('_'); const n = r.join('_');
        const gn = G['currency/gainMultName'](f, n), cn = G['currency/capMultName'](f, n);
        if (S.mult.items[gn]) parts.push(multCalc(gn, e.n + ' gain'));
        if (S.mult.items[cn]) parts.push(multCalc(cn, e.n + ' capacity'));
      }
      if (id.startsWith('upg:')) parts.push(upgradeCalc(e.k));
      if (id.startsWith('ach:')) parts.push(achCalc(e.k));
      const special = {
        'cur:gallery_cash': F.cash, 'cur:gallery_beauty': F.cash, 'cur:mining_crystalGreen': () => F.dweller(0), 'cur:mining_crystalYellow': () => F.dweller(1), 'concept:dweller': () => F.dweller(S.system.features.mining.currentSubfeature || 0),
        'cur:village_faith': F.faith, 'cur:village_blessing': F.faith, 'cur:horde_soulCorrupted': F.souls, 'cur:horde_soulEmpowered': F.souls, 'concept:rareloot': F.souls,
        'concept:battlepass': F.classes, 'concept:keep': keepPage, 'upg:horde_education': F.classes, 'upg:horde_university': F.classes, 'concept:gl': F.gl, 'concept:cryolab': F.cryolab, 'feat:cryolab': F.cryolab,
      };
      if (special[id]) parts.unshift(special[id]());
      if (id.startsWith('prestige:')) { const [f, sb] = e.k.split('.'); const sub = +(sb || 0); parts.push(F.prestige(f, sub)); const more = { mining: () => F.dweller(sub), village: () => sub ? '' : F.faith(), horde: () => sub ? F.classes() : F.souls(), farm: F.crops, gallery: F.cash }[f]; if (more) parts.push(more()); }
      if (id.startsWith('class:')) parts.unshift(F.classes());
      if (id.startsWith('sub:')) { const [f, sb] = e.k.split('.'); const sub = +sb; parts.push(subPage(f, sub)); if (S.system.features[f]?.subfeatures?.length || f === 'farm' || f === 'gallery') parts.push(F.prestige(f, sub)); const more = { mining: () => F.dweller(sub), village: () => sub ? '' : F.faith(), horde: () => sub ? F.classes() : F.souls(), farm: F.crops, gallery: F.cash }[f]; if (more) parts.push(more()); }
      if (id.startsWith('crop:')) parts.push(F.crops());
      if (id.startsWith('feat:') && PLAN[e.k]) parts.unshift(planner(e.k));
      return parts.join('');
    };
    const bindEntry = (root) => {
      if (!ok) return;
      bindMult(root, rerenderCurrent); bindUp(root, rerenderCurrent);
      const fs = { cash: () => F.cash.bind(root), dw0: () => F.dweller.bind(root, 0), dw1: () => F.dweller.bind(root, 1), faith: () => F.faith.bind(root), souls: () => F.souls.bind(root), cls: () => F.classes.bind(root) };
      root.querySelectorAll('.lab[data-f]').forEach(sec => { const key = sec.dataset.f; sec.querySelectorAll('input').forEach(inp => inp.onchange = () => { fs[key] && fs[key](); rerenderCurrent(); }); if (key === 'cls') fs.cls(); });
    };


    // ---------- "What's missing": notes, unlocks e relics que você ainda não tem ----------
    let META = {};
    const secText = (id, h) => { const e = BY[id]; const x = e && e.s.find(z => z.h === h); return x ? x.b.map(rich).join('<br>') : ''; };
    const bar = (cur, need) => { const r = need > 0 ? Math.min(1, cur / need) : 0; return `<span class="pbar"><i style="width:${(r * 100).toFixed(1)}%"></i></span> <span class="num">${fmt(cur)} / ${fmt(need)}</span>`; };
    const cropPath = (crop) => {
      const out = [];
      for (const [k, u] of Object.entries(S.upgrade.item)) u.effect.forEach(e => { if (e.type === 'farmSeed' && e.name === crop) { let lv = 1; for (let l = 1; l <= (u.cap ?? 40); l++) { try { if (e.value(l)) { lv = l; break; } } catch {} } out.push(`${link('upg:' + k)} level ${lv} (you have ${u.highestLevel})`); } });
      for (const [k, r] of Object.entries(S.relic.item)) { let eff = []; try { eff = r.effect(r.level || 1) || []; } catch {} if (eff.some(e => e.type === 'farmSeed' && e.name === crop)) out.push(`relic ${link('relic:' + k)}${r.found ? ' ✓' : ' — ' + (secText('relic:' + k, 'Where it comes from') || 'unknown source')}`); }
      return out;
    };
    const noteHow = (key) => {
      const srcs = META.notes?.[key]?.sources || [];
      const parts = [];
      for (const sx of srcs) {
        let prog = '';
        try {
          if (sx.group === 'GL') prog = bar(S.meta.globalLevel, sx.sortKey);
          else if (sx.group === 'mining') prog = bar(S.stat.mining_maxDepth0.total, sx.sortKey + 1) + ' depth';
          else if (sx.group === 'horde') prog = bar(S.stat.horde_maxZone.total, sx.sortKey + 1) + ' zone';
          else if (sx.group === 'farm') {
            const crop = sx.crop || (sx.how.match(/colher (\w+)/) || [])[1];
            const c = S.farm.crop[crop];
            prog = c ? (c.found ? `You already have the seed for ${link('crop:' + crop)}: plant it and harvest once.` : `First unlock the seed for ${link('crop:' + crop)}: ${cropPath(crop).join(' <b>or</b> ') || 'unknown source'}.`) : '';
          } else if (sx.group === 'upgrade') {
            const uk = sx.upgrade || (sx.how.match(/`(\w+)`/) || [])[1]; const u = S.upgrade.item[uk];
            if (u) { let req = true; try { req = u.requirement(u.level); } catch {} let p = {}; try { p = u.price(0); } catch {} prog = `${req ? 'Available to buy now' : 'Still locked: ' + (secText('upg:' + uk, 'How it unlocks') || '')}. Level 1 cost: ${Object.entries(p).map(([c, v]) => fmt(v) + ' ' + curLink(c)).join(' + ') || '—'}.`; }
          } else if (sx.group === 'general') {
            const m = sx.general ? [null, sx.general, sx.quest, sx.stage] : sx.how.match(/General (\w+) · (\w+) · stage (\d+)/); const qu = m && S.general[m[1]]?.quests[m[2]];
            if (qu) prog = `Questline ${link('quest:' + m[1] + '.' + m[2])}: you are at stage ${qu.stage + 1} of ${qu.stages.length}; you get the note when you finish stage ${m[3]}.`;
          }
        } catch {}
        parts.push(`<div>${sx.upgrade ? 'Buy the first level of ' + link('upg:' + sx.upgrade) : sx.general ? link('quest:' + sx.general + '.' + sx.quest) + ' · stage ' + sx.stage : esc(sx.how)}${prog ? '<br>' + prog : ''}</div>`);
      }
      return parts.join('') || '<div>You cannot get it in this version of the game.</div>';
    };
    // ---------- "What's missing": por feature, a partir do save ----------
    const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
    const ratio = (cur, need) => need > 0 ? Math.max(0, Math.min(1, cur / need)) : 0;
    const nm = (id) => BY[id]?.n || id.split(':').slice(1).join(':');
    const tryv = (f, d = null) => { try { return f(); } catch { return d; } };
    const priceHtml = (p) => Object.entries(p || {}).map(([c, v]) => { const have = S.currency[c]?.value ?? 0; return `${fmt(v)} ${curLink(c)}${have >= v ? ' ✓' : ''}`; }).join(' + ');
    const canPay = (p) => Object.entries(p || {}).every(([c, v]) => (S.currency[c]?.value ?? 0) >= v);
    const item = (id, how, pct = null, extra = '') => ({ id, name: nm(id), how, pct, extra });
    const group = (key, title, items, total, note = '') => ({ key, title, items, total, note });
    const statT = (k) => S.stat[k]?.total ?? 0;

    // unlock: como destrava + progresso numérico quando dá
    const unlockProg = (k) => {
      let best = null;
      for (const t of META.unlockTriggers?.[k] || []) {
        let m, cur = null, need = null, unit = '';
        if (t.source === 'globalLevel') { cur = S.meta.globalLevel; need = +t.detail.replace('GL ', ''); unit = ' GL'; }
        else if ((m = t.detail.match(/Horde maxZone total ([>=]+) (\d+)/))) { cur = statT('horde_maxZone'); need = +m[2] + (m[1] === '>' ? 1 : 0); unit = ' zone'; }
        else if ((m = t.detail.match(/Mining maxDepth0 >= (\d+)/))) { cur = statT('mining_maxDepth0'); need = +m[1]; unit = ' m'; }
        else if (t.source === 'hordeBattlePass') { cur = tryv(() => G['horde/battlePassCurrentLevel'], 0); need = +t.detail.replace(/\D+/g, ''); unit = ' battle pass'; }
        else if (t.source === 'hordeTower') { m = t.detail.match(/Torre (\w+) andar (\d+)/); if (m) { cur = S.horde.tower[m[1]]?.highest ?? 0; need = +m[2]; unit = ' floors'; } }
        else if (t.source === 'upgrade') { const [uk, , lv] = t.detail.split(' '); const u = S.upgrade.item[uk]; if (u) { cur = u.highestLevel; need = +lv; unit = ' levels'; } }
        if (need !== null && (!best || ratio(cur, need) > best.r)) best = { r: ratio(cur, need), html: bar(cur, need) + unit };
      }
      return best;
    };
    const unlockItem = (k) => { const p = unlockProg(k); const lib = secText('unl:' + k, 'What it unlocks'); return item('unl:' + k, (secText('unl:' + k, 'How it unlocks') || 'Nothing unlocks it in this version.') + (p ? '<br>' + p.html : ''), p ? p.r : null, lib ? `Libera: ${lib}` : ''); };
    const relicItem = (k) => { const eff = secText('relic:' + k, 'Effects'); return item('relic:' + k, secText('relic:' + k, 'Where it comes from') || 'Unknown source.', null, eff ? `Gives: ${eff}` : ''); };
    const noteItem = (k) => item('note:' + k, noteHow(k), null);

    // upgrades never bought de uma feature
    const upgradeGroups = (f) => {
      const types = { regular: 'Upgrades', building: 'Buildings', prestige: 'Prestige upgrades', premium: 'Premium upgrades', shape: 'Shape upgrades' };
      const out = [];
      for (const [t, title] of Object.entries(types)) {
        const all = Object.entries(S.upgrade.item).filter(([, u]) => u.feature === f && u.type === t);
        if (!all.length) continue;
        const miss = all.filter(([, u]) => !(u.highestLevel > 0 || u.level > 0 || u.bought > 0)).map(([k, u]) => {
          const req = tryv(() => u.requirement(u.level), true);
          const p = tryv(() => u.price(u.bought), {});
          if (req) return item('upg:' + k, `Available now. Level 1 cost: ${priceHtml(p) || '—'}${canPay(p) ? ' — <b class="up">you can buy it now</b>' : ''}`, canPay(p) ? 1 : 0.99);
          let prog = null;
          if (u.requirementStat && u.requirementValue !== null) {
            const cur = u.requirementStat === 'farm_seedBox' ? S.upgrade.item.farm_seedBox.highestLevel : u.requirementStat === 'custom_hordeBattlepass' ? tryv(() => G['horde/battlePassCurrentLevel'], 0) : statT(u.requirementStat);
            prog = { r: ratio(cur, u.requirementValue), html: bar(cur, u.requirementValue) };
          }
          return item('upg:' + k, (secText('upg:' + k, 'How it unlocks') || 'Bloqueado.') + (prog ? '<br>' + prog.html : ''), prog ? prog.r * 0.98 : 0);
        });
        out.push(group('upg-' + t, `${title} never bought`, miss, all.length, t === 'regular' || t === 'building' ? 'Requirements use your all-time record.' : ''));
      }
      return out;
    };
    const metaGroups = (f, notesF, relF, unlF) => {
      const notes = Object.entries(S.note).filter(([k, n]) => notesF(n.feature, k));
      const unl = Object.entries(S.unlock).filter(([k]) => k !== 'debugFeature' && unlF(BY['unl:' + k]?.f || 'meta', k));
      const rel = Object.entries(S.relic.item).filter(([k]) => relF(BY['relic:' + k]?.f || 'meta', k));
      return [
        group('unl', 'Unlocks', unl.filter(([, u]) => !u.see).map(([k]) => unlockItem(k)), unl.length),
        group('relic', 'Relics', rel.filter(([, r]) => !r.found).map(([k]) => relicItem(k)), rel.length),
        group('note', 'Notes', notes.filter(([, n]) => !n.found).map(([k]) => noteItem(k)), notes.length),
      ];
    };
    const MAIN = ['mining', 'village', 'horde', 'farm', 'gallery'];

    const builders = {
      mining: () => {
        const gs = [];
        const d0 = statT('mining_maxDepth0'), d1 = statT('mining_maxDepth1');
        const ores = Object.entries(S.mining.ingredient);
        gs.push(group('ore', 'Ores never found', ores.filter(([k]) => statT('mining_' + k) <= 0).map(([k, o]) => item('cur:mining_' + k, `Shows up from ${o.minDepth}  m in the Ore mine.<br>${bar(d0, o.minDepth)} record depth`, ratio(d0, o.minDepth))), ores.length));
        const RARE = [['granite', 50, 'a layer broken 1000 times or more', 0], ['salt', 70, 'a layer with exactly 1 kind of ore', 0], ['coal', 90, 'first break of the layer', 0], ['sulfur', 110, 'first break of the layer', 0], ['niter', 130, 'quebras da camada = 1, 10, 100…', 0], ['obsidian', 150, 'with no active enhancements', 0], ['deeprock', 275, 'depth digits add up to 14 or more', 0], ['limestone', 2, 'profundidade prima (Gas giant)', 1], ['moonshard', 20, 'down to the dweller depth (Gas giant)', 1], ['phosphorus', 150, 'a depth that is a multiple of 25 (Gas giant)', 1]];
        gs.push(group('rare', 'Rare earths never found', RARE.filter(([k]) => S.currency['mining_' + k] && statT('mining_' + k) <= 0).map(([k, d, how, sub]) => item('cur:mining_' + k, `${how}, from ${d} m.<br>${bar(sub ? d1 : d0, d)}  m record${sub ? ' in the Gas giant' : ''}`, ratio(sub ? d1 : d0, d))), RARE.filter(([k]) => S.currency['mining_' + k]).length));
        const gas = Object.entries(S.mining.gas);
        gs.push(group('gas', 'Gases never found', gas.filter(([k]) => statT('mining_' + k) <= 0).map(([k, d]) => item('cur:mining_' + k, `First break of each new Gas giant layer from ${d} m.<br>${bar(d1, d)}  m record in the Gas giant`, ratio(d1, d))), gas.length));
        const sm = Object.entries(S.mining.smeltery);
        const temp = tryv(() => G['mult/get']('miningSmelteryTemperature'), 0);
        gs.push(group('bar', 'Bars never smelted', sm.filter(([, v]) => statT(v.output) <= 0).map(([k, v]) => { const p = tryv(() => v.price(0), {}); return item('smelt:' + k, `Smeltery: ${priceHtml(p)}. Lowest temperature ${v.minTemperature}° (you have ${fmt(temp)}°).`, ratio(temp, v.minTemperature)); }), sm.length));
        const bc = Object.entries(S.mining.beacon);
        gs.push(group('beacon', 'Beacons you have none of', bc.filter(([, b]) => (tryv(() => G['mult/get'](b.ownedMult), 0) || 0) <= 0).map(([k]) => item('beacon:' + k, secText('beacon:' + k, 'What it is') + (secText('mult:' + S.mining.beacon[k].ownedMult, 'Affected by') ? '<br>Sources: ' + secText('mult:' + S.mining.beacon[k].ownedMult, 'Affected by') : ''))), bc.length));
        return gs;
      },
      village: () => {
        const gs = [];
        const housing = Object.entries(S.upgrade.item).filter(([, u]) => u.feature === 'village' && u.subtype === 'housing');
        gs.push(group('house', 'Housing under level 25 (GL)', housing.filter(([, u]) => u.level < 25).map(([k, u]) => item('upg:' + k, `Each level up to 25 is +1 GL (it counts this run's level; GL keeps the record of the total).<br>${bar(u.level, 25)}`, ratio(u.level, 25))), housing.length, `Workers GL now: ${S.meta.globalLevelParts.village_0 ?? 0} / 250.`));
        const cr = Object.entries(S.village.crafting);
        gs.push(group('recipe', 'Recipes not unlocked', cr.filter(([, c]) => !c.unlocked).map(([k]) => item('craft:' + k, secText('craft:' + k, 'Mentioned by') || 'Unlocked by a milestone of another recipe.')), cr.length));
        const ms = [];
        let msTot = 0;
        for (const [k, c] of cr) { for (const [n] of Object.entries(c.milestone || {})) { msTot++; if (c.crafted < +n) ms.push(item('craft:' + k, `Next milestone: ${fmt(+n)} crafts (+1 GL).<br>${bar(c.crafted, +n)}${c.unlocked ? '' : ' — recipe still locked'}`, ratio(c.crafted, +n))); } }
        gs.push(group('ms', 'Crafting milestones (+1 GL each)', ms, msTot, `Crafting GL now: ${S.meta.globalLevelParts.village_1 ?? 0} / ${msTot}.`));
        const of = Object.entries(S.village.offering);
        gs.push(group('offer', 'Offerings not unlocked', of.filter(([, o]) => !S.unlock[o.unlock]?.see).map(([k, o]) => item('offer:' + k, `Needs ${link('unl:' + o.unlock)}: ${secText('unl:' + o.unlock, 'How it unlocks')}`, unlockProg(o.unlock)?.r ?? null)), of.length));
        return gs;
      },
      horde: () => {
        const gs = [];
        const zt = statT('horde_maxZone');
        const it = Object.entries(S.horde.items);
        gs.push(group('equip', 'Equipment never found', it.filter(([, v]) => !v.found).map(([k, v]) => item('equip:' + k, v.unlock ? `Needs ${link('unl:' + v.unlock)}.${S.unlock[v.unlock]?.see ? ' (already unlocked: it drops in the Horde)' : ''}` : `Drops from zone ${v.findZone} (chance ${fmt(v.findChance * 100)}% per enemy).<br>${bar(zt, v.findZone)} record zone`, v.unlock ? (S.unlock[v.unlock]?.see ? 0.9 : 0) : ratio(zt, v.findZone))), it.length));
        const mreq = (k, l) => tryv(() => G['horde/masteryRequired'](k, l), null);
        gs.push(group('mastery', 'Mastery under level 5', it.filter(([, v]) => v.found && v.masteryLevel < 5).map(([k, v]) => { const need = mreq(k, v.masteryLevel); return item('equip:' + k, `Mastery ${v.masteryLevel}/5. It gains points while equipped in zone 75 or higher (bosses and rare loot).${need ? '<br>' + bar(v.masteryPoint, need) + ' points to the next level' : ''}`, (v.masteryLevel + (need ? ratio(v.masteryPoint, need) : 0)) / 5); }), it.filter(([, v]) => v.found).length, 'Mastery 1 keeps the item when you prestige; mastery 3 also keeps its level.'));
        const he = Object.entries(S.horde.heirloom);
        gs.push(group('heir', 'Heirlooms never found', he.filter(([, h]) => !(h.amount > 0)).map(([k, h]) => { const tw = Object.entries(S.horde.tower).find(([, t]) => (t.heirlooms || []).includes(k)); const z = Math.max(31, h.minZone || 0); return item('heir:' + k, tw ? `Only in towers: ${link('tower:' + tw[0])}.` : `Rare loot from zone ${z}.<br>${bar(zt, z)} record zone`, tw ? null : ratio(zt, z)); }), he.length));
        const tw = Object.entries(S.horde.tower);
        const twItems = [];
        for (const [k, t] of tw) {
          if (!S.unlock[t.unlock]?.see) { const p = unlockProg(t.unlock); twItems.push(item('tower:' + k, `Locked tower: ${secText('unl:' + t.unlock, 'How it unlocks')}${p ? '<br>' + p.html : ''}`, p ? p.r * 0.5 : 0)); continue; }
          const next = Object.keys(t.reward).map(Number).sort((a, b) => a - b).find(fl => fl > t.highest);
          if (next) twItems.push(item('tower:' + k, `Next reward at floor ${next}: ${secText('tower:' + k, 'Floor rewards').split('<br>').find(x => x.startsWith('Floor ' + next + ':'))?.replace(/^Floor \d+: /, '') || ''}<br>${bar(t.highest, next)} highest floor`, ratio(t.highest, next)));
        }
        gs.push(group('tower', 'Towers: next rewards', twItems, tw.length));
        const cl = Object.entries(S.horde.fighterClass);
        gs.push(group('class', 'Class quests left (battle pass)', cl.filter(([, c]) => !c.unlock || S.unlock[c.unlock]?.see).map(([k, c]) => { const left = ['stat', 'zone', 'level', 'boss'].map(q => [q, (c.quests[q]?.length || 0) - (c.questsCompleted[q] || 0)]); const tot = left.reduce((a, [q, n]) => a + n * (q === 'boss' ? 2 : 1), 0); const all = ['stat', 'zone', 'level', 'boss'].reduce((a, q) => a + (c.quests[q]?.length || 0) * (q === 'boss' ? 2 : 1), 0); return tot > 0 ? item('class:' + k, `Left: ${left.filter(([, n]) => n > 0).map(([q, n]) => `${n} ${q}`).join(', ')} (= ${tot} battle pass levels).`, ratio(all - tot, all)) : null; }).filter(Boolean), cl.length, `Battle pass now: ${tryv(() => G['horde/battlePassCurrentLevel'], 0)}.`));
        // Classes: areas, zones and final bosses
        const ar = Object.entries(S.horde.area || {});
        gs.push(group('area', 'Horde Classes: areas, zones and final bosses', ar.map(([k, a]) => {
          const all = Object.values(a.zones || {}); const zs = all.filter(z => z.type === 'regular' || z.type === 'boss'); const open = zs.filter(z => z.unlocked).length; const extra = all.filter(z => z.type !== 'regular' && z.type !== 'boss' && !z.unlocked).length; const bz = zs.find(z => z.reward); const beaten = bz ? !!S.unlock[bz.reward]?.use : false;
          if (a.unlock && !S.unlock[a.unlock]?.see) return item('area:' + k, `Locked: beat the final boss of the previous area.`, 0);
          if (open >= zs.length && beaten && !extra) return null;
          return item('area:' + k, `${open}/${zs.length} zones open${extra ? ` (+${extra} endless/digsite zones opened by monster teeth)` : ''}.${bz ? (beaten ? ' Final boss beaten.' : ` Final boss not beaten yet (it unlocks ${link('unl:' + bz.reward)} and drops a trinket).`) : ''}<br>${bar(open, zs.length)}`, ratio(open, zs.length) * (beaten ? 1 : 0.95));
        }).filter(Boolean), ar.length));
        // Equipment: sigils you will meet above your record zone
        const sg = Object.entries(S.horde.sigil || {}).filter(([, v]) => v.minZone !== null && isFinite(v.minZone ?? 0));
        gs.push(group('sigil', 'Sigils you have not reached yet (Equipment)', sg.filter(([, v]) => (v.minZone ?? 0) > zt).map(([k, v]) => item('sigil:' + k, `Enemies start rolling it at zone ${v.minZone}.<br>${bar(zt, v.minZone)} record zone`, ratio(zt, v.minZone))), sg.length, 'The game does not record which sigils you have seen; this lists the ones above your record zone.'));
        const tr = Object.entries(S.horde.trinket);
        gs.push(group('trinket', 'Trinkets never found', tr.filter(([, t]) => !(t.amount > 0)).map(([k]) => item('trinket:' + k, 'Drops from bosses in Horde Classes.')), tr.length));
        return gs;
      },
      farm: () => {
        const gs = [];
        const crops = Object.entries(S.farm.crop);
        gs.push(group('seed', 'Seeds not unlocked', crops.filter(([, c]) => !c.found).map(([k]) => { const paths = cropPath(k); return item('crop:' + k, paths.join(' <b>or</b> ') || 'Unknown source.'); }), crops.length));
        const glOf = (c) => { const l = Math.max(c.level, c.levelMax); return Math.min(l, Math.floor(l / 2) + 5, 25); };
        const reg = crops.filter(([, c]) => c.type !== 'special' && c.found);
        gs.push(group('cropgl', 'Crops under 25 GL', reg.filter(([, c]) => glOf(c) < 25).map(([k, c]) => item('crop:' + k, `This crop's GL ${glOf(c)}/25 (level ${Math.max(c.level, c.levelMax)}; 25 GL at level 40).<br>${bar(glOf(c), 25)}`, glOf(c) / 25)), reg.length, `Farm GL now: ${S.meta.globalLevelParts.farm_0 ?? 0}.`));
        { const ready = crops.filter(([, c]) => c.level >= 4 && c.level > c.levelMax); gs.push(Object.assign(group('prest', 'Ready to prestige above their record', ready.map(([k, c]) => item('crop:' + k, `Level ${c.level}, record ${c.levelMax}: prestiging now gives ×${fmt(Math.pow(1.04, c.level - c.levelMax), 3)} crop gain.`, 1)), crops.length, 'Something you can do now, not something missing. Remember to select the crop\'s cards first.'), { info: true })); }
        const fb = Object.entries(S.farm.building);
        gs.push(group('fbuild', 'Farm buildings you do not have', fb.filter(([, b]) => !(b.max > 0)).map(([k]) => item('fbuild:' + k, secText('fbuild:' + k, 'Mentioned by') || 'Unlocked by an upgrade.')), fb.length));
        const cons = Object.entries(S.consumable).filter(([k]) => k.startsWith('farm_'));
        gs.push(group('fert', 'Fertilizers not unlocked', cons.filter(([, c]) => !c.found).map(([k]) => item('cons:' + k, secText('cons:' + k, 'Mentioned by') || 'Unlocked by an upgrade.')), cons.length));
        return gs;
      },
      gallery: () => {
        const gs = [];
        const colors = S.gallery.color.filter(c => S.currency['gallery_' + c] && str2(c));
        gs.push(group('color', 'Colors never made', colors.filter(c => statT('gallery_' + c) <= 0).map(c => { const i = S.gallery.color.indexOf(c); const from = i < 1 ? 'beauty' : S.gallery.color[i - 1]; const p = tryv(() => G['gallery/conversionPrice'](c), {}); const fromHave = statT('gallery_' + from) > 0; return item('cur:gallery_' + c, `${fromHave ? 'Convert from ' : 'First make '}${curLink('gallery_' + from)}. Conversion cost: ${priceHtml(p)}.`, fromHave ? 0.8 : 0); }), colors.length, 'Each new color usually unlocks upgrades.'));
        const ideas = Object.entries(S.gallery.idea);
        gs.push(group('idea', 'Ideas not unlocked', ideas.filter(([, v]) => !v.owned).map(([k]) => item('idea:' + k, secText('idea:' + k, 'Mentioned by') || 'Unlocked by an upgrade.')), ideas.length));
        const sh = Object.entries(S.gallery.shape);
        gs.push(group('shape', 'Shapes not unlocked', sh.filter(([, v]) => !v.unlocked).map(([k]) => item('shape:' + k, secText('shape:' + k, 'Mentioned by') || 'Unlocked by an upgrade.')), sh.length));
        return gs;
      },
      cards: () => {
        const gs = [];
        for (const f of Object.keys(S.card.feature)) {
          const cs = Object.entries(S.card.card).filter(([, c]) => c.feature === f);
          gs.push(group('card-' + f, nm('feat:' + f), cs.filter(([, c]) => !(c.amount > 0)).map(([id, c]) => { const packs = Object.entries(S.card.pack).filter(([, p]) => p.content[id]); const open = packs.filter(([, p]) => !p.unlock || S.unlock[p.unlock]?.see); const best = Math.max(0, ...open.map(([, p]) => p.content[id] / p.cacheWeightTotal * p.amount)); return item('card:' + id, packs.length ? packs.map(([p, pk]) => `${link('pack:' + p)} ${(pk.content[id] / pk.cacheWeightTotal * 100).toFixed(1)}%/card${pk.unlock && !S.unlock[pk.unlock]?.see ? ' (pack bloqueado)' : ''}`).join(' · ') + (best ? `<br>~${fmt(1 / best, 1)} packs on average to find it` : '') : (secText('card:' + id, 'Where it comes from') || 'No source.'), best ? Math.min(1, best * 5) : 0); }), cs.length));
        }
        const cols = Object.entries(S.card.collection);
        gs.push(group('col', 'Unfinished collections', cols.filter(([, c]) => c.cacheCards < c.cards.length).map(([k, c]) => item('col:' + k, `${c.cacheCards}/${c.cards.length} cards. When complete: ${secText('col:' + k, 'Completion bonus') || '—'}<br>${bar(c.cacheCards, c.cards.length)}`, ratio(c.cacheCards, c.cards.length))), cols.length));
        if (S.unlock.cardShiny?.see) { const all = Object.values(S.card.card).filter(c => c.feature !== 'event' && c.feature !== 'gem'); gs.push(group('shiny', 'Cards without a shiny', Object.entries(S.card.card).filter(([, c]) => c.feature !== 'event' && c.feature !== 'gem' && c.amount > 0 && !c.foundShiny).map(([id]) => item('card:' + id, 'Open its pack (1.5% per card) or use the shiny pack (it always gives a new shiny).')), all.length)); }
        return gs;
      },
      meta: () => {
        const gs = [];
        const ach = Object.entries(S.achievement);
        gs.push(group('ach', 'Achievements: next level', ach.filter(([, a]) => a.cap === null || a.level < a.cap).map(([k, a]) => { const v = tryv(() => a.value(), 0), need = tryv(() => a.milestones(a.level), 0); const rw = achRewards(a, a.level + 1); return item('ach:' + k, `Level ${a.level}${a.cap ? '/' + a.cap : ''}.${rw.length ? ` The next level gives: ${rw.join(', ')}.` : ''}<br>${bar(v, need)}`, ratio(v, need)); }), ach.length, 'Each level makes gems grow faster.'));
        const books = Object.entries(S.school.book);
        gs.push(group('book', 'Books you do not have', books.filter(([, b]) => !b.owned).map(([k, b]) => { const part = S.meta.globalLevelParts[b.feature + '_' + b.subfeature] ?? 0; return item('book:' + k, `${nm('feat:' + b.feature)}: shows up at ${b.minGL} GL in that part.<br>${bar(part, b.minGL)}`, ratio(part, b.minGL)); }), books.length));
        const qs = [];
        let qTot = 0;
        for (const [g, gen] of Object.entries(S.general)) for (const [q, qu] of Object.entries(gen.quests)) {
          qTot++;
          if (qu.stage >= qu.stages.length) continue;
          const locked = (gen.unlock && !S.unlock[gen.unlock]?.see) || (qu.unlock && !S.unlock[qu.unlock]?.see);
          const raw = DATA_GBF[g]?.quests?.[q]?.stages?.[qu.stage];
          const tasks = qu.stages[qu.stage].tasks.map((t, i) => { const r = evalTask(t); return `${r.ok ? '✓' : '○'} ${esc(raw?.tasks?.[i] || t.name)} <span class="key">(now: ${typeof r.cur === 'boolean' ? (r.cur ? 'yes' : 'no') : fmt(r.cur)})</span>`; });
          qs.push(item('quest:' + g + '.' + q, locked ? `Bloqueada: exige ${link('unl:' + (qu.unlock || gen.unlock))}.` : `Stage ${qu.stage + 1}/${qu.stages.length}${raw?.isChallenge ? ' ⚔ (inside one run)' : ''}:<br>${tasks.join('<br>')}`, locked ? 0 : ratio(qu.stage, qu.stages.length)));
        }
        gs.push(group('quest', 'Unfinished questlines', qs, qTot));
        // Museum glyphs
        if (S.unlock.relicMuseum?.see) {
          const gst = tryv(() => G['relic/glyphStats'](), {}) || {};
          const gl = Object.entries(S.relic.glyph || {});
          gs.push(group('glyph', 'Glyphs below their cap', gl.filter(([k, g]) => !gst[k] || g.progress < gst[k].max).map(([k, g]) => { const st2 = gst[k]; const lvl = Math.floor(g.progress); return item('glyph:' + k, st2 ? `Level ${lvl}, cap ${st2.max} from the relics on your pedestals (speed ${fmt(st2.speed)}).<br>${bar(g.progress, st2.max)}` : `Level ${lvl}. No relic with this glyph is on a pedestal: ${secText('glyph:' + k, 'How to get it') || 'see the glyph page'}.`, st2 ? ratio(g.progress, st2.max) : 0); }), gl.length, 'A glyph levels up over time up to the highest value one pedestal gives it.'));
        }
        // Treasure: effects not on any of your treasures
        if (S.unlock.treasureFeature?.see) {
          const have = new Set(); (S.treasure.items || []).forEach(it => (it?.effect || []).forEach(n => n && have.add(n)));
          const ef = Object.entries(S.treasure.effect || {});
          gs.push(group('treasure', 'Treasure effects you do not have', ef.filter(([k]) => !have.has(k)).map(([k, t]) => { const lock = t.unlock && !S.unlock[t.unlock]?.see; return item('tre:' + k, `${t.type === 'prestige' ? 'Only on Prestigious treasures' : 'On Regular, Dual and Prestigious treasures'}, tier ${t.minTier}+.${lock ? ` Needs ${link('unl:' + t.unlock)} first.` : ''}`, lock ? 0 : 0.5); }), ef.length, `Slots in use: ${(S.treasure.items || []).filter(Boolean).length} of ${(S.treasure.items || []).length}.`));
        }
        // Cryo lab: next level of each subfeature
        if (S.unlock.cryolabFeature?.see) {
          const cr = [];
          for (const [f, c] of Object.entries(S.cryolab)) (c.data || []).forEach((d, sub) => { const need = tryv(() => G['cryolab/expNeeded'](c.level[sub]), 0); const eg = tryv(() => G['cryolab/expGain'](f, sub), 0); const days = eg ? Math.max(0, need - c.exp[sub]) / eg : null; cr.push(item('feat:' + f, `${esc(GB.en?.subfeature?.[f]?.[sub] || nm('feat:' + f))}: level ${c.level[sub]} → ${c.level[sub] + 1}${days !== null ? ` in ${time(days * 86400)} frozen` : ''}.<br>${bar(c.exp[sub], need)}`, ratio(c.exp[sub], need))); });
          gs.push(group('cryo', 'Cryo lab: next level of each subfeature', cr, cr.length, `Levels never end; the ${link('concept:cryolab')} page ranks them by Global level per day frozen.`));
        }
        // Themes
        const th = Object.entries(S.system.themes || {});
        gs.push(group('theme', 'Themes you do not own', th.filter(([, t]) => !t.owned).map(([k, t]) => { const n = GB.en?.theme?.[k]?.name || GB.en?.theme?.[k] || k; return item('theme:' + k, `${esc(typeof n === 'string' ? n : k)}: ${t.price !== null ? `${fmt(t.price)} ${curLink('gem_amethyst')}${(S.currency.gem_amethyst?.value ?? 0) >= t.price ? ' ✓' : ''} in Settings → Themes` : 'from an event shop (tokens)'}.`, t.price !== null ? ratio(S.currency.gem_amethyst?.value ?? 0, t.price) : 0); }), th.length));
        return gs.concat(metaGroups(null, (f) => !MAIN.includes(f), (f) => !MAIN.includes(f), (f) => !MAIN.includes(f)));
      },
    };
    // Goals: every achievement level and questline stage in one list, closest first
    builders.goals = () => {
      const out = [];
      for (const [k, a] of Object.entries(S.achievement)) {
        if (a.cap !== null && a.level >= a.cap) continue;
        const v = tryv(() => a.value(), 0), need = tryv(() => a.milestones(a.level), 0); const rw = achRewards(a, a.level + 1);
        out.push(item('ach:' + k, `<span class="tag">${esc(nm('feat:' + a.feature))}</span> Level ${a.level} → ${a.level + 1}${rw.length ? `, reward: ${rw.join(', ')}` : ''}.<br>${bar(v, need)}`, ratio(v, need)));
      }
      const qs = [];
      for (const [g, gen] of Object.entries(S.general)) for (const [q, qu] of Object.entries(gen.quests)) {
        if (qu.stage >= qu.stages.length) continue;
        if ((gen.unlock && !S.unlock[gen.unlock]?.see) || (qu.unlock && !S.unlock[qu.unlock]?.see)) continue;
        const raw = DATA_GBF[g]?.quests?.[q]?.stages?.[qu.stage];
        const rs = qu.stages[qu.stage].tasks.map((t, i) => ({ r: evalTask(t), t, txt: raw?.tasks?.[i] || t.name }));
        const part = rs.reduce((a, x) => a + (x.r.ok ? 1 : (typeof x.r.cur === 'number' && typeof x.t.value === 'number' && x.t.value > 0 && /^>/.test(x.t.operator || '') ? Math.min(0.99, x.r.cur / x.t.value) : 0)), 0) / Math.max(1, rs.length);
        qs.push(item('quest:' + g + '.' + q, `<span class="tag">${esc((raw?.features || []).map(f => nm('feat:' + f)).join(', ') || 'General')}</span> Stage ${qu.stage + 1}/${qu.stages.length}${raw?.isChallenge ? ' <b>⚔ needs a dedicated run</b> (all tasks inside one run)' : ''}:<br>${rs.map(x => `${x.r.ok ? '✓' : '○'} ${esc(x.txt)} <span class="key">(now: ${typeof x.r.cur === 'boolean' ? (x.r.cur ? 'yes' : 'no') : fmt(x.r.cur)})</span>`).join('<br>')}`, part));
      }
      return [group('goal-ach', 'Achievements: next level (all features)', out, Object.keys(S.achievement).length, 'Each achievement level also adds +1% gem generation. Most come for free while playing.'),
        group('goal-quest', 'Questlines: current stage (all generals)', qs, qs.length, 'Stages marked ⚔ need a run planned for them; the others fill up on the way.')];
    };
    const str2 = (c) => !!BY['cur:gallery_' + c] && !BY['cur:gallery_' + c].nui;
    const TABS = [['resumo', 'Summary'], ['mining', null], ['village', null], ['horde', null], ['farm', null], ['gallery', null], ['cards', null], ['goals', '🎯 Goals'], ['meta', 'Other']];
    const tabTitle = (k) => k === 'cards' ? nm('feat:card') : (TABS.find(t => t[0] === k)[1] || nm('feat:' + k));
    const buildTab = (k) => {
      const gs = builders[k]();
      if (MAIN.includes(k)) gs.unshift(...upgradeGroups(k), ...metaGroups(k, (f) => f === k, (f) => f === k, (f) => f === k));
      return gs.filter(g => g.total > 0);
    };
    const renderItems = (g) => {
      const items = g.items.slice().sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || natural(a.name, b.name));
      return items.map(it => `<article class="miss-item"><h4>${link(it.id)}${it.pct !== null && it.pct >= 0.9 ? ' <span class="tag near">close</span>' : ''}</h4><div>${it.how}</div>${it.extra ? `<div class="hint">${it.extra}</div>` : ''}</article>`).join('');
    };

    // ---------- 1.3: "Closest to getting" (com recurso real, ETA e impacto) e "Everything" ----------
    const gaRate = (c) => { try { const r = window.GooAssist?.rate?.(c); return r > 0 ? r : null; } catch { return null; } };
    const IMPACT = [
      [e => e.type === 'unlock' || /^(galleryIdea|galleryShape|villageCraft|farmSeed)$/.test(e.type), '🔓 new part of the game', 100],
      [e => /Cap$/.test(e.name), '📦 capacity', 0],
      [e => /Damage|Attack|Health|Toughness|PickaxeCraftingPower/.test(e.name), '⚔ power', 0],
      [e => /Speed|Grow|Time|Haste|Interval/.test(e.name), '⏩ speed', 0],
      [e => /Gain$|Experience|Chance$/.test(e.name), '📈 gain', 0],
    ];
    const upImpact = (u) => {
      let best = null;
      for (const e of u.effect || []) {
        const rule = IMPACT.find(r => r[0](e)); const label = rule ? rule[1] : '✨ other';
        let sc = rule ? rule[2] : 0, txt = label;
        if (e.type === 'mult') { const a = tryv(() => e.value(u.level), 1), b2 = tryv(() => e.value(u.level + 1), 1); if (a > 0 && b2 > 0 && b2 !== a) { sc += Math.abs(Math.log(b2 / a)) * 10; txt += ` ×${fmt(b2 / a, 3)}`; } }
        else if (e.type === 'base' || e.type === 'bonus') { const a = tryv(() => e.value(u.level), 0), b2 = tryv(() => e.value(u.level + 1), 0); if (b2 !== a) { sc += 1; txt += ` +${fmt(b2 - a, 3)}`; } }
        if (!best || sc > best.sc) best = { sc, txt };
      }
      return best || { sc: 0, txt: '✨ other' };
    };
    const KIND = { 'unl:': '🔓 unlock', 'relic:': '🏺 relic', 'note:': '📝 note', 'quest:': '📜 questline', 'ach:': '🏆 achievement', 'crop:': '🌱 crop', 'card:': '🃏 card', 'col:': '🃏 collection', 'book:': '📚 book', 'equip:': '⚔ equipment', 'heir:': '🍀 heirloom', 'tower:': '🏰 tower', 'craft:': '🔨 recipe', 'idea:': '💡 idea', 'shape:': '🔷 shape', 'cur:': '💰 currency', 'smelt:': '🔥 bar', 'beacon:': '🗼 beacon' };
    const kindChip = (id) => { const k = Object.keys(KIND).find(p => id.startsWith(p)); return k ? KIND[k] : ''; };
    function classify(it) {
      const out = { state: null, chip: kindChip(it.id), sc: 0, eta: null, why: '' };
      if (it.id.startsWith('upg:')) {
        const u = S.upgrade.item[it.id.slice(4)];
        if (u && !(u.cap !== null && u.cap !== undefined && u.bought >= u.cap)) {
          const req = tryv(() => u.requirement(u.bought), true);
          const price = tryv(() => u.price(u.bought), {}) || {};
          const imp = upImpact(u); out.chip = imp.txt; out.sc = imp.sc;
          if (req) {
            let eta = 0, over = null, noInc = null;
            for (const [c, v] of Object.entries(price)) {
              const cu = S.currency[c]; const have = cu?.value ?? 0;
              if (cu?.cap && v > cu.cap) over = c;
              if (have >= v) continue;
              const r = gaRate(c);
              if (!r) { noInc = c; eta = Infinity; } else eta = Math.max(eta, (v - have) / r);
            }
            if (canPay(price)) out.state = 'now';
            else if (over) { out.state = 'far'; out.why = `price above the ${curLink(over)} cap`; }
            else if (isFinite(eta)) { out.state = 'soon'; out.eta = eta; }
            else { out.state = 'far'; out.why = `no ${curLink(noInc)} income measured right now`; }
            out.price = priceHtml(price);
            return out;
          }
        }
      }
      if (it.pct !== null && it.pct >= 0.9 && it.pct < 1) out.state = 'close';
      else if (it.pct !== null && it.pct >= 0.5 && it.pct < 0.9) out.state = 'further';
      return out;
    }
    const closestHTML = (built) => {
      const seen = new Set(), rows = { now: [], soon: [], close: [], further: [], far: [] };
      for (const [k] of TABS) if (k !== 'resumo') for (const g of built[k]) if (!g.info) for (const it of g.items) {
        if (seen.has(it.id)) continue; seen.add(it.id);
        const c = classify(it); if (!c.state) continue;
        if (c.state === 'far' && !(it.pct >= 0.5)) continue;
        rows[c.state].push({ k, g, it, c });
      }
      rows.now.sort((a, b) => b.c.sc - a.c.sc);
      rows.soon.sort((a, b) => a.c.eta - b.c.eta);
      rows.close.sort((a, b) => b.it.pct - a.it.pct || b.c.sc - a.c.sc);
      rows.further.sort((a, b) => b.it.pct - a.it.pct);
      const art = ({ k, g, it, c }) => `<article class="miss-item"><h4>${link(it.id)}${c.chip ? ` <span class="chip-i">${esc(c.chip)}</span>` : ''}${c.state === 'now' ? ' <span class="chip-i now">buy now</span>' : c.state === 'soon' ? ` <span class="chip-i">in ${time(c.eta)}</span>` : c.why ? ` <span class="chip-i warn">${c.why}</span>` : ''} <span class="key">${esc(tabTitle(k))} · ${esc(g.title)}</span></h4>${c.price ? `<div>Next level: ${c.price}</div>` : `<div>${it.how}</div>`}${it.extra ? `<div class="hint">${it.extra}</div>` : ''}</article>`;
      const block = (title, list, n, hint, open = true) => list.length ? `<details class="mgroup"${open ? ' open' : ''}><summary><b>${title}</b> <span class="num">${list.length}</span></summary>${hint ? `<p class="hint">${hint}</p>` : ''}<div class="miss-list">${list.slice(0, n).map(art).join('')}</div></details>` : '';
      const html = block('Buy now', rows.now, 40, 'Requirement met and you have the resources. Sorted by impact (new part of the game first, then the biggest multiplier).')
        + block('Soon', rows.soon, 30, 'Requirement met; time until the resources arrive at the income measured right now (the helper core samples every 4 s, so a few seconds after loading).')
        + block('Close to the requirement (≥ 90%)', rows.close, 40, 'The requirement is almost met; check the cost in the entry.')
        + block('Further away (50–90%)', rows.further, 30, '', false)
        + block('Blocked by cap or with no income', rows.far, 30, 'Requirement met, but the price is above the cap or nothing produces that currency now.', false);
      return html ? `<h3 class="mh">Closest to getting</h3>${html}` : '';
    };
    const everythingHTML = (built) => {
      const rows = [];
      for (const [k] of TABS) if (k !== 'resumo' && k !== 'goals') for (const g of built[k]) {
        const have = g.total - g.items.length;
        rows.push({ k, g, done: !g.info && g.items.length === 0, r: g.info ? 2 : (g.total > 0 ? have / g.total : 0) });
      }
      rows.sort((a, b) => (a.done - b.done) || (b.r - a.r) || (a.g.items.length - b.g.items.length));
      const tr = ({ k, g, done }) => {
        const names = g.items.map(it => it.name);
        const tip = done ? 'Complete' : (g.info ? 'Ready: ' : 'Missing: ') + names.slice(0, 15).join(', ') + (names.length > 15 ? `… (+${names.length - 15})` : '');
        const list = done ? `<p class="hint">All ${g.total} done ✓</p>` : `<ul>${g.items.slice(0, 60).map(it => `<li>${link(it.id)} — ${it.how}</li>`).join('')}${g.items.length > 60 ? `<li class="hint">… and ${g.items.length - 60} more (open the ${esc(tabTitle(k))} tab)</li>` : ''}</ul>`;
        return `<tr class="${done ? 'done' : ''}"><td><a class="x" href="#missing" data-goto="${k}">${esc(tabTitle(k))}</a></td><td><details title="${esc(tip)}"><summary class="tt">${esc(g.title)}</summary>${list}</details></td><td class="num">${g.info ? g.items.length + ' ready' : done ? '✓' : g.items.length + ' of ' + g.total}</td><td>${g.info ? '' : bar(g.total - g.items.length, g.total)}</td></tr>`;
      };
      return `<h3 class="mh">Everything</h3><p class="hint">Closest to complete first; complete rows are struck through at the end. Click a category (or hover it) to see what is missing.</p><div class="tbl tudo"><table><thead><tr><th>Feature</th><th>Category</th><th>Missing</th><th>Progress</th></tr></thead><tbody>${rows.map(tr).join('')}</tbody></table></div>`;
    };
    const missingPage = (tab = 'resumo') => {
      if (!ok) return '<p>Calculators are not available.</p>';
      const saveInfo = info();
      if (!saveInfo) return `<div class="crumbs"><span class="tag">Tool</span></div><h2>What's missing</h2><div class="banner">Load your save in the left panel to see what is missing in each feature.</div>`;
      if (!TABS.some(t => t[0] === tab)) tab = 'resumo';
      const built = {}; for (const [k] of TABS) if (k !== 'resumo') built[k] = tryv(() => buildTab(k), []);
      const missCount = (k) => built[k].reduce((a, g) => a + (g.info ? 0 : g.items.length), 0);
      const tabs = TABS.map(([k]) => `<button type="button" role="tab" class="cat" aria-pressed="${k === tab}" data-tab="${k}">${esc(tabTitle(k))}${k !== 'resumo' ? ` (${missCount(k)})` : ''}</button>`).join('');
      let body;
      if (tab === 'resumo') body = closestHTML(built) + everythingHTML(built);
      else {
        body = built[tab].map(g => `<details class="mgroup"${g.items.length && g.items.length <= 25 ? ' open' : ''}><summary><b>${esc(g.title)}</b> ${g.info ? `<span class="num">${g.items.length} ready</span>` : `<span class="num">${g.items.length} of ${g.total} missing</span> ${bar(g.total - g.items.length, g.total)}`}</summary>${g.note ? `<p class="hint">${g.note}</p>` : ''}<div class="miss-list">${g.items.length ? renderItems(g) : '<p class="hint">Complete.</p>'}</div></details>`).join('');
      }
      return `<div class="crumbs"><span class="tag">Tool</span></div><h2>What's missing</h2>
        <p class="hint">${saveInfo.live ? 'From your live game' : 'From your save'} (GL ${saveInfo.gl}). Each item shows how to get it and your progress; the closest come first. Names as the game shows them.</p>
        <div class="tabs" role="tablist">${tabs}</div>
        <label class="fld miss-filter"><span>Filter</span><input class="ni" id="missq" type="search" placeholder="e.g. Farm #21, Golden rose, zone"></label>
        ${body}`;
    };

    // ---------- save loading ----------
    // O motor sobe uma vez por página: com o save guardado (igual ao jogo, sem tempo offline) ou como jogo novo.
    const KEY = 'gooboo-codex-save';
    const loadSave = (str) => {
      const t = str.trim();
      let f; try { f = JSON.parse(t[0] === '{' ? t : atob(t)); } catch { throw new Error('This text could not be read as a Gooboo save.'); }
      if (!f || !f.version || !f.timestamp) throw new Error('This does not look like a Gooboo save (version or timestamp missing).');
      try { localStorage.setItem(KEY, t); } catch { throw new Error('The browser blocked local storage, so the save cannot be loaded here.'); }
      location.reload();
    };
    const clearSave = () => { try { localStorage.removeItem(KEY); } catch {} location.reload(); };
    let bootError = null;
    const init = (gbf, meta) => {
      DATA_GBF = gbf || {}; META = meta || {};
      if (!ok) return;
      if (GB.live) return; // jogo ao vivo: lê a store do próprio jogo, sem save guardado
      let saved = null; try { saved = localStorage.getItem(KEY); } catch {}
      try {
        const f = GB.boot(saved);
        if (f) saveInfo = { gl: S.meta.globalLevel, ts: f.timestamp, version: f.version };
      } catch (e) {
        bootError = e.message; try { localStorage.removeItem(KEY); } catch {}
        try { GB.boot(null); } catch {}
      }
    };
    function info() { return GB && GB.live ? { gl: S.meta.globalLevel, live: true } : saveInfo; }

    // ---------- you have it / not yet (live, from your save) ----------
    // { ok: true | false | 'part', t: short tag, d: one line of detail } or null when "have it" means nothing for that kind of entry.
    // estado das coisas de evento (só chamado enquanto o evento roda)
    function statusEv(p, k){
      const yes = t => ({ ok: true, t }), no = t => ({ ok: false, t }), fx = n => fmt(n, 0), U = n => !n || !!S.unlock[n]?.use;
      switch (p) {
          case 'sditem': { const i = S.snowdown?.item?.[k]; if (!i) return null; return i.amount > 0 ? yes(`You have ${fx(i.amount)} (this event)`) : no('Not owned in this event'); }
          case 'rod': { const r = S.weatherChaos?.fishingRod?.[k]; if (!r) return null; return r.owned ? yes('Owned (this event)') : no('Not owned in this event'); }
          case 'bait': { const r = S.weatherChaos?.bait?.[k]; if (!r) return null; return r.owned > 0 ? yes(`You have ${fx(r.owned)} (this event)`) : no('None in this event'); }
          case 'fishloc': { const r = S.weatherChaos?.location?.[k]; if (!r) return null; return r.owned ? yes('Open (this event)') : no('Not open in this event'); }
          case 'fish': { const r = S.weatherChaos?.fish?.[k]; if (!r) return null; return r.catchRecord ? yes(`Caught (record size ${fx(r.catchRecord)}, this event)`) : no('Not caught in this event'); }
          case 'potion': { const r = S.nightHunt?.potion?.[k]; if (!r) return null; return r.level > 0 ? yes(`Recipe found (level ${r.level}, this event)`) : no('Recipe not found in this event'); }
          case 'bflower': { const f = S.bloom?.flower?.[k]; if (!f) return null; return U(f.unlock) ? yes('Unlocked') : no('Not unlocked yet'); }
      }
      return null;
    }
    function status(e){
      if (!ok || !S || !e) return null;
      const k = e.k, p = e.id.split(':')[0];
      const U = n => !n || !!S.unlock[n]?.use;
      const yes = (t, d) => ({ ok: true, t, d }), no = (t, d) => ({ ok: false, t, d }), part = (t, d) => ({ ok: 'part', t, d });
      const fx = n => fmt(n, 0);
      try {
        switch (p) {
          case 'unl': { const u = S.unlock[k]; if (!u) return null; return u.use ? yes('Unlocked') : no('Not unlocked yet'); }
          case 'sub': { const [f, sb] = String(k).split('.'); const F0 = S.system.features[f]; if (!F0) return null; const i = +sb; const un = i ? F0.subfeatures[i - 1] : null; if (un && !S.unlock[un]?.use) return no('Not unlocked yet'); return (F0.currentSubfeature ?? 0) === i ? yes('Unlocked · open now') : part('Unlocked · not open now', 'You pick it when you prestige this feature.'); }
          case 'feat': { const f = S.system.features[k]; if (!f) return null; return U(f.unlock) ? yes('Unlocked') : no('Not unlocked yet'); }
          case 'pack': { const pk = S.card.pack[k]; if (!pk) return null; return U(pk.unlock) ? yes('You can buy it') : no('Locked', 'See “How to get it” below for the unlock condition.'); }
          case 'card': { const c = S.card.card[k]; if (!c) return null; return c.amount > 0 ? yes(`You have it (${fx(c.amount)} cop${c.amount === 1 ? 'y' : 'ies'})`, c.foundShiny ? 'Shiny version found too.' : 'Shiny version not found yet.') : no("You don't have it yet"); }
          case 'col': { const c = S.card.collection[k]; if (!c) return null; const all = (c.cards || []).length, have = (c.cards || []).filter(id => S.card.card[id]?.amount > 0).length; return have >= all ? yes(`Complete (${all} of ${all} cards)`) : have ? part(`${have} of ${all} cards`) : no(`0 of ${all} cards`); }
          case 'relic': { const r = S.relic.item[k]; if (!r) return null; return r.found ? yes('You have it') : no("You don't have it yet"); }
          case 'note': { const n = S.note[k]; if (!n) return null; return n.found ? yes('Found') : no('Not found yet'); }
          case 'book': { const b = S.school.book[k]; if (!b) return null; return b.owned ? yes('Read') : no('Not read yet'); }
          case 'idea': { const i = S.gallery.idea[k]; if (!i) return null; return i.owned ? yes(`You have it (level ${i.level})`) : no('Not unlocked yet'); }
          case 'shape': { const sh = S.gallery.shape[k]; if (!sh) return null; return sh.unlocked ? yes('Unlocked') : no('Not unlocked yet'); }
          case 'crop': { const c = S.farm.crop[k]; if (!c) return null; return c.found ? yes(`Seed unlocked (level ${c.level}, best ${c.levelMax})`) : no('Seed not unlocked yet'); }
          case 'fbuild': { const b = S.farm.building[k]; if (!b) return null; return b.max > 0 ? yes(`You have ${fx(b.max)}${b.maxPremium ? ` (${fx(b.maxPremium)} premium)` : ''}`) : no("You don't have any yet"); }
          case 'gene': { const g = S.farm.gene[k]; if (!g) return null; return U(g.unlockNeeded) ? yes('Unlocked') : no('Not unlocked yet'); }
          case 'cons': { const c = S.consumable[k]; if (!c) return null; return c.found ? yes(`Unlocked (${fx(c.amount)} in stock)`) : no('Not unlocked yet'); }
          case 'equip': { const it = S.horde.items[k]; if (!it) return null; return it.found ? yes(`Found (mastery ${it.masteryLevel})`) : no('Not found yet'); }
          case 'trinket': { const t = S.horde.trinket[k]; if (!t) return null; return t.amount > 0 ? yes(`You have it (${fx(t.amount)})`) : no("You don't have it yet"); }
          case 'heir': { const h = S.horde.heirloom[k]; if (!h) return null; return h.amount > 0 ? yes(`Found ${fx(h.amount)}`) : no('Not found yet'); }
          case 'class': { const c = S.horde.fighterClass[k]; if (!c) return null; return U(c.unlock) ? yes(`Unlocked (best level ${c.highestLevel ?? 0})`) : no('Not unlocked yet'); }
          case 'tower': { const t = S.horde.tower[k]; if (!t) return null; return U(t.unlock) ? yes(`Unlocked (best floor ${t.highest ?? 0})`) : no('Not unlocked yet'); }
          case 'area': { const a = S.horde.area[k]; if (!a) return null; return U(a.unlock) ? yes('Unlocked') : no('Not unlocked yet'); }
          case 'craft': { const r = S.village.crafting[k]; if (!r) return null; return r.unlocked ? yes(`Unlocked (crafted ${fx(r.crafted)})`) : no('Not unlocked yet'); }
          case 'offer': { const o = S.village.offering[k]; if (!o) return null; return U(o.unlock) ? yes('Unlocked') : no('Not unlocked yet'); }
          case 'subject': { const sj = S.school.subject[k]; if (!sj) return null; return U(sj.unlock) ? yes(`Unlocked (grade ${sj.grade})`) : no('Not unlocked yet'); }
          case 'ach': { const a = S.achievement[k]; if (!a) return null; const cap = a.cap ?? null; return cap !== null && a.level >= cap ? yes(`Complete (level ${a.level} of ${cap})`) : a.level > 0 ? part(`Level ${a.level}${cap !== null ? ` of ${cap}` : ''}`) : no('Not started (level 0)'); }
          case 'quest': { const [g, q] = k.split('.'); const Q = S.general[g]?.quests?.[q]; if (!Q) return null; const n = (Q.stages || []).length; return Q.stage >= n ? yes(`Complete (${n} of ${n} steps)`) : Q.stage > 0 ? part(`Step ${Q.stage + 1} of ${n}`) : no(`Not started (${n} steps)`); }
          case 'upg': { const u = S.upgrade.item[k]; if (!u) return null; const cap = u.cap ?? null; if (cap !== null && u.level >= cap) return yes(`Maxed (level ${u.level})`); if (u.level > 0) return yes(`Level ${u.level}${cap !== null ? ` of ${cap}` : ''}`, u.persistent ? 'Kept when you prestige.' : ''); if ((u.highestLevel || 0) > 0) return part('Not bought this run', `Your best was level ${u.highestLevel}. ${u.persistent ? 'Kept when you prestige.' : 'It resets when you prestige.'}`); return no('Never bought'); }
          // 1.17.0: coisas de evento (estado da edição atual do evento; zera quando o evento acaba)
          // 1.17.1: fora do evento o estado tem só os valores iniciais (vara básica, Daisy…): sem selo enganoso
          case 'sditem': case 'rod': case 'bait': case 'fishloc': case 'fish': case 'potion': case 'bflower': {
            const EV = { sditem: 'snowdown', rod: 'weatherChaos', bait: 'weatherChaos', fishloc: 'weatherChaos', fish: 'weatherChaos', potion: 'nightHunt', bflower: 'bloom' }[p];
            let cur = null; try { cur = G['event/currentEvent']; } catch (_) {}
            if (cur !== EV) return null;
            return statusEv(p, k); }
          case 'cur': { const c = S.currency[k]; if (!c) return null; const t = S.stat[k]?.total ?? 0; return t > 0 || c.value > 0 ? yes(`You have ${fmt(c.value)}`, t > 0 ? `${fmt(t)} gained in total.` : '') : no('Never gained yet'); }
          default: return null;
        }
      } catch (err) { return null; }
    }
    // farm rare drops: is your base Rare drop chance above the crop's (negative) base chance?
    function dropCheck(e){
      if (!ok || !S || !e || !/^(cur|cons):farm_/.test(e.id)) return '';
      const crops = Object.entries(S.farm.crop).map(([n, c]) => [n, c, (c.rareDrop || []).find(r => r.name === e.k)]).filter(x => x[2]);
      if (!crops.length) return '';
      const base = S.mult.items.farmRareDropChance?.baseCache ?? 0;
      const rows = crops.sort((a, b) => b[2].chance - a[2].chance).map(([n, c, r]) => `${link('crop:' + n)} (base chance ${fmt(r.chance)}): ${!c.found ? `✗ you don't have this seed yet. ${secText('crop:' + n, 'How to get it') || ''}` : base + r.chance > 0 ? '✓ drops it' : `✗ your base Rare drop chance needs ${fmt(-r.chance - base)} more`}`);
      return `<div class="banner own">🌱 Your base Rare drop chance is <b>${fmt(base)}</b> (genes and cards on a crop add to it). A crop drops it only if this plus the crop's base chance is above 0, and only if you have the seed.<br>${rows.join('<br>')}</div>`;
    }

    // ---------- Progress log (1.10): de onde veio cada ponto de Global level ----------
    const historyPage = () => {
      const H = env.HIST;
      const head = `<div class="crumbs"><span class="tag">Tool</span></div><h2>Progress log</h2>`;
      if (!H || !ok) return head + '<div class="banner">The progress log needs the live game.</div>';
      { let w = {}; try { w = H.status ? H.status() : {}; } catch (err) { /* ignore */ }
        if (w.dup) return head + '<div class="banner own">⚠ <b>This tab is not saving.</b> Another Gooboo tab is open, and the game only saves in the first one. The game (and the helpers) keep running here, but nothing done in this tab is ever saved. Close one of the tabs. The Codex does not record anything from this tab.</div>'; }
      const ev = H.events().slice().reverse();
      let hs = {}; try { hs = H.status ? H.status() : {}; } catch (err) { /* ignore */ }
      const tolS = 120000;
      const unsaved = e => !e.saved && !e.gone && !e.mark && hs.lastSave && hs.savePid === hs.pid && e.t > hs.lastSave + 1000 && Date.now() - e.t > tolS;
      const glName = p => esc(GB.en?.globalLevel?.[p] || p);
      const D = (t, o) => new Date(t).toLocaleString('en-GB', o);
      const hm = t => D(t, { hour: '2-digit', minute: '2-digit' });
      const day = t => D(t, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      const featOf = k => k.replace(/_prestigeCount$/, '');
      const nm = (id, k) => BY[id] ? link(id) : esc(k);
      // 1.16.1: cada linha leva o ícone do jogo do verbete citado
      const ICON_OF = { depth: () => 'feat:mining', zone: () => 'feat:horde', beauty: () => 'cur:gallery_beauty', crop: id => 'crop:' + id, house: id => 'upg:' + id, mile: id => 'craft:' + id, bp: id => 'class:' + id.split('.')[0], ach: id => 'ach:' + id, pres: id => 'feat:' + featOf(id), relic: id => 'relic:' + id, note: id => 'note:' + id, card: id => 'card:' + id, shiny: id => 'card:' + id, book: id => 'book:' + id, unl: id => 'unl:' + id, equip: id => 'equip:' + id, mast: id => 'equip:' + id, heir: id => 'heir:' + id, trink: id => 'trinket:' + id, tower: id => 'tower:' + id, idea: id => 'idea:' + id, shape: id => 'shape:' + id, seed: id => 'crop:' + id, fbuild: id => 'fbuild:' + id, cons: id => 'cons:' + id, craft: id => 'craft:' + id, glyph: id => 'glyph:' + id, cryo: id => 'feat:' + id.split('.')[0] };
      const itIcon = it => { const f = ICON_OF[it.k]; let h = ''; try { h = f ? iconHTML(BY[f(it.id)]) : ''; } catch (err) { /* ignore */ } return h ? h + ' ' : ''; };
      const cause0 = it => {
        const ab = it.a !== undefined ? ` <span class="num">${fmt(it.a, 0)} → ${fmt(it.b, 0)}</span>` : '';
        switch (it.k) {
          case 'depth': return `Record depth in ${link('feat:mining', it.id.endsWith('1') ? 'Mining (2nd mine)' : 'Mining')}${ab}`;
          case 'zone': return `Highest ${link('feat:horde', 'Horde')} zone${ab}`;
          case 'beauty': return `${link('cur:gallery_beauty', 'Beauty')} record (log₄)${ab}`;
          case 'crop': return `${nm('crop:' + it.id, it.id)} level${ab}${it.g > 0 ? ` <b>(+${it.g} GL)</b>` : ''}`;
          case 'house': return `${nm('upg:' + it.id, it.id)} level${ab}`;
          case 'mile': return `${nm('craft:' + it.id, it.id)} crafting milestones${ab}`;
          case 'bp': { const [c, q] = it.id.split('.'); return `${nm('class:' + c, c)} quest <i>${esc(q)}</i> completed${ab}`; }
          case 'ach': { const a = S.achievement[it.id]; const rw = []; if (a) for (let L = it.a + 1; L <= it.b; L++) rw.push(...achRewards(a, L)); return `Achievement ${nm('ach:' + it.id, it.id)} level${ab}${rw.length ? ` — <b>${rw.join(', ')}</b>` : ''}`; }
          case 'pres': return `${nm('feat:' + featOf(it.id), featOf(it.id))} prestige #${fmt(it.b, 0)}`;
          case 'relic': return `New relic: ${nm('relic:' + it.id, it.id)}`;
          case 'note': return `New note: ${nm('note:' + it.id, it.id)}`;
          case 'card': return `New card: ${nm('card:' + it.id, it.id)}`;
          case 'shiny': return `Shiny card: ${nm('card:' + it.id, it.id)}`;
          case 'book': return `New book: ${nm('book:' + it.id, it.id)}`;
          case 'unl': return `Unlocked: ${nm('unl:' + it.id, it.id)}`;
          case 'equip': return `New equipment: ${nm('equip:' + it.id, it.id)}`;
          case 'mast': return `${nm('equip:' + it.id, it.id)} mastery${ab}`;
          case 'heir': return `New heirloom: ${nm('heir:' + it.id, it.id)}`;
          case 'trink': return `New trinket: ${nm('trinket:' + it.id, it.id)}`;
          case 'tower': return `${nm('tower:' + it.id, it.id)} highest floor${ab}`;
          case 'idea': return `New idea: ${nm('idea:' + it.id, it.id)}`;
          case 'shape': return `New shape: ${nm('shape:' + it.id, it.id)}`;
          case 'seed': return `New seed: ${nm('crop:' + it.id, it.id)}`;
          case 'fbuild': return `New farm building: ${nm('fbuild:' + it.id, it.id)}`;
          case 'cons': return `Unlocked: ${nm('cons:' + it.id, it.id)}`;
          case 'craft': return `New recipe: ${nm('craft:' + it.id, it.id)}`;
          case 'glyph': return `Glyph ${nm('glyph:' + it.id, it.id)} level${ab}`;
          case 'cryo': { const [f, i] = it.id.split('.'); return `${link('concept:cryolab', 'Cryo lab')} ${GB.en?.subfeature?.[f]?.[i] ? esc(GB.en.subfeature[f][i]) : nm('feat:' + f, f)} level${ab}`; }
          default: return esc(it.k + ' ' + it.id);
        }
      };
      const cause = it => itIcon(it) + cause0(it);
      // somas por janela de tempo
      const now = Date.now();
      const win = ms => { const o = {}; let tot = 0; for (const e of ev) if (e.t >= now - ms && !e.gone && !e.mark && !unsaved(e)) for (const [p, [a, b]] of Object.entries(e.parts)) { o[p] = (o[p] || 0) + (b - a); tot += b - a; } return { o, tot }; };
      // 1.16.1: além do GL, o que entrou de itens na janela (achievements, relics, cards, equipamentos…)
      const KIND_N = { ach: ['achievement level', 'achievement levels'], relic: ['relic', 'relics'], note: ['note', 'notes'], card: ['card', 'cards'], shiny: ['shiny card', 'shiny cards'], book: ['book', 'books'], unl: ['unlock', 'unlocks'], pres: ['prestige', 'prestiges'], equip: ['equipment', 'equipment'], mast: ['mastery level', 'mastery levels'], heir: ['heirloom', 'heirlooms'], trink: ['trinket', 'trinkets'], tower: ['tower floor', 'tower floors'], idea: ['idea', 'ideas'], shape: ['shape', 'shapes'], seed: ['seed', 'seeds'], fbuild: ['farm building', 'farm buildings'], cons: ['consumable', 'consumables'], craft: ['recipe', 'recipes'], glyph: ['glyph level', 'glyph levels'], cryo: ['Cryo lab level', 'Cryo lab levels'] };
      const winItems = ms => { const c = {}; for (const e of ev) if (e.t >= now - ms && !e.gone && !e.mark && !unsaved(e)) for (const it of e.items || []) if (KIND_N[it.k]) c[it.k] = (c[it.k] || 0) + (it.a !== undefined && it.b !== undefined && it.k !== 'pres' ? Math.max(1, it.b - it.a) : 1); return Object.entries(c).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${n} ${KIND_N[k][n === 1 ? 0 : 1]}`); };
      const kpi = (lbl, ms) => { const w = win(ms); const top = Object.entries(w.o).sort((x, y) => y[1] - x[1]).map(([p, n]) => `${glName(p)} +${n}`).join(', '); const its = winItems(ms); return `<div><small>${lbl}</small><b>+${w.tot} GL</b><span>${top || (its.length ? 'no Global level' : 'nothing yet')}</span>${its.length ? `<span class="hist-items">Also: ${its.join(', ')}</span>` : ''}</div>`; };
      const since = H.since();
      let body = '';
      if (hs.summarySince && Date.now() - hs.summarySince > tolS) body += `<div class="banner own">⚠ <b>The game is not saving.</b> The offline summary has been open since ${hm(hs.summarySince)}; the game does not save on that screen, even while the helpers play. Close it.</div>`;
      if (hs.lastSave && hs.savePid === hs.pid) body += `<p class="hint">Last game save: ${esc(day(hs.lastSave) + ' ' + hm(hs.lastSave))}. Entries newer than that are marked "not saved" after 2 minutes and do not count in the totals until the game saves.</p>`;
      if (!ev.length) body = `<div class="banner">Nothing recorded yet. The Codex checks your game every 20 seconds (also with the panel closed and the game minimized) and lists here every change: each Global level point with what caused it, plus new achievements, relics, notes, cards, books, unlocks, prestiges and items (equipment and mastery, heirlooms, trinkets, tower floors, ideas, shapes, seeds, farm buildings, fertilizers, recipes, glyph and Cryo lab levels).</div>`;
      let lastDay = '';
      for (const e of ev.slice(0, 300)) {
        const dd = day(e.t); if (dd !== lastDay) { body += `<h3 class="mh">${esc(dd)}</h3>`; lastDay = dd; }
        const gl = e.gl[1] - e.gl[0];
        const span = `${esc(day(e.t0) === dd ? hm(e.t0) : day(e.t0) + ' ' + hm(e.t0))} – ${hm(e.t)}`;
        if (e.mark === 'older') { body += `<div class="hist-ev hist-mark"><div class="hist-h"><span class="num">${hm(e.t)}</span> <b>An older save was loaded</b> (saved around ${esc(day(e.t0) === dd ? hm(e.t0) : day(e.t0) + ' ' + hm(e.t0))}, GL ${e.gl[0]} → ${e.gl[1]}).</div><p class="hint">Entries recorded after that save are struck through below: they belong to the timeline you left and no longer count in the totals.</p></div>`; continue; }
        const src = e.src || (e.away ? 'closed' : null);
        const when = src === 'closed' ? `${span} <span class="tag">while the game was closed</span>` : src === 'elsewhere' ? `${span} <span class="tag">save from elsewhere loaded</span>` : src === 'load' ? `${span} <span class="tag">save loaded</span>` : hm(e.t);
        const byPart = {}; const other = [];
        for (const it of e.items) (it.p && e.parts[it.p] ? (byPart[it.p] = byPart[it.p] || []) : other).push(it);
        const partsHTML = Object.entries(e.parts).map(([p, [a, b]]) => `<li><b>${glName(p)}</b> <span class="num">${a} → ${b}</span> <b class="up">+${b - a} GL</b>${(byPart[p] || []).length ? `<ul>${byPart[p].slice(0, 30).map(it => `<li>${cause(it)}</li>`).join('')}</ul>` : ''}</li>`).join('');
        const otherHTML = other.length ? `<li class="hint">Also:<ul>${other.slice(0, 40).map(it => `<li>${cause(it)}</li>`).join('')}${other.length > 40 ? `<li class="hint">… and ${other.length - 40} more</li>` : ''}</ul></li>` : '';
        const un = unsaved(e);
        body += `<div class="hist-ev${e.gone ? ' hist-gone' : un ? ' hist-un' : ''}"${e.gone ? ' title="From a timeline you left (an older save was loaded)"' : ''}><div class="hist-h">${e.gone ? '<span class="tag">timeline you left</span> ' : un ? '<span class="tag" title="The game has not saved since this happened. If the game closes now, it is lost.">⚠ not saved</span> ' : ''}${e.summary && !e.saved ? '<span class="tag" title="Recorded while the offline summary was open: the game does not save on that screen">offline summary open</span> ' : ''}<span class="num">${when}</span>${gl ? ` <b>GL ${e.gl[0]} → ${e.gl[1]}</b> <b class="up">+${gl}</b>` : ''}</div><ul>${partsHTML}${otherHTML}</ul></div>`;
      }
      return head + `<p class="hint">What changed in your game and why your Global level went up, newest first. Recording for this save started ${since ? esc(day(since) + ' ' + hm(since)) : 'now'}: the game keeps no history of its own, so nothing before that can be shown. Each save has its own log${H.others && H.others() ? ` (logs of ${H.others()} other save${H.others() > 1 ? 's' : ''} are kept and come back when you load that save)` : ''}. The Codex only reads your game.</p>
        <div class="kpis"><div><small>Global level now</small><b>${S.meta.globalLevel}</b></div>${kpi('Last 24 hours', 864e5)}${kpi('Last 7 days', 6048e5)}${kpi('Last 30 days', 2592e6)}</div>
        ${body}${ev.length ? '<p style="margin-top:16px"><button type="button" class="btn ghost" id="histClear">Clear this save&#39;s log</button></p>' : ''}`;
    };
    // upgrade kept at prestige: true (kept now), false (an achievement can keep it, not yet), null (no achievement keeps it)
    const keptState = (e) => { if (!ok || !e || !e.id.startsWith('upg:')) return null; const u = S.upgrade.item[e.k]; if (!u) return null; if (u.persistent) return true; return (keepIndex()[e.k] || []).length ? false : null; };
    const topBanner = (e) => !(ok && e) ? '' : (e.id.startsWith('upg:') ? tryv(() => keepCalc(e.k), '') : '') + (/^(upg|relic):/.test(e.id) ? tryv(() => keepGiverBanner(e), '') : '');
    // 1.16.0: the icon the game draws for this entry, read live from the store (an icon changed by a game update shows
    // up without a new Codex); null → the app uses the icon saved in the data (e.ic)
    const ICON_SRC = { cur: k => S.currency[k], cons: k => S.consumable[k], crop: k => S.farm.crop[k], gene: k => S.farm.gene[k], fbuild: k => S.farm.building[k],
      idea: k => S.gallery.idea[k], shape: k => S.gallery.shape[k], area: k => S.horde.area[k], class: k => S.horde.fighterClass[k], heir: k => S.horde.heirloom[k],
      equip: k => S.horde.items[k], sigil: k => S.horde.sigil[k], trinket: k => S.horde.trinket[k], glyph: k => S.relic.glyph[k], relic: k => S.relic.item[k],
      tre: k => S.treasure.effect[k], craft: k => S.village.crafting[k], policy: k => S.village.policy[k], feat: k => S.system.features[k], upg: k => S.upgrade.item[k],
      sditem: k => S.snowdown?.item?.[k], bflower: k => S.bloom?.flower?.[k], bgene: k => S.bloom?.gene?.[k], candle: k => S.cinders?.candle?.[k], sfbuild: k => S.summerFestival?.building?.[k],
      sftile: k => S.summerFestival?.cellType?.[k], fish: k => S.weatherChaos?.fish?.[k], rod: k => S.weatherChaos?.fishingRod?.[k], bait: k => S.weatherChaos?.bait?.[k], weather: k => S.weatherChaos?.weather?.[k],
      offer: k => S.currency['village_' + k], enh: k => S.currency['mining_' + k], smelt: k => S.currency[S.mining.smeltery[k]?.output] };
    const icon = (e) => {
      if (!ok || !e) return null;
      const i = e.id.indexOf(':'), p = e.id.slice(0, i), k = e.id.slice(i + 1);
      if (p === 'card') { const c = S.card.card[k]; return c && c.icons?.length ? { card: c.icons.map(x => [x.icon, x.x, x.y, x.size || 1, x.rotate || 0]), c: c.color } : null; }
      if (p === 'beacon') { const b = S.mining.beacon[k]; return b ? { i: 'mdi-spotlight', c: b.color } : null; }
      const o = ICON_SRC[p] && tryv(() => ICON_SRC[p](k)); return o && typeof o.icon === 'string' ? { i: o.icon, c: o.color || null } : null;
    };
    return { ok, status, dropCheck, topBanner, keptState, icon, missingPage, historyPage, forEntry, bindEntry, loadSave, clearSave, init, info, error: () => bootError, fmt, time };
  })();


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


  // ─── jogo ─────────────────────────────────────────────────────────────────
  const vm = () => document.querySelector('#app')?.__vue__ || null;
  const liveGB = () => {
    const v = vm(); const store = v?.$store;
    if (!store?.state?.meta) return null;
    const en = v.$vuetify?.lang?.locales?.en || {};
    return { store, en, live: true };
  };
  const gameDark = () => !!document.querySelector('.v-application.theme--dark');

  // ─── dados (GitHub → cache no IndexedDB) ──────────────────────────────────
  const idb = (mode, fn) => new Promise((res, rej) => {
    const rq = indexedDB.open('gooboo-codex', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
    rq.onerror = () => rej(rq.error);
    rq.onsuccess = () => { const tx = rq.result.transaction('kv', mode); const r = fn(tx.objectStore('kv')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); };
  });
  const cacheGet = k => idb('readonly', s => s.get(k)).catch(() => null);
  const cachePut = (k, v) => idb('readwrite', s => s.put(v, k)).catch(() => null);
  let dataPromise = null;
  function loadData() {
    if (dataPromise) return dataPromise;
    dataPromise = (async () => {
      const cached = await cacheGet('data');
      if (cached && cached.hash === DATA_HASH) return cached;
      let lastErr = null;
      for (const url of DATA_URLS) {
        try {
          const r = await fetch(url + '?h=' + DATA_HASH, { cache: 'no-cache' });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const d = await r.json();
          if (!d || !Array.isArray(d.glossary)) throw new Error('invalid file');
          if (d.hash !== DATA_HASH) console.warn('[Codex] dados com hash diferente do script', d.hash, DATA_HASH);
          await cachePut('data', d);
          return d;
        } catch (e) { lastErr = e; }
      }
      if (cached) { console.warn('[Codex] usando dados em cache antigos:', lastErr); return cached; }
      throw new Error('Could not download the Codex data (' + (lastErr?.message || 'error') + ').');
    })();
    dataPromise.catch(() => { dataPromise = null; });
    return dataPromise;
  }

  // ─── ícones do jogo (1.16.0) ───────────────────────────────────────────────
  // O jogo desenha os ícones com a fonte Material Design Icons (classes .mdi-x::before { content }). Lê o caractere de
  // cada ícone da própria folha de estilo do jogo (sem lista fixa: ícone novo numa versão nova do jogo funciona sozinho).
  // A @font-face do documento vale dentro do Shadow DOM; a janela separada recebe uma cópia dela.
  let MDI = null, MDI_FACE = '', MDI_TRY = 0, MDI_PART = {};
  function mdiMap() {
    if (MDI) return MDI;
    if (Date.now() - MDI_TRY < 3000) return MDI_PART; // folha ainda incompleta: no máximo uma varredura a cada 3 s
    MDI_TRY = Date.now();
    const map = {};
    for (const sh of document.styleSheets) {
      let rules; try { rules = sh.cssRules; } catch (e) { continue; }
      for (const r of rules || []) {
        if (r.type === 5 && /Material Design Icons/.test(r.cssText)) { const base = sh.href || location.href; MDI_FACE = r.cssText.replace(/url\((["']?)([^"')]+)\1\)/g, (m, q, u) => { try { return `url(${q}${new URL(u, base).href}${q})`; } catch (_) { return m; } }); continue; }
        const sel = r.selectorText; if (!sel || sel.indexOf('.mdi-') < 0 || !r.style) continue;
        let c = r.style.content; if (!c || c === 'none') continue;
        c = c.replace(/^["']|["']$/g, '');
        const esc = c.match(/^\\([0-9a-f]+)\s?$/i); if (esc) c = String.fromCodePoint(parseInt(esc[1], 16));
        for (const one of sel.split(',')) { const m = one.trim().match(/^\.(mdi-[a-z0-9-]+)::?before$/); if (m) map[m[1]] = c; }
      }
    }
    if (Object.keys(map).length > 100) MDI = map; // folha ainda não carregada: tenta de novo depois
    MDI_PART = map;
    return map;
  }
  const iconChar = name => (mdiMap()[name] || null);
  const breakpoint = () => vm()?.$vuetify?.breakpoint?.name || 'xl';
  // A @font-face copiada sozinha fica "loading" para sempre numa janela aberta com document.write (visto no Chromium);
  // então a fonte entra pelos bytes: baixa o mesmo arquivo do jogo (mesma origem, já em cache) e cria o FontFace na janela.
  let MDI_BUF = null;
  async function iconFaceInto(doc) {
    mdiMap(); if (!MDI_FACE || doc.getElementById('gcodex-mdi') || doc.__gcxMdiLoading) return;
    doc.__gcxMdiLoading = true;
    try {
      const url = (MDI_FACE.match(/url\(["']?([^"')]+\.woff2)/) || [])[1]; if (!url) return;
      MDI_BUF = MDI_BUF || await fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
      const W = doc.defaultView; const ff = new W.FontFace('Material Design Icons', MDI_BUF.slice(0));
      await ff.load(); doc.fonts.add(ff);
      const st = doc.createElement('style'); st.id = 'gcodex-mdi'; doc.head.appendChild(st); // marca: a fonte já entrou nesta janela
    } catch (e) { MDI_BUF = null; console.warn('[Codex] icon font in the window', e); }
    finally { doc.__gcxMdiLoading = false; }
  }

  function fontsInto(doc) {
    if (doc.getElementById('gcodex-fonts')) return;
    const l = doc.createElement('link');
    l.id = 'gcodex-fonts'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;800&family=JetBrains+Mono:wght@400;600&family=Nunito+Sans:wght@400;600;700&display=swap';
    doc.head.appendChild(l);
  }

  // ─── aviso de versão nova (lê só o cabeçalho do arquivo no GitHub; nunca atualiza sozinho) ─
  const DIST_URL = 'https://raw.githubusercontent.com/diogoam/gooboo-codex/main/dist/gooboo-codex.user.js';
  const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  let remoteVer = null;
  function showNewVersion(root) {
    const el = root && root.getElementById && root.getElementById('verTag'); if (!el) return;
    if (remoteVer && newer(remoteVer, VERSION)) {
      el.innerHTML = `v${VERSION} · <a href="${DIST_URL}" target="_blank" rel="noopener" title="Opens the new version; Tampermonkey offers to install it">v${remoteVer} available</a>`;
      el.classList.add('new');
    } else { el.textContent = 'v' + VERSION; el.classList.remove('new'); }
  }
  async function checkVersion() {
    try {
      const r = await fetch(DIST_URL + '?t=' + Math.floor(Date.now() / 3.6e6), { headers: { Range: 'bytes=0-1023' }, cache: 'no-cache' });
      if (!r.ok && r.status !== 206) return;
      const m = (await r.text()).match(/@version\s+([\d.]+)/); if (!m) return;
      remoteVer = m[1];
      showNewVersion(shadow); if (popWin && !popWin.closed) showNewVersion(popWin.document);
    } catch (e) { /* sem rede: fica quieto */ }
  }

  // ─── painel lateral dentro do jogo ────────────────────────────────────────
  const cfg = Object.assign({ open: false, width: 900 }, (() => { try { return JSON.parse(localStorage.getItem('gcodex_cfg')) || {}; } catch { return {}; } })());
  const saveCfg = () => { try { localStorage.setItem('gcodex_cfg', JSON.stringify(cfg)); } catch {} };
  let host = null, shadow = null, panelApp = null, popWin = null, popApp = null, chip = null;

  // O painel fica preso à borda direita, sempre abaixo da barra do jogo (não arrasta, só muda a largura),
  // então nunca some atrás da .v-app-bar. Minimizado = faixa estreita com ▢ para expandir.
  function placeHost() {
    if (!host) return;
    const bar = document.querySelector('.v-app-bar');
    const top = bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0;
    host.style.top = top + 'px';
    host.style.height = `calc(100vh - ${top}px)`;
    host.style.width = cfg.min ? '38px' : Math.max(360, Math.min(cfg.width, window.innerWidth - 40)) + 'px';
    host.setAttribute('data-theme', gameDark() ? 'dark' : 'light');
    const mini = shadow && shadow.querySelector('.mini'), root = shadow && shadow.querySelector('.root'), grip = shadow && shadow.querySelector('.grip');
    if (mini) { mini.style.display = cfg.min ? '' : 'none'; root.style.display = cfg.min ? 'none' : ''; grip.style.display = cfg.min ? 'none' : ''; }
  }
  function setMin(v) { cfg.min = !!v; saveCfg(); placeHost(); updateChip(); }

  function message(root, html) {
    root.innerHTML = `<div class="wrap"><div class="msgbox">${html}</div></div>`;
  }

  async function openPanel() {
    if (!host) {
      host = document.createElement('div');
      host.id = 'gooboo-codex';
      host.style.cssText = 'position:fixed;right:0;z-index:99990;box-shadow:-8px 0 30px rgba(0,0,0,.35);display:none';
      document.body.appendChild(host);
      // com um v-dialog do jogo aberto, o Vuetify sobe pelos parentNode a partir do alvo; o painel fica fora do #app
      for (const ev of ['wheel', 'touchmove', 'keydown']) host.addEventListener(ev, e => e.stopPropagation(), { passive: true });
      shadow = host.attachShadow({ mode: 'open' });
      const st = document.createElement('style'); st.textContent = CSS_SHADOW; shadow.appendChild(st);
      const root = document.createElement('div'); root.className = 'root'; shadow.appendChild(root);
      const grip = document.createElement('div'); grip.className = 'grip'; grip.title = 'Drag to change the width'; shadow.appendChild(grip);
      const mini = document.createElement('div'); mini.className = 'mini'; mini.style.display = 'none';
      mini.innerHTML = '<button type="button" class="ib" title="Open the Codex">▢</button><span>📖 Codex</span>';
      mini.querySelector('button').onclick = () => setMin(false);
      shadow.appendChild(mini);
      grip.addEventListener('pointerdown', ev => {
        ev.preventDefault(); grip.setPointerCapture(ev.pointerId);
        const mv = e => { cfg.width = Math.max(360, Math.min(window.innerWidth - 40, window.innerWidth - e.clientX)); placeHost(); };
        const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); saveCfg(); };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up);
      });
      fontsInto(document);
      window.addEventListener('resize', placeHost);
    }
    cfg.open = true; saveCfg();
    host.style.display = '';
    placeHost();
    updateChip();
    if (panelApp) { panelApp.refresh(); return; }
    const root = shadow.querySelector('.root');
    message(root, 'Loading the Codex…');
    try {
      const d = await loadData();
      const GB = liveGB();
      if (!GB) { message(root, 'The game has not finished loading. Try again in a few seconds.'); return; }
      root.innerHTML = SHELL(false);
      // ShadowRoot tem getElementById, querySelector e activeElement — o app usa só isso
      showNewVersion(shadow);
      const mb = shadow.getElementById('minBtn'); if (mb) mb.onclick = () => setMin(true);
      panelApp = mountCodex(shadow, { DATA: d.glossary, GBF: d.gbf, META: d.meta, COLORS: d.colors, GB, HIST: HISTORY, ICON: iconChar, bp: breakpoint, isPopup: false, onPopout: route => { openPopup(route); closePanel(); }, onClose: closePanel });
    } catch (e) {
      console.error('[Codex]', e);
      message(root, `${e.message}<br><br>The data lives at <b>github.com/diogoam/gooboo-codex</b> (data folder). <button type="button" class="btn" id="retry">Try again</button>`);
      const b = shadow.getElementById('retry'); if (b) b.onclick = () => { panelApp = null; openPanel(); };
    }
  }
  function closePanel() { cfg.open = false; saveCfg(); if (host) host.style.display = 'none'; updateChip(); }

  // ─── janela separada (mesma origem: lê a store do jogo direto) ────────────
  async function openPopup(route) {
    if (popWin && !popWin.closed) { popWin.focus(); if (route !== undefined && popApp) popApp.show(route); return; }
    const w = window.open('', 'gooboo-codex', 'popup=yes,width=1100,height=820');
    if (!w) { alert('The browser blocked the Codex window. Allow pop-ups for tendsty.github.io.'); return; }
    popWin = w;
    const doc = w.document;
    doc.open();
    doc.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gooboo Codex</title><style>${CSS_DOC}</style></head><body><div class="wrap"><div class="msgbox">Carregando o Codex…</div></div></body></html>`);
    doc.close();
    fontsInto(doc); iconFaceInto(doc);
    doc.documentElement.setAttribute('data-theme', gameDark() ? 'dark' : 'light');
    try {
      const d = await loadData();
      const GB = liveGB();
      if (!GB) { doc.body.innerHTML = '<div class="wrap"><div class="msgbox">The game has not finished loading.</div></div>'; return; }
      doc.body.innerHTML = SHELL(true);
      showNewVersion(doc);
      popApp = mountCodex(doc, { DATA: d.glossary, GBF: d.gbf, META: d.meta, COLORS: d.colors, GB, HIST: HISTORY, ICON: iconChar, bp: breakpoint, isPopup: true, route });
      w.addEventListener('beforeunload', () => { popApp = null; });
    } catch (e) {
      doc.body.innerHTML = `<div class="wrap"><div class="msgbox">${String(e.message).replace(/</g, '&lt;')}</div></div>`;
    }
    updateChip();
  }

  // ─── atualização ao vivo (timer do Worker: segue com a aba do jogo em 2º plano) ─
  GA.every(5000, () => {
    try {
      if (host && cfg.open && panelApp) { placeHost(); panelApp.refresh(false); }
      if (popWin && !popWin.closed && popApp) { popWin.document.documentElement.setAttribute('data-theme', gameDark() ? 'dark' : 'light'); popApp.refresh(false); }
      else if (popWin && popWin.closed) { popWin = null; popApp = null; updateChip(); }
    } catch (e) { console.warn('[Codex] refresh', e); }
  });

  function updateChip() {
    if (!chip) return;
    const on = (cfg.open && host && host.style.display !== 'none') || (popWin && !popWin.closed);
    chip.style.background = on ? 'rgba(29,111,98,.85)' : 'rgba(29,111,98,.45)';
  }

  function init() {
    if (!GA.store()) { setTimeout(init, 1000); return; }
    chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'ga-chip';
    chip.dataset.gaOrder = '100'; // Codex sempre o último do dock
    chip.textContent = '📖 Codex';
    chip.title = 'Gooboo Codex — click: side panel · Shift+click or middle click: separate window';
    chip.style.cssText = 'padding:3px 11px;border-radius:16px;font-size:12px;cursor:pointer;color:#fff;border:1px solid rgba(127,214,196,.7);background:rgba(29,111,98,.45);white-space:nowrap';
    chip.addEventListener('click', ev => { if (ev.shiftKey) { openPopup(); return; } if (cfg.open && host && host.style.display !== 'none') { if (cfg.min) setMin(false); else closePanel(); } else openPanel(); });
    chip.addEventListener('auxclick', ev => { if (ev.button === 1) { ev.preventDefault(); openPopup(); } });
    GA.dock(chip);
    GA.modules.codex = { version: VERSION, open: openPanel, close: closePanel, popup: openPopup, loadData };
    if (cfg.open) openPanel();
    checkVersion(); GA.every(6 * 3600 * 1000, checkVersion); // a cada 6 h, pelo timer do Worker
  }
  init();
})();
