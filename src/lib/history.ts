import type { CountryCode } from "libphonenumber-js";

export type QrDotStyle = "square" | "rounded" | "dots";
export type QrCornerStyle = "square" | "extra-rounded" | "dot";
export type CenterBadgeMode = "none" | "whatsapp" | "logo";
export type StudioOutputMode = "raw" | "card";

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
  cardTitle: string;
  cardSubtitle: string;
  cardShowPhone: boolean;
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
    return parsed.filter(isValidPreset);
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

  // Avoid storing oversized custom logo data URLs in localStorage if they exceed ~180KB.
  const safeLogo =
    input.config.customLogoDataUrl && input.config.customLogoDataUrl.length > 180_000
      ? null
      : input.config.customLogoDataUrl;

  const entry: QrPreset = {
    ...input,
    id,
    createdAt: new Date().toISOString(),
    config: {
      ...input.config,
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
