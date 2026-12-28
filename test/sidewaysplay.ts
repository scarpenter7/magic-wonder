import { Rng, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { sidewaysPlay } from '../src/ui/sideways';

/** Whole games played at random, leaning on sideways cards and the Skills that raise them; every sideways total is held against the points gained. */
export function randomPlayout(games: number): { plays: number; boosted: number; wrong: string[] } {
  const out = { plays: 0, boosted: 0, wrong: [] as string[] };
  const boosters = { Tovak: ['tovak-i-don-t-give-a-damn', 'tovak-who-needs-magic'], Wolfhawk: ['wolfhawk-wolf-s-howl', 'wolfhawk-deadly-aim'], Arythea: ['arythea-power-of-pain'], Goldyx: ['goldyx-universal-power'] };
  const names = Object.keys(boosters) as (keyof typeof boosters)[];
  for (let g = 0; g < games; g++) {
    const rng = new Rng({ rngState: 100 + g });
    const pick = <T>(xs: T[]): T => xs[Math.floor(rng.next() * xs.length)];
    let s: GameState = createGame({ seed: 100 + g, players: [names[g % 4], names[(g + 1) % 4]].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
    s = structuredClone(s);
    for (const p of s.players) {
      p.skills = boosters[p.hero as keyof typeof boosters].map((id) => ({ id, flipped: false, usedThisTurn: false }) as never);
      p.deck = ['ambush', 'ambush', ...p.deck];
    }
    let rec: { pid: number; start: GameState; steps: { action: Action; state: GameState; cardId?: string }[] } | null = null;
    for (let n = 0; n < 700 && s.phase !== 'gameOver'; n++) {
      const pid = currentPlayerId(s)!;
      if (!rec || rec.pid !== pid || s.phase !== 'turns') rec = { pid, start: s, steps: [] };
      const legal = legalActions(s);
      const side = legal.filter((a) => (a.type === 'playCard' && a.mode.startsWith('sideways')) || a.type === 'useSkill' || a.type === 'challenge');
      const a = side.length && rng.next() < 0.5 ? pick(side) : pick(legal);
      const cardId = 'handIndex' in a ? s.players[pid].hand[a.handIndex] : undefined;
      const after = applyAction(s, a).state;
      rec.steps.push({ action: a, state: after, cardId });
      const said = sidewaysPlay(rec, rec.steps.length - 1);
      if (said) {
        const points = (x: GameState): number => {
          const c = x.combat;
          if (said.gain === 'move') return x.players[pid].movePoints;
          if (said.gain === 'influence') return x.players[pid].influencePoints;
          return Object.values(said.gain === 'attack' ? c!.points.melee : c!.points.block).reduce((m, k) => m + k, 0);
        };
        out.plays++;
        if (said.boosts.length) out.boosted++;
        if (points(after) - points(s) !== said.total || said.own !== 1) out.wrong.push(`game ${g} step ${n}: ${JSON.stringify(said)} gained ${points(after) - points(s)}`);
      } else if (a.type === 'playCard' && a.mode.startsWith('sideways')) out.wrong.push(`game ${g} step ${n}: a sideways card not told`);
      s = after;
    }
  }
  return out;
}
