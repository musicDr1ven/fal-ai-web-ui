# model-browser-ui Specification

## Purpose
Lets users browse, filter, and select fal image models from the local catalog and have those selections drive the Generate form's model choices.

## Requirements

### Requirement: Two-tab layout
The application SHALL present a Generate tab containing the existing generation form and a Models tab containing model discovery. Switching tabs MUST preserve unsaved form values and the current selection.

#### Scenario: Switch away and back
- **WHEN** a user types a prompt, switches to Models, and returns to Generate
- **THEN** the prompt and all other form values are unchanged

### Requirement: Refresh control reports progress and outcome
The Models tab SHALL provide a refresh action that indicates work in progress while importing, reports added and updated counts on success, and surfaces failures without emptying the visible model list.

#### Scenario: Successful refresh
- **WHEN** the user activates refresh and the import completes
- **THEN** the control leaves its loading state and displays how many models were added and updated

#### Scenario: Failed refresh
- **WHEN** the import fails or is rate limited
- **THEN** an error message is shown and previously listed models remain visible

### Requirement: Model cards show decision-relevant metadata
Each model card SHALL display the model's thumbnail, title, category, and price, and SHALL display lab or family when the catalog provides it. A model with no known price MUST show an explicit unknown indicator rather than a blank price.

#### Scenario: Card with structured price
- **WHEN** a model has a known price
- **THEN** its card shows the formatted price and unit

#### Scenario: Card without price
- **WHEN** a model has no known price
- **THEN** its card shows an unknown-price indicator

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

### Requirement: Checkbox selection is immediate and reversible
Each model card SHALL provide a checkbox that reflects the model's persisted selection state. Toggling it SHALL persist the change immediately, and toggling it again SHALL restore the previous state.

#### Scenario: Select and deselect
- **WHEN** the user checks a model's checkbox and then unchecks it
- **THEN** the model is persisted as selected and then as unselected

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

### Requirement: Large catalogs remain usable
The Models tab SHALL keep the interface responsive when the full image catalog (hundreds of models) is stored, by rendering the list incrementally or virtually and loading thumbnails only for visible cards.

#### Scenario: Full catalog browsed
- **WHEN** the catalog contains several hundred models
- **THEN** the tab remains scrollable and interactive without loading every thumbnail at once

### Requirement: Model cards show media type
Each model card SHALL show whether the model generates images or videos.

#### Scenario: Video model card
- **WHEN** a video model's card is displayed
- **THEN** the card shows a Video badge alongside its category and price

### Requirement: Price fetched on selection appears immediately
When selecting a model fetches its price, the card SHALL show that price as soon as the selection completes, without waiting for the list to reload.

#### Scenario: Select an unpriced model
- **WHEN** the user checks a model whose card shows an unknown price and the price lookup succeeds
- **THEN** the card shows the fetched price and unit once the checkbox stops being pending

### Requirement: Video cards show fal's pricing details
Because video cost depends on resolution, duration, and audio, a video model's card SHALL show fal's pricing description as plain text when the catalog provides one, and SHALL label a structured video price as a base rate.

#### Scenario: Video model with pricing text
- **WHEN** a video model has a structured price of $0.005 per second and pricing text listing per-resolution rates
- **THEN** the card shows "$0.005 / seconds" labeled as a base rate, plus the per-resolution pricing text with markdown removed

#### Scenario: Image model card unchanged
- **WHEN** an image model's card is displayed
- **THEN** no pricing description or base-rate label is added
