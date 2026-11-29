import json, re
from playwright.sync_api import sync_playwright
SAVE=open('/mnt/user-data/uploads/7b56db8e-Gooboo_261103.txt').read().strip()
SCRIPT=open('/home/claude/gooboo-codex/dist/gooboo-codex.user.js').read()
DATA=open('/home/claude/gooboo-codex/data/codex-data.json').read()
R=[]
def ok(n,c,x=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,str(x)[:400])
APP="document.querySelector('#app').__vue__.$store"
sr="document.querySelector('#gooboo-codex').shadowRoot"
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':950})
    ctx.add_init_script("if(!localStorage.getItem('goobooSavefile'))localStorage.setItem('goobooSavefile',%s);"%json.dumps(SAVE))
    ctx.route(re.compile(r'.*codex-data\.json.*'),lambda r:r.fulfill(status=200,body=DATA,content_type='application/json'))
    ctx.route('**/codex.user.js',lambda r:r.fulfill(status=200,body=SCRIPT,content_type='text/javascript'))
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/gooboo/'); pg.wait_for_function(f"document.querySelector('#app')?.__vue__?.$store?.state?.system?.playerId",timeout=90000)
    pg.evaluate(f"""()=>{{const s={APP};window.__cx=[];for(const f of ['dispatch','commit']){{const o=s[f].bind(s);s[f]=(...a)=>{{if((new Error().stack||'').includes('codex.user.js'))window.__cx.push(f+':'+a[0]);return o(...a)}}}}}}""")
    pg.add_script_tag(url='http://localhost:8765/codex.user.js'); pg.wait_for_selector('#ga-dock .ga-chip:has-text("Codex")',timeout=60000)
    pg.click('#ga-dock .ga-chip:has-text("Codex")'); pg.wait_for_timeout(3000)
    def q(text):
        pg.evaluate(f"(()=>{{const q={sr}.querySelector('#q');q.value={json.dumps(text)};q.dispatchEvent(new Event('input'))}})()"); pg.wait_for_timeout(400)
        return pg.evaluate(f"[...{sr}.querySelectorAll('#list li button')].map(b=>b.dataset.id+' | '+b.innerText.replace(/\\n/g,' '))")
    r=q('MI-0012'); ok('MI-0012 first', r[0].startswith('card:MI-0012'), r[:2])
    r=q('mi12'); ok('mi12 first, no MI-0001', r[0].startswith('card:MI-0012') and not any('MI-0001' in x for x in r), r[:2])
    r=q('MI 12'); ok('"MI 12" first', r[0].startswith('card:MI-0012'), r[:2])
    r=q('12'); top=[x for x in r[:7]]; ok('12 -> the #12 card of each deck on top', all(re.match(r'card:[A-Z]{2}-0012',x) for x in top[:6]), top)
    r=q('fa-1'); ok('fa-1 -> FA-0001 first (not FA-0010…)', r[0].startswith('card:FA-0001'), r[:3])
    r=q('farm deck'); cards=[x for x in r if x.startswith('card:')]; ok('farm deck -> all 49 Farm cards in number order', len(cards)==49 and all(x.startswith('card:FA-') for x in cards) and cards[0].startswith('card:FA-0001') and cards[-1].startswith('card:FA-0049'), (len(cards), cards[:2], cards[-1:]))
    r=q('village cards'); cards=[x for x in r if x.startswith('card:')]; ok('village cards -> 64', len(cards)==64, len(cards))
    r=q('Basic equipment'); ok('name search still works', r[0].startswith('card:MI-0001') and 'MI-0001 · Mining deck' in r[0], r[0])
    r=q('Scrap'); ok('non-card search unchanged', r[0].startswith('cur:mining_scrap'), r[:2])
    def go(id):
        pg.evaluate(f"(()=>{{const a=document.createElement('a');a.href='#'+{json.dumps(id.replace(':','~'))};{sr}.querySelector('#page').appendChild(a);a.click()}})()"); pg.wait_for_timeout(400)
        return pg.evaluate(f"{sr}.querySelector('#page').innerText")
    t=go('concept:saving'); ok('Saving page', 'offline summary' in t and 'second Gooboo tab' in t and 'checksum' in t, t[:200])
    t=go('cur:gallery_tealDrum'); ok('drum cascade', 'Drums cascade' in t, t[:700])
    t=go('guide:gallery'); ok('gallery guide climbing', 'CLIMBING COLORS' in t.upper())
    t=go('guide:mining'); ok('mining guide gas', 'THE GAS MINE' in t.upper() and 'Smoke stabilizer' in t)
    t=go('event:snowdown'); ok('snowdown topaz rewritten', '26 fights' in t and 'buy early' not in t)
    t=go(None) if False else ''
    pg.evaluate(f"{sr}.querySelector('#homeBtn').click()"); pg.wait_for_timeout(400)
    t=pg.evaluate(f"{sr}.querySelector('#page').innerText"); ok('home lists Saving', 'Saving' in t)
    # broken links
    bad=pg.evaluate(f"[...{sr}.querySelectorAll('#page .miss')].length"); ok('no broken links on home',bad==0)
    for pid in ['concept:saving','guide:gallery','guide:mining','event:snowdown','cur:gallery_redDrum','cur:gallery_tealDrum','cur:mining_phosphorus']:
        go(pid); n=pg.evaluate(f"[...{sr}.querySelectorAll('#page .miss')].map(x=>x.textContent)"); ok('no broken links '+pid, not n, n)
    pt=[]; 
    for pid in ['concept:saving','guide:gallery','guide:mining','event:snowdown']:
        t=go(pid); pt+=re.findall(r'\b(você|não|nível|ainda|desde|jogo|salv\w*)\b',t,re.I)
    ok('no Portuguese', not pt, pt)
    ok('0 dispatches', not pg.evaluate("window.__cx"))
    ok('no errors', not errs, errs[:3])
    q('MI-0012'); pg.screenshot(path='/home/claude/t/cards.png')
    b.close()
print(sum(c for _,c in R),'/',len(R))
