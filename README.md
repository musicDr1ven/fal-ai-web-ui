# fal-ai-web-ui

A versatile and extendable web UI for FAL-AI, designed to seamlessly integrate with any FAL-AI API endpoint. This interface supports models, custom LoRAs, and more, offering an intuitive way to generate AI-based images using FAL-AI.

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
   - [Image History](#image-history)
5. [API Endpoints](#api-endpoints)
   - [Generate Image API](#generate-image-api)
   - [Get Generated Images API](#get-generated-images-api)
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

The web UI allows you to input a prompt to generate images. You can tweak additional parameters like image size, number of inference steps, guidance scale, number of images, and more.

To generate an image:

1. Enter a description in the **Prompt** field.
2. Adjust the image settings (optional).
3. Click **Try this prompt →** to generate the image.

The generated image will be displayed in the central panel once the process is complete.

### Model Selection

The Generate tab's model drop-down is built from the models you select in the **Models** tab. On a fresh install the three original Flux endpoints are selected by default:

- `fal-ai/flux-lora`
- `fal-ai/flux/dev`
- `fal-ai/flux-realism`

If no model is selected, generation is disabled until you pick one.

### Model Catalog

The **Models** tab browses the local catalog of fal image models.

1. Click **Refresh models** to import the catalog from `https://fal.ai/api/models`. Only endpoints that declare `output:image` are stored; video, audio, 3D, and training endpoints are skipped.
2. Filter by category or search by title / endpoint ID.
3. Check a model's checkbox to add it to the Generate drop-down. Selection is saved immediately and survives restarts.

The catalog lives in a local SQLite file at `data/models.db` (ignored by git). It is created and seeded on first use; there is no migration step.

- Availability: models removed from fal are marked unavailable rather than deleted, and cannot be selected.
- Pricing: when `FAL_KEY` is set, structured prices are requested from `https://api.fal.ai/v1/models/pricing` for selected models (on refresh and when a model is newly selected). Unselected models use the catalog's prose text or show "Price unavailable", because fal tightly rate limits the pricing endpoint. The key is never stored in the database.
- Refresh is throttled and retries HTTP 429 responses; a partially failed refresh keeps the models it already imported.

### Model Parameters

The Generate form is built from each selected model's fal OpenAPI schema rather than a fixed parameter list.

- Schemas are fetched lazily from `https://fal.ai/api/openapi/queue/openapi.json` and cached in SQLite for seven days. If a stale refresh fails, the cached copy is used.
- Enums become selects, booleans become checkboxes, numbers get bounded inputs, and image fields get their own source controls.
- Required fields and image inputs are visible; optional parameters live under **Advanced**.
- If a schema uses a construct the renderer cannot represent, the form switches to a raw JSON editor.
- Values whose name and type exist on the next model survive a model switch; incompatible values are dropped.

### Image Inputs

Image fields accept:

1. an uploaded file (JPEG/PNG/WebP, 8 MB maximum) hosted through fal storage,
2. a pasted URL,
3. the image currently shown in the preview pane (re-hosted through fal storage), or
4. no image at all, when the field is optional.

Array image fields show **Add another image**. Uploads are held by fal storage and are not written into `public/`.

### LoRA Integration

This project allows you to input a custom LoRA (Low-Rank Adaptation) URL, enabling further customization of the AI output. You can set the LoRA URL in the web form, and it will be used during the image generation process.

### Image History

The right sidebar displays the history of generated images. Clicking on any of these images will load them back into the main display area.

## API Endpoints

This project includes API endpoints for generating images and fetching previously generated images.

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

Response:

```json
{
  "imageUrl": "/outputs/generated-image-...jpg",
  "images": [
    { "url": "/outputs/...jpg", "sourceUrl": "https://...", "type": "image" }
  ],
  "warnings": []
}
```

`imageUrl` is the primary output. `images` contains every saved output, including `image`, `mask_image`, and array results. `warnings` reports outputs that could not be saved.

### Get Generated Images API

**GET** `/api/getGeneratedImages`

This endpoint returns a list of generated images from the `outputs` directory.

### Upload APIs

**POST** `/api/upload`

Body: `{ "filename", "contentType", "data" }`, where `data` is base64. Accepts JPEG, PNG, and WebP up to 8 MB, validates magic bytes, uploads through fal storage, and returns `{ url }`.

**POST** `/api/upload/from-output`

Body: `{ "filename": "generated-image-...png" }`. Re-hosts an existing file from `public/outputs` and returns `{ url }`. Filenames are restricted to that directory.

### Models APIs

**GET** `/api/models`

Lists stored image models. Query parameters: `category`, `q` (title or endpoint ID), `selected=1`, `page` (default 1), `pageSize` (default 60, max 100). The response includes `items`, `total`, `hasMore`, and `categories` with counts.

**POST** `/api/models/refresh`

Imports or updates the image catalog. Returns `{ status, added, updated, unavailable, total, pages, pricing }`. Returns HTTP 202 with `{ status: "in_progress" }` if a refresh is already running.

**GET** `/api/models/selection`

Returns the selected, available models used by the Generate drop-down.

**PATCH** `/api/models/{endpointId}/selection`

URL-encode the endpoint ID (for example `fal-ai%2Fflux%2Fdev`). Body: `{ "selected": true | false }`. Unknown IDs return 404.

**GET** `/api/models/{endpointId}/schema`

Returns the cached OpenAPI document plus `inputSchemaName`, `outputSchemaName`, `fetchedAt`, and `stale`. The first request fetches and caches it.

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