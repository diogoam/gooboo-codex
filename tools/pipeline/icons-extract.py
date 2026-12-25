# Extrai do jogo (build local em localhost:8765/gooboo, jogo novo) o ícone de cada coisa que o jogo desenha com ícone
# e o que é preciso para dizer onde ela aparece na tela: feature, subfeature, tipo, rótulos das abas e menus (lang en).
# Também lê dois mapas que só existem nos componentes (ícone de cada General e de cada evento).
# Saída: data/icon-index.json (usado por tools/pipeline/icons.js).
import json, os, re
from playwright.sync_api import sync_playwright
SRC = os.environ.get('GAME_SRC', '/root/gooboo/src')
LABELS = ['gooboo.features', 'gooboo.mainFeatures', 'gooboo.sideFeatures', 'gooboo.upgrades', 'gooboo.upgradesPrestige', 'gooboo.inventory', 'gooboo.feature',
  'mining.mine', 'mining.depthDweller', 'mining.enhancement.title', 'mining.smeltery',
  'village.village', 'village.offering.name', 'village.policy.name', 'village.pray', 'village.job.name', 'village.buildings',
  'horde.horde', 'horde.heirloom.tabName', 'horde.battlePass.name', 'horde.souls', 'horde.equipment.name', 'horde.tower.name',
  'farm.farm', 'gallery.gallery', 'gallery.shapes.name', 'gallery.shapes.upgrades', 'gallery.auction',
  'relic.relics', 'relic.museum', 'school.school', 'school.library', 'event.calendar', 'event.rewards', 'card.cardPack', 'card.cardsSuffix',
  'hourglass.title']
JS = r"""(labels)=>{const v=document.querySelector('#app').__vue__;const S=v.$store.state;const L=v.$vuetify.lang;const en=L.locales.en;
const t=k=>{try{const x=L.t('$vuetify.'+k);return typeof x==='string'&&!x.startsWith('$vuetify')?x:null}catch{return null}};
const lab={};for(const k of labels)lab[k]=t(k);
for(const f of [...Object.keys(S.system.features),'meta']) lab['feature.'+f]=t('feature.'+f);
for(const e of Object.keys(en.event||{})) if(t('event.'+e+'.name')) lab['event.'+e+'.name']=t('event.'+e+'.name');
for(const g of Object.keys(S.general)) lab['general.'+g+'.name']=t('general.'+g+'.name');
const ic=(o)=>Object.fromEntries(Object.entries(o||{}).map(([k,x])=>[k,{icon:x.icon||null,color:x.color||null}]));
const feats={};for(const [k,f] of Object.entries(S.system.features)) feats[k]={icon:f.icon,main:!!f.main,subs:f.subfeatures||[],subNames:(en.subfeature?.[k])||null};
const cur={};for(const [k,c] of Object.entries(S.currency)) cur[k]={icon:c.icon,color:c.color,feature:c.feature,type:c.type,subtype:c.subtype||null};
const cons={};for(const [k,c] of Object.entries(S.consumable)) cons[k]={icon:c.icon,color:c.color||null};
const upg={};for(const [k,u] of Object.entries(S.upgrade.item)) upg[k]={icon:u.icon||null,feature:u.feature,subfeature:u.subfeature||0,type:u.type,subtype:u.subtype||null};
const card={};for(const [k,c] of Object.entries(S.card.card)) card[k]={color:c.color,icons:c.icons||[],feature:c.feature,collection:c.collection||null};
const pack={};for(const [k,p] of Object.entries(S.card.pack)) pack[k]={feature:p.feature||null};
const ach={};for(const [k,a] of Object.entries(S.achievement)) ach[k]={feature:a.feature};
const book={};for(const [k,b] of Object.entries(S.school.book)) book[k]={feature:b.feature,subfeature:b.subfeature||0};
const relic={};for(const [k,r] of Object.entries(S.relic.item)) relic[k]={icon:r.icon,color:r.color||null,feature:r.feature||[]};
return {version:S.system.version??null,labels:lab,feats,cur,cons,upg,card,pack,ach,book,relic,
 crop:ic(S.farm.crop),gene:ic(S.farm.gene),fbuild:ic(S.farm.building),idea:ic(S.gallery.idea),shape:Object.fromEntries(Object.entries(S.gallery.shape).map(([k,x])=>[k,{icon:x.icon,color:x.color||null,special:!!x.isSpecial}])),
 mineSub:{ore:Object.keys(S.mining.ingredient||{}),bar:Object.keys(S.mining.enhancement||{})},
 area:ic(S.horde.area),class:ic(S.horde.fighterClass),heir:ic(S.horde.heirloom),equip:ic(S.horde.items),sigil:ic(S.horde.sigil),trinket:ic(S.horde.trinket),
 glyph:ic(S.relic.glyph),tre:ic(S.treasure.effect),craft:ic(S.village.crafting),policy:ic(S.village.policy),
 beacon:Object.fromEntries(Object.entries(S.mining.beacon).map(([k,b])=>[k,{color:b.color}])),
 smelt:Object.fromEntries(Object.entries(S.mining.smeltery).map(([k,s])=>[k,{output:s.output}])),
 enh:Object.keys(S.mining.enhancement||{}),offer:Object.keys(S.village.offering||{}),job:Object.keys(S.village.job||{}),
 tower:Object.keys(S.horde.tower||{}),subject:Object.keys(S.school.subject||{}),general:Object.keys(S.general),
 note:Object.fromEntries(Object.entries(S.note).map(([k,n])=>[k,{feature:n.feature}])),
 quest:Object.fromEntries(Object.entries(S.general).flatMap(([g,G])=>Object.keys(G.quests).map(q=>[g+'.'+q,{general:g}])))}}"""
def srcmap(path, start):
    s = open(os.path.join(SRC, path)).read()
    i = s.index(start)
    block = s[i:s.index('}', i)]
    return dict(re.findall(r"(\w+): *'(mdi-[\w-]+)'", block))
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    pg.goto('http://localhost:8765/gooboo/'); pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.farm?.crop", timeout=90000)
    d = pg.evaluate(JS, LABELS)
    b.close()
d['generalIcon'] = srcmap('components/view/General.vue', 'generalIcon: {')
d['eventIcon'] = srcmap('components/view/Event.vue', 'eventIcon: {')
json.dump(d, open('/home/claude/gooboo-codex/data/icon-index.json', 'w'), indent=0)
print({k: (len(v) if hasattr(v, '__len__') else v) for k, v in d.items()})
print({k: v for k, v in d['labels'].items() if v is None})
