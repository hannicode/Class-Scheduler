// site.js - the static reader site that gets published.
//
// It is plain HTML, CSS and a little JavaScript, written next to the published
// schedule.csv so that GitHub Pages (or any static host, or a USB stick) can
// serve it with no server, no database and no build step. The admin app is
// never part of it: readers get the timetable and the lists, nothing that can
// change data.
//
// Two pages are built:
//   index.html / schedule.html  the timetable, search and personal builder
//   availability.html           a no-login form that produces a code to paste
//                               back into the admin app

import { DAYS, formatHhmm } from "./data.js";
import { escapeHtml, timetableHtml, TIMETABLE_CSS, colorMap } from "./pages.js";

const SITE_CSS = `
${TIMETABLE_CSS}
:root {
  --ink: #18181b;
  --muted: #71717a;
  --line: #e4e4e7;
  --bg: #f5f6f8;
  --card: #ffffff;
  --accent: #4338ca;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 15px;
  line-height: 1.5;
}
a { color: var(--accent); }
.wrap { max-width: 1200px; margin: 0 auto; padding: 28px 20px 64px; }
.site-head { margin-bottom: 18px; }
.eyebrow {
  margin: 0 0 4px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .14em;
  text-transform: uppercase;
  color: var(--accent);
}
h1 { margin: 0; font-size: 30px; line-height: 1.15; letter-spacing: -.01em; }
.updated { margin: 6px 0 0; color: var(--muted); font-size: 13px; }
.jump {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 18px 0 24px;
}
.jump a {
  display: inline-block;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--card);
  color: var(--ink);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
}
.jump a:hover { border-color: var(--accent); color: var(--accent); }
.jump a.active { background: var(--accent); border-color: var(--accent); color: #fff; }
.jump a.active:hover { color: #fff; }
.tab-count {
  display: inline-block;
  min-width: 17px;
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 999px;
  background: rgba(67, 56, 202, .12);
  color: var(--accent);
  font-size: 10px;
  line-height: 17px;
  text-align: center;
}
.jump a.active .tab-count { background: rgba(255, 255, 255, .22); color: #fff; }
.tab-count[hidden] { display: none; }
body.tabs-ready .page-section { display: none; }
body.tabs-ready .page-section.is-active { display: block; }
section.page-section { margin: 0 0 34px; }
h2 {
  margin: 0 0 12px;
  font-size: 13px;
  letter-spacing: .08em;
  text-transform: uppercase;
  color: var(--muted);
}
h3 { margin: 0 0 6px; font-size: 15px; }
.card {
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 16px;
}
.person { margin: 0 0 18px; }
.person .count { color: var(--muted); font-size: 12px; font-weight: 400; }
.scroll-x { overflow-x: auto; }
.table {
  width: 100%;
  border-collapse: collapse;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 10px;
  overflow: hidden;
}
.table th {
  text-align: left;
  font-size: 11px;
  letter-spacing: .06em;
  text-transform: uppercase;
  color: var(--muted);
  background: #fafafb;
  padding: 9px 12px;
  border-bottom: 1px solid var(--line);
}
.table td { padding: 8px 12px; border-bottom: 1px solid var(--line); vertical-align: top; }
.table tr:last-child td { border-bottom: none; }
.table tr.picked td { background: #eef2ff; }
.pick-cell { width: 34px; padding-right: 0; }
.pick-cell input { width: 16px; height: 16px; }
.nowrap { white-space: nowrap; }
.empty {
  background: var(--card);
  border: 1px dashed var(--line);
  border-radius: 12px;
  padding: 28px;
  text-align: center;
  color: var(--muted);
}
.tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 0 0 12px;
}
.tools input[type="search"] {
  flex: 1 1 260px;
  min-width: 0;
  padding: 8px 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  font: inherit;
}
.btn {
  display: inline-block;
  padding: 7px 13px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
}
.btn:hover { border-color: var(--accent); color: var(--accent); }
.btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn-primary:hover { color: #fff; filter: brightness(1.08); }
.muted { color: var(--muted); }
.hint { color: var(--muted); font-size: 12px; }
.error { color: #b91c1c; font-size: 13px; }
.narrow { max-width: 620px; margin: 0 auto; }
.field { margin: 0 0 16px; }
.field > label, .field > legend { display: block; font-size: 13px; font-weight: 700; margin: 0 0 6px; }
.field select, .field input[type="time"], .field textarea {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  font: inherit;
}
fieldset { border: 0; margin: 0 0 16px; padding: 0; }
.day-row { display: flex; flex-wrap: wrap; gap: 8px; }
.day-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--card);
  font-size: 13px;
  cursor: pointer;
}
code, textarea { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
.site-foot {
  margin-top: 36px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-size: 12px;
}
@media (max-width: 720px) {
  .wrap { padding: 18px 12px 44px; }
  h1 { font-size: 24px; }
  .timetable { min-width: 760px; }
}
@media print {
  body { background: #fff; font-size: 11px; }
  .wrap { max-width: none; padding: 0; }
  .jump, .tools, .site-foot, .pick-cell { display: none; }
  .timetable { min-width: 0; }
  .table, .card { break-inside: avoid; }
  section.page-section { break-inside: auto; }
  body.printing-mine .site-head .updated { display: none; }
  body.printing-mine #timetable,
  body.printing-mine #all-classes,
  body.printing-mine #professors,
  body.printing-mine #rooms { display: none; }
}
`;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function dayOrder(day) {
  const index = DAYS.indexOf(day);
  return index < 0 ? 99 : index;
}

/** Trailing spaces are invisible but show up in every diff, so drop them. */
function tidy(text) {
  return text.replace(/[ \t]+$/gm, "");
}

function sortRows(rows) {
  return [...rows].sort(
    (a, b) =>
      dayOrder(a.day) - dayOrder(b.day) ||
      a.start - b.start ||
      a.section_id.localeCompare(b.section_id)
  );
}

function timeRange(row) {
  return `${formatHhmm(row.start)}–${formatHhmm(row.end)}`;
}

function classTable(rows, { instructor = true, room = true, picker = false } = {}) {
  return `<div class="scroll-x"><table class="table">
    <thead><tr>
      ${picker ? `<th class="pick-cell"></th>` : ""}
      <th>Course</th><th>Section</th>
      ${instructor ? "<th>Instructor</th>" : ""}
      ${room ? "<th>Room</th>" : ""}
      <th>Day</th><th>Time</th>
    </tr></thead>
    <tbody>
      ${rows
        .map(
          (row) => `<tr${picker ? ` data-section="${escapeHtml(row.section_id)}"` : ""}>
            ${
              picker
                ? `<td class="pick-cell"><input type="checkbox" class="pick" value="${escapeHtml(
                    row.section_id
                  )}" aria-label="Add ${escapeHtml(row.course_id)} ${escapeHtml(row.section_id)} to my timetable"></td>`
                : ""
            }
            <td>${escapeHtml(row.course_name || row.course_id)}</td>
            <td class="nowrap">${escapeHtml(row.section_id)}</td>
            ${instructor ? `<td>${escapeHtml(row.instructor || "—")}</td>` : ""}
            ${room ? `<td>${escapeHtml(row.room_name || row.room_id)}</td>` : ""}
            <td>${escapeHtml(row.day)}</td>
            <td class="nowrap">${timeRange(row)}</td>
          </tr>`
        )
        .join("")}
    </tbody>
  </table></div>`;
}

function groupRows(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const name = key(row);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

// ---------------------------------------------------------------------------
// The client script shared by both pages
// ---------------------------------------------------------------------------

const SITE_JS = `
(function () {
  "use strict";

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function pad(value) {
    return (value < 10 ? "0" : "") + value;
  }

  function hhmm(minutes) {
    return pad(Math.floor(minutes / 60)) + ":" + pad(minutes % 60);
  }

  function icsText(value) {
    return String(value == null ? "" : value)
      .replace(/\\\\/g, "\\\\\\\\")
      .replace(/;/g, "\\\\;")
      .replace(/,/g, "\\\\,")
      .replace(/\\r?\\n/g, "\\\\n");
  }

  function fold(line) {
    var parts = [];
    var rest = line;
    while (rest.length > 73) {
      parts.push(rest.slice(0, 73));
      rest = " " + rest.slice(73);
    }
    parts.push(rest);
    return parts.join("\\r\\n");
  }

  function initTabs() {
    var nav = document.querySelector(".jump");
    if (!nav) return;
    var links = Array.prototype.slice.call(nav.querySelectorAll("a[data-view]"));
    var sections = Array.prototype.slice.call(document.querySelectorAll(".page-section"));
    if (links.length === 0 || sections.length === 0) return;

    var sectionsById = {};
    sections.forEach(function (section) {
      if (section.id) sectionsById[section.id] = section;
    });

    var aliases = { mine: "my-timetable", classes: "all-classes" };

    function normalize(value) {
      var id = String(value || "").replace(/^#/, "");
      return aliases[id] || id;
    }

    function viewId() {
      var wanted = normalize(window.location.hash);
      return sectionsById[wanted] ? wanted : "timetable";
    }

    function show(id) {
      var active = sectionsById[id] ? id : "timetable";
      sections.forEach(function (section) {
        section.classList.toggle("is-active", section.id === active);
      });
      links.forEach(function (link) {
        var on = link.getAttribute("data-view") === active;
        link.classList.toggle("active", on);
        if (on) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
    }

    function syncHash(id) {
      var next = "#" + id;
      if (window.location.hash === next) return;
      try { window.history.replaceState(null, "", next); } catch (error) { /* file:// */ }
    }

    function activate(id) {
      var active = sectionsById[id] ? id : "timetable";
      show(active);
      if (normalize(window.location.hash) === active) syncHash(active);
      else window.location.hash = active;
      window.scrollTo(0, 0);
    }

    links.forEach(function (link) {
      link.addEventListener("click", function (event) {
        event.preventDefault();
        activate(link.getAttribute("data-view"));
      });
    });

    window.addEventListener("hashchange", function () {
      var active = viewId();
      show(active);
      syncHash(active);
      window.scrollTo(0, 0);
    });

    function resetTop() {
      window.scrollTo(0, 0);
      if (window.requestAnimationFrame) {
        window.requestAnimationFrame(function () { window.scrollTo(0, 0); });
      }
    }

    var initial = viewId();
    show(initial);
    document.body.classList.add("tabs-ready");
    if (window.location.hash) syncHash(initial);
    resetTop();
    window.addEventListener("load", resetTop);
  }

  function initReader(schedule) {
    var classes = schedule.classes || [];
    var grid = schedule.grid || {};
    var byId = {};
    classes.forEach(function (item) { byId[item.section_id] = item; });

    var selected = new Set();
    var boxes = Array.prototype.slice.call(document.querySelectorAll(".pick"));
    var empty = document.getElementById("mine-empty");
    var body = document.getElementById("mine-body");
    var gridBox = document.getElementById("mine-grid");
    var status = document.getElementById("mine-status");
    var copyButton = document.getElementById("copy-link");
    var icsButton = document.getElementById("download-ics");
    var printButton = document.getElementById("print-mine");
    var clearButton = document.getElementById("clear-mine");
    var search = document.getElementById("class-search");
    var searchCount = document.getElementById("search-count");
    var mineCount = document.getElementById("mine-count");
    if (!gridBox) return;

    try {
      var raw = new URL(window.location.href).searchParams.get("sections") || "";
      raw.split(",").forEach(function (id) {
        var clean = id.trim();
        if (byId[clean]) selected.add(clean);
      });
    } catch (error) {
      /* a file:// URL still works without a query string */
    }

    function selectedClasses() {
      return classes.filter(function (item) { return selected.has(item.section_id); });
    }

    function shareUrl() {
      var url = new URL(window.location.href);
      url.search = "";
      url.hash = "";
      var ids = Array.from(selected);
      if (ids.length > 0) url.searchParams.set("sections", ids.join(","));
      url.hash = "my-timetable";
      return url.href;
    }

    function writeUrl() {
      var url = new URL(window.location.href);
      var ids = Array.from(selected);
      if (ids.length > 0) url.searchParams.set("sections", ids.join(","));
      else url.searchParams.delete("sections");
      try { window.history.replaceState(null, "", url.href); } catch (error) { /* file:// */ }
    }

    var sayTimer = 0;
    function say(message) {
      if (!status) return;
      status.textContent = message;
      window.clearTimeout(sayTimer);
      sayTimer = window.setTimeout(function () { status.textContent = ""; }, 4000);
    }

    function buildGrid(list) {
      var days = grid.days || [];
      var start = grid.start;
      var end = grid.end;
      var slot = grid.slot_minutes || 30;
      var slots = Math.max(1, Math.round((end - start) / slot));
      var wrap = el("div", "timetable");
      wrap.style.gridTemplateColumns = "68px repeat(" + days.length + ", minmax(0, 1fr))";
      wrap.style.gridTemplateRows = "44px repeat(" + slots + ", 44px)";

      var corner = el("div", "cell corner");
      corner.style.gridColumn = "1";
      corner.style.gridRow = "1";
      wrap.appendChild(corner);

      days.forEach(function (day, index) {
        var cell = el("div", "cell day", day);
        cell.style.gridColumn = String(index + 2);
        cell.style.gridRow = "1";
        wrap.appendChild(cell);
      });

      for (var slotIndex = 0; slotIndex < slots; slotIndex += 1) {
        var row = slotIndex + 2;
        var label = el("div", "cell time", hhmm(start + slotIndex * slot));
        label.style.gridColumn = "1";
        label.style.gridRow = String(row);
        wrap.appendChild(label);
        for (var column = 0; column < days.length; column += 1) {
          var blank = el("div", "cell");
          blank.style.gridColumn = String(column + 2);
          blank.style.gridRow = String(row);
          wrap.appendChild(blank);
        }
      }

      list.forEach(function (item) {
        var column = days.indexOf(item.day);
        if (column < 0) return;
        var from = 2 + Math.round((item.start - start) / slot);
        var to = 2 + Math.round((item.end - start) / slot);
        if (to <= from) return;

        var unit = el("div", "unit");
        unit.style.gridColumn = String(column + 2);
        unit.style.gridRow = from + " / " + to;

        var block = el("div", "block");
        if (item.end - item.start <= slot) block.className += " block-short";
        block.style.background = item.color || "#e4e4e7";
        block.appendChild(el("span", "block-course", item.course_id));
        if (item.end - item.start > slot) {
          block.appendChild(el("span", "block-meta", hhmm(item.start) + "–" + hhmm(item.end) + " · " + item.room_id));
          block.appendChild(el("span", "block-meta", item.instructor || "—"));
        }

        var tip = el("span", "tip", [
          item.section_id + " · " + item.course_name,
          item.instructor || "No instructor",
          item.room_name || item.room_id,
          item.day + " " + hhmm(item.start) + "–" + hhmm(item.end),
        ].join("\\n"));

        unit.appendChild(block);
        unit.appendChild(tip);
        wrap.appendChild(unit);
      });

      return wrap;
    }

    function render() {
      boxes.forEach(function (box) {
        box.checked = selected.has(box.value);
        var row = box.closest("tr");
        if (row) row.classList.toggle("picked", box.checked);
      });

      var list = selectedClasses();
      if (empty) empty.hidden = list.length > 0;
      if (body) body.hidden = list.length === 0;
      if (mineCount) {
        mineCount.textContent = String(list.length);
        mineCount.hidden = list.length === 0;
      }
      if (gridBox) {
        gridBox.textContent = "";
        if (list.length > 0) gridBox.appendChild(buildGrid(list));
      }
      writeUrl();
    }

    function filterRows() {
      if (!search) return;
      var term = (search.value || "").trim().toLowerCase();
      var rows = document.querySelectorAll("#all-classes tbody tr");
      var shown = 0;
      Array.prototype.forEach.call(rows, function (row) {
        var match = term === "" || row.textContent.toLowerCase().indexOf(term) >= 0;
        row.hidden = !match;
        if (match) shown += 1;
      });
      if (searchCount) {
        searchCount.textContent = shown + " of " + rows.length + " classes";
      }
    }

    function parseDate(text) {
      var match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(text || "");
      if (!match) return null;
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
    }

    function localStamp(date, minutes) {
      return (
        date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) +
        "T" + pad(Math.floor(minutes / 60)) + pad(minutes % 60) + "00"
      );
    }

    function endOfDayStamp(date) {
      // DTSTART is a floating local time, so UNTIL must be floating too.
      return date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) + "T235959";
    }

    function buildIcs(list) {
      var dayNumbers = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      var termStart = parseDate(schedule.term_start);
      var termEnd = parseDate(schedule.term_end);
      if (!termStart) {
        termStart = new Date();
        termStart.setHours(12, 0, 0, 0);
        while (termStart.getDay() !== 1) termStart.setDate(termStart.getDate() + 1);
      }
      if (!termEnd) {
        termEnd = new Date(termStart);
        termEnd.setDate(termEnd.getDate() + 16 * 7 - 1);
      }

      var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\\.\\d{3}/, "");
      var lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Class Scheduler//EN",
        "CALSCALE:GREGORIAN",
      ];

      list.forEach(function (item) {
        var first = new Date(termStart);
        while (first.getDay() !== dayNumbers[item.day]) first.setDate(first.getDate() + 1);
        lines.push("BEGIN:VEVENT");
        lines.push("UID:" + icsText(item.section_id) + "@class-scheduler");
        lines.push("DTSTAMP:" + stamp);
        lines.push("DTSTART:" + localStamp(first, item.start));
        lines.push("DTEND:" + localStamp(first, item.end));
        lines.push("RRULE:FREQ=WEEKLY;UNTIL=" + endOfDayStamp(termEnd));
        lines.push("SUMMARY:" + icsText(item.course_name + " (" + item.section_id + ")"));
        lines.push("LOCATION:" + icsText(item.room_name || item.room_id));
        lines.push("DESCRIPTION:" + icsText("Instructor: " + (item.instructor || "—")));
        lines.push("END:VEVENT");
      });

      lines.push("END:VCALENDAR");
      return lines.map(fold).join("\\r\\n") + "\\r\\n";
    }

    boxes.forEach(function (box) {
      box.addEventListener("change", function () {
        if (box.checked) selected.add(box.value);
        else selected.delete(box.value);
        render();
      });
    });

    if (search) search.addEventListener("input", filterRows);
    if (clearButton) {
      clearButton.addEventListener("click", function () {
        selected.clear();
        render();
        say("Selection cleared.");
      });
    }

    if (copyButton) {
      copyButton.addEventListener("click", function () {
        var url = shareUrl();
        function fallback() { window.prompt("Copy this link:", url); }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () { say("Link copied."); }, fallback);
        } else {
          fallback();
        }
      });
    }

    if (icsButton) {
      icsButton.addEventListener("click", function () {
        var list = selectedClasses();
        if (list.length === 0) return;
        var blob = new Blob([buildIcs(list)], { type: "text/calendar;charset=utf-8" });
        var link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "my-timetable.ics";
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
        say("Calendar file downloaded.");
      });
    }

    if (printButton) {
      printButton.addEventListener("click", function () {
        document.body.classList.add("printing-mine");
        window.print();
      });
    }
    window.addEventListener("afterprint", function () {
      document.body.classList.remove("printing-mine");
    });

    render();
    filterRows();
  }

  function initAvailability(professors) {
    var form = document.getElementById("availability-form");
    if (!form) return;
    var select = document.getElementById("professor");
    var dayBoxes = Array.prototype.slice.call(document.querySelectorAll('input[name="day"]'));
    var from = document.getElementById("from");
    var to = document.getElementById("to");
    var error = document.getElementById("availability-error");
    var result = document.getElementById("availability-result");
    var code = document.getElementById("availability-code");
    var copy = document.getElementById("copy-code");

    function current() {
      return professors.filter(function (item) { return item.id === select.value; })[0];
    }

    function prefill() {
      var professor = current();
      if (!professor) return;
      dayBoxes.forEach(function (box) {
        box.checked = professor.days.indexOf(box.value) >= 0;
      });
      if (professor.start) from.value = professor.start;
      if (professor.end) to.value = professor.end;
    }

    select.addEventListener("change", prefill);
    try {
      var wanted = new URL(window.location.href).searchParams.get("p");
      if (wanted) select.value = wanted;
    } catch (error) { /* file:// */ }
    prefill();

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var days = dayBoxes.filter(function (box) { return box.checked; }).map(function (box) {
        return box.value;
      });
      if (days.length === 0) {
        error.hidden = false;
        error.textContent = "Tick at least one day.";
        return;
      }
      if (!from.value || !to.value) {
        error.hidden = false;
        error.textContent = "Choose a start and an end time.";
        return;
      }
      if (from.value >= to.value) {
        error.hidden = false;
        error.textContent = "The end time must be after the start time.";
        return;
      }
      error.hidden = true;
      code.value = select.value + "|" + days.join(",") + "|" + from.value + "|" + to.value;
      result.hidden = false;
      code.focus();
      code.select();
    });

    copy.addEventListener("click", function () {
      var text = code.value;
      function fallback() {
        code.focus();
        code.select();
        document.execCommand("copy");
        copy.textContent = "Copied";
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { copy.textContent = "Copied"; }, fallback);
      } else {
        fallback();
      }
    });
  }

  initTabs();
  var schedule = window.SCHEDULE;
  if (schedule) initReader(schedule);
  var professors = window.PROFESSORS;
  if (professors) initAvailability(professors);
})();
`;

// ---------------------------------------------------------------------------
// The availability page
// ---------------------------------------------------------------------------

function availabilityPage(data, generatedAt) {
  const school = data.settings.school_name || "";
  const term = data.settings.term_label || "";
  const professors = [...data.professorList].sort((a, b) => a.name.localeCompare(b.name));
  const gridDays = data.grid.days.length > 0 ? data.grid.days : DAYS;
  const payload = professors.map((professor) => ({
    id: professor.id,
    name: professor.name,
    days: professor.availability_days,
    start: professor.availability_start ? formatHhmm(professor.availability_start) : "",
    end: professor.availability_end ? formatHhmm(professor.availability_end) : "",
  }));

  return tidy(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tell us when you can teach${school ? ` · ${escapeHtml(school)}` : ""}</title>
<link rel="stylesheet" href="assets/site.css">
<script>window.PROFESSORS = ${JSON.stringify(payload).replace(/</g, "\\u003c")};</script>
<script src="assets/site.js" defer></script>
</head>
<body>
<div class="wrap">
  <header class="site-head">
    ${school ? `<p class="eyebrow">${escapeHtml(school)}</p>` : ""}
    <h1>Tell us when you can teach</h1>
    <p class="updated">${escapeHtml(term || "Availability")} · no login, nothing is saved on this page</p>
  </header>

  <section class="page-section">
    <div class="card narrow">
      <form id="availability-form">
        <div class="field">
          <label for="professor">Your name</label>
          <select id="professor" required>
            ${professors
              .map(
                (professor) =>
                  `<option value="${escapeHtml(professor.id)}">${escapeHtml(
                    professor.name
                  )} (${escapeHtml(professor.id)})</option>`
              )
              .join("")}
          </select>
        </div>

        <fieldset>
          <legend>Days you can teach</legend>
          <div class="day-row">
            ${gridDays.map(
              (day) => `<label class="day-check"><input type="checkbox" name="day" value="${day}"> ${day}</label>`
            ).join("")}
          </div>
        </fieldset>

        <div class="field">
          <label for="from">From</label>
          <input type="time" id="from" value="09:00" required>
        </div>
        <div class="field">
          <label for="to">Until</label>
          <input type="time" id="to" value="17:00" required>
        </div>

        <p id="availability-error" class="error" hidden></p>
        <button class="btn btn-primary" type="submit">Build my code</button>
      </form>

      <div id="availability-result" hidden>
        <p><strong>Copy this code and send it to the registrar.</strong></p>
        <div class="field">
          <textarea id="availability-code" rows="2" readonly></textarea>
        </div>
        <button id="copy-code" class="btn" type="button">Copy code</button>
      </div>
    </div>
  </section>

  <p class="muted">This form runs entirely in your browser. It does not send or save anything; the code is the only thing to share.</p>
  <p><a href="index.html">Back to the timetable</a></p>

  <footer class="site-foot">
    Published ${escapeHtml(generatedAt.toLocaleString([], { dateStyle: "long", timeStyle: "short" }))} from Class Scheduler.
  </footer>
</div>
</body>
</html>`);
}

// ---------------------------------------------------------------------------
// The timetable page
// ---------------------------------------------------------------------------

/** Build every file the reader site needs, as { path: text }. */
export function buildSite({ data, placements, generatedAt = new Date() }) {
  const rows = sortRows(placements);
  const colors = colorMap(rows);
  const rooms = new Set(rows.map((row) => row.room_id));
  const school = data.settings.school_name || "";
  const term = data.settings.term_label || "Class timetable";
  const heading = school ? `${term} timetable` : "Class timetable";
  const dates =
    data.settings.term_start && data.settings.term_end
      ? `${data.settings.term_start} – ${data.settings.term_end}`
      : "";
  const updated = generatedAt.toLocaleString([], { dateStyle: "long", timeStyle: "short" });

  const summary = [
    `${rows.length} class${rows.length === 1 ? "" : "es"}`,
    `${rooms.size} room${rooms.size === 1 ? "" : "s"}`,
    dates,
  ]
    .filter(Boolean)
    .join(" · ");

  const professors = groupRows(
    rows.filter((row) => row.instructor !== ""),
    (row) => row.instructor
  );
  const byRoom = groupRows(rows, (row) => row.room_name || row.room_id);
  const unassigned = rows.filter((row) => row.instructor === "");

  const payload = {
    term_start: data.settings.term_start || "",
    term_end: data.settings.term_end || "",
    grid: {
      days: data.grid.days,
      start: data.grid.start,
      end: data.grid.end,
      slot_minutes: data.grid.slot_minutes,
    },
    classes: rows.map((row) => ({
      section_id: row.section_id,
      course_id: row.course_id,
      course_name: row.course_name,
      instructor: row.instructor,
      room_id: row.room_id,
      room_name: row.room_name,
      day: row.day,
      start: row.start,
      end: row.end,
      color: colors.get(row.course_id) || "#e4e4e7",
    })),
  };

  const body = rows.length === 0
    ? `<div class="empty">No classes have been published yet.</div>`
    : `<section class="page-section" id="timetable">
        <h2>Timetable</h2>
        <div class="card scroll-x">${timetableHtml(data.grid, rows, { colors })}</div>
      </section>

      <section class="page-section" id="my-timetable">
        <h2>My timetable</h2>
        <div class="card">
          <p id="mine-empty" class="muted">Tick classes under <a href="#all-classes">All classes</a> to build your own week.</p>
          <div id="mine-body" hidden>
            <div class="tools">
              <button type="button" class="btn" id="copy-link">Copy link</button>
              <button type="button" class="btn" id="download-ics">Download .ics</button>
              <button type="button" class="btn" id="print-mine">Print</button>
              <button type="button" class="btn" id="clear-mine">Clear</button>
              <span id="mine-status" class="muted" role="status"></span>
            </div>
            <div id="mine-grid" class="scroll-x"></div>
          </div>
        </div>
      </section>

      <section class="page-section" id="all-classes">
        <h2>All classes</h2>
        <div class="tools">
          <input id="class-search" type="search" placeholder="Search course, section, instructor or room" autocomplete="off" aria-label="Search classes">
          <span id="search-count" class="muted"></span>
        </div>
        ${classTable(rows, { picker: true })}
      </section>

      <section class="page-section" id="professors">
        <h2>By professor</h2>
        ${professors
          .map(
            ([name, list]) => `<div class="person">
              <h3>${escapeHtml(name)} <span class="count">· ${list.length} class${list.length === 1 ? "" : "es"}</span></h3>
              ${classTable(list, { instructor: false, room: true })}
            </div>`
          )
          .join("")}
        ${
          unassigned.length > 0
            ? `<div class="person">
                <h3>No instructor <span class="count">· ${unassigned.length}</span></h3>
                ${classTable(unassigned, { instructor: false, room: true })}
              </div>`
            : ""
        }
      </section>

      <section class="page-section" id="rooms">
        <h2>By room</h2>
        ${byRoom
          .map(
            ([name, list]) => `<div class="person">
              <h3>${escapeHtml(name)} <span class="count">· ${list.length} class${list.length === 1 ? "" : "es"}</span></h3>
              ${classTable(list, { instructor: true, room: false })}
            </div>`
          )
          .join("")}
      </section>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(heading)}${school ? ` · ${escapeHtml(school)}` : ""}</title>
<link rel="stylesheet" href="assets/site.css">
<script>window.SCHEDULE = ${JSON.stringify(payload).replace(/</g, "\\u003c")};</script>
<script src="assets/site.js" defer></script>
</head>
<body>
<div class="wrap">
  <header class="site-head">
    ${school ? `<p class="eyebrow">${escapeHtml(school)}</p>` : ""}
    <h1>${escapeHtml(heading)}</h1>
    <p class="updated">Updated ${escapeHtml(updated)} · ${escapeHtml(summary)}</p>
  </header>

  <nav class="jump" aria-label="Timetable views">
    <a href="#timetable" data-view="timetable">Timetable</a>
    <a href="#my-timetable" data-view="my-timetable">My timetable<span id="mine-count" class="tab-count" hidden></span></a>
    <a href="#all-classes" data-view="all-classes">All classes</a>
    <a href="#professors" data-view="professors">By professor</a>
    <a href="#rooms" data-view="rooms">By room</a>
  </nav>

  ${body}

  <footer class="site-foot">
    Published from Class Scheduler. Times are local. This page is static — it has no login and cannot change any data.
    ${data.professorList.length > 0 ? `Professors: <a href="availability.html">share your availability</a>.` : ""}
  </footer>
</div>
</body>
</html>
`;

  return {
    "index.html": tidy(html),
    "schedule.html": tidy(html),
    "availability.html": availabilityPage(data, generatedAt),
    "assets/site.css": tidy(SITE_CSS),
    "assets/site.js": tidy(SITE_JS),
  };
}
