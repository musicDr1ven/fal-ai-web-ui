"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import GenerateForm from "./components/GenerateForm";
import ModelsTab from "./components/ModelsTab";
import MediaView from "./components/MediaView";
import ElapsedTime from "./components/ElapsedTime";

const MODES = ["image", "video"];
const MEDIA_PATHS = { image: "/outputs", video: "/outputs/videos" };

function byNewest(names) {
  const stamp = (name) => parseInt(name.match(/(\d{10,})/)?.[1] || "0", 10);
  return [...names].sort((a, b) => stamp(b) - stamp(a));
}

function perMode(value) {
  return { image: value, video: value };
}

export default function Home() {
  const [activeTab, setActiveTab] = useState("generate");
  const [mode, setMode] = useState("image");
  const [preview, setPreview] = useState(() => perMode(null));
  const [history, setHistory] = useState(() => perMode([]));
  const [loadingSince, setLoadingSince] = useState(() => perMode(null));
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedModels, setSelectedModels] = useState([]);
  const [modelsLoaded, setModelsLoaded] = useState(false);

  const loadSelectedModels = useCallback(async () => {
    try {
      const res = await fetch("/api/models/selection");
      const data = await res.json();
      setSelectedModels(data.items || []);
    } catch (error) {
      console.error("Failed to load selected models:", error);
    } finally {
      setModelsLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadSelectedModels();
  }, [loadSelectedModels]);

  useEffect(() => {
    const load = async (media, endpoint, key) => {
      try {
        const res = await fetch(endpoint);
        const data = await res.json();
        const sorted = byNewest(data[key] || []);
        setHistory((current) => ({ ...current, [media]: sorted }));
        if (sorted.length > 0) {
          setPreview((current) => (
            current[media] ? current : { ...current, [media]: `${MEDIA_PATHS[media]}/${sorted[0]}` }
          ));
        }
      } catch (error) {
        console.error(`Failed to fetch ${media} history:`, error);
      }
    };
    load("image", "/api/getGeneratedImages", "images");
    load("video", "/api/getGeneratedVideos", "videos");
  }, []);

  const modelsByMode = useMemo(() => ({
    image: selectedModels.filter((item) => item.mediaType !== "video"),
    video: selectedModels.filter((item) => item.mediaType === "video"),
  }), [selectedModels]);

  const handleGenerated = useCallback((media, url, items = []) => {
    const names = (items.length > 0 ? items : [{ url }])
      .map((item) => String(item.url || item).split("/").pop())
      .filter(Boolean);
    setPreview((current) => ({ ...current, [media]: url }));
    setHistory((current) => ({
      ...current,
      [media]: [...names, ...current[media].filter((item) => !names.includes(item))],
    }));
  }, []);

  const generatedHandlers = useMemo(() => ({
    image: (url, items) => handleGenerated("image", url, items),
    video: (url, items) => handleGenerated("video", url, items),
  }), [handleGenerated]);

  const loadingHandlers = useMemo(() => {
    const make = (media) => (value) => {
      setLoadingSince((current) => {
        const next = value ? (current[media] || Date.now()) : null;
        return current[media] === next ? current : { ...current, [media]: next };
      });
    };
    return { image: make("image"), video: make("video") };
  }, []);

  const currentPreview = preview[mode];
  const currentLoading = Boolean(loadingSince[mode]);
  const mediaLabel = mode === "video" ? "Video" : "Image";

  return (
    <div className="h-screen p-4 bg-[#C1EEFF] flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-800">fal.ai Generator</h1>
        <nav
          role="tablist"
          aria-label="Sections"
          className="inline-flex bg-white rounded-lg shadow-sm border border-gray-200 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "generate"}
            onClick={() => setActiveTab("generate")}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === "generate" ? "bg-black text-white" : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            Generate
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "models"}
            onClick={() => setActiveTab("models")}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === "models" ? "bg-black text-white" : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            Models
          </button>
        </nav>
      </header>

      <main className="mt-4 flex-1 min-h-0">
        <div className={activeTab === "generate" ? "grid grid-cols-12 gap-4 h-full" : "hidden"}>
          {/* One form per mode, kept mounted so each keeps its model, values and uploads. */}
          {MODES.map((media) => (
            <GenerateForm
              key={media}
              mode={media}
              active={mode === media}
              onModeChange={setMode}
              selectedModels={modelsByMode[media]}
              modelsLoaded={modelsLoaded}
              previewedImage={preview.image}
              onGenerated={generatedHandlers[media]}
              onLoadingChange={loadingHandlers[media]}
            />
          ))}

          <div className="col-span-7 flex items-center justify-center p-4 bg-white shadow-lg overflow-hidden">
            {currentLoading ? (
              <div className="text-center">
                <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-gray-500 mx-auto"></div>
                <p className="text-gray-600 mt-4">
                  {mode === "video" ? "Generating video… " : "Image loading... "}
                  {mode === "video" && <ElapsedTime since={loadingSince.video} />}
                </p>
                {mode === "video" && (
                  <p className="text-xs text-gray-500 mt-1">Video runs can take several minutes.</p>
                )}
              </div>
            ) : currentPreview ? (
              <div className="relative max-h-full">
                <MediaView
                  src={currentPreview}
                  variant="preview"
                  alt={`Generated ${mediaLabel.toLowerCase()}`}
                  onClick={() => setIsModalOpen(true)}
                />
              </div>
            ) : (
              <p className="text-gray-600">No {mediaLabel.toLowerCase()} generated yet</p>
            )}
          </div>

          <div className="col-span-2 bg-gray-100 border-l border-gray-300 overflow-auto shadow-lg p-4">
            <h2 className="text-lg font-semibold text-gray-700">{mediaLabel} History</h2>
            {history[mode].length === 0 && (
              <p className="text-sm text-gray-500 mt-2">No {mediaLabel.toLowerCase()}s yet.</p>
            )}
            <ul className="space-y-2">
              {history[mode].map((name) => {
                const src = `${MEDIA_PATHS[mode]}/${name}`;
                return (
                  <li
                    key={name}
                    className={`cursor-pointer p-2 rounded-lg shadow hover:bg-gray-300 ${
                      src === currentPreview ? "bg-gray-300 ring-2 ring-gray-500" : "bg-gray-200"
                    }`}
                    onClick={() => setPreview((current) => ({ ...current, [mode]: src }))}
                    title={name}
                  >
                    <MediaView src={src} variant="thumbnail" alt={name} />
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className={activeTab === "models" ? "h-full" : "hidden"}>
          <ModelsTab onSelectionChange={loadSelectedModels} />
        </div>
      </main>

      {isModalOpen && currentPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-75"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="relative w-auto max-w-full p-4 bg-white rounded-lg shadow-lg overflow-auto"
            onClick={(e) => e.stopPropagation()}
            style={{ maxHeight: "95vh" }}
          >
            <button
              className="absolute top-2 right-2 z-10 h-9 w-9 flex items-center justify-center rounded-full bg-white/90 shadow text-gray-700 text-2xl font-bold leading-none hover:text-gray-900"
              onClick={() => setIsModalOpen(false)}
              aria-label="Close full-size view"
            >
              &times;
            </button>

            <div className="flex justify-center items-center">
              <MediaView src={currentPreview} variant="modal" alt={`Full-size generated ${mediaLabel.toLowerCase()}`} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
