# Spec Delta

## MODIFIED Requirements

### Requirement: Existing response contract is preserved
The response SHALL continue to include `imageUrl` pointing at the primary saved image for image models so the existing history and preview behavior keeps working. Every successful response SHALL include a `media` field set to `image` or `video`.

#### Scenario: History still updates
- **WHEN** an image generation succeeds
- **THEN** `imageUrl` is present, `media` is `image`, and the image appears in the existing history list after refresh

## ADDED Requirements

### Requirement: Video outputs are persisted
For a video model, the endpoint SHALL detect every video output in the fal result — including a single `video`, `videos[]`, and nested files whose content type is `video/*` or whose URL ends in a video extension — download each, save it in the video outputs folder, and return their local URLs as `videos[]` with the primary one as `videoUrl`.

#### Scenario: Single video result
- **WHEN** a text-to-video model returns `{ "video": { "url": "…mp4" } }`
- **THEN** the video is saved and the response contains `media: "video"`, `videoUrl`, and a one-item `videos[]`

#### Scenario: Partial video save failure
- **WHEN** a model returns two videos and one download fails
- **THEN** the saved video is returned and the response includes a warning about the failed output

### Requirement: Missing outputs are reported per media type
If the fal result contains no output of the model's media type, the endpoint MUST return a provider error that names the expected media type instead of reporting success.

#### Scenario: Video model returns nothing usable
- **WHEN** a video model's result contains no video output
- **THEN** the endpoint returns an error stating that the model returned no video outputs
