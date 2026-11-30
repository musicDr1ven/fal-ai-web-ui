# Spec Delta

## MODIFIED Requirements

### Requirement: Unsupported schemas fall back to raw JSON
If a required field cannot be represented by the generated controls, the form SHALL offer a raw JSON editor for the full input and validate that the JSON parses before submission. Optional fields that cannot be represented MUST NOT force raw JSON: the form SHALL render the remaining fields and omit the unsupported ones from the submitted input.

#### Scenario: Unsupported construct
- **WHEN** a schema uses a construct the renderer does not support in a required field
- **THEN** the user can switch to raw JSON, edit the complete input, and submit once it parses

#### Scenario: Unsupported optional field
- **WHEN** a schema's only unsupported construct is an optional field, such as an optional array of keyframe objects
- **THEN** the generated form is shown with every other field, including image fields, and the unsupported field is absent from the submitted input

## ADDED Requirements

### Requirement: Hidden fields are listed on the form
When optional fields are left out of the generated form, the form SHALL show a note listing each hidden field's title, name, and a short description of its type, and SHALL say that they can be set through raw JSON.

#### Scenario: Note lists hidden fields
- **WHEN** a model's optional `keyframes` field (an array of objects) is hidden
- **THEN** the form shows a note naming Keyframes, `keyframes`, and "array of objects"

#### Scenario: Nothing hidden
- **WHEN** every field of a model's schema can be rendered
- **THEN** no hidden-fields note is shown

### Requirement: Fields that force raw JSON are listed
When required fields the form cannot render force the raw JSON editor, the form SHALL show a note listing each such field's title, name, and a short description of its type.

#### Scenario: Required keyframes force raw JSON
- **WHEN** a model requires `keyframes`, an array of objects
- **THEN** the form opens in raw JSON and its note names Keyframes, `keyframes`, and "array of objects"
