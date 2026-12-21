import "../../index.css";
import { createRoot } from "react-dom/client";
import type { RoomOccupant } from "../brief/types";
import BriefingRoom from "../scene/BriefingRoom";
import { STATUSES } from "../scene/status";

const params = new URLSearchParams(location.search);
const width = Number(params.get("w") ?? 760);
const height = Number(params.get("h") ?? 300);
const count = Number(params.get("n") ?? 1);
const status = STATUSES.find((value) => value === params.get("status"));
const root = document.getElementById("room-check")!;
if (params.get("reduced") === "1") {
  const match = window.matchMedia.bind(window);
  window.matchMedia = (query) => match(query.includes("prefers-reduced-motion") ? "all" : query);
}
const occupants: RoomOccupant[] = (["openai", "anthropic", "google"] as const)
  .slice(0, count)
  .map((company, i) => ({
    key: company,
    company,
    status: status ?? STATUSES[i]!,
  }));
createRoot(root).render(
  <div style={{ width, height }}>
    <BriefingRoom
      occupants={occupants}
      activeKey={count === 1 ? occupants[0]!.key : null}
      onPick={(key) => {
        root.dataset.picked = key;
      }}
    />
  </div>,
);
