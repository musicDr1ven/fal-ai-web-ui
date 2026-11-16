"use client";
import { useCallback, useEffect, useState } from "react";
import GenerateForm from "./components/GenerateForm";
import ModelsTab from "./components/ModelsTab";

export default function Home() {
  const [activeTab, setActiveTab] = useState("generate");
  const [imageUrl, setImageUrl] = useState(null);
  const [generatedImages, setGeneratedImages] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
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
    const fetchImages = async () => {
      try {
        const res = await fetch("/api/getGeneratedImages");
        const data = await res.json();

        const sortedImages = (data.images || []).sort((a, b) => {
          const timeA = parseInt(a.match(/(\d{10,})/)?.[1] || "0", 10);
          const timeB = parseInt(b.match(/(\d{10,})/)?.[1] || "0", 10);
          return timeB - timeA;
        });

        setGeneratedImages(sortedImages);

        if (sortedImages.length > 0) {
          setImageUrl(`/outputs/${sortedImages[0]}`);
        }
      } catch (error) {
        console.error("Failed to fetch images:", error);
      }
    };

    fetchImages();
  }, []);

  const handleGenerated = useCallback((url, images = []) => {
    setImageUrl(url);
    const names = (images.length > 0 ? images : [{ url }])
      .map((image) => String(image.url || image).split("/").pop())
      .filter(Boolean);
    setGeneratedImages((current) => [
      ...names,
      ...current.filter((item) => !names.includes(item)),
    ]);
  }, []);

  const handleLoadingChange = useCallback((value) => {
    setLoading(value);
  }, []);

  const handleImageClick = () => setIsModalOpen(true);
  const handleCloseModal = () => setIsModalOpen(false);

  return (
    <div className="h-screen p-4 bg-[#C1EEFF] flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-800">fal.ai Image Generator</h1>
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
          <GenerateForm
            selectedModels={selectedModels}
            modelsLoaded={modelsLoaded}
            previewedImage={imageUrl}
            onGenerated={handleGenerated}
            onLoadingChange={handleLoadingChange}
          />

          <div className="col-span-7 flex items-center justify-center p-4 bg-white shadow-lg overflow-hidden">
            {loading ? (
              <div className="text-center">
                <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-gray-500 mx-auto"></div>
                <p className="text-gray-600 mt-4">Image loading...</p>
              </div>
            ) : imageUrl ? (
              <div className="relative max-h-full">
                <img
                  src={imageUrl}
                  alt="Generated AI Image"
                  className="max-w-full max-h-[calc(100vh-8rem)] object-contain border border-gray-300 rounded-lg shadow-lg cursor-pointer"
                  onClick={handleImageClick}
                />
              </div>
            ) : (
              <p className="text-gray-600">No image generated yet</p>
            )}
          </div>

          <div className="col-span-2 bg-gray-100 border-l border-gray-300 overflow-auto shadow-lg p-4">
            <h2 className="text-lg font-semibold text-gray-700">Image History</h2>
            <ul className="space-y-2">
              {generatedImages.map((image, index) => (
                <li
                  key={index}
                  className="cursor-pointer p-2 bg-gray-200 rounded-lg shadow hover:bg-gray-300"
                  onClick={() => setImageUrl(`/outputs/${image}`)}
                >
                  <img
                    src={`/outputs/${image}`}
                    alt={`Generated Image ${index + 1}`}
                    className="w-full h-auto border border-gray-300 rounded-lg"
                  />
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={activeTab === "models" ? "h-full" : "hidden"}>
          <ModelsTab onSelectionChange={loadSelectedModels} />
        </div>
      </main>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-75"
          onClick={handleCloseModal}
        >
          <div
            className="relative w-auto max-w-full p-4 bg-white rounded-lg shadow-lg overflow-auto"
            onClick={(e) => e.stopPropagation()}
            style={{ maxHeight: "95vh" }}
          >
            <button
              className="absolute top-4 right-4 text-gray-700 text-3xl font-bold hover:text-gray-900"
              onClick={handleCloseModal}
            >
              &times;
            </button>

            <div className="flex justify-center items-center">
              <img
                src={imageUrl}
                alt="Full-size Generated AI Image"
                className="w-auto h-auto"
                style={{ maxWidth: "100%", maxHeight: "none" }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
