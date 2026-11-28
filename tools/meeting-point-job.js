/*!
 * HireHop Tool: Meeting Point (Job side)
 * Companion to tools/meeting-points.js (the Address Book tab). On a job it:
 *   1. Picker  - a strict <select> of the delivery company's meeting points /
 *                loading bays (pick-only, no free text), placed in the job Edit
 *                form's delivery table directly under "Delivery address". It
 *                drives the hidden native "Meeting Point" field (whose own row is
 *                hidden), so HireHop's own Save persists it - no save.php.
 *   2. Display - adds a "Meeting Point :" row to the delivery block
 *                (#job_info_delivery) after Telephone, showing the saved pick.
 *
 * Bays belong to the DELIVERY company (the job's "Deliver to" / venue, keyed by
 * job_data.VENUE_ID), not the account client - a loading bay is a property of the
 * place goods go to. They are read LIVE from that company via the contacts list
 * endpoint (not the stale job snapshot job_data.CONTACT_CUSTOM_FIELDS, which holds
 * the CLIENT's fields). Source of truth stays the company's "Meeting Point" field
 * (storage key "Meetpoint" in COMPANY_CUSTOM_FIELDS), edited on the Address Book
 * Meeting Points tab. When the delivery is free text (no VENUE_ID) there are no
 * bays and the tool stays dormant.
 *
 * Only runs on a job page (job_data present).
 *
 * Version: 0.4.0
 */
(function () {
  "use strict";

  // The company custom field's STORAGE KEY (not its "Meeting Point" label) as it
  // appears in COMPANY_CUSTOM_FIELDS. Set in HireHop when the field was created.
  var COMPANY_FIELD_KEY = "Meetpoint";
  // The job custom field's rendered label ("Meeting Point :").
  var JOB_FIELD_LABEL = "Meeting Point";
  var DELIVERY_TABLE_ID = "job_info_delivery";
  var ROW_ID = "mp_delivery_row";          // read-only value row (view mode)
  var PICKER_ROW_ID = "mp_picker_row";     // <select> row (Edit mode)
  var SELECT_CLASS = "mp_job_select";

  var labelRe = new RegExp("^\\s*" + JOB_FIELD_LABEL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*:?\\s*$", "i");

  // ---- pure helpers (self-checked) ------------------------------------------
  function linesOf(text) {
    return String(text == null ? "" : text).split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  }
  function pickFieldValue(ccf) {
    // ccf = COMPANY_CUSTOM_FIELDS (object keyed by field key, or null/[] when empty)
    if (!ccf || typeof ccf !== "object" || Array.isArray(ccf)) return "";
    var f = ccf[COMPANY_FIELD_KEY];
    if (!f) { // tolerate case differences in the key
      var k = Object.keys(ccf).filter(function (k) { return k.toLowerCase() === COMPANY_FIELD_KEY.toLowerCase(); })[0];
      f = k ? ccf[k] : null;
    }
    if (!f) return "";
    return typeof f === "string" ? f : String(f.value == null ? "" : f.value);
  }

  (function () {
    console.assert(linesOf("a\n\n b ").join("|") === "a|b", "linesOf");
    console.assert(pickFieldValue(null) === "", "null ccf");
    console.assert(pickFieldValue([]) === "", "empty-array ccf");
    console.assert(pickFieldValue({ Meetpoint: { type: 1, value: "A\nB" } }) === "A\nB", "object value");
    console.assert(pickFieldValue({ MEETPOINT: "X" }) === "X", "case-insensitive key + string value");
  })();

  // ---- live bay options -----------------------------------------------------
  var _bays = null;        // cached array of bay labels for the current delivery company
  var _baysFor = null;     // venue (delivery company) id the cache is for
  var _baysLoading = false;

  // The DELIVERY company = the job's venue; its bays are what can be picked.
  function venueId() { return window.job_data ? String(window.job_data.VENUE_ID || "") : ""; }
  function venueName() { return window.job_data ? String(window.job_data.VENUE || "") : ""; }

  function loadBays() {
    var cid = venueId();
    if (!cid || cid === "0") { _bays = []; _baysFor = cid; return; }  // free-text venue -> no bays
    if (_baysFor === cid || _baysLoading) return;          // done or in flight
    var name = venueName();
    if (!name) { _bays = []; _baysFor = cid; return; }
    _baysLoading = true;
    var filter = { mode: "AND", data: [{ dataIndx: "COMPANY", dataType: "stringi", value: name, condition: "contain" }] };
    var url = "/modules/contacts/list.php?pq_datatype=JSON&pq_filter=" + encodeURIComponent(JSON.stringify(filter)) +
      "&del=0&page=0&rows=80&USE_CATEGORY_TREE=0&head=0&scope=0&_=" + Date.now();
    fetch(url, { credentials: "include" }).then(function (r) { return r.json(); }).then(function (j) {
      var rows = (j && j.data) || [];
      var row = rows.filter(function (r) { return String(r.cID) === cid; })[0] || rows[0];
      _bays = row ? linesOf(pickFieldValue(row.COMPANY_CUSTOM_FIELDS)) : [];
      _baysFor = cid;
    }).catch(function () {
      _bays = []; _baysFor = cid;                           // fail closed: no picker, no crash
    }).then(function () { _baysLoading = false; });
  }

  // current saved pick for this job (empty custom fields are absent from job_data)
  function currentPick() {
    var cf = window.job_data && window.job_data.CUSTOM_FIELDS && window.job_data.CUSTOM_FIELDS[JOB_FIELD_LABEL];
    return cf && cf.value != null ? String(cf.value).trim() : "";
  }

  // ---- delivery-table placement ---------------------------------------------
  // The delivery block is the #job_info_delivery table (same id in the read view
  // and the Edit form). We sit directly under the "Delivery address" row.
  function deliveryTable() { return document.getElementById(DELIVERY_TABLE_ID); }
  function addressRow(table) {
    return document.getElementById("job_delivery_address") ||     // Edit form
      [].slice.call(table.rows).filter(function (r) {             // read view
        return r.cells[0] && r.cells[0].textContent.length < 60 && /delivery address/i.test(r.cells[0].textContent);
      })[0] || null;
  }
  function placeRow(table, row, anchor) {
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(row, anchor.nextSibling);
    else (table.tBodies[0] || table).appendChild(row);
  }
  function makeRow(id) {
    var tr = document.createElement("tr"); tr.id = id;
    var tdL = document.createElement("td"); tdL.className = "lang label"; tdL.textContent = JOB_FIELD_LABEL;
    var tdV = document.createElement("td"); tdV.className = "mp_val";
    tr.appendChild(tdL); tr.appendChild(tdV);
    return tr;
  }
  function remove(id) { var e = document.getElementById(id); if (e && e.parentNode) e.parentNode.removeChild(e); }

  // Edit mode = the delivery address is editable (a textarea in that row). This is
  // independent of our own DOM changes, so hiding the native field can't flip it.
  function editMode() {
    return !!document.querySelector("#job_delivery_address textarea, #job_delivery_address input");
  }
  // The native "Meeting Point" field (the value HireHop saves). Found even when we
  // have hidden its container, so detection never depends on its visibility.
  function mpInput() {
    var r = null;
    [].slice.call(document.querySelectorAll(".custom_field_container")).some(function (c) {
      var lbl = c.querySelector("label");
      if (!lbl || !labelRe.test(lbl.textContent)) return false;
      var i = c.querySelector("input[type=text], input:not([type]), textarea");
      if (i) { r = { input: i, container: c }; return true; }
      return false;
    });
    return r;
  }

  // strict <select> of the bays that drives the native input
  function buildSelect(inp) {
    var cur = String(inp.value || "").trim();
    var opts = [""].concat(_bays);
    if (cur && opts.indexOf(cur) === -1) opts.push(cur);   // keep an existing off-list pick
    var sel = document.createElement("select");
    sel.className = SELECT_CLASS;
    sel.style.minWidth = "180px";
    opts.forEach(function (v) {
      var o = document.createElement("option");
      o.value = v; o.textContent = v === "" ? "— none —" : v;
      if (v === cur) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener("change", function () {
      inp.value = sel.value;
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.dispatchEvent(new Event("change", { bubbles: true }));
    });
    return sel;
  }

  // Place the picker (Edit) or the read-only value (view) under the delivery
  // address. HireHop rebuilds #job_info_delivery when it toggles view/edit, so
  // this is re-applied idempotently by the poll.
  function ensureUI() {
    var table = deliveryTable();
    if (!table) return;
    var anchor = addressRow(table);

    if (editMode()) {
      // EDIT: strict picker under the delivery address, driving the native field
      remove(ROW_ID);                                     // no read-only row while editing
      var nf = mpInput();
      if (!nf) return;                                    // custom field not rendered yet
      if (!_bays || !_bays.length) { nf.container.style.display = ""; return; }
      nf.container.style.display = "none";                // hide the native field's own row
      if (document.getElementById(PICKER_ROW_ID)) return; // already placed (re-placed if HireHop rebuilt the table)
      var prow = makeRow(PICKER_ROW_ID);
      prow.querySelector(".mp_val").appendChild(buildSelect(nf.input));
      placeRow(table, prow, anchor);
      return;
    }

    // VIEW: read-only pick under the delivery address
    remove(PICKER_ROW_ID);
    var pick = currentPick();
    var show = pick || (_bays && _bays.length);
    if (!show) { remove(ROW_ID); return; }
    var row = document.getElementById(ROW_ID);
    if (!row) { row = makeRow(ROW_ID); placeRow(table, row, anchor); }
    var val = row.querySelector(".mp_val");
    if (val && val.textContent !== pick) val.textContent = pick;
  }

  // ---- boot -----------------------------------------------------------------
  function boot() {
    if (window.jQuery && typeof window.job_data !== "undefined") {
      loadBays();
      ensureUI();
    }
    setTimeout(boot, 1000);
  }
  boot();
})();
