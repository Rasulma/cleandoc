import { useRef } from "react";
import { CameraIcon, UploadIcon, ScanIcon, Spinner } from "./Icons";

const SUPPORTED_IMAGE_ACCEPT =
  "image/jpeg,image/jpg,image/png,image/webp,image/gif,image/bmp,image/tiff,image/heic,image/heif,image/avif,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.heic,.heif,.avif";
const SUPPORTED_FILE_ACCEPT = `application/pdf,${SUPPORTED_IMAGE_ACCEPT},.pdf`;

export default function ImportButtons({ file, phase, progress, onFile, onScan }) {
  const fileInputRef   = useRef(null);
  const cameraInputRef = useRef(null);

  const handleChange = (e) => {
    const f = e.target.files?.[0];
    if (f) onFile(f);
    e.target.value = "";
  };

  const isScanning = phase === "scanning";
  const isDone     = phase === "done";
  const scanClass  = !file ? "idle" : isScanning ? "scanning" : isDone ? "idle" : "ready";

  return (
    <div className="ds-import-btns">

      {/* ── Kamera ── */}
      <button
        className="ds-import-btn"
        onClick={() => cameraInputRef.current?.click()}
        disabled={isScanning}
      >
        <span className="ds-import-icon green">
          <CameraIcon />
        </span>
        <span>
          <div className="ds-import-btn-title">Kamera</div>
          <div className="ds-import-btn-sub">Dokument fotografieren</div>
        </span>
      </button>
      <input
        ref={cameraInputRef}
        type="file"
        accept={SUPPORTED_IMAGE_ACCEPT}
        capture="environment"
        style={{ display: "none" }}
        onChange={handleChange}
      />

      {/* ── Datei hochladen ── */}
      <button
        className="ds-import-btn"
        onClick={() => fileInputRef.current?.click()}
        disabled={isScanning}
      >
        <span className="ds-import-icon blue">
          <UploadIcon />
        </span>
        <span>
          <div className="ds-import-btn-title">Datei auswählen</div>
          <div className="ds-import-btn-sub">
            {file ? file.name : "Bild oder PDF importieren"}
          </div>
        </span>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_FILE_ACCEPT}
        style={{ display: "none" }}
        onChange={handleChange}
      />

      {/* ── Fortschrittsbalken ── */}
      {isScanning && (
        <div className="ds-progress">
          <div className="ds-progress-bar-bg">
            <div
              className="ds-progress-bar"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="ds-progress-row">
            <span className="ds-progress-text">Wird gescannt…</span>
            <span className="ds-progress-pct">{Math.round(progress)}%</span>
          </div>
        </div>
      )}

      {/* ── Scan-Button ── */}
      <button
        className={`ds-scan-btn ${scanClass}`}
        onClick={onScan}
        disabled={!file || isScanning || isDone}
      >
        {isScanning ? (
          <>
            <Spinner />
            Scannen…
          </>
        ) : (
          <>
            <ScanIcon />
            {isDone ? "Gescannt ✓" : "Scannen"}
          </>
        )}
      </button>

    </div>
  );
}
