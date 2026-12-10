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

export function hhmm(minutes) {
  return pad(Math.floor(minutes / 60)) + ":" + pad(minutes % 60);
}

export function timeLabel(minutes) {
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

export function documentStats(assignments) {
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

export function normalizeDocument(raw) {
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
export function loadDocument(options) {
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

export function saveDocument(storage, doc) {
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
export function documentFromPublished(data, placements) {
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
export function encodeShareToken(payload, lz) {
  var json = JSON.stringify(payload);
  if (lz && lz.compressToEncodedURIComponent) {
    try { return "lz:" + lz.compressToEncodedURIComponent(json); } catch (error) { /* fall through */ }
  }
  return "b64:" + btoa(unescape(encodeURIComponent(json)));
}

export function decodeShareToken(token, lz) {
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

export function readShareFromHash(hash, lz) {
  var match = /(?:^#|&)share=([^&]+)/.exec(String(hash || ""));
  if (!match) return null;
  var token = match[1];
  try { token = decodeURIComponent(token); } catch (error) { /* keep raw */ }
  var payload = decodeShareToken(token, lz);
  if (!payload || !payload.section || !Array.isArray(payload.assignments)) return null;
  return payload;
}

export function isShareHash(hash) {
  return /(?:^#|&)share=/.test(String(hash || ""));
}
