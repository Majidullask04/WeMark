"use client";

import { useEffect, useRef, useState } from "react";
import type { QrPreset } from "@/lib/history";
import { buildQrStylingOptions } from "@/lib/qr-export";

interface PresetQrThumbnailProps {
  preset: QrPreset;
}

export function PresetQrThumbnail({ preset }: PresetQrThumbnailProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function renderThumbnail() {
      try {
        const { default: QRCodeStylingCtor } = await import("qr-code-styling");
        if (cancelled || !mountRef.current) return;

        const instance = new QRCodeStylingCtor(
          buildQrStylingOptions({
            data: preset.waUrl,
            config: preset.config,
            size: 320,
            drawType: "svg",
          })
        );

        mountRef.current.innerHTML = "";
        instance.append(mountRef.current);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }

    void renderThumbnail();

    return () => {
      cancelled = true;
      if (mountRef.current) mountRef.current.innerHTML = "";
    };
  }, [preset]);

  return (
    <div
      role="img"
      aria-label={`QR thumbnail for ${preset.displayName}`}
      className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--border-hairline)] p-0.5"
      style={{ backgroundColor: preset.config.bgColor }}
    >
      {failed ? (
        <span
          className="h-4 w-4 rounded-xs"
          style={{ backgroundColor: preset.config.fgColor }}
          aria-hidden="true"
        />
      ) : (
        <div
          ref={mountRef}
          className="h-full w-full [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
