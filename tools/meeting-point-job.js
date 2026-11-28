/*!
 * HireHop Tool: Meeting Point (Job side)
 * Companion to tools/meeting-points.js (the Address Book tab). On a job it:
 *   1. Picker  - a strict <select> of the delivery company's meeting points /
 *                loading bays (pick-only, no free text), placed in the job Edit
 *                form's delivery table directly under "Delivery address". It
 *                drives the hidden native "Meeting Point" field (whose own row is
 *                hidden), so HireHop's own Save persists it - no save.php. It is
 *                reactive: the options follow the LIVE delivery company being
 *                edited (input[name=venue_id]), so it appears/updates as the
 *                delivery address is chosen - e.g. while a new job is built - and
 *                a stale pick is cleared when the delivery company changes.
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
 * Runs on a job page (job_data present) and in the "New Job" dialog (home.php,
 * before the job exists) - so the picker shows while a new job is being built,
 * not only after it is created.
 *
 * Version: 0.9.0
 */
(function () {
  "use strict";

  // The company custom field's STORAGE KEY (not its "Meeting Point" label) as it
  // appears in COMPANY_CUSTOM_FIELDS. Set in HireHop when the field was created.
  var COMPANY_FIELD_KEY = "Meetpoint";
  // The job custom field's rendered label ("Meeting Point :") and its STORAGE KEY
  // in job_data.CUSTOM_FIELDS (the label and key differ, as with the company field).
  var JOB_FIELD_LABEL = "Meeting Point";
  var JOB_FIELD_KEY = "SiteMeetPoint";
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

  // The DELIVERY company = the job's venue. Prefer the LIVE value being edited in
  // the form (input[name=venue_id]/[name=venue]) so the picker reacts as the
  // delivery address is chosen - e.g. while a new job is being built - and fall
  // back to the saved job (read view). A loading bay belongs to that company.
  function currentVenue() {
    var idEl = document.querySelector("input[name=venue_id]");
    if (idEl) return { id: String(idEl.value || "0"), name: String((document.querySelector("input[name=venue]") || {}).value || "") };
    var jd = window.job_data || {};
    return { id: String(jd.VENUE_ID || "0"), name: String(jd.VENUE || "") };
  }

  function loadBays() {
    var v = currentVenue();
    var cid = v.id;
    if (!cid || cid === "0") { _bays = []; _baysFor = cid; return; }  // free-text / no venue -> no bays
    if (_baysFor === cid || _baysLoading) return;          // done or in flight
    var name = v.name;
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
    }).then(function () { _baysLoading = false; try { ensureUI(); } catch (e) { } }); // update as soon as data arrives
  }

  // Refresh the instant a delivery company is picked (jQuery UI autocomplete
  // 'select'), without waiting for the field to lose focus or the next poll.
  function wireVenue() {
    var $ = window.jQuery; if (!$) return;
    var venue = document.querySelector("input[name=venue]");
    if (!venue || venue.getAttribute("data-mp-wired") === "1") return;
    venue.setAttribute("data-mp-wired", "1");
    var refresh = function () {
      // let HireHop's own handler set venue_id first, then react
      setTimeout(function () { loadBays(); try { ensureUI(); } catch (e) { } }, 0);
      setTimeout(function () { loadBays(); try { ensureUI(); } catch (e) { } }, 150);
    };
    $(venue).on("autocompleteselect", refresh).on("change", refresh).on("blur", refresh);
  }

  // current saved pick for this job (keyed by the field's storage key, not its label)
  function currentPick() {
    var cf = window.job_data && window.job_data.CUSTOM_FIELDS && window.job_data.CUSTOM_FIELDS[JOB_FIELD_KEY];
    return cf && cf.value != null ? String(cf.value).trim() : "";
  }

  // ---- placement ------------------------------------------------------------
  // The Edit form is a separate .ui-dialog overlay with its OWN delivery table
  // (no id); the read view uses #job_info_delivery. In both we sit directly under
  // the "Delivery address" row.
  // The job Edit overlay OR the "New Job" dialog (which lives on home.php before
  // the job exists) - both carry the delivery section + Meeting Point field.
  function editDialog() {
    return [].slice.call(document.querySelectorAll(".ui-dialog")).filter(function (d) {
      return d.offsetParent !== null && /\bEdit\b|new job/i.test((d.querySelector(".ui-dialog-title") || {}).textContent || "");
    })[0] || null;
  }
  // The delivery-address row: its LABEL cell contains "Delivery address" (in the
  // Edit overlay that cell also stacks the Collection/Use-at switcher labels, so
  // it can be long - match on the label cell text, not its length).
  function addressRowIn(root) {
    return [].slice.call(root.querySelectorAll("tr")).filter(function (r) {
      var c0 = r.cells && r.cells[0];
      return c0 && c0.textContent.length < 200 && /delivery address/i.test(c0.textContent);
    })[0] || null;
  }
  function makeRow(id) {
    var tr = document.createElement("tr"); tr.id = id;
    var tdL = document.createElement("td"); tdL.className = "lang label"; tdL.textContent = JOB_FIELD_LABEL;
    var tdV = document.createElement("td"); tdV.className = "mp_val";
    tr.appendChild(tdL); tr.appendChild(tdV);
    return tr;
  }
  function remove(id) { var e = document.getElementById(id); if (e && e.parentNode) e.parentNode.removeChild(e); }

  // The native "Meeting Point" field (the value HireHop saves), within `root`.
  // Found even when we have hidden its container, so detection never depends on
  // its visibility.
  function mpInput(root) {
    var r = null;
    [].slice.call(root.querySelectorAll(".custom_field_container")).some(function (c) {
      var lbl = c.querySelector("label");
      if (!lbl || !labelRe.test(lbl.textContent)) return false;
      var i = c.querySelector("input[type=text], input:not([type]), textarea");
      if (i) { r = { input: i, container: c }; return true; }
      return false;
    });
    return r;
  }

  // Hide HireHop's own "Meeting Point" custom field wherever it renders - the
  // hidden input in the Edit form (we still drive it) and the read-only value in
  // the job view's custom-fields block - so it shows only via our picker / row.
  function hideNativeCustomFields() {
    [].slice.call(document.querySelectorAll(".custom_field_container")).forEach(function (c) {
      var lbl = c.querySelector("label");
      if (lbl && labelRe.test(lbl.textContent) && c.style.display !== "none") c.style.display = "none";
    });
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

  // Place the strict picker (Edit) or the read-only value (view) under the
  // delivery address. Re-applied idempotently by the poll.
  function ensureUI() {
    hideNativeCustomFields();                             // hide HireHop's own render (view + edit)
    var dlg = editDialog();

    if (dlg) {
      // EDIT: picker under the delivery address in the Edit overlay's own table.
      // Reacts to the live delivery company: the options follow whatever venue is
      // currently selected, so it appears/updates as a new job is built.
      remove(ROW_ID);                                     // no read-only row while editing
      var nf = mpInput(dlg);
      if (!nf) return;                                    // custom field not rendered yet
      nf.container.style.display = "none";                // always hide the native field - users set it via the picker only
      var addr = addressRowIn(dlg);
      if (!_bays || !_bays.length || !addr) {             // this delivery company has no bays -> no picker, field stays hidden
        remove(PICKER_ROW_ID);
        return;
      }
      var sig = _bays.join("\n");
      var existing = dlg.querySelector("#" + PICKER_ROW_ID);
      if (existing && existing.getAttribute("data-bays") === sig) return;   // already current
      if (existing) {                                     // delivery company changed mid-edit
        nf.input.value = "";                              // the previous pick no longer applies
        nf.input.dispatchEvent(new Event("change", { bubbles: true }));
        if (existing.parentNode) existing.parentNode.removeChild(existing);
      }
      var prow = makeRow(PICKER_ROW_ID);
      prow.setAttribute("data-bays", sig);
      prow.querySelector(".mp_val").appendChild(buildSelect(nf.input));
      addr.parentNode.insertBefore(prow, addr.nextSibling);
      return;
    }

    // VIEW: read-only pick under the delivery address
    remove(PICKER_ROW_ID);
    var table = document.getElementById(DELIVERY_TABLE_ID);
    if (!table) return;
    var pick = currentPick();
    var show = pick || (_bays && _bays.length);
    if (!show) { remove(ROW_ID); return; }
    var row = document.getElementById(ROW_ID);
    if (!row) {
      row = makeRow(ROW_ID);
      var anchor = addressRowIn(table);
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(row, anchor.nextSibling);
      else (table.tBodies[0] || table).appendChild(row);
    }
    var val = row.querySelector(".mp_val");
    if (val && val.textContent !== pick) val.textContent = pick;
  }

  // ---- boot -----------------------------------------------------------------
  // Active on a job page (job_data present) and on the "New Job" dialog (home.php,
  // no job_data yet). NOT on other modules' own Edit dialogs (e.g. the Address
  // Book), which have neither.
  function jobContext() {
    if (typeof window.job_data !== "undefined") return true;
    return [].some.call(document.querySelectorAll(".ui-dialog"), function (d) {
      return d.offsetParent !== null && /new job/i.test((d.querySelector(".ui-dialog-title") || {}).textContent || "");
    });
  }
  function boot() {
    if (window.jQuery && jobContext()) {
      wireVenue();
      loadBays();
      ensureUI();
    }
    setTimeout(boot, 1000);
  }
  boot();
})();
