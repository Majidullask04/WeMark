import type { Options as QrStylingOptions } from "qr-code-styling";
import type { QrStudioConfig } from "./history";

export const SAMPLE_WA_URL = "https://wa.me/919876543210";
export const SAMPLE_FORMATTED_PHONE = "+91 98765 43210";

/**
 * Generates a crisp, self-contained WhatsApp vector emblem inside a padded white
 * circular frame so QR modules around the center badge stay clean and scannable.
 */
export function getWhatsAppBadgeDataUrl(accentHex = "#15803D"): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <rect x="4" y="4" width="120" height="120" rx="28" fill="#FFFFFF" stroke="#E5E9E6" stroke-width="3"/>
  <path d="M64 24C41.9 24 24 41.4 24 62.9c0 8.5 2.8 16.4 7.6 22.8L26.7 104l19.1-4.9c5.6 3 11.8 4.6 18.2 4.6 22.1 0 40-17.4 40-38.9C104 41.4 86.1 24 64 24Z" fill="${accentHex}"/>
  <path d="M84.3 76.4c-.9 2.5-4.4 4.6-7.2 5.2-1.9.4-4.4.7-12.7-2.7-10.7-4.4-17.6-15.1-18.1-15.8-.5-.7-4.3-5.7-4.3-10.9s2.7-7.7 3.7-8.8c.9-.9 2-1.2 2.7-1.2.7 0 1.4 0 2 .1.6 0 1.5-.2 2.3 1.8.9 2.1 3 7.3 3.2 7.8.3.5.4 1.1.1 1.8-.3.7-.5 1.1-1 1.7-.5.6-1 1.3-1.5 1.8-.5.5-1 1.1-.4 2.1.6 1 2.7 4.4 5.8 7.1 4 3.5 7.3 4.6 8.3 5.1 1 .5 1.6.4 2.2-.3.6-.7 2.6-3 3.3-4 .7-1 1.4-.8 2.3-.5.9.3 6 2.8 7 3.3 1 .5 1.7.8 1.9 1.2.3.5.3 2.5-.6 5Z" fill="#FFFFFF"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getEffectiveEccLevel(config: QrStudioConfig): "M" | "H" {
  if (config.centerBadge === "whatsapp") return "H";
  if (config.centerBadge === "logo" && config.customLogoDataUrl) return "H";
  return "M";
}

export function getCenterBadgeImage(config: QrStudioConfig): string | undefined {
  if (config.centerBadge === "whatsapp") {
    return getWhatsAppBadgeDataUrl("#15803D");
  }
  if (config.centerBadge === "logo" && config.customLogoDataUrl) {
    return config.customLogoDataUrl;
  }
  return undefined;
}

export function buildQrStylingOptions(params: {
  data: string;
  config: QrStudioConfig;
  size: number;
  drawType?: "svg" | "canvas";
}): Partial<QrStylingOptions> {
  const { data, config, size, drawType = "svg" } = params;
  const ecc = getEffectiveEccLevel(config);
  const image = getCenterBadgeImage(config);
  const scaledMargin = Math.round(config.quietZone * (size / 300));
  const scaledImageMargin = Math.max(4, Math.round(6 * (size / 300)));

  return {
    type: drawType,
    shape: "square",
    width: size,
    height: size,
    margin: scaledMargin,
    data,
    image,
    qrOptions: {
      typeNumber: 0,
      mode: "Byte",
      errorCorrectionLevel: ecc,
    },
    imageOptions: {
      hideBackgroundDots: true,
      imageSize: 0.34,
      margin: scaledImageMargin,
      crossOrigin: "anonymous",
    },
    dotsOptions: {
      type: config.dotStyle,
      color: config.fgColor,
    },
    cornersSquareOptions: {
      type: config.cornerStyle,
      color: config.fgColor,
    },
    cornersDotOptions: {
      type: config.cornerStyle === "dot" ? "dot" : "square",
      color: config.fgColor,
    },
    backgroundOptions: {
      color: config.bgColor,
    },
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

async function generateQrBlob(
  data: string,
  config: QrStudioConfig,
  size: number,
  extension: "png" | "svg"
): Promise<Blob> {
  const { default: QRCodeStyling } = await import("qr-code-styling");
  const instance = new QRCodeStyling(
    buildQrStylingOptions({
      data,
      config,
      size,
      drawType: extension === "svg" ? "svg" : "canvas",
    })
  );
  const raw = await instance.getRawData(extension);
  if (!raw) {
    throw new Error(`Failed to render QR ${extension.toUpperCase()} payload.`);
  }
  return raw instanceof Blob ? raw : new Blob([new Uint8Array(raw)]);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Append remainder truncated cleanly if overflowing maxLines
        const rest = [current, ...words.slice(i + 1)].join(" ");
        let trimmed = rest;
        while (ctx.measureText(`${trimmed}...`).width > maxWidth && trimmed.length > 1) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(trimmed === rest ? rest : `${trimmed}...`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.map((line) => {
    if (ctx.measureText(line).width <= maxWidth) return line;
    let trimmed = line;
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    return trimmed === line ? line : `${trimmed.trimEnd()}...`;
  });
}

function getExportFonts(): { sans: string; mono: string } {
  const fallback = {
    sans: "Inter, -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace",
  };

  if (typeof window === "undefined") return fallback;

  const rootStyles = window.getComputedStyle(document.documentElement);
  const sansFamily = rootStyles.getPropertyValue("--font-inter").trim();
  const monoFamily = rootStyles.getPropertyValue("--font-jetbrains-mono").trim();

  return {
    sans: sansFamily ? `${sansFamily}, sans-serif` : fallback.sans,
    mono: monoFamily ? `${monoFamily}, monospace` : fallback.mono,
  };
}

function fitCanvasFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  preferredSize: number,
  minSize: number,
  weight: number,
  family: string
): number {
  let size = preferredSize;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && size > minSize) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function wrapSvgTitle(text: string, maxWidth: number, fontSize: number, maxLines: number): string[] {
  const maxChars = Math.max(8, Math.floor(maxWidth / (fontSize * 0.56)));
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["WhatsApp Desk"];

  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const remainder = lines.slice(maxLines - 1).join(" ");
    lines.length = maxLines - 1;
    let trimmed = remainder;
    while (trimmed.length > 1 && `${trimmed}...`.length > maxChars) {
      trimmed = trimmed.slice(0, -1);
    }
    lines.push(`${trimmed.trimEnd()}...`);
  }

  return lines;
}

function estimateSvgTextWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const char of text) {
    if (/[MW@#%&Q]/.test(char)) units += 0.9;
    else if (/[A-Z0-9]/.test(char)) units += 0.68;
    else if (/[ilI.,'`|!]/.test(char)) units += 0.3;
    else if (/\s/.test(char)) units += 0.3;
    else units += 0.58;
  }
  return units * fontSize;
}

async function renderCounterCardCanvas(params: {
  data: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<HTMLCanvasElement> {
  const { data, formattedPhone, config } = params;
  const width = 1600;
  const height = 2160;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const fonts = getExportFonts();

  // Background paper
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  // Outer precision card border
  const pad = 64;
  drawRoundedRect(ctx, pad, pad, width - pad * 2, height - pad * 2, 32);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#DCE1DD";
  ctx.stroke();

  // Top green accent bar
  ctx.fillStyle = "#15803D";
  drawRoundedRect(ctx, pad + 72, pad + 72, 96, 12, 6);
  ctx.fill();

  // Header label
  ctx.fillStyle = "#4D5953";
  ctx.font = `500 34px ${fonts.sans}`;
  ctx.textBaseline = "middle";
  ctx.fillText("WhatsApp Direct", pad + 188, pad + 78);

  // Business / Display Name
  const titleText = config.cardTitle.trim() || "WhatsApp Desk";
  ctx.fillStyle = "#0F1412";
  ctx.font = `600 66px ${fonts.sans}`;
  ctx.textBaseline = "top";
  const titleLines = wrapTextLines(ctx, titleText, width - (pad + 72) * 2, 2);
  let yCursor = pad + 148;
  for (const line of titleLines) {
    ctx.fillText(line, pad + 72, yCursor);
    yCursor += 80;
  }

  // Hairline divider above QR well
  const dividerY = Math.max(yCursor + 36, 400);
  ctx.strokeStyle = "#DCE1DD";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pad + 72, dividerY);
  ctx.lineTo(width - pad - 72, dividerY);
  ctx.stroke();

  // Render high-res QR code into framed well
  const qrSize = 1120;
  const qrBlob = await generateQrBlob(data, config, 1400, "png");
  const qrImg = await loadImageFromBlob(qrBlob);
  const qrX = (width - qrSize) / 2;
  const qrY = dividerY + 68;

  drawRoundedRect(ctx, qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 24);
  ctx.fillStyle = config.bgColor;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#DCE1DD";
  ctx.stroke();

  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Bottom footer section
  const footerStartY = qrY + qrSize + 84;
  const subtitleText = config.cardSubtitle.trim() || "Scan to chat on WhatsApp";
  ctx.fillStyle = "#0F1412";
  fitCanvasFontSize(ctx, subtitleText, width - (pad + 72) * 2, 44, 26, 500, fonts.sans);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(subtitleText, width / 2, footerStartY);

  if (config.cardShowPhone && formattedPhone) {
    ctx.fillStyle = "#4D5953";
    ctx.font = `500 38px ${fonts.mono}`;
    ctx.fillText(formattedPhone, width / 2, footerStartY + 70);
  }

  // Subtle WaMark provenance footer
  ctx.fillStyle = "#5C6862";
  ctx.font = `400 26px ${fonts.mono}`;
  ctx.fillText("wamark / wa.me", width / 2, height - pad - 56);

  return canvas;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function exportQrPng(params: {
  data: string;
  digitsOnly: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<void> {
  const { data, digitsOnly, formattedPhone, config } = params;
  if (config.outputMode === "raw") {
    const blob = await generateQrBlob(data, config, 2048, "png");
    triggerBlobDownload(blob, `wamark-${digitsOnly}-2048px.png`);
    return;
  }

  const canvas = await renderCounterCardCanvas({ data, formattedPhone, config });
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Failed to encode PNG card."));
    }, "image/png");
  });
  triggerBlobDownload(blob, `wamark-card-${digitsOnly}.png`);
}

export async function exportQrSvg(params: {
  data: string;
  digitsOnly: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<void> {
  const { data, digitsOnly, formattedPhone, config } = params;
  const qrBlob = await generateQrBlob(data, config, 560, "svg");
  const qrSvgText = await qrBlob.text();

  if (config.outputMode === "raw") {
    triggerBlobDownload(
      new Blob([qrSvgText], { type: "image/svg+xml;charset=utf-8" }),
      `wamark-${digitsOnly}.svg`
    );
    return;
  }

  // Extract inner SVG content & viewBox to nest cleanly in a standalone vector Counter Card SVG.
  const innerMatch = qrSvgText.match(/<svg([^>]*)>([\s\S]*)<\/svg>/i);
  const innerBody = innerMatch ? innerMatch[2] : "";
  const rawTitle = config.cardTitle.trim() || "WhatsApp Desk";
  const rawSubtitle = config.cardSubtitle.trim() || "Scan to chat on WhatsApp";
  const titleLines = wrapSvgTitle(rawTitle, 664, 32, 2);
  const titleMarkup = titleLines
    .map((line, index) => {
      const fit =
        estimateSvgTextWidth(line, 32) > 664
          ? ' textLength="664" lengthAdjust="spacingAndGlyphs"'
          : "";
      return `<tspan x="68" dy="${index === 0 ? 0 : 36}"${fit}>${escapeXml(line)}</tspan>`;
    })
    .join("");
  const dividerY = titleLines.length > 1 ? 196 : 176;
  const subtitleText = escapeXml(rawSubtitle);
  const subtitleFontSize = Math.max(
    12,
    Math.min(22, Math.floor(664 / (Math.max(1, rawSubtitle.length) * 0.56)))
  );
  const subtitleFit =
    estimateSvgTextWidth(rawSubtitle, subtitleFontSize) > 664
      ? ' textLength="664" lengthAdjust="spacingAndGlyphs"'
      : "";
  const phoneText = escapeXml(formattedPhone);

  const cardSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="800" height="1080" viewBox="0 0 800 1080">
  <rect width="800" height="1080" fill="#FFFFFF"/>
  <rect x="32" y="32" width="736" height="1016" rx="16" fill="#FFFFFF" stroke="#DCE1DD" stroke-width="2"/>
  <rect x="68" y="68" width="48" height="6" rx="3" fill="#15803D"/>
  <text x="128" y="74" font-family="Inter, -apple-system, BlinkMacSystemFont, sans-serif" font-size="17" font-weight="500" fill="#4D5953" dominant-baseline="middle">WhatsApp Direct</text>
  <text x="68" y="132" font-family="Inter, -apple-system, BlinkMacSystemFont, sans-serif" font-size="32" font-weight="600" fill="#0F1412">${titleMarkup}</text>
  <line x1="68" y1="${dividerY}" x2="732" y2="${dividerY}" stroke="#DCE1DD" stroke-width="1.5"/>
  <rect x="108" y="216" width="584" height="584" rx="12" fill="${escapeXml(config.bgColor)}" stroke="#DCE1DD" stroke-width="1.5"/>
  <svg x="120" y="228" width="560" height="560" viewBox="0 0 560 560">${innerBody}</svg>
  <text x="400" y="868" text-anchor="middle" font-family="Inter, -apple-system, BlinkMacSystemFont, sans-serif" font-size="${subtitleFontSize}" font-weight="500" fill="#0F1412"${subtitleFit}>${subtitleText}</text>
  ${
    config.cardShowPhone && phoneText
      ? `<text x="400" y="908" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="19" font-weight="500" fill="#4D5953">${phoneText}</text>`
      : ""
  }
  <text x="400" y="1008" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="13" fill="#5C6862">wamark / wa.me</text>
</svg>`;

  triggerBlobDownload(
    new Blob([cardSvg], { type: "image/svg+xml;charset=utf-8" }),
    `wamark-card-${digitsOnly}.svg`
  );
}

export async function exportQrPdf(params: {
  data: string;
  digitsOnly: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<void> {
  const { data, digitsOnly, formattedPhone, config } = params;
  const { jsPDF } = await import("jspdf");

  if (config.outputMode === "card") {
    // Print-ready A6 counter card (105mm x 148mm), aspect-preserved with even bleed.
    const canvas = await renderCounterCardCanvas({ data, formattedPhone, config });
    const dataUrl = canvas.toDataURL("image/png");
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a6",
    });
    const imageWidth = 105;
    const imageHeight = (imageWidth * canvas.height) / canvas.width;
    const imageY = (148 - imageHeight) / 2;
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, 105, 148, "F");
    doc.addImage(dataUrl, "PNG", 0, imageY, imageWidth, imageHeight);
    doc.save(`wamark-card-a6-${digitsOnly}.pdf`);
    return;
  }

  // Raw QR print sheet (120mm x 120mm square)
  const blob = await generateQrBlob(data, config, 2048, "png");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [120, 120],
  });
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 120, 120, "F");
  doc.setDrawColor(220, 225, 221);
  doc.setLineWidth(0.3);
  doc.rect(6, 6, 108, 108);
  doc.addImage(dataUrl, "PNG", 14, 10, 92, 92);
  doc.setFont("courier", "normal");
  doc.setFontSize(8);
  doc.setTextColor(77, 89, 83);
  doc.text(`wa.me/${digitsOnly}`, 60, 109, { align: "center" });
  doc.save(`wamark-qr-${digitsOnly}.pdf`);
}
