/** Small compatibility helper for Chrome's chrome.* and Firefox's browser.* APIs. */

export function getBrowserApi(): typeof chrome {
  const scope = globalThis as typeof globalThis & {
    browser?: typeof chrome;
    chrome?: typeof chrome;
  };
  const api = scope.browser ?? scope.chrome;
  if (!api) {
    throw new Error("BookmarksSync requires a WebExtensions browser API.");
  }
  return api;
}
