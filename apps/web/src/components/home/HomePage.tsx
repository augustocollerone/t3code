import { SidebarInset } from "../ui/sidebar";
import { ActiveSpaces } from "./ActiveSpaces";
import { HomeComposer } from "./HomeComposer";

export function HomePage() {
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <ActiveSpaces />
      <HomeComposer />
    </SidebarInset>
  );
}
