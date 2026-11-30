# Design

## Context

See proposal.md for motivation. The pieces that assume images today:

- `lib/falModels.js` `isImageModel()` drops anything without `output:image` at import. The stored row already keeps `output_modalities` (JSON), so video can be told apart without new fal fields.
- `lib/outputs.js` finds outputs by `images[]` / `image` / `mask_image` plus a recursive walk keyed on `image/*` content types and image extensions, and writes everything flat into `public/outputs/` as `generated-image-<ts>-<slug>.<ext>`.
- `pages/api/getGeneratedImages.js` lists `public/outputs/` filtered by image extension (so a `videos/` subdirectory is ignored by it).
- `app/page.js` owns preview state (`imageUrl`), history (`generatedImages`, sorted by the timestamp in the filename) and the modal, all rendered with `<img>`.
- `GenerateForm` receives `selectedModels` and `previewedImage`, and passes `previewedImage` to `ImageField`, which only accepts image-extension filenames for the "use previewed image" option.
- Generation runs synchronously through `fal.subscribe()`, which polls the fal queue and has no client timeout by default. The browser `fetch` and Next's local Node server also have no timeout, so a multi-minute request completes.

Model forms are already built from each model's OpenAPI schema, so text-to-video and image-to-video parameters (duration, aspect ratio, resolution, `image_url`, …) need no new form code.

## Goals / Non-Goals

**Goals:**
- Treat media type as a single per-model attribute that drives the catalog filter, the Generate mode, output handling and history.
- Keep every existing image path and response field working unchanged.
- No new dependencies and no server-side video processing.

**Non-Goals:**
- Background/queued jobs that survive a page reload or let several generations run at once.
- Video inputs (upload or reuse of a generated video) for video-to-video models.
- Moving existing image files into an `images/` subfolder.

## Decisions

### 1. Store a derived `media_type` column on `models`
Add `media_type TEXT NOT NULL DEFAULT 'image'` with an index. `normalizeModel()` sets it to `video` when the discovery tags include `output:video`, else `image`. On DB open, run an idempotent migration: `ALTER TABLE ADD COLUMN` if missing (checked via `PRAGMA table_info`), then backfill `media_type = 'video' WHERE output_modalities LIKE '%"video"%'`. `serializeModel` exposes it as `mediaType`.

*Alternative:* filter on `output_modalities LIKE` at query time. Rejected: every list/selection query and the generate endpoint would repeat the JSON-in-text match, and it can't be indexed.

*Precedence:* a model tagged with both `output:image` and `output:video` is classified `video`, since video is the primary deliverable of such endpoints.

### 2. Widen the import filter, keep exclusions
Rename `isImageModel` → `isGenerationModel` (export the old name as an alias for anything that imports it) and accept `output:image` OR `output:video`. Status, removed, and training exclusions stay as they are. The unavailable-marking pass already works off the "seen" set, so video models get the same lifecycle.

### 3. Media filter on the list and selection APIs
`GET /api/models` accepts `media=image|video` (ignored if any other value), adds `media_type = @media` to the WHERE clause, and returns `mediaCounts` alongside `categories`. The category counts are computed under the active media filter so the category drop-down only shows relevant categories. `GET /api/models/selection` keeps returning all selected models. The client splits by `mediaType`, which avoids a refetch on every mode switch.

### 4. One generation endpoint, branched on the model's media type
Keep `POST /api/generateImage` as the single endpoint (renaming would break nothing internal but adds churn). It already loads the model row. Select `media_type` too, then:
- `image`: existing path, unchanged, plus `media: 'image'`.
- `video`: `extractVideoOutputs(result)` → `saveVideoOutputs(outputs, { model })` → respond `{ media: 'video', videoUrl, videos[], warnings }`.

`extractVideoOutputs` mirrors the image extractor: `video`, `videos[]`, then a depth-limited walk accepting `video/*` content types or `.mp4|.webm|.mov|.m4v` URL paths. Saving shares a generic `saveOutputs(outputs, { dir, prefix, model, extensionMap })` helper, so images keep the `generated-image-` prefix in `public/outputs/` and videos use `generated-video-<ts>-<slug>.<ext>` in `public/outputs/videos/`. Downloads stream to disk (`Readable.fromWeb(response.body)` piped to a write stream) instead of buffering, because videos can be tens of MB.

*Alternative:* a separate `/api/generateVideo`. Rejected: identical validation and schema logic, and the server already knows the model's media type, so the client shouldn't have to pick the route.

### 5. Separate history endpoint
Add `GET /api/getGeneratedVideos`, which lists `public/outputs/videos/` filtered by video extension and returns `{ videos: [filename] }`. It returns an empty list if the folder doesn't exist yet. The client sorts by filename timestamp just like images. Files are served statically from `/outputs/videos/<name>`. Next's static serving supports HTTP range requests, which `<video>` seeking needs.

### 6. Mode state lives in `app/page.js`, per mode
Introduce `mode` (`'image' | 'video'`) and keep per-mode records: `preview[mode]`, `history[mode]`. `GenerateForm` receives `mode`, `selectedModels` filtered by `mediaType === mode`, and `previewedImage = preview.image` (always the image-mode preview; implements the image-input delta). To keep each mode's form values and model choice, render **two `GenerateForm` instances** and hide the inactive one with CSS. This matches how the app already keeps the Models tab mounted with `hidden`. It needs no refactor of GenerateForm's internal state and preserves schema caches and in-flight uploads.

*Alternative:* lift form state into page-level per-mode stores. Rejected for now: invasive change to a 550-line component for the same observable behavior.

Loading state is per mode as well (`loading[mode]`), so an image can be generated while a long video run is still pending in the other mode. The toggle never cancels a running request.

### 7. A small `MediaView` component for preview, modal and history
`app/components/MediaView.js` renders `<img>` or `<video>` based on the file extension (or the mode). Preview: `<video controls playsInline preload="metadata">`. History thumbnail: `<video muted preload="metadata" src="…#t=0.1">` without controls (the media-fragment trick makes browsers paint an early frame). `onError` on the preview swaps in a "can't play this format here" message with a download link. mov files are attempted. Chrome plays H.264 mov, and anything else hits the fallback.

### 8. Elapsed timer in the form
`GenerateForm` records `startedAt` when submitting and ticks a 1 s interval while `loading`. Video mode shows "Generating video… m:ss — video runs can take several minutes". The page's loading spinner shows the same text for video. No server-side progress: `fal.subscribe`'s `onQueueUpdate` could be relayed later, but that needs streaming or polling infrastructure (see Non-Goals).

### 9. Copy and badges
The header/title change from "fal.ai Image Generator" to "fal.ai Generator". Models tab count reads "N models match your filters", the empty-state copy says "image and video models", and cards get an Image/Video badge next to the category chip. The submit button says "Generate image →" or "Generate video →".

## Risks / Trade-offs

- [A long video request is lost on page reload or dev-server restart; fal still bills it] → Show the elapsed-time warning. A queued-job design (submit + poll + resume by request ID) is the natural follow-up if this becomes painful.
- [Some fal video output shapes may not match the extractor (e.g. nested under `data` or a non-standard key)] → The recursive walk catches any nested `url` with a video content type or extension. If nothing matches, the endpoint returns an explicit "no video outputs" error with the model ID so the shape can be added.
- [Large files: disk growth and memory during download] → Stream downloads to disk. Disk growth is the user's to manage, as with images today.
- [Two mounted `GenerateForm` instances double the schema fetch on first load] → Each instance fetches only its own active model's schema, and the inactive mode's form only fetches if a model of that type is selected. That's negligible.
- [Catalog roughly doubles in size with video models] → The Models tab already paginates and lazy-loads thumbnails. Pricing is still fetched only for selected models.
- [Video pricing units (per second/per video) are easy to misread as per-request] → Cards already render `price / unit`. No change, but the unit must not be dropped.
- [Chrome can't decode some mov/HEVC files] → Download-link fallback (spec'd).

## Migration Plan

1. On first start after deploy, `createDb()` adds and backfills `media_type`. The migration is idempotent and leaves selection untouched.
2. Existing image outputs stay in `public/outputs/`. `public/outputs/videos/` is created on the first video save.
3. The user runs "Refresh models" once to import video models. Until then, Video mode shows the "no video models selected" state.
4. Rollback: revert the code. The extra column and the `videos/` folder are harmless to the old code (the old import filter would mark video models unavailable on the next refresh).

## Open Questions

- Should `public/outputs/videos/` be added to `.gitignore` alongside the image outputs? It depends on how the repo currently treats `public/outputs` (the images there are untracked but not ignored). It's a housekeeping choice that doesn't affect behavior.
