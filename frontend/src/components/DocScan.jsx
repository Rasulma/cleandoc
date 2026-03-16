import { useState, useCallback } from "react";
import Navbar from "./Navbar";
import ImportButtons from "./ImportButtons";
import ResultSheet from "./ResultSheet";

const PEEK_HEIGHT = 0.38;
const API_URL = "http://localhost:3001/api/upload";
const SUPPORTED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/tiff",
  "image/heic",
  "image/heif",
  "image/avif",
]);
const SUPPORTED_IMAGE_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".bmp",
  ".tif",
  ".tiff",
  ".heic",
  ".heif",
  ".avif",
]);

function getFileExtension(fileName = "") {
  const i = fileName.lastIndexOf(".");
  return i >= 0 ? fileName.slice(i).toLowerCase() : "";
}

export default function DocScan() {
  const [file, setFile]         = useState(null);
  const [preview, setPreview]   = useState(null);
  const [fileType, setFileType] = useState(null);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase]       = useState("idle"); // "idle" | "scanning" | "done"
  const [sheetH, setSheetH]     = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [resultUrl, setResultUrl] = useState(null); // Blob-URL des zurückgegebenen PDFs

  const vh = () => window.innerHeight;

  const openSheet = useCallback(() => {
    setSheetH(Math.round(vh() * PEEK_HEIGHT));
    setExpanded(false);
  }, []);

  const toggleSheet = () => {
    if (expanded) {
      setSheetH(Math.round(vh() * PEEK_HEIGHT));
      setExpanded(false);
    } else {
      setSheetH(vh());
      setExpanded(true);
    }
  };

  const handleDrag = (newH, isExpanded) => {
    setSheetH(newH);
    setExpanded(isExpanded);
  };

  const handleFile = useCallback((f) => {
    if (!f) return;
    const mimeType = (f.type || "").toLowerCase();
    const isPdf = mimeType === "application/pdf" || getFileExtension(f.name) === ".pdf";
    const isSupportedImage =
      SUPPORTED_IMAGE_MIME_TYPES.has(mimeType) || SUPPORTED_IMAGE_EXTENSIONS.has(getFileExtension(f.name));

    if (!isPdf && !isSupportedImage) {
      alert("Nicht unterstütztes Format. Erlaubt sind PDF sowie gängige Bildformate (z. B. JPG, PNG, HEIC, HEIF, BMP, WEBP, TIFF, AVIF, GIF).");
      return;
    }

    setFile(f);
    setFileType(isPdf ? "pdf" : "image");
    setPhase("idle");
    setProgress(0);
    setSheetH(0);
    setExpanded(false);
    setResultUrl(null);

    if (!isPdf) {
      const reader = new FileReader();
      reader.onload = (e) => setPreview(e.target.result);
      reader.readAsDataURL(f);
    } else {
      setPreview(null);
    }
  }, []);

  const handleScan = async () => {
    if (!file || phase !== "idle") return;

    setPhase("scanning");
    setProgress(0);

    // Fake-Fortschritt während des Uploads / KI-Verarbeitung läuft
    let p = 0;
    const interval = setInterval(() => {
      p += Math.random() * 8 + 3;
      if (p < 92) setProgress(Math.min(p, 91)); // bleibt bei 91% stehen bis API fertig
    }, 180);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(API_URL, {
        method: "POST",
        body: formData,
      });

      clearInterval(interval);

      if (!response.ok) {
        throw new Error(`Server-Fehler: ${response.status}`);
      }

      // PDF als Blob empfangen
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setResultUrl(url);

      setProgress(100);
      setTimeout(() => {
        setPhase("done");
        openSheet();
      }, 380);

    } catch (err) {
      clearInterval(interval);
      console.error("Scan fehlgeschlagen:", err);
      setPhase("idle");
      setProgress(0);
      alert(`Fehler: ${err.message}`);
    }
  };

  const handleReset = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setFile(null); setPreview(null); setFileType(null);
    setProgress(0); setPhase("idle"); setSheetH(0);
    setExpanded(false); setResultUrl(null);
  };

  const handleDownload = () => {
    if (!resultUrl) return;
    const a = document.createElement("a");
    a.href = resultUrl;
    a.download = file?.name
      ? file.name.replace(/\.[^.]+$/, "") + "_scan.pdf"
      : "document.pdf";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="ds-root">
      <Navbar />
      <div className="ds-bg">
        <ImportButtons
          file={file}
          phase={phase}
          progress={progress}
          onFile={handleFile}
          onScan={handleScan}
        />
      </div>
      {phase === "done" && sheetH > 0 && (
        <ResultSheet
          file={file}
          preview={preview}
          fileType={fileType}
          sheetH={sheetH}
          onDrag={handleDrag}
          onToggle={toggleSheet}
          onDownload={handleDownload}
          onReset={handleReset}
        />
      )}
    </div>
  );
}
