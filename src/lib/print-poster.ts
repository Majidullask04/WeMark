import type { PrintSizePreset, QrStudioConfig } from "./history";

export interface PrintSizeSpec {
  id: PrintSizePreset;
  code: string;
  label: string;
  useCase: string;
  widthMm: number;
  heightMm: number;
  pxWidth: number;
  pxHeight: number;
  qrWidthRatio: number; // Exact fraction of total canvas width (0.48 on A5/A4/A6, 0.54 on 9:16 phone)
  dpiLabel: string;
  dimensionLabel: string;
  scanDistance: string;
}

export const PRINT_SIZE_SPECS: Record<PrintSizePreset, PrintSizeSpec> = {
  a5: {
    id: "a5",
    code: "A5",
    label: "Counter Standee (A5)",
    useCase: "Clear acrylic counter stands",
    widthMm: 148,
    heightMm: 210,
    pxWidth: 1748,
    pxHeight: 2480,
    qrWidthRatio: 0.48,
    dpiLabel: "300 DPI",
    dimensionLabel: "148 x 210 mm",
    scanDistance: "Up to 1.2 m",
  },
  phone: {
    id: "phone",
    code: "9:16",
    label: "Phone Screen Card (9:16)",
    useCase: "UPI-style full-screen phone scan",
    widthMm: 90,
    heightMm: 160,
    pxWidth: 1080,
    pxHeight: 1920,
    qrWidthRatio: 0.54,
    dpiLabel: "1080x1920",
    dimensionLabel: "9:16 Gallery",
    scanDistance: "Up to 0.7 m",
  },
  a4: {
    id: "a4",
    code: "A4",
    label: "Shopfront Poster (A4)",
    useCase: "Entrance glass doors and walls",
    widthMm: 210,
    heightMm: 297,
    pxWidth: 2480,
    pxHeight: 3508,
    qrWidthRatio: 0.48,
    dpiLabel: "300 DPI",
    dimensionLabel: "210 x 297 mm",
    scanDistance: "Up to 1.8 m",
  },
  a6: {
    id: "a6",
    code: "A6",
    label: "Compact Billing Card (A6)",
    useCase: "Cash counters and takeaway bags",
    widthMm: 105,
    heightMm: 148,
    pxWidth: 1240,
    pxHeight: 1748,
    qrWidthRatio: 0.48,
    dpiLabel: "300 DPI",
    dimensionLabel: "105 x 148 mm",
    scanDistance: "Up to 0.8 m",
  },
};

export const PRINT_SIZE_LIST: PrintSizeSpec[] = [
  PRINT_SIZE_SPECS.a5,
  PRINT_SIZE_SPECS.phone,
  PRINT_SIZE_SPECS.a4,
  PRINT_SIZE_SPECS.a6,
];

export const RAW_QR_EXPORT_PX = 1024;
export const RAW_QR_QUIET_ZONE_RATIO = 0.14;
export const STANDEE_QR_INTERNAL_QUIET_RATIO = 0.1;

export const STANDEE_TRUST_COLUMNS = [
  {
    id: "shield",
    title: "Direct WhatsApp",
    subtitle: "No saving number",
  },
  {
    id: "chat",
    title: "Fast response",
    subtitle: "Orders & support",
  },
  {
    id: "scan",
    title: "Point & scan",
    subtitle: "Works on any phone",
  },
] as const;

export interface ResolvedStandeeColors {
  canvasBg: string;
  phoneBackdrop: string;
  phoneCardBg: string;
  phoneCardBorder: string;
  topIconColor: string;
  headlineColor: string;
  subtitleColor: string;
  qrFrameBorder: string;
  qrInteriorBg: string;
  qrModulesFg: string;
  phoneTextColor: string;
  signoffColor: string;
  bottomBandBg: string;
  bottomBandBorderTop: string | null;
  bottomIconColor: string;
  bottomTitleColor: string;
  bottomSubtitleColor: string;
  cropMarkColor: string;
  monochromeBadge: boolean;
}

export function resolveStandeeColors(
  config: Pick<QrStudioConfig, "printTheme">
): ResolvedStandeeColors {
  if (config.printTheme === "bw-laser") {
    return {
      canvasBg: "#FFFFFF",
      phoneBackdrop: "#F2F4F2",
      phoneCardBg: "#FFFFFF",
      phoneCardBorder: "#0F1412",
      topIconColor: "#0F1412",
      headlineColor: "#0F1412",
      subtitleColor: "#272D2A",
      qrFrameBorder: "#0F1412",
      qrInteriorBg: "#FFFFFF",
      qrModulesFg: "#0F1412",
      phoneTextColor: "#0F1412",
      signoffColor: "#272D2A",
      bottomBandBg: "#FFFFFF",
      bottomBandBorderTop: "#0F1412",
      bottomIconColor: "#0F1412",
      bottomTitleColor: "#0F1412",
      bottomSubtitleColor: "#272D2A",
      cropMarkColor: "#94A3B8",
      monochromeBadge: true,
    };
  }

  if (config.printTheme === "whatsapp-signal") {
    return {
      canvasBg: "#FFFFFF",
      phoneBackdrop: "#F2F4F2",
      phoneCardBg: "#FFFFFF",
      phoneCardBorder: "#DCE1DD",
      topIconColor: "#15803D",
      headlineColor: "#141917",
      subtitleColor: "#4B5550",
      qrFrameBorder: "#15803D",
      qrInteriorBg: "#FFFFFF",
      qrModulesFg: "#0F1412",
      phoneTextColor: "#141917",
      signoffColor: "#4B5550",
      bottomBandBg: "#ECFDF3",
      bottomBandBorderTop: null,
      bottomIconColor: "#15803D",
      bottomTitleColor: "#141917",
      bottomSubtitleColor: "#4B5550",
      cropMarkColor: "#94A3B8",
      monochromeBadge: false,
    };
  }

  // Default: Editorial Sage
  return {
    canvasBg: "#FAF9F6",
    phoneBackdrop: "#F2F4F2",
    phoneCardBg: "#FAF9F6",
    phoneCardBorder: "#DCE5DC",
    topIconColor: "#1A1D1B",
    headlineColor: "#141917",
    subtitleColor: "#4B5550",
    qrFrameBorder: "#9CAF9E",
    qrInteriorBg: "#FFFFFF",
    qrModulesFg: "#141917",
    phoneTextColor: "#141917",
    signoffColor: "#4B5550",
    bottomBandBg: "#DCE5DC",
    bottomBandBorderTop: null,
    bottomIconColor: "#1A1D1B",
    bottomTitleColor: "#141917",
    bottomSubtitleColor: "#4B5550",
    cropMarkColor: "#94A3B8",
    monochromeBadge: false,
  };
}

export function resolveEffectivePrintConfig(config: QrStudioConfig): QrStudioConfig {
  if (config.outputMode !== "card") return config;
  const resolved = resolveStandeeColors(config);
  return {
    ...config,
    fgColor: resolved.qrModulesFg,
    bgColor: resolved.qrInteriorBg,
  };
}

export function getPrintSpec(preset: PrintSizePreset): PrintSizeSpec {
  return PRINT_SIZE_SPECS[preset] ?? PRINT_SIZE_SPECS.a5;
}

export function getRecommendedScanDistance(config: QrStudioConfig): string {
  if (config.outputMode === "raw") return "Up to 1.0 m";
  return getPrintSpec(config.printSize).scanDistance;
}

export function getStageDimensionBadge(config: QrStudioConfig): {
  code: string;
  dimensionsMm: string;
  dpiLabel: string;
} {
  if (config.outputMode === "raw") {
    return {
      code: "Raw QR",
      dimensionsMm: "14% quiet zone",
      dpiLabel: "1024 x 1024 px",
    };
  }
  const spec = getPrintSpec(config.printSize);
  return {
    code: spec.code,
    dimensionsMm: spec.dimensionLabel,
    dpiLabel: spec.dpiLabel,
  };
}
