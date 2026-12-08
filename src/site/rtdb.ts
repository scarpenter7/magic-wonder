// The realtime store as Firebase provides it, cut down to what the game asks of one (`Tree` in `net/tree.ts`).
import { get, onDisconnect, onValue, push, ref, runTransaction, set, update, type Database } from 'firebase/database';
import type { Tree } from '../net/tree';

export function rtdbTree(db: Database): Tree {
  const at = (path: string) => (path ? ref(db, path) : ref(db));
  let offset = 0;
  onValue(ref(db, '.info/serverTimeOffset'), (snap) => { offset = Number(snap.val()) || 0; });
  return {
    offset: () => offset,
    set: (path, value) => set(at(path), value),
    update: (path, values) => update(at(path), values),
    get: async (path) => (await get(at(path))).val(),
    watch: (path, fn, failed) => onValue(at(path), (snap) => fn(snap.val()), () => failed?.()),
    // Nothing is shown of a change until the store has agreed to it.
    transact: async (path, fn) => (await runTransaction(at(path), (now) => fn(now), { applyLocally: false })).committed,
    dropOnLeave: (path) => onDisconnect(at(path)).remove(),
    online: (fn) => onValue(ref(db, '.info/connected'), (snap) => fn(snap.val() === true)),
    newKey: () => push(ref(db, 'mw/room')).key ?? `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`,
  };
}
