"""Builds the illustration catalogue: every in-game component of the Midjourney set and the pictures it uses.

    python3 scripts/art/catalog/build_catalog.py [--out DIR] [--no-shots]

What it reads:
  - origin/main: what the hosted game shows ("In the game").
  - every branch on origin that is not merged into main and changes art/midjourney/ ("Waiting to merge"), unless
    branches.json lists it under "iterating" ("Still iterating") or "ignore". A branch already contained in another
    listed branch is folded into it.
  - each ref's src/ui/artdata.ts, to know which pictures that build really uses (and its CSS, for card materials).
  - the game's own lists of heroes, cards, Units, enemies, Skills and tactics (dump.ts), so new components appear
    on their own.

What it writes to --out (default /tmp/illus-catalog): index.html, items.json, pics/p*.json (the pictures, reduced,
as data URLs), stamp.json (the commits it was built from). Publish the whole folder to the catalogue artifact; see
README.md next to this file.
"""
import argparse, base64, fnmatch, io, json, os, re, shutil, subprocess, sys, tempfile
from PIL import Image, ImageChops, ImageStat

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
ART = 'art/midjourney'
CONF = json.load(open(os.path.join(HERE, 'branches.json')))


def git(*a, text=True):
    r = subprocess.run(['git', '-C', REPO, *a], capture_output=True, text=text)
    return r.stdout


def refs_to_show():
    git('fetch', '-q', 'origin', '+refs/heads/*:refs/remotes/origin/*', '--prune')
    out = []
    for b in git('branch', '-r', '--no-merged', 'origin/main').split():
        if b.startswith('origin/HEAD') or b == '->': continue
        name = b.split('/', 1)[1]
        if name in CONF.get('ignore', []): continue
        if git('diff', '--name-only', f'origin/main...{b}', '--', ART).strip(): out.append(name)
    # Fold a branch into another listed branch that already contains it.
    keep = [b for b in out if not any(o != b and subprocess.run(['git', '-C', REPO, 'merge-base', '--is-ancestor', f'origin/{b}', f'origin/{o}']).returncode == 0 for o in out)]
    keep.sort(key=lambda b: (b in CONF.get('iterating', []), b))
    return keep


def tree(ref):
    o = git('ls-tree', ref, ART + '/')
    return {l.split('\t')[1].split('/')[-1]: l.split()[2] for l in o.strip().split('\n') if l}


def used_by(ref, files):
    """The files the build at `ref` really draws, read from its artdata.ts (and its CSS for card materials)."""
    data = git('show', f'{ref}:src/ui/artdata.ts')
    css = ''.join(git('show', f'{ref}:src/ui/{c}') for c in ('style-storybook.css', 'style-shared.css', 'style-classic.css'))
    used = set()
    for pre, name in set(re.findall(r'"([a-z]?)-?midjourney-([A-Za-z0-9_-]+)"', data)):
        m = re.fullmatch(r'(.+)-(\d+)', name)
        if pre in ('g', 't') and m:
            stem = m.group(1) if pre == 't' else 'terrain-' + m.group(1)
            group = sorted(f for f in files if re.fullmatch(re.escape(stem) + r'-[^-]+\.\w+', f))
            if pre == 'g' and m.group(1) == 'tile': continue
            i = int(m.group(2))
            if i < len(group): used.add(group[i]); continue
        for f in files:
            if f.rsplit('.', 1)[0] == name: used.add(f)
    return {f for f in used if not f.startswith('mat-') or f.rsplit('.', 1)[0] in css}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='/tmp/illus-catalog')
    ap.add_argument('--no-shots', action='store_true')
    args = ap.parse_args()
    OUT = args.out
    shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT + '/pics')
    work = os.environ.get('CATALOG_WORK') or tempfile.mkdtemp()  # CATALOG_WORK reuses screenshots and symbols from an earlier run
    os.makedirs(work, exist_ok=True)

    branches = refs_to_show()
    REFS = ['origin/main'] + [f'origin/{b}' for b in branches]
    STATUS = {'origin/main': 'live', **{f'origin/{b}': 'iterate' if b in CONF.get('iterating', []) else 'merge' for b in branches}}
    TREES = {r: tree(r) for r in REFS}
    ALL = sorted(set().union(*TREES.values()))
    USED = {r: used_by(r, TREES[r]) for r in REFS}
    print('refs:', REFS, file=sys.stderr)

    D = json.loads(subprocess.run(['npx', '-y', 'tsx', os.path.join(HERE, 'dump.ts')], cwd=REPO, capture_output=True, text=True, check=True).stdout)

    pics, small = {}, {}

    def thumb(f, ref, size):
        key = (f, ref)
        if key not in pics:
            im = Image.open(io.BytesIO(git('show', f'{ref}:{ART}/{f}', text=False))).convert('RGBA')
            w, h = im.size
            im.thumbnail((size, size), Image.LANCZOS)
            b = io.BytesIO(); im.save(b, 'WEBP', quality=74, method=6)
            src = f"img/{ref.split('/', 1)[1]}/{f.rsplit('.', 1)[0]}.webp"
            pics[key] = (src, 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode(), f'{w}×{h}')
            small[key] = im.convert('L').resize((48, 48))
        return pics[key]

    def same_picture(a, b):
        return ImageStat.Stat(ImageChops.difference(small[a], small[b])).mean[0] < 7

    def versions(f, label, size=440):
        """One picture per distinct version of the file across main and the branches, with its status."""
        out, seen = [], []
        for r in REFS:
            if f not in TREES[r]: continue
            blob = TREES[r][f]
            if any(TREES[s].get(f) == blob for s in seen):
                continue
            thumb(f, r, size)
            if seen and same_picture((f, seen[-1]), (f, r)) and f in USED[r]:
                out.pop()  # The same picture, re-made (say sharper): show the newest copy.
                note = 're-made at higher quality'
            else:
                note = ''
            seen.append(r)
            src, _, px = pics[(f, r)]
            used_here = f in USED[r]
            st = STATUS[r] if used_here else 'unused'
            dropped = [b.split('/', 1)[1] for b in REFS[1:] if r == 'origin/main' and used_here and f not in USED[b] and TREES[b].get(f) in (None, blob)]
            cap = {'live': 'in the game', 'merge': f'waiting to merge on {r.split("/", 1)[1]}', 'iterate': f'iterating on {r.split("/", 1)[1]}', 'unused': 'not used'}[st]
            if note: cap += ', ' + note
            if dropped: cap += '; no longer used on ' + ', '.join(dropped)
            out.append({'src': src, 'label': label, 'file': f, 'px': px, 'st': st, 'cap': cap})
        # Anything not used in any build is "made, not used". branches.json's "retired" list marks pictures the game
        # once used and no longer does; it wins over the usage check, which can be fooled by a name in the code (Sam, 2026-12-04).
        stem = f.rsplit('.', 1)[0]
        why = next((w for pat, w in CONF.get('retired', {}).items() if fnmatch.fnmatch(stem, pat)), None)
        if out and why is not None:
            for o in out: o['st'], o['cap'] = 'retired', 'retired' + (f': {why}' if why else '')
        elif out and not any(f in USED[r] for r in REFS):
            for o in out: o['st'] = 'unused'
        return out

    items = []

    def add(cat, sub, name, where, imgs, note='', wide=False):
        note = note or CONF.get('notes', {}).get(name, '')
        it = {'cat': cat, 'sub': sub, 'name': name, 'where': where, 'imgs': imgs, 'note': note}
        if wide: it['wide'] = 1
        items.append(it)

    def one(f, label, size=440):
        return versions(f, label, size) if f in ALL else []

    slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
    pref = lambda p: sorted(f for f in ALL if f.startswith(p))
    C = D['cards']

    # Heroes and Skills
    for h in D['hero']:
        add('Heroes', 'Heroes', h, 'Hero choice, the player panel and the figure on the map. The Shield, glowing in the hero\'s colour, marks sites the hero holds, spent Units and command tokens (G66, G69).',
            one(f'hero-{h}.webp', 'Portrait') + one(f'shield-{h}.webp', 'Shield token'))
    if 'hero-frame.webp' in ALL:
        add('Heroes', 'Map piece', 'Hero frame', 'Every hero on the map stands in this frame: the face in its arched window on an enamel ground of the hero\'s colour, a band of that colour on the sill, and a glow in that colour around the frame (G68).',
            one('hero-frame.webp', 'Frame'))
    for s in D['skills']:
        f = f"skill-{s['hero'].lower()}-{slug(s['name'])}.webp"
        add('Skills', s['hero'], s['name'], f"One of {s['hero']}'s Skill tokens, offered on level-up and shown in the player panel.", one(f, 'Skill token'))
    # Cards
    swaps = {b: (h, a) for h, prs in D['hero'].items() for a, b in prs}
    def card(cid, sub, where):
        add('Cards', sub, C.get(cid, {}).get('name', cid), where, one(f'card-{cid}.webp', 'Card art'))
    for c in dict.fromkeys(D['basic']): card(c, 'Basic actions', "In every hero's starting deck.")
    for c, (h, a) in swaps.items(): card(c, 'Basic actions', f"{h}'s own card, in place of one {C[a]['name']}.")
    for c in D['adv']: card(c, 'Advanced actions', 'Bought from the Advanced Action offer, or won at level-ups and monasteries.')
    for c in D['spells']: card(c, 'Spells', 'Bought from the Spell offer at mage towers and cities.')
    for c in D['arts']: card(c, 'Artifacts', 'Won by conquering keeps, dungeons, tombs and ruins.')
    card('wound', 'Wounds', 'Taken into the hand when a hero is hurt.')
    BACKS = {'back-deed': ('Deed deck back', "The back of every hero's own deck."), 'back-advanced': ('Advanced Action back', 'The Advanced Action deck.'),
             'back-spell': ('Spell back', 'The Spell deck.'), 'back-artifact': ('Artifact back', 'The Artifact deck.'),
             'back-unit-regular': ('Regular Unit back', 'The Regular Unit deck.'), 'back-unit-elite': ('Elite Unit back', 'The Elite Unit deck.'),
             'back-tactic-day': ('Day tactic back', 'The day tactics.'), 'back-tactic-night': ('Night tactic back', 'The night tactics.')}
    for f in pref('back-'):
        n, w = BACKS.get(f.rsplit('.', 1)[0], (f.rsplit('.', 1)[0], 'A card back.'))
        add('Cards', 'Card backs', n, w, one(f, 'Card back'))
    MATS = {'parch': ('Parchment', 'Behind the rules text of every card.'), 'wash-green': ('Green wash', 'Tints the text box of green cards.'),
            'wash-red': ('Red wash', 'Tints the text box of red cards.'), 'wash-blue': ('Blue wash', 'Tints the text box of blue cards.'),
            'wash-white': ('White wash', 'Tints the text box of white cards.'), 'cart-brass': ('Brass frame', 'Frame metal for green cards.'),
            'cart-copper': ('Copper frame', 'Frame metal for red cards.'), 'cart-gold': ('Gold frame', 'Frame metal for blue cards.'),
            'cart-silver': ('Silver frame', 'Frame metal for white cards.')}
    spare = []
    for f in pref('mat-'):
        v = one(f, 'Texture')
        k = f[4:].rsplit('.', 1)[0]
        if all(p['st'] == 'unused' for p in v): spare += [dict(p, label=k.replace('-', ' ').title()) for p in v]; continue
        n, w = MATS.get(k, (k.replace('-', ' ').title(), 'A card frame material.'))
        add('Cards', 'Card frames', n, w, v)
    if spare: add('Cards', 'Card frames', 'Spare materials', 'Made for the card frames but not used by any build.', spare)
    # Tactics, Units, enemies
    for tm in ('day', 'night'):
        for t in D['tactics'][tm]:
            add('Tactics', f'{tm.title()} tactics', t['name'], f'Chosen at the start of each {tm} round.', one(f"tactic-{slug(t['name'])}.webp", 'Tactic card'))
    for u in D['units']:
        add('Units', 'Elite Units' if u['elite'] else 'Regular Units', u['name'], f"Level {u['level']} Unit card.", one(f"unit-{u['id']}.webp", 'Unit card'))
    GN = {'orc': 'Marauding orcs', 'keep': 'Keep garrisons', 'mageTower': 'Mage tower defenders', 'dungeon': 'Dungeon and tomb monsters', 'city': 'City garrisons', 'draconum': 'Draconum'}
    for e in D['enemies']:
        add('Enemies', GN.get(e['group'], e['group']), e['name'], 'Enemy token face, in combat and on the map once revealed.', one(f"enemy-{e['id']}.webp", 'Token face'))
    for g, n in GN.items():
        add('Enemies', 'Token backs', n + ' token back', f'The face-down side of every {n.lower()} token on the map.', one(f'token-{g}.webp', 'Token back'))
    # Map sites
    SITES = [('Magic portal', 'portal', 'Where every hero enters the land.'), ('Village', 'village', 'Recruit Units, heal, or plunder.'),
             ('Monastery', 'monastery', 'Heal and train; the burned picture shows once it is burned.'), ('Magical glade', 'glade', 'Gold or black mana, and throw away a Wound.'),
             ('Crystal mine', 'mine', 'A crystal each turn; its colour mark uses the mana gem.'), ('Keep', 'keep', 'Fortified site with a keep garrison.'),
             ('Mage tower', 'mageTower', 'Fortified site; Spells once conquered.'), ('Monster den', 'den', 'A monster fight for a reward.'),
             ('Spawning grounds', 'spawningGrounds', 'Two monsters for an artifact and crystals.'), ('Dungeon', 'dungeon', 'A monster for a Spell or artifact.'),
             ('Tomb', 'tomb', 'A Draconum for a Spell and artifact.'), ('Ancient ruins', 'ruins', 'An altar or enemies, shown by its ruins token.'),
             ('City', 'city', 'One picture for each city colour.')]
    for n, k, w in SITES:
        fs = [f for f in pref(f'site-{k}') if re.fullmatch(rf'site-{k}(\d|-[a-z-]+)?\.\w+', f)]
        add('Map sites', 'Sites', n, w + ' The cut-out stands on the map; the scene shows in the site card and in combat.',
            sum((one(f, 'On the map') for f in fs), []) + one(f'scene-{k}.webp', 'Close-up scene'))
    add('Map sites', 'Rampaging enemies', 'Marauding orcs', 'The scene shown when you look at or fight orcs on the map.', one('scene-orc.webp', 'Close-up scene'))
    add('Map sites', 'Rampaging enemies', 'Draconum', 'The scene shown when you look at or fight a Draconum on the map.', one('scene-draconum.webp', 'Close-up scene'))
    RUINS = {'ruin-back': ('Ruins token back', 'On the map, on ruins whose token is still face down (G113).'), 'ruin-enemies': ('Ruins: enemies', 'A ruins token that brings enemies.'),
             'ruin-ring': ('Altar token ring', 'The steel ring an altar stands in on the map, to make its ruins token (G113).')}
    for f in pref('ruin-'):
        k = f.rsplit('.', 1)[0]
        n, w = RUINS.get(k, (k[11:].title() + ' altar', f'A ruins altar asking for {k[11:]} mana: on the map it stands inside the altar token ring (G113).'))
        add('Map sites', 'Ruins tokens', n, w, one(f, 'Token'))
    # Terrain
    TN = {'plains': 'Plains', 'hills': 'Hills', 'forest': 'Forest', 'wasteland': 'Wasteland', 'desert': 'Desert', 'swamp': 'Swamp', 'lake': 'Lake', 'mountain': 'Mountains'}
    for t, n in TN.items():
        imgs = sum((versions(f, 'Ground') for f in pref(f'terrain-{t}-')), []) + sum((versions(f, 'Peak' if t == 'mountain' else 'Prop') for f in pref(f'prop-{t}-')), [])
        imgs = [i for i in imgs if i['st'] != 'unused' or i['file'].startswith('terrain-')] + [i for i in imgs if i['st'] == 'unused' and not i['file'].startswith('terrain-')]
        add('Terrain', 'Terrain', n, 'First, one space as it finally looks on the board in each build; then the painted ground that runs on across neighbouring spaces, and the props or peaks a build stands on it.', imgs, wide=True)
    AROUND = {'tile-sea': ('Sea', 'Water spaces along the coast.'), 'tile-beach': ('Beach', 'Sand where land meets the sea.'),
              'tile-ocean': ('Ocean', 'Dark open water a few spaces beyond the land.'), 'tile-paper': ('Paper map', 'The old map sheet beyond the ocean.'),
              'tile-countryside': ('Fog: countryside', 'Fog over land not explored yet, while countryside tiles remain.'),
              'tile-core': ('Fog: core', 'Fog over land not explored yet, once core tiles are drawn.')}
    for f in pref('tile-'):
        n, w = AROUND.get(f.rsplit('.', 1)[0], (f, 'Around the land.'))
        add('Terrain', 'Around the land', n, w, one(f, 'Texture'))
    # Mana and time
    for c in ['red', 'blue', 'green', 'white', 'gold', 'black']:
        add('Mana & time', 'Mana', f'{c.title()} mana', 'Source dice, crystals and mana tokens of this colour, and crystal-mine marks.', one(f'mana-{c}.webp', 'Gem'))
    add('Mana & time', 'Day and night', 'Day', 'The round marker while it is day.', one('time-day.webp', 'Token'))
    add('Mana & time', 'Day and night', 'Night', 'The round marker while it is night.', one('time-night.webp', 'Token'))
    # Icons
    IW = {'move': 'Move points', 'attack': 'Attack', 'block': 'Block', 'influence': 'Influence', 'heal': 'Healing', 'mana': 'Mana', 'fame': 'Fame',
          'reputation': 'Reputation', 'level': 'Level', 'siege': 'Siege attack', 'ranged': 'Ranged attack', 'unit': 'Units', 'day': 'Day', 'night': 'Night',
          'special': 'Special effect', 'lock': 'Locked (map padlock)', 'swords': 'Fight (map label and combat)', 'deck': 'Deck', 'hand': 'Hand',
          'draw': 'Draw a card', 'drawpile': 'Draw pile', 'discardpile': 'Discard pile', 'map': 'Map', 'wound': 'Wound', 'die': 'Source die'}
    # Monster traits (G62) and places (G71) have their own groups, saying where the game shows them.
    TRAITS = {'fortified': 'Fortified', 'swift': 'Swift', 'brutal': 'Brutal', 'poison': 'Poison', 'paralyze': 'Paralyze', 'summon': 'Summons', 'cumbersome': 'Cumbersome',
              'resist-physical': 'Resists Physical', 'resist-fire': 'Resists Fire', 'resist-ice': 'Resists Ice', 'fire': 'Fire attack', 'ice': 'Ice attack', 'coldfire': 'Cold Fire attack'}
    PLACES = {'village': 'Village', 'monastery': 'Monastery', 'mageTower': 'Mage tower', 'keep': 'Keep', 'city': 'City', 'mine': 'Crystal mine', 'glade': 'Magical glade',
              'ruins': 'Ancient ruins', 'dungeon': 'Dungeon', 'tomb': 'Tomb', 'den': 'Monster den', 'spawningGrounds': 'Spawning grounds', 'portal': 'Portal'}
    for f in pref('icon-'):
        k = f[5:].rsplit('.', 1)[0]
        if k in TRAITS:
            add('Icons', 'Monster traits', TRAITS[k], 'In an enemy\'s row of traits, with its name: its tip and info panel, the Combat table and the encyclopedia (G81). Resistances also mark Unit cards (G70).', one(f, 'Icon'))
        elif k.startswith('site-'):
            add('Icons', 'Places', PLACES.get(k[5:], k[5:].title()), 'Wherever a kind of place is named: the space info panel and its tip, the box at a site, where a Unit is recruited, the encyclopedia\'s links, lists and tags, the end screen (G71).', one(f, 'Icon'))
        else:
            add('Icons', 'Icons', IW.get(k, k.title()), 'Painted icon in the panels, buttons and card corners.', one(f, 'Icon'))
    for k in ('wound', 'die'):
        if f'icon-{k}.webp' not in ALL:
            add('Icons', 'Not painted yet', IW[k], 'Still drawn by the game.', [], 'No painting yet; its Midjourney prompt is in the prompts doc, Part 5.')
    # Screens
    SC = {'screen-title': ('Title', 'The start screen.'), 'screen-map-day': ('Map backdrop, day', 'Behind the map by day.'),
          'screen-map-night': ('Map backdrop, night', 'Behind the map by night.'), 'screen-combat': ('Combat', 'Behind every fight.'),
          'screen-victory': ('Victory', 'The end-of-game screen.')}
    for f in pref('screen-'):
        n, w = SC.get(f.rsplit('.', 1)[0], (f, 'A screen backdrop.'))
        add('Screens', 'Screens', n, w, one(f, 'Backdrop', 900))
    # Anything in the art folder no component above claims.
    claimed = {p['file'] for it in items for p in it['imgs']}
    for f in ALL:
        if f.endswith(('.webp', '.png', '.jpg')) and f not in claimed:
            add('Other', 'Other', f.rsplit('.', 1)[0], 'A picture in the art folder that the catalogue does not place yet.', one(f, 'Picture'))

    # In play: screenshots of each build.
    shots = []
    if not args.no_shots:
        # The live game only. Each run deals a different hand and map, so a branch's screenshots always look different
        # from main's even when the branch changes nothing they show; its changes appear in their own sections instead.
        WHAT = {'hand': ('Hand', 'The starting hand at the bottom of the screen.'), 'cardtext': ('Card text', 'A card whose text is cut short, pointed at: its whole text opens over it (G80).'),
                'map': ('Map', 'The opening map, the heroes in their frames (G68).'), 'enemy': ('Enemy help', 'Pointing at an enemy: its picture, stats and row of traits (G81).'),
                'terrain': ('Terrain test', 'A test map with all eight terrains.')}
        r = 'origin/main'
        page = os.path.join(work, 'origin-main.html')
        open(page, 'wb').write(git('show', f'{r}:dist/index.html', text=False))
        pre = os.path.join(work, 'origin-main')
        res = subprocess.run([sys.executable, os.path.join(HERE, 'shots.py'), page, pre], capture_output=True, text=True) if not os.path.exists(pre + '-hand.png') else None
        if res and res.returncode: print('screenshots failed for', r, res.stderr[-400:], file=sys.stderr)
        else:
            for k, (sub, w) in WHAT.items():
                if not os.path.exists(f'{pre}-{k}.png'): continue
                im = Image.open(f'{pre}-{k}.png').convert('RGB'); im.thumbnail((1600, 1600))
                buf = io.BytesIO(); im.save(buf, 'WEBP', quality=78)
                src = f'shots/main-{k}.webp'
                pics[('shot', src)] = (src, 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(), 'screenshot')
                shots.append({'cat': 'In play', 'sub': sub, 'name': 'The game now (main)', 'where': w, 'wide': 1, 'note': '',
                              'imgs': [{'src': src, 'label': 'The game now (main)', 'file': 'main build', 'px': 'screenshot', 'st': 'live', 'ar': f'{im.width}/{im.height}', 'cap': 'in the game'}]})
    shots.sort(key=lambda s: ['Hand', 'Card text', 'Map', 'Enemy help', 'Terrain test'].index(s['sub']))

    # Each terrain as it finally looks on the board: one space close up, from every build.
    if not args.no_shots:
        BOARD = {}
        for r in REFS:
            # A branch shows its own board only if it changes how the land is drawn.
            if r != 'origin/main' and not git('diff', '--name-only', f'origin/main...{r}', '--', f'{ART}/terrain-*', f'{ART}/prop-*', 'src/ui/painted.ts').strip():
                continue
            page = os.path.join(work, r.replace('/', '-') + '.html')
            if not os.path.exists(page): open(page, 'wb').write(git('show', f'{r}:dist/index.html', text=False))
            xd = os.path.join(work, 'x-' + r.replace('/', '-'))
            if not os.path.exists(os.path.join(xd, 'hexes.json')):
                res = subprocess.run([sys.executable, os.path.join(HERE, 'hexes.py'), page, xd], capture_output=True, text=True)
                if res.returncode: print('board spaces failed for', r, res.stderr[-400:], file=sys.stderr); continue
            BOARD[r] = json.load(open(os.path.join(xd, 'hexes.json'))), xd
        for t, n in TN.items():
            it = next((i for i in items if i['cat'] == 'Terrain' and i['name'] == n), None)
            if not it: continue
            board, prev = [], None
            for r, (hx, xd) in BOARD.items():
                if t not in hx: continue
                im = Image.open(os.path.join(xd, hx[t])).convert('RGB')
                sm = im.convert('L').resize((48, 48))
                if prev is not None and ImageStat.Stat(ImageChops.difference(prev, sm)).mean[0] < 4: continue
                prev = sm
                im.thumbnail((640, 640)); buf = io.BytesIO(); im.save(buf, 'WEBP', quality=80, method=6)
                b = r.split('/', 1)[1]; src = f'board/{b}/{t}.webp'
                pics[('board', src)] = (src, 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(), f'{im.width}×{im.height}')
                board.append({'src': src, 'label': 'On the board' + ('' if r == 'origin/main' else f' ({b})'), 'file': f'{n} space on the board ({b} build)',
                              'px': 'board view', 'st': STATUS[r], 'ar': f'{im.width}/{im.height}', 'key': f'board-{t}-{b}', 'board': 1,
                              'cap': {'live': 'in the game', 'merge': f'waiting to merge on {b}', 'iterate': f'iterating on {b}'}[STATUS[r]]})
            it['imgs'] = board + it['imgs']

    # Card templates: one whole card face for each kind and colour, from each build that draws cards differently.
    if not args.no_shots:
        firstof = lambda ids, col: next((c for c in ids if C.get(c, {}).get('color') == col), None)
        TPL = []
        for col in ('green', 'red', 'blue', 'white'):
            basic = next((c for c in dict.fromkeys(D['basic']) if C[c].get('color') == col), None)
            for kind, cid in (('Basic Action', basic), ('Advanced Action', firstof(D['adv'], col)), ('Spell', firstof(D['spells'], col))):
                if cid: TPL.append((col.title(), f'{col.title()} {kind}', cid, C[cid]['name']))
        if D['arts']: TPL.append(('Other kinds', 'Artifact', D['arts'][0], C[D['arts'][0]]['name']))
        TPL.append(('Other kinds', 'Wound', 'wound', C['wound']['name']))
        units = [(u, 'Elite Unit' if u['elite'] else 'Regular Unit') for u in D['units']]
        for want in ('Regular Unit', 'Elite Unit'):
            u = next((u for u, k in units if k == want), None)
            if u: TPL.append(('Other kinds', want, '@' + u['id'], u['name']))
        want = {'cards': [t[2] for t in TPL if not t[2].startswith('@')], 'units': [t[2][1:] for t in TPL if t[2].startswith('@')]}
        cards_changed = {r for r in REFS[1:] if git('diff', '--name-only', f'origin/main...{r}', '--', 'src/ui', ':!src/ui/artdata.ts').strip()}
        FACES = {}
        for r in REFS:
            if r != 'origin/main' and r not in cards_changed: continue
            page = os.path.join(work, r.replace('/', '-') + '.html')
            if not os.path.exists(page): open(page, 'wb').write(git('show', f'{r}:dist/index.html', text=False))
            td = os.path.join(work, 't-' + r.replace('/', '-'))
            if not os.path.exists(os.path.join(td, 'templates.json')):
                res = subprocess.run([sys.executable, os.path.join(HERE, 'templates.py'), page, td, json.dumps(want)], capture_output=True, text=True)
                if res.returncode: print('card templates failed for', r, res.stderr[-400:], file=sys.stderr); continue
            FACES[r] = json.load(open(os.path.join(td, 'templates.json'))), td
        for sub, kind, cid, cname in TPL:
            imgs, prev = [], None
            for r, (faces, td) in FACES.items():
                fn = faces.get(cname)
                if not fn: continue
                im = Image.open(os.path.join(td, fn)).convert('RGB')
                smallim = im.convert('L').resize((48, 64))
                if prev is not None and ImageStat.Stat(ImageChops.difference(prev, smallim)).mean[0] < 3: continue
                prev = smallim
                im.thumbnail((560, 560)); buf = io.BytesIO(); im.save(buf, 'WEBP', quality=80, method=6)
                b = r.split('/', 1)[1]
                src = f'tpl/{b}/{slug(kind)}.webp'
                pics[('tpl', src)] = (src, 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(), f'{im.width}×{im.height}')
                st = STATUS[r]
                imgs.append({'src': src, 'label': 'In the game' if r == 'origin/main' else b, 'file': f'{kind} card face ({b} build)', 'px': 'card face',
                             'st': st, 'ar': f'{im.width}/{im.height}', 'key': f'tpl-{slug(kind)}-{b}',
                             'cap': {'live': 'in the game', 'merge': f'waiting to merge on {b}', 'iterate': f'iterating on {b}'}[st]})
            items.append({'cat': 'Card templates', 'sub': sub, 'name': kind, 'where': f'The whole card as the game draws it, shown with {cname}: frame, title bar, text box and colour.',
                          'imgs': imgs, 'note': '' if imgs else 'Could not capture this card.', 'wide': 1})

    # Drawn symbols: every icon, mark and button glyph a build shows that is not a painting (harvest.py).
    if not args.no_shots:
        SYM = {}
        for r in REFS:
            page = os.path.join(work, r.replace('/', '-') + '.html')
            if not os.path.exists(page): open(page, 'wb').write(git('show', f'{r}:dist/index.html', text=False))
            hd = os.path.join(work, 'h-' + r.replace('/', '-'))
            res = subprocess.run([sys.executable, os.path.join(HERE, 'harvest.py'), page, hd], capture_output=True, text=True) if not os.path.exists(os.path.join(hd, 'symbols.json')) else None
            if res and res.returncode: print('symbol harvest failed for', r, res.stderr[-400:], file=sys.stderr); continue
            SYM[r] = json.load(open(os.path.join(hd, 'symbols.json'))), hd

        KINDS = {'i': 'Icon', 's': 'Site symbol', 'e': 'Enemy group symbol', 't': 'Terrain symbol'}
        SITE_NAMES = {'mageTower': 'mage tower', 'spawningGrounds': 'spawning grounds', 'den': 'monster den', 'glade': 'magical glade', 'mine': 'crystal mine'}

        TERRAINS = ['plains', 'hills', 'forest', 'wasteland', 'desert', 'swamp', 'lake', 'mountain']
        GLYPH_NAMES = {'☀': 'Day tactic mark', '☾': 'Night tactic mark'}

        def plain_name(x):
            t, txt = x['title'].strip(), re.sub(r'\s+', ' ', x['text']).strip()
            return (t if t and len(t) <= 40 else re.sub(r'\d+(/\d+)?', '', txt).strip(' :/·-')[:40]).lower()

        def sym_name(x):
            t, txt = x['title'].strip(), re.sub(r'\s+', ' ', x['text']).strip()
            if x['kind'] == 'glyph':
                g = x['glyph']
                if g in GLYPH_NAMES: return f"{g}  {GLYPH_NAMES[g]}"
                label = txt.replace(g, '').strip() if txt and len(txt) <= 30 else ''
                label = label or re.split(r'[:(]', t)[0].strip()[:48] or ('in the ' + x['screens'][0].lower())
                return f"{g}  {label}"
            uses = re.findall(r'href="#([iset])-([A-Za-z]+)"', x['key'])
            if len(uses) == 1:
                k, n = uses[0]
                return f"{KINDS[k]}: {SITE_NAMES.get(n, n)}"
            first = txt.split(' ')[0].lower() if txt else ''
            for tn in TERRAINS:
                if first.startswith(tn): return f"Terrain symbol: {tn}" + (' (space info)' if 'Space info' in x['screens'] else '')
            if t and len(t) <= 40: return t[0].upper() + t[1:]
            core = re.sub(r'\d+(/\d+)?', '', txt).strip(' :/·-')
            return (core[:40] or t[:60] or 'Drawn symbol')

        def sym_group(x):
            sc = x['screens'][0]
            return {'Title screen': 'Title screen', 'Tactic choice': 'Tactic choice', 'Board': 'Board and panels', 'Card menu': 'Board and panels',
                    'Offer cards': 'Cards and offers', 'Space info': 'Map info', 'How to win': 'Score guide', 'Encyclopedia': 'Encyclopedia',
                    'Encyclopedia entry': 'Encyclopedia'}.get(sc, sc)

        # Which builds draw a picture where main draws a symbol: their painted icons, by tip or name.
        painted_on = {}
        for r, (syms, hd) in SYM.items():
            for x in syms:
                if x['kind'] == 'painted' and plain_name(x): painted_on.setdefault(plain_name(x), set()).add(r.split('/', 1)[1])
        # Branches whose interface code differs from main can show symbols main does not.
        ui_changed = {r for r in REFS[1:] if git('diff', '--name-only', f'origin/main...{r}', '--', 'src/ui', ':!src/ui/artdata.ts').strip()}
        merged = {}
        for r in REFS:
            if r not in SYM or (r != 'origin/main' and r not in ui_changed): continue
            syms, hd = SYM[r]
            for x in syms:
                if x['kind'] == 'painted': continue
                k = (x['kind'], x['key'] if x['kind'] == 'svg' else x.get('glyph', '') + sym_name(x))
                if k not in merged and r != 'origin/main' and any(k[0] == 'svg' and sym_name(x) == sym_name(m['x']) for m in merged.values()): continue
                merged.setdefault(k, {'x': x, 'refs': {}})['refs'][r] = (x, hd)
        for (kind, _), m in merged.items():
            x = m['x']; imgs = []; name = sym_name(x); glyph = x.get('glyph', '')
            first = next(r for r in REFS if r in m['refs'])
            sx, hd = m['refs'][first]
            if sx.get('png'):
                im = Image.open(os.path.join(hd, sx['png'])).convert('RGBA'); im.thumbnail((220, 220))
                buf = io.BytesIO(); im.save(buf, 'WEBP', quality=80, method=6)
                src = f"sym/{first.split('/', 1)[1]}/{len(pics)}.webp"
                pics[('sym', src)] = (src, 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(), f'{im.width}×{im.height}')
                gone = []
                if first == 'origin/main' and kind == 'svg':
                    if name.startswith('Icon: '):
                        gone = [b.split('/', 1)[1] for b in REFS[1:] if f"icon-{name[6:]}.webp" in USED[b]]
                    elif not name.startswith(('Site symbol', 'Terrain symbol', 'Enemy group')) and plain_name(x):
                        gone = sorted(painted_on.get(plain_name(x), set()) - {'main'})
                cap = 'drawn by the game, no illustration' + (f' (only on {first.split("/", 1)[1]})' if first != 'origin/main' else '')
                if gone: cap += '; painted on ' + ', '.join(gone)
                imgs.append({'src': src, 'label': 'Drawn' if kind == 'svg' else 'Glyph', 'file': f'drawn symbol ({kind})', 'px': f'{im.width}×{im.height}',
                             'st': 'replaced' if gone and first == 'origin/main' else 'drawn', 'cap': cap, 'ar': f'{im.width}/{im.height}',
                             'key': 'sym-' + re.sub(r'[^A-Za-z0-9_.~:@+-]+', '-', f'{kind}-{ord(glyph) if glyph else 0}-{name}')[:150]})
            where = ('Seen on: ' + ', '.join(x['screens']) + '.') + (f" Its tip: “{x['title']}”." if x['title'] and len(x['title']) > 40 else '') + (f" Next to: {x['text'][:60]}." if x['text'] and kind == 'svg' else '')
            items.append({'cat': 'Drawn symbols', 'sub': sym_group(x), 'name': name, 'where': where, 'imgs': imgs,
                          'note': '' if imgs else 'Drawn by CSS; no picture captured.'})

    stamp = {r: git('rev-parse', r).strip() for r in REFS}
    meta = {'built': subprocess.run(['date', '+%-d %B %Y, %H:%M %Z'], capture_output=True, text=True, env={**os.environ, 'TZ': 'America/Los_Angeles'}).stdout.strip(),
            'branches': [{'name': b, 'status': STATUS['origin/' + b]} for b in branches]}
    json.dump({'meta': meta, 'items': items + shots}, open(f'{OUT}/items.json', 'w'))
    json.dump(stamp, open(f'{OUT}/stamp.json', 'w'), indent=1)
    # Pictures in parts of at most 60 (the sharing review reads files with up to a few hundred data URLs).
    chunks, cur, size = [], {}, 0
    for src, data, _ in pics.values():
        if cur and (len(cur) >= 60 or size + len(data) > 2_400_000): chunks.append(cur); cur, size = {}, 0
        cur[src] = data; size += len(data)
    if cur: chunks.append(cur)
    for k, c in enumerate(chunks): json.dump(c, open(f'{OUT}/pics/p{k}.json', 'w'))
    html = open(os.path.join(HERE, 'index.html')).read().replace('const N=8;', f'const N={len(chunks)};')
    open(f'{OUT}/index.html', 'w').write(html)
    files = ['index.html', 'items.json', 'stamp.json'] + [f'pics/p{k}.json' for k in range(len(chunks))]
    json.dump([{'as': f, 'path': os.path.join(OUT, f)} for f in files], open(f'{OUT}/publish.json', 'w'), indent=1)
    print(json.dumps({'components': len(items), 'pictures': sum(len(i['imgs']) for i in items), 'parts': len(chunks), 'refs': stamp}, indent=1))


main()
