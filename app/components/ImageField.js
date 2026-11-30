"use client";
import { useEffect, useMemo, useState } from "react";

let slotCounter = 0;

function emptySlot(source) {
  slotCounter += 1;
  return { id: `slot-${slotCounter}`, source, url: '', uploading: false, error: null };
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file'));
    reader.readAsDataURL(file);
  });
}

async function uploadFile(file) {
  const data = await fileToBase64(file);
  const response = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: file.name, contentType: file.type, data }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error?.message || body.message || 'Upload failed');
  return body.url;
}

async function rehostOutput(filename) {
  const response = await fetch('/api/upload/from-output', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error?.message || body.message || 'Could not reuse the previewed image');
  return body.url;
}

export default function ImageField({
  field,
  initialValue,
  previewedImage,
  error,
  disabled,
  onChange,
  onBusyChange,
  onErrorChange,
}) {
  const previewName = useMemo(() => {
    if (!previewedImage) return null;
    const name = String(previewedImage).split('/').pop();
    return /^[A-Za-z0-9._-]+\.(png|jpe?g|webp|avif)$/i.test(name) ? name : null;
  }, [previewedImage]);

  const [slots, setSlots] = useState(() => {
    if (field.multiple) {
      const values = Array.isArray(initialValue) ? initialValue.filter(Boolean) : [];
      if (values.length > 0) return values.map((url) => ({ ...emptySlot('url'), url }));
      return [emptySlot(field.required ? 'upload' : 'none')];
    }
    if (initialValue) return [{ ...emptySlot('url'), url: initialValue }];
    return [emptySlot(field.required ? 'upload' : 'none')];
  });

  useEffect(() => {
    const value = field.multiple
      ? slots.map((slot) => slot.url).filter(Boolean)
      : (slots[0]?.url || '');
    onChange(value);
    if (typeof onBusyChange === 'function') {
      onBusyChange(slots.some((slot) => slot.uploading));
    }
    if (typeof onErrorChange === 'function') {
      onErrorChange(slots.some((slot) => Boolean(slot.error)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots]);

  const updateSlot = (id, patch) => {
    setSlots((current) => current.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot)));
  };

  const handleFile = async (id, file) => {
    if (!file) return;
    updateSlot(id, { uploading: true, error: null });
    try {
      const url = await uploadFile(file);
      updateSlot(id, { url, uploading: false });
    } catch (err) {
      updateSlot(id, { uploading: false, error: err.message });
    }
  };

  const handleRehost = async (id) => {
    if (!previewName) {
      updateSlot(id, { error: 'No generated image has been previewed yet' });
      return;
    }
    updateSlot(id, { uploading: true, error: null });
    try {
      const url = await rehostOutput(previewName);
      updateSlot(id, { url, uploading: false });
    } catch (err) {
      updateSlot(id, { uploading: false, error: err.message });
    }
  };

  const selectSource = (id, source) => {
    updateSlot(id, { source, url: '', error: null, uploading: false });
    if (source === 'preview') handleRehost(id);
  };

  const addSlot = () => setSlots((current) => [...current, emptySlot('upload')]);

  const removeSlot = (id) => {
    setSlots((current) => (current.length === 1 ? current : current.filter((slot) => slot.id !== id)));
  };

  return (
    <div className="space-y-2">
      {slots.map((slot, index) => (
        <div key={slot.id} className="border border-gray-200 rounded-lg p-3 bg-white space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-gray-600">
              {field.multiple ? `Image ${index + 1}` : 'Image'}
            </span>
            <div className="flex items-center gap-2">
              <select
                value={slot.source}
                disabled={disabled || slot.uploading}
                onChange={(event) => selectSource(slot.id, event.target.value)}
                className="text-xs border border-gray-300 rounded p-1 bg-white"
              >
                <option value="upload">Upload file</option>
                <option value="url">Paste URL</option>
                <option value="preview" disabled={!previewName}>Last previewed image</option>
                {!field.required && <option value="none">No image</option>}
              </select>
              {field.multiple && slots.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeSlot(slot.id)}
                  className="text-xs text-red-600 hover:underline"
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          {slot.source === 'upload' && (
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={disabled || slot.uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                handleFile(slot.id, file);
              }}
              className="block w-full text-xs text-gray-600"
            />
          )}

          {slot.source === 'url' && (
            <input
              type="url"
              value={slot.url}
              disabled={disabled || slot.uploading}
              onChange={(event) => updateSlot(slot.id, { url: event.target.value, error: null })}
              placeholder="https://example.com/image.png"
              className="w-full p-2 text-xs border border-gray-300 rounded"
            />
          )}

          {slot.source === 'preview' && (
            <div className="flex items-center gap-3">
              {previewName && (
                <img
                  src={previewedImage}
                  alt="Current preview"
                  className="h-16 w-16 object-cover rounded border border-gray-200"
                />
              )}
              <button
                type="button"
                onClick={() => handleRehost(slot.id)}
                disabled={disabled || slot.uploading || !previewName}
                className="text-xs px-3 py-1.5 bg-black text-white rounded disabled:bg-gray-400"
              >
                {slot.uploading ? 'Preparing…' : 'Use this image'}
              </button>
            </div>
          )}

          {slot.source === 'none' && (
            <p className="text-xs text-gray-500">This model will run without an input image.</p>
          )}

          {slot.uploading && <p className="text-xs text-gray-500">Uploading…</p>}

          {slot.url && slot.source !== 'none' && (
            <div className="flex items-center gap-2">
              <img src={slot.url} alt="" className="h-16 w-16 object-cover rounded border border-gray-200" />
              <p className="text-[11px] text-gray-500 break-all">{slot.url}</p>
            </div>
          )}

          {slot.error && <p className="text-xs text-red-600">{slot.error}</p>}
        </div>
      ))}

      {field.multiple && (
        <button
          type="button"
          onClick={addSlot}
          disabled={disabled}
          className="text-xs px-3 py-1.5 border border-gray-300 rounded hover:bg-gray-50"
        >
          Add another image
        </button>
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
