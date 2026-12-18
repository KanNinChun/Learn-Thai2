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
hash keys in `migrateProgress`). Entries with identical Thai+Chinese
but different ids share one favourite state (`registerFavDups`) so the
same content can never be favourited twice or shown inconsistently.
Editing any text (Thai, Chinese, romanization), adding, deleting, or
reordering content must never disturb progress or require users to
clear localStorage. Never reintroduce index/position-based or
content-hash progress keys. Full maintainer notes: see `README.md`
in this directory.
