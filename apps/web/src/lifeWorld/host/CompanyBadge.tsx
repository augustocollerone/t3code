import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { useGT } from "gt-react";
import type { Company } from "../model";

const marks = {
  anthropic: { code: "AN", name: "Anthropic", color: "text-warning-foreground" },
  openai: { code: "OA", name: "OpenAI", color: "text-success-foreground" },
  xai: { code: "xAI", name: "xAI", color: "text-guest-foreground" },
  google: { code: "GGL", name: "Google", color: "text-info-foreground" },
  unknown: { code: "?", name: null, color: "text-muted-foreground" },
};

export function CompanyBadge({ company }: { company: Company }) {
  const gt = useGT();
  const mark = marks[company];
  const label = mark.name ?? gt`Unknown model provider`;
  return (
    <SharedTooltipTrigger
      label={label}
      render={
        <span
          aria-label={label}
          className={`shrink-0 border border-current/40 px-1.5 font-mono text-xs font-bold tracking-wide 2xl:text-base ${mark.color}`}
        >
          {mark.code}
        </span>
      }
    />
  );
}
