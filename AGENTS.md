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
remove, or reorder words/phrases/categories. Every phrase, word, and
scenario answer carries a permanent `id` in the data (`p-####`,
`w-####`, `a-####`), assigned automatically by `tools/assign-ids.js` —
never type or edit ids by hand, and never reuse a deleted entry's id
(the next-number counters live in `tools/id-counters.json`). After
adding content, run `node tools/assign-ids.js` once to assign ids to
the new entries; it also validates uniqueness and fails loudly on
duplicates. Learner progress in localStorage is keyed by that stable
id, never by position or content text: phrase keys are `ph:` + id,
word keys are `wd:` + id (see `phraseKey`/`wordKey`/`answerKey` in
`index.html`, progress format version 3, with automatic migration of
legacy v1 index-based keys and v2 Thai+Chinese hash keys in
`migrateProgress`). Editing any text (Thai, Chinese, romanization),
adding, deleting, or reordering content must never disturb progress
or require users to clear localStorage. Never reintroduce
index/position-based or content-hash progress keys. Full maintainer
notes: see `README.md` in this directory.
