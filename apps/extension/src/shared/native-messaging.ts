import { getBrowserApi } from "./browser-api.js";
import {
  MAX_MESSAGE_BYTES,
  PROTOCOL_VERSION,
  validateSnapshot,
  type BookmarkSnapshot,
  type NativeRequest,
  type NativeResponse
} from "./protocol.js";

export const SOURCE_NATIVE_HOST = "io.github.eiwosq.bookmarkssync.source";
export const FIREFOX_DESTINATION_NATIVE_HOST =
  "io.github.eiwosq.bookmarkssync.destination.firefox";
export const CHROMIUM_DESTINATION_NATIVE_HOST =
  "io.github.eiwosq.bookmarkssync.destination.chromium";

export type DestinationBrowser = "firefox" | "chromium";

function requestNative(hostName: string, request: NativeRequest): Promise<NativeResponse> {
  return new Promise((resolve, reject) => {
    const api = getBrowserApi();
    let port: chrome.runtime.Port;
    try {
      port = api.runtime.connectNative(hostName);
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
      return;
    }

    let settled = false;
    const finish = (callback: () => void): void => {
      if (settled) return;
      settled = true;
      try { port.disconnect(); } catch { /* The browser may already have closed the port. */ }
      callback();
    };

    port.onMessage.addListener((message: unknown) => {
      finish(() => {
        if (message === null || typeof message !== "object") {
          reject(new Error("Native host returned a malformed response."));
          return;
        }
        const response = message as NativeResponse;
        if (response.protocolVersion !== PROTOCOL_VERSION) {
          reject(new Error("Native host protocol version mismatch. Reinstall the updated host."));
          return;
        }
        if (response.ok !== true) {
          reject(new Error(response.error ?? "Native host request failed."));
          return;
        }
        resolve(response);
      });
    });

    port.onDisconnect.addListener(() => {
      const reason = api.runtime.lastError?.message ??
        "Native host disconnected without a response.";
      finish(() => reject(new Error(reason)));
    });

    try {
      const payload = new TextEncoder().encode(JSON.stringify(request));
      if (payload.byteLength > MAX_MESSAGE_BYTES) {
        finish(() => reject(new Error("Native Messaging request exceeds 900 KiB.")));
        return;
      }
      port.postMessage(request);
    } catch (error) {
      finish(() => reject(error instanceof Error ? error : new Error(String(error))));
    }
  });
}

export async function writeSnapshot(snapshot: BookmarkSnapshot): Promise<void> {
  const validated = validateSnapshot(snapshot);
  await requestNative(SOURCE_NATIVE_HOST, {
    protocolVersion: PROTOCOL_VERSION,
    type: "snapshot.write",
    snapshot: validated
  });
}

export async function readSnapshot(browser: DestinationBrowser): Promise<BookmarkSnapshot> {
  const hostName = browser === "firefox"
    ? FIREFOX_DESTINATION_NATIVE_HOST
    : CHROMIUM_DESTINATION_NATIVE_HOST;
  const response = await requestNative(hostName, {
    protocolVersion: PROTOCOL_VERSION,
    type: "snapshot.read"
  });
  return validateSnapshot(response.snapshot);
}
