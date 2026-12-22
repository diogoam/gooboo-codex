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
    G=pg.evaluate(f"(()=>{{const S={APP}.state,Gt={APP}.getters;return {{xl:S.consumable.farm_supplementsXL,gr:Gt['farm/cropFertilizerCost']('goldenRose',false),base:S.mult.items.farmRareDropChance.baseCache,roseFound:S.farm.crop.rose.found}}}})()"); print(G)
    def q(text):
        pg.evaluate(f"(()=>{{const q={sr}.querySelector('#q');q.value={json.dumps(text)};q.dispatchEvent(new Event('input'))}})()"); pg.wait_for_timeout(350)
        return pg.evaluate(f"[...{sr}.querySelectorAll('#list li button')].map(b=>b.dataset.id)")
    r=q('supplements'); ok('search "supplements": concept + the 5 supplements on top', r[0]=='concept:fertilizer' and all(f'cons:farm_supplements{x}' in r[:7] for x in ['S','M','L','XL','XXL']), r[:7])
    r=q('Supplements (XL)'); ok('search exact name', r[0]=='cons:farm_supplementsXL', r[:2])
    def go(id):
        pg.evaluate(f"(()=>{{const a=document.createElement('a');a.href='#'+{json.dumps(id.replace(':','~'))};{sr}.querySelector('#page').appendChild(a);a.click()}})()"); pg.wait_for_timeout(350)
        return pg.evaluate(f"{sr}.querySelector('#page').innerText")
    broken=lambda: pg.evaluate(f"[...{sr}.querySelectorAll('#page .miss')].map(x=>x.textContent)")
    t=go('cons:farm_supplementsXL'); ok('XL: special crops only, ÷3, unlock, cost', 'special crops only' in t and 'Grow time ÷3' in t and 'Big fertilizer bag' in t and f"Golden rose: {G['gr']} per planting" in t and '425' in t, t[:600])
    ok('XL: live badge = game', ('Unlocked' in t) == bool(G['xl']['found']))
    t=go('cons:farm_supplementsXXL'); ok('XXL: not obtainable', 'Nothing gives it in this version' in t and 'Grow time ÷5' in t)
    t=go('cons:farm_roseWater'); ok('Rose water: negative chance + live drop banner', 'negative' in t and 'base Rare drop chance' in t, t[:500])
    t=go('cons:farm_speedGrow'); ok('Speed-grow: not on special crops, Fertile gene line', 'except the special ones' in t and 'Fertile' in t)
    t=go('concept:fertilizer'); ok('concept page lists all 18', t.count('·')>=18*2 and 'Supplements' in t)
    t=go('crop:goldenRose'); ok('Golden rose: special rules', 'no crops, no gold' in t and '14d' in t and '250' in t and 'Only Supplements' in t and 'null' not in t, t[:700])
    t=go('crop:ancientFern'); ok('Ancient fern: no special effect said', 'no special effect' in t)
    t=go('crop:carrot'); ok('Carrot: fertilizers it can use', 'FERTILIZERS IT CAN USE' in t.upper() and 'Supplements' not in t.split('FERTILIZERS IT CAN USE'.title())[0][-1:] )
    t=go('cur:farm_ancientSeed'); ok('Ancient seed: prize needs the seed', 'only show up after you have unlocked' in t)
    bad=[]
    for i in ['cons:farm_'+x for x in ['speedGrow','richSoil','shiny','juicy','dissolving','supplementsS','supplementsM','potatoWater','roseWater','weedKiller','turboGrow','premium','supplementsL','analyzing','superJuicy','pellets','supplementsXL','supplementsXXL']]+['crop:'+c for c in ['fern','reed','wildflower','cactus','cress','goldenRose','ancientFern']]+['concept:fertilizer']:
        go(i); x=broken()
        if x: bad.append((i,x))
    ok('no broken links on 26 pages', not bad, bad[:3])
    pt=[]
    for i in ['concept:fertilizer','cons:farm_supplementsXL','crop:goldenRose']: pt+=re.findall(r'\b(você|não|nível|ainda|semente|colheita)\b',go(i),re.I)
    ok('no Portuguese', not pt, pt)
    ok('0 dispatches', not pg.evaluate("window.__cx"))
    ok('no errors', not errs, errs[:3])
    go('cons:farm_supplementsXL'); pg.screenshot(path='/home/claude/t/supp.png')
    b.close()
print(sum(c for _,c in R),'/',len(R))
