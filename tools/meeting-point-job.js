/*!
 * HireHop Tool: Meeting Point (Job side)
 * Companion to tools/meeting-points.js (the Address Book tab). On a job it:
 *   1. Picker  - attaches a <datalist> of the delivery company's meeting points
 *                / loading bays to the native "Meeting Point" custom-field input
 *                in the job Edit form, so the user can pick a bay (and still type
 *                free text). HireHop's own Save persists it - no save.php.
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
 * Version: 0.1.1
 */
(function () {
  "use strict";

  // The company custom field's STORAGE KEY (not its "Meeting Point" label) as it
  // appears in COMPANY_CUSTOM_FIELDS. Set in HireHop when the field was created.
  var COMPANY_FIELD_KEY = "Meetpoint";
  // The job custom field's rendered label ("Meeting Point :").
  var JOB_FIELD_LABEL = "Meeting Point";
  var DELIVERY_TABLE_ID = "job_info_delivery";
  var ROW_ID = "mp_delivery_row";
  var DATALIST_ID = "mp_bays_list";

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

  // ---- display row in the delivery block ------------------------------------
  function ensureRow() {
    var $ = window.jQuery;
    var pick = currentPick();
    // show the row when there is a pick, or when the client has bays to pick from
    var show = pick || (_bays && _bays.length);
    var existing = document.getElementById(ROW_ID);
    if (!show) { if (existing) existing.parentNode.removeChild(existing); return; }

    var table = document.getElementById(DELIVERY_TABLE_ID);
    if (!table) return;
    var tbody = table.tBodies[0] || table;
    if (!existing) {
      var tr = document.createElement("tr");
      tr.id = ROW_ID;
      var tdL = document.createElement("td");
      tdL.className = "lang";
      tdL.textContent = JOB_FIELD_LABEL;
      var tdV = document.createElement("td");
      tdV.id = "mp_delivery_val";
      tr.appendChild(tdL); tr.appendChild(tdV);
      tbody.appendChild(tr);                                 // after the last (Telephone) row
      existing = tr;
    }
    var val = existing.querySelector("#mp_delivery_val");
    if (val && val.textContent !== pick) val.textContent = pick;
  }

  // ---- picker: datalist on the native Meeting Point input -------------------
  function ensureDatalist() {
    if (!_bays || !_bays.length) return;
    var dl = document.getElementById(DATALIST_ID);
    if (!dl) {
      dl = document.createElement("datalist");
      dl.id = DATALIST_ID;
      document.body.appendChild(dl);
    }
    var want = _bays.join("\n");
    if (dl.getAttribute("data-bays") !== want) {
      dl.innerHTML = "";
      _bays.forEach(function (b) { var o = document.createElement("option"); o.value = b; dl.appendChild(o); });
      dl.setAttribute("data-bays", want);
    }
    // attach to every editable Meeting Point field currently in the Edit form
    [].slice.call(document.querySelectorAll(".custom_field_container")).forEach(function (c) {
      if (c.offsetParent === null) return;                  // not visible
      var lbl = c.querySelector("label");
      if (!lbl || !labelRe.test(lbl.textContent)) return;
      var inp = c.querySelector("input[type=text], input:not([type]), textarea");
      if (inp && inp.getAttribute("list") !== DATALIST_ID) inp.setAttribute("list", DATALIST_ID);
    });
  }

  // ---- boot -----------------------------------------------------------------
  function boot() {
    if (window.jQuery && typeof window.job_data !== "undefined") {
      loadBays();
      ensureRow();
      ensureDatalist();
    }
    setTimeout(boot, 1000);
  }
  boot();
})();
