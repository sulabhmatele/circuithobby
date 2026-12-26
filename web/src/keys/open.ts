// Opens the sheet of the Connect AI button (KeyButton.tsx) from anywhere on the page.

let open: (() => void) | undefined;
export const openKeys = (): void => open?.();
// The button says how, for as long as it is there.
export function onOpenKeys(how: () => void): () => void {
  open = how;
  return () => {
    if (open === how) open = undefined;
  };
}
