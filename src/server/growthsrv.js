// Server side of growth.js: the Trainer NPCs, buying Training ranks and Workshop upgrades with gold.
import { getMap, dist } from '../world.js';
import * as G from '../growth.js';

export const growthMethods = {
  // is the player standing next to a Trainer (town, village or castle)?
  nearTrainer(S) { const m = getMap(S.map); return !!m && m.points.some((p) => p.role === 'trainer' && dist(S.x, S.y, p.x, p.y) <= 5); },
  openTrainer(S, p) { S.conn.send({ t: 'ui', panel: 'trainer', name: p?.name ?? 'Trainer', lines: p?.lines ?? [], near: this.nearTrainer(S) }); },
  on_train(S, m) {
    if (S.dead) return;
    if (!this.nearTrainer(S)) return this.toast(S, 'Find a Trainer to train with.', 'bad');
    const r = G.trainBuy(S.P, String(m?.id ?? '')); this.toast(S, r.ok ? `* ${r.msg}` : r.msg, r.ok ? 'good' : 'bad');
    if (r.ok) { this.recalc(S); this.afterChange(S); } else this.touch(S);
  },
  on_build(S, m) {
    if (S.dead) return;
    if (!this.nearTrainer(S)) return this.toast(S, 'Find a Trainer to commission the work.', 'bad');
    const r = G.workshopBuy(S.P, String(m?.id ?? '')); this.toast(S, r.ok ? `* ${r.msg}` : r.msg, r.ok ? 'good' : 'bad');
    if (r.ok) { this.recalc(S); this.afterChange(S); } else this.touch(S);
  },
};
