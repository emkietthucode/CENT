"use client";

import { findKpopAgencyPreset } from "@/components/music-agencies";

interface MusicAgencyLogoProps {
  agency: string;
  compact?: boolean;
}

/**
 * Renders a KPOP agency logo using Option 2 (uniform monochrome white on dark mode):
 * - Official SVG logos in public/agencies/*.svg use `brightness-0 invert` for crisp dark-mode consistency.
 * - Agencies without an SVG file render as a clean monochrome wordmark in the exact same container.
 */
export function MusicAgencyLogo({ agency, compact = false }: MusicAgencyLogoProps) {
  const preset = findKpopAgencyPreset(agency);
  const label = preset?.shortLabel ?? agency.trim();
  const boxClass = compact ? "h-7 w-24 px-2" : "h-8 w-28 px-2.5";

  return (
    <span
      title={preset?.name ?? agency}
      className={`inline-flex ${boxClass} items-center justify-center rounded-lg border border-border/70 bg-background/60 transition-colors hover:border-primary/50`}
    >
      {preset?.logoPath ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={preset.logoPath}
          alt={preset.name}
          className={`${preset.logoHeightClass ?? "h-4"} max-w-full object-contain brightness-0 invert opacity-85 hover:opacity-100 transition-opacity`}
        />
      ) : (
        <span className="truncate text-[10px] font-black uppercase tracking-[0.12em] text-white/85">
          {label}
        </span>
      )}
    </span>
  );
}
