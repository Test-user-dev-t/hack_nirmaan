import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { SYSTEM_THEME_QUERY, THEME_STORAGE_KEY, themeScript } from "./theme";

function runBootstrap(preference: string | null, systemDark: boolean, storageBlocked = false) {
  const classList = { toggle: vi.fn() };
  const root = { classList, dataset: {} };
  const getItem = vi.fn(() => {
    if (storageBlocked) throw new Error("Storage is blocked");
    return preference;
  });
  const matchMedia = vi.fn(() => ({ matches: systemDark }));

  runInNewContext(themeScript, { document: { documentElement: root }, localStorage: { getItem }, matchMedia });

  expect(getItem).toHaveBeenCalledWith(THEME_STORAGE_KEY);
  return { root, matchMedia };
}

describe("theme before hydration", () => {
  it.each([
    [null, true, "system", true],
    [null, false, "system", false],
    ["light", true, "light", false],
    ["dark", false, "dark", true],
    ["system", true, "system", true],
    ["invalid", false, "system", false],
  ])("uses preference %s on a system with dark mode %s", (stored, systemDark, theme, dark) => {
    const { root, matchMedia } = runBootstrap(stored, systemDark);

    expect(root.dataset).toEqual({ theme });
    expect(root.classList.toggle).toHaveBeenCalledWith("dark", dark);
    if (theme === "system") expect(matchMedia).toHaveBeenCalledWith(SYSTEM_THEME_QUERY);
    else expect(matchMedia).not.toHaveBeenCalled();
  });

  it("follows the system when storage is blocked", () => {
    const { root } = runBootstrap(null, true, true);
    expect(root.dataset).toEqual({ theme: "system" });
    expect(root.classList.toggle).toHaveBeenCalledWith("dark", true);
  });
});
