
(function () {
  "use strict";

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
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
  var ICON_EDIT = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.8 2.4 13.6 5.2 6 12.8l-3.4.6.6-3.4z"/><path d="m9.4 3.8 2.8 2.8"/></svg>';
  var ICON_SHARE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12.2" cy="3.8" r="1.9"/><circle cx="3.8" cy="8" r="1.9"/><circle cx="12.2" cy="12.2" r="1.9"/><path d="m5.4 7 5-2.2"/><path d="m5.4 9 5 2.2"/></svg>';
  var ICON_TRASH = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.4h10"/><path d="M6.2 4.4V2.8h3.6v1.6"/><path d="m4.6 4.4.5 8.8h5.8l.5-8.8"/><path d="M6.7 7v4"/><path d="M9.3 7v4"/></svg>';

  var STORAGE_KEY = "class-scheduler-data-v1";
  var HEADER_SCHOOL_KEY = "class-scheduler-school-label-v1";
  var HEADER_TERM_KEY = "class-scheduler-term-label-v1";
  var HEADER_SCHOOL_DEFAULT = "Academic Class Scheduler";
  var HEADER_TERM_DEFAULT = "Class Schedule • A.Y. 2026–2027 • 2nd Semester";
  var HEADER_LEGACY_KEYS = [
    "class-scheduler-header-title-v1",
    "class-scheduler-subtitle-v1",
    "class-scheduler-title-v1"
  ];
  var storage = {
    get: function () {
      try { return window.localStorage.getItem(STORAGE_KEY); } catch (error) { return null; }
    },
    set: function (text) {
      try { window.localStorage.setItem(STORAGE_KEY, text); return true; } catch (error) { return false; }
    }
  };
  // Apple Calendar event tints: green, blue, amber and purple.
  var PALETTE = [
    "rgba(52, 199, 89, 0.16)",
    "rgba(0, 122, 255, 0.16)",
    "rgba(255, 149, 0, 0.16)",
    "rgba(175, 82, 222, 0.16)"
  ];
  var PALETTE_EDGES = {
    "rgba(52, 199, 89, 0.16)": "#34C759",
    "rgba(0, 122, 255, 0.16)": "#007AFF",
    "rgba(255, 149, 0, 0.16)": "#FF9500",
    "rgba(175, 82, 222, 0.16)": "#AF52DE"
  };

  // A transformed tab becomes the containing block for position: fixed, so the
  // modals are moved to <body> before any of them can open.
  function hoistModals() {
    ["manage-modal", "quick-edit-modal"].forEach(function (id) {
      var modal = document.getElementById(id);
      if (modal && modal.parentNode !== document.body) document.body.appendChild(modal);
    });
  }

  // Modals fade out before [hidden] removes them, and reopening cancels the timer.
  function showModalLayer(modal) {
    if (!modal) return;
    if (modal.__hideTimer) {
      window.clearTimeout(modal.__hideTimer);
      modal.__hideTimer = 0;
    }
    modal.classList.remove("is-closing");
    modal.hidden = false;
  }

  function hideModalLayer(modal) {
    if (!modal || modal.hidden) return;
    modal.classList.add("is-closing");
    if (modal.__hideTimer) window.clearTimeout(modal.__hideTimer);
    modal.__hideTimer = window.setTimeout(function () {
      modal.hidden = true;
      modal.classList.remove("is-closing");
      modal.__hideTimer = 0;
    }, 180);
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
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

  var TERMS = ["1st Semester", "2nd Semester", "Summer"];
  var ACTIVE_SECTION_KEY = "class-scheduler-section-v1";
  var THEME_KEY = "class-scheduler-theme-v1";
  var PALETTE_KEY = "class-scheduler-palette-v1";
  var PALETTES = {
    royal: { label: "Royal Blue & Gold" },
    indigo: { label: "Classic Indigo" },
    emerald: { label: "Emerald Green" },
    crimson: { label: "Crimson" }
  };

  // The generator is embedded in the shared script so first-time visitors get a
  // complete timetable without a published schedule.
  // The reader document: its shape, its storage, and its published conversion.
//
// This is reader source. site.js concatenates it into the published classic
// script, so it must not import anything (docs/adr/0001-classic-script-reader.md).
// Storage and the demonstration generator are passed in, so the rules run in
// Node tests without a browser.

var DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var YEARS = ["1st Year", "2nd Year", "3rd Year", "4th Year"];
var CLASS_TYPES = ["LEC", "LAB"];
var CATEGORIES = ["MAJOR", "MINOR"];

function toMinutes(text) {
  var match = /^(\d{1,2}):(\d{2})$/.exec(String(text || "").trim());
  if (!match) return NaN;
  var hours = Number(match[1]);
  var minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return NaN;
  return hours * 60 + minutes;
}

function clock(minutes) {
  var hours = Math.floor(minutes / 60);
  var mins = minutes % 60;
  return (hours < 10 ? "0" : "") + hours + ":" + (mins < 10 ? "0" : "") + mins;
}

function pad(value) {
  return (value < 10 ? "0" : "") + value;
}

function hhmm(minutes) {
  return pad(Math.floor(minutes / 60)) + ":" + pad(minutes % 60);
}

function timeLabel(minutes) {
  var hours = Math.floor(minutes / 60);
  var mins = minutes % 60;
  var suffix = hours >= 12 ? "PM" : "AM";
  var hour = hours % 12;
  if (hour === 0) hour = 12;
  return pad(hour) + ":" + pad(mins) + " " + suffix;
}

// A lecture hour is one unit; a lab hour is a third of a unit, the usual
// contact-hour rule. Classes without a type count as lectures.
function unitsFor(item) {
  var start = toMinutes(item.start);
  var end = toMinutes(item.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  var minutes = end - start;
  return String(item.class_type || "").toUpperCase() === "LAB" ? minutes / 180 : minutes / 60;
}

function documentStats(assignments) {
  var list = Array.isArray(assignments) ? assignments : [];
  var totalMinutes = 0;
  var units = 0;
  var totals = {};
  list.forEach(function (item) {
    var start = toMinutes(item.start);
    var end = toMinutes(item.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return;
    var minutes = end - start;
    totalMinutes += minutes;
    units += unitsFor(item);
    totals[item.day] = (totals[item.day] || 0) + minutes;
  });
  var busiestDay = "";
  var busiestMinutes = 0;
  DAYS.forEach(function (day) {
    var minutes = totals[day] || 0;
    if (minutes > busiestMinutes) {
      busiestDay = day;
      busiestMinutes = minutes;
    }
  });
  return {
    classes: list.length,
    totalMinutes: totalMinutes,
    units: units,
    busiestDay: busiestDay,
    busiestMinutes: busiestMinutes,
  };
}

function uid(prefix) {
  return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
}

function blankDocument() {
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

function normalizeDocument(raw) {
  var out = blankDocument();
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
    var roomType = String(item.type || item.room_type || "").toUpperCase();
    out.rooms.push({
      id: String(item.id || uid("r")),
      name: name,
      capacity: Number.isFinite(capacity) && capacity > 0 ? Math.floor(capacity) : null,
      type: roomType === "LAB" ? "LAB" : "LECTURE"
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

// Precedence: a saved reader document, then the published seed, then a fresh
// demonstration term. `storage` is { get, set }; `demo` may be a function.
function loadDocument(options) {
  var settings = options || {};
  var raw = null;
  try {
    if (settings.storage && typeof settings.storage.get === "function") raw = settings.storage.get();
  } catch (error) {
    raw = null;
  }
  if (raw !== null && raw !== undefined) {
    try {
      return normalizeDocument(JSON.parse(raw));
    } catch (error) {
      return blankDocument();
    }
  }
  if (settings.seed) return normalizeDocument(settings.seed);
  return normalizeDocument(typeof settings.demo === "function" ? settings.demo() : settings.demo);
}

function saveDocument(storage, doc) {
  try {
    if (!storage || typeof storage.set !== "function") return false;
    return storage.set(JSON.stringify(doc)) !== false;
  } catch (error) {
    return false;
  }
}

function publishedId(prefix, value) {
  var slug = String(value == null ? "" : value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return prefix + "-" + (slug || "item");
}

/** Turn a published schedule into a reader document, or null when it is empty. */
function documentFromPublished(data, placements) {
  var rows = (Array.isArray(placements) ? placements : []).filter(
    function (row) {
      return row &&
        row.section_id &&
        row.course_id &&
        row.room_id &&
        DAYS.indexOf(row.day) >= 0 &&
        Number.isFinite(Number(row.start)) &&
        Number.isFinite(Number(row.end)) &&
        Number(row.start) < Number(row.end);
    }
  );
  if (rows.length === 0) return null;

  var professors = new Map();
  var sections = new Map();
  var subjects = new Map();
  var rooms = new Map();
  var assignments = [];

  rows.forEach(function (row) {
    var instructor = String(row.instructor == null ? "" : row.instructor).trim();
    var professorId = instructor ? publishedId("p", instructor) : "";
    if (professorId && !professors.has(professorId)) {
      var professor = data.professors.get(instructor);
      var days = professor && professor.availability_days.length > 0 ? professor.availability_days : DAYS.slice();
      var from = professor ? Number(professor.availability_start) : 0;
      var to = professor ? Number(professor.availability_end) : 0;
      professors.set(professorId, {
        id: professorId,
        name: instructor,
        days: days,
        start: from > 0 && to > from ? clock(from) : "",
        end: from > 0 && to > from ? clock(to) : "",
      });
    }

    var subjectId = publishedId("s", row.course_id);
    if (!subjects.has(subjectId)) {
      var subject = data.subjects.get(row.course_id);
      subjects.set(subjectId, {
        id: subjectId,
        code: String(row.course_id),
        name: String(row.course_name || (subject && subject.course_name) || "").trim(),
        professor_id: professorId,
      });
    }

    var roomId = publishedId("r", row.room_id);
    if (!rooms.has(roomId)) {
      var room = data.rooms.find(function (item) { return item.id === row.room_id; });
      rooms.set(roomId, {
        id: roomId,
        name: String(row.room_name || (room && room.name) || row.room_id).trim(),
        capacity: room && room.capacity > 0 ? room.capacity : null,
      });
    }

    var sectionName = String(row.section_id).trim();
    var sectionId = publishedId("sec", sectionName);
    if (!sections.has(sectionId)) {
      var parts = /^([A-Za-z]{2,6})[\s-]*([1-4])(?![0-9])/.exec(sectionName);
      var yearIndex = parts ? Number(parts[2]) - 1 : 0;
      sections.set(sectionId, {
        id: sectionId,
        name: sectionName,
        program: parts ? parts[1].toUpperCase() : "",
        year: YEARS[yearIndex] || YEARS[0],
        term: String(data.settings.term_label || "").trim(),
      });
    }

    assignments.push({
      id: publishedId("a", [row.section_id, row.course_id, row.day, row.start].join("-")),
      section_id: sectionId,
      subject_id: subjectId,
      class_type: "LEC",
      category: "MAJOR",
      professor_id: professorId,
      room_id: roomId,
      day: row.day,
      start: clock(Number(row.start)),
      end: clock(Number(row.end)),
    });
  });

  return {
    version: 2,
    professors: Array.from(professors.values()),
    sections: Array.from(sections.values()),
    subjects: Array.from(subjects.values()),
    rooms: Array.from(rooms.values()),
    assignments: assignments,
  };
}

// Share links pack the visible timetable into the URL hash. The compressor is
// passed in because the CDN copy is optional and the tests run without a
// browser.
function encodeShareToken(payload, lz) {
  var json = JSON.stringify(payload);
  if (lz && lz.compressToEncodedURIComponent) {
    try { return "lz:" + lz.compressToEncodedURIComponent(json); } catch (error) { /* fall through */ }
  }
  return "b64:" + btoa(unescape(encodeURIComponent(json)));
}

function decodeShareToken(token, lz) {
  token = String(token || "");
  try {
    if (token.indexOf("lz:") === 0) {
      if (!lz || !lz.decompressFromEncodedURIComponent) return null;
      return JSON.parse(lz.decompressFromEncodedURIComponent(token.slice(3)));
    }
    if (token.indexOf("b64:") === 0) return JSON.parse(decodeURIComponent(escape(atob(token.slice(4)))));
    return JSON.parse(decodeURIComponent(escape(atob(token))));
  } catch (error) {
    return null;
  }
}

function readShareFromHash(hash, lz) {
  var match = /(?:^#|&)share=([^&]+)/.exec(String(hash || ""));
  if (!match) return null;
  var token = match[1];
  try { token = decodeURIComponent(token); } catch (error) { /* keep raw */ }
  var payload = decodeShareToken(token, lz);
  if (!payload || !payload.section || !Array.isArray(payload.assignments)) return null;
  return payload;
}

function isShareHash(hash) {
  return /(?:^#|&)share=/.test(String(hash || ""));
}


// The shared timetable view model: one calculation of days, slots, columns,
// blocks and bands, consumed by both the admin HTML adapter in pages.js and the
// published reader adapter in site.js.
//
// This is reader source. site.js concatenates it into the published classic
// script, so it imports nothing and holds no browser state
// (docs/adr/0001-classic-script-reader.md).
//
// Every block carries the geometry both adapters need: CSS grid rows
// (`gridFrom` / `gridTo`) for the admin table and one-pixel-per-minute offsets
// (`topPx` / `heightPx`) for the reader. Formatting stays in the adapters.

function minuteValue(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  var match = /^(\d{1,2}):(\d{2})$/.exec(String(value || "").trim());
  if (!match) return NaN;
  var hours = Number(match[1]);
  var minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return NaN;
  return hours * 60 + minutes;
}

function buildTimetableModel(options) {
  var opts = options || {};
  var days = Array.isArray(opts.days) ? opts.days : [];
  var start = opts.start;
  var end = opts.end;
  var slotMinutes = opts.slot_minutes;
  var origin = opts.pixel_origin === undefined ? start : opts.pixel_origin;
  var clamp = opts.clamp || null;
  var items = Array.isArray(opts.items) ? opts.items : [];
  var bandItems = Array.isArray(opts.bands) ? opts.bands : [];

  var ticks = [];
  for (var minute = start; minute < end; minute += slotMinutes) {
    ticks.push({
      minutes: minute,
      index: ticks.length,
      row: ticks.length + 2,
      topPx: minute - origin,
      hour: minute % 60 === 0
    });
  }

  function blockFor(item, column) {
    if (!item || typeof item !== "object") return null;
    var rawStart = minuteValue(item.start);
    var rawEnd = minuteValue(item.end);
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd) || rawEnd <= rawStart) return null;

    var from = rawStart;
    var to = rawEnd;
    if (clamp) {
      from = Math.max(clamp[0], Math.min(clamp[1], from));
      to = Math.max(clamp[0], Math.min(clamp[1], to));
    }
    if (to <= from) return null;

    return {
      item: item,
      day: item.day,
      column: column,
      rawStart: rawStart,
      rawEnd: rawEnd,
      start: from,
      end: to,
      span: to - from,
      topPx: from - origin,
      heightPx: to - from,
      gridFrom: 2 + Math.round((from - start) / slotMinutes),
      gridTo: 2 + Math.round((to - start) / slotMinutes)
    };
  }

  var columns = days.map(function (day, column) {
    return { day: day, index: column, blocks: [], bands: [] };
  });
  var blocks = [];
  var bands = [];

  items.forEach(function (item) {
    var column = days.indexOf(item && item.day);
    if (column < 0) return;
    var block = blockFor(item, column);
    if (!block) return;
    columns[column].blocks.push(block);
    blocks.push(block);
  });

  bandItems.forEach(function (item) {
    var column = days.indexOf(item && item.day);
    if (column < 0) return;
    var band = blockFor(item, column);
    if (!band) return;
    columns[column].bands.push(band);
    bands.push(band);
  });

  function byStart(a, b) {
    return a.start - b.start;
  }
  columns.forEach(function (column) {
    column.blocks.sort(byStart);
    column.bands.sort(byStart);
  });

  return {
    days: days,
    start: start,
    end: end,
    slot_minutes: slotMinutes,
    slots: Math.max(1, Math.round((end - start) / slotMinutes)),
    ticks: ticks,
    columns: columns,
    blocks: blocks,
    bands: bands
  };
}


// The demonstration term: the randomized reader document a browser gets when
// it has no saved reader document and no seed.
//
// This is reader source. site.js concatenates it into the published classic
// script, so it must not import anything (docs/adr/0001-classic-script-reader.md).
//
// Builds a fresh, conflict-free demo term. The same function runs in
// Node (for tests) and in the browser, where first visits and the Manage Data
// button call it to replace the demo with a brand-new semester.
function generateDemoTerm(random) {
  var rand = typeof random === "function" ? random : Math.random;
  var DAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var YEAR_LEVELS = ["1st Year", "2nd Year", "3rd Year", "4th Year"];
  var PROGRAMS = ["CS", "IT", "IS", "ENG", "BA"];
  var PREFIXES = ["Prof.", "Engr.", "Dr."];
  var FIRST_NAMES = ["Michael", "Camille", "Rafael", "Clarissa", "Jericho", "Patricia",
    "Angelo", "Bea", "Mark", "Katrina", "Gabriel", "Sofia"];
  var LAST_NAMES = ["Leano", "Santos", "Mendoza", "Reyes", "Bautista", "Villanueva",
    "Cruz", "Aquino", "Dela Cruz", "Navarro"];
  var WINDOWS = [
    ["07:30", "18:00"], ["08:00", "17:00"], ["09:00", "19:00"], ["07:30", "16:00"],
    ["10:00", "18:00"], ["08:30", "17:30"], ["07:00", "15:30"], ["09:30", "18:30"]
  ];
  var ROOM_POOL = [
    { name: "CLAB 1", type: "LAB", capacity: 40 },
    { name: "CLAB 2", type: "LAB", capacity: 35 },
    { name: "CLAB 3", type: "LAB", capacity: 45 },
    { name: "CLAB 4", type: "LAB", capacity: 30 },
    { name: "RM 201", type: "LECTURE", capacity: 50 },
    { name: "RM 202", type: "LECTURE", capacity: 45 },
    { name: "RM 301", type: "LECTURE", capacity: 50 },
    { name: "RM 302", type: "LECTURE", capacity: 45 },
    { name: "RM 401", type: "LECTURE", capacity: 55 }
  ];
  var SUBJECT_POOL = [
    { code: "CC101", name: "Intro to Computing", type: "LEC", category: "MAJOR" },
    { code: "CC102", name: "Computer Programming 2", type: "LEC", category: "MAJOR" },
    { code: "CC102L", name: "Computer Programming 2 Lab", type: "LAB", category: "MAJOR" },
    { code: "ALGO1", name: "Data Structures & Algorithms", type: "LEC", category: "MAJOR" },
    { code: "WEB201", name: "Web Systems", type: "LAB", category: "MAJOR" },
    { code: "NET101", name: "Networking 1", type: "LAB", category: "MAJOR" },
    { code: "DB201", name: "Information Management", type: "LAB", category: "MAJOR" },
    { code: "SE101", name: "Software Engineering", type: "LEC", category: "MAJOR" },
    { code: "AI301", name: "Intelligent Systems", type: "LAB", category: "MAJOR" },
    { code: "OS301", name: "Operating Systems", type: "LEC", category: "MAJOR" },
    { code: "IAS301", name: "Information Assurance", type: "LAB", category: "MAJOR" },
    { code: "IT101", name: "Introduction to Information Technology", type: "LEC", category: "MAJOR" },
    { code: "GE101", name: "Purposive Communication", type: "LEC", category: "MINOR" },
    { code: "GE104", name: "Mathematics in the Modern World", type: "LEC", category: "MINOR" },
    { code: "GE102", name: "Readings in Philippine History", type: "LEC", category: "MINOR" },
    { code: "ENG101", name: "Academic Writing", type: "LEC", category: "MINOR" },
    { code: "ENG102", name: "Oral Communication", type: "LEC", category: "MINOR" },
    { code: "BA101", name: "Principles of Management", type: "LEC", category: "MAJOR" },
    { code: "BA102", name: "Financial Accounting", type: "LEC", category: "MAJOR" },
    { code: "IS201", name: "Systems Analysis and Design", type: "LEC", category: "MAJOR" },
    { code: "MATH101", name: "Calculus 1", type: "LEC", category: "MINOR" },
    { code: "PE102", name: "Rhythmic Activities", type: "LEC", category: "MINOR" },
    { code: "NSTP2", name: "Civic Welfare Training", type: "LEC", category: "MINOR" }
  ];

  function randomInt(min, max) {
    return min + Math.floor(rand() * (max - min + 1));
  }
  function pick(list) {
    return list[Math.floor(rand() * list.length)];
  }
  function shuffled(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rand() * (i + 1));
      var swap = copy[i];
      copy[i] = copy[j];
      copy[j] = swap;
    }
    return copy;
  }
  function pad(value) {
    return (value < 10 ? "0" : "") + value;
  }
  function minutes(value) {
    return Number(String(value).slice(0, 2)) * 60 + Number(String(value).slice(3, 5));
  }
  function clock(value) {
    return pad(Math.floor(value / 60)) + ":" + pad(value % 60);
  }
  function overlaps(start, end, otherStart, otherEnd) {
    return start < otherEnd && otherStart < end;
  }
  function freeSlot(list, sectionId, professorId, roomId, day, start, end) {
    for (var i = 0; i < list.length; i += 1) {
      var other = list[i];
      if (other.day !== day) continue;
      if (!overlaps(start, end, minutes(other.start), minutes(other.end))) continue;
      if (other.section_id === sectionId || other.professor_id === professorId ||
        other.room_id === roomId) return false;
    }
    return true;
  }
  function availableStarts(professor, duration) {
    var from = Math.max(minutes(professor.start), 7 * 60);
    var to = Math.min(minutes(professor.end), 20 * 60) - duration;
    var starts = [];
    for (var value = Math.ceil(from / 30) * 30; value <= to; value += 30) starts.push(value);
    return starts;
  }

  function buildSections() {
    var count = randomInt(6, 8);
    var combos = [];
    PROGRAMS.forEach(function (program) {
      YEAR_LEVELS.forEach(function (year, index) {
        combos.push({ program: program, code: (index + 1) + "A", year: year });
        combos.push({ program: program, code: (index + 1) + "B", year: year });
      });
    });
    var chosen = [];
    YEAR_LEVELS.forEach(function (year) {
      chosen.push(pick(combos.filter(function (item) { return item.year === year; })));
    });
    var rest = shuffled(combos.filter(function (item) { return chosen.indexOf(item) < 0; }));
    while (chosen.length < count && rest.length) chosen.push(rest.shift());
    chosen.sort(function (a, b) {
      return YEAR_LEVELS.indexOf(a.year) - YEAR_LEVELS.indexOf(b.year) ||
        a.program.localeCompare(b.program) || a.code.localeCompare(b.code);
    });
    return chosen.map(function (item, index) {
      return {
        id: "sec-demo-" + (index + 1),
        name: item.program + " " + item.code,
        program: item.program,
        year: item.year,
        term: "2nd Semester"
      };
    });
  }

  function buildProfessors() {
    var count = randomInt(8, 12);
    var used = {};
    var list = [];
    var guard = 0;
    while (list.length < count && guard < 600) {
      guard += 1;
      var name = pick(PREFIXES) + " " + pick(FIRST_NAMES) + " " + pick(LAST_NAMES);
      if (used[name]) continue;
      used[name] = true;
      var hours = pick(WINDOWS);
      var days = shuffled(DAY_ORDER).slice(0, randomInt(4, 6));
      days.sort(function (a, b) { return DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b); });
      list.push({
        id: "p-demo-" + (list.length + 1),
        name: name,
        days: days,
        start: hours[0],
        end: hours[1]
      });
    }
    return list;
  }

  function buildRooms() {
    var count = randomInt(6, 10);
    var labs = shuffled(ROOM_POOL.filter(function (room) { return room.type === "LAB"; }));
    var lectures = shuffled(ROOM_POOL.filter(function (room) { return room.type === "LECTURE"; }));
    var labCount = randomInt(2, Math.min(4, count - 2));
    var chosen = labs.slice(0, labCount).concat(lectures.slice(0, count - labCount));
    return shuffled(chosen).map(function (room, index) {
      return {
        id: "r-demo-" + (index + 1),
        name: room.name,
        capacity: room.capacity,
        type: room.type
      };
    });
  }

  function buildSubjects(professors) {
    var courses = shuffled(SUBJECT_POOL);
    return courses.map(function (course, index) {
      return {
        id: "sub-demo-" + (index + 1),
        code: course.code,
        name: course.name,
        professor_id: professors[index % professors.length].id
      };
    });
  }

  function subjectMeta(subjects, id) {
    for (var i = 0; i < subjects.length; i += 1) {
      if (subjects[i].id === id) return subjects[i].meta;
    }
    return null;
  }

  function chooseSubjects(pool) {
    var count = randomInt(4, 6);
    var labs = shuffled(pool.filter(function (course) { return course.meta.type === "LAB"; }));
    var minors = shuffled(pool.filter(function (course) {
      return course.meta.type === "LEC" && course.meta.category === "MINOR";
    }));
    var chosen = [];
    if (labs.length) chosen.push(labs[0]);
    if (minors.length) chosen.push(minors[0]);
    var skipped = [];
    var rest = shuffled(pool.filter(function (course) { return chosen.indexOf(course) < 0; }));
    while (chosen.length < count && rest.length) {
      var next = rest.shift();
      var labCount = chosen.filter(function (course) { return course.meta.type === "LAB"; }).length;
      if (next.meta.type === "LAB" && labCount >= 2) {
        skipped.push(next);
        continue;
      }
      chosen.push(next);
    }
    while (chosen.length < count && skipped.length) chosen.push(skipped.shift());
    return chosen;
  }

  function placeSingle(section, subject, meta, professor, rooms, assignments, duration) {
    var starts = availableStarts(professor, duration);
    var slots = [];
    shuffled(professor.days).forEach(function (day) {
      starts.forEach(function (start) { slots.push({ day: day, start: start }); });
    });
    slots = shuffled(slots);
    var roomOptions = shuffled(rooms.filter(function (room) { return room.type === meta.roomType; }));
    for (var i = 0; i < slots.length; i += 1) {
      var slot = slots[i];
      var end = slot.start + duration;
      if (!freeSlot(assignments, section.id, professor.id, "", slot.day, slot.start, end)) continue;
      for (var j = 0; j < roomOptions.length; j += 1) {
        var room = roomOptions[j];
        if (!freeSlot(assignments, section.id, professor.id, room.id, slot.day, slot.start, end)) continue;
        pushAssignment(section, subject, meta, professor, room, slot.day, slot.start, end, assignments);
        return true;
      }
    }
    return false;
  }

  function placePaired(section, subject, meta, professor, rooms, assignments) {
    var patterns = [["Mon", "Wed"], ["Tue", "Thu"], ["Fri", "Sat"]].filter(function (pair) {
      return professor.days.indexOf(pair[0]) >= 0 && professor.days.indexOf(pair[1]) >= 0;
    });
    patterns = shuffled(patterns);
    var starts = shuffled(availableStarts(professor, 90));
    var roomOptions = shuffled(rooms.filter(function (room) { return room.type === meta.roomType; }));
    for (var p = 0; p < patterns.length; p += 1) {
      for (var s = 0; s < starts.length; s += 1) {
        var start = starts[s];
        var end = start + 90;
        var pair = patterns[p];
        if (!freeSlot(assignments, section.id, professor.id, "", pair[0], start, end)) continue;
        if (!freeSlot(assignments, section.id, professor.id, "", pair[1], start, end)) continue;
        for (var r = 0; r < roomOptions.length; r += 1) {
          var room = roomOptions[r];
          if (!freeSlot(assignments, section.id, professor.id, room.id, pair[0], start, end)) continue;
          if (!freeSlot(assignments, section.id, professor.id, room.id, pair[1], start, end)) continue;
          pushAssignment(section, subject, meta, professor, room, pair[0], start, end, assignments);
          pushAssignment(section, subject, meta, professor, room, pair[1], start, end, assignments);
          return true;
        }
      }
    }
    return false;
  }

  function pushAssignment(section, subject, meta, professor, room, day, start, end, assignments) {
    assignments.push({
      id: "",
      section_id: section.id,
      subject_id: subject.id,
      class_type: meta.type,
      category: meta.category,
      professor_id: professor.id,
      room_id: room.id,
      day: day,
      start: clock(start),
      end: clock(end)
    });
  }

  for (var attempt = 0; attempt < 120; attempt += 1) {
    var professors = buildProfessors();
    if (professors.length < 8) continue;
    var sections = buildSections();
    var rooms = buildRooms();
    var subjects = buildSubjects(professors);
    subjects.forEach(function (subject) {
      for (var i = 0; i < SUBJECT_POOL.length; i += 1) {
        if (SUBJECT_POOL[i].code === subject.code) {
          subject.meta = {
            type: SUBJECT_POOL[i].type,
            category: SUBJECT_POOL[i].category,
            roomType: SUBJECT_POOL[i].type === "LAB" ? "LAB" : "LECTURE"
          };
        }
      }
    });
    var professorById = {};
    professors.forEach(function (professor) { professorById[professor.id] = professor; });

    var assignments = [];
    var pairedCount = 0;
    var placedAll = true;
    var orderedSections = shuffled(sections);
    for (var s = 0; s < orderedSections.length && placedAll; s += 1) {
      var section = orderedSections[s];
      var sectionPaired = false;
      var chosen = shuffled(chooseSubjects(subjects));
      for (var c = 0; c < chosen.length; c += 1) {
        var subject = chosen[c];
        var meta = subjectMeta(subjects, subject.id);
        var professor = professorById[subject.professor_id];
        var placed = false;
        if (meta.type === "LAB") {
          placed = placeSingle(section, subject, meta, professor, rooms, assignments, 180);
        } else {
          placed = placePaired(section, subject, meta, professor, rooms, assignments);
          if (placed) {
            pairedCount += 1;
            sectionPaired = true;
          } else {
            placed = placeSingle(section, subject, meta, professor, rooms, assignments, 180);
          }
        }
        if (!placed) {
          placedAll = false;
          break;
        }
      }
      if (!sectionPaired) placedAll = false;
    }
    if (!placedAll || pairedCount === 0) continue;

    subjects.forEach(function (subject) { delete subject.meta; });
    assignments.sort(function (a, b) {
      return DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) ||
        minutes(a.start) - minutes(b.start) ||
        a.section_id.localeCompare(b.section_id);
    });
    assignments.forEach(function (item, index) { item.id = "a-demo-" + (index + 1); });
    return {
      version: 2,
      professors: professors,
      sections: sections,
      subjects: subjects,
      rooms: rooms,
      assignments: assignments
    };
  }
  return { version: 2, professors: [], sections: [], subjects: [], rooms: [], assignments: [] };
}

  function colorFor(code) {
    var text = String(code || "");
    var total = 0;
    for (var i = 0; i < text.length; i += 1) total = (total * 31 + text.charCodeAt(i)) >>> 0;
    return PALETTE[total % PALETTE.length];
  }

  function edgeFor(hex) {
    if (PALETTE_EDGES[hex]) return PALETTE_EDGES[hex];
    var value = String(hex || "").replace("#", "");
    if (value.length !== 6) return "rgba(28, 25, 23, .35)";
    var factor = 0.62;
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

  /* Tables that overflow horizontally get a fixed edge shadow as a cue. */
  var scrollHintFrame = 0;
  function queueScrollHints() {
    if (!window.requestAnimationFrame) {
      syncScrollHints();
      return;
    }
    if (scrollHintFrame) return;
    scrollHintFrame = window.requestAnimationFrame(function () {
      scrollHintFrame = 0;
      syncScrollHints();
    });
  }

  function syncScrollHints() {
    Array.prototype.forEach.call(document.querySelectorAll(".scroll-x, .manage-list, .schedule-scroll"), function (node) {
      var host = node.closest(".list-card, .manage-scroll, .schedule-scroll-wrap") || node;
      var max = node.scrollWidth - node.clientWidth;
      var scrollable = max > 2;
      var offset = Math.abs(node.scrollLeft);
      host.classList.toggle("is-scroll-start", scrollable && offset <= 2);
      host.classList.toggle("is-scroll-end", scrollable && offset >= max - 2);
      host.classList.toggle("is-scroll-middle", scrollable && offset > 2 && offset < max - 2);
    });
  }

  function initTheme() {
    var root = document.documentElement;
    var toggle = document.getElementById("theme-toggle");
    var icon = document.getElementById("theme-toggle-icon");
    var paletteToggle = document.getElementById("palette-toggle");
    var paletteLabel = document.getElementById("palette-label");
    var menu = document.getElementById("palette-menu");
    var options = Array.prototype.slice.call(document.querySelectorAll(".palette-option"));
    var palette = root.getAttribute("data-palette") || readSetting(PALETTE_KEY) || "royal";
    if (palette === "spcf") palette = "royal";
    if (!PALETTES[palette]) palette = "royal";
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
      var info = PALETTES[palette] || PALETTES.royal;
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

  // The school name and term subtitle are editable in place. Custom labels are
  // saved per browser; the old term title is migrated once.
  function initHeaderLabels() {
    var schoolEl = document.getElementById("site-school");
    var termEl = document.getElementById("site-term");
    if (!schoolEl && !termEl) return;

    var legacyTitle = /^fall\s+2026\s+timetable$/i;

    function cleanLabel(value, fallback) {
      var text = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
      return text || fallback;
    }

    function migrateLegacyTitles() {
      var keys = HEADER_LEGACY_KEYS.slice();
      try {
        for (var i = 0; i < window.localStorage.length; i += 1) {
          var key = window.localStorage.key(i);
          if (key && key.indexOf("class-scheduler-") === 0 && key !== STORAGE_KEY) keys.push(key);
        }
      } catch (error) { /* private mode */ }
      keys.forEach(function (key) {
        if (legacyTitle.test(String(readSetting(key)).trim())) {
          saveSetting(key, HEADER_TERM_DEFAULT);
        }
      });
    }

    migrateLegacyTitles();

    var schoolFallback = schoolEl
      ? cleanLabel(schoolEl.getAttribute("data-default"), schoolEl.textContent || HEADER_SCHOOL_DEFAULT)
      : "";
    var termFallback = termEl
      ? cleanLabel(termEl.getAttribute("data-default"), HEADER_TERM_DEFAULT)
      : HEADER_TERM_DEFAULT;

    function labelText(el, fallback) {
      return el ? cleanLabel(el.textContent, fallback) : fallback;
    }

    function paintDocumentTitle() {
      var school = labelText(schoolEl, schoolFallback);
      var term = labelText(termEl, termFallback);
      document.title = term + (school ? " · " + school : "");
    }

    function wire(el, key, fallback, migrateTitle) {
      if (!el) return;
      var stored = readSetting(key);
      if (migrateTitle && legacyTitle.test(String(stored).trim())) {
        stored = HEADER_TERM_DEFAULT;
        saveSetting(key, stored);
      }
      var value = cleanLabel(stored, fallback);
      el.textContent = value;
      el.setAttribute("contenteditable", "true");
      el.setAttribute("spellcheck", "false");
      el.setAttribute("role", "textbox");
      el.setAttribute("aria-multiline", "false");
      el.setAttribute("data-default", fallback);
      el.__committed = value;

      el.addEventListener("focus", function () {
        el.__committed = cleanLabel(el.textContent, fallback);
      });

      el.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          el.blur();
        } else if (event.key === "Escape") {
          event.preventDefault();
          el.textContent = el.__committed || fallback;
          el.blur();
        }
      });

      el.addEventListener("paste", function (event) {
        event.preventDefault();
        var text = (event.clipboardData || window.clipboardData).getData("text") || "";
        text = text.replace(/\s+/g, " ").trim();
        if (text && document.execCommand) document.execCommand("insertText", false, text);
      });

      el.addEventListener("blur", function () {
        var clean = cleanLabel(el.textContent, fallback);
        if (el.textContent !== clean) el.textContent = clean;
        el.__committed = clean;
        saveSetting(key, clean);
        paintDocumentTitle();
      });
    }

    wire(schoolEl, HEADER_SCHOOL_KEY, schoolFallback, false);
    wire(termEl, HEADER_TERM_KEY, termFallback, true);
    paintDocumentTitle();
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

    function replayCards(section) {
      if (!section) return;
      Array.prototype.forEach.call(section.querySelectorAll(".class-block"), function (card) {
        card.style.animation = "none";
        // Force a reflow so the entrance animation restarts from the top.
        void card.offsetWidth;
        card.style.animation = "";
      });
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
      replayCards(sectionsById[active]);
      syncScrollHints();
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
      if (isShareHash(window.location.hash)) {
        window.location.reload();
        return;
      }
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
    if (window.location.hash && !isShareHash(window.location.hash)) syncHash(initial);
    resetTop();
    window.addEventListener("load", resetTop);
  }

  function initReader(state, shared) {
    var selected = new Set();
    var sharedPayload = shared || null;
    var sharedDataset = null;
    if (sharedPayload) {
      sharedDataset = {
        sections: [sharedPayload.section],
        subjects: sharedPayload.subjects || [],
        professors: sharedPayload.professors || [],
        rooms: sharedPayload.rooms || [],
        assignments: sharedPayload.assignments || []
      };
    }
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
    var qeModal = document.getElementById("quick-edit-modal");
    var qeForm = document.getElementById("quick-edit-form");
    var qeTitle = document.getElementById("qe-title");
    var qeSubtitle = document.getElementById("qe-subtitle");
    var qeDay = document.getElementById("qe-day");
    var qeStart = document.getElementById("qe-start");
    var qeEnd = document.getElementById("qe-end");
    var qeRoom = document.getElementById("qe-room");
    var qeProfessor = document.getElementById("qe-professor");
    var qeWarning = document.getElementById("qe-warning");
    var qeSave = document.getElementById("qe-save");
    var qeEditing = null;

    var activeSectionId = "";
    try {
      activeSectionId = window.localStorage.getItem(ACTIVE_SECTION_KEY) || "";
    } catch (error) {
      activeSectionId = "";
    }
    var activeProfessorId = "";
    var activeRoomId = "";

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

    function infoFor(assignment, dataset) {
      dataset = dataset || state;
      var subject = byId(dataset.subjects, assignment.subject_id);
      var section = byId(dataset.sections, assignment.section_id);
      var professor = byId(dataset.professors, assignment.professor_id);
      var room = byId(dataset.rooms, assignment.room_id);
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

    var timetableSayTimer = 0;
    function timetableSay(message) {
      var box = document.getElementById("timetable-status");
      if (!box) return;
      box.textContent = message;
      window.clearTimeout(timetableSayTimer);
      timetableSayTimer = window.setTimeout(function () { box.textContent = ""; }, 5000);
    }

    function copyText(text, done) {
      function fallback() { window.prompt("Copy this link:", text); }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
    }

    function buildSharePayload() {
      var section = activeSection();
      if (!section) return null;
      var list = state.assignments.filter(function (item) { return item.section_id === section.id; });
      var subjectIds = {};
      var professorIds = {};
      var roomIds = {};
      list.forEach(function (item) {
        if (item.subject_id) subjectIds[item.subject_id] = true;
        if (item.professor_id) professorIds[item.professor_id] = true;
        if (item.room_id) roomIds[item.room_id] = true;
      });
      return {
        v: 1,
        generatedAt: new Date().toISOString(),
        section: section,
        subjects: state.subjects.filter(function (item) { return subjectIds[item.id]; }),
        professors: state.professors.filter(function (item) { return professorIds[item.id]; }),
        rooms: state.rooms.filter(function (item) { return roomIds[item.id]; }),
        assignments: list
      };
    }

    function shareHref(payload) {
      var url = new URL(window.location.href);
      url.search = "";
      url.hash = "share=" + encodeURIComponent(encodeShareToken(payload, window.LZString));
      return url.href;
    }

    function saveSharedCopy() {
      if (!sharedPayload) return;
      var payload = sharedPayload;
      function addRecord(list, record) {
        if (!record || !record.id) return;
        if (!byId(list, record.id)) list.push(JSON.parse(JSON.stringify(record)));
      }
      addRecord(state.sections, payload.section);
      (payload.professors || []).forEach(function (record) { addRecord(state.professors, record); });
      (payload.subjects || []).forEach(function (record) { addRecord(state.subjects, record); });
      (payload.rooms || []).forEach(function (record) { addRecord(state.rooms, record); });
      (payload.assignments || []).forEach(function (item) {
        if (!byId(state.sections, item.section_id) || !byId(state.subjects, item.subject_id) ||
          !byId(state.rooms, item.room_id)) return;
        var copy = JSON.parse(JSON.stringify(item));
        var duplicate = state.assignments.some(function (other) {
          return other.section_id === copy.section_id && other.subject_id === copy.subject_id &&
            other.day === copy.day && other.start === copy.start && other.end === copy.end &&
            other.room_id === copy.room_id && other.professor_id === copy.professor_id;
        });
        if (duplicate) return;
        if (byId(state.assignments, copy.id)) copy.id = uid("share");
        state.assignments.push(copy);
      });
      saveDocument(storage, state);
      sharedPayload = null;
      sharedDataset = null;
      activeSectionId = payload.section.id;
      saveSetting(ACTIVE_SECTION_KEY, activeSectionId);
      try { window.history.replaceState(null, "", "#timetable"); } catch (error) { /* file:// */ }
      render();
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
          ? '<td class="pick-cell"><label class="pick-star" title="Add to My timetable"><input type="checkbox" class="pick" value="' + esc(item.id) + '"' +
            (selected.has(item.id) ? " checked" : "") +
            ' aria-label="Add ' + esc(info.code) + ' to my timetable"><span aria-hidden="true">★</span></label></td>'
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

    function classBlock(item, dataset, editable, index, block) {
      var info = infoFor(item, dataset);
      var label = info.code + " · " + info.name + " · " + info.classType + " / " + info.category +
        " · " + info.room + " · " + clockLabel(block.rawStart) + "-" + clockLabel(block.rawEnd) + " · " + info.professor;
      var bg = colorFor(info.code);
      var compact = block.span < 60 ? " is-short" : block.span < 75 ? " is-tight" : "";
      var editAttrs = editable
        ? ' data-assignment-id="' + esc(item.id) + '" role="button" tabindex="0" aria-label="Edit ' + esc(info.code) + ' ' + esc(info.section) + '"'
        : "";
      return '<div class="class-block' + compact + '"' + editAttrs + ' style="--enter-delay:' +
        (Math.max(0, index || 0) * 25) + "ms;top:" + block.topPx +
        "px;height:" + block.heightPx + "px;--class-bg:" + bg +
        ";--class-edge:" + edgeFor(bg) + '" title="' + esc(label) + '">' +
        '<div class="class-block-head"><span class="class-block-code">' + esc(info.code) + "</span>" +
          '<span class="class-badges">' +
            '<span class="role-badge ' + info.classType.toLowerCase() + '">' + esc(info.classType) + "</span>" +
            '<span class="role-badge ' + info.category.toLowerCase() + '">' + esc(info.category) + "</span>" +
          "</span></div>" +
        '<div class="class-block-details">' +
          '<span class="class-line">' + ICON_ROOM + "<span>" + esc(info.room) + "</span></span>" +
          '<span class="class-line">' + ICON_CLOCK + "<span>" + esc(clockRange(block.rawStart, block.rawEnd)) + "</span></span>" +
          '<span class="class-line class-block-prof">' + ICON_USER + "<span>" + esc(info.professor) + "</span></span>" +
        "</div>" +
        "</div>";
    }

    function buildSectionGrid(list, dataset, editable) {
      var model = buildTimetableModel({
        days: DAYS,
        start: 7 * 60,
        end: 21 * 60,
        slot_minutes: 30,
        items: list,
        clamp: [7 * 60, 21 * 60],
        pixel_origin: 7 * 60
      });
      var times = "";
      var lines = "";
      model.ticks.forEach(function (tick) {
        times += '<div class="schedule-time' + (tick.hour ? " is-hour" : "") + '">' +
          clockLabel(tick.minutes) + "</div>";
        lines += '<span class="schedule-line' + (tick.hour ? " is-hour" : "") +
          '" style="top:' + tick.topPx + 'px"></span>';
      });
      var lineLayer = '<div class="schedule-lines" aria-hidden="true">' + lines + "</div>";
      var heads = DAYS.map(function (day) { return "<div>" + day + "</div>"; }).join("");
      var enterIndex = 0;
      var columns = model.columns.map(function (column) {
        var blocks = column.blocks.map(function (block) {
          return classBlock(block.item, dataset, editable, enterIndex++, block);
        }).join("");
        return '<div class="schedule-day">' + lineLayer + blocks + "</div>";
      }).join("");
      return '<div class="schedule-scroll-wrap"><div class="schedule-scroll"><div class="schedule">' +
        '<div class="schedule-top"><div class="schedule-top-gutter">Time</div>' +
        '<div class="schedule-days-head">' + heads + "</div>" +
        '<div class="schedule-top-gutter">Time</div></div>' +
        '<div class="schedule-body">' +
        '<div class="schedule-times">' + times + "</div>" +
        '<div class="schedule-days">' + columns + "</div>" +
        '<div class="schedule-times">' + times + "</div>" +
        "</div></div></div></div>";
    }

    function formatHours(hours) {
      var rounded = Math.round(hours * 10) / 10;
      return (rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)) + " h";
    }

    function formatUnits(units) {
      var rounded = Math.round(units * 10) / 10;
      return rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1);
    }

    function datasetIssues(dataset) {
      dataset = dataset || state;
      var list = dataset.assignments || [];
      var issues = [];
      var seen = {};
      function add(message) {
        if (!message || seen[message]) return;
        seen[message] = true;
        issues.push(message);
      }
      for (var i = 0; i < list.length; i += 1) {
        for (var j = i + 1; j < list.length; j += 1) {
          var a = list[i];
          var b = list[j];
          if (a.day !== b.day) continue;
          var aStart = toMinutes(a.start);
          var aEnd = toMinutes(a.end);
          var bStart = toMinutes(b.start);
          var bEnd = toMinutes(b.end);
          if (!(aStart < bEnd && bStart < aEnd)) continue;
          if (a.section_id === b.section_id) add("Section double-booked");
          if (a.professor_id && a.professor_id === b.professor_id) {
            var prof = byId(dataset.professors, a.professor_id);
            add((prof ? prof.name : "A professor") + " double-booked");
          }
          if (a.room_id && a.room_id === b.room_id) {
            var room = byId(dataset.rooms, a.room_id);
            add((room ? room.name : "A room") + " double-booked");
          }
        }
      }
      var perProfessor = {};
      list.forEach(function (item) {
        if (!item.professor_id) return;
        var start = toMinutes(item.start);
        var end = toMinutes(item.end);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return;
        perProfessor[item.professor_id] = (perProfessor[item.professor_id] || 0) + (end - start);
      });
      Object.keys(perProfessor).forEach(function (id) {
        if (perProfessor[id] / 60 > 24) {
          var prof = byId(dataset.professors, id);
          add((prof ? prof.name : "A professor") + " over 24 h/week");
        }
      });
      return issues;
    }

    function scheduleStatsHtml(list, dataset) {
      var stats = documentStats(list);
      var busiest = stats.busiestDay
        ? stats.busiestDay + " (" + (stats.busiestMinutes / 60).toFixed(1) + " h)"
        : "—";
      var issues = datasetIssues(dataset);
      var status = issues.length === 0
        ? '<span class="schedule-status is-ok">✓ 0 Conflicts</span>'
        : '<span class="schedule-status is-warn" title="' + esc(issues.join(" · ")) + '">⚠ ' +
          esc(issues[0]) + (issues.length > 1 ? " +" + (issues.length - 1) + " more" : "") + "</span>";
      return '<div class="schedule-stats">' +
        '<div class="schedule-stat"><span class="schedule-stat-label">Classes</span><strong>' + stats.classes + "</strong></div>" +
        '<div class="schedule-stat"><span class="schedule-stat-label">Weekly hours</span><strong>' + formatHours(stats.totalMinutes / 60) + "</strong></div>" +
        '<div class="schedule-stat"><span class="schedule-stat-label">Total units</span><strong>' + formatUnits(stats.units) + "</strong></div>" +
        '<div class="schedule-stat is-day"><span class="schedule-stat-label">Busiest day</span><strong>' + esc(busiest) + "</strong></div>" +
        status + "</div>";
    }

    function scheduleActions() {
      return '<div class="schedule-head-actions">' +
        '<button type="button" class="btn btn-print" id="share-timetable">' + ICON_SHARE + "<span>Share link</span></button>" +
        '<button type="button" class="btn btn-print" id="print-timetable">' + ICON_PRINT + "<span>Print / Save PDF</span></button>" +
        "</div>";
    }

    function renderSharedTimetable() {
      var payload = sharedPayload;
      var dataset = sharedDataset;
      var banner = '<div class="share-banner"><div><strong>Shared timetable</strong>' +
        '<span>You are viewing a read-only copy of ' + esc(payload.section.name) +
        ". Save it to edit and keep it in this browser.</span></div>" +
        '<button type="button" class="btn btn-primary" id="share-save">Save a copy to my browser</button></div>';
      var header = '<div class="schedule-card-head"><div class="schedule-head"><h2>' + esc(payload.section.name) +
        " — Shared timetable</h2><p>" + esc(payload.section.program || "Program not set") + " · " +
        esc(payload.section.year || "") + (payload.section.term ? " · " + esc(payload.section.term) : "") + "</p></div>" +
        '<button type="button" class="btn btn-print" id="print-timetable">' + ICON_PRINT +
        "<span>Print / Save PDF</span></button></div>";
      timetableBox.innerHTML = '<div class="schedule-card">' + banner + header +
        scheduleStatsHtml(payload.assignments, dataset) +
        buildSectionGrid(payload.assignments, dataset, false) + "</div>";
    }

    function renderTimetable() {
      if (!timetableBox) return;
      if (sharedPayload) { renderSharedTimetable(); return; }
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
        scheduleActions() + "</div>";
      var note = list.length === 0
        ? '<p class="muted section-note">No classes assigned to this section yet.</p>'
        : "";
      timetableBox.innerHTML = '<div class="schedule-card">' + header +
        '<p id="timetable-status" class="timetable-status muted" role="status"></p>' +
        scheduleStatsHtml(list, state) + note + buildSectionGrid(list, state, true) + "</div>";
      syncScrollHints();
    }

    function fillTimeOptions(select, selected) {
      if (!select) return;
      var html = "";
      for (var minute = 7 * 60; minute <= 21 * 60; minute += 30) {
        var value = pad(Math.floor(minute / 60)) + ":" + pad(minute % 60);
        html += '<option value="' + value + '"' + (value === selected ? " selected" : "") + ">" +
          clockLabel(minute) + "</option>";
      }
      select.innerHTML = html;
      if (selected && !Array.prototype.some.call(select.options, function (option) { return option.value === selected; })) {
        var extra = document.createElement("option");
        extra.value = selected;
        extra.textContent = selected;
        extra.selected = true;
        select.appendChild(extra);
      }
    }

    function quickEditValues() {
      return {
        day: qeDay ? qeDay.value : "",
        start: qeStart ? qeStart.value : "",
        end: qeEnd ? qeEnd.value : "",
        room_id: qeRoom ? qeRoom.value : "",
        professor_id: qeProfessor ? qeProfessor.value : ""
      };
    }

    function quickEditConflicts(assignment) {
      var messages = [];
      var from = toMinutes(assignment.start);
      var to = toMinutes(assignment.end);
      if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
        messages.push("The end time must be after the start time.");
        return messages;
      }
      var room = byId(state.rooms, assignment.room_id);
      var professor = byId(state.professors, assignment.professor_id);
      state.assignments.forEach(function (other) {
        if (other.id === assignment.id) return;
        if (other.day !== assignment.day) return;
        if (!(from < toMinutes(other.end) && toMinutes(other.start) < to)) return;
        var otherInfo = infoFor(other);
        if (other.section_id === assignment.section_id) {
          messages.push("This section already has " + otherInfo.code + " " + other.start + "–" + other.end + " on " + other.day + ".");
        } else if (assignment.professor_id && other.professor_id === assignment.professor_id) {
          messages.push((professor ? professor.name : "This professor") + " already teaches " + otherInfo.code + " " + other.start + "–" + other.end + " on " + other.day + ".");
        } else if (assignment.room_id && other.room_id === assignment.room_id) {
          messages.push((room ? room.name : "This room") + " is booked for " + otherInfo.code + " " + other.start + "–" + other.end + " on " + other.day + ".");
        }
      });
      if (professor) {
        if (professor.days && professor.days.length > 0 && professor.days.indexOf(assignment.day) < 0) {
          messages.push(professor.name + " is not available on " + assignment.day + ".");
        }
        var pStart = toMinutes(professor.start);
        var pEnd = toMinutes(professor.end);
        if (Number.isFinite(pStart) && Number.isFinite(pEnd) && pEnd > pStart && (from < pStart || to > pEnd)) {
          messages.push(professor.name + " is only available " + professor.start + "–" + professor.end + ".");
        }
      }
      return messages.filter(function (message, index) {
        return messages.indexOf(message) === index;
      });
    }

    function quickEditRefresh() {
      if (!qeEditing || !qeWarning) return;
      var candidate = JSON.parse(JSON.stringify(qeEditing));
      var values = quickEditValues();
      Object.keys(values).forEach(function (key) { candidate[key] = values[key]; });
      var messages = quickEditConflicts(candidate);
      if (messages.length === 0) {
        qeWarning.className = "qe-warning is-ok";
        qeWarning.textContent = "No conflicts: this slot is free.";
      } else {
        qeWarning.className = "qe-warning is-bad";
        qeWarning.textContent = messages.join(" ");
      }
      qeWarning.hidden = false;
      if (qeSave) qeSave.disabled = messages.length > 0;
    }

    function openQuickEdit(assignment) {
      if (!qeModal || !qeForm || !assignment) return;
      qeEditing = assignment;
      var info = infoFor(assignment);
      if (qeTitle) qeTitle.textContent = info.code + (info.name ? " — " + info.name : "");
      if (qeSubtitle) qeSubtitle.textContent = "Section: " + info.section + " · " + info.classType + " / " + info.category;
      if (qeDay) {
        qeDay.innerHTML = DAYS.map(function (day) {
          return '<option value="' + day + '"' + (day === assignment.day ? " selected" : "") + ">" + day + "</option>";
        }).join("");
      }
      fillTimeOptions(qeStart, assignment.start);
      fillTimeOptions(qeEnd, assignment.end);
      if (qeRoom) {
        var rooms = state.rooms.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
        qeRoom.innerHTML = '<option value="">No room</option>' + rooms.map(function (room) {
          return '<option value="' + esc(room.id) + '"' + (room.id === assignment.room_id ? " selected" : "") + ">" +
            esc(room.name) + "</option>";
        }).join("");
      }
      if (qeProfessor) {
        var professors = state.professors.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
        qeProfessor.innerHTML = '<option value="">FACULTY TBD</option>' + professors.map(function (professor) {
          return '<option value="' + esc(professor.id) + '"' + (professor.id === assignment.professor_id ? " selected" : "") + ">" +
            esc(professor.name) + "</option>";
        }).join("");
      }
      quickEditRefresh();
      showModalLayer(qeModal);
      document.body.classList.add("modal-open");
      if (qeDay) qeDay.focus();
    }

    function closeQuickEdit() {
      if (!qeModal) return;
      hideModalLayer(qeModal);
      document.body.classList.remove("modal-open");
      qeEditing = null;
    }

    if (qeForm) {
      ["change", "input"].forEach(function (kind) {
        qeForm.addEventListener(kind, quickEditRefresh);
      });
      qeForm.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!qeEditing) return;
        var values = quickEditValues();
        var candidate = JSON.parse(JSON.stringify(qeEditing));
        Object.keys(values).forEach(function (key) { candidate[key] = values[key]; });
        var messages = quickEditConflicts(candidate);
        if (messages.length > 0) {
          quickEditRefresh();
          return;
        }
        qeEditing.day = values.day;
        qeEditing.start = values.start;
        qeEditing.end = values.end;
        qeEditing.room_id = values.room_id;
        qeEditing.professor_id = values.professor_id;
        saveDocument(storage, state);
        closeQuickEdit();
        render();
      });
    }
    if (qeModal) {
      qeModal.addEventListener("click", function (event) {
        if (event.target && event.target.closest && event.target.closest("[data-qe-close]")) closeQuickEdit();
      });
    }
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && qeModal && !qeModal.hidden) closeQuickEdit();
    });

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
      var body = state.assignments.length === 0
        ? emptyState(
          "No classes yet",
          "Add classes in Manage Data to see them here.",
          "#manage-data",
          "Open Manage Data"
        )
        : assignmentTable(state.assignments, { picker: true });
      classesView.innerHTML = '<div class="schedule-card list-card">' + body + "</div>";
      filterRows();
      syncScrollHints();
    }

    function availabilityLabel(item) {
      var days = item.days && item.days.length > 0 ? item.days.join(", ") : "Any day";
      var time = item.start && item.end ? item.start + "–" + item.end : "Any time";
      return days + " · " + time;
    }

    function capacityLabel(item) {
      var kind = item.type === "LAB" ? "Computer Lab" : "Lecture Room";
      var capacity = item.capacity == null || item.capacity === "" ? "capacity not set" : item.capacity + " seats";
      return kind + " · " + capacity;
    }

    function renderGroups(kind) {
      var container = kind === "professors" ? professorsView : roomsView;
      if (!container) return;
      var isProfessors = kind === "professors";
      var items = isProfessors ? state.professors : state.rooms;
      var unassigned = isProfessors
        ? state.assignments.filter(function (assignment) { return !assignment.professor_id; })
        : [];
      if (items.length === 0 && unassigned.length === 0) {
        container.innerHTML = emptyState(
          isProfessors ? "No professors yet" : "No rooms yet",
          "Add them in Manage Data.",
          "#manage-data",
          "Open Manage Data"
        );
        return;
      }

      var sorted = items.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
      var options = sorted.map(function (item) {
        return {
          value: item.id,
          label: item.name + " · " + (isProfessors ? availabilityLabel(item) : capacityLabel(item)),
          item: item
        };
      });
      if (unassigned.length > 0) {
        options.push({ value: "__tbd__", label: "FACULTY TBD · Unassigned classes", item: null });
      }

      var stored = isProfessors ? activeProfessorId : activeRoomId;
      var chosen = options.some(function (option) { return option.value === stored; }) ? stored : options[0].value;
      if (isProfessors) activeProfessorId = chosen;
      else activeRoomId = chosen;

      var chosenOption = options.filter(function (option) { return option.value === chosen; })[0] || options[0];
      var list = isProfessors
        ? (chosen === "__tbd__" ? unassigned : state.assignments.filter(function (assignment) { return assignment.professor_id === chosen; }))
        : state.assignments.filter(function (assignment) { return assignment.room_id === chosen; });
      var detail = chosen === "__tbd__"
        ? "No professor assigned yet"
        : isProfessors
          ? "Available " + availabilityLabel(chosenOption.item)
          : "Capacity " + capacityLabel(chosenOption.item);
      var count = list.length + " class" + (list.length === 1 ? "" : "es");

      var optionHtml = options.map(function (option) {
        return '<option value="' + esc(option.value) + '"' + (option.value === chosen ? " selected" : "") + ">" +
          esc(option.label) + "</option>";
      }).join("");
      var label = isProfessors ? "Professor" : "Room";
      var selectId = kind + "-select";
      var selector = '<div class="schedule-card-head group-head"><div class="group-controls">' +
        '<label class="group-label" for="' + selectId + '">' + label + "</label>" +
        '<select class="group-select" id="' + selectId + '" data-group="' + kind + '">' + optionHtml + "</select>" +
        '<p class="group-meta">' + esc(detail) + " · " + count + "</p></div>" +
        '<span class="year-badge">' + count + "</span></div>";
      var note = list.length === 0
        ? '<p class="muted group-empty">No classes for this selection yet.</p>'
        : "";
      container.innerHTML = '<div class="schedule-card">' + selector + note + buildSectionGrid(list) + "</div>";
      syncScrollHints();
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
        gridBox.innerHTML = list.length > 0 ? buildSectionGrid(list) : "";
      }
      writeUrl();
      syncScrollHints();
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
    [professorsView, roomsView].forEach(function (view) {
      if (!view) return;
      view.addEventListener("change", function (event) {
        var select = event.target && event.target.closest ? event.target.closest("select[data-group]") : null;
        if (!select) return;
        var kind = select.getAttribute("data-group");
        if (kind === "professors") activeProfessorId = select.value;
        else if (kind === "rooms") activeRoomId = select.value;
        renderGroups(kind);
      });
    });
    function handleTimetableAction(event) {
      var target = event.target;
      if (!target || !target.closest) return;
      if (target.closest("#print-timetable")) { window.print(); return; }
      if (target.closest("#share-save")) { saveSharedCopy(); return; }
      if (target.closest("#share-timetable")) {
        var payload = buildSharePayload();
        if (!payload) { timetableSay("Open a section with classes first."); return; }
        copyText(shareHref(payload), function () { timetableSay("Share link copied. Opening it shows a read-only timetable."); });
        return;
      }
      var block = target.closest(".class-block[data-assignment-id]");
      if (block && !sharedPayload) {
        var assignment = byId(state.assignments, block.getAttribute("data-assignment-id"));
        if (assignment) openQuickEdit(assignment);
      }
    }

    if (timetableBox) {
      timetableBox.addEventListener("click", handleTimetableAction);
      timetableBox.addEventListener("keydown", function (event) {
        if (event.key !== "Enter" && event.key !== " ") return;
        var block = event.target && event.target.closest ? event.target.closest(".class-block[data-assignment-id]") : null;
        if (!block || sharedPayload) return;
        event.preventDefault();
        var assignment = byId(state.assignments, block.getAttribute("data-assignment-id"));
        if (assignment) openQuickEdit(assignment);
      });
    }
    if (rail && sidebar) {
      rail.addEventListener("click", function () {
        var open = sidebar.classList.toggle("is-open");
        rail.setAttribute("aria-expanded", open ? "true" : "false");
        rail.setAttribute("aria-label", open ? "Close sections" : "Open sections");
        if (open && sectionSearch) sectionSearch.focus();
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

    return { render: render, buildGrid: buildSectionGrid, setActiveSection: setActiveSection };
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
    var modal = document.getElementById("manage-modal");
    var csvInput = document.getElementById("csv-import");
    var forms = {
      section: sectionForm,
      professor: professorForm,
      subject: subjectForm,
      room: roomForm,
      assignment: assignmentForm
    };
    var csvKind = "";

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
      formError("professor", "");
    }

    function resetSubject() {
      subjectForm.reset();
      subjectForm.elements.id.value = "";
      subjectForm.elements.professor_id.value = "";
      document.getElementById("subject-title").textContent = "Add a subject";
      document.getElementById("subject-submit").textContent = "Add subject";
      formError("subject", "");
    }

    function resetRoom() {
      roomForm.reset();
      roomForm.elements.id.value = "";
      roomForm.elements.type.value = "LECTURE";
      document.getElementById("room-title").textContent = "Add a room";
      document.getElementById("room-submit").textContent = "Add room";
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

﻿    function filterValue(id) {
      var input = document.getElementById(id);
      return input ? input.value.trim() : "";
    }

    function matches(query, text) {
      return !query || String(text).toLowerCase().indexOf(query.toLowerCase()) >= 0;
    }

    function emptyBlock(label, addLabel, query) {
      if (query) {
        return '<div class="manage-empty"><strong>No ' + esc(label) + ' match &ldquo;' + esc(query) +
          '&rdquo;.</strong><p>Try a different search.</p></div>';
      }
      return '<div class="manage-empty"><strong>No ' + esc(label) + ' added yet.</strong><p>Click &ldquo;' +
        esc(addLabel) + '&rdquo; or &ldquo;Import CSV&rdquo; to get started.</p></div>';
    }

    function actionButtons(editAction, deleteAction, id) {
      return '<button type="button" class="row-action" data-action="' + editAction + '" data-id="' + esc(id) +
        '" title="Edit">' + ICON_EDIT + "Edit</button>" +
        '<button type="button" class="row-action is-danger" data-action="' + deleteAction + '" data-id="' + esc(id) +
        '" title="Delete">' + ICON_TRASH + "Delete</button>";
    }

    function dayPills(days) {
      if (!days || days.length === 0) return '<span class="day-pills"><span class="day-pill is-any">Any day</span></span>';
      return '<span class="day-pills">' + days.map(function (day) {
        return '<span class="day-pill">' + esc(day) + "</span>";
      }).join("") + "</span>";
    }

    function timeBadge(start, end) {
      var from = toMinutes(start);
      var to = toMinutes(end);
      if (!Number.isFinite(from) || !Number.isFinite(to)) return '<span class="time-badge">Any time</span>';
      return '<span class="time-badge">' + esc(timeLabel(from)) + " &ndash; " + esc(timeLabel(to)) + "</span>";
    }

    function byYearThenName(a, b) {
      var rankA = YEARS.indexOf(a.year);
      var rankB = YEARS.indexOf(b.year);
      return (rankA < 0 ? 99 : rankA) - (rankB < 0 ? 99 : rankB) || a.name.localeCompare(b.name);
    }

    function renderSectionList() {
      if (!sectionManagerList) return;
      var query = filterValue("section-filter");
      var items = state.sections.slice().sort(byYearThenName).filter(function (item) {
        return matches(query, [item.name, item.program, item.year, item.term].join(" "));
      });
      if (items.length === 0) {
        sectionManagerList.innerHTML = emptyBlock("sections", "+ Add section", query);
        return;
      }
      var rows = items.map(function (item) {
        return '<tr><td><span class="cell-name">' + esc(item.name) + "</span></td><td>" +
          esc(item.program || "—") + '</td><td><span class="time-badge">' + esc(item.year) +
          "</span></td><td>" + esc(item.term || "—") + '</td><td class="manage-actions-cell">' +
          actionButtons("edit-section", "delete-section", item.id) + "</td></tr>";
      }).join("");
      sectionManagerList.innerHTML = '<table class="manage-table"><thead><tr><th>Section</th><th>Program</th><th>Year</th><th>Term</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>";
    }

    function renderProfessorList() {
      if (!professorList) return;
      var query = filterValue("professor-filter");
      var items = state.professors.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).filter(function (item) {
        return matches(query, [item.name, (item.days || []).join(" "), item.start, item.end].join(" "));
      });
      if (items.length === 0) {
        professorList.innerHTML = emptyBlock("professors", "+ Add professor", query);
        return;
      }
      var rows = items.map(function (item) {
        return '<tr><td><span class="cell-name">' + esc(item.name) + "</span></td><td>" +
          dayPills(item.days) + "</td><td>" + timeBadge(item.start, item.end) +
          '</td><td class="manage-actions-cell">' + actionButtons("edit-professor", "delete-professor", item.id) +
          "</td></tr>";
      }).join("");
      professorList.innerHTML = '<table class="manage-table"><thead><tr><th>Name</th><th>Available days</th><th>Hours</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>";
    }

    function renderSubjectList() {
      if (!subjectList) return;
      var query = filterValue("subject-filter");
      var items = state.subjects.slice().sort(function (a, b) { return a.code.localeCompare(b.code); }).filter(function (item) {
        var professor = byId(state.professors, item.professor_id);
        return matches(query, [item.code, item.name, professor ? professor.name : ""].join(" "));
      });
      if (items.length === 0) {
        subjectList.innerHTML = emptyBlock("subjects", "+ Add subject", query);
        return;
      }
      var rows = items.map(function (item) {
        var professor = byId(state.professors, item.professor_id);
        return '<tr><td><span class="cell-name">' + esc(item.code) + "</span></td><td>" + esc(item.name) +
          '</td><td>' + esc(professor ? professor.name : "—") + '</td><td class="manage-actions-cell">' +
          actionButtons("edit-subject", "delete-subject", item.id) + "</td></tr>";
      }).join("");
      subjectList.innerHTML = '<table class="manage-table"><thead><tr><th>Code</th><th>Subject</th><th>Professor</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>";
    }

    function renderRoomList() {
      if (!roomList) return;
      var query = filterValue("room-filter");
      var items = state.rooms.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).filter(function (item) {
        var kind = item.type === "LAB" ? "Computer Lab" : "Lecture Room";
        return matches(query, [item.name, kind, item.capacity == null ? "" : item.capacity].join(" "));
      });
      if (items.length === 0) {
        roomList.innerHTML = emptyBlock("rooms", "+ Add room", query);
        return;
      }
      var rows = items.map(function (item) {
        var kind = item.type === "LAB" ? "Computer Lab" : "Lecture Room";
        return '<tr><td><span class="cell-name">' + esc(item.name) + "</span></td><td>" +
          '<span class="time-badge">' + esc(kind) + "</span></td><td>" +
          esc(item.capacity == null ? "—" : item.capacity) + '</td><td class="manage-actions-cell">' +
          actionButtons("edit-room", "delete-room", item.id) + "</td></tr>";
      }).join("");
      roomList.innerHTML = '<table class="manage-table"><thead><tr><th>Room</th><th>Type</th><th>Capacity</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>";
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

    function renderAssignmentList() {
      if (!assignmentList) return;
      var query = filterValue("class-filter");
      var order = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      var items = state.assignments.slice().sort(function (a, b) {
        return (order[a.day] || 9) - (order[b.day] || 9) || a.start.localeCompare(b.start);
      }).filter(function (item) {
        var info = infoFor(item);
        return matches(query, [info.code, info.name, info.section, info.professor, info.room, item.day, item.start, item.end].join(" "));
      });
      if (items.length === 0) {
        assignmentList.innerHTML = emptyBlock("classes", "+ Add class", query);
        return;
      }
      var rows = items.map(function (item) {
        var info = infoFor(item);
        var badges = '<span class="role-badge ' + info.classType.toLowerCase() + '">' + esc(info.classType) + "</span> " +
          '<span class="role-badge ' + info.category.toLowerCase() + '">' + esc(info.category) + "</span>";
        return '<tr><td><span class="cell-name">' + esc(info.code) + '</span><br><span class="cell-muted">' +
          esc(info.name) + "</span></td><td>" + esc(info.section) + "</td><td>" + badges + "</td><td>" +
          esc(info.professor) + "</td><td>" + esc(info.room) + '</td><td><span class="day-pill">' + esc(item.day) +
          "</span><br>" + timeBadge(item.start, item.end) + '</td><td class="manage-actions-cell">' +
          actionButtons("edit-assignment", "delete-assignment", item.id) + "</td></tr>";
      }).join("");
      assignmentList.innerHTML = '<table class="manage-table"><thead><tr><th>Class</th><th>Section</th><th>Tags</th><th>Professor</th><th>Room</th><th>Day / time</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>";
    }

    function renderCounts() {
      var counts = {
        sections: state.sections.length,
        professors: state.professors.length,
        subjects: state.subjects.length,
        rooms: state.rooms.length,
        classes: state.assignments.length
      };
      Array.prototype.forEach.call(section.querySelectorAll("[data-count]"), function (badge) {
        var key = badge.getAttribute("data-count");
        badge.textContent = String(counts[key] || 0);
      });
    }

    function renderLists() {
      renderSectionList();
      renderProfessorList();
      renderSubjectList();
      renderRoomList();
      renderAssignmentList();
      renderCounts();
    }

    function refresh() {
      renderOptions();
      renderLists();
      syncScrollHints();
    }

    function changed(message) {
      saveDocument(storage, state);
      reader.render();
      refresh();
      if (message) setStatus(message, "good");
    }

    function restoreDemoData() {
      var demo = normalizeDocument(generateDemoTerm());
      state.professors = demo.professors;
      state.sections = demo.sections;
      state.subjects = demo.subjects;
      state.rooms = demo.rooms;
      state.assignments = demo.assignments;
      resetSection();
      resetProfessor();
      resetSubject();
      resetRoom();
      resetAssignment();
      changed("Brand-new demo data generated.");
    }

    function openForm(name) {
      var form = forms[name];
      if (!form || !modal) return;
      Object.keys(forms).forEach(function (key) {
        forms[key].hidden = key !== name;
      });
      showModalLayer(modal);
      document.body.classList.add("modal-open");
      var first = form.querySelector('input:not([type="hidden"]), select, button');
      if (first) {
        window.setTimeout(function () { first.focus(); }, 30);
      }
    }

    function closeModal() {
      if (!modal) return;
      hideModalLayer(modal);
      document.body.classList.remove("modal-open");
    }

    function addRecord(name) {
      if (name === "section") resetSection();
      else if (name === "professor") resetProfessor();
      else if (name === "subject") resetSubject();
      else if (name === "room") resetRoom();
      else resetAssignment();
      openForm(name);
    }

    function activateTab(name) {
      Array.prototype.forEach.call(section.querySelectorAll("[data-subtab]"), function (tab) {
        var active = tab.getAttribute("data-subtab") === name;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", active ? "true" : "false");
      });
      Array.prototype.forEach.call(section.querySelectorAll("[data-panel]"), function (panel) {
        panel.hidden = panel.getAttribute("data-panel") !== name;
      });
    }

    function parseCsvText(text) {
      var source = String(text || "").replace(/^\uFEFF/, "");
      var rows = [];
      var row = [];
      var field = "";
      var quoted = false;
      for (var i = 0; i < source.length; i += 1) {
        var ch = source.charAt(i);
        if (quoted) {
          if (ch === '"') {
            if (source.charAt(i + 1) === '"') {
              field += '"';
              i += 1;
            } else {
              quoted = false;
            }
          } else {
            field += ch;
          }
        } else if (ch === '"') {
          quoted = true;
        } else if (ch === ",") {
          row.push(field);
          field = "";
        } else if (ch === "\n") {
          row.push(field);
          rows.push(row);
          row = [];
          field = "";
        } else if (ch === "\r") {
          if (source.charAt(i + 1) !== "\n") {
            row.push(field);
            rows.push(row);
            row = [];
            field = "";
          }
        } else {
          field += ch;
        }
      }
      if (field !== "" || row.length > 0) {
        row.push(field);
        rows.push(row);
      }
      return rows.filter(function (cells) {
        return cells.some(function (cell) { return String(cell).trim() !== ""; });
      });
    }

    function csvObjects(text) {
      var rows = parseCsvText(text);
      if (rows.length < 2) return [];
      var headers = rows.shift().map(function (header) {
        return String(header).trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
      });
      return rows.map(function (cells) {
        var item = {};
        headers.forEach(function (header, index) {
          if (header) item[header] = String(cells[index] == null ? "" : cells[index]).trim();
        });
        return item;
      });
    }

    function csvPick(row, keys) {
      for (var i = 0; i < keys.length; i += 1) {
        var value = row[keys[i]];
        if (value !== undefined && value !== "") return value;
      }
      return "";
    }

    function normalizeDay(value) {
      var key = String(value || "").trim().toLowerCase();
      var map = {
        mon: "Mon", monday: "Mon", tue: "Tue", tues: "Tue", tuesday: "Tue",
        wed: "Wed", weds: "Wed", wednesday: "Wed", thu: "Thu", thur: "Thu",
        thurs: "Thu", thursday: "Thu", fri: "Fri", friday: "Fri", sat: "Sat", saturday: "Sat"
      };
      return map[key] || "";
    }

    function csvDays(value) {
      var seen = {};
      String(value || "").split(/[,;|/]+/).forEach(function (part) {
        var day = normalizeDay(part);
        if (day) seen[day] = true;
      });
      return DAYS.filter(function (day) { return seen[day]; });
    }

    function normalizeTimeText(value) {
      var text = String(value || "").trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, " ");
      if (!text) return "";
      var match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(text);
      if (!match) return "";
      var hours = Number(match[1]);
      var mins = match[2] ? Number(match[2]) : 0;
      var suffix = match[3];
      if (suffix === "pm" && hours < 12) hours += 12;
      if (suffix === "am" && hours === 12) hours = 0;
      if (hours > 23 || mins > 59) return "";
      return pad(hours) + ":" + pad(mins);
    }

    function normalizeYear(value) {
      var text = String(value || "").trim().toLowerCase();
      var match = /([1-4])/.exec(text);
      return match ? YEARS[Number(match[1]) - 1] : "";
    }

    function normalizeTerm(value) {
      var text = String(value || "").trim().toLowerCase();
      if (!text) return "";
      if (text.indexOf("summer") >= 0 || text === "3") return TERMS[2];
      if (text.indexOf("2") >= 0 || text.indexOf("second") >= 0 || text.indexOf("2nd") >= 0) return TERMS[1];
      return TERMS[0];
    }

    function findByName(list, name, key) {
      var wanted = String(name || "").trim().toLowerCase();
      if (!wanted) return null;
      for (var i = 0; i < list.length; i += 1) {
        if (String(list[i][key] || "").trim().toLowerCase() === wanted) return list[i];
      }
      return null;
    }

    function findByIdOrName(list, value, nameKey) {
      var direct = byId(list, value);
      return direct || findByName(list, value, nameKey);
    }

    function importCsv(kind, text) {
      var rows = csvObjects(text);
      var labels = { sections: "section", professors: "professor", subjects: "subject", rooms: "room", classes: "class" };
      var plurals = { sections: "sections", professors: "professors", subjects: "subjects", rooms: "rooms", classes: "classes" };
      var added = 0;
      var skipped = 0;
      if (rows.length === 0) {
        setStatus("That CSV has no data rows. Check the header row and try again.", "bad");
        return;
      }

      rows.forEach(function (row) {
        if (kind === "sections") {
          var name = csvPick(row, ["name", "section", "sectionname"]);
          if (!name || findByName(state.sections, name, "name")) { skipped += 1; return; }
          state.sections.push({
            id: uid("sec"),
            name: name,
            program: csvPick(row, ["program", "programname", "course"]),
            year: normalizeYear(csvPick(row, ["year", "yearlevel"])) || YEARS[0],
            term: normalizeTerm(csvPick(row, ["term", "semester", "termsemester"])) || TERMS[0]
          });
          added += 1;
          return;
        }

        if (kind === "professors") {
          var professorName = csvPick(row, ["name", "professor", "professorname", "instructor"]);
          if (!professorName || findByName(state.professors, professorName, "name")) { skipped += 1; return; }
          var rawDays = csvPick(row, ["days", "day", "availabilitydays"]);
          var days = csvDays(rawDays);
          if (rawDays && days.length === 0) { skipped += 1; return; }
          var start = normalizeTimeText(csvPick(row, ["starttime", "start", "from", "availablefrom"]));
          var end = normalizeTimeText(csvPick(row, ["endtime", "end", "until", "availableuntil", "to"]));
          if ((start || end) && (!start || !end || toMinutes(start) >= toMinutes(end))) { skipped += 1; return; }
          state.professors.push({ id: uid("p"), name: professorName, days: days, start: start, end: end });
          added += 1;
          return;
        }

        if (kind === "subjects") {
          var code = csvPick(row, ["code", "coursecode", "subjectcode"]);
          var subjectName = csvPick(row, ["name", "subjectname", "coursename", "title"]);
          if (!code || !subjectName || findByName(state.subjects, code, "code")) { skipped += 1; return; }
          var professorValue = csvPick(row, ["professor", "professorname", "instructor", "professorid"]);
          var professor = professorValue ? findByIdOrName(state.professors, professorValue, "name") : null;
          if (professorValue && !professor) { skipped += 1; return; }
          state.subjects.push({ id: uid("s"), code: code, name: subjectName, professor_id: professor ? professor.id : "" });
          added += 1;
          return;
        }

        if (kind === "rooms") {
          var roomName = csvPick(row, ["name", "room", "roomname", "roomnumber"]);
          if (!roomName || findByName(state.rooms, roomName, "name")) { skipped += 1; return; }
          var capacity = Number(csvPick(row, ["capacity", "seats", "max"]));
          var roomKind = csvPick(row, ["type", "roomtype", "kind"]);
          var roomType = /lab|computer/i.test(roomKind) ? "LAB" : "LECTURE";
          state.rooms.push({ id: uid("r"), name: roomName, capacity: Number.isFinite(capacity) && capacity > 0 ? capacity : null, type: roomType });
          added += 1;
          return;
        }

        if (kind === "classes") {
          var sectionValue = csvPick(row, ["section", "sectionname", "sectionid"]);
          var subjectValue = csvPick(row, ["subject", "subjectcode", "code", "course", "coursename", "subjectid"]);
          var roomValue = csvPick(row, ["room", "roomname", "roomnumber", "roomid"]);
          var teacherValue = csvPick(row, ["professor", "professorname", "instructor", "professorid"]);
          var sectionRecord = findByIdOrName(state.sections, sectionValue, "name");
          var subjectRecord = findByIdOrName(state.subjects, subjectValue, "code") || findByName(state.subjects, subjectValue, "name");
          var roomRecord = findByIdOrName(state.rooms, roomValue, "name");
          var teacherRecord = teacherValue ? findByIdOrName(state.professors, teacherValue, "name") : null;
          var classDay = normalizeDay(csvPick(row, ["day", "weekday"]));
          var classStart = normalizeTimeText(csvPick(row, ["starttime", "start", "from"]));
          var classEnd = normalizeTimeText(csvPick(row, ["endtime", "end", "until", "to"]));
          var classType = csvPick(row, ["classtype", "type"]).toUpperCase();
          var category = csvPick(row, ["category"]).toUpperCase();
          if (CLASS_TYPES.indexOf(classType) < 0) classType = "LEC";
          if (CATEGORIES.indexOf(category) < 0) category = "MAJOR";
          if (!sectionRecord || !subjectRecord || !roomRecord || !classDay || !classStart || !classEnd ||
              toMinutes(classStart) >= toMinutes(classEnd) || (teacherValue && !teacherRecord)) {
            skipped += 1;
            return;
          }
          if (teacherRecord && availabilityError(teacherRecord, classDay, classStart, classEnd)) {
            skipped += 1;
            return;
          }
          var candidate = {
            id: uid("a"),
            section_id: sectionRecord.id,
            subject_id: subjectRecord.id,
            class_type: classType,
            category: category,
            professor_id: teacherRecord ? teacherRecord.id : "",
            room_id: roomRecord.id,
            day: classDay,
            start: classStart,
            end: classEnd
          };
          if (overlapError(candidate, candidate.id)) { skipped += 1; return; }
          state.assignments.push(candidate);
          added += 1;
        }
      });

      if (added === 0) {
        setStatus("No " + labels[kind] + " imported. Check the CSV headers and try again.", "bad");
        return;
      }
      changed("Imported " + added + " " + plurals[kind] +
        (skipped > 0 ? " (" + skipped + " skipped)" : "") + ".");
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
      closeModal();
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
      closeModal();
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
      closeModal();
      changed(existing ? "Subject updated." : "Subject added.");
    });

    roomForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var id = roomForm.elements.id.value;
      var name = roomForm.elements.name.value.trim();
      var capacityText = roomForm.elements.capacity.value.trim();
      var capacity = capacityText === "" ? null : Number(capacityText);
      var roomType = roomForm.elements.type.value === "LAB" ? "LAB" : "LECTURE";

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
        existing.type = roomType;
      } else {
        state.rooms.push({ id: uid("r"), name: name, capacity: capacity, type: roomType });
      }
      resetRoom();
      closeModal();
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
      closeModal();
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
      openForm("section");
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
      openForm("professor");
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
      openForm("subject");
    }

    function editRoom(id) {
      var item = byId(state.rooms, id);
      if (!item) return;
      resetRoom();
      roomForm.elements.id.value = item.id;
      roomForm.elements.name.value = item.name;
      roomForm.elements.type.value = item.type === "LAB" ? "LAB" : "LECTURE";
      roomForm.elements.capacity.value = item.capacity == null ? "" : String(item.capacity);
      document.getElementById("room-title").textContent = "Edit room";
      document.getElementById("room-submit").textContent = "Save changes";
      openForm("room");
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
      openForm("assignment");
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
        closeModal();
      });
    });

    Array.prototype.forEach.call(section.querySelectorAll("[data-subtab]"), function (tab) {
      tab.addEventListener("click", function () {
        activateTab(tab.getAttribute("data-subtab"));
      });
    });

    ["section-filter", "professor-filter", "subject-filter", "room-filter", "class-filter"].forEach(function (id) {
      var input = document.getElementById(id);
      if (input) input.addEventListener("input", renderLists);
    });

    section.addEventListener("click", function (event) {
      if (!event.target || !event.target.closest) return;
      var addButton = event.target.closest("[data-add]");
      if (addButton) {
        addRecord(addButton.getAttribute("data-add"));
        return;
      }
      var csvButton = event.target.closest("[data-csv]");
      if (csvButton && csvInput) {
        csvKind = csvButton.getAttribute("data-csv");
        csvInput.value = "";
        csvInput.click();
        return;
      }
      if (event.target.closest("[data-modal-close]")) closeModal();
    });

    if (modal) {
      modal.addEventListener("click", function (event) {
        if (event.target && event.target.closest("[data-modal-close]")) closeModal();
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && modal && !modal.hidden) closeModal();
    });

    if (csvInput) {
      csvInput.addEventListener("change", function () {
        var file = csvInput.files && csvInput.files[0];
        if (!file) return;
        var kind = csvKind;
        function apply(text) {
          importCsv(kind, text);
        }
        if (file.text) {
          file.text().then(apply, function () { setStatus("Could not read that file.", "bad"); });
        } else {
          var csvReader = new FileReader();
          csvReader.onload = function () { apply(String(csvReader.result || "")); };
          csvReader.onerror = function () { setStatus("Could not read that file.", "bad"); };
          csvReader.readAsText(file);
        }
        csvInput.value = "";
      });
    }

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
          var imported = normalizeDocument(raw);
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

    var demoButton = document.getElementById("generate-demo-data");
    if (demoButton) {
      demoButton.addEventListener("click", function () {
        var hasData = state.professors.length || state.sections.length || state.subjects.length ||
          state.rooms.length || state.assignments.length;
        if (hasData && !window.confirm("Replace everything saved in this browser with a brand-new randomized demo term?")) return;
        restoreDemoData();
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
    activateTab("sections");
    refresh();

    return { refresh: refresh };
  }

  function initAutoGenerate(state, reader, manager) {
    var section = document.getElementById("auto-generate");
    if (!section) return;

    var sectionsBox = document.getElementById("ag-sections");
    var sectionsEmpty = document.getElementById("ag-sections-empty");
    var subjectsBox = document.getElementById("ag-subjects");
    var subjectsEmpty = document.getElementById("ag-subjects-empty");
    var subjectCount = document.getElementById("ag-subject-count");
    var selectAll = document.getElementById("ag-select-all");
    var startSelect = document.getElementById("ag-start");
    var endSelect = document.getElementById("ag-end");
    var nextButton = document.getElementById("ag-next");
    var backOne = document.getElementById("ag-back-1");
    var backTwo = document.getElementById("ag-back-2");
    var generateButton = document.getElementById("ag-generate");
    var shuffleButton = document.getElementById("ag-shuffle");
    var applyButton = document.getElementById("ag-apply");
    var summaryBox = document.getElementById("ag-summary");
    var banner = document.getElementById("ag-banner");
    var previewBox = document.getElementById("ag-preview");
    var previewNote = document.getElementById("ag-preview-note");
    var sectionSelect = document.getElementById("ag-section-select");
    var conflictsBox = document.getElementById("ag-conflicts");
    var stepStatus = document.getElementById("ag-step1-status");
    if (!sectionsBox || !subjectsBox) return;

    var selected = {};
    var config = {};
    var draft = null;
    var draftSectionId = "";
    var PAIRS = [["Mon", "Wed"], ["Tue", "Thu"], ["Fri", "Sat"]];
    var DURATIONS = [60, 90, 120, 180];

    function status(message) {
      if (stepStatus) stepStatus.textContent = message || "";
    }

    function keyFor(sectionId, subjectId) {
      return sectionId + "::" + subjectId;
    }

    function configFor(sectionId, subjectId) {
      var key = keyFor(sectionId, subjectId);
      if (!config[key]) {
        config[key] = { include: true, type: "LEC", pattern: "1x", duration: 90 };
      }
      return config[key];
    }

    function chosenSections() {
      return state.sections.filter(function (item) { return selected[item.id]; });
    }

    function sortSections(list) {
      return list.slice().sort(function (a, b) {
        var rankA = YEARS.indexOf(a.year);
        var rankB = YEARS.indexOf(b.year);
        return (rankA < 0 ? 99 : rankA) - (rankB < 0 ? 99 : rankB) || a.name.localeCompare(b.name);
      });
    }

    function minutesText(minutes) {
      var hours = minutes / 60;
      return hours === 1 ? "1 hr" : String(hours).replace(/.0$/, "") + " hrs";
    }

    function durationOptions(value) {
      return DURATIONS.map(function (minutes) {
        return '<option value="' + minutes + '"' + (minutes === value ? " selected" : "") + ">" + minutesText(minutes) + "</option>";
      }).join("");
    }

    function updateSelectAll() {
      if (!selectAll) return;
      var total = state.sections.length;
      var count = chosenSections().length;
      selectAll.checked = total > 0 && count === total;
      selectAll.indeterminate = count > 0 && count < total;
    }

    function includedCount() {
      var total = 0;
      chosenSections().forEach(function (item) {
        state.subjects.forEach(function (subject) {
          if (configFor(item.id, subject.id).include) total += 1;
        });
      });
      return total;
    }

    function renderSections() {
      var list = sortSections(state.sections);
      sectionsBox.innerHTML = list.map(function (item) {
        var on = Boolean(selected[item.id]);
        var meta = (item.program || "No program") + " · " + item.year + (item.term ? " · " + item.term : "");
        return '<label class="ag-section"><input type="checkbox" data-ag-section="' + esc(item.id) + '"' + (on ? " checked" : "") + ">" +
          '<span class="ag-section-main"><span class="ag-section-name">' + esc(item.name) + "</span>" +
          '<span class="ag-section-meta">' + esc(meta) + "</span></span>" +
          '<span class="year-badge">' + esc(item.year) + "</span></label>";
      }).join("");
      if (sectionsEmpty) sectionsEmpty.hidden = list.length > 0;
      updateSelectAll();
      renderSubjects();
    }

    function renderSubjects() {
      var list = sortSections(chosenSections());
      if (state.subjects.length === 0) {
        subjectsBox.innerHTML = '<p class="wizard-empty">No subjects yet. Add subjects in <a href="#manage-data">Manage Data</a> first.</p>';
        if (subjectsEmpty) subjectsEmpty.hidden = true;
        if (subjectCount) subjectCount.textContent = "";
        return;
      }
      if (list.length === 0) {
        subjectsBox.innerHTML = "";
        if (subjectsEmpty) subjectsEmpty.hidden = false;
        if (subjectCount) subjectCount.textContent = "";
        return;
      }
      if (subjectsEmpty) subjectsEmpty.hidden = true;
      var subjects = state.subjects.slice().sort(function (a, b) { return a.code.localeCompare(b.code); });
      var included = 0;
      var groups = list.map(function (item) {
        var rows = subjects.map(function (subject) {
          var cfg = configFor(item.id, subject.id);
          if (cfg.include) included += 1;
          var professor = byId(state.professors, subject.professor_id);
          return '<div class="ag-subject-row' + (cfg.include ? "" : " is-off") + '" data-ag-row="' + esc(keyFor(item.id, subject.id)) + '">' +
            '<label class="ag-subject-pick"><input type="checkbox" data-ag-include' + (cfg.include ? " checked" : "") + ">" +
            "<span><b>" + esc(subject.code) + "</b> " + esc(subject.name) + "</span></label>" +
            '<span class="ag-subject-prof">' + esc(professor ? professor.name : "Faculty TBD") + "</span>" +
            '<select data-ag-field="type"><option value="LEC"' + (cfg.type === "LEC" ? " selected" : "") + ">LEC</option>" +
            '<option value="LAB"' + (cfg.type === "LAB" ? " selected" : "") + ">LAB</option></select>" +
            '<select data-ag-field="pattern"><option value="1x"' + (cfg.pattern === "1x" ? " selected" : "") + ">1x / week</option>" +
            '<option value="2x"' + (cfg.pattern === "2x" ? " selected" : "") + ">2x / week</option></select>" +
            '<select data-ag-field="duration">' + durationOptions(cfg.duration) + "</select></div>";
        }).join("");
        return '<div class="ag-subject-group"><div class="ag-subject-group-head"><h5>' + esc(item.name) + "</h5>" +
          '<span class="muted">' + subjects.length + " subject" + (subjects.length === 1 ? "" : "s") + "</span></div>" + rows + "</div>";
      }).join("");
      subjectsBox.innerHTML = groups;
      if (subjectCount) subjectCount.textContent = included + " selected";
    }

    function checked(id) {
      var box = document.getElementById(id);
      return box ? box.checked : false;
    }

    function readRules() {
      var start = toMinutes(startSelect ? startSelect.value : "07:30");
      var end = toMinutes(endSelect ? endSelect.value : "20:30");
      if (!Number.isFinite(start)) start = 7 * 60 + 30;
      if (!Number.isFinite(end)) end = 20 * 60 + 30;
      if (end <= start) end = Math.min(start + 60, 21 * 60);
      if (end <= start) end = start + 60;
      return {
        availability: checked("ag-rule-availability"),
        conflicts: checked("ag-rule-conflicts"),
        labRooms: checked("ag-rule-labrooms"),
        lunch: checked("ag-rule-lunch"),
        start: start,
        end: end
      };
    }

    function roomsFor(type, rules) {
      var rooms = state.rooms.slice();
      var labs = rooms.filter(function (item) { return item.type === "LAB"; });
      if (type === "LAB") return rules.labRooms ? labs : rooms;
      var lectures = rooms.filter(function (item) { return item.type !== "LAB"; });
      return lectures.length > 0 ? lectures : rooms;
    }

    function professorAllows(professor, day, start, end, rules) {
      if (!professor || !rules.availability) return true;
      if (professor.days && professor.days.length > 0 && professor.days.indexOf(day) < 0) return false;
      var from = toMinutes(professor.start);
      var until = toMinutes(professor.end);
      if (Number.isFinite(from) && Number.isFinite(until) && (start < from || end > until)) return false;
      return true;
    }

    function placeFree(day, start, end, task, room, placed) {
      for (var i = 0; i < placed.length; i += 1) {
        var item = placed[i];
        if (item.day !== day) continue;
        var itemStart = toMinutes(item.start);
        var itemEnd = toMinutes(item.end);
        if (!(itemStart < end && start < itemEnd)) continue;
        if (item.room_id === room.id) return false;
        if (item.section_id === task.section.id) return false;
        if (task.professor && item.professor_id === task.professor.id) return false;
      }
      return true;
    }

    function chooseRoom(rooms, days, start, end, task, placed) {
      for (var i = 0; i < rooms.length; i += 1) {
        var room = rooms[i];
        var ok = true;
        for (var d = 0; d < days.length; d += 1) {
          if (!placeFree(days[d], start, end, task, room, placed)) { ok = false; break; }
        }
        if (ok) return room;
      }
      return null;
    }

    function findSlots(task, rules, placed) {
      var rooms = roomsFor(task.type, rules);
      var slots = [];
      if (rooms.length === 0) return slots;
      if (task.pattern === "2x") {
        PAIRS.forEach(function (pair) {
          for (var start = rules.start; start + task.duration <= rules.end; start += 30) {
            var end = start + task.duration;
            if (rules.lunch && start < 13 * 60 && end > 12 * 60) continue;
            if (!professorAllows(task.professor, pair[0], start, end, rules)) continue;
            if (!professorAllows(task.professor, pair[1], start, end, rules)) continue;
            var room = chooseRoom(rooms, pair, start, end, task, placed);
            if (room) slots.push({ days: pair, start: start, end: end, room: room });
          }
        });
      } else {
        DAYS.forEach(function (day) {
          for (var start = rules.start; start + task.duration <= rules.end; start += 30) {
            var end = start + task.duration;
            if (rules.lunch && start < 13 * 60 && end > 12 * 60) continue;
            if (!professorAllows(task.professor, day, start, end, rules)) continue;
            var room = chooseRoom(rooms, [day], start, end, task, placed);
            if (room) slots.push({ days: [day], start: start, end: end, room: room });
          }
        });
      }
      return slots;
    }

    function buildTasks() {
      var tasks = [];
      chosenSections().forEach(function (item) {
        state.subjects.forEach(function (subject) {
          var cfg = configFor(item.id, subject.id);
          if (!cfg.include) return;
          tasks.push({
            section: item,
            subject: subject,
            type: cfg.type === "LAB" ? "LAB" : "LEC",
            pattern: cfg.pattern === "2x" ? "2x" : "1x",
            duration: DURATIONS.indexOf(Number(cfg.duration)) >= 0 ? Number(cfg.duration) : 90,
            professor: byId(state.professors, subject.professor_id)
          });
        });
      });
      return tasks;
    }

    function conflictReason(task, rules) {
      var rooms = roomsFor(task.type, rules);
      if (rooms.length === 0) {
        return task.type === "LAB" && rules.labRooms
          ? "No Computer Lab room is available. Add one in Manage Data."
          : "No room is available to place this class.";
      }
      if (task.professor && rules.availability) {
        var days = task.professor.days || [];
        if (days.length > 0) {
          if (task.pattern === "2x") {
            var anyPair = PAIRS.some(function (pair) {
              return pair.every(function (day) { return days.indexOf(day) >= 0; });
            });
            if (!anyPair) {
              return "No matching M/W, T/Th or F/S day pair is available for Prof. " + task.professor.name + ".";
            }
          } else if (DAYS.every(function (day) { return days.indexOf(day) < 0; })) {
            return "Prof. " + task.professor.name + " is not available on any scheduled day.";
          }
        }
        var from = toMinutes(task.professor.start);
        var until = toMinutes(task.professor.end);
        if (Number.isFinite(from) && Number.isFinite(until) && until - from < task.duration) {
          return "Prof. " + task.professor.name + "'s available hours are too short for a " + minutesText(task.duration) + " class.";
        }
      }
      if (rules.end - rules.start < task.duration) {
        return "The school-hours window is shorter than a " + minutesText(task.duration) + " class.";
      }
      if (task.pattern === "2x") {
        return "No matching M/W, T/Th or F/S slot is free for this subject.";
      }
      return "No conflict-free " + minutesText(task.duration) + " slot is free for this subject.";
    }

    function generateDraft() {
      var rules = readRules();
      var tasks = buildTasks();
      var placed = rules.conflicts ? state.assignments.slice() : [];
      var generated = [];
      var conflicts = [];

      var ranked = tasks.map(function (task) {
        return { task: task, count: findSlots(task, rules, placed).length };
      });
      ranked.sort(function (a, b) {
        if (a.count !== b.count) return a.count - b.count;
        if (a.task.type !== b.task.type) return a.task.type === "LAB" ? -1 : 1;
        if (a.task.pattern !== b.task.pattern) return a.task.pattern === "2x" ? -1 : 1;
        return 0;
      });

      ranked.forEach(function (entry) {
        var task = entry.task;
        var slots = findSlots(task, rules, placed);
        if (slots.length === 0) {
          conflicts.push({
            section: task.section.name,
            code: task.subject.code,
            name: task.subject.name,
            reason: conflictReason(task, rules)
          });
          return;
        }
        var slot = slots[Math.floor(Math.random() * slots.length)];
        slot.days.forEach(function (day) {
          var assignment = {
            id: uid("ag"),
            section_id: task.section.id,
            subject_id: task.subject.id,
            class_type: task.type,
            category: "MAJOR",
            professor_id: task.professor ? task.professor.id : "",
            room_id: slot.room.id,
            day: day,
            start: hhmm(slot.start),
            end: hhmm(slot.end)
          };
          generated.push(assignment);
          placed.push(assignment);
        });
      });

      return { assignments: generated, conflicts: conflicts, rules: rules };
    }

    function renderPreview() {
      if (!draft) return;
      var sectionIds = chosenSections().map(function (item) { return item.id; });
      if (sectionIds.indexOf(draftSectionId) < 0) draftSectionId = sectionIds[0] || "";
      if (sectionSelect) {
        sectionSelect.innerHTML = chosenSections().map(function (item) {
          return '<option value="' + esc(item.id) + '"' + (item.id === draftSectionId ? " selected" : "") + ">" + esc(item.name) + "</option>";
        }).join("");
      }
      var current = byId(state.sections, draftSectionId);
      var list = draft.assignments.filter(function (item) { return item.section_id === draftSectionId; });
      if (previewBox) {
        previewBox.innerHTML = current
          ? '<div class="schedule-card">' + reader.buildGrid(list) + "</div>"
          : '<div class="empty-state"><strong>No section selected</strong><p>Choose a section above.</p></div>';
      }
      if (previewNote) {
        previewNote.textContent = current
          ? current.name + " · " + list.length + " session" + (list.length === 1 ? "" : "s")
          : "";
      }
      var total = draft.assignments.length;
      var unscheduled = draft.conflicts.length;
      if (banner) {
        banner.className = "ag-banner" + (unscheduled > 0 ? " is-warn" : "");
        banner.innerHTML = "<strong>" + total + " class" + (total === 1 ? "" : "es") + " scheduled</strong>" +
          "<span>" + unscheduled + " unscheduled</span>" +
          "<span>" + timeLabel(draft.rules.start) + " – " + timeLabel(draft.rules.end) + " school hours</span>";
      }
      if (conflictsBox) {
        if (unscheduled === 0) {
          conflictsBox.innerHTML = '<div class="ag-conflicts-card"><div class="ag-conflicts-head"><h4>Conflict report</h4>' +
            '<span class="muted">All clear</span></div><div class="ag-conflicts-ok">Every selected subject fitted without breaking a rule.</div></div>';
        } else {
          conflictsBox.innerHTML = '<div class="ag-conflicts-card"><div class="ag-conflicts-head"><h4>Unscheduled / conflict report</h4>' +
            '<span class="muted">' + unscheduled + " item" + (unscheduled === 1 ? "" : "s") + "</span></div>" +
            draft.conflicts.map(function (conflict) {
              return '<div class="ag-conflict"><span class="ag-conflict-tag">UNSCHEDULED</span><div>' +
                "<strong>" + esc(conflict.code) + "</strong> <span>" + esc(conflict.name) + " · " + esc(conflict.section) + "</span>" +
                "<p>" + esc(conflict.reason) + "</p></div></div>";
            }).join("") + "</div>";
        }
      }
    }

    function showStep(step) {
      Array.prototype.forEach.call(section.querySelectorAll("[data-wizard-step]"), function (card) {
        card.hidden = Number(card.getAttribute("data-wizard-step")) !== step;
      });
      Array.prototype.forEach.call(section.querySelectorAll("[data-stepdot]"), function (dot) {
        var value = Number(dot.getAttribute("data-stepdot"));
        dot.classList.toggle("is-active", value === step);
        dot.classList.toggle("is-done", value < step);
      });
      if (section.scrollIntoView) section.scrollIntoView({ block: "start" });
      else window.scrollTo(0, 0);
    }

    function sessionCount() {
      var total = 0;
      chosenSections().forEach(function (item) {
        state.subjects.forEach(function (subject) {
          var cfg = configFor(item.id, subject.id);
          if (cfg.include) total += cfg.pattern === "2x" ? 2 : 1;
        });
      });
      return total;
    }

    function goStepTwo() {
      var chosen = chosenSections();
      if (chosen.length === 0) { status("Choose at least one section."); return; }
      var included = includedCount();
      if (included === 0) { status("Choose at least one subject to schedule."); return; }
      status("");
      var rules = readRules();
      var sessions = sessionCount();
      if (summaryBox) {
        summaryBox.innerHTML =
          '<div class="ag-summary-item"><strong>' + chosen.length + "</strong><span>section" + (chosen.length === 1 ? "" : "s") + "</span></div>" +
          '<div class="ag-summary-item"><strong>' + included + "</strong><span>subject" + (included === 1 ? "" : "s") + " to schedule</span></div>" +
          '<div class="ag-summary-item"><strong>' + sessions + "</strong><span>weekly session" + (sessions === 1 ? "" : "s") + "</span></div>" +
          '<div class="ag-summary-item"><strong>' + timeLabel(rules.start) + " – " + timeLabel(rules.end) + "</strong><span>school hours</span></div>";
      }
      showStep(2);
    }

    function runGenerate() {
      if (includedCount() === 0) {
        showStep(1);
        status("Choose at least one subject to schedule.");
        return;
      }
      var chosen = chosenSections();
      draft = generateDraft();
      draftSectionId = chosen[0] ? chosen[0].id : "";
      renderPreview();
      showStep(3);
    }

    function applyDraft() {
      if (!draft) return;
      if (draft.assignments.length === 0) {
        if (banner) {
          banner.className = "ag-banner is-warn";
          banner.innerHTML = "<strong>Nothing to publish</strong><span>Fix the conflict report or loosen the rules, then regenerate.</span>";
        }
        return;
      }
      var mode = "append";
      var radio = section.querySelector('input[name="ag-mode"]:checked');
      if (radio) mode = radio.value;
      var ids = chosenSections().map(function (item) { return item.id; });
      if (mode === "replace") {
        state.assignments = state.assignments.filter(function (item) {
          return ids.indexOf(item.section_id) < 0;
        });
      }
      draft.assignments.forEach(function (item) { state.assignments.push(item); });
      saveDocument(storage, state);
      reader.render();
      if (manager && manager.refresh) manager.refresh();
      var target = draftSectionId && ids.indexOf(draftSectionId) >= 0 ? draftSectionId : ids[0];
      if (target && reader.setActiveSection) reader.setActiveSection(target);
      window.location.hash = "timetable";
      draft = null;
      showStep(1);
    }

    sectionsBox.addEventListener("change", function (event) {
      var box = event.target && event.target.closest ? event.target.closest("input[data-ag-section]") : null;
      if (!box) return;
      var id = box.getAttribute("data-ag-section");
      if (box.checked) selected[id] = true;
      else delete selected[id];
      status("");
      renderSubjects();
      updateSelectAll();
    });

    if (selectAll) {
      selectAll.addEventListener("change", function () {
        selected = {};
        if (selectAll.checked) {
          state.sections.forEach(function (item) { selected[item.id] = true; });
        }
        renderSections();
      });
    }

    subjectsBox.addEventListener("change", function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      var row = target.closest("[data-ag-row]");
      if (!row) return;
      var key = row.getAttribute("data-ag-row");
      var cfg = config[key];
      if (!cfg) return;
      if (target.hasAttribute("data-ag-include")) {
        cfg.include = target.checked;
        row.classList.toggle("is-off", !cfg.include);
      } else {
        var field = target.getAttribute("data-ag-field");
        if (field === "type") cfg.type = target.value === "LAB" ? "LAB" : "LEC";
        else if (field === "pattern") cfg.pattern = target.value === "2x" ? "2x" : "1x";
        else if (field === "duration") cfg.duration = Number(target.value);
      }
      if (subjectCount) subjectCount.textContent = includedCount() + " selected";
    });

    if (nextButton) nextButton.addEventListener("click", goStepTwo);
    if (backOne) backOne.addEventListener("click", function () { renderSections(); showStep(1); });
    if (backTwo) backTwo.addEventListener("click", function () { renderSections(); showStep(1); });
    if (generateButton) generateButton.addEventListener("click", runGenerate);
    if (shuffleButton) shuffleButton.addEventListener("click", runGenerate);
    if (applyButton) applyButton.addEventListener("click", applyDraft);
    if (sectionSelect) {
      sectionSelect.addEventListener("change", function () {
        draftSectionId = sectionSelect.value;
        renderPreview();
      });
    }

    window.addEventListener("hashchange", function () {
      if (String(window.location.hash || "").replace(/^#/, "") === "auto-generate") {
        renderSections();
      }
    });

    renderSections();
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
        professors = normalizeDocument(JSON.parse(raw)).professors;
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

  var sharedPayload = readShareFromHash(window.location.hash, window.LZString);
  hoistModals();
  initTheme();
  initHeaderLabels();
  initTabs();
  var state = loadDocument({ storage: storage, seed: window.SCHEDULER_SEED, demo: generateDemoTerm });
  saveDocument(storage, state);
  var reader = initReader(state, sharedPayload);
  var manager = initManageData(state, reader);
  initAutoGenerate(state, reader, manager);
  reader.render();
  manager.refresh();
  document.addEventListener("scroll", queueScrollHints, true);
  window.addEventListener("resize", queueScrollHints);
  syncScrollHints();
  var professors = window.PROFESSORS;
  if (professors) initAvailability(professors);
})();
