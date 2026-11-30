# Proposal

## Why

fal hosts a large and fast-growing set of text-to-video and image-to-video models, but the app's catalog import discards every endpoint that isn't tagged `output:image`, and the generation, storage, preview and history paths all assume image files. Because model forms are already built from each model's own schema, most of the work to support video is in the catalog filter, output handling and display — not in per-model code — so the cost of adding it is modest relative to its value.

## What Changes

- The catalog refresh imports models tagged `output:video` alongside image models (text-to-video and image-to-video). Training, private and removed endpoints stay excluded. Each model records its output media type (image or video).
- The Models tab gains a media filter (All / Image / Video) next to the existing category filter. fal's video categories (`text-to-video`, `image-to-video`, …) appear in the category list automatically once imported. Cards show a media badge, and the count text no longer says "image models".
- The Generate tab gains an Image / Video toggle. The model drop-down lists only selected models of the active media type, and each mode remembers its own model choice, form values and previewed item.
- The generation endpoint detects video outputs (`video`, `videos[]`, and nested `url`s with a `video/*` content type or video extension), downloads them and saves them under a separate `public/outputs/videos/` folder. Image outputs keep saving to `public/outputs/` unchanged.
- The display panel plays videos with native controls (mp4, webm, mov) and falls back to a download link when the browser can't play the file. The full-size modal also plays video.
- The history panel shows the active mode's media: image history in Image mode, video history in Video mode, with first-frame video thumbnails.
- Image-to-video models can use "previewed image" as input while in Video mode; it refers to the image last previewed in Image mode.
- Video generation shows an elapsed-time indicator because runs commonly take minutes.
- Optional fields the form can't render (e.g. an optional array of keyframe objects) are hidden and listed in a note instead of forcing raw JSON for the whole model. This applies to image and video models.

Out of scope: video file inputs (upload or reuse of a generated video for video-to-video models — those fields stay plain URL text inputs), audio-only models, 3D models, video editing/trimming, and server-side thumbnail extraction.

## Capabilities

### New Capabilities
- `video-generation`: Generate-tab media mode toggle, text-to-video and image-to-video generation, persistence of video outputs in their own folder, video playback in the display panel and modal, and per-media history.

### Modified Capabilities
- `image-model-catalog`: catalog stores video-output models as well as image-output models and records each model's media type (replaces "Catalog contains image-output models only").
- `model-browser-ui`: media filter and badge in the Models tab; the Generate drop-down lists selected models of the active media type only.
- `generation-execution`: the endpoint persists video outputs and returns them; the "no outputs" error covers the model's media type.
- `dynamic-generation-form`: unsupported optional fields are hidden (and listed in a note) instead of forcing the whole form into raw JSON, so image-to-video models with exotic optional fields still get image pickers.
- `image-input`: the previewed-image source refers to the last image previewed in Image mode, so it stays available in Video mode and is never a video.

## Impact

- **Code**: `lib/falModels.js` (import filter, media type), `lib/db.js` (new `media_type` column + migration/backfill), `lib/serialize.js`, `lib/outputs.js` (video extraction/saving), `pages/api/generateImage.js` (media-aware response), `pages/api/models/index.js` and `selection.js` (media filter), new `pages/api/getGeneratedVideos.js`, `app/page.js` (mode state, preview, history, modal), `app/components/GenerateForm.js` (mode-filtered models, labels, elapsed time), `app/components/ModelsTab.js` (media filter, badge), `app/components/ImageField.js` (previewed image source).
- **APIs**: `GET /api/models` accepts `media=image|video` and returns media counts; `POST /api/generateImage` returns `media`, and for video models `videoUrl` + `videos[]`; new `GET /api/getGeneratedVideos`. Existing image response fields are unchanged.
- **Storage**: new `public/outputs/videos/` directory; existing image files are untouched. Video files are much larger than images, so disk usage grows faster.
- **Cost**: video generations are priced per second or per video and are typically far more expensive than images; prices already display with their unit.
- **Dependencies**: none new.
