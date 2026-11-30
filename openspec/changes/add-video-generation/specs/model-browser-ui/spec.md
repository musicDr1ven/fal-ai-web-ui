# Spec Delta

## MODIFIED Requirements

### Requirement: Filtering and search
The Models tab SHALL filter the visible cards by media type (all, image, or video), by category, and by free-text query over model title and endpoint ID, and SHALL show the number of matching models. The category list SHALL include video categories once video models are stored. When no model matches, it MUST show an empty state explaining that no results match the current filters.

#### Scenario: Filter by category
- **WHEN** the user chooses a category
- **THEN** only models in that category are listed and the result count reflects the filter

#### Scenario: Filter by media type
- **WHEN** the user chooses the Video media filter
- **THEN** only video models are listed, the result count reflects the filter, and the count text does not describe them as image models

#### Scenario: Video categories listed
- **WHEN** the catalog contains text-to-video and image-to-video models
- **THEN** those categories appear in the category filter with their model counts

#### Scenario: No matches
- **WHEN** the search text matches no stored model
- **THEN** an empty state is displayed instead of an empty grid

### Requirement: Generate drop-down reflects selected models
The Generate tab's model drop-down SHALL contain exactly the selected models whose media type matches the active Generate mode, and MUST update without a page reload when selection changes. If no model of the active media type is selected, the form MUST indicate that a model must be selected before generating and MUST prevent submission.

#### Scenario: Selection updates the drop-down
- **WHEN** the user selects a model in the Models tab and returns to Generate in that model's media mode
- **THEN** the drop-down includes that model and its endpoint ID is used for generation

#### Scenario: Other media excluded
- **WHEN** the user has selected two image models and one video model and the Generate tab is in Image mode
- **THEN** the drop-down lists the two image models and not the video model

#### Scenario: No models selected
- **WHEN** the user deselects the last selected model of the active media type
- **THEN** the Generate form shows a prompt to select a model and disables generation

## ADDED Requirements

### Requirement: Model cards show media type
Each model card SHALL show whether the model generates images or videos.

#### Scenario: Video model card
- **WHEN** a video model's card is displayed
- **THEN** the card shows a Video badge alongside its category and price
