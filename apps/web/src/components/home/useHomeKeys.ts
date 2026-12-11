import { useEffect, useEffectEvent } from "react";

import { isEditableFocused } from "../../lib/editableFocus";

const ACTION_KEY = /^(Enter|[rRsSzZoO1-9])$/;
const OWN_KEYS_SURFACE =
  '[role="dialog"], [aria-modal="true"], [role="menu"], [role="listbox"], [role="combobox"], [data-slot$="popup"]';

/**
 * Page-wide keys for Home while `enabled`. Typing, dialogs, menus and modifier chords keep their
 * keys, and a held action key acts once.
 */
export function useHomeKeys(enabled: boolean, onKey: (event: KeyboardEvent) => void) {
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isEditableFocused(event.target)) return;
    if (event.target instanceof Element && event.target.closest(OWN_KEYS_SURFACE)) return;
    if (event.repeat && ACTION_KEY.test(event.key)) {
      event.preventDefault();
      return;
    }
    onKey(event);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes the window keydown listener that drives Home from the keyboard
  useEffect(() => {
    if (!enabled) return;
    const listener = (event: KeyboardEvent) => handle(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [enabled]);
}
