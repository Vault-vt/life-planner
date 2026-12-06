const CACHE = "planner-v1";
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
