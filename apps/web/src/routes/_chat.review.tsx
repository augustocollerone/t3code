import { createFileRoute } from "@tanstack/react-router";

import { ReviewBoardPage } from "../components/review/ReviewBoardPage";

export const Route = createFileRoute("/_chat/review")({
  component: ReviewBoardPage,
});
