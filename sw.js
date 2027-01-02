const CACHE = "planner-v11";
const SHELL = ["./", "./index.html", "./manifest.json", "./icon.svg", "./apple-touch-icon.png", "./icon-192.png", "./icon-512.png", "./favicon-32.png"];

self.addEventListener("install", function(e) {
  e.waitUntil(caches.open(CACHE).then(function(c) { return c.addAll(SHELL); }).then(function() { return self.skipWaiting(); }));
});

self.addEventListener("activate", function(e) {
  e.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.filter(function(k) { return k !== CACHE; }).map(function(k) { return caches.delete(k); }));
    }).then(function() { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(e) {
  if (e.request.method !== "GET") return;
  var url = e.request.url;

  // The app page: network first, so a new version shows at once; cached copy when offline.
  if (e.request.mode === "navigate" || url.indexOf("/index.html") >= 0) {
    e.respondWith(
      fetch(e.request).then(function(r) {
        if (r && r.status === 200) { var cl = r.clone(); caches.open(CACHE).then(function(c) { c.put(e.request, cl); }); }
        return r;
      }).catch(function() {
        return caches.match(e.request).then(function(m) { return m || caches.match("./index.html"); });
      })
    );
    return;
  }

  // Everything else (icons, fonts): cache first, refresh in the background.
  e.respondWith(
    caches.match(e.request).then(function(cached) {
      var net = fetch(e.request).then(function(r) {
        if (r && (r.status === 200 || r.type === "opaque")) { var cl = r.clone(); caches.open(CACHE).then(function(c) { c.put(e.request, cl); }); }
        return r;
      }).catch(function() { return cached; });
      return cached || net;
    })
  );
});

// Lock screen notifications: the server sends a message, this shows it.
self.addEventListener("push", function(e) {
  var j = {};
  try { j = e.data ? e.data.json() : {}; } catch (err) { try { j = { body: e.data.text() }; } catch (err2) {} }
  var n = j.notification || j.data || j;
  var title = n.title || "Kerima Planner";
  e.waitUntil(self.registration.showNotification(title, {
    body: n.body || "",
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: n.tag || undefined,
    renotify: !!n.tag,
    data: { go: n.kind || "" }
  }));
});

self.addEventListener("notificationclick", function(e) {
  e.notification.close();
  var go = (e.notification.data && e.notification.data.go) || "";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(list) {
      for (var i = 0; i < list.length; i++) {
        if ("focus" in list[i]) { try { list[i].postMessage({ go: go }); } catch (err) {} return list[i].focus(); }
      }
      return self.clients.openWindow("./" + (go ? "?go=" + encodeURIComponent(go) : ""));
    })
  );
});
