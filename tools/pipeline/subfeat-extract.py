# Extrai do jogo (build local em localhost:8765/gooboo) o que pertence a cada subfeature: nome, unlock, parte do GL,
# upgrades por tipo (campo `subfeature` do upgrade), moedas que esses upgrades custam, ores/gases do Mining.
# Saída: data/subfeature-index.json (usado por tools/pipeline/subfeat.js). Rodar de novo quando o jogo atualizar.
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.goto('http://localhost:8765/gooboo/'); pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.system?.features",timeout=90000)
    out=pg.evaluate("""()=>{const v=document.querySelector('#app').__vue__;const S=v.$store.state;const en=v.$vuetify.lang.locales.en;const res={version:S.system.version??null,subs:[]};
      for(const f of ['mining','village','horde','farm','gallery']){const F=S.system.features[f];const n=1+F.subfeatures.length;
        for(let i=0;i<n;i++){const ups={};const cur=new Set();
          for(const [k,u] of Object.entries(S.upgrade.item)){ if(u.feature!==f||(u.subfeature||0)!==i) continue; (ups[u.type]=ups[u.type]||[]).push(k); if(u.type==='prestige'||u.type==='premium') continue; let pr={}; try{pr=u.price(0)||{}}catch{} Object.keys(pr).forEach(c=>cur.add(c)); }
          res.subs.push({f,i,name:en.subfeature?.[f]?.[i]??null,unlock:i?F.subfeatures[i-1]:null,glPart:S.meta.globalLevelList.includes(f+'_'+i)?f+'_'+i:null,glLabel:en.globalLevel?.[f+'_'+i]??null,ups,cur:[...cur].sort()});
        }}
      res.ores=Object.keys(S.mining.ingredient||{}); res.gases=Object.keys(S.mining.gas||{});
      return res}""")
    json.dump(out,open('/home/claude/gooboo-codex/data/subfeature-index.json','w'),indent=0)
    b.close()
