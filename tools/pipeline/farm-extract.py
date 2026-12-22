# Extrai do jogo (build local em localhost:8765/gooboo, jogo novo) fertilizantes e crops especiais:
# tipo, efeitos, preço, de onde vem (upgrade findConsumable, rare drop), quanto cada plantio gasta (cropFertilizerCost)
# e os dados das crops especiais. Saída: data/farm-index.json (usado por tools/pipeline/farm.js).
import json
from playwright.sync_api import sync_playwright
JS = r"""()=>{const v=document.querySelector('#app').__vue__;const S=v.$store.state;const G=v.$store.getters;
const fert={}; for(const [k,f] of Object.entries(S.farm.fertilizer)){ const c=S.consumable['farm_'+k]||{}; fert[k]={type:f.type,effect:f.effect,found:!!c.found,price:c.price||null,from:[],drops:[]}; }
for(const [k,u] of Object.entries(S.upgrade.item)) for(const e of u.effect||[]) if(e.type==='findConsumable'&&e.name.startsWith('farm_')){ const n=e.name.slice(5); if(fert[n]){ let L=null; for(let l=1;l<=(u.cap??10);l++){try{if(e.value(l)){L=l;break}}catch{}} fert[n].from.push({upg:k,lvl:L}); } }
const crops={}; for(const [k,c] of Object.entries(S.farm.crop)){ for(const r of c.rareDrop||[]) if(r.type==='consumable'&&r.name.startsWith('farm_')&&fert[r.name.slice(5)]) fert[r.name.slice(5)].drops.push({crop:k,chance:r.chance,value:r.value});
  crops[k]={type:c.type,grow:c.grow,giantGrow:c.giantGrow??null,giantMult:c.giantMult??null,baseExp:c.baseExp,cost:c.cost||{},fc:G['farm/cropFertilizerCost'](k,false),fcGiant:G['farm/cropFertilizerCost'](k,true),special:(c.specialEffect||[]).map(e=>({name:e.name,type:e.type,v1:e.value(1),v10:e.value(10)})),expNext:[0,1,5,10].map(l=>c.type!=='special'?Math.ceil(c.baseExp*Math.pow(1.785,l)):Math.ceil(c.baseExp*(l*0.25+1)*Math.pow(1.15,l)))}; }
return {version:S.system.version??null,fert,crops}}"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.goto('http://localhost:8765/gooboo/'); pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.farm?.crop",timeout=90000)
    json.dump(pg.evaluate(JS),open('/home/claude/gooboo-codex/data/farm-index.json','w'),indent=0)
    b.close()
