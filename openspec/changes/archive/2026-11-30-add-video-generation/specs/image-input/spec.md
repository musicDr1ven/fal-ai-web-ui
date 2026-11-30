# Spec Delta

## MODIFIED Requirements

### Requirement: Image fields accept upload, URL, previewed image, or none
For a schema field that expects an image URL, the form SHALL accept an upload, a pasted URL, the previewed image (the image most recently previewed in Image mode), or no image when the field is optional, SHALL preview the chosen image source, and MUST validate that a value is present when the field is required.

#### Scenario: Paste a URL
- **WHEN** the user pastes an image URL into a required image field
- **THEN** the form previews it and allows submission without an upload

#### Scenario: Choose the previewed image
- **WHEN** the user chooses the previewed image for an image field
- **THEN** the field previews that image and uses its re-hosted URL for generation

#### Scenario: Required image missing
- **WHEN** a model requires `image_url` and no source is provided
- **THEN** submission is blocked and the field is marked required

### Requirement: Previewed image is re-hosted before use
The system SHALL make the previewed image reachable by fal before generation by re-hosting the corresponding local output. The previewed image SHALL be the image most recently previewed in Image mode, so it remains available in Video mode and MUST never be a video. If re-hosting fails, the form MUST show the failure and block submission. When no image has been previewed, the option MUST be unavailable and explain why.

#### Scenario: Re-host succeeds
- **WHEN** the preview shows a generated output and the user selects it as input
- **THEN** the system returns a fal-hosted URL, the field previews it, and generation can proceed

#### Scenario: Nothing previewed
- **WHEN** no generated image is being previewed
- **THEN** the previewed-image option is disabled with an explanation

#### Scenario: Re-host fails
- **WHEN** the local output cannot be re-hosted
- **THEN** an error is shown for that field and submission stays blocked

#### Scenario: Image-to-video uses the image preview
- **WHEN** the user previews an image in Image mode, switches to Video mode, and chooses the previewed image for an image-to-video model's image field
- **THEN** that image is re-hosted and used, even though the display panel is showing a video
