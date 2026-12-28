import { getBrowserApi } from "./browser-api.js";

const api = getBrowserApi();
const role = document.body.dataset.role;
const button = document.querySelector<HTMLButtonElement>("#run");
const status = document.querySelector<HTMLElement>("#status");

if (!button || !status) {
  throw new Error("BookmarksSync popup markup is incomplete.");
}

if (role === "source") {
  button.textContent = "Publish Chrome tabs now";
  status.textContent = "Chrome is the source of truth. Changes are published automatically.";
} else {
  button.textContent = "Synchronize tabs now";
  status.textContent = "This browser reads the latest Chrome snapshot. Automatic replacement runs at browser startup.";
}

button.addEventListener("click", () => {
  button.disabled = true;
  status.textContent = role === "source"
    ? "Publishing the current Chrome tab layout…"
    : "Reading the Chrome snapshot and replacing this browser's normal windows…";

  const messageType = role === "source"
    ? "bookmarkssync.publish-now"
    : "bookmarkssync.sync-now";

  void api.runtime.sendMessage({ type: messageType }).then(
    (response: { ok?: boolean; error?: string }) => {
      status.textContent = response?.ok
        ? role === "source"
          ? "Chrome tab snapshot published."
          : "Tabs synchronized with Chrome."
        : response?.error ?? "BookmarksSync did not complete the operation.";
    },
    (error: unknown) => {
      status.textContent = error instanceof Error ? error.message : String(error);
    }
  ).finally(() => {
    button.disabled = false;
  });
});
