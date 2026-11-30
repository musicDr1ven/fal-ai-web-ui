"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const PAGE_SIZE = 60;
const MEDIA_OPTIONS = [
  { value: "", label: "All" },
  { value: "image", label: "Image" },
  { value: "video", label: "Video" },
];

function formatPrice(model) {
  if (!model.price) return "Price unavailable";
  const { unitPrice, unit, currency } = model.price;
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD",
    maximumFractionDigits: 4,
  }).format(unitPrice);
  return `${formatted} / ${unit || "request"}`;
}

// fal's pricing text is markdown; show it as plain text.
function plainPricingText(text) {
  return String(text || "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export default function ModelsTab({ onSelectionChange }) {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState(null);
  const [error, setError] = useState(null);
  const [media, setMedia] = useState("");
  const [mediaCounts, setMediaCounts] = useState({ image: 0, video: 0 });
  const [category, setCategory] = useState("");
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(() => new Set());

  const requestId = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(queryInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [queryInput]);

  const loadPage = useCallback(async (nextPage, append) => {
    const id = ++requestId.current;
    if (append) setLoadingMore(true);
    else setLoading(true);

    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        pageSize: String(PAGE_SIZE),
      });
      if (media) params.set("media", media);
      if (category) params.set("category", category);
      if (query) params.set("q", query);

      const response = await fetch(`/api/models?${params}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to load models");
      if (id !== requestId.current) return;

      setItems((current) => (append ? [...current, ...data.items] : data.items));
      setCategories(data.categories || []);
      // Categories are scoped to the media filter; a category from the other
      // media type would match nothing, so drop it and reload.
      if (category && !(data.categories || []).some((entry) => entry.value === category)) {
        setCategory("");
      }
      if (data.mediaCounts) setMediaCounts(data.mediaCounts);
      setTotal(data.total || 0);
      setPage(data.page || nextPage);
      setHasMore(Boolean(data.hasMore));
      setError(null);
    } catch (err) {
      if (id === requestId.current) setError(err.message);
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [media, category, query]);

  useEffect(() => {
    loadPage(1, false);
  }, [loadPage]);

  const refresh = async () => {
    setRefreshing(true);
    setError(null);
    setRefreshMessage(null);
    try {
      const response = await fetch("/api/models/refresh", { method: "POST" });
      const data = await response.json();

      if (response.status === 202) {
        setRefreshMessage("A refresh is already running. Try again in a moment.");
        return;
      }
      if (!response.ok) throw new Error(data.message || "Refresh failed");

      const pricingNote = data.pricing === "skipped"
        ? " · pricing skipped (set FAL_KEY)"
        : data.pricing === "failed"
          ? " · pricing unavailable"
          : "";

      setRefreshMessage(
        `Added ${data.added}, updated ${data.updated}` +
        (data.unavailable ? `, ${data.unavailable} unavailable` : "") +
        pricingNote +
        (data.error ? ` · partial: ${data.error}` : "")
      );

      await loadPage(1, false);
      if (typeof onSelectionChange === "function") onSelectionChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  const toggleSelection = async (model) => {
    const nextSelected = !model.selected;
    setItems((current) => current.map((item) => (
      item.endpointId === model.endpointId ? { ...item, selected: nextSelected } : item
    )));
    setPending((current) => new Set(current).add(model.endpointId));

    try {
      const response = await fetch(
        `/api/models/${encodeURIComponent(model.endpointId)}/selection`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ selected: nextSelected }),
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "Failed to update selection");
      }
      // The response carries the price fetched on selection, so show it now
      // instead of waiting for the next list reload.
      if (data && data.endpointId === model.endpointId) {
        setItems((current) => current.map((item) => (
          item.endpointId === model.endpointId ? { ...item, ...data } : item
        )));
      }
      if (typeof onSelectionChange === "function") onSelectionChange();
    } catch (err) {
      setItems((current) => current.map((item) => (
        item.endpointId === model.endpointId ? { ...item, selected: !nextSelected } : item
      )));
      setError(err.message);
    } finally {
      setPending((current) => {
        const updated = new Set(current);
        updated.delete(model.endpointId);
        return updated;
      });
    }
  };

  const hasFilters = Boolean(media || category || query);

  return (
    <div className="h-full flex flex-col bg-gray-100 shadow-lg rounded-lg p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">Models</h2>
          <p className="text-sm text-gray-600">
            {loading ? "Loading…" : `${total} model${total === 1 ? "" : "s"} match${total === 1 ? "es" : ""} your filters`}
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="py-2 px-5 bg-black text-white rounded-lg shadow-md hover:bg-gray-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
        >
          {refreshing ? "Refreshing…" : "Refresh models"}
        </button>
      </div>

      {refreshMessage && (
        <p className="mt-3 text-sm text-gray-700 bg-white border border-gray-200 rounded-lg p-2">
          {refreshMessage}
        </p>
      )}
      {error && (
        <p className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span id="modelMediaLabel" className="text-sm font-medium text-gray-700">
          Media
        </span>
        <div
          role="radiogroup"
          aria-labelledby="modelMediaLabel"
          className="inline-flex bg-white rounded-lg border border-gray-300 shadow-sm p-0.5"
        >
          {MEDIA_OPTIONS.map((option) => {
            const count = option.value
              ? mediaCounts[option.value]
              : mediaCounts.image + mediaCounts.video;
            return (
              <button
                key={option.value || "all"}
                type="button"
                role="radio"
                aria-checked={media === option.value}
                onClick={() => setMedia(option.value)}
                className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                  media === option.value ? "bg-black text-white" : "text-gray-700 hover:bg-gray-100"
                }`}
              >
                {option.label} <span className="opacity-70">({count})</span>
              </button>
            );
          })}
        </div>

        <label htmlFor="modelCategory" className="text-sm font-medium text-gray-700">
          Category
        </label>
        <select
          id="modelCategory"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="p-2 border border-gray-300 rounded-lg shadow-sm bg-white"
        >
          <option value="">All categories</option>
          {categories.map((entry) => (
            <option key={entry.value} value={entry.value}>
              {entry.value} ({entry.count})
            </option>
          ))}
        </select>

        <label htmlFor="modelSearch" className="text-sm font-medium text-gray-700">
          Search
        </label>
        <input
          id="modelSearch"
          type="search"
          value={queryInput}
          onChange={(e) => setQueryInput(e.target.value)}
          placeholder="Search by title or endpoint ID"
          className="p-2 border border-gray-300 rounded-lg shadow-sm bg-white min-w-[16rem]"
        />
      </div>

      <div className="mt-4 flex-1 min-h-0 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-gray-600">Loading models…</div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-center text-gray-600">
            {hasFilters ? (
              <>
                <p className="text-lg">No results match the current filters.</p>
                <p className="text-sm mt-1">Try clearing the search or choosing another category.</p>
              </>
            ) : (
              <>
                <p className="text-lg">No models in the catalog yet.</p>
                <p className="text-sm mt-1">Click “Refresh models” to import image and video models from fal.</p>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 pb-4">
              {items.map((model) => (
                <div
                  key={model.endpointId}
                  className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden flex flex-col"
                >
                  <img
                    src={model.thumbnailUrl || "/hippo.png"}
                    alt=""
                    loading="lazy"
                    className="h-32 w-full object-cover bg-gray-200"
                  />
                  <div className="p-3 flex-1 flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-gray-900 leading-tight">{model.title}</h3>
                        <p className="text-[11px] text-gray-500 break-all">{model.endpointId}</p>
                      </div>
                      <input
                        type="checkbox"
                        aria-label={`Select ${model.title}`}
                        checked={Boolean(model.selected)}
                        disabled={pending.has(model.endpointId)}
                        onChange={() => toggleSelection(model)}
                        className="h-5 w-5 mt-1 text-gray-800 border-gray-300 rounded focus:ring-2 focus:ring-gray-300"
                      />
                    </div>

                    {(model.lab || model.family) && (
                      <p className="text-xs text-gray-600">{model.lab || model.family}</p>
                    )}

                    <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`text-[11px] uppercase tracking-wide rounded px-2 py-0.5 ${
                            model.mediaType === "video"
                              ? "bg-violet-100 text-violet-800"
                              : "bg-sky-100 text-sky-800"
                          }`}
                        >
                          {model.mediaType === "video" ? "Video" : "Image"}
                        </span>
                        <span className="text-[11px] uppercase tracking-wide bg-gray-100 text-gray-700 rounded px-2 py-0.5">
                          {model.category || "uncategorized"}
                        </span>
                      </div>
                      <span className="text-xs text-gray-700 text-right">
                        {formatPrice(model)}
                        {model.mediaType === "video" && model.price && (
                          <span className="block text-[10px] text-gray-500">base rate</span>
                        )}
                      </span>
                    </div>
                    {/* Video prices vary by resolution, duration and audio, so the
                        structured base rate alone understates typical runs. */}
                    {model.mediaType === "video" && model.pricingText && (
                      <p
                        className="text-[11px] text-gray-600 bg-gray-50 border border-gray-200 rounded p-1.5"
                        title={plainPricingText(model.pricingText)}
                      >
                        <span className="line-clamp-3">{plainPricingText(model.pricingText)}</span>
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {hasMore && (
              <div className="flex justify-center pb-4">
                <button
                  type="button"
                  onClick={() => loadPage(page + 1, true)}
                  disabled={loadingMore}
                  className="py-2 px-5 bg-black text-white rounded-lg shadow-md hover:bg-gray-700 disabled:bg-gray-400"
                >
                  {loadingMore ? "Loading…" : "Load more models"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
