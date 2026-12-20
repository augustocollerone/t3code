import { createFileRoute } from "@tanstack/react-router";
import { WorldPage } from "../lifeWorld/host/WorldPage";

export const Route = createFileRoute("/_chat/world")({
  validateSearch: (search): { demo?: number } => {
    const count =
      typeof search.demo === "string" && /^\d+$/.test(search.demo)
        ? Number(search.demo)
        : search.demo;
    return typeof count === "number" && Number.isSafeInteger(count) && count >= 0
      ? { demo: Math.min(count, 1000) }
      : {};
  },
  component: WorldRoute,
});

function WorldRoute() {
  const { demo } = Route.useSearch();
  return <WorldPage demo={demo} />;
}
