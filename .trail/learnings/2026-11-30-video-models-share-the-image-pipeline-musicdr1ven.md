---
title: "Video models share the image pipeline, and unrenderable optional fields are hidden rather than forcing raw JSON"
author: MusicDr1ven
date: 2026-11-30
branch: feature/upgrades
cost: { minutes: 45, tokens: 462513 }
id: l-b35ae804
scope: repo
status: active
src: agent
touches:
  - README.md
  - app/components/ElapsedTime.js
  - app/components/GenerateForm.js
  - app/components/ImageField.js
  - app/components/MediaView.js
  - app/components/ModelsTab.js
  - app/components/schemaForm.js
  - app/layout.js
  - app/page.js
  - lib/db.js
---

## Decided
- Video support reuses the image generation path: one generate endpoint branches on the model's stored media type instead of the client choosing a route. A model tagged with both image and video output counts as video.
- The Generate tab keeps two form instances mounted (one per mode) and hides the inactive one, instead of lifting form state up. This keeps each mode's values, schema cache and in-flight uploads with no rewrite of the form component.
- Only a *required* field the form can't render forces raw JSON. Optional unrenderable fields are left out of the form and the request, and listed in a "Not shown" note so we can see which field types are worth supporting next (mostly "array of objects").
- For video models, fal's pricing API returns a base rate that understates real runs (Pixverse v6: $0.005/second stored, but $0.025–$0.115/s depending on resolution and audio). Video cards label it "base rate" and show the catalog's prose pricing text too. Image cards are unchanged.

## Tried and ruled out
- Forcing raw JSON whenever any field was unsupported: an optional `keyframes` array (ignored on Grok Lite anyway) hid the image picker on image-to-video models, and about 20 image models had the same problem.

## Watch out
- Back up the catalog DB with SQLite's backup command, not a file copy: the WAL file can hold megabytes of data that hasn't been checkpointed yet.
- The Next dev server keeps its DB connection across hot reloads, so a new migration step won't run until you bump the schema version constant (or restart the server).
- After a long gap between catalog refreshes, models that fal has delisted get marked unavailable, even ones you had selected. That's the intended rule, not a bug from the media filter.

In the code:
- lib/db.js: migrate() and SCHEMA_VERSION; backup with `sqlite3 data/models.db ".backup data/models.db.bak"`
- lib/falModels.js: isGenerationModel / mediaTypeOf
- pages/api/generateImage.js: media_type branch
- app/components/schemaForm.js: buildFields returns hiddenFields and blockingFields
- app/page.js: two GenerateForm instances keyed by mode
- Pricing text is markdown with `*` used as multiplication in token formulas. Strip only `**`, `__`, backticks and links, not single `*` or `_`, or formulas and names like fal_ai break.

- app/components/ModelsTab.js: plainPricingText, base-rate label, selection PATCH response merged into the card
