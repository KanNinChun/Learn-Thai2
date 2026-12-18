# Building this web artifact

This directory is a web artifact — a lite static page: one self-contained
`index.html` plus any binary assets under `./assets/`, with no server, database,
or migrations (see `space.json` for its runtime and slug).

Build, audit, and ship it only through the web-artifact tools your builder
instructions describe. Do not hand-edit the built bundle under
`~/workspace/ts-spaces/<slug>/.space-build/`, and do not `bun run build`:
neither publishes the artifact.

If you are not the builder subagent (for example, the main assistant landed
here), do not build from this directory. List the existing artifacts and
request a change by describing the edit — that spawns a builder to do the
work.

## Working method and UI/UX rules (user requirement — read first)

The user cares a lot about UI/UX detail. For every change — feature, layout,
or content — follow this order; never jump straight to editing:

1. **Think first**: what problem is being solved, how the user actually uses
   it (phone first, desktop must also work well), and how/why the current
   code does it.
2. **Consider the possibilities**: alternative approaches and their trade-offs,
   edge cases, and what could break — the same content appearing on several
   pages (dedupe, one consistent state site-wide), old data / learning
   progress / favourites being lost (migration needed?), progress
   backup/restore compatibility with old backups, complete sentences with no
   dropped words, one consistent romanization per Thai word, male/female
   versions in sync, word-breakdown glosses matching the sentence context.
3. **Implement step by step**: small steps, verify each one — run
   `tools/assign-ids.js` and `tools/validate-data.js` after content changes;
   actually click through UI changes and check both narrow phone and wide
   desktop layouts before calling it done. No big-bang rewrites.

UI design follows mainstream-site conventions; do not invent odd designs:

- Buttons must be clearly visible and obviously tappable — no grey/invisible
  controls. Favourite button: pale-gold fill + gold outline "☆ 收藏",
  solid gold "★ 已收藏" when on; inside word-breakdown cards it shrinks to
  one small gold star at the top-right (hollow = off, solid = on).
  Same style, same position, everywhere.
- No big colour blocks eating layout: a small button stays small; never
  stretch a star into a full-height coloured panel that deforms the card.
- No ugly browser defaults: the blue mobile tap highlight is disabled
  (`-webkit-tap-highlight-color: transparent`, site's own `:active` feedback
  instead — do not remove); scrollbar is a single muted colour, thin and
  rounded, no gradient, no hover tricks.
- Compact, non-duplicated layout: header/nav must not take half the screen
  (category chips in one row + hamburger menu); never repeat a feature on
  two pages (the homepage has no sentence-category list — that lives on the
  sentences page and in the menu); long pages use collapsible sections
  (grammar page: four big sections, collapsed by default).
- Touch swipe, mouse drag, and mouse wheel must all work (chip rows drag and
  wheel-scroll horizontally; expanded detail areas auto-collapse when scrolled
  fully out of view in either direction, without the visible content jumping).
- Fullscreen immersion: header fullscreen button (`requestFullscreen`) plus
  PWA install (manifest + icons in `assets/`); hide the fullscreen button
  when already running as an installed app.

Full maintainer notes, including the Chinese version of these rules and all
content/data conventions: see `README.md` in this directory. Keep README and
this file in sync with the site whenever behaviour changes.

## Content maintenance rule (do not break)

Content lives only in `assets/data/*.json` — edit those files to add,
remove, or reorder words/phrases/categories. Every favouritable item
carries a permanent `id` in the data — phrases `p-####`, words
`w-####`, scenario answers `a-####`, scenario asks `q-####`, dialogue
lines `d-####`, function words `f-####`, sentence patterns `t-####`,
exercises `e-####`, song vocab `m-####`, song lines `l-####` (slang,
grammar/appendix sections, and quiz questions keep their slug ids) —
assigned automatically by `tools/assign-ids.js`; never type or edit
ids by hand, and never reuse a deleted entry's id (the next-number
counters live in `tools/id-counters.json`). After adding content, run
`node tools/assign-ids.js` once to assign ids to the new entries, then
`node tools/validate-data.js`; both validate uniqueness and fail
loudly on duplicates. Learner progress in localStorage is keyed by
that stable id, never by position or content text: phrase keys are
`ph:` + id, word keys are `wd:` + id, other favourites live in `fx`
with typed keys like `sa:`/`sq:`/`dl:`/`gf:`/`gp:` + id (see the
`*Key` functions in `index.html`, progress format version 3, with
automatic migration of legacy v1 index-based keys and v2 Thai+Chinese
hash keys in `migrateProgress`). Favourites cover everything site-wide —
phrases, words, scenario asks/answers, dialogue lines, grammar function
words/patterns/sections/exercises, slang, song vocab/lines, appendix
sections, quiz questions, and word-breakdown words (breakdown words have
no id: key `bw:` + hash of Thai + core meaning, resolved onto the matching
vocab entry by `buildBreakdownIndex()` when one exists, otherwise kept as
a breakdown-only favourite grouped by source on the favourites page).
Entries with identical Thai+Chinese
but different ids share one favourite state (`registerFavDups`) so the
same content can never be favourited twice or shown inconsistently, and
the favourites page auto-groups by original category.
Editing any text (Thai, Chinese, romanization), adding, deleting, or
reordering content must never disturb progress or require users to
clear localStorage. Never reintroduce index/position-based or
content-hash progress keys. Full maintainer notes: see `README.md`
in this directory.
