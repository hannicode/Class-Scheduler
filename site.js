// site.js - the static reader site that gets published.
//
// It is plain HTML, CSS and a little JavaScript, written next to the published
// schedule.csv so that GitHub Pages (or any static host, or a USB stick) can
// serve it with no server, no database and no build step. Readers get the
// timetable plus a Manage Data tab that edits their own copy in localStorage.
//
// If the registrar has published a schedule, it is embedded once as a starting
// point for a browser that has no saved data yet. Otherwise a brand-new install
// generates a realistic, conflict-free SPCF demo term on its first visit.
//
// Two pages are built:
//   index.html / schedule.html  the timetable, search and personal builder
//   availability.html           a no-login form that produces a code to paste
//                               back into the admin app

import { createHash } from "node:crypto";
import { DAYS, formatHhmm } from "./data.js";
import { escapeHtml, TIMETABLE_CSS } from "./pages.js";

const YEAR_LEVELS = ["1st Year", "2nd Year", "3rd Year", "4th Year"];
const TERM_LABELS = ["1st Semester", "2nd Semester", "Summer"];
const DEFAULT_SCHOOL_NAME = "Systems Plus College Foundation";
const DEFAULT_HEADER_TERM = "Class Schedule • A.Y. 2026–2027 • 2nd Semester";

// Builds a fresh, conflict-free SPCF-style demo term. The same function runs in
// Node (for tests) and in the browser, where first visits and the Manage Data
// button call it to replace the demo with a brand-new semester.
function generateDemoData(random) {
  var rand = typeof random === "function" ? random : Math.random;
  var DAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var YEAR_LEVELS = ["1st Year", "2nd Year", "3rd Year", "4th Year"];
  var PROGRAMS = ["BSCS", "BSIT", "BSIS", "BSEMC", "BSCpE"];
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
      var window = pick(WINDOWS);
      var days = shuffled(DAY_ORDER).slice(0, randomInt(4, 6));
      days.sort(function (a, b) { return DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b); });
      list.push({
        id: "p-demo-" + (list.length + 1),
        name: name,
        days: days,
        start: window[0],
        end: window[1]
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

export { generateDemoData };

const SITE_CSS = `
${TIMETABLE_CSS}
:root {
  color-scheme: light;
  /* Warm beige / sand light mode: easy on the eyes, never washed-out white. */
  --bg-page: #efeae1;
  --bg-card: #faf7f2;
  --bg-elevated: #fdfbf7;
  --bg-subtle: #f4efe6;
  --bg-header: #e6dfd3;
  --bg-hover: #f0e8da;
  --text-primary: #1c1917;
  --text-secondary: #57534e;
  --text-muted: #786f66;
  --border-color: #cfc6b6;
  --border-strong: #b6ab99;
  --accent-primary: #1d4ed8;
  --accent-strong: #1e40af;
  --accent-soft: #dbeafe;
  --accent-highlight: #eab308;
  --accent-contrast: #ffffff;
  --accent-text: #1d4ed8;
  --danger: #b91c1c;
  --danger-strong: #b91c1c;
  --success: #15803d;
  /* Apple HIG surface language: hairlines, frosted glass, matte shadows. */
  --hairline: rgba(0, 0, 0, .08);
  --hairline-strong: rgba(0, 0, 0, .14);
  --glass-bg: rgba(250, 247, 242, .72);
  --glass-track: rgba(120, 120, 128, .12);
  --apple-blue: #007aff;
  --apple-green: #34c759;
  --apple-amber: #ff9500;
  --apple-purple: #af52de;
  --apple-red: #ff3b30;
  --ease-spring: cubic-bezier(.22, 1, .36, 1);
  --shadow-sm: 0 2px 10px rgba(0, 0, 0, .04);
  --shadow-md: 0 8px 24px rgba(0, 0, 0, .08);
  --shadow-lg: 0 20px 48px rgba(0, 0, 0, .16);
  --grid-hour: #cfc6b6;
  --grid-half: #e3dcd0;
  /* Exactly 30px per half-hour slot: one pixel per minute. */
  --slot-size: 30px;
  --class-ink: #1c1917;
  --class-muted: #57534e;
  --badge-lec: #007aff;
  --badge-lab: #af52de;
  --badge-major: #34c759;
  --badge-minor: #ff9500;
  /* Short aliases keep the older rules readable and theme-aware. */
  --ink: var(--text-primary);
  --muted: var(--text-muted);
  --line: var(--border-color);
  --bg: var(--bg-page);
  --card: var(--bg-card);
  --accent: var(--accent-text);
}
html[data-palette="indigo"] {
  --accent-primary: #4338ca;
  --accent-strong: #3730a3;
  --accent-soft: #e0e7ff;
  --accent-highlight: #f59e0b;
}
html[data-palette="emerald"] {
  --accent-primary: #047857;
  --accent-strong: #065f46;
  --accent-soft: #d1fae5;
  --accent-highlight: #34d399;
}
html[data-palette="crimson"] {
  --accent-primary: #be123c;
  --accent-strong: #9f1239;
  --accent-soft: #ffe4e6;
  --accent-highlight: #fb7185;
}
html[data-theme="dark"] {
  color-scheme: dark;
  --bg-page: #0f172a;
  --bg-card: #1e293b;
  --bg-elevated: #1e293b;
  --bg-subtle: #172033;
  --bg-header: #1a2436;
  --bg-hover: #243248;
  --text-primary: #f1f5f9;
  --text-secondary: #cbd5e1;
  --text-muted: #94a3b8;
  --border-color: #334155;
  --border-strong: #475569;
  --accent-soft: color-mix(in srgb, var(--accent-primary) 20%, #1e293b);
  --accent-text: #93c5fd;
  --danger: #f87171;
  --danger-strong: #dc2626;
  --success: #4ade80;
  --hairline: rgba(255, 255, 255, .1);
  --hairline-strong: rgba(255, 255, 255, .18);
  --glass-bg: rgba(30, 41, 59, .72);
  --glass-track: rgba(120, 120, 128, .24);
  --shadow-sm: 0 2px 10px rgba(0, 0, 0, .3);
  --shadow-md: 0 8px 24px rgba(0, 0, 0, .4);
  --shadow-lg: 0 20px 48px rgba(0, 0, 0, .5);
  --grid-hour: #475569;
  --grid-half: #334155;
  --class-ink: #f8fafc;
  --class-muted: #cbd5e1;
  --badge-lec: #0a84ff;
  --badge-lab: #bf5af2;
  --badge-major: #30d158;
  --badge-minor: #ff9f0a;
}
html[data-theme="dark"][data-palette="indigo"] { --accent-text: #a5b4fc; }
html[data-theme="dark"][data-palette="emerald"] { --accent-text: #6ee7b7; }
html[data-theme="dark"][data-palette="crimson"] { --accent-text: #fda4af; }
* { box-sizing: border-box; }
/* Controls draw their own pressed state; suppress the default gray tap flash. */
button,
a,
label { -webkit-tap-highlight-color: transparent; }
input, select, textarea { color: var(--text-primary); }
input::placeholder, textarea::placeholder { color: var(--text-muted); opacity: 1; }
input:focus, select:focus, textarea:focus {
  border-color: var(--accent-primary);
  outline: 2px solid var(--accent-text);
  outline-offset: 1px;
}
button:focus-visible, a:focus-visible { outline: 2px solid var(--accent-text); outline-offset: 2px; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", sans-serif;
  font-size: 15px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
a { color: var(--accent); }
.wrap { width: 100%; max-width: none; margin: 0; padding: 20px 20px 56px; }
/* Full-bleed contract: no timetable wrapper may re-center or cap the page. */
html,
body { width: 100%; max-width: none; margin: 0; }
.wrap,
.site-head,
.jump,
#timetable,
#timetable-view,
#my-timetable,
#mine-grid,
#all-classes,
#classes-view,
#professors,
#professors-view,
#rooms,
#rooms-view,
#manage-data,
#auto-generate,
.manage-panels,
.page-section,
.section-split,
.section-main,
.schedule-card,
.schedule-scroll,
.schedule {
  width: 100% !important;
  max-width: none !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
}
.site-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 12px; }
.site-head-main { min-width: 0; }
.theme-tools { display: flex; align-items: center; gap: 8px; position: relative; }
.theme-toggle,
.palette-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  background: var(--bg-card);
  color: var(--text-primary);
  box-shadow: var(--shadow-sm);
  font: inherit;
  cursor: pointer;
  transition: all .2s var(--ease-spring);
}
.theme-toggle { width: 40px; padding: 0; font-size: 17px; line-height: 1; }
.palette-toggle { padding: 0 12px; font-size: 12px; font-weight: 700; }
@media (hover: hover) {
  .theme-toggle:hover,
  .palette-toggle:hover { border-color: var(--hairline-strong); box-shadow: var(--shadow-md); }
}
.theme-toggle:active,
.palette-toggle:active { transform: scale(.98); }
.theme-toggle:focus-visible,
.palette-toggle:focus-visible,
.palette-option:focus-visible { outline: 2px solid var(--accent-text); outline-offset: 2px; }
.palette-dot {
  flex: 0 0 auto;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--accent-primary);
  box-shadow: 0 0 0 2px var(--bg-card), 0 0 0 3px var(--border-strong);
}
.palette-caret { color: var(--text-muted); font-size: 10px; }
.palette-menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 80;
  min-width: 218px;
  padding: 6px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--glass-bg);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  backdrop-filter: blur(20px) saturate(180%);
  box-shadow: var(--shadow-lg);
}
.palette-menu[hidden] { display: none; }
.palette-option {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
@media (hover: hover) {
  .palette-option:hover { background: var(--bg-hover); }
}
.palette-option.is-selected { background: var(--accent-soft); color: var(--accent-text); }
.palette-option .palette-dot { box-shadow: 0 0 0 2px var(--bg-card); }
.palette-option[data-palette="spcf"] .palette-dot { background: #1d4ed8; box-shadow: 0 0 0 2px var(--bg-card), 0 0 0 3px #eab308; }
.palette-option[data-palette="indigo"] .palette-dot { background: #4338ca; }
.palette-option[data-palette="emerald"] .palette-dot { background: #047857; }
.palette-option[data-palette="crimson"] .palette-dot { background: #be123c; }
.palette-option .option-check { margin-left: auto; color: var(--accent-text); font-weight: 800; }
.palette-option:not(.is-selected) .option-check { visibility: hidden; }
.eyebrow {
  margin: 0 0 4px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .14em;
  text-transform: uppercase;
  color: var(--accent);
}
h1 { margin: 0; font-size: 30px; line-height: 1.15; letter-spacing: -.02em; }
.updated { margin: 6px 0 0; color: var(--muted); font-size: 13px; }
/* The school name and term subtitle are inline labels: click to edit. */
.editable-label {
  display: block;
  width: fit-content;
  max-width: 100%;
  border-radius: 6px;
  outline: none;
  cursor: text;
  transition: background-color .2s var(--ease-spring), box-shadow .2s var(--ease-spring),
    color .2s var(--ease-spring);
}
@media (hover: hover) {
  .editable-label:hover { background: var(--bg-hover); box-shadow: 0 0 0 4px var(--bg-hover); }
}
.editable-label:focus {
  background: var(--bg-elevated);
  box-shadow: 0 0 0 3px var(--accent-soft), 0 0 0 5px var(--accent-primary);
}
.editable-label:empty::before { content: attr(data-default); color: var(--text-muted); }
/* Apple segmented control: frosted, recessed track with an elevated pill. */
.jump {
  position: sticky;
  top: 10px;
  z-index: 60;
  display: inline-flex;
  flex-wrap: nowrap;
  gap: 2px;
  max-width: 100%;
  margin: 12px 0 16px;
  padding: 3px;
  overflow-x: auto;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  background: var(--glass-track);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  backdrop-filter: blur(20px) saturate(180%);
  box-shadow: var(--shadow-sm);
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.jump::-webkit-scrollbar { display: none; }
.jump a {
  display: inline-block;
  flex: 0 0 auto;
  padding: 6px 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  transition: all .2s var(--ease-spring);
}
@media (hover: hover) {
  .jump a:hover { background: rgba(120, 120, 128, .1); color: var(--ink); }
}
.jump a:active { transform: scale(.98); }
.jump a.active {
  background: var(--accent-primary);
  color: var(--accent-contrast);
  box-shadow: 0 1px 3px rgba(0, 0, 0, .12), inset 0 -2px 0 var(--accent-highlight);
}
@media (hover: hover) {
  .jump a.active:hover { background: var(--accent-primary); color: var(--accent-contrast); }
}
@media (min-width: 861px) {
  .jump a { flex: 1 1 0; text-align: center; }
}
.tab-count {
  display: inline-block;
  min-width: 17px;
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 10px;
  line-height: 17px;
  text-align: center;
}
.jump a.active .tab-count { background: rgba(255, 255, 255, .22); color: #fff; }
.tab-count[hidden] { display: none; }
body.tabs-ready .page-section { display: none; }
body.tabs-ready .page-section.is-active {
  display: block;
  animation: tab-view-in .2s var(--ease-spring) both;
}
@keyframes tab-view-in {
  from { opacity: 0; transform: translateY(5px); }
  to { opacity: 1; transform: translateY(0); }
}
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
  border: 1px solid var(--hairline);
  border-radius: 14px;
  padding: 16px;
  box-shadow: var(--shadow-sm);
}
.person { margin: 0 0 18px; }
.person .count { color: var(--muted); font-size: 12px; font-weight: 400; }
.scroll-x { overflow-x: auto; }
/* A thin native scrollbar is the honest cue that a table has more columns. */
.scroll-x,
.manage-list {
  scrollbar-width: thin;
  scrollbar-color: var(--border-strong) transparent;
}
.scroll-x::-webkit-scrollbar,
.manage-list::-webkit-scrollbar { height: 6px; }
.scroll-x::-webkit-scrollbar-thumb,
.manage-list::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 999px; }
.scroll-x::-webkit-scrollbar-track,
.manage-list::-webkit-scrollbar-track { background: transparent; }
/* Vertical panes get the same thin bar instead of the chunky system default. */
.schedule-scroll,
.section-picker-list,
.section-sidebar-inner {
  scrollbar-width: thin;
  scrollbar-color: var(--border-strong) transparent;
}
.schedule-scroll::-webkit-scrollbar,
.section-picker-list::-webkit-scrollbar,
.section-sidebar-inner::-webkit-scrollbar { width: 6px; height: 6px; }
.schedule-scroll::-webkit-scrollbar-thumb,
.section-picker-list::-webkit-scrollbar-thumb,
.section-sidebar-inner::-webkit-scrollbar-thumb {
  background: var(--border-strong);
  border-radius: 999px;
}
.schedule-scroll::-webkit-scrollbar-track,
.section-picker-list::-webkit-scrollbar-track,
.section-sidebar-inner::-webkit-scrollbar-track { background: transparent; }
/* A fixed edge shadow marks columns hidden past the horizontal scroll edge. */
.list-card,
.manage-scroll,
.schedule-scroll-wrap { position: relative; }
.list-card::after,
.manage-scroll::after,
.schedule-scroll-wrap::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  box-shadow: inset 0 0 0 0 rgba(0, 0, 0, 0);
  transition: box-shadow .15s ease;
}
.schedule-scroll-wrap { border-radius: 12px; }
.list-card.is-scroll-start::after,
.manage-scroll.is-scroll-start::after,
.schedule-scroll-wrap.is-scroll-start::after {
  box-shadow: inset -14px 0 16px -10px rgba(0, 0, 0, .32);
}
.list-card.is-scroll-end::after,
.manage-scroll.is-scroll-end::after,
.schedule-scroll-wrap.is-scroll-end::after {
  box-shadow: inset 14px 0 16px -10px rgba(0, 0, 0, .32);
}
.list-card.is-scroll-middle::after,
.manage-scroll.is-scroll-middle::after,
.schedule-scroll-wrap.is-scroll-middle::after {
  box-shadow: inset -14px 0 16px -10px rgba(0, 0, 0, .32),
    inset 14px 0 16px -10px rgba(0, 0, 0, .32);
}
html[data-theme="dark"] .list-card.is-scroll-start::after,
html[data-theme="dark"] .manage-scroll.is-scroll-start::after,
html[data-theme="dark"] .schedule-scroll-wrap.is-scroll-start::after {
  box-shadow: inset -14px 0 16px -10px rgba(0, 0, 0, .6);
}
html[data-theme="dark"] .list-card.is-scroll-end::after,
html[data-theme="dark"] .manage-scroll.is-scroll-end::after,
html[data-theme="dark"] .schedule-scroll-wrap.is-scroll-end::after {
  box-shadow: inset 14px 0 16px -10px rgba(0, 0, 0, .6);
}
html[data-theme="dark"] .list-card.is-scroll-middle::after,
html[data-theme="dark"] .manage-scroll.is-scroll-middle::after,
html[data-theme="dark"] .schedule-scroll-wrap.is-scroll-middle::after {
  box-shadow: inset -14px 0 16px -10px rgba(0, 0, 0, .6),
    inset 14px 0 16px -10px rgba(0, 0, 0, .6);
}
.table {
  width: 100%;
  border-collapse: collapse;
  background: var(--card);
  border: 1px solid var(--hairline);
  border-radius: 12px;
  overflow: hidden;
}
.list-card { padding: 0; overflow: hidden; }
.list-card .scroll-x { border-radius: 12px; }
.list-card .table { border: none; border-radius: 12px; }
.list-card .empty-state { margin: 0; padding: 16px; }
.table th {
  text-align: left;
  font-size: 11px;
  letter-spacing: .06em;
  text-transform: uppercase;
  color: var(--text-muted);
  background: var(--bg-subtle);
  padding: 9px 12px;
  border-bottom: 1px solid var(--hairline);
}
.table td { padding: 9px 12px; border-bottom: 1px solid var(--hairline); vertical-align: top; }
@media (hover: hover) {
  .table tbody tr:hover td { background: var(--bg-hover); }
}
.table tr:last-child td { border-bottom: none; }
.table tr.picked td { background: var(--accent-soft); }
.pick-cell { width: 42px; padding-right: 0; }
.pick-star {
  position: relative;
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: var(--border-strong);
  cursor: pointer;
  transition: background .15s ease, color .15s ease;
}
.pick-star input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.pick-star span { font-size: 19px; line-height: 1; }
@media (hover: hover) {
  .pick-star:hover { background: var(--accent-soft); color: var(--accent-text); }
}
.pick-star input:checked + span { color: var(--accent-highlight); }
.pick-star input:focus-visible + span { outline: 2px solid var(--accent-text); outline-offset: 2px; border-radius: 4px; }
.nowrap { white-space: nowrap; }
.empty {
  background: var(--card);
  border: 1px dashed var(--hairline);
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
.tools input[type="search"],
.tools select {
  flex: 1 1 240px;
  min-width: 0;
  padding: 9px 11px;
  border: 1px solid var(--hairline);
  border-radius: 9px;
  background: var(--bg-subtle);
  font: inherit;
}
.tools select { flex: 0 1 220px; }
@media (hover: hover) {
  .tools input[type="search"]:hover,
  .tools select:hover { border-color: var(--border-strong); }
}
.btn {
  display: inline-block;
  padding: 7px 13px;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  background: var(--bg-card);
  color: var(--ink);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  box-shadow: var(--shadow-sm);
  transition: all .2s var(--ease-spring);
}
.btn[hidden] { display: none; }
@media (hover: hover) {
  .btn:hover { border-color: var(--hairline-strong); color: var(--accent); background: var(--bg-hover); }
}
.btn:active { transform: scale(.98); }
.btn-primary { background: var(--accent-primary); border-color: var(--accent-primary); color: var(--accent-contrast); }
@media (hover: hover) {
  .btn-primary:hover { background: var(--accent-strong); border-color: var(--accent-strong); color: var(--accent-contrast); }
}
.muted { color: var(--muted); }
.hint { color: var(--muted); font-size: 12px; }
.error { color: var(--danger); font-size: 13px; }
.narrow { max-width: 620px; margin: 0 auto; }
.field { margin: 0 0 16px; }
.field > label, .field > legend { display: block; font-size: 13px; font-weight: 700; margin: 0 0 6px; }
.field select, .field input[type="time"], .field textarea {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--hairline);
  border-radius: 9px;
  background: var(--bg-subtle);
  font: inherit;
}
@media (hover: hover) {
  .field select:hover, .field textarea:hover { border-color: var(--border-strong); }
}
fieldset { border: 0; margin: 0 0 16px; padding: 0; }
.day-row { display: flex; flex-wrap: wrap; gap: 8px; }
.day-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid var(--hairline);
  border-radius: 999px;
  background: var(--card);
  font-size: 13px;
  cursor: pointer;
}
code, textarea { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
.site-foot {
  margin-top: 36px;
  padding-top: 14px;
  border-top: 1px solid var(--hairline);
  color: var(--muted);
  font-size: 12px;
}
.setup-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 14px;
}
.setup-head h2 { margin: 0 0 4px; }
.setup-head .tools { margin: 0; }
.manage-head { align-items: flex-start; }
.manage-toolbar { margin: 0; }
.manage-toolbar .btn { padding: 7px 12px; }
.manage-tabs {
  display: flex;
  gap: 2px;
  margin: 0 0 18px;
  padding: 3px;
  overflow-x: auto;
  background: var(--glass-track);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  backdrop-filter: blur(20px) saturate(180%);
  border: 1px solid var(--hairline);
  border-radius: 10px;
  scrollbar-width: none;
}
.manage-tabs::-webkit-scrollbar { display: none; }
/* Tabs stay flush; the clipped next tab is the cue that the strip scrolls. */
.manage-tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  padding: 9px 14px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  transition: all .2s var(--ease-spring);
}
@media (hover: hover) {
  .manage-tab:hover { background: rgba(120, 120, 128, .1); color: var(--ink); }
}
.manage-tab:active { transform: scale(.98); }
.manage-tab:focus-visible { outline: 2px solid var(--accent-text); outline-offset: 1px; }
.manage-tab.is-active { background: var(--card); color: var(--accent-text); box-shadow: var(--shadow-sm); }
.tab-badge {
  min-width: 22px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--bg-hover);
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 700;
  text-align: center;
}
.manage-tab.is-active .tab-badge { background: var(--accent-soft); color: var(--accent-text); }
.manage-panels { margin: 0 0 22px; }
.manage-panel[hidden] { display: none !important; }
.manage-card { padding: 0; overflow: hidden; }
.manage-panel-head { padding: 18px 18px 0; }
.manage-panel-head h3 { margin: 0 0 2px; font-size: 15px; }
.manage-panel-head p { margin: 0; font-size: 12px; }
.manage-actionbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 18px;
}
.manage-search { position: relative; flex: 1 1 260px; min-width: 0; }
.manage-search input {
  width: 100%;
  padding: 9px 12px 9px 34px;
  border: 1px solid var(--hairline);
  border-radius: 9px;
  background: var(--bg-subtle);
  color: var(--ink);
  font: inherit;
  transition: border-color .15s ease, background .15s ease, box-shadow .15s ease;
}
@media (hover: hover) {
  .manage-search input:hover { border-color: var(--border-strong); }
}
.manage-search input:focus { outline: none; border-color: var(--accent-text); background: var(--card); box-shadow: 0 0 0 3px var(--accent-soft); }
.manage-search::before {
  content: "⌕";
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--muted);
  font-size: 16px;
  line-height: 1;
  pointer-events: none;
}
.manage-actionbar-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.manage-actionbar-actions .btn { padding: 8px 12px; }
.csv-help {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid var(--hairline);
  background: var(--bg-subtle);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 700;
  cursor: help;
  user-select: none;
}
.csv-help:hover,
.csv-help:focus-visible { border-color: var(--accent-text); color: var(--accent-text); outline: none; }
.csv-help::after {
  content: attr(data-tip);
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  width: max-content;
  max-width: min(320px, 70vw);
  padding: 7px 9px;
  border-radius: 8px;
  background: #0f172a;
  color: #f8fafc;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.4;
  box-shadow: var(--shadow-md);
  opacity: 0;
  visibility: hidden;
  transform: translateY(4px);
  transition: opacity .12s ease, transform .12s ease, visibility .12s ease;
  z-index: 30;
  pointer-events: none;
}
.csv-help:hover::after,
.csv-help:focus-visible::after { opacity: 1; visibility: visible; transform: none; }
.manage-list { border-top: 1px solid var(--hairline); overflow-x: auto; }
.manage-table { width: 100%; border-collapse: collapse; }
.manage-table th {
  padding: 11px 16px;
  border-bottom: 1px solid var(--hairline);
  background: var(--bg-subtle);
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .06em;
  text-align: left;
  text-transform: uppercase;
  white-space: nowrap;
}
.manage-table td {
  padding: 14px 16px;
  border-bottom: 1px solid var(--hairline);
  vertical-align: middle;
}
.manage-table tbody tr { transition: background .14s ease; }
@media (hover: hover) {
  .manage-table tbody tr:hover td { background: var(--bg-hover); }
}
.manage-table tr:last-child td { border-bottom: 0; }
.manage-table .cell-muted { color: var(--muted); font-size: 12px; }
.manage-table .cell-name { font-weight: 700; }
.manage-actions-cell { text-align: right; white-space: nowrap; width: 1%; }
.manage-empty { padding: 38px 24px; text-align: center; color: var(--muted); }
.manage-empty strong { display: block; margin: 0 0 4px; color: var(--ink); font-size: 14px; }
.manage-empty p { margin: 0; font-size: 13px; }
.day-pills { display: inline-flex; flex-wrap: wrap; gap: 4px; }
.day-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .02em;
}
.day-pill.is-any { background: var(--bg-subtle); color: var(--text-muted); border: 1px solid var(--hairline); }
.time-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border: 1px solid var(--hairline);
  border-radius: 7px;
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}
.row-action {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background .14s ease, color .14s ease, border-color .14s ease;
}
.row-action svg { width: 13px; height: 13px; flex: 0 0 auto; }
.manage-actions-cell .row-action + .row-action { margin-left: 8px; }
@media (hover: hover) {
  .row-action:hover { background: var(--bg-hover); border-color: var(--hairline-strong); color: var(--accent-text); }
  .row-action.is-danger:hover { background: rgba(220, 38, 38, .12); border-color: transparent; color: var(--danger); }
}
.manage-table .role-badge { font-size: 9px; line-height: 14px; padding: 1px 6px; }
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.manage-modal {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.manage-modal[hidden] { display: none !important; }
.manage-modal-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(15, 23, 42, .4);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  backdrop-filter: blur(20px) saturate(180%);
  animation: modal-backdrop-in .22s ease both;
}
.manage-modal-dialog {
  position: relative;
  z-index: 1;
  width: min(640px, 100%);
  max-height: min(88vh, 780px);
  max-height: min(88dvh, 780px);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 24px;
  border: 1px solid var(--hairline);
  border-radius: 18px;
  background: var(--glass-bg);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  backdrop-filter: blur(20px) saturate(180%);
  box-shadow: var(--shadow-lg);
  animation: manage-modal-in .26s var(--ease-spring) both;
}
@keyframes modal-backdrop-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes manage-modal-in {
  from { opacity: 0; transform: scale(.95); }
  to { opacity: 1; transform: scale(1); }
}
.manage-modal.is-closing .manage-modal-backdrop {
  opacity: 0;
  animation: none;
  transition: opacity .18s ease;
}
.manage-modal.is-closing .manage-modal-dialog {
  opacity: 0;
  transform: scale(.95);
  animation: none;
  transition: opacity .18s ease, transform .18s ease;
}
.manage-modal-close {
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-muted);
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}
@media (hover: hover) {
  .manage-modal-close:hover { background: var(--bg-hover); color: var(--ink); }
}
body.modal-open { overflow: hidden; }
.modal-form { border: 0; background: transparent; padding: 0; box-shadow: none; }
.modal-form[hidden] { display: none !important; }
.modal-form h2 { margin: 0 0 14px; padding-right: 34px; font-size: 19px; }
.modal-form .form-actions { justify-content: flex-end; margin-top: 18px; }
.manage-about { margin-top: 0; }

/* Auto-generate wizard */
.wizard-progress { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 0; padding: 0; }
.wizard-step {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border: 1px solid var(--hairline);
  border-radius: 999px;
  background: var(--bg-subtle);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 650;
}
.wizard-step span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--bg-hover);
  color: var(--text-muted);
  font-size: 11px;
}
.wizard-step.is-active { background: var(--accent-soft); border-color: transparent; color: var(--accent-text); }
.wizard-step.is-active span { background: var(--accent-primary); color: var(--accent-contrast); }
.wizard-step.is-done { border-color: transparent; background: transparent; color: var(--success); }
.wizard-step.is-done span { background: rgba(21, 128, 61, .14); color: var(--success); }
.wizard-card { padding: 22px; }
.wizard-card[hidden] { display: none !important; }
.wizard-lead { margin-bottom: 18px; }
.wizard-lead h3 { margin: 0 0 4px; font-size: 18px; }
.wizard-lead p { margin: 0; font-size: 13px; }
.wizard-block {
  margin: 0 0 18px;
  padding: 16px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--bg-subtle);
}
.wizard-block h4 { margin: 0 0 2px; font-size: 13px; }
.wizard-block-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.wizard-block-head h4 { margin: 0; }
.wizard-check { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600; color: var(--text-secondary); cursor: pointer; }
.wizard-check input { accent-color: var(--accent-primary); }
.wizard-empty {
  margin: 8px 0 0;
  padding: 14px;
  border: 1px dashed var(--border-strong);
  border-radius: 10px;
  background: var(--card);
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}
.ag-sections { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 8px; }
.ag-section {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  background: var(--card);
  cursor: pointer;
  transition: border-color .14s ease, background .14s ease;
}
@media (hover: hover) {
  .ag-section:hover { border-color: var(--border-strong); background: var(--bg-hover); }
}
.ag-section input { flex: 0 0 auto; accent-color: var(--accent-primary); }
.ag-section-main { display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; }
.ag-section-name { color: var(--ink); font-size: 13px; font-weight: 700; }
.ag-section-meta { color: var(--text-muted); font-size: 11px; line-height: 1.35; overflow-wrap: break-word; }
.ag-subjects { display: grid; gap: 12px; }
.ag-subject-group { overflow: hidden; border: 1px solid var(--hairline); border-radius: 10px; background: var(--card); }
.ag-subject-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--hairline);
  background: var(--bg-header);
}
.ag-subject-group-head h5 { margin: 0; color: var(--text-muted); font-size: 12px; letter-spacing: .05em; text-transform: uppercase; }
.ag-subject-row {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) 82px 92px 104px;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--hairline);
}
.ag-subject-row:last-child { border-bottom: 0; }
.ag-subject-pick { display: flex; align-items: flex-start; gap: 8px; min-width: 0; color: var(--text-secondary); font-size: 12.5px; }
.ag-subject-pick input { flex: 0 0 auto; margin-top: 2px; accent-color: var(--accent-primary); }
.ag-subject-pick span { overflow-wrap: break-word; }
.ag-subject-pick b { color: var(--ink); }
.ag-subject-prof { color: var(--text-muted); font-size: 11.5px; overflow-wrap: break-word; }
.ag-subject-row select {
  width: 100%;
  padding: 5px 7px;
  border: 1px solid var(--hairline);
  border-radius: 7px;
  background: var(--bg-subtle);
  color: var(--ink);
  font: inherit;
  font-size: 12px;
}
.ag-subject-row.is-off select { opacity: .45; pointer-events: none; }
.ag-subject-row.is-off .ag-subject-prof { opacity: .55; }
.ag-rules { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px; margin: 8px 0 14px; }
.ag-rule {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 12px;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  background: var(--card);
  color: var(--text-secondary);
  font-size: 12.5px;
  cursor: pointer;
}
@media (hover: hover) {
  .ag-rule:hover { border-color: var(--border-strong); }
}
.ag-rule input { flex: 0 0 auto; margin-top: 2px; accent-color: var(--accent-primary); }
.ag-rule b { display: block; color: var(--ink); font-size: 12.5px; }
.ag-rule small { display: block; color: var(--text-muted); font-size: 11px; line-height: 1.35; }
.ag-hours { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; max-width: 520px; }
.ag-hours .field { margin: 0; }
.wizard-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding-top: 16px;
  border-top: 1px solid var(--hairline);
}
.wizard-actions .muted { font-size: 12px; }
.ag-summary { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; margin-bottom: 8px; }
.ag-summary-item { padding: 14px; border: 1px solid var(--hairline); border-radius: 10px; background: var(--bg-subtle); }
.ag-summary-item strong { display: block; color: var(--ink); font-size: 20px; }
.ag-summary-item span { color: var(--text-muted); font-size: 11.5px; }
.ag-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  margin-bottom: 14px;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 13px;
  font-weight: 600;
}
.ag-banner.is-warn { background: rgba(234, 179, 8, .16); color: #92400e; }
html[data-theme="dark"] .ag-banner.is-warn { color: #fcd34d; }
.ag-banner strong { font-size: 15px; }
.ag-preview-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
.ag-section-switch { display: inline-flex; align-items: center; gap: 8px; color: var(--text-muted); font-size: 12px; font-weight: 600; }
.ag-section-switch select {
  padding: 7px 10px;
  border: 1px solid var(--hairline);
  border-radius: 8px;
  background: var(--bg-subtle);
  color: var(--ink);
  font: inherit;
}
.ag-preview { margin-bottom: 14px; }
.ag-conflicts { margin-bottom: 16px; }
.ag-conflicts-card { overflow: hidden; border: 1px solid var(--hairline); border-radius: 12px; background: var(--card); }
.ag-conflicts-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--hairline);
  background: var(--bg-subtle);
}
.ag-conflicts-head h4 { margin: 0; font-size: 13px; }
.ag-conflict { display: flex; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--hairline); font-size: 12.5px; }
.ag-conflict:last-child { border-bottom: 0; }
.ag-conflict-tag {
  flex: 0 0 auto;
  padding: 1px 8px;
  border-radius: 999px;
  background: rgba(220, 38, 38, .12);
  color: var(--danger);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .04em;
}
.ag-conflict strong { color: var(--ink); }
.ag-conflict span { color: var(--text-muted); }
.ag-conflict p { margin: 2px 0 0; color: var(--text-secondary); }
.ag-conflicts-ok { padding: 14px; color: var(--success); font-size: 13px; font-weight: 600; }
.ag-publish-actions { align-items: flex-start; }
.ag-mode {
  display: flex;
  flex: 1 1 260px;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  background: var(--bg-subtle);
}
.ag-mode label { display: flex; align-items: center; gap: 8px; color: var(--text-secondary); font-size: 12.5px; cursor: pointer; }
.ag-mode input { accent-color: var(--accent-primary); }
@media (max-width: 760px) {
  .wizard-card { padding: 16px; }
  .ag-subject-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .ag-subject-row .ag-subject-pick,
  .ag-subject-row .ag-subject-prof { grid-column: 1 / -1; }
  .ag-publish-actions .btn { flex: 1 1 auto; }
}
.setup-card { position: relative; min-width: 0; }
.setup-card input,
.setup-card select,
.setup-card button { pointer-events: auto; }
.setup-card select { width: 100%; min-width: 0; }
.setup-card h2 { margin-bottom: 12px; }
.setup-card .field:last-of-type { margin-bottom: 10px; }
.setup-card input[type="text"],
.setup-card input[type="number"] {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--hairline);
  border-radius: 9px;
  background: var(--bg-subtle);
  font: inherit;
  transition: border-color .15s ease, background .15s ease;
}
@media (hover: hover) {
  .setup-card input[type="text"]:hover,
  .setup-card input[type="number"]:hover,
  .setup-card select:hover { border-color: var(--border-strong); }
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.form-grid > * { min-width: 0; }
.form-grid .full { grid-column: 1 / -1; }
.form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}
.btn-danger { background: var(--danger-strong); border-color: var(--danger-strong); color: #fff; }
@media (hover: hover) {
  .btn-danger:hover { color: #fff; background: #991b1b; border-color: #991b1b; }
}
.btn-small { padding: 4px 9px; font-size: 11px; border-radius: 7px; }
.empty-state {
  border: 1px dashed var(--hairline);
  border-radius: 10px;
  padding: 18px;
  color: var(--muted);
  background: var(--card);
}
.empty-state strong { color: var(--ink); }
.empty-state p { margin: 6px 0 0; }
.data-status { min-height: 1.5em; margin: 0 0 14px; font-size: 13px; }
.data-status.good { color: var(--success); }
.data-status.bad { color: var(--danger); }
.setup-hint { margin: 0 0 10px; }

/* Split timetable with an auto-hiding section sidebar */
.section-split {
  display: flex !important;
  align-items: stretch;
  gap: 12px;
  width: 100% !important;
  min-width: 0;
}
.section-sidebar {
  position: sticky;
  top: 14px;
  align-self: flex-start;
  flex: 0 0 auto;
  width: 48px;
  height: 72vh;
  height: 72dvh;
  max-height: 720px;
  min-height: 360px;
  background: var(--glass-bg);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  backdrop-filter: blur(20px) saturate(180%);
  border: 1px solid var(--hairline);
  border-left: 3px solid var(--accent-primary);
  border-radius: 14px;
  overflow: hidden;
  z-index: 20;
  box-shadow: var(--shadow-sm);
  transition: width .3s cubic-bezier(.22, 1, .36, 1), box-shadow .3s ease;
}
@media (hover: hover) {
  .section-sidebar:hover {
    width: 288px;
    box-shadow: var(--shadow-md);
  }
}
.section-sidebar:focus-within,
.section-sidebar.is-open {
  width: 288px;
  box-shadow: var(--shadow-md);
}
.section-rail {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 12px 0;
  border: 0;
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font: inherit;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .16em;
  text-transform: uppercase;
  color: var(--text-muted);
  cursor: pointer;
  transition: opacity .15s ease;
}
.rail-icon {
  display: inline-flex;
  color: var(--accent-highlight);
  font-size: 16px;
  line-height: 1;
  letter-spacing: 0;
}
.rail-text { writing-mode: vertical-rl; transform: rotate(180deg); }
.rail-chevron {
  color: var(--accent-text);
  font-size: 13px;
  line-height: 1;
  letter-spacing: 0;
}
@media (hover: hover) {
  .section-sidebar:hover .section-rail { opacity: 0; pointer-events: none; }
}
.section-sidebar:focus-within .section-rail,
.section-sidebar.is-open .section-rail {
  opacity: 0;
  pointer-events: none;
}
.section-sidebar-inner {
  width: 288px;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 12px;
  opacity: 0;
  transform: translateX(-6px);
  pointer-events: none;
  transition: opacity .22s var(--ease-spring), transform .22s var(--ease-spring);
}
@media (hover: hover) {
  .section-sidebar:hover .section-sidebar-inner {
    opacity: 1;
    transform: translateX(0);
    pointer-events: auto;
    transition-delay: .06s;
  }
}
.section-sidebar:focus-within .section-sidebar-inner,
.section-sidebar.is-open .section-sidebar-inner {
  opacity: 1;
  transform: translateX(0);
  pointer-events: auto;
  transition-delay: .06s;
}
.section-search-label {
  display: block;
  margin: 0 0 6px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: var(--muted);
}
.section-sidebar-inner input[type="search"] {
  width: 100%;
  padding: 7px 9px;
  border: 1px solid var(--hairline);
  border-radius: 8px;
  background: var(--bg-card);
  color: var(--text-primary);
  font: inherit;
  font-size: 12px;
}
.section-picker-list {
  flex: 1 1 auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  margin-top: 8px;
  padding-right: 2px;
}
.year-heading {
  margin: 12px 0 6px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: var(--muted);
}
.section-card {
  width: 100%;
  margin: 0 0 6px;
  padding: 8px 10px;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  background: var(--bg-card);
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: all .2s var(--ease-spring);
}
@media (hover: hover) {
  .section-card:hover { border-color: var(--hairline-strong); background: var(--bg-hover); }
}
.section-card:active { transform: scale(.98); }
.section-card[hidden], .year-heading[hidden] { display: none; }
.section-card.is-active {
  background: var(--accent-primary);
  border-color: var(--accent-primary);
  color: var(--accent-contrast);
  box-shadow: var(--shadow-sm), inset 0 -2px 0 var(--accent-highlight);
}
.section-card-name {
  display: block;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.25;
}
.section-card-program {
  display: block;
  margin-top: 1px;
  font-size: 11px;
  color: var(--muted);
}
.section-card.is-active .section-card-program { color: rgba(255, 255, 255, .82); }
.year-badge {
  flex: 0 0 auto;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 10px;
  font-weight: 800;
  white-space: nowrap;
}
.section-card.is-active .year-badge {
  background: rgba(255, 255, 255, .2);
  color: var(--accent-contrast);
}
.section-sidebar-empty {
  margin: 10px 0;
  padding: 0 2px;
  color: var(--muted);
  font-size: 12px;
}
.section-main { flex: 1 1 auto !important; min-width: 0; width: 100% !important; }
.schedule-card {
  background: var(--bg-card);
  border: 1px solid var(--hairline);
  border-top: 3px solid var(--accent-highlight);
  border-radius: 16px;
  padding: 16px;
  box-shadow: var(--shadow-sm);
}
.schedule-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 12px;
}
.schedule-head { margin: 0; min-width: 0; }
.schedule-head h2 {
  margin: 0 0 3px;
  color: var(--text-primary);
  font-size: 21px;
  letter-spacing: -.02em;
  text-transform: none;
}
.schedule-head p { margin: 0; color: var(--text-muted); font-size: 12px; }
.group-head { align-items: flex-end; }
.group-controls { display: flex; flex-direction: column; gap: 4px; min-width: min(440px, 100%); flex: 1 1 420px; }
.group-label {
  font-size: 10px;
  font-weight: 900;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.group-select {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--hairline);
  border-radius: 9px;
  background: var(--bg-subtle);
  color: var(--text-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
}
@media (hover: hover) {
  .group-select:hover { border-color: var(--border-strong); }
}
.group-meta { margin: 0; color: var(--text-muted); font-size: 12px; }
.group-empty { margin: 0 0 10px; }
.btn-print { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.btn-print svg { width: 14px; height: 14px; flex: 0 0 auto; }
.schedule-head-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.timetable-status { margin: 0 0 10px; min-height: 17px; font-size: 12px; }
.section-note { margin: 0 0 10px; }

/* Summary and workload strip above the grid */
.schedule-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 10px;
  margin: 0 0 12px;
}
.schedule-stat {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  flex: 1 1 130px;
  min-width: 112px;
  padding: 10px 15px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  background: var(--bg-card);
  box-shadow: var(--shadow-sm);
}
.schedule-stat:first-child { box-shadow: inset 3px 0 0 var(--apple-blue), var(--shadow-sm); }
.schedule-stat-label {
  color: var(--text-muted);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .08em;
  text-transform: uppercase;
}
.schedule-stat strong {
  color: var(--text-primary);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -.02em;
  font-variant-numeric: tabular-nums;
}
.schedule-stat.is-day strong { font-size: 17px; letter-spacing: 0; white-space: nowrap; }
.schedule-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  align-self: stretch;
  padding: 10px 16px;
  border: 1px solid transparent;
  border-radius: 14px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  box-shadow: var(--shadow-sm);
}
.schedule-status.is-ok {
  border-color: rgba(52, 199, 89, .3);
  background: rgba(52, 199, 89, .12);
  color: #1a7f37;
  box-shadow: inset 3px 0 0 var(--apple-green), var(--shadow-sm);
}
.schedule-status.is-warn {
  border-color: rgba(255, 149, 0, .32);
  background: rgba(255, 149, 0, .14);
  color: #a65a00;
  box-shadow: inset 3px 0 0 var(--apple-amber), var(--shadow-sm);
}
html[data-theme="dark"] .schedule-status.is-ok {
  border-color: rgba(48, 209, 88, .35);
  background: rgba(48, 209, 88, .16);
  color: #30d158;
}
html[data-theme="dark"] .schedule-status.is-warn {
  border-color: rgba(255, 159, 10, .38);
  background: rgba(255, 159, 10, .16);
  color: #ff9f0a;
}

/* Read-only shared timetable banner */
.share-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 14px;
  padding: 13px 16px;
  border: 1px solid rgba(29, 78, 216, .3);
  border-radius: 12px;
  background: rgba(29, 78, 216, .08);
}
.share-banner strong { display: block; color: var(--text-primary); font-size: 13px; }
.share-banner span { color: var(--text-secondary); font-size: 12px; }
html[data-theme="dark"] .share-banner { border-color: rgba(147, 197, 253, .35); background: rgba(147, 197, 253, .1); }

/* Quick-edit conflict readout */
.qe-warning {
  margin: 4px 0 0;
  padding: 10px 12px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-size: 12.5px;
  line-height: 1.45;
}
.qe-warning[hidden] { display: none !important; }
.qe-warning.is-ok { border-color: rgba(21, 128, 61, .28); background: rgba(22, 163, 74, .1); color: #15803d; }
.qe-warning.is-bad { border-color: rgba(185, 28, 28, .3); background: rgba(220, 38, 38, .09); color: var(--danger); }
html[data-theme="dark"] .qe-warning.is-ok { color: #4ade80; }
html[data-theme="dark"] .qe-warning.is-bad { color: #fca5a5; }
.schedule-scroll {
  max-height: calc(100vh - 235px);
  max-height: calc(100dvh - 235px);
  min-height: 420px;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--bg-card);
}
.schedule,
.schedule-body,
.schedule-top,
.schedule-times,
.schedule-days,
.schedule-days-head { box-sizing: border-box; }
.schedule { width: 100%; min-width: 900px; }
.schedule-top {
  position: sticky;
  top: 0;
  z-index: 8;
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr) 80px !important;
  width: 100% !important;
  border-bottom: 1px solid var(--hairline);
  background: var(--glass-bg);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  backdrop-filter: blur(20px) saturate(180%);
  box-shadow: 0 1px 0 var(--hairline);
}
.schedule-top-gutter {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 9px 0;
  color: var(--text-muted);
  font-size: 10px;
  font-weight: 900;
  letter-spacing: .1em;
  text-transform: uppercase;
}
.schedule-days-head {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
  width: 100% !important;
}
.schedule-days-head div {
  padding: 9px 4px;
  border-left: 1px solid var(--hairline);
  color: var(--text-primary);
  font-size: 11px;
  font-weight: 900;
  letter-spacing: .08em;
  text-align: center;
  text-transform: uppercase;
}
.schedule-days-head div:first-child { border-left: none; }
.schedule-body {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr) 80px !important;
  width: 100% !important;
  align-items: stretch;
}
.schedule-times { display: flex; flex-direction: column; background: var(--bg-subtle); }
.schedule-time {
  flex: 0 0 var(--slot-size);
  box-sizing: border-box;
  height: var(--slot-size);
  min-height: var(--slot-size);
  max-height: var(--slot-size);
  padding: 3px 7px 0 2px;
  border-top: 1px dashed var(--grid-half);
  color: var(--text-muted);
  font-size: 9.5px;
  font-weight: 600;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.schedule-time.is-hour {
  border-top: 1px solid var(--grid-hour);
  color: var(--text-secondary);
  font-weight: 800;
}
.schedule-times:last-child .schedule-time {
  padding: 3px 2px 0 7px;
  text-align: left;
}
.schedule-days {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
  width: 100% !important;
  min-width: 0;
}
.schedule-day {
  position: relative;
  box-sizing: border-box;
  height: calc(var(--slot-size) * 28);
  min-height: calc(var(--slot-size) * 28);
  max-height: calc(var(--slot-size) * 28);
  border-left: 1px solid var(--hairline);
  background: var(--bg-card);
}
.schedule-lines { position: absolute; inset: 0; z-index: 0; pointer-events: none; }
.schedule-line {
  position: absolute;
  left: 0;
  right: 0;
  height: 0;
  border-top: 1px dashed var(--grid-half);
}
.schedule-line.is-hour { border-top: 1px solid var(--grid-hour); }
.schedule-day:first-child { border-left: none; }
.class-block {
  position: absolute;
  left: 4px;
  right: 4px;
  z-index: 1;
  box-sizing: border-box;
  min-height: 0;
  margin-top: 0;
  margin-bottom: 0;
  padding: 5px 8px;
  border: 1px solid var(--hairline);
  border-left: 3.5px solid var(--class-edge, rgba(15, 23, 42, .35));
  border-radius: 8px;
  background: var(--class-bg, #e2e8f0);
  color: var(--class-ink);
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  overflow: hidden;
  line-height: 1.25;
  animation: class-card-in .32s var(--ease-spring) backwards;
  animation-delay: var(--enter-delay, 0ms);
  transition: transform .2s var(--ease-spring), box-shadow .2s var(--ease-spring),
    border-color .2s ease, background-color .2s ease;
}
@keyframes class-card-in {
  from { opacity: 0; transform: translateY(6px) scale(.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@media (hover: hover) {
  .class-block:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(0, 0, 0, .08);
    z-index: 3;
  }
}
.class-block[data-assignment-id] { cursor: pointer; }
.class-block[data-assignment-id]:active { transform: scale(.985); }
.class-block[data-assignment-id]:focus-visible {
  outline: 2px solid var(--accent-text);
  outline-offset: 2px;
  z-index: 4;
}
html[data-theme="dark"] .class-block {
  background: color-mix(in srgb, var(--class-edge) 24%, var(--bg-card));
  border-color: var(--hairline);
  border-left-color: var(--class-edge, rgba(226, 232, 240, .5));
}
.class-block-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  row-gap: 2px;
  min-width: 0;
}
.class-block-code {
  font-size: 11.5px;
  font-weight: 900;
  letter-spacing: .01em;
  line-height: 1.1;
}
.class-badges { display: inline-flex; flex-wrap: wrap; gap: 3px; }
.class-block-details { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.class-line {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  color: var(--class-muted);
  font-size: 9.5px;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}
.class-line svg { flex: 0 0 auto; width: 10px; height: 10px; opacity: .8; }
.class-line span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.class-block-prof { font-weight: 700; }
.class-block.is-short { padding: 2px 5px 2px 6px; min-height: 0; }
.class-block.is-short .class-block-details { display: none; }
.class-block.is-short .class-block-code { font-size: 10px; }
.class-block.is-short .role-badge { padding: 0 4px; font-size: 7px; line-height: 11px; }
.class-block.is-tight { padding: 3px 5px 3px 6px; gap: 1px; }
.class-block.is-tight .class-block-head { gap: 2px; }
.class-block.is-tight .class-block-code { font-size: 10.5px; }
.class-block.is-tight .class-line { font-size: 8.5px; line-height: 1.05; }
.class-block.is-tight .class-line svg { width: 9px; height: 9px; }
.role-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: .04em;
  line-height: 12px;
}
.role-badge.lec { background: rgba(0, 122, 255, .16); border-color: rgba(0, 122, 255, .22); color: #0059b8; }
.role-badge.lab { background: rgba(175, 82, 222, .16); border-color: rgba(175, 82, 222, .22); color: #8b3fb8; }
.role-badge.major { background: rgba(52, 199, 89, .18); border-color: rgba(52, 199, 89, .24); color: #1a7f37; }
.role-badge.minor { background: rgba(255, 149, 0, .18); border-color: rgba(255, 149, 0, .24); color: #a65a00; }
html[data-theme="dark"] .role-badge.lec { background: rgba(10, 132, 255, .2); border-color: rgba(10, 132, 255, .3); color: #6cb6ff; }
html[data-theme="dark"] .role-badge.lab { background: rgba(191, 90, 242, .2); border-color: rgba(191, 90, 242, .3); color: #d8a4ff; }
html[data-theme="dark"] .role-badge.major { background: rgba(48, 209, 88, .2); border-color: rgba(48, 209, 88, .3); color: #6ee787; }
html[data-theme="dark"] .role-badge.minor { background: rgba(255, 159, 10, .2); border-color: rgba(255, 159, 10, .3); color: #ffc46b; }

/* The personal timetable is drawn with the shared grid styles; tint it too. */
.timetable .cell { background: var(--bg-card); border-color: var(--border-color); color: var(--text-primary); }
.timetable .cell.day { background: var(--bg-subtle); color: var(--text-secondary); }
.timetable .cell.time { background: var(--bg-header); color: var(--text-muted); }
.timetable .cell.corner { background: var(--bg-subtle); }
.timetable .block { box-shadow: var(--shadow-sm); }
html[data-theme="dark"] .timetable .block { color: #0f172a; }
html[data-theme="dark"] .timetable .block-meta { color: #334155; }
html[data-theme="dark"] .timetable .block-warn { outline-color: #fbbf24; }
html[data-theme="dark"] .timetable .block-locked { outline-color: #f8fafc; }
html[data-theme="dark"] .timetable .block-locked::after { color: #334155; }
/* Older browsers that cannot blur still get an opaque, readable surface. */
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .jump { background-color: var(--bg-subtle); }
  .section-sidebar,
  .palette-menu,
  .manage-modal-dialog { background-color: var(--bg-card); }
  .schedule-top { background-color: var(--bg-header); }
  .manage-tabs { background-color: var(--bg-subtle); }
}
@media (max-width: 900px) {
  .group-controls { min-width: 0; flex-basis: 100%; }
}
@media (max-width: 860px) {
  .site-head { align-items: center; }
  .theme-tools { margin-left: auto; }
  .section-split { flex-direction: column; }
  .section-sidebar {
    position: static;
    width: 100%;
    height: auto;
    max-height: none;
    min-height: 0;
    border: 1px solid var(--hairline);
    border-top: 3px solid var(--accent-primary);
    border-radius: 12px;
    box-shadow: var(--shadow-sm);
  }
  .section-sidebar:hover,
  .section-sidebar:focus-within { width: 100%; box-shadow: var(--shadow-sm); }
  /* Phones have no hover: the rail becomes a tappable drawer toggle. */
  .section-rail {
    position: static;
    inset: auto;
    width: 100%;
    height: auto;
    flex-direction: row;
    justify-content: space-between;
    padding: 12px 16px;
    background: var(--bg-header);
    border-bottom: 1px solid var(--hairline);
  }
  .rail-text { writing-mode: initial; transform: none; }
  .rail-chevron { transform: rotate(90deg); transition: transform .2s ease; }
  .section-sidebar.is-open .rail-chevron { transform: rotate(-90deg); }
  .section-sidebar:hover .section-rail,
  .section-sidebar:focus-within .section-rail { opacity: 1; pointer-events: auto; }
  /* Keep the toggle reachable once the drawer is open, even after focus leaves. */
  .section-sidebar.is-open .section-rail { opacity: 1; pointer-events: auto; }
  .section-sidebar-inner {
    width: 100%;
    height: auto;
    max-height: 0;
    padding: 0 12px;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
  }
  .section-sidebar:hover .section-sidebar-inner,
  .section-sidebar:focus-within .section-sidebar-inner {
    max-height: 0;
    padding: 0 12px;
    opacity: 0;
    pointer-events: none;
  }
  .section-sidebar.is-open .section-sidebar-inner,
  .section-sidebar.is-open:hover .section-sidebar-inner,
  .section-sidebar.is-open:focus-within .section-sidebar-inner {
    max-height: 340px;
    padding: 12px;
    overflow-y: auto;
    overscroll-behavior: contain;
    opacity: 1;
    pointer-events: auto;
  }
  .schedule-scroll { max-height: 72vh; max-height: 72dvh; overflow-x: auto; }
}
@media (max-width: 720px) {
  .wrap { padding: 16px 14px 44px; }
  h1 { font-size: 24px; }
  .timetable { min-width: 760px; }
  .schedule-card { padding: 12px; border-radius: 12px; }
  .schedule-card-head { gap: 8px; }
  .schedule-head h2 { font-size: 19px; }
  .schedule-head-actions { width: 100%; justify-content: stretch; }
  .schedule-head-actions .btn-print { flex: 1 1 auto; justify-content: center; }
  .schedule-stats { gap: 8px; }
  .schedule-stat { flex: 1 1 96px; min-width: 0; }
  .schedule-stat.is-day strong { font-size: 13px; }
  .schedule-status { margin-left: 0; }
  .btn-print { padding: 6px 10px; font-size: 12px; }
  .theme-toggle, .palette-toggle { min-height: 36px; }
  .theme-toggle { width: 36px; }
  .palette-toggle { font-size: 11px; }
  .form-grid { grid-template-columns: minmax(0, 1fr); }
  .tools select { flex-basis: 100%; }
  .manage-head { flex-direction: column; align-items: stretch; }
  .manage-toolbar { width: 100%; }
  .manage-actionbar { padding: 12px 14px; }
  .manage-panel-head { padding: 16px 14px 0; }
  .manage-table th,
  .manage-table td { padding: 12px 14px; }
  .manage-modal { padding: 10px; }
  .manage-modal-dialog { padding: 20px 16px; max-height: 92vh; max-height: 92dvh; }
}
@media (prefers-reduced-motion: reduce) {
  .class-block,
  body.tabs-ready .page-section.is-active,
  .manage-modal-dialog,
  .manage-modal-backdrop {
    animation: none;
  }
  .section-sidebar,
  .section-sidebar-inner,
  .editable-label,
  .class-block {
    transition-duration: .01ms;
  }
}
@media print {
  html,
  html[data-theme="dark"] {
    color-scheme: light;
    --bg-page: #ffffff;
    --bg-card: #ffffff;
    --bg-elevated: #ffffff;
    --bg-subtle: #f8fafc;
    --bg-header: #f1f5f9;
    --bg-hover: #eef4ff;
    --text-primary: #111827;
    --text-secondary: #374151;
    --text-muted: #6b7280;
    --border-color: #d1d5db;
    --border-strong: #9ca3af;
    --hairline: #d1d5db;
    --hairline-strong: #9ca3af;
    --accent-text: var(--accent-primary);
    --grid-hour: #cbd5e1;
    --grid-half: #e2e8f0;
    --class-ink: #111827;
    --class-muted: #374151;
    --shadow-sm: none;
    --shadow-md: none;
    --shadow-lg: none;
  }
  body { background: #fff; font-size: 11px; }
  .wrap { max-width: none; padding: 0; }
  .site-head,
  .theme-tools,
  .palette-menu,
  .jump,
  .tools,
  .site-foot,
  .pick-cell,
  .section-sidebar,
  .btn-print { display: none !important; }
  .schedule-card { border: 0; padding: 0; box-shadow: none; }
  .list-card::after,
  .manage-scroll::after,
  .schedule-scroll-wrap::after { display: none; }
  .schedule-scroll { max-height: none; overflow: visible; border-radius: 0; }
  .schedule-top { position: static; box-shadow: none; }
  .schedule { min-width: 0; }
  .timetable { min-width: 0; }
  body,
  .schedule,
  .schedule-card,
  .schedule-day,
  .schedule-times,
  .class-block {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .class-block {
    background: var(--class-bg) !important;
    background-color: var(--class-bg) !important;
    color: #1c1917 !important;
    border-left: 3.5px solid var(--class-edge) !important;
    box-shadow: none !important;
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
  .class-block .class-line { color: #57534e !important; }
  .schedule-head-actions { display: none !important; }
  .schedule-stats { display: none !important; }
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

  function timeLabel(minutes) {
    var hours = Math.floor(minutes / 60);
    var mins = minutes % 60;
    var suffix = hours >= 12 ? "PM" : "AM";
    var hour = hours % 12;
    if (hour === 0) hour = 12;
    return pad(hour) + ":" + pad(mins) + " " + suffix;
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
  var HEADER_SCHOOL_DEFAULT = "${DEFAULT_SCHOOL_NAME}";
  var HEADER_TERM_DEFAULT = "${DEFAULT_HEADER_TERM}";
  var HEADER_LEGACY_KEYS = [
    "class-scheduler-header-title-v1",
    "class-scheduler-subtitle-v1",
    "class-scheduler-title-v1"
  ];
  var DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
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

  function toMinutes(text) {
    var match = /^(\\d{1,2}):(\\d{2})$/.exec(String(text || "").trim());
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

  // The generator is embedded in the shared script so first-time visitors get a
  // complete timetable without a published schedule.
  var generateDemoData = ${generateDemoData.toString()};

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
    return normalizeData(generateDemoData());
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

  // Share links pack the visible timetable into the URL hash. LZString is used
  // when the CDN copy loaded, with a plain Base64 fallback that works offline.
  function encodeShareToken(payload) {
    var json = JSON.stringify(payload);
    if (window.LZString && window.LZString.compressToEncodedURIComponent) {
      try { return "lz:" + window.LZString.compressToEncodedURIComponent(json); } catch (error) { /* fall through */ }
    }
    return "b64:" + btoa(unescape(encodeURIComponent(json)));
  }

  function decodeShareToken(token) {
    token = String(token || "");
    try {
      if (token.indexOf("lz:") === 0) {
        if (!window.LZString || !window.LZString.decompressFromEncodedURIComponent) return null;
        return JSON.parse(window.LZString.decompressFromEncodedURIComponent(token.slice(3)));
      }
      if (token.indexOf("b64:") === 0) return JSON.parse(decodeURIComponent(escape(atob(token.slice(4)))));
      return JSON.parse(decodeURIComponent(escape(atob(token))));
    } catch (error) {
      return null;
    }
  }

  function readSharedPayload(hash) {
    var match = /(?:^#|&)share=([^&]+)/.exec(String(hash || ""));
    if (!match) return null;
    var token = match[1];
    try { token = decodeURIComponent(token); } catch (error) { /* keep raw */ }
    var payload = decodeShareToken(token);
    if (!payload || !payload.section || !Array.isArray(payload.assignments)) return null;
    return payload;
  }

  function isShareHash(hash) {
    return /(?:^#|&)share=/.test(String(hash || ""));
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

  // The school name and term subtitle are editable in place. Custom labels are
  // saved per browser; the old term title is migrated once.
  function initHeaderLabels() {
    var schoolEl = document.getElementById("site-school");
    var termEl = document.getElementById("site-term");
    if (!schoolEl && !termEl) return;

    var legacyTitle = /^fall\\s+2026\\s+timetable$/i;

    function cleanLabel(value, fallback) {
      var text = String(value == null ? "" : value).replace(/\\s+/g, " ").trim();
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
        text = text.replace(/\\s+/g, " ").trim();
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
      url.hash = "share=" + encodeURIComponent(encodeShareToken(payload));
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
      saveData(state);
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

    function classBlock(item, dataset, editable, index) {
      var info = infoFor(item, dataset);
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
      var compact = span < 60 ? " is-short" : span < 75 ? " is-tight" : "";
      /* One pixel per minute: every class edge lands on its time line. */
      var topPx = Math.round((from - 420) * 100) / 100;
      var heightPx = Math.round((to - from) * 100) / 100;
      var editAttrs = editable
        ? ' data-assignment-id="' + esc(item.id) + '" role="button" tabindex="0" aria-label="Edit ' + esc(info.code) + ' ' + esc(info.section) + '"'
        : "";
      return '<div class="class-block' + compact + '"' + editAttrs + ' style="--enter-delay:' +
        (Math.max(0, index || 0) * 25) + "ms;top:" + topPx +
        "px;height:" + heightPx + "px;--class-bg:" + bg +
        ";--class-edge:" + edgeFor(bg) + '" title="' + esc(label) + '">' +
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

    function buildSectionGrid(list, dataset, editable) {
      var first = 7 * 60;
      var last = 21 * 60;
      var times = "";
      var lines = "";
      for (var minute = first; minute < last; minute += 30) {
        var hour = minute % 60 === 0;
        times += '<div class="schedule-time' + (hour ? " is-hour" : "") + '">' +
          clockLabel(minute) + "</div>";
        lines += '<span class="schedule-line' + (hour ? " is-hour" : "") +
          '" style="top:' + (minute - first) + 'px"></span>';
      }
      var lineLayer = '<div class="schedule-lines" aria-hidden="true">' + lines + "</div>";
      var heads = DAYS.map(function (day) { return "<div>" + day + "</div>"; }).join("");
      var enterIndex = 0;
      var columns = DAYS.map(function (day) {
        var blocks = list
          .filter(function (item) { return item.day === day; })
          .sort(function (a, b) { return toMinutes(a.start) - toMinutes(b.start); })
          .map(function (item) { return classBlock(item, dataset, editable, enterIndex++); })
          .join("");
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

    // A lecture hour is one unit; a lab hour is a third of a unit, the usual
    // contact-hour rule. Classes without a type count as lectures.
    function unitsFor(item) {
      var start = toMinutes(item.start);
      var end = toMinutes(item.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
      var minutes = end - start;
      return String(item.class_type || "").toUpperCase() === "LAB" ? minutes / 180 : minutes / 60;
    }

    function busiestDay(list) {
      var totals = {};
      list.forEach(function (item) {
        var start = toMinutes(item.start);
        var end = toMinutes(item.end);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return;
        totals[item.day] = (totals[item.day] || 0) + (end - start);
      });
      var best = "";
      var bestMinutes = 0;
      DAYS.forEach(function (day) {
        var minutes = totals[day] || 0;
        if (minutes > bestMinutes) {
          best = day;
          bestMinutes = minutes;
        }
      });
      if (!best) return "—";
      return best + " (" + (bestMinutes / 60).toFixed(1) + " h)";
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
      var total = 0;
      var units = 0;
      list.forEach(function (item) {
        var start = toMinutes(item.start);
        var end = toMinutes(item.end);
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
          total += end - start;
          units += unitsFor(item);
        }
      });
      var issues = datasetIssues(dataset);
      var status = issues.length === 0
        ? '<span class="schedule-status is-ok">✓ 0 Conflicts</span>'
        : '<span class="schedule-status is-warn" title="' + esc(issues.join(" · ")) + '">⚠ ' +
          esc(issues[0]) + (issues.length > 1 ? " +" + (issues.length - 1) + " more" : "") + "</span>";
      return '<div class="schedule-stats">' +
        '<div class="schedule-stat"><span class="schedule-stat-label">Classes</span><strong>' + list.length + "</strong></div>" +
        '<div class="schedule-stat"><span class="schedule-stat-label">Weekly hours</span><strong>' + formatHours(total / 60) + "</strong></div>" +
        '<div class="schedule-stat"><span class="schedule-stat-label">Total units</span><strong>' + formatUnits(units) + "</strong></div>" +
        '<div class="schedule-stat is-day"><span class="schedule-stat-label">Busiest day</span><strong>' + esc(busiestDay(list)) + "</strong></div>" +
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
        saveData(state);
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
      var match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(String(text || ""));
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

      var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\\.\\d{3}/, "");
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
      return lines.map(fold).join("\\r\\n") + "\\r\\n";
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
      saveData(state);
      reader.render();
      refresh();
      if (message) setStatus(message, "good");
    }

    function restoreDemoData() {
      var demo = normalizeData(generateDemoData());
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
      var source = String(text || "").replace(/^\\uFEFF/, "");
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
        } else if (ch === "\\n") {
          row.push(field);
          rows.push(row);
          row = [];
          field = "";
        } else if (ch === "\\r") {
          if (source.charAt(i + 1) !== "\\n") {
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
      var text = String(value || "").trim().toLowerCase().replace(/\\./g, "").replace(/\\s+/g, " ");
      if (!text) return "";
      var match = /^(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?$/.exec(text);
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
      return hours === 1 ? "1 hr" : String(hours).replace(/\.0$/, "") + " hrs";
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
      saveData(state);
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

  var sharedPayload = readSharedPayload(window.location.hash);
  initTheme();
  initHeaderLabels();
  initTabs();
  var state = loadData();
  saveData(state);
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
`;

// A content hash in the asset URL makes a browser fetch the new CSS and JS
// immediately after a publish, instead of showing the previous layout.
const SITE_ASSET_VERSION = createHash("sha256")
  .update(SITE_CSS)
  .update(SITE_JS)
  .digest("hex")
  .slice(0, 10);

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
<script>(function(){try{var r=document.documentElement;var t=localStorage.getItem("class-scheduler-theme-v1");var p=localStorage.getItem("class-scheduler-palette-v1");if(t==="dark"||t==="light")r.setAttribute("data-theme",t);if(p==="spcf"||p==="indigo"||p==="emerald"||p==="crimson")r.setAttribute("data-palette",p);}catch(e){}})();</script>
<link rel="stylesheet" href="assets/site.css?v=${SITE_ASSET_VERSION}">
<script>window.PROFESSORS = ${JSON.stringify(payload).replace(/</g, "\\u003c")};</script>
<script src="assets/site.js?v=${SITE_ASSET_VERSION}" defer></script>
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
      <div id="availability-empty" class="empty-state"${professors.length === 0 ? "" : " hidden"}>
        <strong>No professors yet.</strong>
        <p>Add professors in Manage Data, or ask the registrar to publish a schedule, before sharing an availability form.</p>
        <p><a href="index.html#manage-data">Open Manage Data</a></p>
      </div>

      <form id="availability-form"${professors.length === 0 ? " hidden" : ""}>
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
          <select id="from" required>${timeOptions("09:00")}</select>
        </div>
        <div class="field">
          <label for="to">Until</label>
          <select id="to" required>${timeOptions("17:00")}</select>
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

function seedId(prefix, value) {
  const slug = String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${prefix}-${slug || "item"}`;
}

/** Build 30-minute <option> tags from 07:00 AM to 09:00 PM. */
function timeOptions(selected) {
  const options = [];
  for (let minutes = 7 * 60; minutes <= 21 * 60; minutes += 30) {
    const value = formatHhmm(minutes);
    const hours = Math.floor(minutes / 60);
    const suffix = hours >= 12 ? "PM" : "AM";
    const hour = hours % 12 === 0 ? 12 : hours % 12;
    const label = `${String(hour).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")} ${suffix}`;
    options.push(
      `<option value="${value}"${value === selected ? " selected" : ""}>${label}</option>`
    );
  }
  return options.join("");
}

/**
 * Turn a published schedule into the localStorage shape the reader uses.
 * Returns null when there is nothing published, so a fresh install stays empty.
 */
function buildSeed(data, placements) {
  const rows = (Array.isArray(placements) ? placements : []).filter(
    (row) =>
      row &&
      row.section_id &&
      row.course_id &&
      row.room_id &&
      DAYS.includes(row.day) &&
      Number.isFinite(Number(row.start)) &&
      Number.isFinite(Number(row.end)) &&
      Number(row.start) < Number(row.end)
  );
  if (rows.length === 0) return null;

  const professors = new Map();
  const sections = new Map();
  const subjects = new Map();
  const rooms = new Map();
  const assignments = [];

  for (const row of rows) {
    const instructor = String(row.instructor ?? "").trim();
    const professorId = instructor ? seedId("p", instructor) : "";
    if (professorId && !professors.has(professorId)) {
      const record = data.professors.get(instructor);
      const days = record && record.availability_days.length > 0 ? record.availability_days : DAYS.slice();
      const from = record ? Number(record.availability_start) : 0;
      const to = record ? Number(record.availability_end) : 0;
      professors.set(professorId, {
        id: professorId,
        name: instructor,
        days,
        start: from > 0 && to > from ? formatHhmm(from) : "",
        end: from > 0 && to > from ? formatHhmm(to) : "",
      });
    }

    const subjectId = seedId("s", row.course_id);
    if (!subjects.has(subjectId)) {
      const record = data.subjects.get(row.course_id);
      subjects.set(subjectId, {
        id: subjectId,
        code: String(row.course_id),
        name: String(row.course_name || record?.course_name || "").trim(),
        professor_id: professorId,
      });
    }

    const roomId = seedId("r", row.room_id);
    if (!rooms.has(roomId)) {
      const record = data.rooms.find((room) => room.id === row.room_id);
      rooms.set(roomId, {
        id: roomId,
        name: String(row.room_name || record?.name || row.room_id).trim(),
        capacity: record && record.capacity > 0 ? record.capacity : null,
      });
    }

    const sectionName = String(row.section_id).trim();
    const sectionId = seedId("sec", sectionName);
    if (!sections.has(sectionId)) {
      const parts = /^([A-Za-z]{2,6})[\s-]*([1-4])(?![0-9])/.exec(sectionName);
      const yearIndex = parts ? Number(parts[2]) - 1 : 0;
      sections.set(sectionId, {
        id: sectionId,
        name: sectionName,
        program: parts ? parts[1].toUpperCase() : "",
        year: YEAR_LEVELS[yearIndex] || YEAR_LEVELS[0],
        term: String(data.settings.term_label || "").trim(),
      });
    }

    assignments.push({
      id: seedId("a", [row.section_id, row.course_id, row.day, row.start].join("-")),
      section_id: sectionId,
      subject_id: subjectId,
      class_type: "LEC",
      category: "MAJOR",
      professor_id: professorId,
      room_id: roomId,
      day: row.day,
      start: formatHhmm(Number(row.start)),
      end: formatHhmm(Number(row.end)),
    });
  }

  return {
    version: 2,
    professors: [...professors.values()],
    sections: [...sections.values()],
    subjects: [...subjects.values()],
    rooms: [...rooms.values()],
    assignments,
  };
}

/** Build every file the reader site needs, as { path: text }. */
export function buildSite({ data, placements = [], generatedAt = new Date() }) {
  const seed = buildSeed(data, placements);
  const school = data.settings.school_name || DEFAULT_SCHOOL_NAME;
  const term = data.settings.term_label || "";
  const heading = DEFAULT_HEADER_TERM;
  const updated = generatedAt.toLocaleString([], { dateStyle: "long", timeStyle: "short" });
  const meta = {
    school,
    term,
    term_start: data.settings.term_start || "",
    term_end: data.settings.term_end || "",
  };
  const dayBoxes = DAYS.map(
    (day) => `<label class="day-check"><input type="checkbox" name="days" value="${day}"> ${day}</label>`
  ).join("");
  const dayOptions = DAYS.map((day) => `<option value="${day}">${day}</option>`).join("");
  const yearOptions = YEAR_LEVELS.map(
    (year) => `<option value="${escapeHtml(year)}">${escapeHtml(year)}</option>`
  ).join("");
  const termOptions = TERM_LABELS.map(
    (term) => `<option value="${escapeHtml(term)}">${escapeHtml(term)}</option>`
  ).join("");

  const body = `<section class="page-section" id="timetable">
        <div class="section-split">
          <aside class="section-sidebar" id="section-sidebar" aria-label="Sections">
            <button type="button" class="section-rail" id="section-rail" aria-label="Open sections" aria-expanded="false" aria-controls="section-picker">
              <span class="rail-icon" aria-hidden="true">☰</span>
              <span class="rail-text">Sections</span>
              <span class="rail-chevron" aria-hidden="true">›</span>
            </button>
            <div class="section-sidebar-inner">
              <span class="section-search-label">Sections</span>
              <input id="section-picker-search" type="search" placeholder="Search section, e.g. CCIS 2A..." autocomplete="off" aria-label="Search sections">
              <div id="section-picker" class="section-picker-list"></div>
            </div>
          </aside>
          <div class="section-main">
            <div id="timetable-view"></div>
          </div>
        </div>
      </section>

      <section class="page-section" id="my-timetable">
        <h2>My timetable</h2>
        <div class="schedule-card">
          <p id="mine-empty" class="muted">Tick classes under <a href="#all-classes">All classes</a> to build your own week.</p>
          <div id="mine-body" hidden>
            <div class="tools">
              <button type="button" class="btn" id="copy-link">Copy link</button>
              <button type="button" class="btn" id="download-ics">Download .ics</button>
              <button type="button" class="btn" id="print-mine">Print</button>
              <button type="button" class="btn" id="clear-mine">Clear</button>
              <span id="mine-status" class="muted" role="status"></span>
            </div>
            <div id="mine-grid"></div>
          </div>
        </div>
      </section>

      <section class="page-section" id="all-classes">
        <h2>All classes</h2>
        <div class="tools">
          <input id="class-search" type="search" placeholder="Search course, professor or room" autocomplete="off" aria-label="Search classes">
          <span id="search-count" class="muted"></span>
        </div>
        <div id="classes-view"></div>
      </section>

      <section class="page-section" id="professors">
        <h2>By professor</h2>
        <div id="professors-view"></div>
      </section>

      <section class="page-section" id="rooms">
        <h2>By room</h2>
        <div id="rooms-view"></div>
      </section>

      <section class="page-section" id="manage-data">
        <div class="setup-head manage-head">
          <div>
            <h2>Manage data</h2>
            <p class="muted">Everything here is saved in this browser only.</p>
          </div>
          <div class="tools manage-toolbar">
            <button type="button" class="btn" id="export-data">Export JSON</button>
            <label class="btn" for="import-data">Import JSON</label>
            <input id="import-data" type="file" accept="application/json,.json" hidden>
            <button type="button" class="btn" id="generate-demo-data">Generate Random Demo Data</button>
            <button type="button" class="btn btn-danger" id="reset-data">Reset all data</button>
          </div>
        </div>
        <p id="data-status" class="data-status" role="status"></p>

        <div class="manage-tabs" role="tablist" aria-label="Data categories">
          <button type="button" class="manage-tab is-active" role="tab" aria-selected="true" aria-controls="manage-panel-sections" data-subtab="sections">Sections <span class="tab-badge" data-count="sections">0</span></button>
          <button type="button" class="manage-tab" role="tab" aria-selected="false" aria-controls="manage-panel-professors" data-subtab="professors">Professors <span class="tab-badge" data-count="professors">0</span></button>
          <button type="button" class="manage-tab" role="tab" aria-selected="false" aria-controls="manage-panel-subjects" data-subtab="subjects">Subjects <span class="tab-badge" data-count="subjects">0</span></button>
          <button type="button" class="manage-tab" role="tab" aria-selected="false" aria-controls="manage-panel-rooms" data-subtab="rooms">Rooms <span class="tab-badge" data-count="rooms">0</span></button>
          <button type="button" class="manage-tab" role="tab" aria-selected="false" aria-controls="manage-panel-classes" data-subtab="classes">Class Schedules <span class="tab-badge" data-count="classes">0</span></button>
        </div>

        <div class="manage-panels">
          <div class="manage-panel" id="manage-panel-sections" data-panel="sections" role="tabpanel" aria-label="Sections">
            <div class="card manage-card">
              <div class="manage-panel-head">
                <h3>Sections</h3>
                <p class="muted">Programs, year levels and terms readers can browse.</p>
              </div>
              <div class="manage-actionbar">
                <label class="manage-search">
                  <span class="sr-only">Search sections</span>
                  <input id="section-filter" type="search" placeholder="Search sections" autocomplete="off">
                </label>
                <div class="manage-actionbar-actions">
                  <span class="csv-help" tabindex="0" role="note" aria-label="CSV columns: Name, Program, Year, Term" data-tip="CSV columns: Name, Program, Year, Term">?</span>
                  <button type="button" class="btn" data-csv="sections">Import CSV</button>
                  <button type="button" class="btn btn-primary" data-add="section">+ Add section</button>
                </div>
              </div>
              <div class="manage-scroll"><div id="section-manager-list" class="manage-list"></div></div>
            </div>
          </div>

          <div class="manage-panel" id="manage-panel-professors" data-panel="professors" role="tabpanel" aria-label="Professors" hidden>
            <div class="card manage-card">
              <div class="manage-panel-head">
                <h3>Professors</h3>
                <p class="muted">Names, available days and their weekly time window.</p>
              </div>
              <div class="manage-actionbar">
                <label class="manage-search">
                  <span class="sr-only">Search professors</span>
                  <input id="professor-filter" type="search" placeholder="Search professors" autocomplete="off">
                </label>
                <div class="manage-actionbar-actions">
                  <span class="csv-help" tabindex="0" role="note" aria-label="CSV columns: Name, Days, StartTime, EndTime" data-tip="CSV columns: Name, Days, StartTime, EndTime">?</span>
                  <button type="button" class="btn" data-csv="professors">Import CSV</button>
                  <button type="button" class="btn btn-primary" data-add="professor">+ Add professor</button>
                </div>
              </div>
              <div class="manage-scroll"><div id="professor-list" class="manage-list"></div></div>
            </div>
          </div>

          <div class="manage-panel" id="manage-panel-subjects" data-panel="subjects" role="tabpanel" aria-label="Subjects" hidden>
            <div class="card manage-card">
              <div class="manage-panel-head">
                <h3>Subjects</h3>
                <p class="muted">Course codes and their optional assigned professor.</p>
              </div>
              <div class="manage-actionbar">
                <label class="manage-search">
                  <span class="sr-only">Search subjects</span>
                  <input id="subject-filter" type="search" placeholder="Search subjects" autocomplete="off">
                </label>
                <div class="manage-actionbar-actions">
                  <span class="csv-help" tabindex="0" role="note" aria-label="CSV columns: Code, Name, Professor" data-tip="CSV columns: Code, Name, Professor">?</span>
                  <button type="button" class="btn" data-csv="subjects">Import CSV</button>
                  <button type="button" class="btn btn-primary" data-add="subject">+ Add subject</button>
                </div>
              </div>
              <div class="manage-scroll"><div id="subject-list" class="manage-list"></div></div>
            </div>
          </div>

          <div class="manage-panel" id="manage-panel-rooms" data-panel="rooms" role="tabpanel" aria-label="Rooms" hidden>
            <div class="card manage-card">
              <div class="manage-panel-head">
                <h3>Rooms</h3>
                <p class="muted">Teaching rooms and their optional capacity.</p>
              </div>
              <div class="manage-actionbar">
                <label class="manage-search">
                  <span class="sr-only">Search rooms</span>
                  <input id="room-filter" type="search" placeholder="Search rooms" autocomplete="off">
                </label>
                <div class="manage-actionbar-actions">
                  <span class="csv-help" tabindex="0" role="note" aria-label="CSV columns: Name, Capacity, Type" data-tip="CSV columns: Name, Capacity, Type">?</span>
                  <button type="button" class="btn" data-csv="rooms">Import CSV</button>
                  <button type="button" class="btn btn-primary" data-add="room">+ Add room</button>
                </div>
              </div>
              <div class="manage-scroll"><div id="room-list" class="manage-list"></div></div>
            </div>
          </div>

          <div class="manage-panel" id="manage-panel-classes" data-panel="classes" role="tabpanel" aria-label="Class schedules" hidden>
            <div class="card manage-card">
              <div class="manage-panel-head">
                <h3>Class schedules</h3>
                <p class="muted">The weekly classes readers see on every timetable.</p>
              </div>
              <div class="manage-actionbar">
                <label class="manage-search">
                  <span class="sr-only">Search class schedules</span>
                  <input id="class-filter" type="search" placeholder="Search classes" autocomplete="off">
                </label>
                <div class="manage-actionbar-actions">
                  <span class="csv-help" tabindex="0" role="note" aria-label="CSV columns: Section, Subject, Professor, Room, Day, StartTime, EndTime, ClassType, Category" data-tip="CSV columns: Section, Subject, Professor, Room, Day, StartTime, EndTime, ClassType, Category">?</span>
                  <button type="button" class="btn" data-csv="classes">Import CSV</button>
                  <button type="button" class="btn btn-primary" data-add="assignment">+ Add class</button>
                </div>
              </div>
              <div class="manage-scroll"><div id="assignment-list" class="manage-list"></div></div>
            </div>
          </div>
        </div>

        <input id="csv-import" type="file" accept=".csv,text/csv" hidden>

        <div class="manage-modal" id="manage-modal" hidden>
          <div class="manage-modal-backdrop" data-modal-close></div>
          <div class="manage-modal-dialog" role="dialog" aria-modal="true" aria-label="Add or edit a record">
            <button type="button" class="manage-modal-close" data-modal-close aria-label="Close">×</button>
            <form id="section-form" class="setup-card modal-form" autocomplete="off" novalidate hidden>
              <h2 id="section-title">Add a section</h2>
              <input type="hidden" name="id">
              <div class="field">
                <label for="section-name">Section name</label>
                <input id="section-name" name="name" type="text" placeholder="e.g. CCIS 2A" required>
              </div>
              <div class="form-grid">
                <div class="field">
                  <label for="section-program">Program</label>
                  <input id="section-program" name="program" type="text" placeholder="e.g. BSCS" required>
                </div>
                <div class="field">
                  <label for="section-year">Year level</label>
                  <select id="section-year" name="year">${yearOptions}</select>
                </div>
                <div class="field full">
                  <label for="section-term">Term / semester</label>
                  <select id="section-term" name="term">${termOptions}</select>
                </div>
              </div>
              <p id="section-error" class="error" hidden></p>
              <div class="form-actions">
                <button class="btn" type="button" id="section-cancel">Cancel</button>
                <button class="btn btn-primary" type="submit" id="section-submit">Add section</button>
              </div>
            </form>

            <form id="professor-form" class="setup-card modal-form" autocomplete="off" novalidate hidden>
              <h2 id="professor-title">Add a professor</h2>
              <input type="hidden" name="id">
              <div class="field">
                <label for="professor-name">Name</label>
                <input id="professor-name" name="name" type="text" placeholder="e.g. Dr. Maria Santos" required>
              </div>
              <fieldset class="field">
                <legend>Available days</legend>
                <div class="day-row">${dayBoxes}</div>
              </fieldset>
              <div class="form-grid">
                <div class="field">
                  <label for="professor-start">Available from</label>
                  <select id="professor-start" name="start" required>${timeOptions("08:00")}</select>
                </div>
                <div class="field">
                  <label for="professor-end">Available until</label>
                  <select id="professor-end" name="end" required>${timeOptions("17:00")}</select>
                </div>
              </div>
              <p id="professor-error" class="error" hidden></p>
              <div class="form-actions">
                <button class="btn" type="button" id="professor-cancel">Cancel</button>
                <button class="btn btn-primary" type="submit" id="professor-submit">Add professor</button>
              </div>
            </form>

            <form id="subject-form" class="setup-card modal-form" autocomplete="off" novalidate hidden>
              <h2 id="subject-title">Add a subject</h2>
              <input type="hidden" name="id">
              <div class="form-grid">
                <div class="field">
                  <label for="subject-code">Course code</label>
                  <input id="subject-code" name="code" type="text" placeholder="e.g. CS101" required>
                </div>
                <div class="field">
                  <label for="subject-name">Subject name</label>
                  <input id="subject-name" name="name" type="text" placeholder="e.g. Introduction to Computing" required>
                </div>
              </div>
              <div class="field">
                <label for="subject-professor">Assigned professor (optional)</label>
                <select id="subject-professor" name="professor_id">
                  <option value="">No assigned professor</option>
                </select>
              </div>
              <p id="subject-error" class="error" hidden></p>
              <div class="form-actions">
                <button class="btn" type="button" id="subject-cancel">Cancel</button>
                <button class="btn btn-primary" type="submit" id="subject-submit">Add subject</button>
              </div>
            </form>

            <form id="room-form" class="setup-card modal-form" autocomplete="off" novalidate hidden>
              <h2 id="room-title">Add a room</h2>
              <input type="hidden" name="id">
              <div class="form-grid">
                <div class="field">
                  <label for="room-name">Room name or number</label>
                  <input id="room-name" name="name" type="text" placeholder="e.g. Room 101" required>
                </div>
                <div class="field">
                  <label for="room-capacity">Capacity (optional)</label>
                  <input id="room-capacity" name="capacity" type="number" min="1" step="1" placeholder="e.g. 40">
                </div>
                <div class="field">
                  <label for="room-type">Room type</label>
                  <select id="room-type" name="type">
                    <option value="LECTURE">Lecture Room</option>
                    <option value="LAB">Computer Lab</option>
                  </select>
                </div>
              </div>
              <p id="room-error" class="error" hidden></p>
              <div class="form-actions">
                <button class="btn" type="button" id="room-cancel">Cancel</button>
                <button class="btn btn-primary" type="submit" id="room-submit">Add room</button>
              </div>
            </form>

            <form id="assignment-form" class="setup-card modal-form" autocomplete="off" novalidate hidden>
              <h2 id="assignment-title">Add a class</h2>
              <input type="hidden" name="id">
              <div class="form-grid">
                <div class="field">
                  <label for="assignment-section">Section</label>
                  <select id="assignment-section" name="section_id" required>
                    <option value="">Choose a section</option>
                  </select>
                </div>
                <div class="field">
                  <label for="assignment-subject">Subject</label>
                  <select id="assignment-subject" name="subject_id" required>
                    <option value="">Choose a subject</option>
                  </select>
                </div>
                <div class="field">
                  <label for="assignment-type">Class type</label>
                  <select id="assignment-type" name="class_type">
                    <option value="LEC">LEC</option>
                    <option value="LAB">LAB</option>
                  </select>
                </div>
                <div class="field">
                  <label for="assignment-category">Category</label>
                  <select id="assignment-category" name="category">
                    <option value="MAJOR">MAJOR</option>
                    <option value="MINOR">MINOR</option>
                  </select>
                </div>
                <div class="field">
                  <label for="assignment-professor">Professor</label>
                  <select id="assignment-professor" name="professor_id">
                    <option value="">FACULTY TBD</option>
                  </select>
                </div>
                <div class="field">
                  <label for="assignment-room">Room</label>
                  <select id="assignment-room" name="room_id" required>
                    <option value="">Choose a room</option>
                  </select>
                </div>
              </div>
              <div class="form-grid">
                <div class="field">
                  <label for="assignment-day">Day</label>
                  <select id="assignment-day" name="day">${dayOptions}</select>
                </div>
                <div class="field">
                  <label for="assignment-start">Start</label>
                  <select id="assignment-start" name="start" required>${timeOptions("09:00")}</select>
                </div>
                <div class="field">
                  <label for="assignment-end">End</label>
                  <select id="assignment-end" name="end" required>${timeOptions("10:30")}</select>
                </div>
              </div>
              <p id="assignment-hint" class="hint setup-hint"></p>
              <p id="assignment-error" class="error" hidden></p>
              <div class="form-actions">
                <button class="btn" type="button" id="assignment-cancel">Cancel</button>
                <button class="btn btn-primary" type="submit" id="assignment-submit">Add class</button>
              </div>
            </form>
          </div>
        </div>

        <div class="card manage-about">
          <h2>About your data</h2>
          <p class="muted">This timetable is saved in this browser using localStorage. It is not uploaded anywhere. Use Export JSON to keep a backup, and Import JSON to move it to another browser.</p>
        </div>
      </section>

      <section class="page-section" id="auto-generate">
        <div class="setup-head manage-head">
          <div>
            <h2>Auto-generate</h2>
            <p class="muted">Build a conflict-free draft from your sections, subjects and rules.</p>
          </div>
          <ol class="wizard-progress" aria-label="Wizard progress">
            <li class="wizard-step is-active" data-stepdot="1"><span>1</span> Setup</li>
            <li class="wizard-step" data-stepdot="2"><span>2</span> Generate</li>
            <li class="wizard-step" data-stepdot="3"><span>3</span> Preview</li>
          </ol>
        </div>

        <div class="card wizard-card" data-wizard-step="1">
          <div class="wizard-lead">
            <h3>1. Select sections, subjects and meeting patterns</h3>
            <p class="muted">Pick the sections to generate. Each subject can be one weekly block or a paired twice-a-week meeting.</p>
          </div>
          <div class="wizard-block">
            <div class="wizard-block-head">
              <h4>Target sections</h4>
              <label class="wizard-check"><input type="checkbox" id="ag-select-all"> Select all</label>
            </div>
            <div id="ag-sections" class="ag-sections"></div>
            <p id="ag-sections-empty" class="wizard-empty" hidden>No sections yet. Add sections in <a href="#manage-data">Manage Data</a> first.</p>
          </div>
          <div class="wizard-block">
            <div class="wizard-block-head">
              <h4>Subject configuration</h4>
              <span class="muted" id="ag-subject-count"></span>
            </div>
            <div id="ag-subjects" class="ag-subjects"></div>
            <p id="ag-subjects-empty" class="wizard-empty">Select at least one section to configure its subjects.</p>
          </div>
          <div class="wizard-block">
            <h4>Scheduling rules</h4>
            <div class="ag-rules">
              <label class="ag-rule"><input type="checkbox" id="ag-rule-availability" checked><span><b>Respect professor availability</b><small>Only use days and hours each professor marked as available.</small></span></label>
              <label class="ag-rule"><input type="checkbox" id="ag-rule-conflicts" checked><span><b>Prevent double-booking</b><small>Avoid room, professor and section clashes with saved and new classes.</small></span></label>
              <label class="ag-rule"><input type="checkbox" id="ag-rule-labrooms" checked><span><b>Match labs to computer labs</b><small>LAB classes only use rooms marked as Computer Lab.</small></span></label>
              <label class="ag-rule"><input type="checkbox" id="ag-rule-lunch"><span><b>Protect lunch break</b><small>Keep 12:00 PM to 1:00 PM free.</small></span></label>
            </div>
            <div class="ag-hours">
              <div class="field">
                <label for="ag-start">School hours start</label>
                <select id="ag-start">${timeOptions("07:30")}</select>
              </div>
              <div class="field">
                <label for="ag-end">School hours end</label>
                <select id="ag-end">${timeOptions("20:30")}</select>
              </div>
            </div>
          </div>
          <div class="wizard-actions">
            <span id="ag-step1-status" class="muted" role="status"></span>
            <button type="button" class="btn btn-primary" id="ag-next">Next: Generate &rarr;</button>
          </div>
        </div>

        <div class="card wizard-card" data-wizard-step="2" hidden>
          <div class="wizard-lead">
            <h3>2. Generate</h3>
            <p class="muted">The engine places the hardest classes first, then fills the rest without double-booking.</p>
          </div>
          <div id="ag-summary" class="ag-summary"></div>
          <div class="wizard-actions">
            <button type="button" class="btn" id="ag-back-1">&larr; Back</button>
            <button type="button" class="btn btn-primary" id="ag-generate">Generate schedule</button>
          </div>
        </div>

        <div class="card wizard-card" data-wizard-step="3" hidden>
          <div id="ag-banner" class="ag-banner" role="status"></div>
          <div class="ag-preview-tools">
            <label class="ag-section-switch" for="ag-section-select">Section
              <select id="ag-section-select"></select>
            </label>
            <span class="muted" id="ag-preview-note"></span>
          </div>
          <div id="ag-preview" class="ag-preview"></div>
          <div id="ag-conflicts" class="ag-conflicts"></div>
          <div class="wizard-actions ag-publish-actions">
            <button type="button" class="btn" id="ag-back-2">&larr; Back to rules</button>
            <button type="button" class="btn" id="ag-shuffle">Shuffle / Regenerate</button>
            <div class="ag-mode">
              <label><input type="radio" name="ag-mode" value="append" checked> Append to existing schedule</label>
              <label><input type="radio" name="ag-mode" value="replace"> Replace schedules for selected sections</label>
            </div>
            <button type="button" class="btn btn-primary" id="ag-apply">Apply to timetable</button>
          </div>
        </div>
      </section>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(heading)}${school ? ` · ${escapeHtml(school)}` : ""}</title>
<script>(function(){try{var r=document.documentElement;var t=localStorage.getItem("class-scheduler-theme-v1");var p=localStorage.getItem("class-scheduler-palette-v1");if(t==="dark"||t==="light")r.setAttribute("data-theme",t);if(p==="spcf"||p==="indigo"||p==="emerald"||p==="crimson")r.setAttribute("data-palette",p);}catch(e){}})();</script>
<link rel="stylesheet" href="assets/site.css?v=${SITE_ASSET_VERSION}">
<script>window.SCHEDULER_META = ${JSON.stringify(meta).replace(/</g, "\\u003c")};</script>
${seed ? `<script>window.SCHEDULER_SEED = ${JSON.stringify(seed).replace(/</g, "\\u003c")};</script>` : ""}
<script src="https://cdn.jsdelivr.net/npm/lz-string@1.5.0/libs/lz-string.min.js" defer></script>
<script src="assets/site.js?v=${SITE_ASSET_VERSION}" defer></script>
</head>
<body>
<div class="wrap">
  <header class="site-head">
    <div class="site-head-main">
      <p class="eyebrow editable-label" id="site-school" data-default="${escapeHtml(school)}" contenteditable="true" spellcheck="false" role="textbox" aria-label="Edit institution name" title="Click to edit institution name">${escapeHtml(school)}</p>
      <h1 class="editable-label" id="site-term" data-default="${escapeHtml(heading)}" contenteditable="true" spellcheck="false" role="textbox" aria-label="Edit term subtitle" title="Click to edit term subtitle">${escapeHtml(heading)}</h1>
      <p class="updated">Updated ${escapeHtml(updated)} · <span id="site-summary">No classes yet</span></p>
    </div>
    <div class="theme-tools" aria-label="Appearance settings">
      <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Switch to dark mode" aria-pressed="false" title="Toggle dark mode">
        <span id="theme-toggle-icon" aria-hidden="true">🌙</span>
      </button>
      <div class="palette-picker">
        <button type="button" class="palette-toggle" id="palette-toggle" aria-haspopup="listbox" aria-expanded="false" title="Choose a color theme">
          <span class="palette-dot" aria-hidden="true"></span>
          <span id="palette-label">SPCF Blue &amp; Gold</span>
          <span class="palette-caret" aria-hidden="true">▾</span>
        </button>
        <div class="palette-menu" id="palette-menu" role="listbox" aria-label="Color theme" hidden>
          <button type="button" class="palette-option is-selected" data-palette="spcf" role="option" aria-selected="true"><span class="palette-dot"></span><span>SPCF Blue &amp; Gold</span><span class="option-check">✓</span></button>
          <button type="button" class="palette-option" data-palette="indigo" role="option" aria-selected="false"><span class="palette-dot"></span><span>Classic Indigo</span><span class="option-check">✓</span></button>
          <button type="button" class="palette-option" data-palette="emerald" role="option" aria-selected="false"><span class="palette-dot"></span><span>Emerald Green</span><span class="option-check">✓</span></button>
          <button type="button" class="palette-option" data-palette="crimson" role="option" aria-selected="false"><span class="palette-dot"></span><span>Crimson</span><span class="option-check">✓</span></button>
        </div>
      </div>
    </div>
  </header>

  <nav class="jump" aria-label="Timetable views">
    <a href="#timetable" data-view="timetable">Timetable</a>
    <a href="#my-timetable" data-view="my-timetable">My timetable<span id="mine-count" class="tab-count" hidden></span></a>
    <a href="#all-classes" data-view="all-classes">All classes</a>
    <a href="#professors" data-view="professors">By professor</a>
    <a href="#rooms" data-view="rooms">By room</a>
    <a href="#manage-data" data-view="manage-data">Manage Data</a>
    <a href="#auto-generate" data-view="auto-generate">Auto-Generate</a>
  </nav>

  ${body}

  <div class="manage-modal" id="quick-edit-modal" hidden>
    <div class="manage-modal-backdrop" data-qe-close></div>
    <div class="manage-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="qe-title">
      <button type="button" class="manage-modal-close" data-qe-close aria-label="Close">&times;</button>
      <form id="quick-edit-form" class="modal-form" autocomplete="off" novalidate>
        <h2 id="qe-title">Edit class</h2>
        <p id="qe-subtitle" class="muted"></p>
        <div class="form-grid">
          <div class="field">
            <label for="qe-day">Day</label>
            <select id="qe-day"></select>
          </div>
          <div class="field">
            <label for="qe-room">Room</label>
            <select id="qe-room"></select>
          </div>
          <div class="field">
            <label for="qe-start">Start time</label>
            <select id="qe-start"></select>
          </div>
          <div class="field">
            <label for="qe-end">End time</label>
            <select id="qe-end"></select>
          </div>
          <div class="field full">
            <label for="qe-professor">Professor</label>
            <select id="qe-professor"></select>
          </div>
        </div>
        <p id="qe-warning" class="qe-warning" role="status" hidden></p>
        <div class="form-actions">
          <button type="button" class="btn" data-qe-close>Cancel</button>
          <button type="submit" class="btn btn-primary" id="qe-save">Save changes</button>
        </div>
      </form>
    </div>
  </div>

  <footer class="site-foot">
    Saved in this browser only. Export a JSON backup before clearing browser data.
    Professors can <a href="availability.html">share their availability</a>.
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
