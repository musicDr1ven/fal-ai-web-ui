# fal-ai-web-ui

A versatile and extendable web UI for FAL-AI, designed to seamlessly integrate with any FAL-AI API endpoint. This interface supports models, custom LoRAs, and more, offering an intuitive way to generate AI-based images and videos using FAL-AI.

![Hippo](./public/hippo.png)

---

## Table of Contents

1. [Getting Started](#getting-started)
2. [Environment Variables](#environment-variables)
3. [Running the Development Server](#running-the-development-server)
4. [Using the Application](#using-the-application)
   - [Prompt and Image Generation](#prompt-and-image-generation)
   - [Model Selection](#model-selection)
   - [LoRA Integration](#lora-integration)
   - [Image and Video History](#image-and-video-history)
   - [Rating Outputs](#rating-outputs)
5. [API Endpoints](#api-endpoints)
   - [Generate Image API](#generate-image-api)
   - [Get Generated Images API](#get-generated-images-api)
   - [Get Generated Videos API](#get-generated-videos-api)
   - [Ratings APIs](#ratings-apis)
6. [Learn More](#learn-more)
7. [Deploy on Vercel](#deploy-on-vercel)
8. [Additional Notes](#additional-notes)

---

## Getting Started

To get started with this project, you will need to clone this repository and install the required dependencies.

### Prerequisites

- **Node.js 22 LTS or Node 24** (`.nvmrc` pins 24.22.2; run `nvm use` in the repo). Node 23.x is not supported — `better-sqlite3` segfaults on it.
- NPM, Yarn, or PNPM package managers
- A FAL-AI API key (which you can obtain from [fal.ai](https://fal.ai/dashboard/keys))

`npm run dev`, `build`, and `start` check the Node version first and stop with a clear message if it is unsupported.

### Installation

After cloning the repository, install the dependencies by running:

```bash
npm install
# or
yarn install
# or
pnpm install
# or
bun install
```

## Environment Variables

Create a `.env.local` file in the root of the project and set the following variable with your own FAL-AI API key:

```bash
FAL_KEY={{your fal.ai API key here}}
```

You can obtain your API key by signing up at [FAL-AI](https://fal.ai).

## Running the Development Server

Once you've set up your API key, run the development server with one of the following commands:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the web UI in action.

## Using the Application

### Prompt and Image Generation

The web UI allows you to input a prompt to generate images or videos. You can tweak additional parameters like image size, number of inference steps, guidance scale, video duration, resolution, and more.

The Generate tab has an **Image / Video** toggle at the top of the form. Each mode keeps its own model, form values, preview, and history, so you can switch back and forth without losing work. A run in one mode keeps going while you work in the other.

To generate an image:

1. Choose **Image** on the toggle.
2. Enter a description in the **Prompt** field.
3. Adjust the image settings (optional).
4. Click **Generate image →**.

To generate a video:

1. Choose **Video** on the toggle.
2. Pick a text-to-video or image-to-video model and enter a prompt.
3. For image-to-video models, supply the start image: upload a file, paste a URL, or pick **Last previewed image** to animate the image you last viewed in Image mode.
4. Click **Generate video →**. Video runs often take several minutes. The form shows the elapsed time, and the page must stay open until the run finishes.

The result is displayed in the central panel once the process is complete. Videos play with standard controls (mp4 and webm, and mov where the browser supports it). If a file can't be played, a download link is shown instead. **Open full size** opens the full-size view.

### Model Selection

The Generate tab's model drop-down is built from the models you select in the **Models** tab and only lists models for the active mode (image models in Image mode, video models in Video mode). On a fresh install the three original Flux endpoints are selected by default:

- `fal-ai/flux-lora`
- `fal-ai/flux/dev`
- `fal-ai/flux-realism`

If no model is selected for the active mode, generation is disabled until you pick one. No video models are selected by default.

Above the drop-down, **Minimum stars** (Any, or 1★–5★) narrows the list to models whose average rating is at least that many stars (see [Rating Outputs](#rating-outputs)). Unrated models are hidden while a minimum is set. Image and Video modes each keep their own minimum. Rated models show their average and rating count in the drop-down, for example `Stable Diffusion XL ★4.0 (1)`, and the filter uses that one-decimal value. If no selected model meets the minimum, the form says so and generation is disabled until you lower it.

### Model Catalog

The **Models** tab browses the local catalog of fal image and video models.

1. Click **Refresh models** to import the catalog from `https://fal.ai/api/models`. Endpoints that declare `output:image` or `output:video` are stored (text-to-image, image editing, text-to-video, image-to-video, and so on); audio-only, 3D, and training endpoints are skipped.
2. Filter by media type (**All / Image / Video**), by category, or search by title / endpoint ID. Each card shows an Image or Video badge.
3. Check a model's checkbox to add it to the Generate drop-down for its media type. Selection is saved immediately and survives restarts.

The catalog lives in a local SQLite file at `data/models.db` (ignored by git). It is created and seeded on first use, and columns added by later versions (such as the media type) are migrated automatically on startup. After upgrading to a version with video support, click **Refresh models** once to import the video models.

- Availability: models removed from fal are marked unavailable rather than deleted, and cannot be selected.
- Pricing: when `FAL_KEY` is set, structured prices are requested from `https://api.fal.ai/v1/models/pricing` for selected models (on refresh and when a model is newly selected). Unselected models use the catalog's prose text or show "Price unavailable", because fal tightly rate limits the pricing endpoint. The key is never stored in the database. A price fetched on selection shows on the card right away.
- Video pricing: a video model's structured price is fal's base rate (for example $0.005 / second), while real cost depends on resolution, duration and audio. Video cards label it "base rate" and also show fal's pricing description (hover for the full text).
- Refresh is throttled and retries HTTP 429 responses; a partially failed refresh keeps the models it already imported.

### Model Parameters

The Generate form is built from each selected model's fal OpenAPI schema rather than a fixed parameter list.

- Schemas are fetched lazily from `https://fal.ai/api/openapi/queue/openapi.json` and cached in SQLite for seven days. If a stale refresh fails, the cached copy is used.
- Enums become selects, booleans become checkboxes, numbers get bounded inputs, and image fields get their own source controls.
- Required fields and image inputs are visible; optional parameters live under **Advanced**.
- If a required field uses a construct the renderer cannot represent, the form switches to a raw JSON editor, and a **Raw JSON required** note names the field(s) and type(s) responsible. Unsupported optional fields are left out of the form and the request instead. A **Not shown** note lists each one with its type (for example `keyframes (array of objects)`), and you can still set them through **Edit raw JSON**.
- Values whose name and type exist on the next model survive a model switch; incompatible values are dropped.

### Image Inputs

Image fields accept:

1. an uploaded file (JPEG/PNG/WebP, 8 MB maximum) hosted through fal storage,
2. a pasted URL,
3. the last previewed image, meaning the image most recently shown in Image mode, re-hosted through fal storage (still available in Video mode for image-to-video models), or
4. no image at all, when the field is optional.

Array image fields show **Add another image**. Uploads are held by fal storage and are not written into `public/`.

### LoRA Integration

This project allows you to input a custom LoRA (Low-Rank Adaptation) URL, enabling further customization of the AI output. You can set the LoRA URL in the web form, and it will be used during the image generation process.

### Image and Video History

The right sidebar shows the history for the active mode: **Image History** in Image mode and **Video History** in Video mode, newest first. Video entries show a still frame. Clicking an entry loads it back into the main display area. Images are saved in `public/outputs/` and videos in `public/outputs/videos/`.

### Rating Outputs

Five stars at the top of the display panel rate whatever image or video is being previewed, from 1 to 5. Click a star to rate, or click the current rating again to clear it. With the stars focused, the arrow keys, Home/End and Delete work too. Ratings are saved in `data/models.db` and come back whenever you preview that output again.

Each rating counts toward the model that generated the output, and a model's stars are the average of its rated outputs (for example ★4.0 from 3 ratings). New outputs record their model when they're saved. Older outputs are matched to a model by the name in their filename. The few early files without a model name can't be rated, and their stars show "Model unknown".

## API Endpoints

This project includes API endpoints for generating images and videos and fetching previously generated outputs.

### Generate Image API

**POST** `/api/generateImage`

Body:

```json
{
  "model": "fal-ai/flux/dev",
  "input": { "prompt": "a red lighthouse at sunset" }
}
```

`input` is validated against the model's cached schema. Missing required fields, wrong types, out-of-range values, unknown models, and unavailable models are rejected with field-level errors. Fields the model does not declare are dropped, and schema defaults are applied server-side.

The same endpoint serves image and video models. The server picks the output handling from the model's media type in the catalog.

Response for an image model:

```json
{
  "media": "image",
  "imageUrl": "/outputs/generated-image-...jpg",
  "images": [
    { "url": "/outputs/...jpg", "sourceUrl": "https://...", "type": "image" }
  ],
  "warnings": []
}
```

`imageUrl` is the primary output. `images` contains every saved output, including `image`, `mask_image`, and array results. `warnings` reports outputs that could not be saved.

Response for a video model:

```json
{
  "media": "video",
  "videoUrl": "/outputs/videos/generated-video-...mp4",
  "videos": [
    { "url": "/outputs/videos/...mp4", "sourceUrl": "https://...", "type": "video" }
  ],
  "warnings": []
}
```

Videos are detected from `video`, `videos[]`, and any nested file with a `video/*` content type or an `.mp4`/`.webm`/`.mov`/`.m4v` URL. They are streamed to `public/outputs/videos/`. If a model returns no output of its media type, the endpoint responds 502 with "The model returned no image outputs" or "…no video outputs".

### Get Generated Images API

**GET** `/api/getGeneratedImages`

Returns `{ "images": [filename] }` for the generated images in `public/outputs/`.

### Get Generated Videos API

**GET** `/api/getGeneratedVideos`

Returns `{ "videos": [filename] }` for the generated videos in `public/outputs/videos/` (an empty list until the first video is saved). Files are served at `/outputs/videos/<filename>`.

### Upload APIs

**POST** `/api/upload`

Body: `{ "filename", "contentType", "data" }`, where `data` is base64. Accepts JPEG, PNG, and WebP up to 8 MB, validates magic bytes, uploads through fal storage, and returns `{ url }`.

**POST** `/api/upload/from-output`

Body: `{ "filename": "generated-image-...png" }`. Re-hosts an existing file from `public/outputs` and returns `{ url }`. Filenames are restricted to that directory.

### Models APIs

**GET** `/api/models`

Lists stored image and video models. Query parameters: `media` (`image` or `video`), `category`, `q` (title or endpoint ID), `selected=1`, `page` (default 1), `pageSize` (default 60, max 100). The response includes `items` (each with `mediaType`), `total`, `hasMore`, `categories` with counts (scoped to `media` when given), and `mediaCounts` (`{ image, video }`).

**POST** `/api/models/refresh`

Imports or updates the image and video catalog. Returns `{ status, added, updated, unavailable, total, pages, pricing }`. Returns HTTP 202 with `{ status: "in_progress" }` if a refresh is already running.

**GET** `/api/models/selection`

Returns the selected, available models used by the Generate drop-down. Each item includes `rating`: `{ "average": 4.2, "count": 5 }` from its rated outputs, or `null` when none are rated.

**PATCH** `/api/models/{endpointId}/selection`

URL-encode the endpoint ID (for example `fal-ai%2Fflux%2Fdev`). Body: `{ "selected": true | false }`. Unknown IDs return 404.

**GET** `/api/models/{endpointId}/schema`

Returns the cached OpenAPI document plus `inputSchemaName`, `outputSchemaName`, `fetchedAt`, and `stale`. The first request fetches and caches it.

### Ratings APIs

**GET** `/api/ratings`

Returns every saved output's model and rating, plus each rated model's average:

```json
{
  "outputs": {
    "/outputs/generated-image-...-fal-ai-fast-sdxl.jpg": { "endpointId": "fal-ai/fast-sdxl", "rating": 4 },
    "/outputs/generated-image-1727713557322.jpeg": { "endpointId": null, "rating": null }
  },
  "models": { "fal-ai/fast-sdxl": { "average": 4, "count": 1 } }
}
```

Before answering, it records any output file that has no entry yet, attributing it to the catalog model named in its filename. An `endpointId` of `null` means the model is unknown, and that output can't be rated.

**PUT** `/api/ratings`

Body: `{ "url": "/outputs/...", "rating": 1-5 }`, or `"rating": null` to clear. Returns `{ "output": { url, endpointId, rating }, "model": { endpointId, average, count } }`. Errors: 400 for a rating that isn't an integer from 1 to 5 (or a URL outside `/outputs/`), 404 for an unknown output, and 409 when the output's model is unknown.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - Learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - An interactive Next.js tutorial.

You can check out the [Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/) from the creators of Next.js.

Check out the [Next.js deployment documentation](https://nextjs.org/docs/deployment) for more details.

## Additional Notes

- Make sure to use your own FAL-AI API key, which can be set in the `.env.local` file as `FAL_KEY`. It is used for generation and for structured catalog pricing.
- Ensure the `outputs` directory exists in the `public` folder for storing generated images.
- The model catalog is instance-local SQLite. Serverless platforms with ephemeral filesystems (for example Vercel) will lose it between deployments; use a persistent volume for self-hosting.
- `data/models.db` is created lazily. Deleting `data/models.db*` resets the catalog back to the three seeded Flux models.

---