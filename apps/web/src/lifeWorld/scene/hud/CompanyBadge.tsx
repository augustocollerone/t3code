import { useGT } from "gt-react";
import type { CSSProperties } from "react";
import type { Company } from "../../model";
import { COMPANY_STYLE } from "../status";

const COMPANY_NAMES = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  xai: "xAI",
  google: "Google",
  unknown: null,
} as const;

export function CompanyBadge({ company, named = false }: { company: Company; named?: boolean }) {
  const gt = useGT();
  const label = COMPANY_NAMES[company] ?? gt`Unknown model provider`;
  const { mark, color, ink } = COMPANY_STYLE[company];
  return (
    <span data-lw="company-badge">
      <span
        data-lw="company-mark"
        role={named ? undefined : "img"}
        aria-hidden={named || undefined}
        aria-label={named ? undefined : label}
        style={{ "--lw-co": color, "--lw-co-ink": ink } as CSSProperties}
      >
        {mark}
      </span>
      {named && <span data-lw="secondary">{label}</span>}
    </span>
  );
}
