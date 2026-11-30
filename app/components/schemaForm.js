const IMAGE_FIELD_PATTERN = /(^|_)(image|images|image_url|image_urls|init_image|mask|reference_image|reference_images)($|_)/i;

const NOT_IMAGE_FIELD = /^(num_images|max_images|image_size|image_format|image_count|image_quality|image_type)$/i;

export function isImageFieldName(name) {
  return !NOT_IMAGE_FIELD.test(name) && IMAGE_FIELD_PATTERN.test(name);
}

export function humanize(name) {
  return name
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function resolveRef(document, schema, depth = 0) {
  if (!schema || depth > 12) return schema;
  if (schema.$ref) {
    const name = schema.$ref.split('/').pop();
    return resolveRef(document, document.components?.schemas?.[name], depth + 1);
  }
  return schema;
}

function normalizedType(schema) {
  if (!schema) return undefined;
  if (Array.isArray(schema.type)) {
    return schema.type.find((type) => type !== 'null');
  }
  return schema.type;
}

function enumOptions(document, raw, schema) {
  if (Array.isArray(schema?.enum)) return schema.enum;
  const branches = [...(raw?.anyOf || []), ...(raw?.oneOf || [])];
  for (const branch of branches) {
    const resolved = resolveRef(document, branch);
    if (Array.isArray(resolved?.enum)) return resolved.enum;
  }
  return null;
}

// Short description of a schema the form can't render, so hidden fields can be
// reported by type (e.g. "array of objects") and prioritized for support later.
function describeSchema(document, raw, resolved) {
  const branches = [...(raw?.anyOf || []), ...(raw?.oneOf || [])]
    .map((branch) => resolveRef(document, branch))
    .filter((branch) => normalizedType(branch) !== 'null');
  if (branches.length > 1) {
    return `one of: ${branches.map((branch) => describeSchema(document, branch, branch)).join(' | ')}`;
  }
  const schema = branches.length === 1 && !normalizedType(resolved) ? branches[0] : resolved;
  const type = normalizedType(schema);
  if (type === 'array') {
    const items = resolveRef(document, schema.items);
    const itemType = normalizedType(items);
    return itemType ? `array of ${itemType === 'object' ? 'objects' : `${itemType}s`}` : 'array';
  }
  if (type === 'object') return 'nested object';
  return type || 'untyped value';
}

function buildField(document, name, raw, resolved, required) {
  const base = {
    name,
    required,
    title: raw?.title || resolved?.title || humanize(name),
    description: raw?.description || resolved?.description || '',
    default: raw?.default !== undefined ? raw.default : resolved?.default,
    isImage: isImageFieldName(name),
    unsupported: false,
    type: 'unsupported',
  };

  const branches = [...(raw?.anyOf || []), ...(raw?.oneOf || [])];
  const nonNullBranches = branches
    .map((branch) => resolveRef(document, branch))
    .filter((branch) => normalizedType(branch) !== 'null');

  const options = enumOptions(document, raw, resolved);
  if (options) {
    return { ...base, type: 'enum', options };
  }

  if (!normalizedType(resolved) && nonNullBranches.length === 1) {
    return buildField(document, name, nonNullBranches[0], nonNullBranches[0], required);
  }

  if (branches.length > 0 && nonNullBranches.length !== 1) {
    return { ...base, unsupported: true, unsupportedKind: describeSchema(document, raw, resolved) };
  }

  const type = normalizedType(resolved);

  if (base.isImage && (type === 'string' || type === 'array')) {
    const itemSchema = resolveRef(document, resolved.items);
    if (type === 'string' || normalizedType(itemSchema) === 'string') {
      return { ...base, type: 'image', multiple: type === 'array' };
    }
  }

  if (type === 'boolean') {
    return { ...base, type: 'boolean' };
  }

  if (type === 'integer' || type === 'number') {
    return {
      ...base,
      type: 'number',
      integer: type === 'integer',
      minimum: resolved.minimum,
      maximum: resolved.maximum,
      multipleOf: resolved.multipleOf,
    };
  }

  if (type === 'string') {
    return {
      ...base,
      type: 'string',
      multiline: /prompt|description|caption|negative/i.test(name),
    };
  }

  if (type === 'array') {
    const items = resolveRef(document, resolved.items);
    const itemType = normalizedType(items);
    if (itemType === 'string' || itemType === 'number' || itemType === 'integer') {
      return { ...base, type: 'list', itemType };
    }
    const properties = items?.properties || {};
    if (properties.path && properties.scale) {
      return { ...base, type: 'lora' };
    }
    return { ...base, unsupported: true, unsupportedKind: describeSchema(document, raw, resolved) };
  }

  if (type === 'object') {
    const properties = resolved.properties || {};
    const childRequired = new Set(resolved.required || []);
    const children = Object.entries(properties).map(([childName, childRaw]) => (
      buildField(document, childName, childRaw, resolveRef(document, childRaw), childRequired.has(childName))
    ));
    if (children.length > 0 && children.every((child) => !child.unsupported && child.type !== 'object')) {
      return { ...base, type: 'object', children };
    }
    return { ...base, unsupported: true, unsupportedKind: describeSchema(document, raw, resolved) };
  }

  return { ...base, unsupported: true, unsupportedKind: describeSchema(document, raw, resolved) };
}

export function buildFields(document, inputSchemaName) {
  const schema = document?.components?.schemas?.[inputSchemaName];
  if (!schema || !schema.properties) {
    return { fields: [], hiddenFields: [], blockingFields: [], unsupported: true };
  }

  const required = new Set(schema.required || []);
  const allFields = Object.entries(schema.properties).map(([name, raw]) => (
    buildField(document, name, raw, resolveRef(document, raw), required.has(name))
  ));

  // Only a required field the form can't render forces raw JSON. Optional ones
  // are left out of the form (and the input) and reported as hidden instead.
  const describe = (field) => ({ name: field.name, title: field.title, kind: field.unsupportedKind });
  const blockingFields = allFields.filter((field) => field.unsupported && field.required).map(describe);
  const unsupported = blockingFields.length > 0;
  const hiddenFields = unsupported
    ? []
    : allFields.filter((field) => field.unsupported).map(describe);
  const fields = unsupported ? allFields : allFields.filter((field) => !field.unsupported);

  const rank = (field) => {
    if (field.name === 'prompt') return 0;
    if (field.isImage) return 1;
    if (field.required) return 2;
    return 3;
  };
  fields.sort((a, b) => rank(a) - rank(b));

  return { fields, hiddenFields, blockingFields, unsupported };
}

export function fieldTypes(fields) {
  const types = {};
  for (const field of fields) types[field.name] = field.type;
  return types;
}

export function initialValues(fields, previousValues = {}, previousTypes = {}) {
  const values = {};
  for (const field of fields) {
    const previousType = previousTypes[field.name];
    if (Object.prototype.hasOwnProperty.call(previousValues, field.name)
      && (!previousType || previousType === field.type)) {
      values[field.name] = previousValues[field.name];
      continue;
    }
    if (field.default !== undefined) {
      values[field.name] = field.default;
    } else if (field.type === 'boolean') {
      values[field.name] = false;
    }
  }
  return values;
}

function isEmptyValue(field, value) {
  if (field.type === 'image' && field.multiple) {
    return !Array.isArray(value) || value.filter(Boolean).length === 0;
  }
  if (field.type === 'lora' || field.type === 'list') {
    return !Array.isArray(value) || value.length === 0;
  }
  return value === undefined || value === null || value === '';
}

export function validateValues(fields, values) {
  const errors = {};

  const validateField = (field, value, prefix) => {
    const key = prefix ? `${prefix}.${field.name}` : field.name;
    const empty = isEmptyValue(field, value);

    if (field.required && empty) {
      errors[key] = 'This field is required';
      return;
    }
    if (empty) return;

    if (field.type === 'number') {
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) {
        errors[key] = 'Enter a number';
      } else if (field.minimum !== undefined && numeric < field.minimum) {
        errors[key] = `Must be at least ${field.minimum}`;
      } else if (field.maximum !== undefined && numeric > field.maximum) {
        errors[key] = `Must be at most ${field.maximum}`;
      }
    }

    if (field.type === 'enum' && !field.options.includes(value)) {
      errors[key] = 'Choose a valid option';
    }

    if (field.type === 'object' && field.children) {
      for (const child of field.children) {
        validateField(child, value?.[child.name], key);
      }
    }

    if (field.type === 'image' && field.multiple && Array.isArray(value)) {
      if (value.some((item) => !item || !String(item).trim())) {
        errors[key] = 'Remove empty image entries';
      }
    }
  };

  for (const field of fields) {
    validateField(field, values[field.name], '');
  }

  return errors;
}

export function buildInput(fields, values) {
  const input = {};

  const assign = (target, field, value) => {
    if (field.type === 'object') {
      const child = buildObject(field.children || [], value || {});
      if (Object.keys(child).length > 0) target[field.name] = child;
      return;
    }
    if (field.type === 'image') {
      if (field.multiple) {
        const list = (Array.isArray(value) ? value : []).filter((item) => item && String(item).trim());
        if (list.length > 0) target[field.name] = list;
        return;
      }
      if (value && String(value).trim()) target[field.name] = value;
      return;
    }
    if (field.type === 'lora') {
      const rows = (Array.isArray(value) ? value : [])
        .filter((row) => row && row.path && String(row.path).trim())
        .map((row) => ({ path: String(row.path).trim(), scale: row.scale === '' || row.scale == null ? 1 : Number(row.scale) }));
      if (rows.length > 0) target[field.name] = rows;
      return;
    }
    if (field.type === 'list') {
      const list = (Array.isArray(value) ? value : [])
        .filter((item) => item !== '' && item != null);
      if (list.length > 0) target[field.name] = field.itemType === 'string' ? list : list.map(Number);
      return;
    }
    if (value === undefined || value === null || value === '') return;
    target[field.name] = field.type === 'number' ? Number(value) : value;
  };

  const buildObject = (objectFields, objectValues) => {
    const target = {};
    for (const field of objectFields) assign(target, field, objectValues?.[field.name]);
    return target;
  };

  for (const field of fields) assign(input, field, values[field.name]);
  return input;
}
