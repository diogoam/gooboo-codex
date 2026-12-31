# Extrai do jogo (build local em localhost:8765/gooboo, jogo novo) as coisas de cada evento que ainda não tinham verbete:
# Snowdown (itens, produtores, pets), Bloom (flores, genes), Cinders (velas), Summer festival (buildings, terrenos),
# Weather chaos (peixes, varas, iscas, locais, clima) e Night hunt (poções). Nomes e textos vêm do lang en do jogo;
# funções (efeito, preço, tempo) são avaliadas em alguns níveis. Saída: data/event-index.json (usado por tools/pipeline/events.js).
import json
from playwright.sync_api import sync_playwright
JS = r"""()=>{const v=document.querySelector('#app').__vue__;const S=v.$store.state;const en=v.$vuetify.lang.locales.en;const E=en.event;
const T=(f,...a)=>{try{const r=f(...a);return (typeof r==='number'&&!isFinite(r))?null:r}catch{return null}};
const effs=(list,lvls)=>(list||[]).map(e=>({name:e.name,type:e.type,v:lvls.map(l=>typeof e.value==='function'?T(e.value,l):e.value)}));
const multName=n=>{try{const t=v.$vuetify.lang.t('$vuetify.mult.'+n);return t&&!t.startsWith('$vuetify')?t:null}catch{return null}};
const out={mult:{}};const seen=n=>{if(!(n in out.mult))out.mult[n]=multName(n)};
// Snowdown
out.sd={};for(const [k,i] of Object.entries(S.snowdown.item)){const L=E.snowdown.item?.[k]||{};const lv=i.type==='producer'?[1,2,3,5,10]:[1,2,3];
 out.sd[k]={type:i.type,icon:i.icon,max:i.max,name:L.name||null,desc:L.description||'',effect:effs(i.effect,lv),lvls:lv,pet:S.snowdown.pet[k]||null,petName:E.snowdown.fighter?.[k]||null};out.sd[k].effect.forEach(e=>seen(e.name))}
out.sdConst={fightCost:8,rerollCost:30};
// Bloom
out.bf={};for(const [k,f] of Object.entries(S.bloom.flower))out.bf[k]={icon:f.icon,color:f.color,baseValue:f.baseValue,humusPrice:f.humusPrice,tokens:f.tokens,unlock:f.unlock,name:E.bloom.flower?.[k]||k};
out.bg={};for(const [k,g] of Object.entries(S.bloom.gene))out.bg[k]={icon:g.icon,name:E.bloom.gene?.[k]?.name||k,desc:E.bloom.gene?.[k]?.description||''};
// Cinders
out.cc={};for(const [k,c] of Object.entries(S.cinders.candle))out.cc[k]={icon:c.icon,cost:c.cost,duration:c.duration,soot:c.soot,lightMult:c.lightMult,name:E.cinders.candle?.[k]||k};
// Summer festival
out.sfb={};for(const [k,b] of Object.entries(S.summerFestival.building)){const L=E.summerFestival.building?.[k]||{};
 out.sfb[k]={icon:b.icon,shape:b.shape,name:L.name||k,desc:L.description||'',price:[0,1,2].map(l=>T(b.price,l)),time:[0,1,2].map(l=>T(b.timeNeeded,l)),effect:effs(b.effect,[0,1,2]),maxLevel:b.maxLevel,maxAmount:b.maxAmount,stageLevel:b.stageLevel,
 action:Object.fromEntries(Object.entries(b.action||{}).map(([a,x])=>[a,{icon:x.icon,name:L.action?.[a]||a,input:x.input,output:x.output,minLevel:x.minLevel??0,speedFrom:Math.max(1,x.minLevel??0),speed:[0,1,2].map(i=>Math.max(1,x.minLevel??0)+i).filter(l=>b.maxLevel==null||l<=b.maxLevel).map(l=>typeof x.speed==='function'?T(x.speed,l-1):x.speed)}]))};}
out.sfEff=E.summerFestival.buildingEffect||{};out.sfPos=E.summerFestival.tilePos||{};
out.sft={};for(const [k,c] of Object.entries(S.summerFestival.cellType))out.sft[k]={icon:c.icon,color:c.color,produces:c.produces,isLand:c.isLand,terraform:c.terraform,name:E.summerFestival.tile?.[k]||k};
out.sftLand=E.summerFestival.tile?.land||'Land';
// Weather chaos
const W=S.weatherChaos;
out.wf={};for(const [k,f] of Object.entries(W.fish))out.wf[k]={icon:f.icon,iconSize:f.iconSize,color:f.color,size:f.size,location:f.location,minPower:f.minPower,weight:f.weight,sun:f.sun,rain:f.rain,snow:f.snow,thunder:f.thunder,wind:f.wind,name:E.weatherChaos.fish?.[k]||k};
out.wr={};for(const [k,r] of Object.entries(W.fishingRod)){out.wr[k]={icon:r.icon,ownedDefault:r.ownedDefault,effect:effs(r.effect,[0]),name:E.weatherChaos.fishingRod?.[k]||k};out.wr[k].effect.forEach(e=>seen(e.name))}
out.wrLabel=E.weatherChaos.fishingRod?.name||'Fishing rod';
out.wb={};for(const [k,b] of Object.entries(W.bait)){out.wb[k]={icon:b.icon,stackSize:b.stackSize,effect:effs(b.effect,[0]),name:E.weatherChaos.bait?.[k]||k};out.wb[k].effect.forEach(e=>seen(e.name))}
out.wl={};for(const [k,l] of Object.entries(W.location)){out.wl[k]={ownedDefault:l.ownedDefault,next:l.next,effect:effs(l.effect,[0]),name:E.weatherChaos.location?.[k]||k};out.wl[k].effect.forEach(e=>seen(e.name))}
out.ww={};for(const [k,w] of Object.entries(W.weather))out.ww[k]={icon:w.icon,next:w.next,sun:w.sun,rain:w.rain,snow:w.snow,thunder:w.thunder,wind:w.wind};
out.wcond=W.condition;
out.wConst={baitCost:90,rodCostBase:400,rodCostStep:150};
// Night hunt
out.np={};for(const [k,p] of Object.entries(S.nightHunt.potion)){out.np[k]={color:p.color,recipeSeed:p.recipeSeed,effect:effs(p.effect,[1,2,3]),name:E.nightHunt.potion?.[k]||k};out.np[k].effect.forEach(e=>seen(e.name))}
out.sfb&&Object.values(out.sfb).forEach(b=>b.effect.forEach(e=>seen(e.name)));
out.curName=Object.fromEntries(Object.keys(S.currency).filter(k=>k.startsWith('event_')||k.startsWith('gem_')).map(k=>[k,(()=>{try{return v.$vuetify.lang.t('$vuetify.currency.'+k+'.name')}catch{return k}})()]));
return out}"""
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    pg.goto('http://localhost:8765/gooboo/'); pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.farm?.crop", timeout=90000)
    d = pg.evaluate(JS); b.close()
json.dump(d, open('/home/claude/gooboo-codex/data/event-index.json', 'w'), indent=0)
print({k: len(v) if hasattr(v, '__len__') else v for k, v in d.items()})
