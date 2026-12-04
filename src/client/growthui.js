// The Trainer's window: Training (gold -> permanent ranks), the Bestiary (kills -> tiers) and, for crafters and merchants, the Workshop (gold -> better tools).
// Everything shown comes from the shared growth.js table plus the player's own record (me.train / me.bst / me.shop), so the numbers can never disagree with the server.
import { G } from './state.js';
import { h, fmt } from '../ui-lib.js';
import { openWindow, refreshWindow } from './panels.js';
import * as GR from '../growth.js';
import { expectedTrain, expectedBestiaryTier } from '../units.js';

let tab = 'train', atTrainer = false;
const send = (m) => G.net.send(m);
const pct = (v) => `${Math.round(v * 1000) / 10}%`;

const bar = (v, max, cls = 'xp') => h('div', { class: `bar ${cls}`, style: { height: '7px', margin: '5px 0' } }, h('i', { style: { width: `${Math.max(0, Math.min(100, (v / max) * 100))}%` } }));

function trainTab(me) {
  const unlocked = GR.trainUnlocked(me.level), exp = expectedTrain(me.level);
  const cards = GR.DISCIPLINES.map((d) => {
    const r = GR.trainRank(me, d.id), next = r + 1, chk = r >= GR.TRAIN_MAX ? null : GR.trainCheck(me, d.id), need = GR.trainReqLevel(next);
    const have = d.per * r, why = !atTrainer ? 'Visit a Trainer in a town, village or the castle to train.' : chk && !chk.ok ? chk.msg : '';
    return h('div', { class: 'card', style: { margin: '6px 0' } },
      h('div', { class: 'row sb' }, h('b', {}, d.name), h('span', { class: 'tag g' }, `Rank ${r} / ${GR.TRAIN_MAX}`)),
      h('div', { class: 'dim', style: { fontSize: '12px' } }, d.blurb),
      bar(r, GR.TRAIN_MAX),
      h('div', { class: 'row sb', style: { fontSize: '13px' } },
        h('span', {}, `${d.fmt} per rank · now +${pct(have)}`),
        r >= GR.TRAIN_MAX ? h('span', { class: 'tag g' }, 'Mastered')
          : h('span', { class: 'row' }, h('span', { class: me.level < need ? 'red' : 'dim', style: { fontSize: '12px' } }, me.level < need ? `needs level ${need}` : `rank ${next}`), h('button', { class: `btn small ${chk?.ok && atTrainer ? 'gold' : ''}`, disabled: !(chk?.ok && atTrainer), title: why, onclick: () => send({ t: 'train', id: d.id }) }, `${fmt(GR.trainCost(d.id, next))}g`))));
  });
  return h('div', {},
    h('p', { class: 'dim', style: { fontSize: '13px' } }, `Training is permanent and costs gold, never experience. A rank needs five levels more than the last (your level allows ${unlocked} of ${GR.TRAIN_MAX}). The world is tuned for a hero who has bought about half of what their level allows (${Math.round(exp.might * 10) / 10} ranks at level ${me.level}); more is an edge, less is a handicap, and neither is ever more than a few percent of a fight.`),
    cards);
}

function bestiaryTab(me) {
  const sum = GR.bstSummary(me), rows = GR.FAMILIES.map((f) => ({ f, pts: GR.bstPoints(me, f), tier: GR.bstTier(GR.bstPoints(me, f)) })).sort((a, b) => b.pts - a.pts || a.f.localeCompare(b.f));
  const exp = Math.round(expectedBestiaryTier(me.level) * 10) / 10;
  return h('div', {},
    h('p', { class: 'dim', style: { fontSize: '13px' } }, `Every monster you slay teaches you something about its whole family. Each tier means +${pct(GR.BST_DEALT)} damage to the family and -${pct(GR.BST_TAKEN)} damage taken from it (a kill is worth 1 point, an elite 3, a boss 10). A hero of level ${me.level} is expected to know the road's families to about tier ${exp}.`),
    h('div', { class: 'row sb', style: { margin: '6px 0' } }, h('b', {}, `Families met: ${sum.seen} / ${sum.total}`), h('span', { class: 'tag g' }, `${sum.tiers} / ${sum.maxTiers} tiers`)),
    bar(sum.tiers, sum.maxTiers, 'job'),
    h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '6px', marginTop: '8px' } }, rows.map(({ f, pts, tier }) => {
      const nextAt = GR.BST_TIERS[tier], prev = tier ? GR.BST_TIERS[tier - 1] : 0;
      return h('div', { class: 'card', style: { padding: '6px 10px', opacity: pts ? 1 : 0.55 } },
        h('div', { class: 'row sb' }, h('b', {}, GR.familyName(f)), h('span', { class: tier >= GR.BST_TIERS.length ? 'tag g' : 'dim', style: { fontSize: '12px' } }, tier ? GR.BST_NAMES[tier - 1] : pts ? 'Unrecorded' : 'Unmet')),
        bar(nextAt ? pts - prev : 1, nextAt ? nextAt - prev : 1),
        h('div', { class: 'dim', style: { fontSize: '12px' } }, tier ? `+${pct(GR.BST_DEALT * tier)} damage · -${pct(GR.BST_TAKEN * tier)} taken · ` : '', nextAt ? `${fmt(pts)} / ${fmt(nextAt)} to the next` : `${fmt(pts)} points`));
    })));
}

function tradeTab(me) {
  const list = GR.workshopsFor(me), fam = GR.workshopFamily(me);
  if (!list.length) return h('p', { class: 'dim' }, 'Only Blacksmiths, Alchemists and Merchants keep a workshop.');
  return h('div', {},
    h('p', { class: 'dim', style: { fontSize: '13px' } }, `Your ${GR.FAMILY_LABEL[fam] ?? 'workshop'}: gold turns into better tools. Every rank is a small, permanent edge for your trade and needs ten levels more than the last; gold is what a crafter earns from commissions and wholesale orders, and this is where it goes.`),
    list.map((w) => {
      const r = GR.workshopRank(me, w.id), next = r + 1, chk = r >= GR.WORKSHOP_MAX ? null : GR.workshopCheck(me, w.id), need = GR.workshopReqLevel(next);
      const why = !atTrainer ? 'Visit a Trainer to commission the work.' : chk && !chk.ok ? chk.msg : '';
      return h('div', { class: 'card', style: { margin: '6px 0' } },
        h('div', { class: 'row sb' }, h('b', {}, w.name), h('span', { class: 'tag g' }, `Rank ${r} / ${GR.WORKSHOP_MAX}`)),
        h('div', { class: 'dim', style: { fontSize: '12px' } }, w.blurb), bar(r, GR.WORKSHOP_MAX),
        h('div', { class: 'row sb', style: { fontSize: '13px' } }, h('span', {}, `Per rank: ${w.fmt}`),
          r >= GR.WORKSHOP_MAX ? h('span', { class: 'tag g' }, 'Fully built')
            : h('span', { class: 'row' }, h('span', { class: me.level < need ? 'red' : 'dim', style: { fontSize: '12px' } }, me.level < need ? `needs level ${need}` : `rank ${next}`), h('button', { class: `btn small ${chk?.ok && atTrainer ? 'gold' : ''}`, disabled: !(chk?.ok && atTrainer), title: why, onclick: () => send({ t: 'build', id: w.id }) }, `${fmt(GR.workshopCost(w.id, next))}g`))));
    }));
}

export function openGrowth(m = {}) {
  if (m.near !== undefined) atTrainer = !!m.near;
  if (m.tab) tab = m.tab;
  openWindow('growth', m.name ?? 'Training & Mastery', () => {
    const me = G.me, hasTrade = GR.workshopsFor(me).length > 0; if (tab === 'trade' && !hasTrade) tab = 'train';
    const tabs = h('div', { class: 'row', style: { marginBottom: '10px' } }, [['train', 'Training'], ['bestiary', 'Bestiary'], ...(hasTrade ? [['trade', GR.FAMILY_LABEL[GR.workshopFamily(me)] ?? 'Workshop']] : [])].map(([id, l]) => h('button', { class: `btn small ${tab === id ? 'gold' : ''}`, onclick: () => { tab = id; refreshWindow('growth', true); } }, l)));
    return h('div', {}, m.lines?.length ? h('p', { class: 'dim', style: { fontStyle: 'italic' } }, `"${m.lines[0]}"`) : null,
      h('div', { class: 'row sb', style: { margin: '2px 0 8px' } }, tabs, h('b', { class: 'gold' }, `${fmt(me.gilt)}g`)),
      tab === 'bestiary' ? bestiaryTab(me) : tab === 'trade' ? tradeTab(me) : trainTab(me));
  }, { wide: true, icon: 'book' });
}
