/*!
 * HireHop Tool: Meeting Points (Address Book)
 * Adds a "Meeting Points" tab to the Address Book (contacts module) for the
 * selected COMPANY. Each company holds a list of meeting points / loading bays,
 * one per line.
 *
 * Storage: the company MEMO field, inside a fenced block so any other memo text
 * the user keeps is preserved untouched:
 *
 *   [MEETING POINTS]
 *   Service yard, Gate C
 *   Main reception
 *   [END MEETING POINTS]
 *
 * Read:  from the contacts widget's client-side cache (inst.ID_rowData_lookup,
 *        matched on cID === inst.company_id) - no server call.
 * Write: via HireHop's own Edit dialog + Save (set the MEMO textarea, click the
 *        native Save). We never POST save.php ourselves, so the full company
 *        record is persisted exactly as the native save does - no field loss.
 *
 * Only acts on the contacts module (where the custom.contacts widget exists);
 * it is a no-op everywhere else.
 *
 * Version: 0.1.0
 */
(function () {
  "use strict";

  var START = "[MEETING POINTS]";
  var END = "[END MEETING POINTS]";
  var PANEL_ID = "meeting_points_tab";

  // ---- pure helpers (self-checked below) ------------------------------------
  function parsePoints(memo) {
    memo = memo || "";
    var s = memo.indexOf(START), e = memo.indexOf(END);
    if (s < 0 || e < 0 || e < s) return [];
    return memo.slice(s + START.length, e)
      .split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  }

  // Replace the fenced block (or append one), preserving all other memo text.
  function writePoints(memo, points) {
    memo = (memo || "").replace(/\s+$/, "");
    var block = START + "\n" + points.join("\n") + (points.length ? "\n" : "") + END;
    var s = memo.indexOf(START), e = memo.indexOf(END);
    if (s >= 0 && e >= 0 && e >= s) {
      return (memo.slice(0, s) + block + memo.slice(e + END.length)).trim();
    }
    return (memo.trim() ? memo.trim() + "\n\n" : "") + block;
  }

  function linesOf(text) {
    return text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  }

  // self-check (silent unless broken)
  (function () {
    console.assert(parsePoints("[MEETING POINTS]\nA\nB\n[END MEETING POINTS]").join("|") === "A|B", "parse");
    console.assert(parsePoints("just notes").length === 0, "parse: no block");
    var m = writePoints("hello notes", ["X"]);
    console.assert(/hello notes/.test(m) && parsePoints(m).join() === "X", "write preserves notes + roundtrips");
    var m2 = writePoints(m, ["Y", "Z"]);
    console.assert(/hello notes/.test(m2) && parsePoints(m2).join() === "Y,Z", "rewrite keeps notes");
    console.assert(parsePoints(writePoints("", [])).length === 0, "empty list roundtrips");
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

  function currentRecord(inst) {
    var look = inst.ID_rowData_lookup || {}, cid = inst.company_id;
    if (!cid) return null;
    for (var k in look) {
      var r = look[k];
      if (r && String(r.cID) === String(cid)) return r;
    }
    return null;
  }

  function status(msg, err) {
    var el = document.getElementById("mp_status");
    if (!el) return;
    el.textContent = msg || "";
    el.style.color = err ? "#c00" : "#090";
  }

  // ---- UI -------------------------------------------------------------------
  function ensureTab($, inst) {
    if (!inst.tabs || !inst.tabs_ul) return;
    if (document.getElementById(PANEL_ID)) return; // already injected

    $("<div>", {
      id: PANEL_ID,
      "class": "hh_tab_container ui-tabs-panel ui-corner-bottom ui-widget-content"
    }).css("padding", "10px").appendTo(inst.tabs);

    $("<li>").append($("<a>", { href: "#" + PANEL_ID, text: "Meeting Points" })).appendTo(inst.tabs_ul);
    try { $(inst.tabs).tabs("refresh"); } catch (e) { /* tabs widget not ready yet */ }

    var $p = $("#" + PANEL_ID);
    $("<div>").css({ marginBottom: "6px", color: "#666" })
      .text("One meeting point / loading bay per line. Saved against the company.").appendTo($p);
    $("<textarea>", { id: "mp_textarea" })
      .css({ width: "98%", height: "180px", fontFamily: "inherit", boxSizing: "border-box" }).appendTo($p);
    $("<div>").css({ marginTop: "6px" }).append(
      $("<button>", { type: "button", text: "Save meeting points" }).on("click", save),
      $("<span>", { id: "mp_status" }).css({ marginLeft: "10px" })
    ).appendTo($p);
  }

  // Load the selected company's points, but don't clobber unsaved edits for the
  // same company (only reload when the selected company changes).
  function refresh(inst) {
    var ta = document.getElementById("mp_textarea");
    if (!ta) return;
    var rec = currentRecord(inst);
    if (!rec) { ta.value = ""; ta.disabled = true; ta.removeAttribute("data-cid"); status("Select a company first."); return; }
    ta.disabled = false;
    if (ta.getAttribute("data-cid") !== String(inst.company_id)) {
      ta.value = parsePoints(rec.MEMO).join("\n");
      ta.setAttribute("data-cid", String(inst.company_id));
      status("");
    }
  }

  // ---- Save via HireHop's native Edit -> Save -------------------------------
  function save() {
    var inst = getInst(); if (!inst) return;
    var rec = currentRecord(inst);
    if (!rec) { status("No company selected", true); return; }
    var newMemo = writePoints(rec.MEMO || "", linesOf(document.getElementById("mp_textarea").value));

    status("Saving...");
    var $ = window.jQuery;
    $(inst.edit_btn).trigger("click"); // open the native Edit dialog (populates the form)

    var tries = 0;
    (function waitForForm() {
      tries++;
      var memoEl = $(inst.edit_form).find('textarea[name="MEMO"]')[0];
      var ready = memoEl && $(memoEl).is(":visible");
      if (ready) {
        // let HireHop finish populating the form, then overwrite MEMO and save.
        setTimeout(function () {
          memoEl.value = newMemo;
          $(memoEl).trigger("change");
          var btn = findSaveButton($, inst);
          if (!btn) { status("Could not find the Save button", true); return; }
          btn.click();
          rec.MEMO = newMemo; // keep the client-side cache in sync
          status("Saved");
          setTimeout(function () { status(""); }, 2500);
        }, 300);
        return;
      }
      if (tries < 40) return setTimeout(waitForForm, 100);
      status("Edit dialog did not open", true);
    })();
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
    if ($) {
      var inst = getInst();
      if (inst) { ensureTab($, inst); refresh(inst); }
    }
    setTimeout(boot, 1000);
  }
  boot();
})();
