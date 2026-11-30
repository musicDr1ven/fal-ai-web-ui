# Tasks

The project has no test runner. Each task names a `node -e`, `curl`, or in-app check to verify it. Back up the catalog first with `sqlite3 data/models.db ".backup data/models.db.bak-pre-ratings"` (not a file copy: the WAL file holds uncheckpointed data).

## 1. Storage and attribution

- [x] 1.1 In `lib/db.js`, add the `outputs` table (url PK, media, endpoint_id, rating 1–5 nullable, created_at, rated_at) and its endpoint index to `migrate()`, and bump `SCHEMA_VERSION`. Verify against a copy of the DB (`MODELS_DB_PATH=<copy>`) that opening it twice creates the table once, with no errors and an unchanged models table.
- [x] 1.2 Add an output-attribution helper module (e.g. `lib/outputRatings.js`) with: `recordOutputs(db, items, endpointId)`, `reconcileOutputs(db)` (lists both output folders and inserts missing rows, resolving the filename slug to exactly one catalog endpoint or NULL), `getRatings(db)`, and `setRating(db, url, rating)`. Verify with a `node -e` run against a DB copy: the reconcile attributes 76 of today's 81 files and leaves the 5 slug-less files NULL, a second run inserts nothing, and the averages for a model rated 5/4/3 come out as 4.0 from 3.
- [x] 1.3 In `pages/api/generateImage.js`, record every saved image, mask, and video with the request's model after saving. Verify by generating one cheap image (`fal-ai/fast-sdxl`) and checking `select * from outputs where url = '<new url>'` shows that endpoint and a NULL rating.

## 2. Ratings API and model averages

- [x] 2.1 Add `pages/api/ratings.js`. GET runs the reconcile and returns `{ outputs, models }`. PUT `{ url, rating }` saves 1–5 or clears with `null`, and returns the output plus its model's `{ average, count }`. It answers 404 for unknown URLs, 409 for unattributed outputs, and 400 for invalid ratings. Verify with `curl`: a rate → re-rate → clear sequence changes the model's average as expected, and each error case returns its status.
- [x] 2.2 Add `rating: { average, count } | null` to selected models (LEFT JOIN the aggregate in `pages/api/models/selection.js`, pass it through `serializeModel`). Verify that `curl /api/models/selection` shows the rating for a model rated in 2.1 and `null` for unrated ones.
- [x] 2.3 Document both endpoints and the new `rating` field in the README API sections. Verify that the documented request and response shapes match `curl` output.

## 3. Rating in the display panel

- [x] 3.1 Create `app/components/StarRating.js`: five buttons in a radiogroup with hover preview, arrow-key support, aria labels, a click on the active star to clear, and a disabled state with a "Model unknown for this output" note. Verify in the app with keyboard and mouse that the stars fill, preview on hover, and clear on a second click.
- [x] 3.2 In `app/page.js`, load `GET /api/ratings` on mount, show `StarRating` in a bar at the top of the display panel for the previewed output (hidden while loading or with no preview), PUT on change with an optimistic update and rollback, mark new generations as attributed and unrated, and merge the returned model average into `selectedModels`. Verify in both modes: rate an image and a video, reload, and see both ratings restored from history. A slug-less old image shows disabled stars.
- [x] 3.3 Add a README section on rating outputs. Verify the described steps match the UI.

## 4. Minimum-stars filter in the Generate form

- [x] 4.1 In `GenerateForm`, add a per-instance "Minimum stars" select (Any, 1★–5★) above "Select Model". Filter the drop-down by the one-decimal average (unrated models hidden when a minimum is set), label rated options with `★x.x (n)`, run the keep-or-pick-first model effect on the filtered list, and show the "No selected {media} models have N★ or more" message with submit disabled when nothing qualifies. Verify in the app that a 4★ minimum lists only qualifying models, Any lists all, Image and Video keep separate values, a too-high minimum shows the message and disables Generate, and rating an output so a model crosses the threshold adds it to the list without a reload.
- [x] 4.2 Update the README model-selection section for the filter and the drop-down rating labels. Verify the wording matches the UI.

## 5. Integration check

- [x] 5.1 End-to-end pass: rate several outputs from two models in each mode, filter by different minimums, generate one new image and rate it right away, reload, and confirm ratings, averages, and filters behave as specified. Confirm `openspec validate add-output-ratings --strict` passes and no output files were renamed or moved.

## Workflow follow-up

- Archive the change with `/opsx:archive` after review.
