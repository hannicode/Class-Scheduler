// The demonstration term: the randomized reader document a browser gets when
// it has no saved reader document and no seed.
//
// This is reader source. site.js concatenates it into the published classic
// script, so it must not import anything (docs/adr/0001-classic-script-reader.md).
//
// Builds a fresh, conflict-free demo term. The same function runs in
// Node (for tests) and in the browser, where first visits and the Manage Data
// button call it to replace the demo with a brand-new semester.
export function generateDemoTerm(random) {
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
