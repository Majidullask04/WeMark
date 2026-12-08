import type { CountryCode } from "libphonenumber-js";

export type QrDotStyle = "square" | "rounded" | "dots";
export type QrCornerStyle = "square" | "extra-rounded" | "dot";
export type CenterBadgeMode = "none" | "whatsapp" | "logo";
export type StudioOutputMode = "raw" | "card";
export type PrintSizePreset = "a5" | "phone" | "a4" | "a6";
export type PrintTheme = "editorial-sage" | "whatsapp-signal" | "bw-laser";

export interface QrStudioConfig {
  country: CountryCode;
  rawPhone: string;
  message: string;
  dotStyle: QrDotStyle;
  cornerStyle: QrCornerStyle;
  quietZone: number;
  fgColor: string;
  bgColor: string;
  centerBadge: CenterBadgeMode;
  customLogoDataUrl: string | null;
  outputMode: StudioOutputMode;
  printSize: PrintSizePreset;
  printTheme: PrintTheme;
  cardTitle: string;
  cardSubtitle: string;
  cardServiceLine: string;
  cardShowPhone: boolean;
  cardShowScanSteps: boolean;
  cardIncludeCropMarks: boolean;
}

export interface QrPreset {
  id: string;
  createdAt: string;
  e164: string;
  formattedPhone: string;
  waUrl: string;
  displayName: string;
  eccLevel: "M" | "H";
  config: QrStudioConfig;
}

const STORAGE_KEY = "wamark:history:v1";
const MAX_HISTORY_ITEMS = 30;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const DOT_STYLES = new Set(["square", "rounded", "dots"]);
const CORNER_STYLES = new Set(["square", "extra-rounded", "dot"]);
const BADGE_MODES = new Set(["none", "whatsapp", "logo"]);
const OUTPUT_MODES = new Set(["raw", "card"]);
const PRINT_SIZES = new Set<PrintSizePreset>(["a5", "phone", "a4", "a6"]);
const PRINT_THEMES = new Set<PrintTheme>(["editorial-sage", "whatsapp-signal", "bw-laser"]);

function coercePrintSize(rawSize: unknown): PrintSizePreset {
  if (PRINT_SIZES.has(rawSize as PrintSizePreset)) return rawSize as PrintSizePreset;
  return "a5";
}

function coercePrintTheme(rawTheme: unknown): PrintTheme {
  if (rawTheme === "bold-signal") return "whatsapp-signal";
  if (PRINT_THEMES.has(rawTheme as PrintTheme)) return rawTheme as PrintTheme;
  return "editorial-sage";
}

export function normalizeStudioConfig(raw: Partial<QrStudioConfig>): QrStudioConfig {
  return {
    country: (raw.country ?? "IN") as CountryCode,
    rawPhone: typeof raw.rawPhone === "string" ? raw.rawPhone : "",
    message: typeof raw.message === "string" ? raw.message : "",
    dotStyle: DOT_STYLES.has(String(raw.dotStyle)) ? (raw.dotStyle as QrDotStyle) : "square",
    cornerStyle: CORNER_STYLES.has(String(raw.cornerStyle))
      ? (raw.cornerStyle as QrCornerStyle)
      : "square",
    quietZone: typeof raw.quietZone === "number" ? raw.quietZone : 18,
    fgColor: typeof raw.fgColor === "string" ? raw.fgColor : "#0F1412",
    bgColor: typeof raw.bgColor === "string" ? raw.bgColor : "#FFFFFF",
    centerBadge: BADGE_MODES.has(String(raw.centerBadge))
      ? (raw.centerBadge as CenterBadgeMode)
      : "none",
    customLogoDataUrl: typeof raw.customLogoDataUrl === "string" ? raw.customLogoDataUrl : null,
    outputMode: OUTPUT_MODES.has(String(raw.outputMode))
      ? (raw.outputMode as StudioOutputMode)
      : "card",
    printSize: coercePrintSize(raw.printSize),
    printTheme: coercePrintTheme(raw.printTheme),
    cardTitle: typeof raw.cardTitle === "string" ? raw.cardTitle : "Chat with us on WhatsApp",
    cardSubtitle:
      typeof raw.cardSubtitle === "string"
        ? raw.cardSubtitle
        : "Scan the QR code to message us directly.",
    cardServiceLine:
      typeof raw.cardServiceLine === "string" ? raw.cardServiceLine : "MR. ELECTRICAL WORKS",
    cardShowPhone: typeof raw.cardShowPhone === "boolean" ? raw.cardShowPhone : true,
    cardShowScanSteps: typeof raw.cardShowScanSteps === "boolean" ? raw.cardShowScanSteps : true,
    cardIncludeCropMarks:
      typeof raw.cardIncludeCropMarks === "boolean" ? raw.cardIncludeCropMarks : false,
  };
}

function isValidPreset(item: unknown): item is QrPreset {
  if (!isRecord(item) || !isRecord(item.config)) return false;
  const config = item.config;

  return (
    typeof item.id === "string" &&
    typeof item.createdAt === "string" &&
    typeof item.e164 === "string" &&
    typeof item.formattedPhone === "string" &&
    typeof item.waUrl === "string" &&
    typeof item.displayName === "string" &&
    (item.eccLevel === "M" || item.eccLevel === "H") &&
    typeof config.country === "string" &&
    typeof config.rawPhone === "string" &&
    typeof config.message === "string" &&
    DOT_STYLES.has(String(config.dotStyle)) &&
    CORNER_STYLES.has(String(config.cornerStyle)) &&
    typeof config.quietZone === "number" &&
    typeof config.fgColor === "string" &&
    typeof config.bgColor === "string" &&
    BADGE_MODES.has(String(config.centerBadge)) &&
    (config.customLogoDataUrl === null || typeof config.customLogoDataUrl === "string") &&
    OUTPUT_MODES.has(String(config.outputMode)) &&
    typeof config.cardTitle === "string" &&
    typeof config.cardSubtitle === "string" &&
    typeof config.cardShowPhone === "boolean"
  );
}

export function loadHistory(): QrPreset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidPreset).map((preset) => ({
      ...preset,
      config: normalizeStudioConfig(preset.config),
    }));
  } catch {
    return [];
  }
}

function persistHistory(items: QrPreset[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function savePresetToHistory(
  input: Omit<QrPreset, "id" | "createdAt">
): { items: QrPreset[]; saved: QrPreset; storageOk: boolean } {
  const existing = loadHistory();
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const safeLogo =
    input.config.customLogoDataUrl && input.config.customLogoDataUrl.length > 180_000
      ? null
      : input.config.customLogoDataUrl;

  const entry: QrPreset = {
    ...input,
    id,
    createdAt: new Date().toISOString(),
    config: {
      ...normalizeStudioConfig(input.config),
      customLogoDataUrl: safeLogo,
    },
  };

  const next = [entry, ...existing].slice(0, MAX_HISTORY_ITEMS);
  const storageOk = persistHistory(next);
  return { items: next, saved: entry, storageOk };
}

export function deletePresetFromHistory(id: string): QrPreset[] {
  const existing = loadHistory();
  const next = existing.filter((item) => item.id !== id);
  persistHistory(next);
  return next;
}

export function formatPresetTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat("en", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch {
    return iso;
  }
}
