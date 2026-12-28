import { getBrowserApi } from "../shared/browser-api.js";
import { validateSnapshot, type BrowserSnapshot, type WindowSnapshot } from "../shared/protocol.js";

function getReplicableWindows(snapshot: BrowserSnapshot): WindowSnapshot[] {
  return snapshot.windows.filter((window) => window.tabs.length > 0);
}

function getFocusedWindowIndex(windows: WindowSnapshot[]): number {
  const focusedIndex = windows.findIndex((window) => window.focused);
  return focusedIndex >= 0 ? focusedIndex : 0;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Replace every normal, non-private destination window with a staged copy of
 * the Chrome snapshot. Existing tabs are not removed until every new tab has
 * been created successfully.
 */
export async function replaceWithSnapshot(
  untrustedSnapshot: unknown,
  api: typeof chrome = getBrowserApi()
): Promise<{ windowsCreated: number; tabsCreated: number; oldWindowsRemoved: number }> {
  const snapshot = validateSnapshot(untrustedSnapshot);
  const sourceWindows = getReplicableWindows(snapshot);
  if (sourceWindows.length === 0) {
    throw new Error("Chrome snapshot contains no non-empty windows.");
  }

  const existingWindows = await api.windows.getAll({
    populate: true,
    windowTypes: ["normal"]
  });
  const oldWindowIds = existingWindows
    .filter((window) => window.id !== undefined && !window.incognito)
    .map((window) => window.id as number);

  const createdWindowIds: number[] = [];
  const destinationTabIds: number[][] = [];

  try {
    for (const sourceWindow of sourceWindows) {
      const newWindow = await api.windows.create({
        type: "normal",
        focused: false
      });
      if (newWindow.id === undefined) {
        throw new Error("Browser did not return an ID for a newly created window.");
      }

      const newWindowId = newWindow.id;
      createdWindowIds.push(newWindowId);

      const initialTabs = await api.tabs.query({ windowId: newWindowId });
      const initialTab = initialTabs[0];
      if (initialTab?.id === undefined) {
        throw new Error("New destination window did not contain its initial tab.");
      }

      const sourceTabs = [...sourceWindow.tabs].sort((left, right) => left.index - right.index);
      const firstSourceTab = sourceTabs[0];
      await api.tabs.update(initialTab.id, {
        url: firstSourceTab.url,
        pinned: firstSourceTab.pinned
      });

      const newTabIds = [initialTab.id];
      for (let index = 1; index < sourceTabs.length; index += 1) {
        const sourceTab = sourceTabs[index];
        const createdTab = await api.tabs.create({
          windowId: newWindowId,
          index,
          url: sourceTab.url,
          pinned: sourceTab.pinned,
          active: false
        });
        if (createdTab.id === undefined) {
          throw new Error("Browser did not return an ID for a newly created tab.");
        }
        newTabIds.push(createdTab.id);
      }

      const sourceActiveIndex = sourceTabs.findIndex((tab) => tab.active);
      const activeIndex = sourceActiveIndex >= 0 ? sourceActiveIndex : 0;
      await api.tabs.update(newTabIds[activeIndex], { active: true });
      destinationTabIds.push(newTabIds);
    }

    const focusedIndex = getFocusedWindowIndex(sourceWindows);
    await api.windows.update(createdWindowIds[focusedIndex], { focused: true });
  } catch (error) {
    // Roll back only the new staged windows. The original browsing session is
    // deliberately untouched when staging fails.
    await Promise.allSettled(
      createdWindowIds.map((windowId) => api.windows.remove(windowId))
    );
    throw new Error(
      "Could not stage the Chrome snapshot; old tabs were preserved. " + errorMessage(error)
    );
  }

  // All target tabs are now present. Close the old normal windows only after
  // the replacement is complete. Incognito windows were never selected.
  const removalResults = await Promise.allSettled(
    oldWindowIds.map((windowId) => api.windows.remove(windowId))
  );
  const removalFailures = removalResults.filter((result) => result.status === "rejected");
  if (removalFailures.length > 0) {
    throw new Error(
      "Snapshot tabs were created, but " + removalFailures.length +
      " old window(s) could not be removed."
    );
  }

  return {
    windowsCreated: createdWindowIds.length,
    tabsCreated: destinationTabIds.reduce((sum, tabs) => sum + tabs.length, 0),
    oldWindowsRemoved: oldWindowIds.length
  };
}
