import fs from "fs-extra";
import path from "path";
import { createRequire } from "module";
import { createCanvas } from "canvas";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";

const require = createRequire(import.meta.url);
GlobalWorkerOptions.workerSrc = require.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");

function makeCanvasFactory() {
  return {
    create(w, h) { const c = createCanvas(w, h); return { canvas: c, context: c.getContext("2d") }; },
    reset(o, w, h) { o.canvas.width = w; o.canvas.height = h; },
    destroy(o) { o.canvas.width = 0; o.canvas.height = 0; },
  };
}

async function renderPdfToFiles(filePath, outputDir) {
  const data = new Uint8Array(await fs.readFile(filePath));
  const pdf = await getDocument({
    data,
    canvasFactory: makeCanvasFactory(),
    nativeImageDecoderSupport: "none",
  }).promise;

  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseViewport = page.getViewport({ scale: 1.0 });
    const adaptiveScale = Math.max(2.0, Math.min(4.5, 4200 / Math.max(baseViewport.width, baseViewport.height)));
    const viewport = page.getViewport({ scale: adaptiveScale });
    const canvas = createCanvas(viewport.width, viewport.height);
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, viewport.width, viewport.height);

    try {
      await page.render({ canvasContext: ctx, viewport }).promise;
    } catch (err) {
      console.warn(`Page ${i} render warning: ${err.message}`);
    }

    const outFile = path.join(outputDir, `page_${String(i).padStart(4, "0")}.png`);
    await fs.writeFile(outFile, canvas.toBuffer("image/png"));
    pages.push({ file: outFile, width: viewport.width, height: viewport.height });
  }

  return pages;
}

async function main() {
  const [, , filePath, outputDir] = process.argv;
  if (!filePath || !outputDir) {
    throw new Error("Usage: node renderPdfScreenshots.js <inputPdfPath> <outputDir>");
  }

  await fs.ensureDir(outputDir);
  const pages = await renderPdfToFiles(filePath, outputDir);
  process.stdout.write(JSON.stringify({ pages }));
}

main().catch((err) => {
  process.stderr.write(`${err.stack || err.message}\n`);
  process.exit(1);
});
