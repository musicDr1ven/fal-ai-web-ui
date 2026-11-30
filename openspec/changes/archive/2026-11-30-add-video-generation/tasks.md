# Tasks

The project has no test runner. Each task gives a `node` one-liner or an in-app check to verify it. Back up `data/models.db` before group 1.

## 1. Catalog: import video models and record media type

- [x] 1.1 In `lib/db.js`, add `media_type TEXT NOT NULL DEFAULT 'image'` to the `models` schema plus an index. Add an idempotent migration in `createDb()`: add the column if `PRAGMA table_info(models)` lacks it, then backfill `video` where `output_modalities` contains `"video"`. Verify by starting the app twice against the existing DB: no error, `sqlite3 data/models.db "select media_type, count(*) from models group by 1"` shows all existing rows as `image`, and the selected count is unchanged.
- [x] 1.2 In `lib/falModels.js`, replace `isImageModel` with `isGenerationModel` (accept `output:image` OR `output:video`, keep status/removed/training exclusions, export `isImageModel` as an alias). Set `media_type` in `normalizeModel()` (video wins when both tags exist) and include it in the upsert insert/update columns. Verify with a `node -e` check that feeds synthetic items (image, video, audio, 3D, training-with-video) to `isGenerationModel`/`normalizeModel` and prints the expected keep/drop and `media_type` results.
- [x] 1.3 Expose `mediaType` from `lib/serialize.js`. Verify that `GET /api/models/selection` returns `mediaType: "image"` for the seeded Flux models.
- [x] 1.4 Run "Refresh models" in the app. Verify video models are imported (`select count(*) from models where media_type='video'` > 0), previously selected models are still selected, and no video model is auto-selected.
- [x] 1.5 Update the README "Model Catalog" section: video endpoints are now imported, plus the media filter. Verify the README no longer says video endpoints are skipped.

## 2. Models tab: media filter and badge

- [x] 2.1 In `pages/api/models/index.js`, accept `media=image|video` (ignore other values), filter by `media_type`, compute `categories` under the active media filter, and return `mediaCounts`. Verify that `curl '/api/models?media=video&pageSize=5'` returns only `mediaType: "video"` items, that its categories include `text-to-video`, and that `media=bogus` behaves like no filter.
- [x] 2.2 In `app/components/ModelsTab.js`, add an All/Image/Video media filter (with counts) beside Category. Reset the category when the media filter changes and it no longer applies. Add an Image/Video badge on cards. Change the count text to "N models match your filters" and the empty-state copy to "image and video models". Verify in the app that choosing Video lists only video cards with Video badges, the category list narrows to video categories, and the count updates.

## 3. Server: persist and return video outputs

- [x] 3.1 In `lib/outputs.js`, factor the save loop into a shared `saveOutputs()` that streams downloads to disk. Keep `saveImageOutputs()` behavior (folder `public/outputs/`, `generated-image-` prefix, same extensions). Verify by generating one image in the app: the filename pattern, the history entry, and the response `images[]` are unchanged.
- [x] 3.2 Add `extractVideoOutputs()` (`video`, `videos[]`, and a depth-limited walk on `video/*` content type or `.mp4|.webm|.mov|.m4v`) and `saveVideoOutputs()` (folder `public/outputs/videos/`, created if missing, `generated-video-<ts>[-n]-<slug>.<ext>`, content-type→extension map for mp4/webm/quicktime). Verify with a `node -e` check that the extractor returns the right URLs for `{video:{url,content_type}}`, `{videos:[…]}`, a nested `{data:{output:{url:'…mp4'}}}`, and an image-only result (empty).
- [x] 3.3 In `pages/api/generateImage.js`, select `media_type` and branch: image keeps the existing response plus `media: 'image'`. Video extracts and saves videos and responds `{ media: 'video', videoUrl, videos, warnings }`, or returns a 502 "The model returned no video outputs" error when none are found. Partial save failures return warnings. Verify that an image generation response includes `media: "image"` and `imageUrl`, and (after group 5 or via `curl`) that a cheap text-to-video model writes a file to `public/outputs/videos/` and returns `videoUrl`.
- [x] 3.4 Add `pages/api/getGeneratedVideos.js` listing `public/outputs/videos/` by video extension (empty list when the folder is missing). Verify that `curl /api/getGeneratedVideos` returns `{ "videos": [] }` before any video exists and lists the file after 3.3.
- [x] 3.5 Update the README API sections (Generate Image API response `media`/`videoUrl`/`videos`, new Get Generated Videos API) and note where videos are saved. Verify the documented `curl` examples match the actual responses.

## 4. Display: video playback, modal and history

- [x] 4.1 Create `app/components/MediaView.js`. It renders `<img>` or `<video>` from the file extension, with a `variant` for preview (controls, playsInline, preload metadata, fits the panel), thumbnail (muted, no controls, `#t=0.1`), and modal. On video `onError` it shows a "can't play this format here" message with a download link. Verify in the app: an mp4 plays with controls, and a deliberately broken URL (rename a copy to `.mp4`) shows the fallback with a working link.
- [x] 4.2 In `app/page.js`, add `mode` state and per-mode `preview`, `history` and `loading`. Fetch image history from `/api/getGeneratedImages` and video history from `/api/getGeneratedVideos`, both sorted newest first by filename timestamp. Render the preview panel, modal and history list through `MediaView` for the active mode. Title the history "Image History" or "Video History". Verify that in Video mode the history shows only videos with still-frame thumbnails and no audio plays, clicking one previews it, and the modal plays it full size.

## 5. Generate tab: mode toggle and per-mode forms

- [x] 5.1 Add the Image/Video toggle to the Generate tab (Image by default). Render two `GenerateForm` instances (one per mode) and hide the inactive one with CSS. Pass each one `mode`, the selected models filtered by `mediaType`, its own `onGenerated`/`onLoadingChange`, and `previewedImage = preview.image`. Verify the toggle round trip: an image-mode prompt and model survive switching to Video and back, and each mode's preview is restored.
- [x] 5.2 In `GenerateForm`, use mode-aware copy: a "No video models selected…" empty state pointing to the Models tab, "Generate image →"/"Generate video →", and the "fal.ai Generator" heading (page header too). Handle the `videoUrl`/`videos[]` response by calling `onGenerated` with media `video`. Verify in Video mode with no video models selected that the empty state shows and submit is disabled. Then select a video model and generate: the new video becomes the preview and tops the video history.
- [x] 5.3 Add the elapsed-time indicator: record a start time on submit, tick every second while loading, and show "m:ss" plus the "video runs can take several minutes" note in the form and the preview panel spinner (video mode). Verify the timer counts during a video run and stops when it finishes or fails.
- [x] 5.4 Confirm `ImageField`'s previewed-image option uses `preview.image` in both modes. Verify the flow: preview an image in Image mode, switch to Video, select an image-to-video model, choose "previewed image", and generate. The image is re-hosted and the video is produced. With no image ever previewed, the option is disabled with its explanation.
- [x] 5.5 Update the README generation, history and model-selection sections for the Image/Video toggle and per-mode history. Verify the steps described match the UI labels.

## 6. Integration check

- [x] 6.1 End-to-end pass: refresh the catalog, select one image model, one text-to-video model, and one image-to-video model. Generate in each mode, including image-to-video runs from an uploaded image and from the previewed image, and switch modes while a video run is in progress. Verify the image run can complete during the video run, both histories are correct after a page reload, existing image outputs are untouched, and `openspec validate add-video-generation --strict` passes.

## 7. Form: hide unsupported optional fields

- [x] 7.1 In `app/components/schemaForm.js`, make `buildFields` force raw JSON only when a required field is unsupported, drop unsupported optional fields from `fields`, and return them as `hiddenFields` with a short type description. Verify by running `buildFields` over every cached schema in `data/models.db`: previously raw-only models such as `fal-ai/fast-sdxl` and `xai/grok-imagine-video/v1.5/lite/image-to-video` now build a form, required-keyframes models stay raw, and no hidden field appears in `buildInput` output.
- [x] 7.2 In `GenerateForm`, show a "Not shown" note listing each hidden field's title, name and type while the generated form is active, and update the README "Model Parameters" section. Verify in the app that Grok Lite image-to-video shows its image field plus a note naming `keyframes` (array of objects), and that a model with no hidden fields shows no note.
- [x] 7.3 Return the required unsupported fields from `buildFields` as `blockingFields` and show a "Raw JSON required" note listing their title, name and type. Verify in the app that `blackforestlabs/flux-3/keyframes-to-video` opens in raw JSON with a note naming `keyframes` (array of objects).

## 8. Model pricing display

- [x] 8.1 In `ModelsTab`, merge the model returned by the selection PATCH into the card so a price fetched on selection shows immediately. Verify in the app by selecting an unpriced model: the card's price changes from "Price unavailable" to the fetched price without a reload.
- [x] 8.2 On video cards, show fal's pricing text as plain text (markdown stripped, clamped to three lines with the full text on hover) and label the structured price "base rate". Update the README pricing note. Verify that Pixverse v6 image-to-video shows "$0.005 / seconds", a base-rate label, and its per-resolution rates, and that image cards are unchanged.

## Workflow follow-up

- Decide whether `public/outputs/videos/` should be git-ignored (see design Open Questions).
- Archive the change with `/opsx:archive` after review.
