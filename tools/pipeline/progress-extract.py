# Extrai do jogo (build local em localhost:8765/gooboo, jogo novo) todas as recompensas por progresso de cada subfeature:
# o que cada recorde (depth, zone, battle pass, nível de crop, torres, crafting…) e cada nível de upgrade destrava.
# Saída: data/progress-rewards.json (usado por tools/pipeline/progress.js e, ao vivo, pela página da subfeature).
# Rodar de novo quando o jogo atualizar. Limiares "hardcoded" abaixo conferidos no código v1.6.3:
#   js/modules/mining.js (packs a 260/350 m), store/horde.js checkZoneUnlocks (zonas e torres), store/farm.js
#   (genes por nível de crop, packs por moeda nova, Golden rose), store/gallery.js (pack no 1º teal), js/modules/village.js
#   (Village prestige com 50 de faith total), store/horde.js battlePassEffectAtLevel (×1,3 / ×1,4 / ×1,2 por nível comum).
import json
from playwright.sync_api import sync_playwright
JS = r"""()=>{
const v=document.querySelector('#app').__vue__; const S=v.$store.state; const G=v.$store.getters;
const out={version:S.system.version??null, subs:{}};
const T=(k,label,live)=>{const t={key:k,label,live,items:[]};return t};
const add=(t,need,show,r)=>{let it=t.items.find(x=>x.need===need&&x.show===show); if(!it){it={need,show,r:[]};t.items.push(it)} it.r.push(r)};
const sub=(f,i)=>(out.subs[f+'.'+i]=out.subs[f+'.'+i]||{tracks:[]});
const EFF={unlock:'unl',villageJob:'job',villageCraft:'craft',farmSeed:'crop',farmBuilding:'fbuild',farmBuildingPremium:'fbuild',findConsumable:'cons',gainConsumable:'cons',galleryShape:'shape',galleryIdea:'idea'};
const effR=e=>EFF[e.type]?{t:EFF[e.type],id:e.name}:(e.type==='farmTile'?{t:'text',x:'one more farm field tile'}:(['mult','base','bonus'].includes(e.type)?{t:e.type,id:e.name,v:typeof e.value==='number'?e.value:null}:null));
// 1. upgrades gated by a record (requirementStat)
const reqTracks={};
const reqLabel={mining_maxDepth0:['mining',0,'Record depth (Ore mine)'],mining_maxDepth1:['mining',1,'Record depth (Gas giant)'],mining_depthDwellerCap0:['mining',0,'Depth dweller record (Ore mine)'],mining_depthDwellerCap1:['mining',1,'Depth dweller record (Gas giant)'],horde_maxZone:['horde',0,'Record zone'],custom_hordeBattlepass:['horde',1,'Battle pass level'],farm_seedBox:['farm',0,'Seed box level']};
const live={mining_maxDepth0:{kind:'stat',key:'mining_maxDepth0'},mining_maxDepth1:{kind:'stat',key:'mining_maxDepth1'},mining_depthDwellerCap0:{kind:'stat',key:'mining_depthDwellerCap0'},mining_depthDwellerCap1:{kind:'stat',key:'mining_depthDwellerCap1'},horde_maxZone:{kind:'stat',key:'horde_maxZone'},custom_hordeBattlepass:{kind:'bp'},farm_seedBox:{kind:'upgBest',key:'farm_seedBox'}};
const track=(st)=>{ if(reqTracks[st]) return reqTracks[st]; const [f,i,l]=reqLabel[st]; const t=T(st,l,live[st]); sub(f,i).tracks.push(t); return reqTracks[st]=t; };
for(const [k,u] of Object.entries(S.upgrade.item)){ if(!u.requirementStat||!reqLabel[u.requirementStat]) continue; add(track(u.requirementStat),u.requirementValue,u.requirementValue,{t:'upg',id:k,x:u.type==='prestige'?'prestige upgrade':null}); }
// 2. Mining: ores, gases, rare earths, packs, notes
{ const t=track('mining_maxDepth0'); for(const [k,o] of Object.entries(S.mining.ingredient)) add(t,o.minDepth,o.minDepth,{t:'cur',id:'mining_'+k,x:'starts to drop'});
  for(const [k,d] of [['granite',50],['salt',70],['coal',90],['sulfur',110],['niter',130],['obsidian',150],['deeprock',275]]) add(t,d,d,{t:'cur',id:'mining_'+k,x:'rare earth starts to drop'});
  add(t,261,260,{t:'unl',id:'miningAdvancedCardPack'}); add(t,351,350,{t:'unl',id:'miningLuxuryCardPack'});
  const t1=track('mining_maxDepth1'); for(const [k,d] of Object.entries(S.mining.gas)) add(t1,d,d,{t:'cur',id:'mining_'+k,x:'gas starts to drop'});
  for(const [k,d] of [['limestone',2],['moonshard',20],['phosphorus',150]]) add(t1,d,d,{t:'cur',id:'mining_'+k,x:'rare earth starts to drop'}); }
// 3. Horde zone: hardcoded unlocks, towers, equipment, heirlooms, sigils
{ const t=track('horde_maxZone');
  for(const [n,u,x] of [[6,'hordeEquipment'],[21,'hordePrestige'],[25,'hordeDamageTypes'],[31,'hordeHeirlooms'],[45,'hordeRaidboss','and 10 raid keys'],[75,'hordeEquipmentMastery'],[140,'hordeBrickTower','and 3 tower keys'],[170,'hordeFireTower','and 3 tower keys'],[200,'hordeIceTower','and 3 tower keys'],[245,'hordeDangerTower','and 3 tower keys'],[290,'hordeToxicTower','and 3 tower keys'],[350,'hordeForestTower','and 3 tower keys']]) add(t,n,n-1,{t:'unl',id:u,x:x||null});
  for(const [k,e] of Object.entries(S.horde.items)) if(!e.unlock&&e.findZone) add(t,e.findZone,e.findZone,{t:'equip',id:k,x:'can drop'});
  for(const [k,h] of Object.entries(S.horde.heirloom)){ const tw=Object.values(S.horde.tower).some(x=>(x.heirlooms||[]).includes(k)); if(!tw){const z=Math.max(31,h.minZone||0); add(t,z,z,{t:'heir',id:k,x:'can drop'})} }
  for(const [k,s] of Object.entries(S.horde.sigil||{})) if(s.minZone!==null&&isFinite(s.minZone??NaN)&&s.minZone>0) add(t,s.minZone,s.minZone,{t:'sigil',id:k,x:'enemies can have it'}); }
// towers: floor rewards
for(const [k,tw] of Object.entries(S.horde.tower)){ const t=T('tower_'+k,'Tower floor: '+k,{kind:'tower',key:k}); t.tower=k; for(const [fl,r] of Object.entries(tw.reward||{})){ const rr=effR(r); if(rr) add(t,+fl,+fl,rr);} sub('horde',0).tracks.push(t); }
// 4. battle pass
{ const t=track('custom_hordeBattlepass'); for(const [l,e] of Object.entries(S.horde.battlePassEffect)) for(const x of e.effect){ if(x.type==='unlock') add(t,+l,+l,{t:'unl',id:x.name}); else if(x.type==='text') add(t,+l,+l,{t:'text',x:x.name==='hordeBattlePassUpgrade'?'one more battle pass upgrade slot':x.name==='hordeBattlePassPrestigeUpgrade'?'one more battle pass prestige upgrade slot':x.name}); else { const rr=effR(x); if(rr) add(t,+l,+l,rr);} }
  t.note='Every other level gives, in turn: ×1.3 Horde attack and health, ×1.4 bone and blood gain, ×1.2 corrupted soul and courage gain (each step multiplies the one before).'; }
// areas: final bosses
{ const t=T('areas','Horde Classes areas: final bosses',{kind:'areas'}); for(const [k,a] of Object.entries(S.horde.area)) for(const [z,zo] of Object.entries(a.zones||{})) if(zo.reward){ t.items.push({need:null,show:k,area:k,zone:z,r:[{t:'unl',id:zo.reward,x:'beat the final boss of '+k}]}) } sub('horde',1).tracks.push(t); }
// 5. farm: genes by crop level, packs
{ const t=T('cropLevel','Highest crop level',{kind:'cropMax'}); const gl={1:['yield','gold','exp','rareDrop'],5:['grow','overgrow','mutate','grass'],10:['dna','gnome','lonely','fertile'],15:['mystery','conversion','prestige','rareDropChance'],20:['lucky','finalize','selfless','unyielding'],25:['teamwork','hunter','patient']};
  for(const [l,gs] of Object.entries(gl)){ add(t,+l,+l,{t:'unl',id:'farmGeneLevel'+l}); for(const g of gs) add(t,+l,+l,{t:'gene',id:g,x:'gene unlocks'}); }
  sub('farm',0).tracks.push(t);
  const f=T('farmFirst','First time you get…',{kind:'flags'}); f.items.push({need:null,show:'first Ladybug',r:[{t:'unl',id:'farmAdvancedCardPack',x:'gain {{cur:farm_ladybug}} once',flag:'farmAdvancedCardPack'}]},{need:null,show:'first Bee',r:[{t:'unl',id:'farmLuxuryCardPack',x:'gain {{cur:farm_bee}} once',flag:'farmLuxuryCardPack'}]},{need:null,show:'first Small seed',r:[{t:'unl',id:'farmSeedCardPack',x:'gain {{cur:farm_smallSeed}} once',flag:'farmSeedCardPack'}]},{need:null,show:'Golden rose level 1',r:[{t:'unl',id:'farmPowerCardPack',x:'{{crop:goldenRose}} reaches level 1',flag:'farmPowerCardPack'}]}); sub('farm',0).tracks.push(f); }
// 6. gallery / village single triggers
{ const g=T('galleryFirst','First time you…',{kind:'flags'}); g.items.push({need:null,show:'first teal',r:[{t:'unl',id:'galleryAdvancedCardPack',x:'convert to {{cur:gallery_teal}} once',flag:'galleryAdvancedCardPack'}]}); sub('gallery',0).tracks.push(g);
  const vf=T('village_faith','Faith gained in total',{kind:'stat',key:'village_faith'}); add(vf,50,50,{t:'unl',id:'villagePrestige'}); sub('village',0).tracks.push(vf);
  const vl=T('villageFirst','First time you…',{kind:'flags'}); vl.items.push({need:null,show:'first loot',r:[{t:'unl',id:'villageLoot',x:'get loot from an explorer once',flag:'villageLoot'}]}); sub('village',0).tracks.push(vl); }
// 7. crafting milestones (Crafters guild)
for(const [k,c] of Object.entries(S.village.crafting)){ const t=T('craft_'+k,'Crafted: '+k,{kind:'crafted',key:k}); t.craft=k; for(const [n,m] of Object.entries(c.milestone||{})){ const r=m.type==='villageCraft'?{t:'craft',id:m.name}:m.type==='changeStat'?{t:'text',x:(m.name==='timeNeeded'?'craft time becomes '+m.value+' s':m.name==='value'?'sell value becomes '+m.value:m.name+' '+m.value)}:(effR(m)||{t:'text',x:m.type+' '+m.name}); add(t,+n,+n,r); add(t,+n,+n,{t:'text',x:'+1 Global level'}); } if(t.items.length) sub('village',1).tracks.push(t); }
// 8. upgrade levels that unlock things (buildings, upgrades), per subfeature
const lvT={};
for(const [k,u] of Object.entries(S.upgrade.item)){ if(!['mining','village','horde','farm','gallery'].includes(u.feature)) continue; for(const e of u.effect||[]){ if(!EFF[e.type]&&e.type!=='farmTile') continue; let L=null,prev=null; const max=u.cap??40; for(let l=1;l<=max;l++){ let val=null; try{val=e.value(l)}catch{} if(val&&val!==prev){ const key=u.feature+'.'+(u.subfeature||0); const t=lvT[key]||(lvT[key]=T('upgLevels','Upgrade and building levels',{kind:'upgLevel'})); t.items.push({need:l,show:l,upg:k,r:[effR(e)]}); break; } prev=val; } } }
for(const [key,t] of Object.entries(lvT)){ const [f,i]=key.split('.'); sub(f,+i).tracks.push(t); }
// 8b. upgrades opened by a custom requirement (unlock, first color, shape, heirloom, another upgrade's level, a record)
{ const recTrack={mining_maxDepth0:1,mining_maxDepth1:1,horde_maxZone:1};
  const parse=src=>{ const body=src.replace(/^[^{]*\{\s*return\s*/,'').replace(/\}\s*$/,''); const conds=[]; let rest=body;
    const R=[[/[\w$.]*state\.unlock\.(\w+)\.(?:use|see)/g,m=>({k:'unl',id:m[1]})],
             [/[\w$.]*state\.stat(?:\.([\w-]+)|\["([\w-]+)"\])\.total\s*(>=|>)\s*([\d.e+]+)/g,m=>({k:'stat',id:m[1]||m[2],need:m[3]==='>'?+m[4]+(+m[4]===0?0:1):+m[4],first:m[3]==='>'&&+m[4]===0})],
             [/[\w$.]*state\.upgrade\.item\.(\w+)\.(?:level|highestLevel|bought)\s*(>=|>)\s*(\d+)/g,m=>({k:'upg',id:m[1],need:m[2]==='>'?+m[3]+1:+m[3]})],
             [/[\w$.]*state\.gallery\.shape\.(\w+)\.unlocked/g,m=>({k:'shape',id:m[1]})],
             [/[\w$.]*state\.horde\.heirloom\.(\w+)\.amount\s*>\s*0/g,m=>({k:'heir',id:m[1]})]];
    for(const [re,f] of R){ rest=rest.replace(re,(...m)=>{conds.push(f(m));return 'C'}); }
    return /^(C(&&C)*)$/.test(rest.replace(/[\w$]+\.C/g,'C').replace(/\s/g,''))?conds:null; };
  const opens={};
  for(const [k,u] of Object.entries(S.upgrade.item)){
    if(!['mining','village','horde','farm','gallery'].includes(u.feature)||u.requirementStat) continue;
    const src=String(u.requirement); let conds; const pm=src.match(/^requirement\(\w+\)\{return\s*[\w$.]*state\.upgrade\.item\.(\w+)\.level\s*>=\s*\w+\s*\+\s*1\s*\}$/); if(pm) conds=[{k:'upg',id:pm[1],need:1,each:true}]; else if(/^requirement\(\w+\)/.test(src)) continue; else conds=parse(src); if(!conds||!conds.length) continue;
    const key=u.feature+'.'+(u.subfeature||0);
    if(conds.length===1&&conds[0].k==='stat'&&recTrack[conds[0].id]){ add(track(conds[0].id),conds[0].need,conds[0].need,{t:'upg',id:k,x:u.type==='prestige'?'prestige upgrade':null}); continue; }
    const sig=JSON.stringify(conds); const t=opens[key]||(opens[key]=T('opens','What opens upgrades',{kind:'opens'}));
    let it=t.items.find(x=>JSON.stringify(x.conds)===sig); if(!it){it={need:null,show:null,conds,r:[]};t.items.push(it);} it.r.push({t:'upg',id:k,x:u.type==='prestige'?'prestige upgrade':(u.type==='premium'?'gem upgrade':null)});
  }
  for(const [key,t] of Object.entries(opens)){ const [f,i]=key.split('.'); sub(f,+i).tracks.push(t); } }
// 9. GL part → books; achievements of the feature
for(const [k,b] of Object.entries(S.school.book)){ const t0=sub(b.feature,b.subfeature||0); let t=t0.tracks.find(x=>x.key==='books'); if(!t){t=T('books','This part of your Global level',{kind:'glPart',key:b.feature+'_'+(b.subfeature||0)}); t0.tracks.push(t);} add(t,b.minGL,b.minGL,{t:'book',id:k,x:'School book shows up'}); }
out.ach={}; for(const [k,a] of Object.entries(S.achievement)) if(['mining','village','horde','farm','gallery'].includes(a.feature)) (out.ach[a.feature]=out.ach[a.feature]||[]).push(k);
for(const s of Object.values(out.subs)) for(const t of s.tracks) t.items.sort((a,b)=>(a.need??0)-(b.need??0));
// 10. unlocks of the main features that nothing grants in this version (no record, upgrade, relic, achievement or GL gives them)
{ const cov=new Set(Object.keys(S.meta.globalLevelUnlocks));
  for(const s2 of Object.values(out.subs)) for(const t of s2.tracks) for(const it of t.items) for(const r of it.r) if(r&&r.t==='unl') cov.add(r.id);
  for(const r of Object.values(S.relic.item)){let ef=[];try{ef=r.effect()||[]}catch{} for(const e of ef) if(e.type==='unlock') cov.add(e.name);}
  for(const a of Object.values(S.achievement)) for(const rs of Object.values(a.reward||{})) for(const r of rs) if(r.type==='unlock') cov.add(r.name);
  for(const u of Object.values(S.upgrade.item)) for(const e of u.effect||[]) if(e.type==='unlock') cov.add(e.name);
  const where=k=>{ for(const [c,x] of Object.entries(S.horde.fighterClass)) if(x.unlock===k) return ['horde.1','class:'+c]; const off=Object.entries(S.village.offering).filter(([o,x])=>x.unlock===k).map(([o])=>'offer:'+o); if(off.length) return ['village.0',off.join(',')]; return null; };
  for(const k of Object.keys(S.unlock)){ if(cov.has(k)) continue; const w=where(k); if(!w) continue; const s2=sub(...w[0].split('.').map((x,i)=>i?+x:x)); for(const id of w[1].split(',')) (s2.unobtainable=s2.unobtainable||[]).push({unl:k,id}); } }
return out}"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.goto('http://localhost:8765/gooboo/'); pg.wait_for_function("document.querySelector('#app')?.__vue__?.$store?.state?.system?.features",timeout=90000)
    out=pg.evaluate(JS)
    json.dump(out,open('/home/claude/gooboo-codex/data/progress-rewards.json','w'),indent=0)
    b.close()
