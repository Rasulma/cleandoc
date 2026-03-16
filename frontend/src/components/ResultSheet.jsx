import React, { useRef, useState, useEffect } from "react";
import { PDFIcon, DownloadIcon } from "../components/Icons";

export default function ResultSheet({
  file,
  preview,
  fileType,
  sheetH,
  onDrag,
  onToggle,
  onDownload,
  onReset
}) {
  const dragStart = useRef(null);
  const [pdfUrl, setPdfUrl] = useState(null);

  const vh = () => window.innerHeight;

  // 🔥 PDF URL erzeugen + aufräumen
  useEffect(() => {
    if (file && fileType === "pdf") {
      const url = URL.createObjectURL(file);
      setPdfUrl(url);

      return () => {
        URL.revokeObjectURL(url);
      };
    } else {
      setPdfUrl(null);
    }
  }, [file, fileType]);

  const snap = (final) => {
    const PEEK = Math.round(vh() * 0.38);
    if (final > vh() * 0.6) onDrag(vh(), true);
    else onDrag(PEEK, false);
  };

  const onMouseDown = (e) => {
    dragStart.current = { y: e.clientY, h: sheetH };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const onMouseMove = (e) => {
    if (!dragStart.current) return;
    const delta = dragStart.current.y - e.clientY;
    const newH = Math.max(80, Math.min(vh(), dragStart.current.h + delta));
    onDrag(newH, newH >= vh() * 0.9);
  };

  const onMouseUp = (e) => {
    if (!dragStart.current) return;
    const delta = dragStart.current.y - e.clientY;
    snap(dragStart.current.h + delta);
    dragStart.current = null;
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
  };

  const onTouchStart = (e) => {
    dragStart.current = { y: e.touches[0].clientY, h: sheetH };
  };

  const onTouchMove = (e) => {
    if (!dragStart.current) return;
    const delta = dragStart.current.y - e.touches[0].clientY;
    const newH = Math.max(80, Math.min(vh(), dragStart.current.h + delta));
    onDrag(newH, newH >= vh() * 0.9);
  };

  const onTouchEnd = (e) => {
    if (!dragStart.current) return;
    const delta =
      dragStart.current.y -
      (e.changedTouches[0]?.clientY ?? dragStart.current.y);
    snap(dragStart.current.h + delta);
    dragStart.current = null;
  };

  const fileSizeKB = file ? (file.size / 1024).toFixed(1) : "—";
  const fileTypeLabel = fileType === "pdf" ? "PDF" : "Bild";

  return (
    <div className="ds-sheet" style={{ height: sheetH }}>
      <div
        className="ds-sheet-handle-area"
        onMouseDown={onMouseDown}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onClick={onToggle}
      >
        <div className="ds-sheet-handle" />
      </div>

      <div className="ds-sheet-body">
        <div>
          <p className="ds-sheet-label">Fertig ✓</p>
          <p className="ds-sheet-title">Ergebnis exportieren</p>
        </div>

        <div className="ds-export-preview" onClick={onDownload}>
          {fileType === "image" && preview && (
            <img src={preview} alt="Vorschau" />
          )}

          {fileType === "pdf" && pdfUrl && (
            <iframe
              src={pdfUrl}
              title="PDF Vorschau"
              className="ds-pdf-preview"
            />
          )}

          {!file && (
            <div className="ds-export-pdf-thumb">
              <PDFIcon />
              <span>{file?.name}</span>
            </div>
          )}

          <div className="ds-dl-overlay">
            <DownloadIcon />
            <span className="ds-dl-overlay-text">
              Herunterladen
            </span>
          </div>
        </div>

        <p className="ds-dl-hint">
          Auf die Vorschau tippen zum Herunterladen
        </p>

        <div className="ds-meta-row">
          <div className="ds-meta-item">
            <div className="ds-meta-label">Typ</div>
            <div className="ds-meta-value">{fileTypeLabel}</div>
          </div>

          <div className="ds-meta-item">
            <div className="ds-meta-label">Größe</div>
            <div className="ds-meta-value">
              {fileSizeKB} KB
            </div>
          </div>

          <div className="ds-meta-item">
            <div className="ds-meta-label">Status</div>
            <div className="ds-meta-value green">
              Fertig ✓
            </div>
          </div>
        </div>

        <button
          className="ds-reset-btn"
          onClick={onReset}
        >
          Neuer Scan
        </button>
      </div>
    </div>
  );
}