"use client";

import { useEffect, useRef } from "react";
import type QRCodeStyling from "qr-code-styling";
import { QrCode } from "lucide-react";
import type { QrStudioConfig } from "@/lib/history";
import { buildQrStylingOptions } from "@/lib/qr-export";

interface LiveQrPreviewProps {
  data: string;
  formattedPhone: string;
  isLiveNumber: boolean;
  config: QrStudioConfig;
}

export function LiveQrPreview({
  data,
  formattedPhone,
  isLiveNumber,
  config,
}: LiveQrPreviewProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const qrInstanceRef = useRef<QRCodeStyling | null>(null);
  const previousStyleSignatureRef = useRef<string | null>(null);
  const previewSize = config.outputMode === "card" ? 236 : 268;
  const styleSignature = [
    config.dotStyle,
    config.cornerStyle,
    config.quietZone,
    config.fgColor,
    config.bgColor,
    config.centerBadge,
    config.customLogoDataUrl ? config.customLogoDataUrl.length : 0,
    config.outputMode,
    previewSize,
  ].join("|");

  useEffect(() => {
    let cancelled = false;
    const shouldAnimate =
      previousStyleSignatureRef.current !== null &&
      previousStyleSignatureRef.current !== styleSignature;
    previousStyleSignatureRef.current = styleSignature;

    async function syncQr() {
      const { default: QRCodeStylingCtor } = await import("qr-code-styling");
      if (cancelled || !mountRef.current) return;

      const options = buildQrStylingOptions({
        data,
        config,
        size: previewSize,
        drawType: "svg",
      });

      if (!qrInstanceRef.current) {
        const instance = new QRCodeStylingCtor(options);
        qrInstanceRef.current = instance;
        mountRef.current.innerHTML = "";
        instance.append(mountRef.current);
      } else {
        qrInstanceRef.current.update(options);
      }

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (shouldAnimate && !reduceMotion && mountRef.current) {
        mountRef.current.animate(
          [
            { opacity: 0.68, transform: "scale(0.992)" },
            { opacity: 1, transform: "scale(1)" },
          ],
          { duration: 160, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
      }
    }

    void syncQr();

    return () => {
      cancelled = true;
    };
  }, [data, config, previewSize, styleSignature]);

  const isCard = config.outputMode === "card";
  const displayTitle = config.cardTitle.trim() || "WhatsApp Desk";
  const displaySubtitle = config.cardSubtitle.trim() || "Scan to chat on WhatsApp";

  return (
    <div className="wm-stage-grid relative flex w-full flex-col items-center justify-center px-4 py-6 sm:px-8 sm:py-8">
      <div className="mb-4 flex w-full items-center justify-between gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-medium ${
            isLiveNumber
              ? "border-[var(--accent-wa-border)] bg-[var(--accent-wa-soft)] text-[var(--accent-wa)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
          }`}
        >
          <QrCode className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          {isLiveNumber ? "Live E.164 payload" : "Sample preview"}
        </span>

        <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-medium text-[var(--text-secondary)]">
          {isCard ? "A6 counter card" : "Vector SVG"}
        </span>
      </div>

      <div
        className={`wm-card-shadow transition-[transform,opacity] duration-150 ${
          isCard
            ? "w-full max-w-[336px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            : "rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
        }`}
      >
        {isCard && (
          <div className="mb-4 border-b border-[var(--border-hairline)] pb-3.5">
            <div className="mb-2 flex items-center gap-2">
              <span className="h-1.5 w-8 rounded-full bg-[var(--accent-wa)]" aria-hidden="true" />
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                WhatsApp Direct
              </span>
            </div>
            <p className="break-words text-lg font-semibold leading-snug text-[var(--text-primary)]">
              {displayTitle}
            </p>
          </div>
        )}

        <div
          className="mx-auto flex items-center justify-center overflow-hidden rounded-xl"
          style={{
            backgroundColor: config.bgColor,
            width: previewSize + 8,
            height: previewSize + 8,
            padding: 4,
          }}
        >
          <div
            ref={mountRef}
            role="img"
            aria-label={isLiveNumber ? "Live WhatsApp QR code" : "Sample WhatsApp QR code"}
            className="flex items-center justify-center [&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full"
          />
        </div>

        {isCard && (
          <div className="mt-4 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">{displaySubtitle}</p>
            {config.cardShowPhone && (
              <p className="mt-1 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                {formattedPhone}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
