import 'dotenv/config';
import express from "express";
import multer from "multer";
import sharp from "sharp";
import OpenAI from "openai";
import fs from "fs-extra";
import puppeteer from "puppeteer";
import cors from "cors";
import { createCanvas } from "canvas";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";

GlobalWorkerOptions.workerSrc = "";

const app = express();
const upload = multer({ dest: "uploads/" });
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const UPSCALE_FACTOR = Math.max(1, Math.min(2.5, Number(process.env.UPSCALE_FACTOR || "1.5")));

app.use(cors());
app.use(express.json());

async function imageToBase64PNG(filePath) {
  const buffer = await sharp(filePath).rotate().png({ compressionLevel: 9 }).toBuffer();
  return buffer.toString("base64");
}

async function pdfToBase64Images(filePath) {
  const data = new Uint8Array(await fs.readFile(filePath));
  const pdf = await getDocument({
    data,
    canvasFactory: {
      create(width, height) {
        const canvas = createCanvas(width, height);
        return { canvas, context: canvas.getContext("2d") };
      },
      reset(canvasAndCtx, width, height) {
        canvasAndCtx.canvas.width = width;
        canvasAndCtx.canvas.height = height;
      },
      destroy(canvasAndCtx) {
        canvasAndCtx.canvas.width = 0;
        canvasAndCtx.canvas.height = 0;
      },
    },
  }).promise;

  const results = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 3.0 });
    const canvas = createCanvas(viewport.width, viewport.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, viewport.width, viewport.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    results.push({
      base64: canvas.toBuffer("image/png").toString("base64"),
      width: viewport.width,
      height: viewport.height,
      mimeType: "image/png",
    });
  }
  return results;
}

async function htmlToPdf(htmlContent, outputPath) {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(0);
  page.setDefaultTimeout(0);
  await page.setContent(htmlContent, {
    waitUntil: "domcontentloaded",
    timeout: 0,
  });
  await page.pdf({
    path: outputPath,
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: "0", right: "0", bottom: "0", left: "0" },
  });
  await browser.close();
}

function px(v) {
  return `${Math.max(1, Math.round(v))}px`;
}

function buildExactHtmlDocument(pages) {
  const scaledPages = pages.map((p) => ({
    ...p,
    outWidth: Math.max(1, Math.round(p.width * UPSCALE_FACTOR)),
    outHeight: Math.max(1, Math.round(p.height * UPSCALE_FACTOR)),
  }));

  const pageRules = pages
    .map((_, i) => `@page p${i + 1} { size: ${px(scaledPages[i].outWidth)} ${px(scaledPages[i].outHeight)}; margin: 0; }`)
    .join("\n");

  const body = scaledPages
    .map(
      (p, i) =>
        `<section class="doc-page" style="page:p${i + 1};width:${px(p.outWidth)};height:${px(p.outHeight)};">` +
        `<div class="page-overlay">` +
        `<div class="content-scale" style="width:${px(p.width)};height:${px(p.height)};transform:scale(${UPSCALE_FACTOR});transform-origin:top left;">` +
        `${p.overlayHtml || ""}` +
        `</div>` +
        `</div>` +
        `</section>`
    )
    .join("\n");

  return (
    "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><style>" +
    "*{box-sizing:border-box;}html,body{margin:0;padding:0;background:#fff;}" +
    `${pageRules}` +
    ".doc-page{position:relative;overflow:hidden;page-break-after:always;break-after:page;background:#fff;}" +
    ".doc-page:last-child{page-break-after:auto;break-after:auto;}" +
    ".page-overlay{position:absolute;left:0;top:0;width:100%;height:100%;z-index:2;background:#fff;}" +
    ".content-scale{position:absolute;left:0;top:0;}" +
    ".page-overlay *{background:transparent !important;}" +
    ".graphics-layer{position:absolute;left:0;top:0;width:100%;height:100%;z-index:2;background:transparent;}" +
    ".text-layer{position:absolute;left:0;top:0;width:100%;height:100%;z-index:3;background:transparent;}" +
    "</style></head><body>" +
    body +
    "</body></html>"
  );
}

function cleanHtmlFragment(raw) {
  const cleaned = (raw || "")
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const bodyMatch = cleaned.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return bodyMatch ? bodyMatch[1] : cleaned;
}

async function extractTextOverlayHtml(base64, width, height, pageLabel, mimeType = "image/png") {
  const response = await client.responses.create({
    model: "gpt-4.1",
    input: [{ role: "user", content: [
      { type: "input_text", text: `You are an expert document reconstruction assistant. Analyze ${pageLabel} (${Math.round(width)}x${Math.round(height)} px) and return ONLY the HTML overlay for that exact canvas.

Instructions:
- Preserve text layout exactly
- Use precise absolute positioning for all major blocks
- Preserve typography variants (font family/style/weight differences) as close as visible
- Keep backgrounds transparent
- Do not add a full HTML document
- Return ONLY raw HTML fragment` },
      { type: "input_image", image_url: `data:${mimeType};base64,${base64}` },
    ]}],
  });
  return cleanHtmlFragment(response.output_text);
}

function parseGraphicsJson(raw) {
  const cleaned = (raw || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const parsed = JSON.parse(cleaned);
  const items = Array.isArray(parsed?.graphics) ? parsed.graphics : [];
  return items
    .map((g) => ({
      x: Number(g.x),
      y: Number(g.y),
      width: Number(g.width),
      height: Number(g.height),
      label: typeof g.label === "string" ? g.label : "graphic",
    }))
    .filter((g) => Number.isFinite(g.x) && Number.isFinite(g.y) && Number.isFinite(g.width) && Number.isFinite(g.height) && g.width > 6 && g.height > 6);
}

async function detectGraphicRegions(base64, width, height, mimeType = "image/png") {
  const response = await client.responses.create({
    model: "gpt-4.1",
    input: [{ role: "user", content: [
      { type: "input_text", text: `Find all non-text visual graphics in this page (${Math.round(width)}x${Math.round(height)} px): logos, stamps, photos, signatures, icons, charts, drawn elements, borders, frames, separators, table lines, decorative lines/shapes. Return ONLY JSON: {"graphics":[{"x":0,"y":0,"width":0,"height":0,"label":"logo"}]} Coordinates must match the original pixel space.` },
      { type: "input_image", image_url: `data:${mimeType};base64,${base64}` },
    ]}],
  });
  return parseGraphicsJson(response.output_text);
}

async function buildGraphicsLayerHtml(pageBase64, graphics) {
  const src = Buffer.from(pageBase64, "base64");
  const meta = await sharp(src).metadata();
  const maxW = meta.width || 1;
  const maxH = meta.height || 1;
  const chunks = [];

  for (const g of graphics) {
    const left = Math.max(0, Math.floor(g.x));
    const top = Math.max(0, Math.floor(g.y));
    const width = Math.min(maxW - left, Math.ceil(g.width));
    const height = Math.min(maxH - top, Math.ceil(g.height));
    if (width <= 0 || height <= 0) continue;

    const crop = await sharp(src)
      .extract({ left, top, width, height })
      .sharpen(0.7)
      .png({ compressionLevel: 9 })
      .toBuffer();
    const crop64 = crop.toString("base64");
    chunks.push(
      `<img src="data:image/png;base64,${crop64}" alt="${g.label}" ` +
      `style="position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;object-fit:fill;image-rendering:auto;" />`
    );
  }

  return chunks.join("\n");
}

app.post("/api/upload", upload.single("file"), async (req, res) => {
  const filePath = req.file.path;
  const mimeType = req.file.mimetype;
  const pdfPath = `output_${Date.now()}.pdf`;

  try {
    let htmlContent;

    if (mimeType === "application/pdf") {
      const pages = await pdfToBase64Images(filePath);
      const pageOverlays = await Promise.all(
        pages.map(async ({ base64, width, height, mimeType }, i) => {
          const [textOverlay, graphics] = await Promise.all([
            extractTextOverlayHtml(base64, width, height, `page ${i + 1}`, mimeType),
            detectGraphicRegions(base64, width, height, mimeType).catch(() => []),
          ]);
          const graphicsOverlay = await buildGraphicsLayerHtml(base64, graphics);
          return `<div class="graphics-layer">${graphicsOverlay}</div><div class="text-layer">${textOverlay}</div>`;
        })
      );

      htmlContent = buildExactHtmlDocument(
        pages.map((p, i) => ({ ...p, overlayHtml: pageOverlays[i], mimeType: p.mimeType }))
      );

    } else {
      const imgMeta = await sharp(filePath).metadata();
      const width = imgMeta.width || 1200;
      const height = imgMeta.height || 1700;
      const base64Image = await imageToBase64PNG(filePath);
      const [textOverlay, graphics] = await Promise.all([
        extractTextOverlayHtml(base64Image, width, height, "the document image", "image/png"),
        detectGraphicRegions(base64Image, width, height, "image/png").catch(() => []),
      ]);
      const graphicsOverlay = await buildGraphicsLayerHtml(base64Image, graphics);
      htmlContent = buildExactHtmlDocument([
        {
          base64: base64Image,
          width,
          height,
          mimeType: "image/png",
          overlayHtml: `<div class="graphics-layer">${graphicsOverlay}</div><div class="text-layer">${textOverlay}</div>`,
        },
      ]);
    }

    await htmlToPdf(htmlContent, pdfPath);
    res.download(pdfPath, "document.pdf", async () => {
      await fs.remove(filePath).catch(() => {});
      await fs.remove(pdfPath).catch(() => {});
    });

  } catch (err) {
    console.error(err);
    await fs.remove(filePath).catch(() => {});
    await fs.remove(pdfPath).catch(() => {});
    res.status(500).send("Fehler beim Verarbeiten des Dokuments");
  }
});

app.listen(3001, () => console.log("Backend läuft auf http://localhost:3001"));