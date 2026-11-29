export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === "undefined") return false;
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return Boolean(
    target.closest(
      'input, textarea, select, button, a[href], [role="combobox"], [role="option"]'
    )
  );
}

export function resolveTabShortcutIndex(
  e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">,
  maxTabs: number
): number | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) {
    return null;
  }
  if (!/^[1-9]$/.test(e.key)) {
    return null;
  }
  const idx = Number(e.key) - 1;
  return idx >= 0 && idx < maxTabs ? idx : null;
}

export function findActiveMediaElement(
  container: ParentNode | null
): HTMLMediaElement | null {
  if (!container) return null;
  const mediaNodes = container.querySelectorAll<HTMLMediaElement>("video, audio");
  for (const el of mediaNodes) {
    if (el.offsetParent !== null) {
      return el;
    }
  }
  return null;
}
