import type { Options as QrStylingOptions } from "qr-code-styling";
import type { QrStudioConfig } from "./history";
import { RAW_QR_EXPORT_PX, RAW_QR_QUIET_ZONE_RATIO } from "./print-poster";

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

export function getCenterBadgeImage(
  config: QrStudioConfig,
  monochromeBadge = false
): string | undefined {
  if (config.centerBadge === "whatsapp") {
    return getWhatsAppBadgeDataUrl(monochromeBadge ? "#0F1412" : "#15803D");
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
  monochromeBadge?: boolean;
}): Partial<QrStylingOptions> {
  const { data, config, size, drawType = "svg", monochromeBadge = false } = params;
  const ecc = getEffectiveEccLevel(config);
  const image = getCenterBadgeImage(config, monochromeBadge);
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

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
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

export async function generateQrBlob(
  data: string,
  config: QrStudioConfig,
  size: number,
  extension: "png" | "svg",
  monochromeBadge = false
): Promise<Blob> {
  const { default: QRCodeStyling } = await import("qr-code-styling");
  const instance = new QRCodeStyling(
    buildQrStylingOptions({
      data,
      config,
      size,
      drawType: extension === "svg" ? "svg" : "canvas",
      monochromeBadge,
    })
  );
  const raw = await instance.getRawData(extension);
  if (!raw) {
    throw new Error(`Failed to render QR ${extension.toUpperCase()} payload.`);
  }
  return raw instanceof Blob ? raw : new Blob([new Uint8Array(raw)]);
}

/**
 * Exports lossless PNG:
 * - Standee / Phone Card mode: exact 300 DPI or 1080x1920 via /lib/export-standee.ts
 * - Raw QR Only mode: 1024x1024 px with mandatory 14% white quiet zone on all sides
 * Lossy JPG export is intentionally banned.
 */
export async function exportQrPng(params: {
  data: string;
  digitsOnly: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<void> {
  const { data, digitsOnly, config } = params;
  if (config.outputMode === "raw") {
    const rawConfig: QrStudioConfig = {
      ...config,
      quietZone: Math.max(
        config.quietZone,
        Math.round(300 * RAW_QR_QUIET_ZONE_RATIO)
      ),
    };
    const blob = await generateQrBlob(data, rawConfig, RAW_QR_EXPORT_PX, "png");
    triggerBlobDownload(blob, `wamark-raw-${digitsOnly}.png`);
    return;
  }

  const { exportStandeePng } = await import("./export-standee");
  await exportStandeePng(params);
}

export async function exportQrSvg(params: {
  data: string;
  digitsOnly: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<void> {
  const { data, digitsOnly, config } = params;
  if (config.outputMode === "raw") {
    const rawConfig: QrStudioConfig = {
      ...config,
      quietZone: Math.max(
        config.quietZone,
        Math.round(300 * RAW_QR_QUIET_ZONE_RATIO)
      ),
    };
    const qrBlob = await generateQrBlob(data, rawConfig, RAW_QR_EXPORT_PX, "svg");
    const qrSvgText = await qrBlob.text();
    triggerBlobDownload(
      new Blob([qrSvgText], { type: "image/svg+xml;charset=utf-8" }),
      `wamark-raw-${digitsOnly}.svg`
    );
    return;
  }

  const { exportStandeeSvg } = await import("./export-standee");
  await exportStandeeSvg(params);
}

export async function exportQrPdf(params: {
  data: string;
  digitsOnly: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<void> {
  const { data, digitsOnly, config } = params;
  if (config.outputMode === "card") {
    const { exportStandeePdf } = await import("./export-standee");
    await exportStandeePdf(params);
    return;
  }

  const { jsPDF } = await import("jspdf");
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
  doc.save(`wamark-raw-${digitsOnly}.pdf`);
}
