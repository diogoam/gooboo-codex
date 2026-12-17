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
    pg.goto('http://localhost:8765/gooboo/'); pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.meta?.globalLevel",timeout=90000)
    pg.evaluate(f"""()=>{{const s={APP};window.__cx=[];for(const f of ['dispatch','commit']){{const o=s[f].bind(s);s[f]=(...a)=>{{if((new Error().stack||'').includes('codex.user.js'))window.__cx.push(f+':'+a[0]);return o(...a)}}}}}}""")
    pg.add_script_tag(url='http://localhost:8765/codex.user.js'); pg.wait_for_selector('#ga-dock .ga-chip:has-text("Codex")',timeout=60000)
    pg.click('#ga-dock .ga-chip:has-text("Codex")'); pg.wait_for_timeout(3000)
    G=pg.evaluate(f"(()=>{{const S={APP}.state;return Object.fromEntries(['mining','village','horde','farm','gallery'].map(f=>[f,S.system.features[f].currentSubfeature]))}})()"); print(G)
    def q(text):
        pg.evaluate(f"(()=>{{const q={sr}.querySelector('#q');q.value={json.dumps(text)};q.dispatchEvent(new Event('input'))}})()"); pg.wait_for_timeout(350)
        return pg.evaluate(f"[...{sr}.querySelectorAll('#list li button')].map(b=>b.dataset.id)")
    for text,want in [('horde equipment','sub:horde.0'),('Horde classes','sub:horde.1'),('horde 2','sub:horde.1'),('mining 2','sub:mining.1'),('mining2','sub:mining.1'),('gas giant','sub:mining.1'),('ore mine','sub:mining.0'),('crafters guild','sub:village.1'),('workers','sub:village.0'),('village 2','sub:village.1'),('garden','sub:farm.0'),('freestyle','sub:gallery.0')]:
        r=q(text); ok(f'search "{text}" -> {want} first', r and r[0]==want, r[:3])
    r=q('Scrap'); ok('normal search unchanged', r[0]=='cur:mining_scrap', r[:2])
    r=q('Dagger'); ok('Dagger unchanged', r[0]=='equip:dagger', r[:2])
    def go(id):
        pg.evaluate(f"(()=>{{const a=document.createElement('a');a.href='#'+{json.dumps(id.replace(':','~'))};{sr}.querySelector('#page').appendChild(a);a.click()}})()"); pg.wait_for_timeout(300)
        return pg.evaluate(f"{sr}.querySelector('#page').innerText")
    links=lambda: pg.evaluate(f"[...{sr}.querySelectorAll('#page a.x')].map(a=>a.getAttribute('href'))")
    broken=lambda: pg.evaluate(f"[...{sr}.querySelectorAll('#page .miss')].map(x=>x.textContent)")
    t=go('sub:horde.0'); L=links(); ok('Equipment page links Classes, Horde, its prestige', '#sub~horde.1' in L and '#feat~horde' in L and '#prestige~horde.0' in L)
    t=go('sub:horde.1'); L=links(); ok('Classes page links Equipment back', '#sub~horde.0' in L and '#prestige~horde.1' in L)
    ok('Classes page: upgrades list + live table + calculators', 'UPGRADES (17)' in t.upper() and 'UPGRADES OF THIS PART' in t.upper() and 'CALCULATOR · CLASS LEVEL' in t.upper() and 'IF YOU PRESTIGE NOW' in t.upper(), [l for l in t.split(chr(10)) if 'alculator' in l])
    state='Open now' if G['horde']==1 else 'Not open'; ok('Classes live state = game', state in t)
    t=go('sub:mining.1'); ok('Gas giant: dweller calc + gas list + guide link', 'Gas giant' in t and 'Calculator · Depth dweller' in t and '#guide~mining' in links())
    t=go('sub:village.1'); ok('Crafters guild page', 'Crafting' in t and '#sub~village.0' in links())
    for sid in ['sub:mining.0','sub:mining.1','sub:village.0','sub:village.1','sub:horde.0','sub:horde.1','sub:farm.0','sub:gallery.0']:
        go(sid); b2=broken(); ok('no broken links '+sid, not b2, b2)
    t=go('feat:horde'); L=links(); ok('Horde feature page links both subfeatures', '#sub~horde.0' in L and '#sub~horde.1' in L)
    t=go('upg:horde_transfusion'); ok('upgrade page links its subfeature', '#sub~horde.1' in links() and 'Upgrade in Horde · Classes' in t, t[:300])
    t=go('upg:mining_crystalBasics'); ok('prestige upgrade says whole feature', 'the whole feature' in t)
    t=go('prestige:horde.1'); ok('prestige page links its subfeature', '#sub~horde.1' in links())
    t=go('prestige:farm'); ok('prestige farm name fixed', 'Prestige · Farm crops' in t and '{{' not in t)
    pg.evaluate(f"{sr}.querySelector('#homeBtn').click()"); pg.wait_for_timeout(300); ok('home lists the parts', 'Each part of a feature' in pg.evaluate(f"{sr}.querySelector('#page').innerText"))
    print(pg.evaluate(f"[...{sr}.querySelectorAll('#cats .cat')].map(b=>b.dataset.c).join(',')")); pg.evaluate(f"(()=>{{const q={sr}.querySelector('#q');q.value='';q.dispatchEvent(new Event('input'));const b=[...{sr}.querySelectorAll('#cats .cat')].find(b=>b.dataset.c==='Subfeature');b.click()}})()"); pg.wait_for_timeout(400)
    ok('Subfeature category filter = 8', len(pg.evaluate(f"[...{sr}.querySelectorAll('#list li button')]"))==8)
    pt=[]
    for sid in ['sub:horde.0','sub:horde.1','sub:mining.1','sub:village.1']: pt+=re.findall(r'\b(você|não|nível|ainda|subfeatura|aberta)\b',go(sid),re.I)
    ok('no Portuguese', not pt, pt)
    ok('0 dispatches', not pg.evaluate("window.__cx"), pg.evaluate("window.__cx"))
    ok('no errors', not errs, errs[:3])
    go('sub:horde.1'); pg.screenshot(path='/home/claude/t/sub1.png')
    b.close()
print(sum(c for _,c in R),'/',len(R))
