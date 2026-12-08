export interface QrColorSwatch {
  id: string;
  label: string;
  shortLabel: string;
  fg: string;
  bg: string;
}

export interface ContrastEvaluation {
  ratio: number;
  ratioLabel: string;
  fgLuminance: number;
  bgLuminance: number;
  isContrastOk: boolean;
  isInverted: boolean;
  status: "scan-safe" | "low-contrast" | "inverted";
  headline: string;
  detail: string;
  suggestedFg: string;
  suggestedBg: string;
}

export const CURATED_SWATCHES: QrColorSwatch[] = [
  { id: "ink-paper", label: "Ink on White", shortLabel: "Ink", fg: "#0F1412", bg: "#FFFFFF" },
  { id: "wa-forest", label: "Signal Forest", shortLabel: "Forest", fg: "#14532D", bg: "#FFFFFF" },
  { id: "slate-chalk", label: "Technical Slate", shortLabel: "Slate", fg: "#1E293B", bg: "#F8FAFC" },
  { id: "cobalt-paper", label: "Blueprint Navy", shortLabel: "Navy", fg: "#1E3A8A", bg: "#FFFFFF" },
  { id: "espresso-warm", label: "Carbon Warm", shortLabel: "Warm", fg: "#292524", bg: "#FAF9F6" },
];

export const WCAG_MIN_CONTRAST = 4.5;

/**
 * Normalizes 3-digit or 6-digit hex codes to uppercase #RRGGBB.
 */
export function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split("")
      .map((ch) => ch + ch)
      .join("");
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHex(hex) ?? "#0F1412";
  const value = parseInt(norm.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

/**
 * Computes WCAG 2.1 relative luminance in [0, 1].
 */
export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors in [1, 21].
 */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Produces a high-contrast, dark-on-light pair preserving the user's hue direction when possible.
 */
export function computeSafeContrastPair(fgHex: string, bgHex: string): { fg: string; bg: string } {
  const fgNorm = normalizeHex(fgHex) ?? "#0F1412";
  const bgNorm = normalizeHex(bgHex) ?? "#FFFFFF";

  const fgLum = getRelativeLuminance(fgNorm);
  const bgLum = getRelativeLuminance(bgNorm);

  let targetFg = fgNorm;
  let targetBg = bgNorm;

  // If inverted (fg lighter than or equal to bg), swap if swapping gives a dark-on-light pair,
  // otherwise anchor background to pure white.
  if (fgLum >= bgLum) {
    if (bgLum < 0.35 && fgLum > 0.65) {
      targetFg = bgNorm;
      targetBg = fgNorm;
    } else {
      targetBg = "#FFFFFF";
      if (getRelativeLuminance(targetFg) > 0.35) {
        targetFg = "#0F1412";
      }
    }
  }

  // Ensure background is bright enough for printed QR codes (>= 0.65 luminance) if contrast fails.
  if (getContrastRatio(targetFg, targetBg) < WCAG_MIN_CONTRAST && getRelativeLuminance(targetBg) < 0.65) {
    targetBg = "#FFFFFF";
  }

  // Iteratively darken foreground toward #0F1412 until contrast clears a comfortable margin above 4.5:1.
  if (getContrastRatio(targetFg, targetBg) < WCAG_MIN_CONTRAST) {
    const [r, g, b] = hexToRgb(targetFg);
    for (let step = 1; step <= 20; step++) {
      const factor = 1 - step / 20;
      const candidate = rgbToHex(r * factor, g * factor, b * factor);
      if (getContrastRatio(candidate, targetBg) >= 6.5) {
        targetFg = candidate;
        break;
      }
    }
    if (getContrastRatio(targetFg, targetBg) < WCAG_MIN_CONTRAST) {
      targetFg = "#0F1412";
      targetBg = "#FFFFFF";
    }
  }

  return { fg: targetFg, bg: targetBg };
}

/**
 * Evaluates QR foreground/background colors for reliable camera scanning.
 */
export function evaluateQrContrast(fgHex: string, bgHex: string): ContrastEvaluation {
  const fg = normalizeHex(fgHex) ?? "#0F1412";
  const bg = normalizeHex(bgHex) ?? "#FFFFFF";

  const fgLuminance = getRelativeLuminance(fg);
  const bgLuminance = getRelativeLuminance(bg);
  const ratio = getContrastRatio(fg, bg);
  const ratioLabel = `${ratio.toFixed(1)}:1`;

  const isInverted = fgLuminance >= bgLuminance;
  const isContrastOk = ratio >= WCAG_MIN_CONTRAST;
  const fix = computeSafeContrastPair(fg, bg);

  if (isInverted) {
    return {
      ratio,
      ratioLabel,
      fgLuminance,
      bgLuminance,
      isContrastOk,
      isInverted: true,
      status: "inverted",
      headline: "Inverted polarity detected",
      detail: `Foreground (${ratioLabel}) is lighter than background. Many older POS and mobile cameras fail on light-on-dark QR codes.`,
      suggestedFg: fix.fg,
      suggestedBg: fix.bg,
    };
  }

  if (!isContrastOk) {
    return {
      ratio,
      ratioLabel,
      fgLuminance,
      bgLuminance,
      isContrastOk: false,
      isInverted: false,
      status: "low-contrast",
      headline: `Low contrast (${ratioLabel})`,
      detail: "Minimum 4.5:1 luminance contrast is required for reliable camera scanning in dim or glossy print conditions.",
      suggestedFg: fix.fg,
      suggestedBg: fix.bg,
    };
  }

  return {
    ratio,
    ratioLabel,
    fgLuminance,
    bgLuminance,
    isContrastOk: true,
    isInverted: false,
    status: "scan-safe",
    headline: `Scan-Safe (${ratioLabel})`,
    detail: "Dark modules on bright quiet zone exceed the 4.5:1 scan threshold.",
    suggestedFg: fg,
    suggestedBg: bg,
  };
}
