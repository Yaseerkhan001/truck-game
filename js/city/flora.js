// Plants of a real city: street and garden trees between the houses, palms in the yards, woods in the cantonment, bushes on open land. What grows where follows the ground cover of the map.
import { rng, noise } from '../util.js';
import { Flora } from '../region/flora.js';
import { COVER as K } from './land.js';
const CELL = 128, of = (r, L) => { let q = r() * L.reduce((a, l) => a + l[1], 0); for (const [k, p] of L) if ((q -= p) < 0) return k; return L[0][0]; };
const TOWN = [['neem', .26], ['mango', .2], ['coco', .2], ['gulmohar', .14], ['areca', .05], ['banana', .05], ['shrub', .1]], WOOD = [['ever', .3], ['neem', .2], ['mango', .14], ['gulmohar', .1], ['bamboo', .06], ['shrub', .16], ['banyan', .03]], OPEN = [['neem', .3], ['lantana', .26], ['shrub', .24], ['mango', .1], ['gulmohar', .05], ['banyan', .01]], WORKS = [['neem', .5], ['gulmohar', .2], ['shrub', .3]];
// Where satellite pictures show how much stands under trees, that decides how many grow. Elsewhere: tries per square of 128 m, and the plants
const GROW = { [K.open]: [26, OPEN], [K.town]: [56, TOWN], [K.farm]: [14, OPEN], [K.wood]: [120, WOOD], [K.water]: [0, OPEN], [K.works]: [18, WORKS], [K.camp]: [70, WOOD], [K.rail]: [10, OPEN], [K.park]: [64, TOWN], [K.scrub]: [70, OPEN], [K.bare]: [8, OPEN] };
export class CityFlora extends Flora {
  plant(i, j) {
    const r = rng(i * 7919 + j * 104729 + 17), T = this.t, L = [], cx = (i + .5) * CELL, cz = (j + .5) * CELL, H = T.map.half + 300; if (Math.abs(cx) > H || Math.abs(cz) > H) return L; T.around?.(cx, cz, CELL / 2);
    const put = (x, z, kind, s, gap) => { if (T.bare(x, z, gap)) return; L.push([x, T.height(x, z) - .08, z, this.pick(kind, r), s, r() * 6.283, r(), r()]); };
    for (let q = 0; q < 120; q++) { const x = (i + r()) * CELL, z = (j + r()) * CELL, k = r(), [n, M] = GROW[T.kind(x, z)] ?? GROW[0], g = n ? T.green(x, z) : -1; if (g >= 0 ? k > .1 + 1.05 * g || q >= 20 + 100 * g : q >= n || k > .35 + .65 * (noise(x / 60, z / 60) * .5 + .5)) continue; const e = of(r, M), low = e === 'shrub' || e === 'lantana'; put(x, z, e, (low ? .6 : .62) + r() * .42, low ? 1.4 : 2.4); }
    for (let q = 0; q < T.trees.length; q += 2) { const x = T.trees[q], z = T.trees[q + 1]; if (x >= i * CELL && x < (i + 1) * CELL && z >= j * CELL && z < (j + 1) * CELL) put(x, z, 'neem', .8 + r() * .3, 1.2); } return L;
  }
}
