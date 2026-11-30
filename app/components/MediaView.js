"use client";
import { useState } from "react";

const VIDEO_FILE = /\.(mp4|webm|mov|m4v)$/i;

export function isVideoUrl(url) {
  return VIDEO_FILE.test(String(url || "").split("?")[0].split("#")[0]);
}

function VideoFallback({ src, compact }) {
  const name = String(src).split("/").pop();
  if (compact) {
    return (
      <div className="w-full aspect-video flex items-center justify-center bg-gray-300 rounded-lg text-[11px] text-gray-700 text-center p-2">
        Can&apos;t preview {name.split(".").pop()}
      </div>
    );
  }
  return (
    <div className="text-center text-gray-700 space-y-2 p-6">
      <p className="font-medium">This video format can&apos;t be played in your browser.</p>
      <a
        href={src}
        download={name}
        className="inline-block px-4 py-2 bg-black text-white rounded-lg text-sm hover:bg-gray-700"
      >
        Download {name}
      </a>
    </div>
  );
}

function VideoView({ src, variant, onClick }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <VideoFallback src={src} compact={variant === "thumbnail"} />;

  if (variant === "thumbnail") {
    // The #t fragment makes browsers paint an early frame instead of a blank box.
    return (
      <video
        src={`${src}#t=0.1`}
        muted
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
        className="w-full h-auto border border-gray-300 rounded-lg bg-black pointer-events-none"
      />
    );
  }

  return (
    <div className="flex flex-col items-center gap-2 max-h-full">
      <video
        src={src}
        controls
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
        className={
          variant === "modal"
            ? "w-auto h-auto max-w-full max-h-[85vh]"
            : "max-w-full max-h-[calc(100vh-13rem)] border border-gray-300 rounded-lg shadow-lg bg-black"
        }
      />
      {variant === "preview" && onClick && (
        <button
          type="button"
          onClick={onClick}
          className="text-xs px-3 py-1 border border-gray-300 rounded hover:bg-gray-50"
        >
          Open full size
        </button>
      )}
    </div>
  );
}

/**
 * Renders a generated output as an image or a playable video.
 * variant: "preview" (display panel), "thumbnail" (history), or "modal" (full size).
 */
export default function MediaView({ src, variant = "preview", alt = "", onClick }) {
  if (!src) return null;

  if (isVideoUrl(src)) {
    // key resets the failure state when a different video is shown.
    return <VideoView key={src} src={src} variant={variant} onClick={onClick} />;
  }

  if (variant === "thumbnail") {
    return <img src={src} alt={alt} className="w-full h-auto border border-gray-300 rounded-lg" />;
  }
  if (variant === "modal") {
    return (
      <img
        src={src}
        alt={alt}
        className="w-auto h-auto"
        style={{ maxWidth: "100%", maxHeight: "none" }}
      />
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className="max-w-full max-h-[calc(100vh-11rem)] object-contain border border-gray-300 rounded-lg shadow-lg cursor-pointer"
      onClick={onClick}
    />
  );
}
