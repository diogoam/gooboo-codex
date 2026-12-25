# Confere no jogo de verdade (save do jogador) o "Where in the game" de cada verbete com ícone:
# abre a tela/aba que o texto diz e procura o ícone do verbete ali. Layout pela largura da janela (xl ≥ 1904, md/lg menor).
import json, re, sys
from playwright.sync_api import sync_playwright
W = int(sys.argv[1]) if len(sys.argv) > 1 else 1500
import os
SAVE = open(os.environ.get('SAVE', '/mnt/user-data/uploads/7b56db8e-Gooboo_261103.txt')).read().strip()
ONLY = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None
D = json.load(open('/home/claude/gooboo-codex/data/codex-data.json'))
I = json.load(open('/home/claude/gooboo-codex/data/icon-index.json'))
SCREEN = {v['icon']: k for k, v in I['feats'].items()}
APP = "document.querySelector('#app').__vue__.$store"
def parse(line):
    # → [[icon]] **Feature** → [[tabicon]] **Tab** tab
    parts = re.findall(r'\[\[(mdi-[\w-]+)\]\] \*\*([^*]+)\*\*( tab)?', line)
    feat = next((SCREEN.get(i) for i, n, t in parts if SCREEN.get(i) and not t), None)
    tabs = [n for i, n, t in parts if t]
    return feat, tabs
rows = []
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': W, 'height': 1000})
    ctx.add_init_script("localStorage.setItem('goobooSavefile',%s);" % json.dumps(SAVE))
    pg = ctx.new_page(); pg.goto('http://localhost:8765/gooboo/')
    pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.meta?.globalLevel", timeout=90000)
    pg.wait_for_timeout(1500)
    pg.evaluate(f"{APP}.commit('system/updateKey',{{key:'screen',value:'mining'}})")
    bp = pg.evaluate("document.querySelector('#app').__vue__.$vuetify.breakpoint.name"); print('breakpoint', bp)
    key = 'xl' if bp == 'xl' else 'md'
    cache = {}
    def icons_on(feat, tab):
        k = (feat, tab)
        if k in cache: return cache[k]
        pg.evaluate(f"{APP}.commit('system/updateKey',{{key:'screen',value:{json.dumps(feat)}}})"); pg.wait_for_timeout(250)
        if tab:
            pg.evaluate("t=>{const x=[...document.querySelectorAll('.v-tab')].find(e=>e.textContent.trim()===t);if(x)x.click()}", tab); pg.wait_for_timeout(300)
        # abre painéis fechados (coleções de cartas, questlines)
        pg.evaluate("()=>document.querySelectorAll('.v-main .v-expansion-panel-header').forEach(h=>{if(!h.parentElement.classList.contains('v-expansion-panel--active'))h.click()})"); pg.wait_for_timeout(300)
        s = set(pg.evaluate("()=>[...document.querySelectorAll('.v-main .v-icon, .v-main i.mdi')].flatMap(e=>[...e.classList].filter(c=>c.startsWith('mdi-')))"))
        s |= set(pg.evaluate("()=>[...document.querySelectorAll('.v-main .v-icon')].map(e=>e.innerText.trim()).filter(t=>t.startsWith('mdi-'))"))
        tabsHere = pg.evaluate("()=>[...document.querySelectorAll('.v-tab')].map(e=>e.textContent.trim())")
        cache[k] = (s, tabsHere); return cache[k]
    for e in D['glossary']:
        if not e.get('ic') or not e.get('wh') or not e['ic'].get('i'): continue
        if ONLY and e['id'].split(':')[0] not in ONLY: continue
        line = e['wh'][key][0]; feat, tabs = parse(line)
        if not feat: rows.append((e['id'], 'nofeat', line)); continue
        s, th = icons_on(feat, tabs[0] if tabs else None)
        tabok = not tabs or tabs[0] in th
        rows.append((e['id'], 'ok' if (tabok and e['ic']['i'] in s) else ('notab' if not tabok else 'noicon'), f"{feat} / {tabs[:1]}"))
    b.close()
from collections import Counter
c = Counter((r[0].split(':')[0], r[1]) for r in rows)
for k in sorted(c): print(k, c[k])
json.dump(rows, open(f'/home/claude/t/where_{W}.json', 'w'))
