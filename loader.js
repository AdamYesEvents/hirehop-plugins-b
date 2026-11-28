/*!
 * HireHop Plugins B - loader
 * Paste the tagged jsDelivr URL of THIS file into HireHop:
 *   Settings -> Company Settings -> Plugins
 *   https://cdn.jsdelivr.net/gh/AdamYesEvents/hirehop-plugins-b@v0.1.0/loader.js
 *
 * The loader URL is pinned to a tag (hard versioning) so HireHop always loads a
 * fixed loader. Each tool below is loaded by its own `ref`:
 *   - "main"  = latest (jsDelivr caches ~7 days; purge to refresh instantly:
 *               https://purge.jsdelivr.net/gh/AdamYesEvents/hirehop-plugins-b@main/tools/<tool>.js )
 *   - a tag   = pinned/immutable once a tool is stable.
 *
 * Load via jsDelivr (serves application/javascript), NOT raw.githubusercontent.com
 * (text/plain + nosniff, will not execute).
 *
 * Version: 0.2.0
 */
(function () {
  var REPO = "AdamYesEvents/hirehop-plugins-b";

  var TOOLS = {
    "meeting-points":     { on: true, ref: "main" },  // Address Book -> Meeting Points tab
    "meeting-point-job":  { on: true, ref: "main" }   // Job -> delivery-block row + Edit picker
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
