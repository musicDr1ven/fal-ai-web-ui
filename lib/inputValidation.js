const Ajv2020Module = require('ajv/dist/2020');

const Ajv2020 = Ajv2020Module.default || Ajv2020Module;
const IMAGE_FIELD_PATTERN = /(^|_)(image|images|image_url|image_urls|init_image|mask|reference_image|reference_images)($|_)/i;
const NOT_IMAGE_FIELD = /^(num_images|max_images|image_size|image_format|image_count|image_quality|image_type)$/i;

function isOptionalImageField(name) {
  return !NOT_IMAGE_FIELD.test(name) && IMAGE_FIELD_PATTERN.test(name);
}

const validatorCache = new Map();

function getRootSchema(document, inputSchemaName) {
  const inputSchema = document?.components?.schemas?.[inputSchemaName];
  if (!inputSchema) return null;
  return {
    ...inputSchema,
    components: document.components,
  };
}

function getValidator(document, inputSchemaName) {
  const cacheKey = `${inputSchemaName}:${JSON.stringify(document?.components?.schemas?.[inputSchemaName] || {}).length}`;
  if (validatorCache.has(cacheKey)) return validatorCache.get(cacheKey);

  const root = getRootSchema(document, inputSchemaName);
  if (!root) return null;

  const ajv = new Ajv2020({
    strict: false,
    allErrors: true,
    allowUnionTypes: true,
    validateFormats: false,
    logger: false,
  });

  let validate;
  try {
    validate = ajv.compile(root);
  } catch (error) {
    const failed = { error };
    validatorCache.set(cacheKey, failed);
    return failed;
  }

  validatorCache.set(cacheKey, validate);
  return validate;
}

function prepareInput(input, document, inputSchemaName) {
  const schema = document?.components?.schemas?.[inputSchemaName] || {};
  const properties = schema.properties || {};
  const required = new Set(schema.required || []);
  const prepared = {};

  for (const [key, value] of Object.entries(input || {})) {
    if (!(key in properties)) continue;
    if (value === undefined || value === null) continue;

    const isOptionalImage = isOptionalImageField(key) && !required.has(key);
    if (isOptionalImage && (value === '' || (Array.isArray(value) && value.length === 0))) {
      continue;
    }

    prepared[key] = value;
  }

  for (const [key, property] of Object.entries(properties)) {
    if (prepared[key] !== undefined) continue;
    if (property && property.default !== undefined) {
      prepared[key] = property.default;
    }
  }

  return prepared;
}

function validateInput(input, document, inputSchemaName) {
  const validate = getValidator(document, inputSchemaName);
  if (!validate) {
    return { valid: false, errors: [{ field: 'input', message: 'Input schema is unavailable' }] };
  }
  if (validate.error) {
    return { valid: false, errors: [{ field: 'input', message: validate.error.message }] };
  }

  const valid = validate(input);
  if (valid) return { valid: true, errors: [] };

  const errors = (validate.errors || []).map((error) => {
    let field = (error.instancePath || '').replace(/^\//, '').replace(/\//g, '.');
    if (error.keyword === 'required' && error.params?.missingProperty) {
      field = field ? `${field}.${error.params.missingProperty}` : error.params.missingProperty;
    }
    return {
      field: field || 'input',
      message: error.message || 'Invalid value',
    };
  });

  return { valid: false, errors };
}

module.exports = {
  prepareInput,
  validateInput,
};
