import {
  PROTOCOL_VERSION,
  type BrowserSnapshot,
  type NativeRequest,
  type NativeResponse
} from "./protocol.js";

const NATIVE_HOST_NAME = "io.github.eiwosq.bookmarkssync";

function connectNative(): chrome.runtime.Port {
  return chrome.runtime.connectNative(NATIVE_HOST_NAME);
}

function requestNative(request: NativeRequest): Promise<NativeResponse> {
  return new Promise((resolve, reject) => {
    const port = connectNative();
    let settled = false;

    const finish = (callback: () => void): void => {
      if (settled) return;
      settled = true;
      port.disconnect();
      callback();
    };

    port.onMessage.addListener((response: NativeResponse) => {
      finish(() => {
        if (response.protocolVersion !== PROTOCOL_VERSION) {
          reject(new Error("Native host protocol version mismatch."));
          return;
        }
        if (!response.ok) {
          reject(new Error(response.error ?? "Native host request failed."));
          return;
        }
        resolve(response);
      });
    });

    port.onDisconnect.addListener(() => {
      const message = chrome.runtime.lastError?.message ?? "Native host disconnected.";
      finish(() => reject(new Error(message)));
    });

    port.postMessage(request);
  });
}

export async function writeSnapshot(snapshot: BrowserSnapshot): Promise<void> {
  await requestNative({
    protocolVersion: PROTOCOL_VERSION,
    type: "snapshot.write",
    snapshot
  });
}

export async function readSnapshot(): Promise<BrowserSnapshot> {
  const response = await requestNative({
    protocolVersion: PROTOCOL_VERSION,
    type: "snapshot.read"
  });

  if (!response.snapshot) {
    throw new Error("Native host returned no snapshot.");
  }

  return response.snapshot;
}
