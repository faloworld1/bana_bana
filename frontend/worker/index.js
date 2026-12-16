// Ajouté au service worker de la PWA (@ducanh2912/next-pwa, dossier « worker »).
// Toucher une alerte de Bana-Bana ramène sur l'application, à la page indiquée.
import { notificationTarget } from "./notificationTarget.mjs";

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = notificationTarget(event.notification.data && event.notification.data.url, self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          return client
            .focus()
            .then((c) => (c && "navigate" in c ? c.navigate(target) : c))
            // Fenêtre non contrôlée par le service worker : on en ouvre une nouvelle.
            .catch(() => self.clients.openWindow(target));
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
