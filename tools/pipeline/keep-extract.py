# Extrai do jogo (build local servido em localhost:8765/gooboo) todas as fontes de "keep" (keepUpgrade):
# upgrades, relics e achievements, mais os upgrades persistentes por padrão e as recompensas por nível dos achievements.
# Saída: data/keep-sources.json (usado por tools/pipeline/keep.js). Rodar de novo quando o jogo atualizar.
import json
from playwright.sync_api import sync_playwright
SAVE=open('/mnt/user-data/uploads/7b56db8e-Gooboo_261103.txt').read().strip()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.add_init_script("localStorage.setItem('goobooSavefile',%s);"%json.dumps(SAVE))
    pg.goto('http://localhost:8765/gooboo/'); pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.meta?.globalLevel",timeout=90000)
    out=pg.evaluate("""()=>{const S=document.querySelector('#app').__vue__.$store.state;const src=[];
      for(const [k,u] of Object.entries(S.upgrade.item)){ (u.effect||[]).forEach(e=>{ if(e.type!=='keepUpgrade')return; let L=null; for(let l=1;l<=(u.cap??60);l++){try{if(e.value(l)){L=l;break}}catch{}} const un=(u.effect||[]).some(x=>x.type==='uncapUpgrade'&&x.name===e.name); src.push({kind:'upg',src:k,target:e.name,lvl:L,uncap:un}) }) }
      for(const [k,r] of Object.entries(S.relic.item)){ let ef=[]; try{ef=r.effect()||[]}catch{} ef.forEach(e=>{ if(e.type==='keepUpgrade') src.push({kind:'relic',src:k,target:e.name}) }) }
      for(const [k,a] of Object.entries(S.achievement)){ for(const [i,rs] of Object.entries(a.reward||{})) for(const r of rs) if(r.type==='keepUpgrade') src.push({kind:'ach',src:k,target:r.name,lvl:+i+1}) }
      const achRewards={}; for(const [k,a] of Object.entries(S.achievement)){ const o={}; for(const [i,r] of Object.entries(a.relic||{})) (o[+i+1]=o[+i+1]||[]).push({type:'relic',name:r}); for(const [i,rs] of Object.entries(a.reward||{})) for(const r of rs) (o[+i+1]=o[+i+1]||[]).push({type:r.type,name:r.name}); if(Object.keys(o).length) achRewards[k]=o; }
      const tinfo={}; for(const [k,u] of Object.entries(S.upgrade.item)) tinfo[k]={feature:u.feature,type:u.type,subfeature:u.subfeature};
      const def=Object.entries(S.upgrade.item).filter(([k,u])=>u.persistentDefault).map(([k,u])=>k);
      const pers=Object.entries(S.upgrade.item).filter(([k,u])=>u.persistent).map(([k])=>k);
      return {version:S.system.version??null,src,def,achRewards,tinfo}}""")
    json.dump(out,open('/home/claude/gooboo-codex/data/keep-sources.json','w'),indent=0)
    b.close()
