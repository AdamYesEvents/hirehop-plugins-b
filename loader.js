/*!
 * HireHop Plugins B - loader
 * Paste the tagged jsDelivr URL of THIS file into HireHop:
 *   Settings -> Company Settings -> Plugins
 *   https://cdn.jsdelivr.net/gh/AdamYesEvents/hirehop-plugins-b@v0.5.1/loader.js
 *
 * The loader URL is pinned to a tag (hard versioning) so HireHop always loads a
 * fixed loader. Each tool below is also pinned to a tag `ref` (immutable, so no
 * stale browser/CDN cache). To ship a tool change: bump the tool's `Version:`,
 * commit, tag the repo, point each `ref` at the new tag, and update the loader
 * URL in HireHop. (ref "main" is allowed for dev, but caches ~7 days.)
 *
 * Load via jsDelivr (serves application/javascript), NOT raw.githubusercontent.com
 * (text/plain + nosniff, will not execute).
 *
 * Version: 0.5.1
 */
(function () {
  var REPO = "AdamYesEvents/hirehop-plugins-b";

  // Tools are pinned to an immutable release tag (not "main") so a browser / CDN
  // can never serve a stale cached copy - each release is a brand-new URL.
  var TOOLS = {
    "meeting-points":     { on: true, ref: "v0.5.1" },  // Address Book -> Meeting Points grid tab
    "meeting-point-job":  { on: true, ref: "v0.5.1" }   // Job + New Job dialog -> reactive picker
  };

  Object.keys(TOOLS).forEach(function (name) {
    var cfg = TOOLS[name];
    if (!cfg || !cfg.on) return;
    var s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/gh/" + REPO + "@" + (cfg.ref || "main") + "/tools/" + name + ".js";
    s.async = true;
    document.head.appendChild(s);
  });
})();
