/*!
 * HireHop Plugins B - loader
 * This is the single URL you put in HireHop -> Settings -> Company Settings -> Plugins.
 *
 * Load via jsDelivr pinned to a release TAG (immutable = hard versioning), NOT
 * raw.githubusercontent.com (raw serves text/plain + nosniff, so the browser
 * silently refuses to execute it as JavaScript). jsDelivr serves
 * application/javascript. Example:
 *   https://cdn.jsdelivr.net/gh/AdamYesEvents/hirehop-plugins-b@v0.0.1/loader.js
 *
 * This first version is a probe: it just proves HireHop loaded the file.
 * Open the browser console on a HireHop job page and you should see the line below.
 *
 * Version: 0.0.1
 */
(function () {
  var VERSION = "0.0.1";
  window.HHPluginsB = { version: VERSION, loadedAt: new Date().toISOString() };
  console.log("[HH-Plugins-B] loader v" + VERSION + " loaded OK");
})();
