// event-places.js — onde fica cada parte de cada evento na tela (usado por icons.js e events.js).
// Lido de components/view/Event.vue (v1.6.3): bloco xlOnly (janela ≥ 1904 px, colunas) e bloco mdAndUp (abas).
//   cinders/bloom: aba do evento = inventário | upgrades (os dois layouts).
//   weatherChaos: xl = status (clima, local, varas, iscas, peixes) | inventário | upgrades; md = aba do evento (status) + aba Inventory (inventário | upgrades).
//   summerFestival: xl = ilha | inventário; md = aba do evento (ilha) + aba Inventory; upgrades numa aba Upgrades nos dois.
//   nightHunt: xl = inventário | poções | upgrades; md = aba do evento (inventário) + aba Upgrades (poções | upgrades).
//   snowdown: xl = itens | inventário + luta | upgrades; md = aba do evento (itens | luta) + aba Inventory (inventário | upgrades).
// O token de cada evento aparece no inventário do evento; a aba Rewards é onde ele é gasto.
module.exports = (I) => {
  const LB = I.labels, ico = i => i ? `[[${i}]]` : '';
  const evName = ev => LB['event.' + ev + '.name'] || ev;
  const evTab = ev => `${ico(I.eventIcon[ev])} **${evName(ev)}** tab`;
  const INV = `${ico('mdi-inbox')} **${LB['gooboo.inventory'] || 'Inventory'}** tab`, UPG = `${ico('mdi-arrow-up-bold')} **${LB['gooboo.upgrades'] || 'Upgrades'}** tab`;
  const W = (xl, md) => ({ xl, md });
  const PL = {
    cinders: { inv: W(`${evTab('cinders')}, left side`, `${evTab('cinders')}, left side`), upg: W(`${evTab('cinders')}, right column`, `${evTab('cinders')}, right side`) },
    bloom: { inv: W(`${evTab('bloom')}, left side`, `${evTab('bloom')}, left side`), upg: W(`${evTab('bloom')}, right column`, `${evTab('bloom')}, right side`) },
    weatherChaos: { main: W(`${evTab('weatherChaos')}, left half`, evTab('weatherChaos')), inv: W(`${evTab('weatherChaos')}, middle column`, `${INV}, left side`), upg: W(`${evTab('weatherChaos')}, right column`, `${INV}, right side`) },
    summerFestival: { main: W(`${evTab('summerFestival')}, left half`, evTab('summerFestival')), inv: W(`${evTab('summerFestival')}, right half`, INV), upg: W(UPG, UPG) },
    nightHunt: { inv: W(`${evTab('nightHunt')}, left half`, evTab('nightHunt')), potion: W(`${evTab('nightHunt')}, middle column`, `${UPG}, left side`), upg: W(`${evTab('nightHunt')}, right column`, `${UPG}, right side`) },
    snowdown: { main: W(`${evTab('snowdown')}, left column`, `${evTab('snowdown')}, left side`), fight: W(`${evTab('snowdown')}, middle column (below the inventory)`, `${evTab('snowdown')}, right side`), inv: W(`${evTab('snowdown')}, middle column`, `${INV}, left side`), upg: W(`${evTab('snowdown')}, right column`, `${INV}, right side`) },
  };
  const start = `${ico('mdi-apps')} **${LB['gooboo.features']}** → ${LB['gooboo.sideFeatures']} → ${ico(I.feats.event?.icon)} **${LB['feature.event']}** → `;
  const tail = ` (only while the event runs; the ${ico('mdi-calendar')} **${LB['event.calendar']}** tab shows when)`;
  // linha "onde" de uma parte de um evento: { xl: [..], md: [..] }
  const place = (ev, part, what) => {
    const p = PL[ev]?.[part] || PL[ev]?.main || PL[ev]?.inv || W(evTab(ev), evTab(ev));
    const one = s => `${start}${s}${what ? ': ' + what : ''}${tail}.`;
    return { xl: [one(p.xl)], md: [one(p.md)] };
  };
  const rewards = () => `the ${ico('mdi-store')} **${LB['event.rewards']}** tab`;
  return { place, rewards, PL };
};
