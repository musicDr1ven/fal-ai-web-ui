# Spec Delta

## MODIFIED Requirements

### Requirement: Generate drop-down reflects selected models
The Generate tab's model drop-down SHALL contain exactly the selected models whose media type matches the active Generate mode and that meet the active minimum-stars filter, and MUST update without a page reload when selection or ratings change. If no model of the active media type is selected, the form MUST indicate that a model must be selected before generating and MUST prevent submission.

#### Scenario: Selection updates the drop-down
- **WHEN** the user selects a model in the Models tab and returns to Generate in that model's media mode
- **THEN** the drop-down includes that model and its endpoint ID is used for generation

#### Scenario: Other media excluded
- **WHEN** the user has selected two image models and one video model and the Generate tab is in Image mode
- **THEN** the drop-down lists the two image models and not the video model

#### Scenario: No models selected
- **WHEN** the user deselects the last selected model of the active media type
- **THEN** the Generate form shows a prompt to select a model and disables generation

#### Scenario: Rating moves a model across the filter
- **WHEN** the minimum is 4 stars and the user rates an output so that its model's average rises from 3.5 to 4.0
- **THEN** that model appears in the drop-down without a page reload
