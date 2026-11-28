/*!
 * HireHop Tool: Meeting Points (Address Book)
 * Adds a "Meeting Points" tab to the Address Book (contacts module) for the
 * selected COMPANY - a grid editor over a native custom field, styled like the
 * other tabs (pqGrid + the HireHop theme), with add / inline-edit / delete rows.
 *
 * Storage: a native "Address book (Company)" custom field (Multiline memo) named
 * "Meeting Point". The whole field IS the list - one meeting point / loading bay
 * per line (per grid row). Because it is a real custom field, its value is
 * per-company and it also flows to the job page (used by the job side).
 *
 * Read:  from the company's rendered custom-fields panel (custom_fields_company_show).
 * Write: via HireHop's own Edit dialog + Save (set the field's textarea, click the
 *        native Save) - the whole record persists exactly as the native save does.
 *
 * The native "Meeting Point" field is hidden in the company Edit dialog so it is
 * edited only via this tab (it stays in the DOM, hidden, so save still works - it
 * must remain VISIBLE in HireHop's field settings to render at all).
 *
 * Only acts on the contacts module (where the custom.contacts widget exists).
 *
 * Version: 0.4.0
 */
(function () {
  "use strict";

  var FIELD_LABEL = "Meeting Point";       // the custom field's rendered name ("Meeting Point :")
  var FIELD_KEY = "Meetpoint";             // its storage key in COMPANY_CUSTOM_FIELDS
  var PANEL_ID = "meeting_points_tab";
  var GRID_ID = "mp_grid";
  var labelRe = new RegExp(FIELD_LABEL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

  // ---- pure helpers (self-checked below) ------------------------------------
  function htmlToLines(html) {
    var tmp = String(html == null ? "" : html).replace(/<br\s*\/?>/gi, "\n");
    var d = document.createElement("div");
    d.innerHTML = tmp;
    return (d.textContent || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  }
  function linesOf(text) {
    return String(text || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  }
  function rowsToValue(rows) {
    return (rows || []).map(function (r) { return String(r.bay == null ? "" : r.bay).trim(); }).filter(Boolean).join("\n");
  }

  (function () {
    console.assert(htmlToLines("A<br>B").join("|") === "A|B", "br split");
    console.assert(htmlToLines("A &amp; B").join("|") === "A & B", "entity decode");
    console.assert(linesOf(" x \n\n y ").join("|") === "x|y", "linesOf trims/drops blanks");
    console.assert(rowsToValue([{ bay: " a " }, { bay: "" }, { bay: "b" }]) === "a\nb", "rowsToValue trims/drops blanks");
  })();

  // ---- contacts widget glue -------------------------------------------------
  var _instEl = null;
  function getInst() {
    var $ = window.jQuery; if (!$) return null;
    if (!_instEl || !_instEl.length || !document.body.contains(_instEl[0])) {
      _instEl = $("*").filter(function () {
        try { return !!$(this).data("custom-contacts"); } catch (e) { return false; }
      }).first();
    }
    return _instEl.length ? _instEl.data("custom-contacts") : null;
  }

  // Read the selected company's points from the contacts grid's own row cache
  // (reliable, no dependence on the Contacts tab being rendered). Returns an array
  // of points, or null if the company's row hasn't loaded yet (so the caller can
  // retry). An empty field returns [].
  function readPoints(inst) {
    var lk = inst.ID_rowData_lookup;
    if (!lk) return null;
    var rec = null;
    for (var k in lk) { if (lk[k] && String(lk[k].cID) === String(inst.company_id)) { rec = lk[k]; break; } }
    if (!rec) return null;                                   // row not loaded yet - retry
    var ccf = rec.COMPANY_CUSTOM_FIELDS;
    if (!ccf || typeof ccf !== "object") return [];
    var f = ccf[FIELD_KEY];
    if (!f) {
      var kk = Object.keys(ccf).filter(function (k) { return k.toLowerCase() === FIELD_KEY.toLowerCase(); })[0];
      f = kk ? ccf[kk] : null;
    }
    return linesOf(f ? (typeof f === "string" ? f : f.value) : "");
  }

  function status(msg, err) {
    var el = document.getElementById("mp_status");
    if (!el) return;
    el.textContent = msg || "";
    el.style.color = err ? "#c00" : "#090";
  }

  // ---- grid -----------------------------------------------------------------
  var _gridCid = null;   // company id the grid currently shows (null = none)

  function grid() { return window.jQuery("#" + GRID_ID); }

  function buildGrid(rows) {
    var $ = window.jQuery, $g = grid();
    try { $g.pqGrid("destroy"); } catch (e) { /* not a grid yet */ }
    $g.empty();
    $g.pqGrid({
      width: "100%", height: 300, flex: { one: true },
      dataModel: { data: rows },
      colModel: [
        { title: "Meeting Point / Loading Bay", dataIndx: "bay", editable: true, minWidth: 120 },
        {
          title: "", dataIndx: "del", editable: false, width: 34, align: "center",
          resizable: false, sortable: false, menuIcon: false,
          render: function () { return "<span class='mp_del' title='Delete' style='cursor:pointer;color:#b00;font-weight:bold'>✕</span>"; }
        }
      ],
      editable: true, editModel: { clicksToEdit: 1 },
      selectionModel: { type: "row", mode: "single" },
      numberCell: { show: true, width: 30, resizable: false },
      showTitle: false, wrap: false, hoverMode: "row", scrollModel: { autoFit: false },
      cellClick: function (evt, ui) {
        if (ui.dataIndx === "del") {                  // the ✕ column
          $g.pqGrid("deleteRow", { rowIndx: ui.rowIndx });
        }
      }
    });
  }

  function gridRows() {
    var dm = grid().pqGrid("option", "dataModel");
    return (dm && dm.data) || [];
  }
  function commitEdit() { try { grid().pqGrid("saveEditCell"); } catch (e) { } }

  function addBay() {
    commitEdit();
    grid().pqGrid("addRow", { rowData: { bay: "" } });
    var n = gridRows().length - 1;
    try { grid().pqGrid("editCell", { rowIndx: n, dataIndx: "bay" }); } catch (e) { }
    status("");
  }

  // ---- UI -------------------------------------------------------------------
  function ensureTab($, inst) {
    if (!inst.tabs || !inst.tabs_ul) return;
    if (document.getElementById(PANEL_ID)) return;

    $("<div>", {
      id: PANEL_ID,
      "class": "hh_tab_container ui-tabs-panel ui-corner-bottom ui-widget-content"
    }).css("padding", "10px").appendTo(inst.tabs);

    $("<li>").append($("<a>", { href: "#" + PANEL_ID, text: "Meeting Points" })).appendTo(inst.tabs_ul);
    try { $(inst.tabs).tabs("refresh"); } catch (e) { /* tabs not ready */ }

    var $p = $("#" + PANEL_ID);
    $("<div>").css({ marginBottom: "8px", color: "#666" })
      .text("One meeting point / loading bay per row. Click a cell to edit, ✕ to delete.").appendTo($p);
    var BTN = "ui-button ui-corner-all ui-widget";        // match HireHop's jQuery UI buttons
    var $add = $("<button>", { type: "button", text: "Add bay", "class": BTN }).css({ marginRight: "6px" }).on("click", addBay);
    var $save = $("<button>", { type: "button", text: "Save meeting points", "class": BTN }).on("click", save);
    $("<div>").css({ marginBottom: "6px" }).append(
      $add, $save, $("<span>", { id: "mp_status" }).css({ marginLeft: "10px" })
    ).appendTo($p);
    try { $add.button(); $save.button(); } catch (e) { /* jQuery UI button optional */ }
    $("<div>", { id: GRID_ID }).appendTo($p);
  }

  // Load the selected company's points into the grid when the tab is visible and
  // the selected company changes (don't clobber unsaved edits for the same one,
  // and wait until the custom-field block has actually rendered).
  function refresh(inst) {
    var panel = document.getElementById(PANEL_ID);
    if (!panel || panel.offsetParent === null) return;      // tab not shown yet
    if (!inst.company_id) {
      if (_gridCid !== null) { buildGrid([]); _gridCid = null; }
      status("Select a company first.");
      return;
    }
    if (_gridCid === String(inst.company_id)) return;        // already showing this company
    var pts = readPoints(inst);
    if (pts === null) return;                                // field block not rendered yet - retry
    buildGrid(pts.map(function (p) { return { bay: p }; }));
    _gridCid = String(inst.company_id);
    status("");
  }

  // ---- Save via HireHop's native Edit -> Save -------------------------------
  function save() {
    var inst = getInst(); if (!inst) return;
    if (!inst.company_id) { status("No company selected", true); return; }
    commitEdit();
    var value = rowsToValue(gridRows());

    status("Saving…");
    var $ = window.jQuery;
    $(inst.edit_btn).trigger("click"); // open native Edit (populates the form)

    var tries = 0;
    (function waitForForm() {
      tries++;
      var ta = $(inst.edit_form).find("textarea").filter(function () {
        return labelRe.test($(this).closest("tr,div").text());
      }).first()[0];
      if (ta && findSaveButton($, inst)) {              // ready (don't require :visible - we hide the field)
        setTimeout(function () { // let HireHop finish populating, then overwrite + save
          ta.value = value;
          $(ta).trigger("change");
          var btn = findSaveButton($, inst);
          if (!btn) { status("Could not find the Save button", true); return; }
          btn.click();
          status("Saved");
          buildGrid(linesOf(value).map(function (l) { return { bay: l }; })); // show the normalised saved list
          setTimeout(function () { status(""); }, 2500);
        }, 300);
        return;
      }
      if (tries < 40) return setTimeout(waitForForm, 100);
      status("Edit dialog did not open", true);
    })();
  }

  // Hide the native "Meeting Point" field in the company Edit dialog so users edit
  // it only via this grid tab. It stays in the DOM (hidden), so save() can still
  // drive it. (The field must be VISIBLE in HireHop's custom-field settings for it
  // to render at all - we hide it here, not in settings.)
  function hideNativeField(inst) {
    var $ = window.jQuery;
    var $dlg = $(inst.edit_dialog).closest(".ui-dialog");
    if (!$dlg.length || !$dlg.is(":visible")) return;
    $dlg.find(".custom_field_container").each(function () {
      var $c = $(this);
      if (labelRe.test($c.find("label").first().text())) $c.css("display", "none");
    });
  }

  function findSaveButton($, inst) {
    var $dlg = $(inst.edit_dialog).closest(".ui-dialog");
    if (!$dlg.length) $dlg = $(inst.edit_dialog);
    var btn = $dlg.find("button").filter(function () {
      return /^\s*save\s*$/i.test($(this).text());
    }).first();
    return btn.length ? btn[0] : null;
  }

  // ---- boot -----------------------------------------------------------------
  function boot() {
    var $ = window.jQuery;
    if ($ && typeof $.fn.pqGrid === "function") {
      var inst = getInst();
      if (inst) { ensureTab($, inst); refresh(inst); hideNativeField(inst); }
    }
    setTimeout(boot, 1000);
  }
  boot();
})();
