# Proposal

## Why

With hundreds of image and video models selectable, the Generate drop-down gets long and there is no record of which models actually produced good results. Rating each output as you review it builds that record as you go, and filtering the drop-down by those ratings keeps the models that work for you within reach.

## What Changes

- A row of five stars at the top of the display panel rates the output currently being previewed (image or video), from 1 to 5. Clicking the current rating again clears it. The stars show the output's saved rating whenever it is previewed again.
- Each rating is stored per output and attributed to the model that generated it. A model's star level is the average of its rated outputs, along with how many outputs were rated.
- New outputs record which model generated them at generation time. Existing outputs are attributed from the model name in their filename. Outputs whose model can't be determined (5 old files today) show the stars disabled with a "model unknown" note.
- A "Minimum stars" filter (Any, 1★–5★) above the Generate model drop-down, in both Image and Video modes, limits the drop-down to selected models whose average is at least that value. Unrated models are hidden while a minimum is set. Each mode keeps its own filter value.
- The drop-down shows each rated model's average and count next to its name (e.g. "FLUX.1 [dev] ★4.2 (5)").
- When the filter leaves no models, the form explains that no selected models meet the minimum and disables generation.

Out of scope: ratings on Models tab cards, sorting by rating, notes/tags on outputs, and deleting outputs.

## Capabilities

### New Capabilities
- `output-ratings`: rating previewed outputs, storing ratings per output with model attribution, computing each model's average, and the drop-down's minimum-stars filter.

### Modified Capabilities
- `generation-execution`: each saved output is recorded with the model that generated it.
- `model-browser-ui`: the Generate drop-down lists only selected models that meet the active minimum-stars filter and shows their average rating.

## Impact

- **Code**: `lib/db.js` (new `outputs` table for attribution and ratings, migration and backfill), `lib/outputs.js` / `pages/api/generateImage.js` (record attribution on save), new `pages/api/ratings` endpoint, `lib/serialize.js` and `pages/api/models/selection.js` (model averages), `app/page.js` (stars on the display panel), new `app/components/StarRating.js`, `app/components/GenerateForm.js` (filter and drop-down labels).
- **APIs**: new `GET /api/ratings` and `PUT /api/ratings`; `GET /api/models/selection` items gain `rating: { average, count }`.
- **Data**: a new SQLite table in `data/models.db`. No output files are renamed or moved.
- **Dependencies**: none.
