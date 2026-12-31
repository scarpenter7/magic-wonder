// @vitest-environment jsdom
// Sam, 2026-12-31: "I noticed that the illusionists say "white crystal" as an option. It's very confusing, it resembles the
// cost of their other ability … use verbs like "get" a white crystal. Do a full sweep on all units to make sure it's clear".
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UNIT, UNITS, UNIT_ABILITIES } from '../src/engine';
import { unitFace, unitNotes } from '../src/ui/cards';
import { scene } from './panel-sweep';

const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\u2060/g, '').replace(/\s+/g, ' ').trim();
const page = (html: string): HTMLElement => { const d = document.createElement('div'); d.innerHTML = html; return d; };
/** Mana or crystals, or points, named with no word of what happens to them. */
const BARE = /^(?:an? |\d )?(?:red |blue |green |white |gold |black )?(?:mana|crystals?|Siege|Ranged|Cold|Fire|Ice|Attack|Block|Move|Influence)\b/i;

beforeEach(() => { vi.resetModules(); document.body.innerHTML = '<div id="app"></div>'; localStorage.clear(); });

describe('what each Unit can do, on its card', () => {
  it.each(UNITS.map((u) => [u.name, u] as const))('%s: each line has a verb, its cost first, as the rules have it', (_, u) => {
    const rows = [...page(unitFace(u.id, { cls: 'card' })).querySelectorAll('.fx')];
    const rules = UNIT_ABILITIES[u.id];
    expect(rows.length).toBe(rules.length);
    rows.forEach((row, i) => {
      const said = text(row);
      expect(said).toBe(u.abilities[i]);
      for (const part of said.split(/ → |\. (?=[A-Z])|; /)) expect(part, said).not.toMatch(BARE);
      const { mana, black, woundsSelf } = rules[i];
      const cost = mana ? `Pay ${mana} mana → ` : black ? 'Pay black mana → ' : woundsSelf ? 'This Unit takes a Wound → ' : '';
      expect(said.startsWith(cost)).toBe(true);
      // An arrow only where something is given up for something.
      expect(said.includes('→')).toBe(!!cost || /Pay /.test(said));
      // Mana to pay is a round token, a crystal to get is a crystal.
      if (mana) expect(row.querySelector('[data-ic]')!.getAttribute('data-ic')).toBe('token');
      expect(row.querySelectorAll('[data-ic="crystal"]').length).toBe(/crystal/.test(said) ? 1 : 0);
    });
    expect(text(page(unitNotes(u.id))).includes('is paid with a Source die')).toBe(rules.some((r) => r.mana || r.black) || u.id === 'altem-mages');
  });

  it('the Illusionists: the crystal they give and the mana they ask for do not look alike', () => {
    const rows = [...page(unitFace('illusionists', { cls: 'card' })).querySelectorAll('.fx')];
    expect(rows.map(text)).toEqual(['Get Influence 4', 'Pay white mana → stop one unfortified enemy from attacking this combat', 'Get a white crystal']);
  });
});

describe('what each Unit can do, once it is clicked', () => {
  const open = async (id: string, phase: 'block' | null): Promise<void> => {
    const s = scene(phase, 'day', (p) => { p.units = [{ id, spent: false, wounds: 0, damaged: false }, { id: 'peasants', spent: true, wounds: 0, damaged: false }] as never; });
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
    localStorage.setItem('mw-warn', 'off');
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
    document.querySelector<HTMLElement>('[data-handtab="units"]')!.click();
    document.querySelector<HTMLElement>('.tabcards [data-tabuse="unit-0"]')?.click();
  };
  for (const phase of [null, 'block'] as const) {
    it.each(Object.keys(UNIT))(`%s, ${phase ? 'at the side in a fight' : 'on the map'}: every option has a verb`, async (id) => {
      await open(id, phase);
      const panel = document.querySelector('.cardpanel');
      if (!panel) return;
      if (phase) expect(panel.classList.contains('at-side')).toBe(true);
      const options = [...panel.querySelectorAll('.opt, .closedopt')].map(text);
      expect(options.length).toBeGreaterThan(0);
      for (const o of options) for (const part of o.split(' → ')) expect(part, o).not.toMatch(BARE);
    });
  }

  it('what pays for an ability says that it is paid, beside a crystal to be got', async () => {
    await open('illusionists', 'block');
    const opts = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.cardpanel .opt')];
    opts().find((b) => text(b).startsWith('Pay white mana → stop'))!.click();
    expect(opts().map(text).filter((x) => /crystal/.test(x))).toEqual(['Get a white crystal', 'Pay a white crystalYou have 1']);
  });

  it('the log and Undo say that the crystal was got', async () => {
    await open('illusionists', null);
    [...document.querySelectorAll<HTMLElement>('.cardpanel .opt')].find((b) => text(b) === 'Get a white crystal')!.click();
    [...document.querySelectorAll<HTMLElement>('.cardpanel button')].find((b) => /^Use /.test(text(b)))!.click();
    [...document.querySelectorAll<HTMLElement>('button')].find((b) => /Do it anyway/.test(text(b)))?.click();
    expect(text(document.querySelector('.log'))).toContain('Sam: Illusionists: get a white crystal');
    const { showTip } = await import('../src/ui/tooltip');
    showTip(document.getElementById('undo')!);
    expect(text(document.getElementById('tip'))).toContain('Takes back: Illusionists: get a white crystal');
  });
});
