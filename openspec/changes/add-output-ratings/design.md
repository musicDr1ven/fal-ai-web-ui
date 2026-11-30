# Design

## Context

See proposal.md for motivation. Relevant current state:

- Outputs are plain files: images in `public/outputs/`, videos in `public/outputs/videos/`. Nothing records which model made a file except its name, `generated-<image|video>-<timestamp>[-n]-<model-slug>.<ext>`. The slug is the endpoint ID with every non-alphanumeric run turned into `-`, cut to 60 characters (`slugFor` in `lib/outputs.js`).
- Matching those slugs against the catalog today, 76 of 81 outputs map to exactly one model. None map to two. The other 5 are old files with no slug at all (e.g. `generated-image-1727713557322.jpeg`).
- `app/page.js` keeps `preview[mode]` as a public URL (e.g. `/outputs/videos/…mp4`) and renders the display panel. `GenerateForm` gets `selectedModels` already split by media type, and its effect resets the chosen model to the first entry when the current one leaves the list.
- `GET /api/models/selection` returns the selected models through `serializeModel`. The catalog lives in SQLite (`lib/db.js`), with an idempotent `migrate()` guarded by `SCHEMA_VERSION` so a dev server holding its connection across hot reloads still applies new steps.

## Goals / Non-Goals

**Goals:**
- Attribute every output to its model reliably from now on, without depending on filename parsing for new files.
- Keep ratings and attribution in the same SQLite file as the catalog, so they survive restarts and back up together.
- Make the filter a client-side view over data the Generate tab already loads.

**Non-Goals:**
- Cleaning up rows for output files deleted by hand (they keep counting toward the model's average).
- Ratings anywhere other than the display panel and the Generate drop-down.

## Decisions

### 1. One `outputs` table holds attribution and rating
```sql
CREATE TABLE outputs (
  url TEXT PRIMARY KEY,          -- public path, e.g. /outputs/videos/x.mp4
  media TEXT NOT NULL,           -- 'image' | 'video'
  endpoint_id TEXT,              -- NULL when unknown
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),  -- NULL when unrated
  created_at TEXT NOT NULL,
  rated_at TEXT
);
CREATE INDEX idx_outputs_endpoint ON outputs(endpoint_id);
```
Added through `migrate()` with a `SCHEMA_VERSION` bump. Keying on the public URL matches what `page.js` already holds for the preview and history, so the client never needs to translate.

*Alternative:* a separate `ratings` table joined to an `outputs` table. Rejected: one row per output with a nullable rating is enough, since there's one rating per output and no history.

*Alternative:* a JSON sidecar file next to each output. Rejected: averages would need a directory scan, and the files would clutter `public/`.

### 2. Attribution is recorded at save time, backfilled from filenames
`pages/api/generateImage.js` inserts an `outputs` row (with `endpoint_id = model`) for every saved image, mask, and video right after `saveImageOutputs` / `saveVideoOutputs`, using `INSERT OR IGNORE`.

For files saved before this change, `GET /api/ratings` reconciles lazily. It lists both output folders and, for any file without a row, parses the slug and looks it up in a slug → endpoint map built from all catalog models, unavailable ones included. A single match gives that endpoint. No slug, no match, or several matches inserts the row with `endpoint_id = NULL`. The reconcile is idempotent and cheap (≈80 files), and runs on page load, so files that appear by other means are picked up too.

*Alternative:* backfill once inside `migrate()`. Rejected: `migrate()` runs at DB open and shouldn't depend on the filesystem layout. It also wouldn't catch files added later.

### 3. Ratings API
- `GET /api/ratings` → `{ outputs: { [url]: { endpointId, rating } }, models: { [endpointId]: { average, count } } }`. Runs the reconcile first.
- `PUT /api/ratings` with body `{ url, rating }` (1–5, or `null` to clear) → `{ output, model: { endpointId, average, count } }`. It rejects unknown URLs (404), unattributed outputs (409 "model unknown"), and invalid ratings (400). The URL must exist as a row, which also confines it to the two output folders.

Averages come from `SELECT endpoint_id, AVG(rating), COUNT(rating) … WHERE rating IS NOT NULL GROUP BY endpoint_id`.

### 4. Model averages ride along with selected models
`GET /api/models/selection` LEFT JOINs that aggregate, and `serializeModel` adds `rating: { average, count } | null`. GenerateForm already receives these models, so the filter and the drop-down labels need no extra request. After a successful PUT, `page.js` merges the returned `model` aggregate into `selectedModels` in place, so the drop-down updates immediately without refetching.

### 5. Star control on the display panel
A new `app/components/StarRating.js` renders five buttons in a `role="radiogroup"`, with hover preview, arrow-key support, and `aria-label`s ("Rate 4 stars"). Clicking the active star sends `null`. `page.js` places it in a slim bar pinned to the top of the display panel (`col-span-7`), above the image or video, and hides it while loading or when nothing is previewed. Ratings update optimistically and roll back with an inline error if the PUT fails. For unattributed outputs it renders disabled with "Model unknown for this output".

`page.js` loads `GET /api/ratings` once on mount (alongside the history lists) and keeps `ratings[url]` in state. A new generation adds its URLs as unrated, attributed entries locally, so the stars work immediately without a refetch.

### 6. Minimum-stars filter lives inside each GenerateForm
Each of the two mounted `GenerateForm` instances (one per mode) keeps its own `minStars` state (`0` = Any). That gives per-mode values for free, matching how the forms already keep per-mode model and values. The filter is a compact select labeled "Minimum stars" above "Select Model". The visible list is `selectedModels.filter(m => minStars === 0 || (m.rating && m.rating.average >= minStars))`. Option labels append ` ★${average.toFixed(1)} (${count})` for rated models.

The existing "keep the chosen model if it's still listed, otherwise pick the first" effect now runs on the filtered list, so a filtered-out model is replaced by the first qualifying one. When the filtered list is empty but `selectedModels` isn't, the form shows "No selected {media} models have {N}★ or more. Lower the minimum or rate more outputs." and disables submit. This is distinct from the existing "no models selected" message.

Averages compare unrounded (`3.95 < 4`), while the label shows one decimal. A model can read "★4.0" yet not meet a 4★ minimum. To avoid that confusion, compare against the value rounded to one decimal, which is the number the user sees.

## Risks / Trade-offs

- [Two endpoints could truncate to the same 60-character slug] → The backfill treats multiple matches as unknown instead of guessing. New outputs don't depend on slugs.
- [Deleting an output file by hand leaves its rating counting toward the model] → Accepted for now (Non-Goals). The reconcile could later mark missing files, without any change to the API shape.
- [An unattributed output can't be rated] → It's only the 5 oldest files today, and the panel explains why.
- [The filter may move the chosen model in the drop-down] → It only happens when the user raises the minimum past the current model's average, which is the intent of filtering.
- [A large history makes the reconcile scan slower] → It's one `readdir` per folder plus a set lookup. If it ever grows to thousands of files, it can run only when the folder's mtime changes.

## Migration Plan

1. On first start, `migrate()` creates `outputs`. The first page load's `GET /api/ratings` backfills existing files.
2. Rollback: revert the code. The extra table is ignored by older code. No output files are touched.
