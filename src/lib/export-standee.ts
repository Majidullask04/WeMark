import type { QrStudioConfig } from "./history";
import {
  getPrintSpec,
  PRINT_SAFE_MARGIN_MM_FALLBACK,
  resolveEffectivePrintConfig,
  resolveStandeeColors,
  STANDEE_QR_INTERNAL_QUIET_RATIO,
  STANDEE_TRUST_COLUMNS,
} from "./print-poster-helpers";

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

/**
 * Draws the crisp 1.75px-stroke line-art WhatsApp chat-bubble icon centered at (cx, cy).
 */
function drawWhatsAppLineIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  const scale = size / 24;
  ctx.scale(scale, scale);

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.75;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const bubble = new Path2D(
    "M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"
  );
  ctx.stroke(bubble);

  const handset = new Path2D(
    "M9.4 8.6c.2-.3.5-.3.7-.3h.4c.15 0 .35.05.45.35.15.35.5 1.25.55 1.35.05.1.05.2 0 .35-.05.1-.1.2-.2.3-.1.1-.2.2-.3.3-.1.1-.2.2-.1.4.15.2.55.9 1.2 1.45.8.7 1.45.95 1.65 1.05.2.1.32.08.45-.05.12-.12.52-.6.66-.8.15-.2.28-.16.46-.1.18.06 1.18.55 1.38.65.2.1.34.15.38.24.05.1.05.5-.12 1-.18.5-.9.92-1.45 1.02-.38.08-.88.14-2.54-.54-2.14-.88-3.52-3.02-3.62-3.16-.1-.14-.86-1.14-.86-2.18 0-1.04.54-1.54.74-1.76Z"
  );
  ctx.fillStyle = color;
  ctx.fill(handset);

  ctx.restore();
}

/**
 * Draws the minimal 1.5px-stroke footer icons for the 3-column trust band.
 */
function drawTrustIcon(
  ctx: CanvasRenderingContext2D,
  kind: "shield" | "chat" | "scan",
  cx: number,
  cy: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (kind === "shield") {
    ctx.stroke(new Path2D("M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"));
    ctx.stroke(new Path2D("m9 12 2 2 4-4"));
  } else if (kind === "chat") {
    ctx.stroke(new Path2D("M7.9 20A9 9 0 1 0 4 16.1L2 22Z"));
  } else {
    ctx.stroke(new Path2D("M3 7V5a2 2 0 0 1 2-2h2"));
    ctx.stroke(new Path2D("M17 3h2a2 2 0 0 1 2 2v2"));
    ctx.stroke(new Path2D("M21 17v2a2 2 0 0 1-2 2h-2"));
    ctx.stroke(new Path2D("M7 21H5a2 2 0 0 1-2-2v-2"));
    ctx.stroke(new Path2D("M7 12h10"));
  }

  ctx.restore();
}

function wrapCanvasText(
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

function fitCanvasSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  preferredPx: number,
  minPx: number,
  weight: number,
  family: string
): number {
  let size = preferredPx;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && size > minPx) {
    size -= 1.5;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Composes either a camera-optimized Counter Standee / Poster (A5, A4, A6 at 48% QR width)
 * or a Phone Screen Card (9:16 UPI-style 1080x1920 at 54% QR width with 14% top/bottom safe zones).
 */
export async function composeStandeeCanvas(params: {
  data: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<HTMLCanvasElement> {
  const { data, formattedPhone, config } = params;
  const spec = getPrintSpec(config.printSize);
  const colors = resolveStandeeColors(config);
  const effectiveConfig = resolveEffectivePrintConfig(config);
  const isPhone = spec.id === "phone";
  const isLaser = config.printTheme === "bw-laser";

  const width = spec.pxWidth;
  const height = spec.pxHeight;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const fonts = getExportFonts();

  const { generateQrBlob, loadImageFromBlob } = await import("./qr-export");

  if (isPhone) {
    // --- PHONE SCREEN CARD (9:16 UPI STYLE: 1080 x 1920 px) ---
    ctx.fillStyle = colors.phoneBackdrop;
    ctx.fillRect(0, 0, width, height);

    // 14% top safe margin and 14% bottom safe margin
    const safeTop = Math.round(height * 0.14);
    const safeBottom = Math.round(height * 0.14);
    const cardW = Math.round(width * 0.88);
    const cardH = height - safeTop - safeBottom;
    const cardX = Math.round((width - cardW) / 2);
    const cardY = safeTop;
    const cardRadius = 36;

    // Soft ambient card elevation
    ctx.save();
    ctx.shadowColor = "rgba(15, 20, 18, 0.08)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 8;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
    ctx.fillStyle = colors.phoneCardBg;
    ctx.fill();
    ctx.restore();

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
    ctx.strokeStyle = colors.phoneCardBorder;
    ctx.lineWidth = isLaser ? 3 : 2;
    ctx.stroke();

    // Clip card internals so the bottom trust band respects rounded bottom corners
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
    ctx.clip();

    const bandH = Math.round(cardH * 0.15);
    const bandY = cardY + cardH - bandH;
    const upperH = cardH - bandH;

    // 1. Minimal WhatsApp Icon Badge
    const iconSize = Math.round(upperH * 0.062);
    const iconCy = cardY + Math.round(upperH * 0.08);
    drawWhatsAppLineIcon(ctx, width / 2, iconCy, iconSize, colors.topIconColor);

    // 2. Bold Headline (max 2 lines)
    const headlineText = config.cardTitle.trim() || "Chat with us on WhatsApp";
    const headlineSize = Math.round(cardW * 0.062);
    ctx.fillStyle = colors.headlineColor;
    ctx.font = `700 ${headlineSize}px ${fonts.sans}`;
    const headlineLines = wrapCanvasText(ctx, headlineText, cardW * 0.84, 2);
    const headlineStartY = cardY + Math.round(upperH * 0.138);
    const headlineStep = headlineSize * 1.16;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    headlineLines.forEach((line, idx) => {
      fitCanvasSingleLine(ctx, line, cardW * 0.84, headlineSize, headlineSize * 0.72, 700, fonts.sans);
      ctx.fillText(line, width / 2, headlineStartY + idx * headlineStep);
    });

    // 3. Short Subtitle
    const subtitleText =
      config.cardSubtitle.trim() || "Scan the QR code to message us directly.";
    const subSize = Math.round(cardW * 0.034);
    ctx.fillStyle = colors.subtitleColor;
    ctx.font = `400 ${subSize}px ${fonts.sans}`;
    const subLines = wrapCanvasText(ctx, subtitleText, cardW * 0.8, 2);
    const subStartY = headlineStartY + headlineLines.length * headlineStep + Math.round(upperH * 0.015);
    subLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, subStartY + idx * (subSize * 1.25));
    });

    // 4. QR Frame sized at EXACTLY 54% of screen width (583px of 1080px)
    const frameSide = Math.round(width * spec.qrWidthRatio);
    const frameX = Math.round((width - frameSide) / 2);
    const frameY = Math.round(cardY + upperH * 0.355);
    const frameRadius = 26;

    drawRoundedRect(ctx, frameX, frameY, frameSide, frameSide, frameRadius);
    ctx.fillStyle = colors.qrInteriorBg;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = colors.qrFrameBorder;
    ctx.stroke();

    const quietPad = Math.round(frameSide * STANDEE_QR_INTERNAL_QUIET_RATIO);
    const qrDrawSize = frameSide - quietPad * 2;
    const qrBlob = await generateQrBlob(
      data,
      { ...effectiveConfig, quietZone: 0 },
      Math.max(1024, qrDrawSize),
      "png",
      colors.monochromeBadge
    );
    const qrImg = await loadImageFromBlob(qrBlob);
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrImg, frameX + quietPad, frameY + quietPad, qrDrawSize, qrDrawSize);
    ctx.imageSmoothingEnabled = prevSmooth;

    // 5. Verified Number & Sign-off
    const remainingBelowQr = bandY - (frameY + frameSide);
    const phoneSize = Math.round(cardW * 0.041);
    const signoffSize = Math.round(cardW * 0.032);
    const signoff = config.cardServiceLine.trim();
    const blockH =
      (config.cardShowPhone && formattedPhone ? phoneSize * 1.35 : 0) +
      (signoff ? signoffSize * 1.25 : 0);
    let nextY = frameY + frameSide + Math.max(12, Math.round((remainingBelowQr - blockH) / 2));

    if (config.cardShowPhone && formattedPhone) {
      ctx.fillStyle = colors.phoneTextColor;
      ctx.font = `600 ${phoneSize}px ${fonts.mono}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(formattedPhone, width / 2, nextY);
      nextY += phoneSize * 1.38;
    }

    if (signoff) {
      ctx.fillStyle = colors.signoffColor;
      fitCanvasSingleLine(ctx, signoff, cardW * 0.82, signoffSize, signoffSize * 0.75, 600, fonts.sans);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(signoff, width / 2, nextY);
    }

    // 6. Calm Bottom 3-Column Trust Band inside Phone Card
    ctx.fillStyle = colors.bottomBandBg;
    ctx.fillRect(cardX, bandY, cardW, bandH);
    if (colors.bottomBandBorderTop) {
      ctx.strokeStyle = colors.bottomBandBorderTop;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cardX, bandY);
      ctx.lineTo(cardX + cardW, bandY);
      ctx.stroke();
    }

    if (config.cardShowScanSteps) {
      const colW = cardW / 3;
      const bIconSize = Math.round(bandH * 0.22);
      const bTitleSize = Math.round(cardW * 0.029);
      const bSubSize = Math.round(cardW * 0.024);

      STANDEE_TRUST_COLUMNS.forEach((col, idx) => {
        const cx = cardX + colW * idx + colW / 2;
        drawTrustIcon(ctx, col.id, cx, bandY + bandH * 0.27, bIconSize, colors.bottomIconColor);
        ctx.fillStyle = colors.bottomTitleColor;
        ctx.font = `600 ${bTitleSize}px ${fonts.sans}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(col.title, cx, bandY + bandH * 0.45);
        ctx.fillStyle = colors.bottomSubtitleColor;
        ctx.font = `400 ${bSubSize}px ${fonts.sans}`;
        ctx.fillText(col.subtitle, cx, bandY + bandH * 0.66);
      });
    }

    ctx.restore();
    return canvas;
  }

  // --- PHYSICAL COUNTER STANDEE / POSTER / BILLING CARD (A5 / A4 / A6) ---
  ctx.fillStyle = colors.canvasBg;
  ctx.fillRect(0, 0, width, height);

  const pxPerMm = width / spec.widthMm;
  const mm = (v: number) => v * pxPerMm;

  // Proportions matching Section 2:
  // Top padding: 8% | Icon: 8% | Headline: 12% | Subtitle: 6% | QR Frame: 38% (width 48%) | Phone/Signoff: 10% | Bottom Band: 16%
  const topPad = height * 0.08;
  const iconH = height * 0.08;
  const headlineH = height * 0.12;
  const subtitleH = height * 0.06;
  const qrZoneH = height * 0.38;
  const phoneZoneH = height * 0.1;
  const bottomBandH = height * 0.16;

  // 1. Top Minimal Icon Badge (~8% height, top padding 8%)
  const iconSize = Math.round(height * 0.044);
  drawWhatsAppLineIcon(ctx, width / 2, topPad + iconH * 0.45, iconSize, colors.topIconColor);

  // 2. Bold Shop / Action Headline (~12% height)
  const headlineY = topPad + iconH;
  const headlineText = config.cardTitle.trim() || "Chat with us on WhatsApp";
  const prefHeadlineSize = Math.round(width * 0.052);
  ctx.fillStyle = colors.headlineColor;
  ctx.font = `700 ${prefHeadlineSize}px ${fonts.sans}`;
  const headlineLines = wrapCanvasText(ctx, headlineText, width * 0.78, 2);
  const headlineStep = prefHeadlineSize * 1.18;
  const totalHeadlineBlockH = headlineLines.length * headlineStep;
  let hy = headlineY + Math.max(0, (headlineH - totalHeadlineBlockH) / 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const line of headlineLines) {
    fitCanvasSingleLine(ctx, line, width * 0.8, prefHeadlineSize, prefHeadlineSize * 0.7, 700, fonts.sans);
    ctx.fillText(line, width / 2, hy);
    hy += headlineStep;
  }

  // 3. Short Subtitle (~6% height)
  const subtitleY = headlineY + headlineH;
  const subtitleText =
    config.cardSubtitle.trim() || "Scan the QR code to message us directly.";
  const subSize = Math.round(width * 0.025);
  ctx.fillStyle = colors.subtitleColor;
  ctx.font = `400 ${subSize}px ${fonts.sans}`;
  const subLines = wrapCanvasText(ctx, subtitleText, width * 0.76, 2);
  const subStep = subSize * 1.28;
  let sy = subtitleY + Math.max(0, (subtitleH - subLines.length * subStep) / 2);
  for (const line of subLines) {
    ctx.fillText(line, width / 2, sy);
    sy += subStep;
  }

  // 4. Compact Centered QR Frame (~38% height, EXACTLY 48% width -> 26% calm side margins)
  const qrZoneY = subtitleY + subtitleH;
  const frameSide = Math.round(width * spec.qrWidthRatio); // 0.48 * width (839px on A5)
  const frameX = Math.round((width - frameSide) / 2);
  const frameY = Math.round(qrZoneY + (qrZoneH - frameSide) / 2);
  const frameRadius = Math.round(width * (28 / 1748));
  const frameBorderPx = Math.max(2, Math.round(width * (6 / 1748)));

  drawRoundedRect(ctx, frameX, frameY, frameSide, frameSide, frameRadius);
  ctx.fillStyle = colors.qrInteriorBg;
  ctx.fill();
  ctx.lineWidth = frameBorderPx;
  ctx.strokeStyle = colors.qrFrameBorder;
  ctx.stroke();

  const quietPad = Math.round(frameSide * STANDEE_QR_INTERNAL_QUIET_RATIO); // 10% internal quiet zone
  const qrDrawSize = frameSide - quietPad * 2;
  const qrBlob = await generateQrBlob(
    data,
    { ...effectiveConfig, quietZone: 0 },
    Math.max(1024, qrDrawSize),
    "png",
    colors.monochromeBadge
  );
  const qrImg = await loadImageFromBlob(qrBlob);
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImg, frameX + quietPad, frameY + quietPad, qrDrawSize, qrDrawSize);
  ctx.imageSmoothingEnabled = prevSmooth;

  // 5. Verified Number & Closing Line (~10% height)
  const phoneZoneY = qrZoneY + qrZoneH;
  const phoneSize = Math.round(width * 0.028);
  const signoffText = config.cardServiceLine.trim();
  const signoffSize = Math.round(width * 0.022);
  const blockH =
    (config.cardShowPhone && formattedPhone ? phoneSize * 1.35 : 0) +
    (signoffText ? signoffSize * 1.35 : 0);

  let py = phoneZoneY + Math.max(0, (phoneZoneH - blockH) / 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  if (config.cardShowPhone && formattedPhone) {
    ctx.fillStyle = colors.phoneTextColor;
    ctx.font = `600 ${phoneSize}px ${fonts.mono}`;
    ctx.fillText(formattedPhone, width / 2, py);
    py += phoneSize * 1.38;
  }

  if (signoffText) {
    ctx.fillStyle = colors.signoffColor;
    fitCanvasSingleLine(ctx, signoffText, width * 0.78, signoffSize, signoffSize * 0.72, 500, fonts.sans);
    ctx.fillText(signoffText, width / 2, py);
  }

  // 6. Calm Bottom 3-Column Trust Band (~16% height, full-width edge-to-edge at bottom)
  const bandY = height - bottomBandH;
  ctx.fillStyle = colors.bottomBandBg;
  ctx.fillRect(0, bandY, width, bottomBandH);

  if (colors.bottomBandBorderTop) {
    ctx.strokeStyle = colors.bottomBandBorderTop;
    ctx.lineWidth = Math.max(2, Math.round(pxPerMm * 0.5));
    ctx.beginPath();
    ctx.moveTo(0, bandY);
    ctx.lineTo(width, bandY);
    ctx.stroke();
  }

  if (config.cardShowScanSteps) {
    const padSide = width * 0.06;
    const usableW = width - padSide * 2;
    const colW = usableW / 3;
    const bIconSize = Math.round(bottomBandH * 0.21);
    const bTitleSize = Math.round(width * 0.021);
    const bSubSize = Math.round(width * 0.0175);

    STANDEE_TRUST_COLUMNS.forEach((col, idx) => {
      const cx = padSide + colW * idx + colW / 2;
      drawTrustIcon(ctx, col.id, cx, bandY + bottomBandH * 0.29, bIconSize, colors.bottomIconColor);
      ctx.fillStyle = colors.bottomTitleColor;
      ctx.font = `600 ${bTitleSize}px ${fonts.sans}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(col.title, cx, bandY + bottomBandH * 0.47);
      ctx.fillStyle = colors.bottomSubtitleColor;
      ctx.font = `400 ${bSubSize}px ${fonts.sans}`;
      ctx.fillText(col.subtitle, cx, bandY + bottomBandH * 0.67);
    });
  }

  // Optional 6 mm Corner Trim Marks
  if (config.cardIncludeCropMarks) {
    const m = mm(PRINT_SAFE_MARGIN_MM_FALLBACK);
    const markLen = mm(6);
    const x0 = m;
    const x1 = width - m;
    const y0 = m;
    const y1 = height - m;

    ctx.strokeStyle = colors.cropMarkColor;
    ctx.lineWidth = Math.max(1.5, Math.round(pxPerMm * 0.35));
    ctx.beginPath();
    ctx.moveTo(x0 - markLen * 0.5, y0);
    ctx.lineTo(x0 + markLen * 0.5, y0);
    ctx.moveTo(x0, y0 - markLen * 0.5);
    ctx.lineTo(x0, y0 + markLen * 0.5);

    ctx.moveTo(x1 - markLen * 0.5, y0);
    ctx.lineTo(x1 + markLen * 0.5, y0);
    ctx.moveTo(x1, y0 - markLen * 0.5);
    ctx.lineTo(x1, y0 + markLen * 0.5);

    ctx.moveTo(x0 - markLen * 0.5, y1);
    ctx.lineTo(x0 + markLen * 0.5, y1);
    ctx.moveTo(x0, y1 - markLen * 0.5);
    ctx.lineTo(x0, y1 + markLen * 0.5);

    ctx.moveTo(x1 - markLen * 0.5, y1);
    ctx.lineTo(x1 + markLen * 0.5, y1);
    ctx.moveTo(x1, y1 - markLen * 0.5);
    ctx.lineTo(x1, y1 + markLen * 0.5);
    ctx.stroke();
  }

  return canvas;
}

export async function exportStandeePng(params: {
  data: string;
  digitsOnly: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<void> {
  const { digitsOnly, config } = params;
  const { triggerBlobDownload } = await import("./qr-export");
  const spec = getPrintSpec(config.printSize);
  const canvas = await composeStandeeCanvas(params);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Failed to encode lossless PNG export."));
    }, "image/png");
  });
  const suffix = spec.id === "phone" ? "phone-card" : `${spec.id}-standee`;
  triggerBlobDownload(blob, `wamark-${suffix}-${digitsOnly}.png`);
}

export async function exportStandeePdf(params: {
  data: string;
  digitsOnly: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<void> {
  const { digitsOnly, config } = params;
  const spec = getPrintSpec(config.printSize);

  const [{ jsPDF }, canvas] = await Promise.all([
    import("jspdf"),
    composeStandeeCanvas(params),
  ]);

  const dataUrl = canvas.toDataURL("image/png");
  const doc = new jsPDF({
    orientation: spec.widthMm > spec.heightMm ? "landscape" : "portrait",
    unit: "mm",
    format: [spec.widthMm, spec.heightMm],
  });

  doc.addImage(dataUrl, "PNG", 0, 0, spec.widthMm, spec.heightMm);
  const suffix = spec.id === "phone" ? "phone-card" : `${spec.id}-standee`;
  doc.save(`wamark-${suffix}-${digitsOnly}.pdf`);
}

export async function exportStandeeSvg(params: {
  data: string;
  digitsOnly: string;
  formattedPhone: string;
  config: QrStudioConfig;
}): Promise<void> {
  const { data, digitsOnly, formattedPhone, config } = params;
  const { generateQrBlob, triggerBlobDownload } = await import("./qr-export");
  const spec = getPrintSpec(config.printSize);
  const colors = resolveStandeeColors(config);
  const effectiveConfig = resolveEffectivePrintConfig(config);
  const isPhone = spec.id === "phone";

  const W = spec.pxWidth;
  const H = spec.pxHeight;

  const qrSvgDim = 560;
  const qrBlob = await generateQrBlob(
    data,
    { ...effectiveConfig, quietZone: 0 },
    qrSvgDim,
    "svg",
    colors.monochromeBadge
  );
  const qrSvgText = await qrBlob.text();
  const innerMatch = qrSvgText.match(/<svg([^>]*)>([\s\S]*)<\/svg>/i);
  const innerBody = innerMatch ? innerMatch[2] : "";

  const headlineText = config.cardTitle.trim() || "Chat with us on WhatsApp";
  const subtitleText = config.cardSubtitle.trim() || "Scan the QR code to message us directly.";
  const signoffText = config.cardServiceLine.trim();

  if (isPhone) {
    const safeTop = Math.round(H * 0.14);
    const safeBottom = Math.round(H * 0.14);
    const cardW = Math.round(W * 0.88);
    const cardH = H - safeTop - safeBottom;
    const cardX = Math.round((W - cardW) / 2);
    const cardY = safeTop;
    const bandH = Math.round(cardH * 0.15);
    const bandY = cardY + cardH - bandH;
    const upperH = cardH - bandH;

    const frameSide = Math.round(W * spec.qrWidthRatio);
    const frameX = Math.round((W - frameSide) / 2);
    const frameY = Math.round(cardY + upperH * 0.355);
    const quietPad = Math.round(frameSide * STANDEE_QR_INTERNAL_QUIET_RATIO);
    const qrDrawSize = frameSide - quietPad * 2;
    const colW = cardW / 3;

    const stepsSvg = config.cardShowScanSteps
      ? `<rect x="${cardX}" y="${bandY}" width="${cardW}" height="${bandH}" fill="${colors.bottomBandBg}"/>
  ${colors.bottomBandBorderTop ? `<line x1="${cardX}" y1="${bandY}" x2="${cardX + cardW}" y2="${bandY}" stroke="${colors.bottomBandBorderTop}" stroke-width="2"/>` : ""}
  ${STANDEE_TRUST_COLUMNS.map((col, idx) => {
    const cx = cardX + colW * idx + colW / 2;
    return `<text x="${cx}" y="${bandY + bandH * 0.55}" text-anchor="middle" font-family="Inter, sans-serif" font-size="28" font-weight="600" fill="${colors.bottomTitleColor}">${escapeXml(col.title)}</text>
  <text x="${cx}" y="${bandY + bandH * 0.78}" text-anchor="middle" font-family="Inter, sans-serif" font-size="22" fill="${colors.bottomSubtitleColor}">${escapeXml(col.subtitle)}</text>`;
  }).join("\n  ")}`
      : "";

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><clipPath id="phone-card-clip"><rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="36"/></clipPath></defs>
  <rect width="${W}" height="${H}" fill="${colors.phoneBackdrop}"/>
  <g clip-path="url(#phone-card-clip)">
    <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" fill="${colors.phoneCardBg}"/>
    <text x="${W / 2}" y="${cardY + upperH * 0.22}" text-anchor="middle" font-family="Inter, sans-serif" font-size="56" font-weight="700" fill="${colors.headlineColor}">${escapeXml(headlineText)}</text>
    <text x="${W / 2}" y="${cardY + upperH * 0.30}" text-anchor="middle" font-family="Inter, sans-serif" font-size="32" fill="${colors.subtitleColor}">${escapeXml(subtitleText)}</text>
    <rect x="${frameX}" y="${frameY}" width="${frameSide}" height="${frameSide}" rx="26" fill="${colors.qrInteriorBg}" stroke="${colors.qrFrameBorder}" stroke-width="6"/>
    <svg x="${frameX + quietPad}" y="${frameY + quietPad}" width="${qrDrawSize}" height="${qrDrawSize}" viewBox="0 0 ${qrSvgDim} ${qrSvgDim}">${innerBody}</svg>
    ${config.cardShowPhone && formattedPhone ? `<text x="${W / 2}" y="${frameY + frameSide + upperH * (signoffText ? 0.08 : 0.105)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="38" font-weight="600" fill="${colors.phoneTextColor}">${escapeXml(formattedPhone)}</text>` : ""}
    ${signoffText ? `<text x="${W / 2}" y="${frameY + frameSide + upperH * 0.14}" text-anchor="middle" font-family="Inter, sans-serif" font-size="30" font-weight="600" fill="${colors.signoffColor}">${escapeXml(signoffText)}</text>` : ""}
    ${stepsSvg}
  </g>
  <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="36" fill="none" stroke="${colors.phoneCardBorder}" stroke-width="2"/>
</svg>`;
    triggerBlobDownload(
      new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
      `wamark-phone-card-${digitsOnly}.svg`
    );
    return;
  }

  const topPad = H * 0.08;
  const iconH = H * 0.08;
  const headlineH = H * 0.12;
  const subtitleH = H * 0.06;
  const qrZoneH = H * 0.38;
  const phoneZoneH = H * 0.1;
  const bottomBandH = H * 0.16;

  const frameSide = Math.round(W * spec.qrWidthRatio);
  const frameX = Math.round((W - frameSide) / 2);
  const frameY = Math.round(topPad + iconH + headlineH + subtitleH + (qrZoneH - frameSide) / 2);
  const frameRadius = Math.round(W * (28 / 1748));
  const frameBorderPx = Math.max(2, Math.round(W * (6 / 1748)));
  const quietPad = Math.round(frameSide * STANDEE_QR_INTERNAL_QUIET_RATIO);
  const qrDrawSize = frameSide - quietPad * 2;
  const bandY = H - bottomBandH;
  const padSide = W * 0.06;
  const colW = (W - padSide * 2) / 3;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${spec.widthMm}mm" height="${spec.heightMm}mm" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${colors.canvasBg}"/>
  <text x="${W / 2}" y="${topPad + iconH + headlineH * 0.55}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${Math.round(W * 0.052)}" font-weight="700" fill="${colors.headlineColor}">${escapeXml(headlineText)}</text>
  <text x="${W / 2}" y="${topPad + iconH + headlineH + subtitleH * 0.55}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${Math.round(W * 0.025)}" fill="${colors.subtitleColor}">${escapeXml(subtitleText)}</text>
  <rect x="${frameX}" y="${frameY}" width="${frameSide}" height="${frameSide}" rx="${frameRadius}" fill="${colors.qrInteriorBg}" stroke="${colors.qrFrameBorder}" stroke-width="${frameBorderPx}"/>
  <svg x="${frameX + quietPad}" y="${frameY + quietPad}" width="${qrDrawSize}" height="${qrDrawSize}" viewBox="0 0 ${qrSvgDim} ${qrSvgDim}">${innerBody}</svg>
  ${config.cardShowPhone && formattedPhone ? `<text x="${W / 2}" y="${topPad + iconH + headlineH + subtitleH + qrZoneH + phoneZoneH * (signoffText ? 0.42 : 0.56)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="${Math.round(W * 0.028)}" font-weight="600" fill="${colors.phoneTextColor}">${escapeXml(formattedPhone)}</text>` : ""}
  ${signoffText ? `<text x="${W / 2}" y="${topPad + iconH + headlineH + subtitleH + qrZoneH + phoneZoneH * 0.78}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${Math.round(W * 0.022)}" font-weight="500" fill="${colors.signoffColor}">${escapeXml(signoffText)}</text>` : ""}
  <rect x="0" y="${bandY}" width="${W}" height="${bottomBandH}" fill="${colors.bottomBandBg}"/>
  ${colors.bottomBandBorderTop ? `<line x1="0" y1="${bandY}" x2="${W}" y2="${bandY}" stroke="${colors.bottomBandBorderTop}" stroke-width="4"/>` : ""}
  ${
    config.cardShowScanSteps
      ? STANDEE_TRUST_COLUMNS.map((col, idx) => {
          const cx = padSide + colW * idx + colW / 2;
          return `<text x="${cx}" y="${bandY + bottomBandH * 0.52}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${Math.round(W * 0.021)}" font-weight="600" fill="${colors.bottomTitleColor}">${escapeXml(col.title)}</text>
  <text x="${cx}" y="${bandY + bottomBandH * 0.72}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${Math.round(W * 0.0175)}" fill="${colors.bottomSubtitleColor}">${escapeXml(col.subtitle)}</text>`;
        }).join("\n  ")
      : ""
  }
</svg>`;

  triggerBlobDownload(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
    `wamark-${spec.id}-standee-${digitsOnly}.svg`
  );
}
