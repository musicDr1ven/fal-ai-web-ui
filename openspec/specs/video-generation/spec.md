# video-generation Specification

## Purpose
Lets users switch the Generate tab between image and video generation, saves generated videos in their own folder, and plays and lists videos so each media type can be worked on separately.

## Requirements

### Requirement: Generate tab has an Image / Video mode toggle
The Generate tab SHALL show a toggle with Image and Video options. Image MUST be the default on first load. The active mode SHALL determine which models the form offers and which media the preview and history panels show.

#### Scenario: Default mode
- **WHEN** the user opens the application for the first time
- **THEN** the toggle shows Image as active and the form offers image models

#### Scenario: Switch to video
- **WHEN** the user selects Video on the toggle
- **THEN** the model drop-down lists only selected video models and the preview and history panels show videos

### Requirement: Each mode keeps its own working state
Switching modes MUST NOT discard the other mode's state. Each mode SHALL remember its chosen model, its form values, and its previewed item, and SHALL restore them when the user returns to it during the same session.

#### Scenario: Round trip between modes
- **WHEN** the user types a prompt in Image mode, switches to Video, generates a video, and switches back to Image
- **THEN** the Image prompt, model, and previewed image are as the user left them

#### Scenario: Return to video
- **WHEN** the user switches from Video to Image and back to Video
- **THEN** the previously previewed video is shown again

### Requirement: Image-to-video models are supported in Video mode
Video mode SHALL offer image-to-video models alongside text-to-video models. Their image fields MUST accept the same sources as image models (upload, pasted URL, previewed image, or none when optional), and the image SHALL be submitted in the field shape the model's schema declares.

#### Scenario: Animate an uploaded image
- **WHEN** the user selects an image-to-video model in Video mode, uploads an image, enters a prompt, and generates
- **THEN** the uploaded image's hosted URL is sent in the model's image field and the resulting video is saved and previewed

#### Scenario: Animate a generated image
- **WHEN** the user generates an image in Image mode, switches to Video mode, and chooses the previewed image for an image-to-video model
- **THEN** that image is re-hosted and used as the model's input image

#### Scenario: Required start image missing
- **WHEN** an image-to-video model requires an image and none is provided
- **THEN** submission is blocked and the image field is marked required

### Requirement: Mode with no selected models is explained
When the active mode has no selected models, the form MUST say that a model of that media type must be selected in the Models tab and MUST prevent submission.

#### Scenario: No video models selected
- **WHEN** the user switches to Video and no video model is selected
- **THEN** the form states that no video models are selected, points to the Models tab, and disables generation

### Requirement: Generated videos are saved in a separate folder
Video outputs SHALL be downloaded and saved under `public/outputs/videos/`, separate from image outputs, with a filename that includes a timestamp and the model slug. Saving videos MUST NOT move, rename, or delete existing image outputs.

#### Scenario: Video saved
- **WHEN** a video model returns one video
- **THEN** the file is written to `public/outputs/videos/` and its local URL is returned

#### Scenario: Images unaffected
- **WHEN** a video is saved
- **THEN** the image history lists the same image files as before

### Requirement: Display panel plays videos
When the previewed item is a video, the display panel SHALL render it as a playable video with native playback controls, sized to fit the panel. The panel MUST support mp4 and webm files and SHALL attempt to play mov files.

#### Scenario: Preview an mp4
- **WHEN** a generated mp4 is selected for preview
- **THEN** the panel shows a video player with play, pause, seek, and volume controls

### Requirement: Unplayable videos offer a download
If the browser cannot play a previewed video, the display panel MUST show a message that the format cannot be played here and a link to open or download the file.

#### Scenario: Unsupported codec
- **WHEN** the previewed video fails to load in the browser
- **THEN** the panel replaces the player with an explanation and a download link to the saved file

### Requirement: Full-size view supports video
Activating the full-size view while a video is previewed SHALL open the modal with a playable video instead of an image.

#### Scenario: Open video full size
- **WHEN** the user opens the full-size view of a previewed video
- **THEN** the modal shows the video with playback controls and closing it returns to the panel

### Requirement: History shows the active mode's media
The history panel SHALL list image outputs in Image mode and video outputs in Video mode, newest first, and SHALL title itself for the active media. Selecting a history entry MUST preview it in that mode.

#### Scenario: Video history
- **WHEN** the user is in Video mode and three videos have been generated
- **THEN** the history lists those three videos newest first and no images

#### Scenario: New video joins history
- **WHEN** a video generation succeeds
- **THEN** the new video appears at the top of the video history and becomes the previewed item

### Requirement: Video history entries show a still frame
Each video history entry SHALL show a still frame from the video as its thumbnail without autoplaying audio.

#### Scenario: Thumbnail rendering
- **WHEN** the video history is displayed
- **THEN** each entry shows an early frame of its video and no audio plays

### Requirement: Long video runs show elapsed time
While a video generation is running, the form and display panel SHALL show that generation can take several minutes and SHALL display the elapsed time, updating at least once per second.

#### Scenario: Waiting for a video
- **WHEN** a video generation has been running for 75 seconds
- **THEN** the UI shows an elapsed time of about 1:15 and a note that video runs can take several minutes
