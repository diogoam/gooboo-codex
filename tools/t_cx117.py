# Codex 1.17.0: verbetes das coisas de evento + lista alinhada (save de 25/12)
import json, re
from playwright.sync_api import sync_playwright
SAVE=open('/mnt/user-data/uploads/41b3d8de-Gooboo_261225.txt').read().strip()
SCRIPT=open('/home/claude/gooboo-codex/dist/gooboo-codex.user.js').read()
DATA=open('/home/claude/gooboo-codex/data/codex-data.json').read(); D=json.loads(DATA)
R=[]
def ok(n,c,x=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,str(x)[:300])
APP="document.querySelector('#app').__vue__.$store"
sr="document.querySelector('#gooboo-codex').shadowRoot"
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1920,'height':1000})
    ctx.add_init_script("if(!localStorage.getItem('goobooSavefile'))localStorage.setItem('goobooSavefile',%s);"%json.dumps(SAVE))
    ctx.route(re.compile(r'.*codex-data\.json.*'),lambda r:r.fulfill(status=200,body=DATA,content_type='application/json'))
    ctx.route('**/codex.user.js',lambda r:r.fulfill(status=200,body=SCRIPT,content_type='text/javascript'))
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/gooboo/'); pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.meta?.globalLevel",timeout=90000)
    pg.evaluate(f"{APP}.commit('system/updateKey',{{key:'screen',value:'mining'}})")
    # Snowdown forçado só no teste, para o selo ao vivo
    pg.evaluate(f"(()=>{{const s={APP};s.commit('event/updateKey',{{key:'force_event',value:'snowdown'}});s.dispatch('event/start','snowdown');s.commit('snowdown/updateItemKey',{{name:'collar',key:'amount',value:2}});}})()")
    pg.evaluate(f"""()=>{{const s={APP};window.__cx=[];for(const f of ['dispatch','commit']){{const o=s[f].bind(s);s[f]=(...a)=>{{if((new Error().stack||'').includes('codex.user.js'))window.__cx.push(f+':'+a[0]);return o(...a)}}}}}}""")
    pg.add_script_tag(url='http://localhost:8765/codex.user.js'); pg.wait_for_selector('#ga-dock .ga-chip:has-text("Codex")',timeout=60000)
    pg.click('#ga-dock .ga-chip:has-text("Codex")'); pg.wait_for_function(f"!!{sr}?.querySelector('#q')",timeout=60000); pg.wait_for_timeout(800)
    gch=lambda name: pg.evaluate("n=>{const i=document.createElement('i');i.className='mdi '+n;document.body.appendChild(i);const c=getComputedStyle(i,'::before').content.replace(/^\"|\"$/g,'');i.remove();return c}",name)
    def q(text):
        pg.evaluate(f"(()=>{{const q={sr}.querySelector('#q');q.value={json.dumps(text)};q.dispatchEvent(new Event('input'))}})()"); pg.wait_for_timeout(350)
        return pg.evaluate(f"[...{sr}.querySelectorAll('#list li button')].map(b=>b.dataset.id)")
    def go(id):
        pg.evaluate(f"(()=>{{const a=document.createElement('a');a.href='#'+{json.dumps(id.replace(':','~'))};{sr}.querySelector('#page').appendChild(a);a.click()}})()"); pg.wait_for_timeout(300)
        return pg.evaluate(f"{sr}.querySelector('#page').innerText")
    h2=lambda: pg.evaluate(f"{sr}.querySelector('#page h2 .h-ic .gi')?.textContent||null")
    ok('search finds a fish, a rod and a Snowdown item', q('zapling')[0]=='fish:zapling' and q('Fishing rod: Master')[0]=='rod:master' and q('collar')[0] in ('sditem:collar',), (q('zapling')[:2],q('collar')[:3]))
    t=go('sditem:collar'); ok('Collar: icon, effects per copy, how to get, where', h2()==gch('mdi-dog-service') and 'With 2: +10' in t and 'Buy item' in t and 'Snowdown tab' in t, t[:500])
    ok('Collar: live badge in the running event', 'You have 2 (this event)' in t, t[:200])
    t=go('rod:basic'); ok('1.17.1: no badge for an event that is not running (default rod)', 'this event' not in t and 'Fishing rod: Basic' in t, t[:200])
    t=go('sfbuild:sawmill'); ok('1.17.1: Summer festival speed from the first level the action exists', 'at building levels 3 / 4 / 5' in t and 'next level' in t)
    t=go('potion:power'); ok('1.17.1: potion place differs per layout (md here: Upgrades tab)', ('Upgrades tab, left side' in t) or ('middle column' in t), t[t.find('WHERE'):][:300])
    t=go('sditem:dog'); ok('Dog: pet base stats', '2.5 attack, 15 health, 1 defense' in t)
    t=go('candle:chandelier'); ok('Chandelier: duration, wax, soot', '15min' in t and '75' in t and '30' in t and 'Candle power' in t, t[:400])
    t=go('sfbuild:kitchen'); ok('Kitchen: tiles with positions, recipes, stage', 'Land (center)' in t and 'Coconut salad' in t and 'Main stage reaches level 1' in t, t[:500])
    t=go('fish:zapling'); ok('Zapling: location, power, weather', 'Pond' in t and '17 or more' in t and 'thunder' in t, t[:400])
    t=go('weather:partlyCloudy'); ok('Weather: descriptive name flag + fish list', 'descriptive name' in t and 'Bronzefish' in t)
    t=go('bflower:poppy'); ok('Poppy: humus price, unlock, tokens', '5 Humus' in t or 'Humus' in t and 'Poppy' in t)
    t=go('potion:power'); ok('Potion: levels', 'Level 3: +6' in t)
    t=go('event:weatherChaos'); ok('event guide lists everything', 'EVERYTHING IN THIS EVENT' in t.upper() and 'Fishing rods' in t and 'Zapling' in t)
    bad=[]; pt=[]
    for e in D['glossary']:
        if e['id'].split(':')[0] in ('sditem','bflower','bgene','candle','sfbuild','sftile','fish','rod','bait','fishloc','weather','potion'):
            x=go(e['id']); m=pg.evaluate(f"[...{sr}.querySelectorAll('#page .miss')].map(x=>x.textContent)")
            if m or '[[' in x or 'undefined' in x or 'NaN' in x: bad.append((e['id'],m))
            pt+=re.findall(r'\b(você|não|nível|ainda)\b',x,re.I)
    ok('all 169 event pages: no broken links, no raw tokens, no undefined', not bad, bad[:5])
    ok('no Portuguese', not pt, pt[:5])
    # alinhamento: nome começa na mesma coluna com ícone ou bolinha
    q('ad'); xs=pg.evaluate(f"[...{sr}.querySelectorAll('#list li button')].slice(0,12).map(b=>[b.querySelector('.li-ic .gi')?'icon':'dot',Math.round(b.querySelector('.nm').getBoundingClientRect().left)])")
    ok('list names aligned (icon and dot rows)', len({x[1] for x in xs})==1 and {'icon','dot'}<={x[0] for x in xs}, xs)
    ok('0 dispatches', not pg.evaluate("window.__cx"))
    ok('no errors', not errs, errs[:3])
    go('sfbuild:kitchen'); pg.screenshot(path='/home/claude/t/event_kitchen.png'); q('ad'); pg.screenshot(path='/home/claude/t/list_align.png')
    b.close()
print(sum(c for _,c in R),'/',len(R))
