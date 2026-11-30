"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faMinus } from '@fortawesome/free-solid-svg-icons';
import ImageField from './ImageField';
import ElapsedTime from './ElapsedTime';
import { buildFields, buildInput, fieldTypes, initialValues, validateValues } from './schemaForm';

const MIN_STAR_OPTIONS = [0, 1, 2, 3, 4, 5];

// The filter and the drop-down label use the same one-decimal value, so a model
// shown as "★4.0" always passes a 4-star minimum.
function displayedAverage(item) {
  return item.rating ? Math.round(item.rating.average * 10) / 10 : null;
}

function modelLabel(item) {
  const title = item.title || item.endpointId;
  const average = displayedAverage(item);
  return average === null ? title : `${title}  ★${average.toFixed(1)} (${item.rating.count})`;
}

const MODE_OPTIONS = [
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
];

const PROMPT_FIELD = {
  name: 'prompt',
  title: 'Prompt',
  description: 'The prompt to generate from.',
  type: 'string',
  multiline: true,
  required: true,
  unsupported: false,
  isImage: false,
};

function errorMessage(response, body) {
  if (body?.error?.message) return body.error.message;
  if (body?.message) return body.message;
  if (Array.isArray(body?.errors) && body.errors.length > 0) {
    return body.errors.map((entry) => `${entry.field}: ${entry.message}`).join(', ');
  }
  return `Request failed with status ${response.status}`;
}

export default function GenerateForm({
  mode = 'image',
  active = true,
  onModeChange,
  selectedModels,
  modelsLoaded = true,
  previewedImage = null,
  onGenerated,
  onLoadingChange,
}) {
  const [model, setModel] = useState("");
  const [minStars, setMinStars] = useState(0);
  const [fields, setFields] = useState([]);
  const [hiddenFields, setHiddenFields] = useState([]);
  const [blockingFields, setBlockingFields] = useState([]);
  const [values, setValues] = useState({});
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [schemaError, setSchemaError] = useState(null);
  const [schemaStale, setSchemaStale] = useState(false);
  const [rawMode, setRawMode] = useState(false);
  const [rawText, setRawText] = useState('{}');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busyFields, setBusyFields] = useState({});
  const [imageErrors, setImageErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [startedAt, setStartedAt] = useState(null);

  const valuesRef = useRef(values);
  valuesRef.current = values;
  const profileRef = useRef({ types: {} });
  const typesRef = useRef({});
  typesRef.current = fieldTypes(fields);
  const schemaCache = useRef(new Map());

  const isVideo = mode === 'video';
  const mediaWord = isVideo ? 'video' : 'image';
  const hasModels = selectedModels.length > 0;
  const visibleModels = useMemo(() => (
    minStars === 0
      ? selectedModels
      : selectedModels.filter((item) => {
        const average = displayedAverage(item);
        return average !== null && average >= minStars;
      })
  ), [selectedModels, minStars]);
  const hasVisibleModels = visibleModels.length > 0;
  const busy = Object.values(busyFields).some(Boolean);
  const imageInputFailed = Object.values(imageErrors).some(Boolean);
  const unsupported = fields.some((field) => field.unsupported);

  useEffect(() => {
    if (visibleModels.length === 0) {
      setModel("");
      return;
    }
    if (!visibleModels.some((item) => item.endpointId === model)) {
      setModel(visibleModels[0].endpointId);
    }
  }, [visibleModels, model]);

  useEffect(() => {
    if (typeof onLoadingChange === 'function') onLoadingChange(loading);
  }, [loading, onLoadingChange]);

  const applySchema = useCallback((schema) => {
    const built = buildFields(schema.document, schema.inputSchemaName);
    const nextFields = built.fields;
    const types = fieldTypes(nextFields);
    const nextValues = initialValues(nextFields, valuesRef.current, profileRef.current.types);

    setFields(nextFields);
    setHiddenFields(built.hiddenFields || []);
    setBlockingFields(built.blockingFields || []);
    setValues(nextValues);
    setFieldErrors({});
    setSchemaError(null);
    setSchemaStale(Boolean(schema.stale));
    setRawMode(built.unsupported);
    setRawText(JSON.stringify(buildInput(nextFields, nextValues), null, 2));
    profileRef.current = { types };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadSchema = async () => {
      if (!model) {
        setFields([]);
        setHiddenFields([]);
        setBlockingFields([]);
        setValues({});
        setSchemaError(null);
        setRawMode(false);
        return;
      }

      const cached = schemaCache.current.get(model);
      if (cached) {
        applySchema(cached);
        return;
      }

      setSchemaLoading(true);
      setSchemaError(null);
      setFieldErrors({});
      try {
        const response = await fetch(`/api/models/${encodeURIComponent(model)}/schema`);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(errorMessage(response, body));
        }
        schemaCache.current.set(model, body);
        if (!cancelled) applySchema(body);
      } catch (err) {
        if (!cancelled) {
          setFields([PROMPT_FIELD]);
          setHiddenFields([]);
          setBlockingFields([]);
          setValues((current) => ({ prompt: current.prompt || '' }));
          setRawMode(false);
          setSchemaError(err.message);
        }
      } finally {
        if (!cancelled) setSchemaLoading(false);
      }
    };

    loadSchema();
    return () => {
      cancelled = true;
    };
  }, [model, applySchema]);

  const setValue = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  const setBusy = (name, isBusy) => {
    setBusyFields((current) => (current[name] === isBusy ? current : { ...current, [name]: isBusy }));
  };

  const setImageError = (name, hasError) => {
    setImageErrors((current) => (current[name] === hasError ? current : { ...current, [name]: hasError }));
  };

  const toggleRawMode = () => {
    if (!rawMode) {
      setRawText(JSON.stringify(buildInput(fields, values), null, 2));
      setRawMode(true);
      return;
    }
    if (unsupported || schemaError) return;
    try {
      const parsed = JSON.parse(rawText);
      setValues(initialValues(fields, parsed, {}));
      setRawMode(false);
      setError(null);
    } catch {
      setError('Raw JSON is not valid. Fix it before switching back to the form.');
    }
  };

  const generateImage = async (event) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!model) {
      setError(`Select at least one ${mediaWord} model in the Models tab first.`);
      return;
    }
    if (busy) {
      setError('Wait for image uploads or preview preparation to finish.');
      return;
    }

    let input;
    if (rawMode) {
      try {
        input = JSON.parse(rawText);
        if (!input || typeof input !== 'object' || Array.isArray(input)) {
          throw new Error('Input must be a JSON object');
        }
      } catch (err) {
        setError(`Raw JSON error: ${err.message}`);
        return;
      }
    } else {
      const errors = validateValues(fields, values);
      setFieldErrors(errors);
      if (Object.keys(errors).length > 0) {
        setError('Fix the highlighted fields before generating.');
        return;
      }
      input = buildInput(fields, values);
    }

    setLoading(true);
    setStartedAt(Date.now());
    try {
      const response = await fetch('/api/generateImage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, input }),
      });
      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (Array.isArray(body.errors)) {
          const mapped = {};
          for (const entry of body.errors) {
            if (entry.field) mapped[entry.field] = entry.message;
          }
          setFieldErrors(mapped);
        }
        throw new Error(errorMessage(response, body));
      }

      if (body.warnings?.length) {
        setNotice(body.warnings.join(' · '));
      }
      const url = body.media === 'video' ? body.videoUrl : body.imageUrl;
      const items = body.media === 'video' ? body.videos : body.images;
      if (url) {
        if (typeof onGenerated === 'function') onGenerated(url, items || [], model);
      } else {
        throw new Error(`The provider returned no ${mediaWord} output.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setStartedAt(null);
    }
  };

  const renderField = (field, value, onValue) => {
    const fieldError = fieldErrors[field.name];

    if (field.type === 'image') {
      return (
        <ImageField
          key={`${model}-${field.name}`}
          field={field}
          initialValue={value}
          previewedImage={previewedImage}
          error={fieldError}
          disabled={schemaLoading || loading}
          onChange={onValue}
          onBusyChange={(isBusy) => setBusy(field.name, isBusy)}
          onErrorChange={(hasError) => setImageError(field.name, hasError)}
        />
      );
    }

    if (field.type === 'boolean') {
      return (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={value === true}
            onChange={(event) => onValue(event.target.checked)}
            className="h-4 w-4 text-gray-600 border-gray-300 rounded focus:ring-2 focus:ring-gray-300"
          />
          <span className="text-sm text-gray-700">{field.title || field.name}</span>
        </label>
      );
    }

    if (field.type === 'enum') {
      return (
        <select
          value={value ?? ''}
          onChange={(event) => onValue(event.target.value)}
          className="mt-1 w-full p-3 border border-gray-300 rounded-lg shadow-sm"
        >
          {!field.required && <option value="">Default</option>}
          {field.options.map((option) => (
            <option key={String(option)} value={option}>{String(option)}</option>
          ))}
        </select>
      );
    }

    if (field.type === 'number') {
      return (
        <input
          type="number"
          value={value ?? ''}
          min={field.minimum}
          max={field.maximum}
          step={field.multipleOf || (field.integer ? 1 : 'any')}
          onChange={(event) => onValue(event.target.value)}
          className="mt-1 w-full p-3 border border-gray-300 rounded-lg shadow-sm"
        />
      );
    }

    if (field.type === 'list') {
      const text = Array.isArray(value) ? value.join(', ') : '';
      return (
        <input
          type="text"
          value={text}
          onChange={(event) => onValue(event.target.value.split(',').map((item) => item.trim()).filter(Boolean))}
          placeholder="Comma-separated values"
          className="mt-1 w-full p-3 border border-gray-300 rounded-lg shadow-sm"
        />
      );
    }

    if (field.type === 'lora') {
      const rows = Array.isArray(value) && value.length > 0 ? value : [{ path: '', scale: 1 }];
      const update = (next) => onValue(next);
      return (
        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={index} className="border border-gray-200 rounded-lg p-2 space-y-2">
              <input
                type="text"
                value={row.path || ''}
                onChange={(event) => {
                  const next = rows.map((entry, i) => (i === index ? { ...entry, path: event.target.value } : entry));
                  update(next);
                }}
                placeholder="LoRA path or URL"
                className="w-full p-2 text-sm border border-gray-300 rounded"
              />
              <input
                type="number"
                step="0.05"
                value={row.scale ?? 1}
                onChange={(event) => {
                  const next = rows.map((entry, i) => (i === index ? { ...entry, scale: event.target.value } : entry));
                  update(next);
                }}
                placeholder="Scale"
                className="w-full p-2 text-sm border border-gray-300 rounded"
              />
            </div>
          ))}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => update([...rows, { path: '', scale: 1 }])}
              className="px-3 py-2 bg-black text-white rounded-lg text-sm"
            >
              <FontAwesomeIcon icon={faPlus} />
            </button>
            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => update(rows.slice(0, -1))}
                className="px-3 py-2 bg-black text-white rounded-lg text-sm"
              >
                <FontAwesomeIcon icon={faMinus} />
              </button>
            )}
          </div>
        </div>
      );
    }

    if (field.type === 'object' && field.children) {
      return (
        <div className="space-y-2 border border-gray-200 rounded-lg p-3 bg-white">
          {field.children.map((child) => (
            <div key={child.name}>
              <label className="block text-xs font-medium text-gray-600">{child.title || child.name}</label>
              {renderField(child, value?.[child.name], (childValue) => onValue({ ...(value || {}), [child.name]: childValue }))}
            </div>
          ))}
        </div>
      );
    }

    if (field.multiline) {
      return (
        <textarea
          value={value ?? ''}
          onChange={(event) => onValue(event.target.value)}
          rows={4}
          className="mt-1 w-full p-3 border border-gray-300 rounded-lg shadow-sm resize-y"
        />
      );
    }

    return (
      <input
        type="text"
        value={value ?? ''}
        onChange={(event) => onValue(event.target.value)}
        className="mt-1 w-full p-3 border border-gray-300 rounded-lg shadow-sm"
      />
    );
  };

  const renderFields = (list) => list.map((field) => (
    <div key={field.name}>
      <label className="block text-sm font-medium text-gray-700">
        {field.title || field.name}
        {field.required && <span className="text-red-600"> *</span>}
      </label>
      {field.description && (
        <p className="text-xs text-gray-500 mt-0.5">{field.description}</p>
      )}
      {renderField(field, values[field.name], (value) => setValue(field.name, value))}
      {fieldErrors[field.name] && (
        <p className="text-xs text-red-600 mt-1">{fieldErrors[field.name]}</p>
      )}
    </div>
  ));

  const visibleFields = fields.filter((field) => (
    field.required || field.name === 'prompt' || field.isImage
  ));
  const advancedFields = fields.filter((field) => (
    !(field.required || field.name === 'prompt' || field.isImage)
  ));

  const submitDisabled = !hasVisibleModels || schemaLoading || loading || busy || imageInputFailed;

  return (
    <div
      className={`col-span-3 bg-gray-100 border-r border-gray-300 overflow-y-auto space-y-6 shadow-lg p-4 h-full ${
        active ? '' : 'hidden'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-bold text-gray-800">fal.ai Generator</h2>
        <div
          role="radiogroup"
          aria-label="Media type"
          className="inline-flex bg-white rounded-lg border border-gray-300 shadow-sm p-0.5"
        >
          {MODE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={mode === option.value}
              onClick={() => typeof onModeChange === 'function' && onModeChange(option.value)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                mode === option.value ? 'bg-black text-white' : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {!modelsLoaded && (
        <p className="text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-3">
          Loading selected models…
        </p>
      )}
      {modelsLoaded && !hasModels && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
          No {mediaWord} models selected. Open the <strong>Models</strong> tab, filter by{' '}
          <strong>{isVideo ? 'Video' : 'Image'}</strong>, and check at least one model.
        </p>
      )}

      {hasModels && (
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`minStars-${mode}`} className="text-sm font-medium text-gray-700">
            Minimum stars
          </label>
          <select
            id={`minStars-${mode}`}
            value={minStars}
            onChange={(event) => setMinStars(Number(event.target.value))}
            className="p-1.5 text-sm border border-gray-300 rounded-lg shadow-sm bg-white"
          >
            {MIN_STAR_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value === 0 ? 'Any' : `${'★'.repeat(value)} ${value}+`}
              </option>
            ))}
          </select>
        </div>
      )}

      {hasModels && !hasVisibleModels && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
          No selected {mediaWord} models have {minStars}★ or more. Lower the minimum or rate more outputs.
        </p>
      )}

      <div>
        <label htmlFor={`model-${mode}`} className="block text-lg font-medium text-gray-700">
          Select Model
        </label>
        <select
          id={`model-${mode}`}
          value={model}
          onChange={(event) => setModel(event.target.value)}
          disabled={!hasVisibleModels}
          className="mt-2 p-3 w-full border border-gray-300 rounded-lg shadow-sm disabled:bg-gray-200"
        >
          {!hasModels && <option value="">No {mediaWord} models selected</option>}
          {hasModels && !hasVisibleModels && <option value="">No models with {minStars}★ or more</option>}
          {visibleModels.map((item) => (
            <option key={item.endpointId} value={item.endpointId}>
              {modelLabel(item)}
            </option>
          ))}
        </select>
      </div>

      {schemaLoading && (
        <p className="text-sm text-gray-600 bg-white border border-gray-200 rounded-lg p-3">
          Loading this model's parameters…
        </p>
      )}

      {schemaError && (
        <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-1">
          <p>Could not load this model's full schema: {schemaError}</p>
          <p>You can still submit a prompt, or switch to raw JSON input.</p>
        </div>
      )}
      {schemaStale && (
        <p className="text-xs text-gray-500">Using a cached schema because the refresh failed.</p>
      )}

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={toggleRawMode}
          disabled={schemaLoading || (!rawMode && unsupported)}
          className="text-xs px-3 py-1.5 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
        >
          {rawMode ? 'Use generated form' : 'Edit raw JSON'}
        </button>
        {unsupported && <span className="text-xs text-gray-500">This schema needs raw JSON.</span>}
      </div>

      {unsupported && blockingFields.length > 0 && (
        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-1">
          <p>
            <span className="font-medium">Raw JSON required:</span> the form can&apos;t render{' '}
            {blockingFields.length === 1 ? 'this required field' : 'these required fields'} yet.
          </p>
          <ul className="list-disc pl-4">
            {blockingFields.map((field) => (
              <li key={field.name}>
                {field.title} <code className="text-[11px] text-amber-700">{field.name}</code>
                {field.kind && <span className="text-amber-700"> ({field.kind})</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!rawMode && hiddenFields.length > 0 && (
        <div className="text-xs text-gray-600 bg-white border border-gray-200 rounded-lg p-3 space-y-1">
          <p>
            <span className="font-medium">Not shown ({hiddenFields.length}):</span> optional fields whose type the
            form can&apos;t render yet. They&apos;re left out of the request unless you add them in raw JSON.
          </p>
          <ul className="list-disc pl-4">
            {hiddenFields.map((field) => (
              <li key={field.name}>
                {field.title} <code className="text-[11px] text-gray-500">{field.name}</code>
                {field.kind && <span className="text-gray-500"> ({field.kind})</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={generateImage} className="space-y-4">
        {rawMode ? (
          <div>
            <label htmlFor={`rawInput-${mode}`} className="block text-sm font-medium text-gray-700">
              Raw input JSON
            </label>
            <textarea
              id={`rawInput-${mode}`}
              value={rawText}
              onChange={(event) => setRawText(event.target.value)}
              rows={14}
              spellCheck={false}
              className="mt-1 w-full p-3 border border-gray-300 rounded-lg shadow-sm font-mono text-xs"
            />
          </div>
        ) : (
          <>
            {renderFields(visibleFields)}

            {advancedFields.length > 0 && (
              <div className="border border-gray-200 rounded-lg bg-white">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((current) => !current)}
                  className="w-full text-left px-3 py-2 text-sm font-medium text-gray-700"
                >
                  {advancedOpen ? '▾' : '▸'} Advanced parameters ({advancedFields.length})
                </button>
                {advancedOpen && (
                  <div className="px-3 pb-3 space-y-4">
                    {renderFields(advancedFields)}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <button
          type="submit"
          disabled={submitDisabled}
          className="w-full py-3 px-6 bg-black text-white rounded-lg shadow-md hover:bg-gray-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
        >
          {loading ? 'Generating…' : `Generate ${mediaWord} →`}
        </button>

        {busy && <p className="text-sm text-gray-600">Preparing image input…</p>}
        {imageInputFailed && <p className="text-sm text-red-600">Resolve the image input error before generating.</p>}
        {loading && (
          <div className="text-gray-700">
            <p className="text-lg">
              Generating {mediaWord}… <ElapsedTime since={startedAt} />
            </p>
            {isVideo && (
              <p className="text-xs text-gray-500">Video runs can take several minutes. Keep this page open.</p>
            )}
          </div>
        )}
        {notice && <p className="text-sm text-amber-700">{notice}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </div>
  );
}
