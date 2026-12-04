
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
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\r?\n/g, "\\n");
  }

  function fold(line) {
    var parts = [];
    var rest = line;
    while (rest.length > 73) {
      parts.push(rest.slice(0, 73));
      rest = " " + rest.slice(73);
    }
    parts.push(rest);
    return parts.join("\r\n");
  }

  var ICON_ROOM = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.5 8 2l5.5 4.5"/><path d="M4 6v7h8V6"/><path d="M6.5 13V9.5h3V13"/></svg>';
  var ICON_CLOCK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.3"/></svg>';
  var ICON_USER = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5.5" r="2.5"/><path d="M3.5 13c.4-2.4 2.2-3.8 4.5-3.8s4.1 1.4 4.5 3.8"/></svg>';
  var ICON_PRINT = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 6V2.5h7V6"/><path d="M4.5 11.5H3A1.5 1.5 0 0 1 1.5 10V7.5A1.5 1.5 0 0 1 3 6h10a1.5 1.5 0 0 1 1.5 1.5V10a1.5 1.5 0 0 1-1.5 1.5h-1.5"/><path d="M4.5 9h7v4.5h-7z"/></svg>';

  var STORAGE_KEY = "class-scheduler-data-v1";
  var DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var PALETTE = [
    "#c7d2fe", "#bbf7d0", "#fde68a", "#fecaca", "#bae6fd", "#ddd6fe",
    "#fbcfe8", "#d9f99d", "#fed7aa", "#a7f3d0", "#e9d5ff", "#bfdbfe"
  ];

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toMinutes(text) {
    var match = /^(\d{1,2}):(\d{2})$/.exec(String(text || "").trim());
    if (!match) return NaN;
    var hours = Number(match[1]);
    var minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return NaN;
    return hours * 60 + minutes;
  }

  function byId(list, id) {
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function setTimeValue(select, value) {
    if (!select) return;
    var text = String(value || "");
    if (!text) return;
    var found = false;
    for (var i = 0; i < select.options.length; i += 1) {
      if (select.options[i].value === text) {
        found = true;
        break;
      }
    }
    if (!found) {
      var option = document.createElement("option");
      option.value = text;
      option.textContent = text;
      select.appendChild(option);
    }
    select.value = text;
  }

  function uid(prefix) {
    return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  }

  var YEARS = ["1st Year", "2nd Year", "3rd Year", "4th Year"];
  var TERMS = ["1st Semester", "2nd Semester", "Summer"];
  var CLASS_TYPES = ["LEC", "LAB"];
  var CATEGORIES = ["MAJOR", "MINOR"];
  var ACTIVE_SECTION_KEY = "class-scheduler-section-v1";
  var THEME_KEY = "class-scheduler-theme-v1";
  var PALETTE_KEY = "class-scheduler-palette-v1";
  var PALETTES = {
    spcf: { label: "SPCF Blue & Gold" },
    indigo: { label: "Classic Indigo" },
    emerald: { label: "Emerald Green" },
    crimson: { label: "Crimson" }
  };

  function blankData() {
    return { version: 2, professors: [], sections: [], subjects: [], rooms: [], assignments: [] };
  }

  function cleanDays(value) {
    var source = Array.isArray(value) ? value : [];
    var days = [];
    DAYS.forEach(function (day) {
      if (source.indexOf(day) >= 0) days.push(day);
    });
    return days;
  }

  function normalizeData(raw) {
    var out = blankData();
    if (!raw || typeof raw !== "object") return out;

    (Array.isArray(raw.professors) ? raw.professors : []).forEach(function (item) {
      if (!item || typeof item !== "object") return;
      var name = String(item.name || "").trim();
      if (!name) return;
      out.professors.push({
        id: String(item.id || uid("p")),
        name: name,
        days: cleanDays(item.days || item.available_days),
        start: String(item.start || item.available_start || ""),
        end: String(item.end || item.available_end || "")
      });
    });

    (Array.isArray(raw.sections) ? raw.sections : []).forEach(function (item) {
      if (!item || typeof item !== "object") return;
      var name = String(item.name || item.section_name || "").trim();
      if (!name) return;
      var year = String(item.year || "");
      var term = String(item.term || item.term_label || "").trim();
      out.sections.push({
        id: String(item.id || uid("sec")),
        name: name,
        program: String(item.program || "").trim(),
        year: YEARS.indexOf(year) >= 0 ? year : "1st Year",
        term: term
      });
    });

    var legacySectionId = "";
    var rawAssignments = Array.isArray(raw.assignments) ? raw.assignments : [];
    if (out.sections.length === 0 && rawAssignments.length > 0) {
      legacySectionId = "sec-unassigned";
      out.sections.push({
        id: legacySectionId,
        name: "Unassigned",
        program: "",
        year: "1st Year",
        term: ""
      });
    }

    (Array.isArray(raw.subjects) ? raw.subjects : []).forEach(function (item) {
      if (!item || typeof item !== "object") return;
      var code = String(item.code || item.subject_id || "").trim();
      var name = String(item.name || item.course_name || "").trim();
      if (!code || !name) return;
      out.subjects.push({
        id: String(item.id || uid("s")),
        code: code,
        name: name,
        professor_id: String(item.professor_id || "")
      });
    });

    (Array.isArray(raw.rooms) ? raw.rooms : []).forEach(function (item) {
      if (!item || typeof item !== "object") return;
      var name = String(item.name || item.room_name || "").trim();
      if (!name) return;
      var capacity = Number(item.capacity);
      out.rooms.push({
        id: String(item.id || uid("r")),
        name: name,
        capacity: Number.isFinite(capacity) && capacity > 0 ? Math.floor(capacity) : null
      });
    });

    function keepProfessor(id) {
      return out.professors.some(function (item) { return item.id === id; }) ? id : "";
    }
    function keepSection(id) {
      return out.sections.some(function (item) { return item.id === id; }) ? id : "";
    }
    function keepSubject(id) {
      return out.subjects.some(function (item) { return item.id === id; }) ? id : "";
    }
    function keepRoom(id) {
      return out.rooms.some(function (item) { return item.id === id; }) ? id : "";
    }

    out.subjects.forEach(function (item) {
      item.professor_id = keepProfessor(item.professor_id);
    });

    rawAssignments.forEach(function (item) {
      if (!item || typeof item !== "object") return;
      var sectionId = keepSection(String(item.section_id || "")) || legacySectionId;
      var subjectId = keepSubject(String(item.subject_id || ""));
      var professorId = keepProfessor(String(item.professor_id || ""));
      var roomId = keepRoom(String(item.room_id || ""));
      var day = String(item.day || "");
      var start = String(item.start || "");
      var end = String(item.end || "");
      var classType = String(item.class_type || "").toUpperCase();
      var category = String(item.category || "").toUpperCase();
      if (!sectionId || !subjectId || !roomId) return;
      if (DAYS.indexOf(day) < 0) return;
      if (!(toMinutes(start) < toMinutes(end))) return;
      out.assignments.push({
        id: String(item.id || uid("a")),
        section_id: sectionId,
        subject_id: subjectId,
        class_type: CLASS_TYPES.indexOf(classType) >= 0 ? classType : "LEC",
        category: CATEGORIES.indexOf(category) >= 0 ? category : "MAJOR",
        professor_id: professorId,
        room_id: roomId,
        day: day,
        start: start,
        end: end
      });
    });

    return out;
  }

  function loadData() {
    var raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      raw = null;
    }
    if (raw !== null) {
      try {
        return normalizeData(JSON.parse(raw));
      } catch (error) {
        return blankData();
      }
    }
    if (window.SCHEDULER_SEED) return normalizeData(window.SCHEDULER_SEED);
    return blankData();
  }

  function saveData(data) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (error) {
      return false;
    }
  }

  function colorFor(code) {
    var text = String(code || "");
    var total = 0;
    for (var i = 0; i < text.length; i += 1) total = (total * 31 + text.charCodeAt(i)) >>> 0;
    return PALETTE[total % PALETTE.length];
  }

  function edgeFor(hex) {
    var value = String(hex || "").replace("#", "");
    if (value.length !== 6) return "rgba(15, 23, 42, .35)";
    var factor = 0.7;
    var parts = [0, 2, 4].map(function (index) {
      var channel = parseInt(value.slice(index, index + 2), 16);
      if (!Number.isFinite(channel)) channel = 0;
      var mixed = Math.round(channel * factor);
      return ("0" + mixed.toString(16)).slice(-2);
    });
    return "#" + parts.join("");
  }

  function readSetting(key) {
    try { return window.localStorage.getItem(key) || ""; } catch (error) { return ""; }
  }

  function saveSetting(key, value) {
    try { window.localStorage.setItem(key, value); } catch (error) { /* private mode */ }
  }

  function initTheme() {
    var root = document.documentElement;
    var toggle = document.getElementById("theme-toggle");
    var icon = document.getElementById("theme-toggle-icon");
    var paletteToggle = document.getElementById("palette-toggle");
    var paletteLabel = document.getElementById("palette-label");
    var menu = document.getElementById("palette-menu");
    var options = Array.prototype.slice.call(document.querySelectorAll(".palette-option"));
    var palette = root.getAttribute("data-palette") || readSetting(PALETTE_KEY) || "spcf";
    if (!PALETTES[palette]) palette = "spcf";
    root.setAttribute("data-palette", palette);

    function paintTheme() {
      var dark = root.getAttribute("data-theme") === "dark";
      if (toggle) {
        toggle.setAttribute("aria-pressed", dark ? "true" : "false");
        toggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
        toggle.title = dark ? "Switch to light mode" : "Switch to dark mode";
      }
      if (icon) icon.textContent = dark ? "☀️" : "🌙";
    }

    function paintPalette() {
      var info = PALETTES[palette] || PALETTES.spcf;
      if (paletteLabel) paletteLabel.textContent = info.label;
      options.forEach(function (button) {
        var selected = button.getAttribute("data-palette") === palette;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-selected", selected ? "true" : "false");
      });
    }

    function closeMenu() {
      if (!menu || !paletteToggle) return;
      menu.hidden = true;
      paletteToggle.setAttribute("aria-expanded", "false");
    }

    if (toggle) {
      toggle.addEventListener("click", function () {
        var dark = root.getAttribute("data-theme") === "dark";
        root.setAttribute("data-theme", dark ? "light" : "dark");
        saveSetting(THEME_KEY, dark ? "light" : "dark");
        paintTheme();
      });
    }

    if (paletteToggle && menu) {
      paletteToggle.addEventListener("click", function () {
        var open = menu.hidden;
        menu.hidden = !open;
        paletteToggle.setAttribute("aria-expanded", open ? "true" : "false");
        if (open) {
          var active = menu.querySelector(".palette-option.is-selected") || menu.querySelector(".palette-option");
          if (active) active.focus();
        }
      });
    }

    options.forEach(function (button) {
      button.addEventListener("click", function () {
        var next = button.getAttribute("data-palette");
        if (!PALETTES[next]) return;
        palette = next;
        root.setAttribute("data-palette", palette);
        saveSetting(PALETTE_KEY, palette);
        paintPalette();
        closeMenu();
        if (paletteToggle) paletteToggle.focus();
      });
    });

    document.addEventListener("click", function (event) {
      if (!menu || menu.hidden) return;
      if (event.target.closest && event.target.closest(".palette-picker")) return;
      closeMenu();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeMenu();
    });

    paintTheme();
    paintPalette();
  }

  function minutesText(value) {
    return Number.isFinite(value) ? hhmm(value) : "--:--";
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

  function initReader(state) {
    var selected = new Set();
    var empty = document.getElementById("mine-empty");
    var mineBody = document.getElementById("mine-body");
    var gridBox = document.getElementById("mine-grid");
    var status = document.getElementById("mine-status");
    var copyButton = document.getElementById("copy-link");
    var icsButton = document.getElementById("download-ics");
    var printButton = document.getElementById("print-mine");
    var clearButton = document.getElementById("clear-mine");
    var search = document.getElementById("class-search");
    var searchCount = document.getElementById("search-count");
    var mineCount = document.getElementById("mine-count");
    var classesView = document.getElementById("classes-view");
    var timetableBox = document.getElementById("timetable-view");
    var professorsView = document.getElementById("professors-view");
    var roomsView = document.getElementById("rooms-view");
    if (!gridBox || !classesView || !timetableBox) return { render: function () {} };

    var sectionPicker = document.getElementById("section-picker");
    var sectionSearch = document.getElementById("section-picker-search");
    var sidebar = document.getElementById("section-sidebar");
    var rail = document.getElementById("section-rail");

    var activeSectionId = "";
    try {
      activeSectionId = window.localStorage.getItem(ACTIVE_SECTION_KEY) || "";
    } catch (error) {
      activeSectionId = "";
    }

    function yearRank(year) {
      var index = YEARS.indexOf(year);
      return index < 0 ? 99 : index;
    }

    function sortedSections() {
      return state.sections.slice().sort(function (a, b) {
        return yearRank(a.year) - yearRank(b.year) || a.name.localeCompare(b.name);
      });
    }

    function activeSection() {
      var found = byId(state.sections, activeSectionId);
      if (found) return found;
      var list = sortedSections();
      return list.length > 0 ? list[0] : null;
    }

    function setActiveSection(id) {
      activeSectionId = id;
      try { window.localStorage.setItem(ACTIVE_SECTION_KEY, id); } catch (error) { /* private mode */ }
      renderSectionPicker();
      renderTimetable();
    }

    try {
      var raw = new URL(window.location.href).searchParams.get("sections") || "";
      raw.split(",").forEach(function (id) {
        var clean = id.trim();
        if (clean) selected.add(clean);
      });
    } catch (error) {
      /* a file:// URL still works without a query string */
    }

    function infoFor(assignment) {
      var subject = byId(state.subjects, assignment.subject_id);
      var section = byId(state.sections, assignment.section_id);
      var professor = byId(state.professors, assignment.professor_id);
      var room = byId(state.rooms, assignment.room_id);
      return {
        code: subject ? subject.code : "Class",
        name: subject ? subject.name : "",
        section: section ? section.name : "Unassigned",
        classType: assignment.class_type === "LAB" ? "LAB" : "LEC",
        category: assignment.category === "MINOR" ? "MINOR" : "MAJOR",
        professor: professor ? professor.name : "FACULTY TBD",
        room: room ? room.name : "No room"
      };
    }

    function selectedAssignments() {
      return state.assignments.filter(function (item) { return selected.has(item.id); });
    }

    function emptyState(title, text, href, label) {
      var extra = href ? '<p><a href="' + href + '">' + esc(label) + '</a></p>' : "";
      return '<div class="empty-state"><strong>' + esc(title) + '</strong><p>' + esc(text) + '</p>' + extra + '</div>';
    }

    function shareUrl() {
      var url = new URL(window.location.href);
      url.search = "";
      url.hash = "";
      var ids = selectedAssignments().map(function (item) { return item.id; });
      if (ids.length > 0) url.searchParams.set("sections", ids.join(","));
      url.hash = "my-timetable";
      return url.href;
    }

    function writeUrl() {
      var url = new URL(window.location.href);
      var ids = selectedAssignments().map(function (item) { return item.id; });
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
      var start = Infinity;
      var end = -Infinity;
      list.forEach(function (item) {
        var from = toMinutes(item.start);
        var to = toMinutes(item.end);
        if (Number.isFinite(from) && from < start) start = from;
        if (Number.isFinite(to) && to > end) end = to;
      });
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;

      start = Math.floor(start / 30) * 30;
      end = Math.ceil(end / 30) * 30;
      var slot = 30;
      var slots = Math.max(1, Math.round((end - start) / slot));
      var wrap = el("div", "timetable");
      wrap.style.gridTemplateColumns = "68px repeat(" + DAYS.length + ", minmax(0, 1fr))";
      wrap.style.gridTemplateRows = "44px repeat(" + slots + ", 44px)";

      var corner = el("div", "cell corner");
      corner.style.gridColumn = "1";
      corner.style.gridRow = "1";
      wrap.appendChild(corner);

      DAYS.forEach(function (day, index) {
        var cell = el("div", "cell day", day);
        cell.style.gridColumn = String(index + 2);
        cell.style.gridRow = "1";
        wrap.appendChild(cell);
      });

      for (var slotIndex = 0; slotIndex < slots; slotIndex += 1) {
        var row = slotIndex + 2;
        var label = el("div", "cell time", minutesText(start + slotIndex * slot));
        label.style.gridColumn = "1";
        label.style.gridRow = String(row);
        wrap.appendChild(label);
        for (var column = 0; column < DAYS.length; column += 1) {
          var blank = el("div", "cell");
          blank.style.gridColumn = String(column + 2);
          blank.style.gridRow = String(row);
          wrap.appendChild(blank);
        }
      }

      list.forEach(function (item) {
        var column = DAYS.indexOf(item.day);
        if (column < 0) return;
        var from = 2 + Math.round((toMinutes(item.start) - start) / slot);
        var to = 2 + Math.round((toMinutes(item.end) - start) / slot);
        if (to <= from) return;
        var info = infoFor(item);

        var unit = el("div", "unit");
        unit.style.gridColumn = String(column + 2);
        unit.style.gridRow = from + " / " + to;

        var block = el("div", "block");
        if (to - from <= 1) block.className += " block-short";
        block.style.background = colorFor(info.code);
        block.appendChild(el("span", "block-course", info.code));
        if (to - from > 1) {
          block.appendChild(el("span", "block-meta", item.start + "-" + item.end));
          block.appendChild(el("span", "block-meta", info.room));
          block.appendChild(el("span", "block-meta", info.professor));
        }

        var tip = el("span", "tip", [
          info.code + " · " + info.name,
          info.professor,
          info.room,
          item.day + " " + item.start + "-" + item.end
        ].join("\n"));

        unit.appendChild(block);
        unit.appendChild(tip);
        wrap.appendChild(unit);
      });

      return wrap;
    }

    function assignmentTable(list, options) {
      options = options || {};
      var withPicker = Boolean(options.picker);
      var withProfessor = options.professor !== false;
      var withRoom = options.room !== false;
      var head = "<tr>" +
        (withPicker ? '<th class="pick-cell"></th>' : "") +
        "<th>Course</th><th>Section</th><th>Tags</th>" +
        (withProfessor ? "<th>Professor</th>" : "") +
        (withRoom ? "<th>Room</th>" : "") +
        "<th>Day</th><th>Time</th></tr>";

      var bodyRows = list.map(function (item) {
        var info = infoFor(item);
        var course = "<strong>" + esc(info.code) + "</strong>" +
          (info.name ? '<br><span class="muted">' + esc(info.name) + "</span>" : "");
        var badges = '<span class="role-badge ' + info.classType.toLowerCase() + '">' + esc(info.classType) + "</span> " +
          '<span class="role-badge ' + info.category.toLowerCase() + '">' + esc(info.category) + "</span>";
        var picker = withPicker
          ? '<td class="pick-cell"><input type="checkbox" class="pick" value="' + esc(item.id) + '"' +
            (selected.has(item.id) ? " checked" : "") +
            ' aria-label="Add ' + esc(info.code) + ' to my timetable"></td>'
          : "";
        return "<tr" + (selected.has(item.id) ? ' class="picked"' : "") + ">" + picker +
          "<td>" + course + "</td>" +
          "<td>" + esc(info.section) + "</td>" +
          "<td>" + badges + "</td>" +
          (withProfessor ? "<td>" + esc(info.professor) + "</td>" : "") +
          (withRoom ? "<td>" + esc(info.room) + "</td>" : "") +
          "<td>" + esc(item.day) + "</td>" +
          '<td class="nowrap">' + esc(item.start) + "-" + esc(item.end) + "</td>" +
          "</tr>";
      }).join("");

      return '<div class="scroll-x"><table class="table"><thead>' + head +
        "</thead><tbody>" + bodyRows + "</tbody></table></div>";
    }

    function renderSectionPicker() {
      if (!sectionPicker) return;
      var active = activeSection();
      if (active) activeSectionId = active.id;
      var list = sortedSections();
      if (list.length === 0) {
        sectionPicker.innerHTML = '<p class="section-sidebar-empty">No sections yet. Add one in Manage Data.</p>';
        return;
      }
      var html = "";
      YEARS.forEach(function (year) {
        var group = list.filter(function (item) { return item.year === year; });
        if (group.length === 0) return;
        html += '<h3 class="year-heading">' + esc(year.toUpperCase()) + "</h3>";
        group.forEach(function (item) {
          html += '<button type="button" class="section-card' +
            (item.id === activeSectionId ? " is-active" : "") +
            '" data-section-id="' + esc(item.id) + '">' +
            '<span class="section-card-main"><span class="section-card-name">' + esc(item.name) + "</span>" +
            '<span class="section-card-program">' + esc(item.program || "Program not set") +
            (item.term ? " · " + esc(item.term) : "") + "</span></span>" +
            '<span class="year-badge">' + esc(item.year) + "</span>" +
            "</button>";
        });
      });
      sectionPicker.innerHTML = html;
      applySectionFilter();
    }

    function applySectionFilter() {
      if (!sectionPicker) return;
      var term = sectionSearch ? sectionSearch.value.trim().toLowerCase() : "";
      var cards = sectionPicker.querySelectorAll(".section-card");
      var shown = 0;
      Array.prototype.forEach.call(cards, function (card) {
        var match = term === "" || card.textContent.toLowerCase().indexOf(term) >= 0;
        card.hidden = !match;
        if (match) shown += 1;
      });
      var headings = sectionPicker.querySelectorAll(".year-heading");
      Array.prototype.forEach.call(headings, function (heading) {
        var node = heading.nextElementSibling;
        var any = false;
        while (node && node.className !== "year-heading") {
          if (node.classList && node.classList.contains("section-card") && !node.hidden) {
            any = true;
            break;
          }
          node = node.nextElementSibling;
        }
        heading.hidden = term !== "" && !any;
      });
      var empty = sectionPicker.querySelector(".section-filter-empty");
      if (term !== "" && shown === 0) {
        if (!empty) {
          empty = el("p", "section-sidebar-empty section-filter-empty", "No sections match.");
          sectionPicker.appendChild(empty);
        }
      } else if (empty) {
        empty.remove();
      }
    }

    function clockLabel(minutes) {
      var hours = Math.floor(minutes / 60);
      var mins = minutes % 60;
      var suffix = hours >= 12 ? "PM" : "AM";
      var hour = hours % 12;
      if (hour === 0) hour = 12;
      return pad(hour) + ":" + pad(mins) + " " + suffix;
    }

    function clockRange(start, end) {
      function part(minutes) {
        var hours = Math.floor(minutes / 60);
        var mins = minutes % 60;
        var hour = hours % 12;
        if (hour === 0) hour = 12;
        return { time: hour + ":" + pad(mins), suffix: hours >= 12 ? "PM" : "AM" };
      }
      var from = part(start);
      var to = part(end);
      if (from.suffix === to.suffix) return from.time + "–" + to.time + " " + from.suffix;
      return from.time + " " + from.suffix + "–" + to.time + " " + to.suffix;
    }

    function classBlock(item) {
      var info = infoFor(item);
      var start = toMinutes(item.start);
      var end = toMinutes(item.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return "";
      var from = Math.max(420, Math.min(1260, start));
      var to = Math.max(420, Math.min(1260, end));
      if (to <= from) return "";
      var label = info.code + " · " + info.name + " · " + info.classType + " / " + info.category +
        " · " + info.room + " · " + clockLabel(start) + "-" + clockLabel(end) + " · " + info.professor;
      var bg = colorFor(info.code);
      var span = to - from;
      var compact = span < 45 ? " is-short" : span < 75 ? " is-tight" : "";
      return '<div class="class-block' + compact + '" style="top:' + (from - 420) + "px;height:" + (to - from) +
        "px;--class-bg:" + bg + ";--class-edge:" + edgeFor(bg) + '" title="' + esc(label) + '">' +
        '<div class="class-block-head"><span class="class-block-code">' + esc(info.code) + "</span>" +
          '<span class="class-badges">' +
            '<span class="role-badge ' + info.classType.toLowerCase() + '">' + esc(info.classType) + "</span>" +
            '<span class="role-badge ' + info.category.toLowerCase() + '">' + esc(info.category) + "</span>" +
          "</span></div>" +
        '<div class="class-block-details">' +
          '<span class="class-line">' + ICON_ROOM + "<span>" + esc(info.room) + "</span></span>" +
          '<span class="class-line">' + ICON_CLOCK + "<span>" + esc(clockRange(start, end)) + "</span></span>" +
          '<span class="class-line class-block-prof">' + ICON_USER + "<span>" + esc(info.professor) + "</span></span>" +
        "</div>" +
        "</div>";
    }

    function buildSectionGrid(list) {
      var first = 7 * 60;
      var last = 21 * 60;
      var times = "";
      for (var minute = first; minute < last; minute += 30) {
        times += '<div class="schedule-time' + (minute % 60 === 0 ? " is-hour" : "") + '">' +
          clockLabel(minute) + "</div>";
      }
      var heads = DAYS.map(function (day) { return "<div>" + day + "</div>"; }).join("");
      var columns = DAYS.map(function (day) {
        var blocks = list
          .filter(function (item) { return item.day === day; })
          .sort(function (a, b) { return toMinutes(a.start) - toMinutes(b.start); })
          .map(classBlock)
          .join("");
        return '<div class="schedule-day">' + blocks + "</div>";
      }).join("");
      return '<div class="schedule-scroll"><div class="schedule">' +
        '<div class="schedule-top"><div class="schedule-top-gutter">Time</div>' +
        '<div class="schedule-days-head">' + heads + "</div>" +
        '<div class="schedule-top-gutter">Time</div></div>' +
        '<div class="schedule-body">' +
        '<div class="schedule-times">' + times + "</div>" +
        '<div class="schedule-days">' + columns + "</div>" +
        '<div class="schedule-times">' + times + "</div>" +
        "</div></div></div>";
    }

    function renderTimetable() {
      if (!timetableBox) return;
      var section = activeSection();
      if (!section) {
        timetableBox.innerHTML = emptyState(
          "No sections yet",
          "Create a section in Manage Data, then add classes to it.",
          "#manage-data",
          "Open Manage Data"
        );
        return;
      }
      activeSectionId = section.id;
      var list = state.assignments.filter(function (item) { return item.section_id === section.id; });
      var header = '<div class="schedule-card-head"><div class="schedule-head"><h2>' + esc(section.name) +
        " — Full Class Schedule</h2>" +
        "<p>Program: " + esc(section.program || "—") + " • Year Level: " + esc(section.year) +
        " • Term: " + esc(section.term || "—") + "</p></div>" +
        '<button type="button" class="btn btn-print" id="print-timetable">' + ICON_PRINT +
        "<span>Print / Save PDF</span></button></div>";
      var note = list.length === 0
        ? '<p class="muted section-note">No classes assigned to this section yet.</p>'
        : "";
      timetableBox.innerHTML = '<div class="schedule-card">' + header + note + buildSectionGrid(list) + "</div>";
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

    function renderAllClasses() {
      if (state.assignments.length === 0) {
        classesView.innerHTML = emptyState(
          "No classes yet",
          "Add classes in Manage Data to see them here.",
          "#manage-data",
          "Open Manage Data"
        );
      } else {
        classesView.innerHTML = assignmentTable(state.assignments, { picker: true });
      }
      filterRows();
    }

    function renderGroups(kind) {
      var container = kind === "professors" ? professorsView : roomsView;
      var items = kind === "professors" ? state.professors : state.rooms;
      var key = kind === "professors" ? "professor_id" : "room_id";
      var unassigned = kind === "professors"
        ? state.assignments.filter(function (assignment) { return !assignment.professor_id; })
        : [];
      if (items.length === 0 && unassigned.length === 0) {
        container.innerHTML = emptyState(
          kind === "professors" ? "No professors yet" : "No rooms yet",
          "Add them in Manage Data.",
          "#manage-data",
          "Open Manage Data"
        );
        return;
      }

      var sorted = items.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
      var html = sorted.map(function (item) {
        var list = state.assignments.filter(function (assignment) { return assignment[key] === item.id; });
        var meta = list.length + " class" + (list.length === 1 ? "" : "es");
        var body = list.length === 0
          ? '<p class="muted">No classes yet.</p>'
          : assignmentTable(list, { professor: kind !== "professors", room: kind !== "rooms" });
        return '<div class="person"><h3>' + esc(item.name) +
          ' <span class="count">· ' + meta + "</span></h3>" + body + "</div>";
      }).join("");

      if (unassigned.length > 0) {
        html += '<div class="person"><h3>FACULTY TBD <span class="count">· ' + unassigned.length +
          " class" + (unassigned.length === 1 ? "" : "es") + "</span></h3>" +
          assignmentTable(unassigned, { professor: false }) + "</div>";
      }
      container.innerHTML = html;
    }

    function renderPersonal() {
      var list = selectedAssignments();
      if (empty) empty.hidden = list.length > 0;
      if (mineBody) mineBody.hidden = list.length === 0;
      if (mineCount) {
        mineCount.textContent = String(list.length);
        mineCount.hidden = list.length === 0;
      }
      if (gridBox) {
        gridBox.textContent = "";
        if (list.length > 0) {
          var grid = buildGrid(list);
          if (grid) gridBox.appendChild(grid);
        }
      }
      writeUrl();
    }

    function render() {
      Array.from(selected).forEach(function (id) {
        var exists = state.assignments.some(function (item) { return item.id === id; });
        if (!exists) selected.delete(id);
      });

      var summary = document.getElementById("site-summary");
      if (summary) {
        var total = state.assignments.length;
        var sectionCount = state.sections.length;
        summary.textContent = total + " class" + (total === 1 ? "" : "es") +
          " · " + sectionCount + " section" + (sectionCount === 1 ? "" : "s") +
          " · saved in this browser";
      }

      renderSectionPicker();
      renderTimetable();
      renderAllClasses();
      renderGroups("professors");
      renderGroups("rooms");
      renderPersonal();
    }

    classesView.addEventListener("change", function (event) {
      var box = event.target && event.target.closest ? event.target.closest("input.pick") : null;
      if (!box) return;
      if (box.checked) selected.add(box.value);
      else selected.delete(box.value);
      var row = box.closest("tr");
      if (row) row.classList.toggle("picked", box.checked);
      renderPersonal();
    });

    if (search) search.addEventListener("input", filterRows);
    if (sectionPicker) {
      sectionPicker.addEventListener("click", function (event) {
        var card = event.target && event.target.closest
          ? event.target.closest("[data-section-id]")
          : null;
        if (!card) return;
        setActiveSection(card.getAttribute("data-section-id"));
      });
    }
    if (sectionSearch) sectionSearch.addEventListener("input", applySectionFilter);
    if (timetableBox) {
      timetableBox.addEventListener("click", function (event) {
        var button = event.target && event.target.closest ? event.target.closest("#print-timetable") : null;
        if (button) window.print();
      });
    }
    if (rail && sidebar) {
      rail.addEventListener("click", function () {
        sidebar.classList.toggle("is-open");
        if (sidebar.classList.contains("is-open") && sectionSearch) sectionSearch.focus();
      });
    }
    if (clearButton) {
      clearButton.addEventListener("click", function () {
        selected.clear();
        renderAllClasses();
        renderPersonal();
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
        var list = selectedAssignments();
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

    function parseDate(text) {
      var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ""));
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
      return date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) + "T235959";
    }

    function buildIcs(list) {
      var dayNumbers = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      var meta = window.SCHEDULER_META || {};
      var termStart = parseDate(meta.term_start);
      var termEnd = parseDate(meta.term_end);
      if (!termStart) {
        termStart = new Date();
        termStart.setHours(12, 0, 0, 0);
        while (termStart.getDay() !== 1) termStart.setDate(termStart.getDate() + 1);
      }
      if (!termEnd) {
        termEnd = new Date(termStart);
        termEnd.setDate(termEnd.getDate() + 16 * 7 - 1);
      }

      var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      var lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Class Scheduler//EN",
        "CALSCALE:GREGORIAN"
      ];

      list.forEach(function (item) {
        var info = infoFor(item);
        var first = new Date(termStart);
        while (first.getDay() !== dayNumbers[item.day]) first.setDate(first.getDate() + 1);
        lines.push("BEGIN:VEVENT");
        lines.push("UID:" + icsText(item.id) + "@class-scheduler");
        lines.push("DTSTAMP:" + stamp);
        lines.push("DTSTART:" + localStamp(first, toMinutes(item.start)));
        lines.push("DTEND:" + localStamp(first, toMinutes(item.end)));
        lines.push("RRULE:FREQ=WEEKLY;UNTIL=" + endOfDayStamp(termEnd));
        lines.push("SUMMARY:" + icsText(info.code + " " + info.name));
        lines.push("LOCATION:" + icsText(info.room));
        lines.push("DESCRIPTION:" + icsText("Professor: " + info.professor));
        lines.push("END:VEVENT");
      });

      lines.push("END:VCALENDAR");
      return lines.map(fold).join("\r\n") + "\r\n";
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

    return { render: render };
  }

  function initManageData(state, reader) {
    var section = document.getElementById("manage-data");
    if (!section) return { refresh: function () {} };

    var professorForm = document.getElementById("professor-form");
    var sectionForm = document.getElementById("section-form");
    var subjectForm = document.getElementById("subject-form");
    var roomForm = document.getElementById("room-form");
    var assignmentForm = document.getElementById("assignment-form");
    var status = document.getElementById("data-status");
    var subjectProfessor = document.getElementById("subject-professor");
    var assignmentSection = document.getElementById("assignment-section");
    var assignmentSubject = document.getElementById("assignment-subject");
    var assignmentProfessor = document.getElementById("assignment-professor");
    var assignmentRoom = document.getElementById("assignment-room");
    var assignmentHint = document.getElementById("assignment-hint");
    var professorList = document.getElementById("professor-list");
    var sectionManagerList = document.getElementById("section-manager-list");
    var subjectList = document.getElementById("subject-list");
    var roomList = document.getElementById("room-list");
    var assignmentList = document.getElementById("assignment-list");

    function setStatus(message, kind) {
      if (!status) return;
      status.textContent = message;
      status.className = "data-status " + (kind || "");
    }

    function formError(name, message) {
      var box = document.getElementById(name + "-error");
      if (!box) return;
      box.hidden = !message;
      box.textContent = message || "";
    }

    function dayBoxes(form) {
      return Array.prototype.slice.call(form.querySelectorAll('input[name="days"]'));
    }

    function selectedDays(form) {
      return dayBoxes(form).filter(function (box) { return box.checked; }).map(function (box) {
        return box.value;
      });
    }

    function setDays(form, days) {
      dayBoxes(form).forEach(function (box) {
        box.checked = days.indexOf(box.value) >= 0;
      });
    }

    function resetSection() {
      sectionForm.reset();
      sectionForm.elements.id.value = "";
      sectionForm.elements.year.value = YEARS[0];
      sectionForm.elements.term.value = TERMS[0];
      document.getElementById("section-title").textContent = "Add a section";
      document.getElementById("section-submit").textContent = "Add section";
      document.getElementById("section-cancel").hidden = true;
      formError("section", "");
    }

    function resetProfessor() {
      professorForm.reset();
      professorForm.elements.id.value = "";
      setDays(professorForm, ["Mon", "Tue", "Wed", "Thu", "Fri"]);
      setTimeValue(professorForm.elements.start, "08:00");
      setTimeValue(professorForm.elements.end, "17:00");
      document.getElementById("professor-title").textContent = "Add a professor";
      document.getElementById("professor-submit").textContent = "Add professor";
      document.getElementById("professor-cancel").hidden = true;
      formError("professor", "");
    }

    function resetSubject() {
      subjectForm.reset();
      subjectForm.elements.id.value = "";
      subjectForm.elements.professor_id.value = "";
      document.getElementById("subject-title").textContent = "Add a subject";
      document.getElementById("subject-submit").textContent = "Add subject";
      document.getElementById("subject-cancel").hidden = true;
      formError("subject", "");
    }

    function resetRoom() {
      roomForm.reset();
      roomForm.elements.id.value = "";
      document.getElementById("room-title").textContent = "Add a room";
      document.getElementById("room-submit").textContent = "Add room";
      document.getElementById("room-cancel").hidden = true;
      formError("room", "");
    }

    function resetAssignment() {
      assignmentForm.reset();
      assignmentForm.elements.id.value = "";
      var first = state.sections.slice().sort(function (a, b) {
        var rankA = YEARS.indexOf(a.year);
        var rankB = YEARS.indexOf(b.year);
        return (rankA < 0 ? 99 : rankA) - (rankB < 0 ? 99 : rankB) || a.name.localeCompare(b.name);
      })[0];
      assignmentForm.elements.section_id.value = first ? first.id : "";
      assignmentForm.elements.class_type.value = "LEC";
      assignmentForm.elements.category.value = "MAJOR";
      assignmentForm.elements.day.value = "Mon";
      setTimeValue(assignmentForm.elements.start, "09:00");
      setTimeValue(assignmentForm.elements.end, "10:30");
      document.getElementById("assignment-title").textContent = "Add a class";
      document.getElementById("assignment-submit").textContent = "Add class";
      document.getElementById("assignment-cancel").hidden = true;
      formError("assignment", "");
    }

    function optionList(items, label, selected) {
      return items.map(function (item) {
        return '<option value="' + esc(item.id) + '"' + (item.id === selected ? " selected" : "") + ">" +
          esc(label(item)) + "</option>";
      }).join("");
    }

    function fill(select, html, wanted) {
      if (!select) return;
      select.innerHTML = html;
      if (wanted && Array.prototype.some.call(select.options, function (option) { return option.value === wanted; })) {
        select.value = wanted;
      }
    }

    function renderOptions() {
      var professors = state.professors.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
      var sections = state.sections.slice().sort(function (a, b) {
        var rankA = YEARS.indexOf(a.year);
        var rankB = YEARS.indexOf(b.year);
        return (rankA < 0 ? 99 : rankA) - (rankB < 0 ? 99 : rankB) || a.name.localeCompare(b.name);
      });
      var subjects = state.subjects.slice().sort(function (a, b) { return a.code.localeCompare(b.code); });
      var rooms = state.rooms.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });

      fill(subjectProfessor, '<option value="">No assigned professor</option>' +
        optionList(professors, function (item) { return item.name; }, subjectProfessor.value), subjectProfessor.value);
      fill(assignmentSection, '<option value="">Choose a section</option>' +
        optionList(sections, function (item) { return item.name + " · " + item.year; }, assignmentSection.value), assignmentSection.value);
      fill(assignmentSubject, '<option value="">Choose a subject</option>' +
        optionList(subjects, function (item) { return item.code + " · " + item.name; }, assignmentSubject.value), assignmentSubject.value);
      fill(assignmentProfessor, '<option value="">FACULTY TBD</option>' +
        optionList(professors, function (item) { return item.name; }, assignmentProfessor.value), assignmentProfessor.value);
      fill(assignmentRoom, '<option value="">Choose a room</option>' +
        optionList(rooms, function (item) { return item.name; }, assignmentRoom.value), assignmentRoom.value);

      var missing = [];
      if (sections.length === 0) missing.push("a section");
      if (subjects.length === 0) missing.push("a subject");
      if (rooms.length === 0) missing.push("a room");
      if (assignmentHint) {
        assignmentHint.textContent = missing.length > 0 ? "Add " + missing.join(", ") + " first." : "";
      }
    }

    function renderSectionList() {
      if (!sectionManagerList) return;
      if (state.sections.length === 0) {
        sectionManagerList.innerHTML = '<p class="muted">No sections yet.</p>';
        return;
      }
      var rows = state.sections.slice().sort(function (a, b) {
        var rankA = YEARS.indexOf(a.year);
        var rankB = YEARS.indexOf(b.year);
        return (rankA < 0 ? 99 : rankA) - (rankB < 0 ? 99 : rankB) || a.name.localeCompare(b.name);
      }).map(function (item) {
        return "<tr><td><strong>" + esc(item.name) + "</strong></td><td>" + esc(item.program || "—") +
          "</td><td>" + esc(item.year) + "</td><td>" + esc(item.term || "—") +
          '</td><td class="row-actions">' +
          '<button type="button" class="btn btn-small" data-action="edit-section" data-id="' + esc(item.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-small btn-danger" data-action="delete-section" data-id="' + esc(item.id) + '">Delete</button>' +
          "</td></tr>";
      }).join("");
      sectionManagerList.innerHTML = '<div class="scroll-x"><table class="table"><thead><tr><th>Section</th><th>Program</th><th>Year</th><th>Term</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>";
    }

    function renderProfessorList() {
      if (state.professors.length === 0) {
        professorList.innerHTML = '<p class="muted">No professors yet.</p>';
        return;
      }
      var rows = state.professors.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (item) {
        var days = item.days.length > 0 ? item.days.join(", ") : "Any day";
        var time = item.start && item.end ? item.start + "-" + item.end : "Any time";
        return "<tr><td><strong>" + esc(item.name) + "</strong></td><td>" + esc(days) +
          '<br><span class="muted">' + esc(time) + '</span></td><td class="row-actions">' +
          '<button type="button" class="btn btn-small" data-action="edit-professor" data-id="' + esc(item.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-small btn-danger" data-action="delete-professor" data-id="' + esc(item.id) + '">Delete</button>' +
          "</td></tr>";
      }).join("");
      professorList.innerHTML = '<div class="scroll-x"><table class="table"><thead><tr><th>Name</th><th>Available</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>";
    }

    function renderSubjectList() {
      if (state.subjects.length === 0) {
        subjectList.innerHTML = '<p class="muted">No subjects yet.</p>';
        return;
      }
      var rows = state.subjects.slice().sort(function (a, b) { return a.code.localeCompare(b.code); }).map(function (item) {
        var professor = byId(state.professors, item.professor_id);
        return "<tr><td><strong>" + esc(item.code) + "</strong></td><td>" + esc(item.name) + "</td><td>" +
          esc(professor ? professor.name : "—") + '</td><td class="row-actions">' +
          '<button type="button" class="btn btn-small" data-action="edit-subject" data-id="' + esc(item.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-small btn-danger" data-action="delete-subject" data-id="' + esc(item.id) + '">Delete</button>' +
          "</td></tr>";
      }).join("");
      subjectList.innerHTML = '<div class="scroll-x"><table class="table"><thead><tr><th>Code</th><th>Subject</th><th>Professor</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>";
    }

    function renderRoomList() {
      if (state.rooms.length === 0) {
        roomList.innerHTML = '<p class="muted">No rooms yet.</p>';
        return;
      }
      var rows = state.rooms.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (item) {
        return "<tr><td><strong>" + esc(item.name) + "</strong></td><td>" +
          esc(item.capacity == null ? "—" : item.capacity) + '</td><td class="row-actions">' +
          '<button type="button" class="btn btn-small" data-action="edit-room" data-id="' + esc(item.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-small btn-danger" data-action="delete-room" data-id="' + esc(item.id) + '">Delete</button>' +
          "</td></tr>";
      }).join("");
      roomList.innerHTML = '<div class="scroll-x"><table class="table"><thead><tr><th>Room</th><th>Capacity</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>";
    }

    function renderAssignmentList() {
      if (state.assignments.length === 0) {
        assignmentList.innerHTML = '<p class="muted">No classes yet.</p>';
        return;
      }
      var order = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      var rows = state.assignments.slice().sort(function (a, b) {
        return (order[a.day] || 9) - (order[b.day] || 9) || a.start.localeCompare(b.start);
      }).map(function (item) {
        var info = infoFor(item);
        var badges = '<span class="role-badge ' + info.classType.toLowerCase() + '">' + esc(info.classType) + "</span> " +
          '<span class="role-badge ' + info.category.toLowerCase() + '">' + esc(info.category) + "</span>";
        return "<tr><td><strong>" + esc(info.code) + "</strong><br><span class=\"muted\">" + esc(info.name) + "</span></td><td>" +
          esc(info.section) + "</td><td>" + badges + "</td><td>" +
          esc(info.professor) + "</td><td>" + esc(info.room) + "</td><td>" + esc(item.day) +
          '<br><span class="muted">' + esc(item.start) + "-" + esc(item.end) + '</span></td><td class="row-actions">' +
          '<button type="button" class="btn btn-small" data-action="edit-assignment" data-id="' + esc(item.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-small btn-danger" data-action="delete-assignment" data-id="' + esc(item.id) + '">Delete</button>' +
          "</td></tr>";
      }).join("");
      assignmentList.innerHTML = '<div class="scroll-x"><table class="table"><thead><tr><th>Class</th><th>Section</th><th>Tags</th><th>Professor</th><th>Room</th><th>Day / time</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>";
    }

    function infoFor(assignment) {
      var subject = byId(state.subjects, assignment.subject_id);
      var section = byId(state.sections, assignment.section_id);
      var professor = byId(state.professors, assignment.professor_id);
      var room = byId(state.rooms, assignment.room_id);
      return {
        code: subject ? subject.code : "Class",
        name: subject ? subject.name : "",
        section: section ? section.name : "Unassigned",
        classType: assignment.class_type === "LAB" ? "LAB" : "LEC",
        category: assignment.category === "MINOR" ? "MINOR" : "MAJOR",
        professor: professor ? professor.name : "FACULTY TBD",
        room: room ? room.name : "No room"
      };
    }

    function refresh() {
      renderOptions();
      renderSectionList();
      renderProfessorList();
      renderSubjectList();
      renderRoomList();
      renderAssignmentList();
    }

    function changed(message) {
      saveData(state);
      reader.render();
      refresh();
      if (message) setStatus(message, "good");
    }

    function availabilityError(professor, day, start, end) {
      if (!professor) return "Choose a professor.";
      if (professor.days.length > 0 && professor.days.indexOf(day) < 0) {
        return professor.name + " is not available on " + day + ".";
      }
      var from = toMinutes(professor.start);
      var until = toMinutes(professor.end);
      if (Number.isFinite(from) && Number.isFinite(until)) {
        if (toMinutes(start) < from || toMinutes(end) > until) {
          return "Outside " + professor.name + "'s availability (" + professor.start + "-" + professor.end + ").";
        }
      }
      return "";
    }

    function overlapError(assignment, ignoreId) {
      var info = infoFor(assignment);
      var section = byId(state.sections, assignment.section_id);
      var professor = byId(state.professors, assignment.professor_id);
      var room = byId(state.rooms, assignment.room_id);
      var from = toMinutes(assignment.start);
      var to = toMinutes(assignment.end);
      var clash = null;

      state.assignments.some(function (other) {
        if (other.id === ignoreId) return false;
        if (other.day !== assignment.day) return false;
        if (!(from < toMinutes(other.end) && toMinutes(other.start) < to)) return false;
        if (other.section_id === assignment.section_id) {
          clash = (section ? section.name : "This section") + " already has " +
            infoFor(other).code + " from " + other.start + " to " + other.end + " on " + other.day + ".";
          return true;
        }
        if (assignment.professor_id && other.professor_id === assignment.professor_id) {
          clash = (professor ? professor.name : "This professor") + " already has " +
            infoFor(other).code + " from " + other.start + " to " + other.end + " on " + other.day + ".";
          return true;
        }
        if (other.room_id === assignment.room_id) {
          clash = (room ? room.name : "This room") + " is already booked for " +
            infoFor(other).code + " from " + other.start + " to " + other.end + " on " + other.day + ".";
          return true;
        }
        return false;
      });

      return clash || "";
    }

    sectionForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var id = sectionForm.elements.id.value;
      var name = sectionForm.elements.name.value.trim();
      var program = sectionForm.elements.program.value.trim();
      var year = sectionForm.elements.year.value;
      var term = sectionForm.elements.term.value;

      if (!name) { formError("section", "Enter a section name, e.g. CCIS 2A."); return; }
      if (!program) { formError("section", "Enter a program, e.g. BSCS."); return; }
      if (YEARS.indexOf(year) < 0) { formError("section", "Choose a year level."); return; }
      if (TERMS.indexOf(term) < 0) { formError("section", "Choose a term."); return; }
      var duplicate = state.sections.some(function (item) {
        return item.id !== id && item.name.toLowerCase() === name.toLowerCase();
      });
      if (duplicate) { formError("section", "A section with that name already exists."); return; }

      var existing = byId(state.sections, id);
      if (existing) {
        existing.name = name;
        existing.program = program;
        existing.year = year;
        existing.term = term;
      } else {
        state.sections.push({ id: uid("sec"), name: name, program: program, year: year, term: term });
      }
      resetSection();
      changed(existing ? "Section updated." : "Section added.");
    });

    professorForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var id = professorForm.elements.id.value;
      var name = professorForm.elements.name.value.trim();
      var days = selectedDays(professorForm);
      var start = professorForm.elements.start.value;
      var end = professorForm.elements.end.value;

      if (!name) { formError("professor", "Enter the professor's name."); return; }
      if (days.length === 0) { formError("professor", "Tick at least one available day."); return; }
      if (!start || !end || !(toMinutes(start) < toMinutes(end))) {
        formError("professor", "The end time must be after the start time.");
        return;
      }
      var duplicate = state.professors.some(function (item) {
        return item.id !== id && item.name.toLowerCase() === name.toLowerCase();
      });
      if (duplicate) { formError("professor", "A professor with that name already exists."); return; }

      var existing = byId(state.professors, id);
      if (existing) {
        var blocked = state.assignments.some(function (assignment) {
          if (assignment.professor_id !== existing.id) return false;
          return Boolean(availabilityError({ id: existing.id, name: name, days: days, start: start, end: end },
            assignment.day, assignment.start, assignment.end));
        });
        if (blocked) {
          formError("professor", "That availability would make an existing class fall outside it. Change those classes first.");
          return;
        }
      }

      if (existing) {
        existing.name = name;
        existing.days = days;
        existing.start = start;
        existing.end = end;
      } else {
        state.professors.push({ id: uid("p"), name: name, days: days, start: start, end: end });
      }
      resetProfessor();
      changed(existing ? "Professor updated." : "Professor added.");
    });

    subjectForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var id = subjectForm.elements.id.value;
      var code = subjectForm.elements.code.value.trim();
      var name = subjectForm.elements.name.value.trim();
      var professorId = subjectForm.elements.professor_id.value;

      if (!code) { formError("subject", "Enter a course code."); return; }
      if (!name) { formError("subject", "Enter the subject name."); return; }
      var duplicate = state.subjects.some(function (item) {
        return item.id !== id && item.code.toLowerCase() === code.toLowerCase();
      });
      if (duplicate) { formError("subject", "That course code already exists."); return; }
      if (professorId && !byId(state.professors, professorId)) {
        formError("subject", "Choose a professor from the list.");
        return;
      }

      var existing = byId(state.subjects, id);
      if (existing) {
        existing.code = code;
        existing.name = name;
        existing.professor_id = professorId;
      } else {
        state.subjects.push({ id: uid("s"), code: code, name: name, professor_id: professorId });
      }
      resetSubject();
      changed(existing ? "Subject updated." : "Subject added.");
    });

    roomForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var id = roomForm.elements.id.value;
      var name = roomForm.elements.name.value.trim();
      var capacityText = roomForm.elements.capacity.value.trim();
      var capacity = capacityText === "" ? null : Number(capacityText);

      if (!name) { formError("room", "Enter a room name or number."); return; }
      if (capacityText !== "" && (!Number.isInteger(capacity) || capacity <= 0)) {
        formError("room", "Capacity must be a whole number greater than zero, or blank.");
        return;
      }
      var duplicate = state.rooms.some(function (item) {
        return item.id !== id && item.name.toLowerCase() === name.toLowerCase();
      });
      if (duplicate) { formError("room", "That room already exists."); return; }

      var existing = byId(state.rooms, id);
      if (existing) {
        existing.name = name;
        existing.capacity = capacity;
      } else {
        state.rooms.push({ id: uid("r"), name: name, capacity: capacity });
      }
      resetRoom();
      changed(existing ? "Room updated." : "Room added.");
    });

    assignmentForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var id = assignmentForm.elements.id.value;
      var sectionId = assignmentForm.elements.section_id.value;
      var subjectId = assignmentForm.elements.subject_id.value;
      var professorId = assignmentForm.elements.professor_id.value;
      var roomId = assignmentForm.elements.room_id.value;
      var classType = assignmentForm.elements.class_type.value;
      var category = assignmentForm.elements.category.value;
      var day = assignmentForm.elements.day.value;
      var start = assignmentForm.elements.start.value;
      var end = assignmentForm.elements.end.value;

      if (!sectionId || !byId(state.sections, sectionId)) { formError("assignment", "Choose a section."); return; }
      if (!subjectId || !byId(state.subjects, subjectId)) { formError("assignment", "Choose a subject."); return; }
      if (professorId && !byId(state.professors, professorId)) {
        formError("assignment", "Choose a professor from the list, or leave FACULTY TBD.");
        return;
      }
      if (!roomId || !byId(state.rooms, roomId)) { formError("assignment", "Choose a room."); return; }
      if (DAYS.indexOf(day) < 0) { formError("assignment", "Choose a day."); return; }
      if (!start || !end || !(toMinutes(start) < toMinutes(end))) {
        formError("assignment", "The end time must be after the start time.");
        return;
      }
      if (CLASS_TYPES.indexOf(classType) < 0) classType = "LEC";
      if (CATEGORIES.indexOf(category) < 0) category = "MAJOR";

      var professor = professorId ? byId(state.professors, professorId) : null;
      var outside = professor ? availabilityError(professor, day, start, end) : "";
      if (outside) { formError("assignment", outside); return; }

      var candidate = {
        id: id || "candidate",
        section_id: sectionId,
        subject_id: subjectId,
        class_type: classType,
        category: category,
        professor_id: professorId,
        room_id: roomId,
        day: day,
        start: start,
        end: end
      };
      var clash = overlapError(candidate, id);
      if (clash) { formError("assignment", "Conflict: " + clash); return; }

      var existing = byId(state.assignments, id);
      if (existing) {
        existing.section_id = sectionId;
        existing.subject_id = subjectId;
        existing.class_type = classType;
        existing.category = category;
        existing.professor_id = professorId;
        existing.room_id = roomId;
        existing.day = day;
        existing.start = start;
        existing.end = end;
      } else {
        state.assignments.push({
          id: uid("a"),
          section_id: sectionId,
          subject_id: subjectId,
          class_type: classType,
          category: category,
          professor_id: professorId,
          room_id: roomId,
          day: day,
          start: start,
          end: end
        });
      }
      resetAssignment();
      changed(existing ? "Class updated." : "Class added.");
    });

    assignmentSubject.addEventListener("change", function () {
      var subject = byId(state.subjects, assignmentSubject.value);
      if (subject && subject.professor_id) {
        assignmentProfessor.value = subject.professor_id;
      }
    });

    function editSection(id) {
      var item = byId(state.sections, id);
      if (!item) return;
      resetSection();
      sectionForm.elements.id.value = item.id;
      sectionForm.elements.name.value = item.name;
      sectionForm.elements.program.value = item.program;
      sectionForm.elements.year.value = item.year;
      sectionForm.elements.term.value = TERMS.indexOf(item.term) >= 0 ? item.term : TERMS[0];
      document.getElementById("section-title").textContent = "Edit section";
      document.getElementById("section-submit").textContent = "Save changes";
      document.getElementById("section-cancel").hidden = false;
      sectionForm.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function editProfessor(id) {
      var item = byId(state.professors, id);
      if (!item) return;
      resetProfessor();
      professorForm.elements.id.value = item.id;
      professorForm.elements.name.value = item.name;
      setDays(professorForm, item.days);
      setTimeValue(professorForm.elements.start, item.start);
      setTimeValue(professorForm.elements.end, item.end);
      document.getElementById("professor-title").textContent = "Edit professor";
      document.getElementById("professor-submit").textContent = "Save changes";
      document.getElementById("professor-cancel").hidden = false;
      professorForm.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function editSubject(id) {
      var item = byId(state.subjects, id);
      if (!item) return;
      resetSubject();
      subjectForm.elements.id.value = item.id;
      subjectForm.elements.code.value = item.code;
      subjectForm.elements.name.value = item.name;
      subjectForm.elements.professor_id.value = item.professor_id;
      document.getElementById("subject-title").textContent = "Edit subject";
      document.getElementById("subject-submit").textContent = "Save changes";
      document.getElementById("subject-cancel").hidden = false;
      subjectForm.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function editRoom(id) {
      var item = byId(state.rooms, id);
      if (!item) return;
      resetRoom();
      roomForm.elements.id.value = item.id;
      roomForm.elements.name.value = item.name;
      roomForm.elements.capacity.value = item.capacity == null ? "" : String(item.capacity);
      document.getElementById("room-title").textContent = "Edit room";
      document.getElementById("room-submit").textContent = "Save changes";
      document.getElementById("room-cancel").hidden = false;
      roomForm.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function editAssignment(id) {
      var item = byId(state.assignments, id);
      if (!item) return;
      resetAssignment();
      assignmentForm.elements.id.value = item.id;
      assignmentForm.elements.section_id.value = item.section_id;
      assignmentForm.elements.subject_id.value = item.subject_id;
      assignmentForm.elements.class_type.value = item.class_type;
      assignmentForm.elements.category.value = item.category;
      assignmentForm.elements.professor_id.value = item.professor_id;
      assignmentForm.elements.room_id.value = item.room_id;
      assignmentForm.elements.day.value = item.day;
      setTimeValue(assignmentForm.elements.start, item.start);
      setTimeValue(assignmentForm.elements.end, item.end);
      document.getElementById("assignment-title").textContent = "Edit class";
      document.getElementById("assignment-submit").textContent = "Save changes";
      document.getElementById("assignment-cancel").hidden = false;
      assignmentForm.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function removeSection(id) {
      var item = byId(state.sections, id);
      if (!item) return;
      var count = state.assignments.filter(function (assignment) { return assignment.section_id === id; }).length;
      if (!window.confirm("Delete section " + item.name + "?" +
        (count > 0 ? " This also removes " + count + " class" + (count === 1 ? "" : "es") + "." : ""))) return;
      state.sections = state.sections.filter(function (row) { return row.id !== id; });
      state.assignments = state.assignments.filter(function (assignment) { return assignment.section_id !== id; });
      resetSection();
      changed("Section deleted.");
    }

    function removeProfessor(id) {
      var item = byId(state.professors, id);
      if (!item) return;
      var count = state.assignments.filter(function (assignment) { return assignment.professor_id === id; }).length;
      if (!window.confirm("Delete " + item.name + "?" + (count > 0 ? " This also removes " + count + " class" + (count === 1 ? "" : "es") + "." : ""))) return;
      state.professors = state.professors.filter(function (row) { return row.id !== id; });
      state.subjects.forEach(function (subject) {
        if (subject.professor_id === id) subject.professor_id = "";
      });
      state.assignments = state.assignments.filter(function (assignment) { return assignment.professor_id !== id; });
      resetProfessor();
      changed("Professor deleted.");
    }

    function removeSubject(id) {
      var item = byId(state.subjects, id);
      if (!item) return;
      var count = state.assignments.filter(function (assignment) { return assignment.subject_id === id; }).length;
      if (!window.confirm("Delete " + item.code + "?" + (count > 0 ? " This also removes " + count + " class" + (count === 1 ? "" : "es") + "." : ""))) return;
      state.subjects = state.subjects.filter(function (row) { return row.id !== id; });
      state.assignments = state.assignments.filter(function (assignment) { return assignment.subject_id !== id; });
      resetSubject();
      changed("Subject deleted.");
    }

    function removeRoom(id) {
      var item = byId(state.rooms, id);
      if (!item) return;
      var count = state.assignments.filter(function (assignment) { return assignment.room_id === id; }).length;
      if (!window.confirm("Delete " + item.name + "?" + (count > 0 ? " This also removes " + count + " class" + (count === 1 ? "" : "es") + "." : ""))) return;
      state.rooms = state.rooms.filter(function (row) { return row.id !== id; });
      state.assignments = state.assignments.filter(function (assignment) { return assignment.room_id !== id; });
      resetRoom();
      changed("Room deleted.");
    }

    function removeAssignment(id) {
      var item = byId(state.assignments, id);
      if (!item) return;
      var info = infoFor(item);
      if (!window.confirm("Delete " + info.code + " on " + item.day + " " + item.start + "-" + item.end + "?")) return;
      state.assignments = state.assignments.filter(function (row) { return row.id !== id; });
      resetAssignment();
      changed("Class deleted.");
    }

    section.addEventListener("click", function (event) {
      var button = event.target && event.target.closest ? event.target.closest("button[data-action]") : null;
      if (!button) return;
      var action = button.getAttribute("data-action");
      var id = button.getAttribute("data-id");
      if (action === "edit-section") editSection(id);
      else if (action === "edit-professor") editProfessor(id);
      else if (action === "edit-subject") editSubject(id);
      else if (action === "edit-room") editRoom(id);
      else if (action === "edit-assignment") editAssignment(id);
      else if (action === "delete-section") removeSection(id);
      else if (action === "delete-professor") removeProfessor(id);
      else if (action === "delete-subject") removeSubject(id);
      else if (action === "delete-room") removeRoom(id);
      else if (action === "delete-assignment") removeAssignment(id);
    });

    ["section", "professor", "subject", "room", "assignment"].forEach(function (name) {
      var cancel = document.getElementById(name + "-cancel");
      if (!cancel) return;
      cancel.addEventListener("click", function () {
        if (name === "section") resetSection();
        else if (name === "professor") resetProfessor();
        else if (name === "subject") resetSubject();
        else if (name === "room") resetRoom();
        else resetAssignment();
      });
    });

    var exportButton = document.getElementById("export-data");
    if (exportButton) {
      exportButton.addEventListener("click", function () {
        var payload = JSON.stringify({
          format: "class-scheduler-data",
          version: 2,
          exported_at: new Date().toISOString(),
          professors: state.professors,
          sections: state.sections,
          subjects: state.subjects,
          rooms: state.rooms,
          assignments: state.assignments
        }, null, 2);
        var blob = new Blob([payload], { type: "application/json" });
        var link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "class-scheduler-data.json";
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
        setStatus("Backup downloaded.", "good");
      });
    }

    var importInput = document.getElementById("import-data");
    if (importInput) {
      importInput.addEventListener("change", function () {
        var file = importInput.files && importInput.files[0];
        if (!file) return;
        function apply(text) {
          var raw;
          try { raw = JSON.parse(text); } catch (error) {
            setStatus("That file is not valid JSON.", "bad");
            return;
          }
          if (!raw || typeof raw !== "object" || !Array.isArray(raw.professors) ||
              !Array.isArray(raw.subjects) || !Array.isArray(raw.rooms) || !Array.isArray(raw.assignments)) {
            setStatus("That JSON does not look like a Class Scheduler backup.", "bad");
            return;
          }
          if (!window.confirm("Replace all current data with this file?")) return;
          var imported = normalizeData(raw);
          state.professors = imported.professors;
          state.sections = imported.sections;
          state.subjects = imported.subjects;
          state.rooms = imported.rooms;
          state.assignments = imported.assignments;
          resetSection();
          resetProfessor();
          resetSubject();
          resetRoom();
          resetAssignment();
          changed("Backup imported.");
        }
        if (file.text) {
          file.text().then(apply, function () { setStatus("Could not read that file.", "bad"); });
        } else {
          var reader = new FileReader();
          reader.onload = function () { apply(String(reader.result || "")); };
          reader.onerror = function () { setStatus("Could not read that file.", "bad"); };
          reader.readAsText(file);
        }
        importInput.value = "";
      });
    }

    var resetButton = document.getElementById("reset-data");
    if (resetButton) {
      resetButton.addEventListener("click", function () {
        if (!window.confirm("Delete all professors, sections, subjects, rooms and classes saved in this browser?")) return;
        state.professors = [];
        state.sections = [];
        state.subjects = [];
        state.rooms = [];
        state.assignments = [];
        resetSection();
        resetProfessor();
        resetSubject();
        resetRoom();
        resetAssignment();
        changed("All data cleared.");
      });
    }

    resetSection();
    resetProfessor();
    resetSubject();
    resetRoom();
    resetAssignment();
    refresh();

    return { refresh: refresh };
  }

  function initAvailability(seed) {
    var form = document.getElementById("availability-form");
    var empty = document.getElementById("availability-empty");
    if (!form) return;
    var select = document.getElementById("professor");
    var dayBoxes = Array.prototype.slice.call(document.querySelectorAll('input[name="day"]'));
    var from = document.getElementById("from");
    var to = document.getElementById("to");
    var error = document.getElementById("availability-error");
    var result = document.getElementById("availability-result");
    var code = document.getElementById("availability-code");
    var copy = document.getElementById("copy-code");

    var professors = [];
    var raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      raw = null;
    }
    if (raw !== null) {
      try {
        professors = normalizeData(JSON.parse(raw)).professors;
      } catch (error) {
        professors = [];
      }
    } else {
      professors = (seed || []).slice();
    }

    if (professors.length === 0) {
      form.hidden = true;
      if (empty) empty.hidden = false;
      return;
    }
    form.hidden = false;
    if (empty) empty.hidden = true;

    select.innerHTML = professors
      .slice()
      .sort(function (a, b) { return a.name.localeCompare(b.name); })
      .map(function (item) {
        return '<option value="' + esc(item.id) + '">' + esc(item.name) + " (" + esc(item.id) + ")</option>";
      })
      .join("");

    function current() {
      return professors.filter(function (item) { return item.id === select.value; })[0];
    }

    function prefill() {
      var professor = current();
      if (!professor) return;
      dayBoxes.forEach(function (box) {
        box.checked = professor.days.indexOf(box.value) >= 0;
      });
      if (professor.start) setTimeValue(from, professor.start);
      if (professor.end) setTimeValue(to, professor.end);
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

  initTheme();
  initTabs();
  var state = loadData();
  saveData(state);
  var reader = initReader(state);
  var manager = initManageData(state, reader);
  reader.render();
  manager.refresh();
  var professors = window.PROFESSORS;
  if (professors) initAvailability(professors);
})();
