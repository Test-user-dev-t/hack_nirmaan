/** Let the native dialog leave the top layer before its owner removes it. */
export async function closeDialog(dialog: HTMLDialogElement, onClosed: () => void) {
  if (!dialog.open) return;
  dialog.close();
  // Reading the style starts any CSS exit transitions before inspecting them.
  if (getComputedStyle(dialog).display !== "none") {
    await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
  }
  if (dialog.isConnected) onClosed();
}
