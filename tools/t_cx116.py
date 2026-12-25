# Codex 1.16.0: ícones do jogo e "Where in the game" (save de 03/11, build local 1.6.3)
import json, re
from playwright.sync_api import sync_playwright
SAVE=open('/mnt/user-data/uploads/7b56db8e-Gooboo_261103.txt').read().strip()
SCRIPT=open('/home/claude/gooboo-codex/dist/gooboo-codex.user.js').read()
D=json.load(open('/home/claude/gooboo-codex/data/codex-data.json'))
for e in D['glossary']:
    if e['id']=='cur:mining_scrap': e['ic']={'i':'mdi-close'}   # dado velho: o ícone ao vivo do jogo tem que ganhar
DATA=json.dumps(D)
R=[]
def ok(n,c,x=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,str(x)[:300])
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
    pg.click('#ga-dock .ga-chip:has-text("Codex")'); pg.wait_for_function(f"!!{sr}?.querySelector('#q')",timeout=60000); pg.wait_for_timeout(800)
    # caractere de um ícone como o jogo desenha (elemento .mdi no documento do jogo)
    gch=lambda name: pg.evaluate("n=>{const i=document.createElement('i');i.className='mdi '+n;document.body.appendChild(i);const c=getComputedStyle(i,'::before').content.replace(/^\"|\"$/g,'');i.remove();return c}",name)
    def q(text):
        pg.evaluate(f"(()=>{{const q={sr}.querySelector('#q');q.value={json.dumps(text)};q.dispatchEvent(new Event('input'))}})()"); pg.wait_for_timeout(350)
    def go(id):
        pg.evaluate(f"(()=>{{const a=document.createElement('a');a.href='#'+{json.dumps(id.replace(':','~'))};{sr}.querySelector('#page').appendChild(a);a.click()}})()"); pg.wait_for_timeout(350)
        return pg.evaluate(f"{sr}.querySelector('#page').innerText")
    h2ic=lambda: pg.evaluate(f"(()=>{{const i={sr}.querySelector('#page h2 .h-ic .gi');return i?{{c:i.textContent,col:getComputedStyle(i).color,ff:getComputedStyle(i).fontFamily}}:null}})()")
    q('scrap'); li=pg.evaluate(f"[...{sr}.querySelectorAll('#list li button')].slice(0,8).map(b=>({{id:b.dataset.id,ic:b.querySelector('.li-ic .gi')?.textContent||null}}))")
    sc=next((x for x in li if x['id']=='cur:mining_scrap'),None)
    ok('list: Scrap row shows the game icon', sc and sc['ic']==gch('mdi-dots-triangle'), li[:3])
    t=go('cur:mining_scrap'); h=h2ic()
    ok('page: same glyph as the game, live icon wins over old data', h and h['c']==gch('mdi-dots-triangle') and h['c']!=gch('mdi-close'), h)
    ok('page: game font and colour (brown)', h and 'Material Design Icons' in h['ff'] and h['col']=='rgb(121, 85, 72)' and pg.evaluate("document.fonts.check('16px \"Material Design Icons\"')"), h)
    bp=pg.evaluate("document.querySelector('#app').__vue__.$vuetify.breakpoint.name")
    ok(f'where (layout {bp}): tabs text', 'WHERE IN THE GAME' in t.upper() and 'Upgrades tab, left side.' in t and 'A window 1904 px wide' in t, t[t.upper().find('WHERE'):][:300])
    ok('where: tab icons drawn', pg.evaluate(f"{sr}.querySelectorAll('#page ul.where .gi').length")>=3)
    pg.set_viewport_size({'width':1960,'height':1000}); pg.wait_for_timeout(800)
    pg.evaluate(f"{sr}.querySelector('#refreshBtn').click()"); pg.wait_for_timeout(500)
    t=pg.evaluate(f"{sr}.querySelector('#page').innerText")
    ok('where: wide window switches to columns', 'Mine tab, middle column' in t and 'wide window: columns' in t, t[t.upper().find('WHERE'):][:250])
    t=go('card:MI-0001'); art=pg.evaluate(f"[...{sr}.querySelectorAll('#page h2 .cardart .gi')].map(i=>i.textContent)")
    ok('card: art with the 3 icons of the game card', art==[gch('mdi-hard-hat'),gch('mdi-torch'),gch('mdi-pickaxe')], art)
    ok('card: where = collection + prestige tab', 'Miners and equipment' in t and 'Depth dweller tab' in t)
    t=go('upg:mining_aluminiumHardening')
    ok('upgrade with no game icon: no icon, where with maxed note', h2ic() is None and 'maxed upgrades leave the list' in t)
    t=go('upg:village_hut'); h=h2ic(); ok('building: tent icon + only in Workers', h and h['c']==gch('mdi-tent') and 'only while Workers is open' in t)
    t=go('cur:school_goldenDust'); ok('Golden dust: top bar hourglass', 'Ancient hourglass' in t)
    t=go('cur:horde_bone'); ok('Horde bone: only in Equipment', 'only while Equipment is open' in t)
    t=go('quest:grobodal.diggingDeeper'); h=h2ic(); ok('questline: general icon', h and h['c']==gch('mdi-account-cowboy-hat'))
    t=go('cons:gem_prestigeStone'); ok('Prestige stone: every prestige tab', 'Depth dweller tab' in t and 'Auction tab' in t)
    # search still works and the tokens never leak as text
    leak=[]
    for i in ['cur:mining_scrap','upg:village_hut','card:MI-0001','cons:farm_supplementsXL','relic:stonepiercer','equip:dagger','sub:horde.1','prestige:gallery']:
        x=go(i)
        if '[[' in x or 'mdi-' in x: leak.append(i)
    ok('no raw [[mdi-…]] text on pages', not leak, leak)
    pt=[]
    for i in ['cur:mining_scrap','upg:village_hut','cons:gem_prestigeStone']: pt+=re.findall(r'\b(você|não|aba|tela|ainda)\b',go(i),re.I)
    ok('no Portuguese', not pt, pt)
    # janela separada: a fonte de ícones vai junto
    with ctx.expect_page() as pi: pg.click('#ga-dock .ga-chip:has-text("Codex")', modifiers=['Shift'])
    pw=pi.value; pw.wait_for_timeout(3000)
    r=pw.evaluate("(()=>{const i=document.querySelector('#list .li-ic .gi');return {face:!!document.getElementById('gcodex-mdi'),n:document.querySelectorAll('#list .li-ic .gi').length,ff:i?getComputedStyle(i).fontFamily:null}})()")
    r['loaded']=pw.evaluate("Promise.race([document.fonts.load('16px \"Material Design Icons\"').then(f=>f.length>0&&document.fonts.check('16px \"Material Design Icons\"')), new Promise(r=>setTimeout(()=>r(false),5000))])")
    ok('popup window: icon font copied and loaded', r['face'] and r['n']>5 and r['loaded'], r)
    pw.close()
    ok('0 dispatches', not pg.evaluate("window.__cx"))
    ok('no errors', not errs, errs[:3])
    pg.set_viewport_size({'width':1500,'height':950}); pg.wait_for_timeout(600); go('cur:mining_scrap'); q('scrap'); pg.wait_for_timeout(300); pg.screenshot(path='/home/claude/t/icons.png')
    go('card:MI-0001'); pg.screenshot(path='/home/claude/t/icons_card.png')
    b.close()
print(sum(c for _,c in R),'/',len(R))
