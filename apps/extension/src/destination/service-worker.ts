import { readSnapshot } from "../shared/native-messaging.js";

/**
 * Destination reconciliation will be implemented after the host protocol and
 * source snapshot writer are working. It must run only for destination builds.
 */
chrome.runtime.onStartup.addListener(() => {
  void readSnapshot()
    .then((snapshot) => {
      console.info("Received source snapshot:", snapshot.generatedAt);
      // TODO: Reconcile all destination windows/tabs with the source snapshot.
    })
    .catch((error: unknown) => {
      console.error("Could not read the Chrome tab snapshot:", error);
    });
});
