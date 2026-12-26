/* global self */
// Shows push messages, nothing else. The app itself is not cached.
self.addEventListener("push", (event) => {
  const { title, body, link, tag } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      icon: "/icon-192.png",
      data: { url: `/#${link || "heute"}` },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url } = event.notification.data;
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async ([open]) => {
        if (!open) return self.clients.openWindow(url);
        await open.focus();
        return open.navigate(url).catch(() => self.clients.openWindow(url));
      }),
  );
});
