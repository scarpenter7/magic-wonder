// Temporary: a game well under way, with every map tile laid.
import { createGame, applyAction, legalActions } from '../src/engine';
import { exploreSlots, placeTile, takeTile } from '../src/engine/state';
import { Rng } from '../src/engine';
import { writeFileSync } from 'node:fs';
let s: any = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Arythea', controller: 'human' }, { name: 'Bot', hero: 'Tovak', controller: 'human' }], totalRounds: 6 } as any);
while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
const rng = new Rng(11);
while (s.tileStack.length) { const slots = exploreSlots(s); if (!slots.length) break; const [i, j] = slots[slots.length >> 1]; placeTile(s, takeTile(s, rng), i, j, rng); }
const plain = Object.values(s.hexes).filter((h: any) => h.terrain === 'plains' && !h.enemy && !h.site) as any[];
plain.sort((a, b) => a.q + a.r - b.q - b.r);
const mid = plain[plain.length >> 1];
s.players[0].q = mid.q; s.players[0].r = mid.r; s.players[0].movePoints = 4;
writeFileSync(process.argv[2], JSON.stringify(s));
console.log(Object.keys(s.hexes).length, 'spaces', s.tileStack.length, 'left', Object.values(s.hexes).filter((h: any) => h.enemy || h.garrison?.length).length, 'with tokens');
