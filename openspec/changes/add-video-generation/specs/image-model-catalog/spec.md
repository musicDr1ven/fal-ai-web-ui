# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Catalog contains image-output models only`
- TO: `### Requirement: Catalog contains image- and video-output models only`

## MODIFIED Requirements

### Requirement: Catalog contains image- and video-output models only
The catalog SHALL store only endpoints that declare image or video output. Endpoints whose discovery data lacks both the `output:image` and `output:video` tags — including audio-only, 3D, and training endpoints — MUST NOT be stored as selectable models.

#### Scenario: Mixed catalog is filtered on refresh
- **WHEN** a refresh retrieves a page containing image, video, audio, and 3D endpoints
- **THEN** only the endpoints tagged `output:image` or `output:video` are persisted as selectable models

#### Scenario: Training endpoints are excluded
- **WHEN** a retrieved endpoint describes a model-training or adapter-training task
- **THEN** that endpoint is not persisted as a selectable model, whatever its output tags

#### Scenario: Video models become available
- **WHEN** a refresh retrieves a public text-to-video or image-to-video endpoint tagged `output:video`
- **THEN** it is stored and can be selected in the Models tab

## ADDED Requirements

### Requirement: Models record their output media type
Each stored model SHALL record a media type of `video` when its discovery data includes `output:video`, and `image` otherwise. Models stored before this change MUST be assigned a media type without requiring a refresh, and seeded models SHALL be `image`.

#### Scenario: Video endpoint classified
- **WHEN** a refresh stores an endpoint tagged `output:video`
- **THEN** the model's media type is `video`

#### Scenario: Existing catalog upgraded
- **WHEN** the application starts with a catalog created before media types existed
- **THEN** every existing model has a media type derived from its stored output modalities and its selection state is unchanged
