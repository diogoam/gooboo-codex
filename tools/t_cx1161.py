# Codex 1.16.1: itens no Progress log (save de 25/12)
import json, re
from playwright.sync_api import sync_playwright
SAVE=open('/mnt/user-data/uploads/41b3d8de-Gooboo_261225.txt').read().strip()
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
    pg.evaluate(f"{APP}.commit('system/updateKey',{{key:'screen',value:'mining'}})")
    pg.evaluate(f"""()=>{{const s={APP};window.__cx=[];for(const f of ['dispatch','commit']){{const o=s[f].bind(s);s[f]=(...a)=>{{if((new Error().stack||'').includes('codex.user.js'))window.__cx.push(f+':'+a[0]);return o(...a)}}}}}}""")
    pg.add_script_tag(url='http://localhost:8765/codex.user.js'); pg.wait_for_selector('#ga-dock .ga-chip:has-text("Codex")',timeout=60000)
    pg.wait_for_function("(()=>{try{const o=JSON.parse(localStorage.gcodex_hsnap2||'{}');return Object.values(o).some(x=>x.equip)}catch{return false}})()",timeout=40000); pg.wait_for_timeout(500)  # 1ª foto (base)
    base=pg.evaluate("JSON.parse(localStorage.gcodex_hsnap2||'{}')"); snap=list(base.values())[0] if base else {}
    ok('snapshot now has the item lists', all(k in snap for k in ['equip','mast','heir','trink','tower','idea','shape','seed','fbuild','cons','craft','glyph','cryo']), list(snap.keys())[-15:])
    # simula achados no jogo (o equipamento é um que ainda não foi achado: o tempo offline do save pode achar algum antes) (só no teste, direto no estado)
    pg.evaluate(f"""()=>{{const S={APP}.state;const q=Object.keys(S.horde.items).find(k=>!S.horde.items[k].found);if(q)S.horde.items[q].found=true;window.__eq=q;S.horde.items.dagger.masteryLevel+=1;S.horde.trinket.toxins.amount=Math.max(1,S.horde.trinket.toxins.amount);S.horde.tower.brick.highest+=2;const c=Object.keys(S.farm.crop).find(k=>!S.farm.crop[k].found);S.farm.crop[c].found=true;window.__seed=c;}}""")
    pg.wait_for_timeout(22000)
    ev=pg.evaluate("Object.values(JSON.parse(localStorage.gcodex_hist2||'{}'))[0]?.ev||[]")
    items=[i for e in ev for i in e.get('items',[])]
    kinds={i['k'] for i in items}
    ok('log recorded the new equipment, mastery, tower floors and seed', {'equip','mast','tower','seed'}<=kinds, [ (i['k'],i['id']) for i in items][:10])
    ok('no flood on the first tick after the update', len(items)<=8, len(items))
    # 1.17.1: o jogo zera found (prestige da Horde) e unlocked (receitas): achar de novo não pode virar "New …" outra vez
    pg.evaluate(f"""()=>{{const S={APP}.state;S.horde.items[window.__eq].found=false;const r=Object.keys(S.village.crafting).find(k=>S.village.crafting[k].unlocked);window.__rc=r;if(r)S.village.crafting[r].unlocked=false;}}""")
    pg.wait_for_timeout(21000)
    pg.evaluate(f"""()=>{{const S={APP}.state;S.horde.items[window.__eq].found=true;if(window.__rc)S.village.crafting[window.__rc].unlocked=true;}}""")
    pg.wait_for_timeout(21000)
    ev2=pg.evaluate("Object.values(JSON.parse(localStorage.gcodex_hist2||'{}'))[0]?.ev||[]")
    again=[(i['k'],i['id']) for e in ev2[len(ev):] for i in e.get('items',[]) if i['k'] in ('equip','craft')]
    ok('a reset and re-find does not log New equipment/recipe again', not again and pg.evaluate("!!window.__rc"), again)
    pg.click('#ga-dock .ga-chip:has-text("Codex")'); pg.wait_for_function(f"!!{sr}?.querySelector('#q')",timeout=60000); pg.wait_for_timeout(500)
    pg.evaluate(f"(()=>{{const a=document.createElement('a');a.href='#history';{sr}.querySelector('#page').appendChild(a);a.click()}})()"); pg.wait_for_timeout(600)
    t=pg.evaluate(f"{sr}.querySelector('#page').innerText")
    ok('log page lists the items', 'New equipment:' in t and 'mastery' in t and 'highest floor' in t and 'New seed:' in t, t[t.find('LAST 24'):][:900])
    ok('KPI shows the items besides GL', 'Also:' in t and 'equipment' in t.split('Also:')[1][:200], t[t.find('LAST 24'):][:400])
    nic=pg.evaluate(f"{sr}.querySelectorAll('#page .hist-ev li .gi').length")
    ok('item lines have the game icon (towers have none in the game)', nic>=3, nic)
    ok('0 dispatches', not pg.evaluate("window.__cx"))
    ok('no errors', not errs, errs[:3])
    pg.screenshot(path='/home/claude/t/histlog.png')
    b.close()
print(sum(c for _,c in R),'/',len(R))
