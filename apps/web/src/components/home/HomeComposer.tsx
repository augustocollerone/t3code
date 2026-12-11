import { scopeProjectRef, scopedProjectKey } from "@t3tools/client-runtime/environment";
import { useGT } from "gt-react";
import { ArrowUpIcon } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { readLastUsedProjectKey, useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { isEditableFocused } from "../../lib/editableFocus";
import { useProjects } from "../../state/entities";
import { Kbd } from "../ui/kbd";
import { Select, SelectItem, SelectPopup, SelectTrigger } from "../ui/select";

export function HomeComposer() {
  const gt = useGT();
  const projects = useProjects();
  const openNewThread = useNewThreadHandler();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const opening = useRef(false);
  const [projectKey, setProjectKey] = useState<string | null>(null);
  const [lastUsedProjectKey] = useState(readLastUsedProjectKey);
  const [prompt, setPrompt] = useState("");
  const [failed, setFailed] = useState(false);

  const options = projects
    .filter((project) => project.archivedAt == null)
    .map((project) => {
      const ref = scopeProjectRef(project.environmentId, project.id);
      return { project, ref, key: scopedProjectKey(ref) };
    })
    .sort((a, b) => Date.parse(b.project.updatedAt) - Date.parse(a.project.updatedAt));
  const selected =
    options.find(({ key }) => key === projectKey) ??
    options.find(({ key }) => key === lastUsedProjectKey) ??
    options[0];
  const project = selected?.project.title;
  const placeholder =
    project === undefined ? gt`Start a thread` : gt`Start a thread in ${{ project }}…`;
  const openFailed = gt`Couldn’t start a new thread`;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the Home-only focus shortcut
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.key.toLowerCase() !== "n" ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        isEditableFocused(event.target) ||
        (event.target instanceof Element &&
          event.target.closest('dialog, [role="dialog"], [role="alertdialog"]')) ||
        document.querySelector('dialog:modal, [aria-modal="true"]') ||
        !textarea.current ||
        textarea.current.disabled
      )
        return;
      event.preventDefault();
      textarea.current.focus();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const submitDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || opening.current) return;
    opening.current = true;
    setFailed(false);
    const result = await openNewThread(selected.ref, { prompt }).catch(() => null);
    opening.current = false;
    if (!result) setFailed(true);
  };

  return (
    <form
      className="pointer-events-auto absolute inset-x-3 bottom-3 z-10 mx-auto flex max-w-2xl flex-col rounded-sm border border-hud-rule bg-card focus-within:border-hud-accent"
      onSubmit={submitDraft}
    >
      <textarea
        ref={textarea}
        aria-label={placeholder}
        aria-keyshortcuts="N"
        placeholder={placeholder}
        rows={1}
        disabled={!selected}
        value={prompt}
        className="field-sizing-content max-h-24 w-full resize-none overflow-y-auto px-3 py-2 text-base leading-5 text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
        onChange={(event) => setPrompt(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.blur();
          } else if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            if (!event.repeat) event.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <div className="flex items-center gap-2 border-t border-hud-rule px-2 py-1">
        <div className="min-w-0 flex-1">
          {selected && (
            <Select
              value={selected.key}
              onValueChange={setProjectKey}
              items={options.map(({ key, project }) => ({ value: key, label: project.title }))}
            >
              <SelectTrigger variant="ghost" size="compact" aria-label={gt`Project`}>
                <span className="min-w-0 truncate">{selected.project.title}</span>
              </SelectTrigger>
              <SelectPopup side="top" alignItemWithTrigger={false}>
                {options.map(({ key, project }) => (
                  <SelectItem key={key} value={key}>
                    {project.title}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          )}
        </div>
        {failed && (
          <span role="status" className="text-xs text-muted-foreground">
            {openFailed}
          </span>
        )}
        <Kbd>
          <span className="font-mono">N</span>
        </Kbd>
        <button
          type="submit"
          aria-label={gt`Open draft`}
          disabled={!selected}
          className="grid size-7 shrink-0 place-items-center rounded-sm border border-hud-rule text-hud-accent hover:bg-accent focus-visible:outline focus-visible:outline-hud-accent disabled:text-muted-foreground"
        >
          <ArrowUpIcon aria-hidden className="size-4" />
        </button>
      </div>
    </form>
  );
}
