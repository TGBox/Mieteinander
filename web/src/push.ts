import { Hint, pb } from "./api";

const isApple = /iPhone|iPad/.test(navigator.userAgent);
const isInstalled = window.matchMedia("(display-mode: standalone)").matches;

/** Why this device cannot show notifications, or an empty string if it can. */
export function pushProblem(): string {
  if (!window.isSecureContext)
    return "Auf diesem Gerät geht das erst, wenn die App über HTTPS erreichbar ist. In der App siehst du deine Mitteilungen trotzdem.";
  if (isApple && !isInstalled)
    return "Lege die App zuerst über Teilen und „Zum Home-Bildschirm“ ab und öffne sie von dort.";
  if (!("serviceWorker" in navigator) || !("PushManager" in window))
    return "Dieser Browser kann keine Benachrichtigungen anzeigen.";
  if (Notification.permission === "denied")
    return "Du hast Benachrichtigungen für diese Seite im Browser blockiert. Erlaube sie dort wieder.";
  return "";
}

async function subscription() {
  if (!("serviceWorker" in navigator)) return null;
  const worker = await navigator.serviceWorker.getRegistration();
  return (await worker?.pushManager?.getSubscription()) ?? null;
}

const deviceOf = (endpoint: string) =>
  pb.collection("push_devices").getList(1, 1, {
    filter: pb.filter("endpoint = {:endpoint}", { endpoint }),
  });

export async function isPushOn(): Promise<boolean> {
  const current = await subscription();
  return !!current && (await deviceOf(current.endpoint)).items.length > 0;
}

export async function enablePush(user: string) {
  if ((await Notification.requestPermission()) !== "granted")
    throw new Hint("Der Browser hat Benachrichtigungen nicht erlaubt.");
  await navigator.serviceWorker.register("/sw.js");
  const worker = await navigator.serviceWorker.ready;
  // An old subscription may belong to another server key
  await (await worker.pushManager.getSubscription())?.unsubscribe();
  const { key } = await pb.send<{ key: string }>("/api/wg/push-key", {});
  const created = await worker.pushManager
    .subscribe({ userVisibleOnly: true, applicationServerKey: key })
    .catch(() => {
      throw new Hint(
        "Der Benachrichtigungsdienst des Browsers ist nicht erreichbar.",
      );
    });
  const { endpoint, keys } = created.toJSON();
  await pb.collection("push_devices").create({
    user,
    endpoint,
    p256dh: keys?.p256dh,
    auth: keys?.auth,
    label: navigator.platform,
  });
}

export async function disablePush() {
  const current = await subscription();
  if (!current) return;
  const [device] = (await deviceOf(current.endpoint)).items;
  if (device) await pb.collection("push_devices").delete(device.id);
  await current.unsubscribe();
}

/** Signs out. This device then no longer gets this person's notifications. */
export async function signOut() {
  await disablePush().catch(() => undefined);
  pb.authStore.clear();
}
