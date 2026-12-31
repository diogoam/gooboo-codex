(function () {
  'use strict';
  if (window.__goobooCodex) return; // já carregado (script instalado duas vezes)
  window.__goobooCodex = true;

  // ════════════════════════════════════════════════════════════════════════
  // NÚCLEO COMPARTILHADO GooAssist v2 (idêntico aos scripts de Mining/Gallery/School)
  // O Codex não automatiza nada; usa o núcleo para os timers em Worker (seguem rodando com a
  // aba do jogo em 2º plano enquanto a janela do Codex está na frente) e para o dock no topo.
  // ════════════════════════════════════════════════════════════════════════
/*__CORE__*/
/*__DOCKSORT__*/
/*__HISTORY__*/

  const VERSION = '__VERSION__';
  const DATA_HASH = '__DATAHASH__';
  const DATA_URLS = [
    'https://raw.githubusercontent.com/diogoam/gooboo-codex/main/data/codex-data.json',
    'https://cdn.jsdelivr.net/gh/diogoam/gooboo-codex@main/data/codex-data.json',
  ];
  const CSS_DOC = __CSSDOC__;
  const CSS_SHADOW = __CSSSHADOW__;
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
/*__APP__*/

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
