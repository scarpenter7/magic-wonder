# Illustration catalogue

A page listing every in-game component of the Midjourney set with the pictures it uses: what the game shows now
(main), what is finished on a branch and waiting to merge, and what is still being iterated. Sam can mark any
picture as needing work and comment on it.

- Artifact: https://claude.ai/artifact/RxiXbQYZdmvar8yB43Qehh (slug `ca22d3d0-9b90-463c-bf57-fb9593571b84`)
- A scheduled task rebuilds and republishes it twice a day. Any session that changes art should also rebuild it
  when its work is pushed, so the page never lags behind.

## Rebuild and publish

```
python3 scripts/art/catalog/build_catalog.py --out /tmp/illus-catalog
```

It fetches origin, reads main and every unmerged branch that changes `art/midjourney/`, and writes the page to
`--out`, with `publish.json` listing the files. Publish them all to the slug above with the artifact tool's
`publish_files` (mode `patch`, base_version from `get_artifact`). `stamp.json` holds the commits the build came
from: if the published `stamp.json` already matches, there is nothing to publish. `--no-shots` skips the
screenshots and the drawn symbols (Playwright and Chromium are needed for them). `CATALOG_WORK=<dir>` keeps them
between runs.

- `branches.json`: list a branch under `iterating` while its art is still being worked on (the rest show as
  waiting to merge), under `ignore` to leave it out; `notes` adds a line to a component by its catalogue name
  (for example a batch that is still generating).
- Drawn symbols (icons, marks and button glyphs with no illustration) are found by `harvest.py`, which plays each
  build through the title, board, offers, space info, score guide and encyclopedia and records every small SVG with no
  painting and every symbol character. A screen it does not visit is not covered: add it there.
- `templates.py` captures a whole card face of each kind and colour from each build that draws cards differently;
  `hexes.py` captures one space of each terrain close up on the board, from main and each branch that changes the land.
- New heroes, cards, Units, enemies, Skills and tactics appear on their own (from `dump.ts`). A picture no component
  claims shows under "Other": give it a home in `build_catalog.py`.

## Marks: pictures that need work

The page keeps marks in its own database, collection `marks`, one document per picture: its file name without the extension,
or `sym-…` for a drawn symbol: `{file, component, cat, sub, label, status: "open" | "fixed", marked, at, comments: [{who, text, at}]}`,
`who` being `owner` (Sam), `claude` or `other`.

- Read them with `db_list` (slug above, collection `marks`).
- To answer, re-read the document and write it back whole with `db_write` (op `set`, its `ifVersion`), the new
  comment appended with `who: "claude"`.
- When the fix is pushed, set `status: "fixed"` and append a comment saying what changed and on which branch. Sam
  checks it and clears the mark, or reopens it with a comment. Never delete a mark yourself.
