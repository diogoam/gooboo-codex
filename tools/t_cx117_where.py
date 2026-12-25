# Codex 1.17.0: confere no jogo (save de 25/12, eventos forçados só no teste com event.force_event + event/start)
# que o ícone de cada verbete de evento aparece na aba do evento que o "Where in the game" cita.
import json, sys
from playwright.sync_api import sync_playwright
W = int(sys.argv[1]) if len(sys.argv) > 1 else 1920
SAVE = open('/mnt/user-data/uploads/41b3d8de-Gooboo_261225.txt').read().strip()
D = json.load(open('/home/claude/gooboo-codex/data/codex-data.json'))
APP = "document.querySelector('#app').__vue__.$store"
EV = {'snowdown': ['sditem'], 'bloom': ['bflower', 'bgene'], 'cinders': ['candle'], 'summerFestival': ['sfbuild', 'sftile'], 'weatherChaos': ['fish', 'rod', 'bait', 'weather']}
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': W, 'height': 1000})
    ctx.add_init_script("localStorage.setItem('goobooSavefile',%s);" % json.dumps(SAVE))
    pg = ctx.new_page(); pg.goto('http://localhost:8765/gooboo/')
    pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.meta?.globalLevel", timeout=90000); pg.wait_for_timeout(1000)
    for ev, pfx in EV.items():
        pg.evaluate(f"(()=>{{const s={APP};s.commit('event/updateKey',{{key:'force_event',value:{json.dumps(ev)}}});s.dispatch('event/start',{json.dumps(ev)});s.commit('system/updateKey',{{key:'screen',value:'event'}})}})()"); pg.wait_for_timeout(600)
        icons = set(); tabs = pg.evaluate("()=>[...document.querySelectorAll('.v-tab')].map(e=>e.textContent.trim())")
        for t in tabs:
            if t in ('Calendar', 'Rewards'): continue
            pg.evaluate("t=>{const x=[...document.querySelectorAll('.v-tab')].find(e=>e.textContent.trim()===t);if(x)x.click()}", t); pg.wait_for_timeout(500)
            icons |= set(pg.evaluate("()=>[...document.querySelectorAll('.v-main .v-icon, .v-main i.mdi')].flatMap(e=>[...e.classList].filter(c=>c.startsWith('mdi-')))"))
        for e in D['glossary']:
            pr = e['id'].split(':')[0]
            if pr in pfx and e.get('ic', {}).get('i'):
                tabok = any(t.startswith(e['wh']['xl'][0].split('**')[5]) for t in tabs) if '**' in e['wh']['xl'][0] else False
                res[e['id']] = ('ok' if e['ic']['i'] in icons else 'noicon') + ('' if tabok else '/notab')
        pg.evaluate(f"(()=>{{const s={APP};s.dispatch('event/end',{json.dumps(ev)});s.commit('event/updateKey',{{key:'force_event',value:null}})}})()"); pg.wait_for_timeout(300)
        print(ev, tabs)
    b.close()
from collections import Counter
print(Counter((k.split(':')[0], v) for k, v in res.items()))
print([k for k, v in res.items() if v != 'ok'][:40])
