import { useGT } from "gt-react";

import { cn } from "../../lib/utils";
import type { ReviewStatus } from "./reviewQueue";

export function useReviewStatusLabel(): (status: ReviewStatus) => string {
  const gt = useGT();
  const labels: Record<ReviewStatus, string> = {
    approval: gt`Needs approval`,
    input: gt`Asked a question`,
    request: gt`Guest request`,
    failed: gt`Failed`,
    limited: gt`Usage limit`,
    ready: gt`Ready for review`,
  };
  return (status) => labels[status];
}

export function reviewStatusTone(status: ReviewStatus): string {
  if (status === "ready") return "text-success-foreground";
  if (status === "failed" || status === "limited") return "text-destructive-foreground";
  return "text-warning-foreground";
}

/** Square mono tag; the color names the kind of wait, the text carries the meaning. */
export function ReviewStatusTag(props: {
  readonly status: ReviewStatus;
  readonly className?: string;
}) {
  const label = useReviewStatusLabel();
  return (
    <span
      className={cn(
        "shrink-0 border border-current/40 px-1.5 py-px font-mono text-2xs uppercase leading-4 tracking-wide",
        reviewStatusTone(props.status),
        props.className,
      )}
    >
      {label(props.status)}
    </span>
  );
}
