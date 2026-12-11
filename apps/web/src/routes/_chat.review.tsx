import { createFileRoute } from "@tanstack/react-router";

import { ReviewBoardPage } from "../components/review/ReviewBoardPage";

export const Route = createFileRoute("/_chat/review")({
  validateSearch: (search: Record<string, unknown>): { readonly thread?: string } =>
    typeof search.thread === "string" ? { thread: search.thread } : {},
  component: ReviewBoardPage,
});
