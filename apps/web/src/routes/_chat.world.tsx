import { createFileRoute } from "@tanstack/react-router";
import { WorldPage, type WorldSearch } from "../lifeWorld/host/WorldPage";

function text(value: unknown) {
  return typeof value === "string" && value.length > 0 && value.length <= 512 ? value : undefined;
}

export const Route = createFileRoute("/_chat/world")({
  validateSearch: (search): WorldSearch => {
    const count =
      typeof search.demo === "string" && /^\d+$/.test(search.demo)
        ? Number(search.demo)
        : search.demo;
    const initiative = text(search.initiative);
    const agent = text(search.agent);
    return {
      ...(typeof count === "number" && Number.isSafeInteger(count) && count >= 0
        ? { demo: Math.min(count, 1000) }
        : {}),
      ...(search.view === "initiatives" ? { view: "initiatives" as const } : {}),
      ...(initiative ? { initiative } : {}),
      ...(agent ? { agent } : {}),
    };
  },
  component: WorldRoute,
});

function WorldRoute() {
  return <WorldPage search={Route.useSearch()} />;
}
