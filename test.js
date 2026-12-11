// test.js - the safety net. Run with:  npm test
//
// No test framework, no dependencies: a small list of checks, a clear pass or
// fail per check, and a non-zero exit code when anything is wrong.
//
// What it protects:
//   - the data folder is complete and every section points at something real
//   - the solver places everything without breaking a hard constraint
//   - a locked class stays pinned when the rest is re-solved
//   - the forms refuse structurally broken input
//   - imports, backups and versions round-trip without losing data
//   - every page answers, so a renamed function cannot take the app down
//
// It never writes to the repo: the checks that need to save copy data/ into a
// temporary workspace and delete it afterwards.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadData, applySubjectDefaults, readSavedSchedule } from "./data.js";
import { solve, checkLocks, candidatesFor } from "./solver.js";
import { validateSection, validateRoom, validateGrid } from "./validate.js";
import { objectsToCsv, csvToObjects } from "./csv.js";
import { pagesUrl, buildPreflight } from "./publish.js";
import { timetableHtml } from "./pages.js";
import { buildSite } from "./site.js";
import { normalizeDocument, loadDocument, saveDocument, documentFromPublished, documentStats, hhmm, timeLabel } from "./reader/core.js";
import { encodeShareToken, decodeShareToken, readShareFromHash, isShareHash } from "./reader/core.js";
import { generateDemoTerm } from "./reader/demo.js";
import { buildTimetableModel } from "./reader/timetable.js";
import { parseAvailabilityCodes, applyAvailability } from "./availability.js";
import { startServer } from "./server.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(ROOT, "data");
const FIXTURE_DIR = path.join(ROOT, "test-fixtures", "sample");

// The sample fixture keeps the solver and publishing checks meaningful while
// the real data folder starts empty for a fresh install.
const data = loadData({ dataDir: FIXTURE_DIR, outDir: ROOT });

// ---------------------------------------------------------------------------
// A tiny runner
// ---------------------------------------------------------------------------

const checks = [];
function test(name, fn) {
  checks.push({ name, fn });
}

// Every placement a placement should be: no shared room, no shared instructor,
// no shared course, and no double-booking around physics.
function overlaps(a, b) {
  return a.day === b.day && a.start < b.end && b.start < a.end;
}

function conflicts(a, b) {
  if (!overlaps(a, b)) return false;
  return (
    a.room.id === b.room.id ||
    (a.section.instructor !== "" && a.section.instructor === b.section.instructor) ||
    a.section.course_id === b.section.course_id
  );
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

test("the sample fixture is complete", () => {
  assert.ok(data.sections.length > 0, "no sections");
  assert.ok(data.professorList.length > 0, "no professors");
  assert.ok(data.subjectList.length > 0, "no subjects");
  assert.ok(data.rooms.length > 0, "no rooms");
  assert.ok(data.grid.days.length > 0, "the grid has no days");
  assert.ok(data.settings.school_name !== "", "settings.csv has no school name");
});

test("the random demo generator builds complete, conflict-free terms", () => {
  const toMinutes = (text) => {
    const [hours, minutes] = String(text).split(":").map(Number);
    return hours * 60 + minutes;
  };
  const seeded = (seed) => {
    let value = (seed + 0x6d2b79f5) >>> 0;
    return () => {
      value = (value + 0x6d2b79f5) >>> 0;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const requiredCodes = ["CC101", "CC102", "ALGO1", "WEB201", "NET101", "DB201", "SE101",
    "AI301", "OS301", "IAS301", "GE101", "GE104", "PE102", "NSTP2"];

  const first = generateDemoTerm(seeded(7));
  assert.equal(first.sections.length >= 6 && first.sections.length <= 8, true,
    `expected 6-8 sections, got ${first.sections.length}`);
  assert.equal(first.professors.length >= 8 && first.professors.length <= 12, true,
    `expected 8-12 professors, got ${first.professors.length}`);
  assert.equal(first.rooms.length >= 6 && first.rooms.length <= 10, true,
    `expected 6-10 rooms, got ${first.rooms.length}`);
  assert.deepEqual([...new Set(first.sections.map((item) => item.year))].sort(), [
    "1st Year", "2nd Year", "3rd Year", "4th Year",
  ], "the demo should cover all four year levels");
  assert.equal(new Set(first.sections.map((item) => item.name)).size, first.sections.length,
    "section names should be unique");
  assert.ok(first.sections.every((item) => /^(?:CS|IT|IS|ENG|BA) [1-4][AB]$/.test(item.name)),
    "the demo should use universal department codes");
  assert.ok(first.professors.every((item) => /^(Prof\.|Engr\.|Dr\.) /.test(item.name)),
    "every professor should keep a title prefix");
  assert.ok(first.professors.every((item) => item.days.length >= 4 && item.days.length <= 6),
    "professors should be available 4-6 days");
  assert.ok(first.professors.every((item) => toMinutes(item.start) < toMinutes(item.end)),
    "professor availability should have a valid window");
  assert.ok(first.rooms.filter((item) => item.type === "LAB").length >= 2,
    "the demo needs at least two computer labs");
  assert.ok(first.rooms.filter((item) => item.type === "LECTURE").length >= 2,
    "the demo needs at least two lecture rooms");
  assert.equal(first.subjects.length >= 15, true, "the subject pool should have 15+ courses");
  assert.equal(new Set(first.subjects.map((item) => item.code)).size, first.subjects.length,
    "subject codes should be unique");
  for (const code of requiredCodes) {
    assert.ok(first.subjects.some((item) => item.code === code), `the subject pool lost ${code}`);
  }

  for (let seed = 1; seed <= 30; seed += 1) {
    const demo = generateDemoTerm(seeded(seed));
    assert.ok(demo.assignments.length > 0, `seed ${seed} generated an empty term`);
    assert.ok(demo.sections.length >= 6 && demo.sections.length <= 8,
      `seed ${seed}: sections ${demo.sections.length}`);
    assert.ok(demo.professors.length >= 8 && demo.professors.length <= 12,
      `seed ${seed}: professors ${demo.professors.length}`);
    assert.ok(demo.rooms.length >= 6 && demo.rooms.length <= 10,
      `seed ${seed}: rooms ${demo.rooms.length}`);

    const sectionById = new Map(demo.sections.map((item) => [item.id, item]));
    const professorById = new Map(demo.professors.map((item) => [item.id, item]));
    const roomById = new Map(demo.rooms.map((item) => [item.id, item]));
    const subjectById = new Map(demo.subjects.map((item) => [item.id, item]));
    const subjectCodes = new Set(demo.subjects.map((item) => item.code));
    for (const code of requiredCodes) {
      assert.ok(subjectCodes.has(code), `seed ${seed}: missing ${code}`);
    }
    for (const subject of demo.subjects) {
      assert.ok(professorById.has(subject.professor_id), `seed ${seed}: subject without a professor`);
    }

    const bySection = new Map();
    const byOffering = new Map();
    const pairedSections = new Set();
    const durations = new Set();
    for (const item of demo.assignments) {
      const section = sectionById.get(item.section_id);
      const professor = professorById.get(item.professor_id);
      const room = roomById.get(item.room_id);
      const subject = subjectById.get(item.subject_id);
      assert.ok(section && professor && room && subject, `seed ${seed}: dangling reference`);
      if (!section || !professor || !room || !subject) continue;
      assert.ok(professor.days.includes(item.day),
        `seed ${seed}: ${professor.name} is not available ${item.day}`);
      assert.ok(toMinutes(item.start) >= toMinutes(professor.start) &&
        toMinutes(item.end) <= toMinutes(professor.end),
        `seed ${seed}: ${professor.name} is booked outside availability`);
      if (item.class_type === "LAB") {
        assert.equal(room.type, "LAB", `seed ${seed}: a lab is using a lecture room`);
      } else {
        assert.equal(room.type, "LECTURE", `seed ${seed}: a lecture is using a lab`);
      }
      durations.add(toMinutes(item.end) - toMinutes(item.start));
      if (!bySection.has(item.section_id)) bySection.set(item.section_id, new Set());
      bySection.get(item.section_id).add(item.subject_id);
      const offering = `${item.section_id}:${item.subject_id}`;
      if (!byOffering.has(offering)) byOffering.set(offering, []);
      byOffering.get(offering).push(item);
    }
    for (const [offering, meetings] of byOffering) {
      if (meetings.length === 2) {
        pairedSections.add(meetings[0].section_id);
        assert.equal(toMinutes(meetings[0].end) - toMinutes(meetings[0].start), 90,
          `seed ${seed}: ${offering} paired session is not 1.5 hours`);
        assert.equal(meetings[0].start, meetings[1].start,
          `seed ${seed}: ${offering} paired session starts differ`);
        assert.equal(meetings[0].end, meetings[1].end,
          `seed ${seed}: ${offering} paired session ends differ`);
        const pairDays = [meetings[0].day, meetings[1].day];
        const validPair = (pairDays.includes("Mon") && pairDays.includes("Wed")) ||
          (pairDays.includes("Tue") && pairDays.includes("Thu")) ||
          (pairDays.includes("Fri") && pairDays.includes("Sat"));
        assert.ok(validPair, `seed ${seed}: ${offering} paired session uses ${pairDays.join("/")}`);
      } else {
        assert.equal(meetings.length, 1, `seed ${seed}: ${offering} has ${meetings.length} meetings`);
        assert.equal(toMinutes(meetings[0].end) - toMinutes(meetings[0].start), 180,
          `seed ${seed}: ${offering} single session is not 3 hours`);
      }
    }
    for (const [sectionId, subjects] of bySection) {
      assert.ok(subjects.size >= 4 && subjects.size <= 6,
        `seed ${seed}: ${sectionId} has ${subjects.size} subjects`);
      const types = [...subjects].map((id) => demo.assignments.find((item) => item.subject_id === id).class_type);
      assert.ok(types.includes("LAB"), `seed ${seed}: ${sectionId} has no lab`);
      assert.ok(types.includes("LEC"), `seed ${seed}: ${sectionId} has no lecture`);
      assert.ok(pairedSections.has(sectionId), `seed ${seed}: ${sectionId} has no paired session`);
    }
    assert.ok(bySection.size === demo.sections.length, `seed ${seed}: a section has no classes`);
    assert.ok(durations.has(180) && durations.has(90),
      `seed ${seed}: the term should mix 3-hour blocks and 1.5-hour sessions`);

    for (let i = 0; i < demo.assignments.length; i += 1) {
      for (let j = i + 1; j < demo.assignments.length; j += 1) {
        const a = demo.assignments[i];
        const b = demo.assignments[j];
        if (a.day !== b.day) continue;
        if (!(toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end))) continue;
        assert.ok(a.section_id !== b.section_id, `seed ${seed}: section clash ${a.id}/${b.id}`);
        assert.ok(a.professor_id !== b.professor_id, `seed ${seed}: professor clash ${a.id}/${b.id}`);
        assert.ok(a.room_id !== b.room_id, `seed ${seed}: room clash ${a.id}/${b.id}`);
      }
    }
  }

  const second = generateDemoTerm(seeded(99));
  assert.ok(JSON.stringify(first.sections) !== JSON.stringify(second.sections) ||
    JSON.stringify(first.assignments) !== JSON.stringify(second.assignments),
    "two runs should not produce the same demo");
});

test("a share payload round-trips through the URL hash", () => {
  const payload = {
    section: { id: "s1", name: "BSCS 1-A", year: "1st Year", program: "BSCS" },
    subjects: [{ code: "CC101", name: "Intro to Computing" }],
    professors: [],
    rooms: [],
    assignments: [{ id: "a1", subject_id: "CC101", day: "Mon", start: "08:00", end: "09:30" }],
  };
  const token = encodeShareToken(payload);
  assert.ok(token.startsWith("b64:"), "the offline share token is not plain Base64");
  assert.deepEqual(decodeShareToken(token), payload, "the share payload did not survive decoding");

  const hash = "#share=" + encodeURIComponent(token);
  assert.deepEqual(readShareFromHash(hash), payload, "the share hash was not read back");
  assert.equal(isShareHash(hash), true, "a share hash was not recognised");
  assert.equal(isShareHash("#tab=timetable"), false, "a tab hash was mistaken for a share link");
  assert.equal(readShareFromHash("#tab=timetable"), null, "a tab hash produced a payload");
  assert.equal(readShareFromHash("#share=b64:not-json"), null, "a corrupt token produced a payload");
  assert.equal(readShareFromHash("#share=" + encodeURIComponent(encodeShareToken({ assignments: [] }))), null,
    "a payload without a section was accepted");
});

test("the real data folder starts empty", () => {
  const fresh = loadData({ dataDir: DATA_DIR, outDir: ROOT });
  assert.equal(fresh.sections.length, 0, "sections.csv still has sample sections");
  assert.equal(fresh.professorList.length, 0, "professors/ still has sample professors");
  assert.equal(fresh.subjectList.length, 0, "subjects/ still has sample subjects");
  assert.equal(fresh.rooms.length, 0, "rooms.csv still has sample rooms");
  assert.ok(fresh.grid.days.length > 0, "grid.csv should still provide the teaching days");
  assert.ok(fresh.settings.school_name !== "", "settings.csv should keep the school name");
});

test("every section points at a real professor and subject", () => {
  const unknown = [];
  for (const section of data.sections) {
    if (section.instructor && !data.professors.has(section.instructor)) {
      unknown.push(`${section.section_id} -> ${section.instructor}`);
    }
    if (!data.subjects.has(section.course_id)) {
      unknown.push(`${section.section_id} -> course ${section.course_id}`);
    }
  }
  assert.deepEqual(unknown, [], `dangling references:\n  ${unknown.join("\n  ")}`);
});

test("every section fits in at least one room", () => {
  const biggest = Math.max(...data.rooms.map((room) => room.capacity));
  const tooBig = applySubjectDefaults(data.sections, data.subjects)
    .filter((section) => section.capacity_needed > biggest)
    .map((section) => `${section.section_id} needs ${section.capacity_needed}, biggest room is ${biggest}`);
  assert.deepEqual(tooBig, [], tooBig.join("\n"));
});

// ---------------------------------------------------------------------------
// Solver
// ---------------------------------------------------------------------------

let solution = null;
let effectiveSections = null;

test("the solver places every section", () => {
  effectiveSections = applySubjectDefaults(data.sections, data.subjects);
  solution = solve({
    sections: effectiveSections,
    rooms: data.rooms,
    grid: data.grid,
    professors: data.professors,
    budgetMs: 4000,
  });
  const missing = effectiveSections
    .filter((section) => !solution.some((placement) => placement.section.section_id === section.section_id))
    .map((section) => section.section_id);
  assert.deepEqual(missing, [], `not placed: ${missing.join(", ")}`);
});

test("the solution breaks no hard constraint", () => {
  assert.ok(solution, "the solver test did not run");
  const problems = [];

  for (let i = 0; i < solution.length; i += 1) {
    for (let j = i + 1; j < solution.length; j += 1) {
      if (conflicts(solution[i], solution[j])) {
        problems.push(`${solution[i].section.section_id} clashes with ${solution[j].section.section_id}`);
      }
    }
  }

  for (const placement of solution) {
    const { section, room } = placement;
    if (room.capacity < section.capacity_needed) {
      problems.push(`${section.section_id} (${section.capacity_needed}) in ${room.id} (${room.capacity})`);
    }
    if (section.allowed_days.length > 0 && !section.allowed_days.includes(placement.day)) {
      problems.push(`${section.section_id} placed on ${placement.day}, not an allowed day`);
    }
    if (placement.start < data.grid.start || placement.end > data.grid.end) {
      problems.push(`${section.section_id} outside the teaching day`);
    }

    const professor = data.professors.get(section.instructor);
    if (professor) {
      if (
        professor.availability_start &&
        professor.availability_end &&
        (placement.start < professor.availability_start || placement.end > professor.availability_end)
      ) {
        problems.push(`${section.section_id} outside ${professor.name}'s availability`);
      }
      const load = solution.filter((item) => item.section.instructor === professor.name).length;
      if (professor.max_sections && load > professor.max_sections) {
        problems.push(`${professor.name} has ${load} sections, limit ${professor.max_sections}`);
      }
    }
  }

  assert.deepEqual(problems, [], problems.slice(0, 10).join("\n"));
});

test("a locked class stays where it was pinned", () => {
  assert.ok(solution, "the solver test did not run");
  const pinned = solution[0];
  const lock = {
    section_id: pinned.section.section_id,
    room_id: pinned.room.id,
    day: pinned.day,
    start: pinned.start,
  };

  const { kept, dropped } = checkLocks({
    locked: [lock],
    sections: effectiveSections,
    rooms: data.rooms,
    grid: data.grid,
    professors: data.professors,
  });
  assert.equal(dropped.length, 0, `the lock was rejected: ${dropped[0]?.reason}`);

  const again = solve({
    sections: effectiveSections,
    rooms: data.rooms,
    grid: data.grid,
    professors: data.professors,
    budgetMs: 4000,
    locked: kept,
  });

  const row = again.find((placement) => placement.section.section_id === lock.section_id);
  assert.ok(row, "the locked section is missing from the new solution");
  assert.equal(row.room.id, lock.room_id, "the locked section changed room");
  assert.equal(row.day, lock.day, "the locked section changed day");
  assert.equal(row.start, lock.start, "the locked section changed start time");
});

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

test("a section without a course is refused", () => {
  const { errors } = validateSection(
    {
      section_id: "TEST-1",
      course_id: "",
      course_name: "",
      instructor: "",
      capacity_needed: "",
      duration_minutes: "",
      allowed_days: [],
    },
    { data, originalId: "" }
  );
  assert.ok(errors.length > 0, "a blank course id was accepted");
});

test("a duplicate section id is refused", () => {
  const existing = data.sections[0].section_id;
  const { errors } = validateSection(
    {
      section_id: existing,
      course_id: data.sections[0].course_id,
      course_name: "",
      instructor: "",
      capacity_needed: "",
      duration_minutes: "",
      allowed_days: [],
    },
    { data, originalId: "" }
  );
  assert.ok(errors.some((error) => error.includes("already exists")), errors.join("; "));
});

test("a room with no seats is refused", () => {
  const { errors } = validateRoom(
    { room_id: "TEST-ROOM", room_name: "Test", building: "", capacity: "0" },
    { data, originalId: "" }
  );
  assert.ok(errors.length > 0, "a zero-capacity room was accepted");
});

test("a grid whose slots do not divide the day is refused", () => {
  const { errors } = validateGrid({
    first_day: "Mon",
    last_day: "Sat",
    start: "07:00",
    end: "21:00",
    slot_minutes: "50",
  });
  assert.ok(errors.some((error) => error.includes("divide")), errors.join("; "));
});

// ---------------------------------------------------------------------------
// CSV round-trip
// ---------------------------------------------------------------------------

test("CSV survives commas and quotes", () => {
  const rows = [{ section_id: "S1", course_name: 'Data, "Structures"', instructor: "A, B" }];
  const back = csvToObjects(objectsToCsv(["section_id", "course_name", "instructor"], rows));
  assert.deepEqual(back, rows);
});

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

test("every page answers", async () => {
  const { server, port } = await startServer({ port: 0, openBrowser: false });
  const base = `http://127.0.0.1:${port}`;

  try {
    const pages = [
      "/timetable",
      "/generate",
      "/versions",
      "/sections",
      "/sections/new",
      "/professors",
      "/professors/new",
      "/subjects",
      "/subjects/new",
      "/rooms",
      "/rooms/new",
      "/grid",
      "/help",
      "/schedules",
      "/web/app.css",
    ];

    for (const page of pages) {
      const response = await fetch(base + page);
      assert.equal(response.status, 200, `${page} answered ${response.status}`);
      const body = await response.text();
      assert.ok(body.length > 100, `${page} returned almost nothing`);
    }

    const missing = await fetch(`${base}/no-such-page`);
    assert.equal(missing.status, 404, "an unknown address did not 404");

    // Generate a preview in memory, then look at it. Nothing is saved.
    const generated = await fetch(`${base}/generate`, { method: "POST", redirect: "manual" });
    assert.equal(generated.status, 303, "generate did not redirect to the preview");

    const preview = await fetch(`${base}/preview`);
    assert.equal(preview.status, 200, "the preview did not render");
    const html = await preview.text();
    assert.ok(html.includes("placed"), "the preview has no counts");
    assert.ok(!html.includes("Every remaining slot clashes"), "the demo data left sections unplaced");

    await fetch(`${base}/discard`, { method: "POST", redirect: "manual" });
    const afterDiscard = await fetch(`${base}/preview`, { redirect: "manual" });
    assert.equal(afterDiscard.status, 303, "the preview survived a discard");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

async function makeTempWorkspace() {
  const os = await import("node:os");
  const fs = await import("node:fs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "class-scheduler-test-"));
  fs.cpSync(FIXTURE_DIR, dir, { recursive: true });
  return dir;
}

test("an import shows what it would change without writing", async () => {
  const fs = await import("node:fs");
  const { prepareImport } = await import("./import.js");
  const dir = await makeTempWorkspace();

  try {
    const scratch = loadData({ dataDir: dir, outDir: dir });
    const csv = [
      "section_id,course_id,instructor",
      "CS101-L1,CS101,Dr. New Teacher",
      "CS101-L9,CS101,Dr. Amara Okafor",
    ].join("\n");

    const prepared = prepareImport("sections", csv, scratch);

    assert.deepEqual(prepared.errors, [], prepared.errors.join("; "));
    assert.equal(prepared.diff.added.length, 1, "expected one new section");
    assert.equal(prepared.diff.changed.length, 1, "expected one changed section");
    assert.equal(prepared.diff.unchanged.length, 0);
    assert.equal(prepared.diff.missing.length, scratch.sections.length - 1);

    // Nothing may be written during preparation.
    const onDisk = loadData({ dataDir: dir, outDir: dir });
    assert.equal(onDisk.sections.length, scratch.sections.length, "prepare wrote to disk");
    assert.equal(
      onDisk.sections.find((section) => section.section_id === "CS101-L1").instructor,
      "Dr. Amara Okafor",
      "prepare changed a section on disk"
    );

    const { applyImport } = await import("./import.js");
    applyImport("sections", prepared, "merge", scratch);

    const after = loadData({ dataDir: dir, outDir: dir });
    assert.equal(after.sections.length, scratch.sections.length + 1, "merge did not add the row");
    assert.equal(
      after.sections.find((section) => section.section_id === "CS101-L1").instructor,
      "Dr. New Teacher",
      "merge did not update the row"
    );

    // A partial import must leave every other file alone.
    assert.equal(after.professorList.length, scratch.professorList.length, "merge touched professors");
    assert.equal(fs.readdirSync(path.join(dir, "professors")).length, scratch.professorList.length);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("an import that would break a file is refused", async () => {
  const fs = await import("node:fs");
  const { prepareImport } = await import("./import.js");
  const dir = await makeTempWorkspace();

  try {
    const scratch = loadData({ dataDir: dir, outDir: dir });

    const noCourse = prepareImport("sections", "section_id,course_id\nNEW-1,", scratch);
    assert.ok(noCourse.errors.length > 0, "a new section without a course was accepted");

    const duplicate = prepareImport("sections", "section_id,course_id\nNEW-1,CS101\nNEW-1,CS101", scratch);
    assert.ok(
      duplicate.errors.some((error) => error.includes("appears twice")),
      duplicate.errors.join("; ")
    );

    // Still untouched.
    assert.equal(loadData({ dataDir: dir, outDir: dir }).sections.length, scratch.sections.length);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("one-click backup restores exactly what it captured", async () => {
  const fs = await import("node:fs");
  const { createBundle, bundleToJson, parseBundle, summariseRestore, applyRestore } = await import("./backup.js");
  const dir = await makeTempWorkspace();

  try {
    const bundle = createBundle(dir);
    const parsed = parseBundle(bundleToJson(bundle));
    assert.deepEqual(parsed.errors, undefined, "a fresh backup failed to parse");

    const same = summariseRestore(parsed.bundle, dir);
    assert.equal(same.changed.length + same.added.length + same.removed.length, 0, "a fresh backup showed changes");

    // Change a file and add a stray one.
    const sectionsFile = path.join(dir, "sections.csv");
    const original = fs.readFileSync(sectionsFile, "utf8");
    fs.writeFileSync(sectionsFile, `${original}JUNK-1,CS101,Junk,Dr. Amara Okafor,,,`);
    fs.writeFileSync(path.join(dir, "professors", "P999.csv"), "professor_id,name\nP999,Stray\n");

    const dirty = summariseRestore(parsed.bundle, dir);
    assert.deepEqual(dirty.changed, ["sections.csv"]);
    assert.deepEqual(dirty.removed, ["professors/P999.csv"]);

    applyRestore(parsed.bundle, dir);
    assert.equal(fs.readFileSync(sectionsFile, "utf8"), original, "restore did not put the file back");
    assert.equal(fs.existsSync(path.join(dir, "professors", "P999.csv")), false, "restore left a stray file");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a backup cannot write outside the data folder", async () => {
  const { parseBundle } = await import("./backup.js");
  const parsed = parseBundle(
    JSON.stringify({
      format: "class-scheduler-backup",
      files: { "../escape.csv": "x", "sections.csv": "a", "grid.csv": "b", "rooms.csv": "c" },
    })
  );
  assert.ok(parsed.errors?.length > 0, "a path outside the data folder was accepted");
});

test("a version round-trips through the index", async () => {
  const fs = await import("node:fs");
  const { saveVersion, readVersions, readVersion, setCurrentVersion, deleteVersion } = await import("./data.js");
  const dir = await makeTempWorkspace();

  try {
    const scratch = loadData({ dataDir: dir, outDir: dir });
    const placements = [
      {
        section_id: "TEST-1",
        course_id: "CS101",
        course_name: "Intro",
        instructor: "Dr. Amara Okafor",
        room_id: "R101",
        room_name: "Room 101",
        day: "Mon",
        start: 420,
        end: 510,
      },
    ];

    const before = readVersions(scratch).length;
    const version = saveVersion(scratch, { name: "Checkpoint / one", placements, unplaced: 2 });
    assert.equal(version.file, "checkpoint-one.csv", "the file name was not made safe");
    assert.equal(readVersions(scratch).length, before + 1, "the index did not gain the version");

    const back = readVersion(scratch, version);
    assert.equal(back.placements.length, 1, "the snapshot lost its row");
    assert.equal(back.placements[0].section_id, "TEST-1");
    assert.equal(back.placements[0].start, 420, "the snapshot lost its start time");

    setCurrentVersion(scratch, version.file);
    assert.equal(
      readVersions(scratch).find((row) => row.file === version.file)?.current,
      true,
      "the current flag was not set"
    );

    deleteVersion(scratch, version.file);
    assert.equal(readVersions(scratch).length, before, "the index kept a deleted version");
    assert.equal(fs.existsSync(path.join(dir, "schedules", version.file)), false, "the file was left behind");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------

test("a professor's available days are a hard constraint", () => {
  const professor = data.professorList.find((item) => item.availability_days.length === 0);
  assert.ok(professor, "no professor without availability days to test with");

  const limited = { ...professor, availability_days: ["Mon"], availability_start: 0, availability_end: 0 };
  const section = {
    section_id: "AVAIL-1",
    course_id: "CS101",
    course_name: "Test",
    instructor: professor.name,
    capacity_needed: 0,
    duration_minutes: 60,
    allowed_days: ["Tue"],
  };

  const blocked = candidatesFor(section, data.grid, data.rooms, new Map([[professor.name, limited]]));
  assert.equal(blocked.length, 0, "a class was placed on a day the professor cannot teach");

  const allowed = candidatesFor(
    { ...section, allowed_days: ["Mon"] },
    data.grid,
    data.rooms,
    new Map([[professor.name, limited]])
  );
  assert.ok(allowed.length > 0, "a class was not placed on an available day");
});

test("availability codes parse, refuse bad lines and save", async () => {
  const fs = await import("node:fs");
  const dir = await makeTempWorkspace();

  try {
    const scratch = loadData({ dataDir: dir, outDir: dir });
    const before = scratch.professorList.find((professor) => professor.id === "P101");

    const parsed = parseAvailabilityCodes(
      [
        "P101|Mon,Wed|09:00|17:00",
        "P999|Mon|09:00|17:00",
        "P102|Funday|09:00|17:00",
        "P103|Mon|18:00|09:00",
      ].join("\n"),
      scratch
    );

    assert.equal(parsed.updates.length, 1, "the valid code was not accepted");
    assert.equal(parsed.errors.length, 3, "the invalid codes were not all reported");

    applyAvailability(parsed.updates);
    const after = loadData({ dataDir: dir, outDir: dir }).professorList.find(
      (professor) => professor.id === "P101"
    );

    assert.deepEqual(after.availability_days, ["Mon", "Wed"], "the days were not saved");
    assert.equal(after.availability_start, 540, "the start time was not saved");
    assert.equal(after.availability_end, 1020, "the end time was not saved");
    assert.deepEqual(after.preferred_days, before.preferred_days, "preferred days changed");
    assert.equal(after.max_sections, before.max_sections, "max sections changed");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Publishing
// ---------------------------------------------------------------------------

test("the Pages address is derived from a GitHub remote", () => {
  assert.equal(
    pagesUrl("https://github.com/hannicode/Test.git"),
    "https://hannicode.github.io/Test/"
  );
  assert.equal(
    pagesUrl("git@github.com:someone/scheduler.git"),
    "https://someone.github.io/scheduler/"
  );
  assert.equal(pagesUrl("https://gitlab.com/a/b.git"), "", "a non-GitHub remote got a Pages URL");
});

test("the reader source stays free of the browser environment", () => {
  const dir = path.join(ROOT, "reader");
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".js"));
  assert.ok(files.includes("demo.js"), "the demonstration term module is missing");
  for (const name of files) {
    const source = fs.readFileSync(path.join(dir, name), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    for (const global of ["document", "window", "localStorage"]) {
      assert.ok(!new RegExp(`\\b${global}\\b`).test(source),
        `reader/${name} reaches for ${global}; only the boot adapter may`);
    }
  }
});

test("the reader site ships the setup tab and random demo generator", () => {
  const site = buildSite({
    data,
    generatedAt: new Date("2026-09-01T10:00:00Z"),
  });

  assert.deepEqual(Object.keys(site).sort(), [
    "assets/site.css",
    "assets/site.js",
    "availability.html",
    "index.html",
    "schedule.html",
  ]);
  const index = site["index.html"];
  const js = site["assets/site.js"];
  assert.ok(index.includes(data.settings.school_name), "the site lost the school name");
  assert.ok(index.includes(data.settings.term_label), "the site lost the term");
  assert.ok(!index.includes("Systems Plus College Foundation") &&
    !js.includes("Systems Plus College Foundation"),
    "a school-specific name is still hardcoded");
  assert.ok(index.includes("By professor"), "the site has no professor view");
  assert.ok(index.includes("By room"), "the site has no room view");
  assert.ok(index.includes('id="class-search"'), "the site has no search box");
  assert.ok(index.includes('id="mine-grid"'), "the site has no personal timetable");
  assert.ok(index.includes('id="manage-data"'), "the site has no Manage Data view");
  assert.ok(index.includes('id="section-form"'), "there is no section form");
  assert.ok(index.includes('id="section-manager-list"'), "there is no section list");
  assert.ok(index.includes('id="professor-form"'), "there is no professor form");
  assert.ok(index.includes('id="subject-form"'), "there is no subject form");
  assert.ok(index.includes('id="room-form"'), "there is no room form");
  assert.ok(index.includes('id="assignment-form"'), "there is no class assignment form");
  assert.ok(index.includes('id="assignment-section"'), "the class form cannot choose a section");
  assert.ok(index.includes('id="assignment-type"'), "the class form cannot choose LEC or LAB");
  assert.ok(index.includes('id="assignment-category"'), "the class form cannot choose MAJOR or MINOR");
  assert.ok(!/id="assignment-professor"[^>]*required/.test(index), "a professor is still required");
  assert.ok(index.includes("FACULTY TBD"), "the class form cannot leave the professor TBD");
  assert.ok(index.includes('id="export-data"'), "there is no JSON export");
  assert.ok(index.includes('id="import-data"'), "there is no JSON import");
  assert.ok(index.includes('id="generate-demo-data"'), "there is no demo generator button");
  assert.ok(index.includes("Generate Random Demo Data"), "the demo button has no label");
  assert.ok(index.includes('id="reset-data"'), "there is no reset button");
  assert.ok(js.includes("function generateDemoTerm(random)"), "the demo generator is not in the shared script");
  assert.ok(!/^[ \t]*(?:import|export)[ \t]/m.test(js), "the reader bundle leaked module syntax");
  assert.ok(js.includes("demo: generateDemoTerm"), "a first visit does not generate a demo");
  assert.ok(js.includes("function restoreDemoData"), "the demo button has no handler");
  for (const text of ["CC101", "ALGO1", "WEB201", "NET101", "DB201", "AI301", "IAS301",
    "GE101", "GE104", "PE102", "NSTP2", "CLAB 1", "RM 401", "Michael", "Camille", "Rafael", "Clarissa"]) {
    assert.ok(js.includes(text), `the demo generator is missing ${text}`);
  }
  assert.ok(!/window\.SCHEDULE\s*=/.test(index), "the reader site still embeds static class data");
  assert.ok(!index.includes("MATH201"), "sample course data leaked into the page");
  assert.ok(!index.includes("CS202"), "sample course data leaked into the page");
  assert.ok(!index.includes("Dr. Amara Okafor"), "sample professor data leaked into the page");
  assert.ok(js.includes("class-scheduler-data-v1"), "the site has no storage key");
  assert.ok(js.includes("localStorage.setItem"), "the site does not save to localStorage");
  assert.ok(js.includes("localStorage.getItem"), "the site does not read from localStorage");
  assert.ok(js.includes("Conflict:"), "the site has no conflict warning");
  assert.ok(js.includes("availability"), "the site does not check availability");
  assert.equal(site["schedule.html"], index, "the old link is not the same page");
  assert.ok(site["assets/site.css"].includes(".timetable"), "the site CSS is missing the grid");
  assert.ok(site["assets/site.css"].includes(".list-card.is-scroll-start"), "wide tables have no scroll-edge cue");
  assert.ok(js.includes("function syncScrollHints"), "the table scroll cue is never initialised");
  assert.ok(js.includes("BEGIN:VCALENDAR"), "the site script cannot make a calendar");
  assert.ok(site["availability.html"].includes("Tell us when you can teach"), "the availability page is missing");
  assert.ok(site["availability.html"].includes("window.PROFESSORS"), "the availability page has no professor list");
  assert.ok(site["availability.html"].includes('id="availability-empty"'), "the availability page has no empty state");
  assert.ok(js.includes("normalizeDocument(JSON.parse(raw)).professors"), "the availability page ignores browser professors");
});

test("the committed reader site matches its source", () => {
  const saved = readSavedSchedule(ROOT);
  assert.ok(saved, "schedule.csv is missing, so there is nothing to publish");
  const site = buildSite({
    data,
    placements: saved.placements,
    generatedAt: new Date("2026-09-01T10:00:00Z"),
  });

  for (const name of ["assets/site.css", "assets/site.js"]) {
    const committed = fs.readFileSync(path.join(ROOT, name), "utf8");
    assert.equal(committed, site[name], `${name} is stale; run npm run build:site`);
  }

  const index = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const schedule = fs.readFileSync(path.join(ROOT, "schedule.html"), "utf8");
  assert.equal(schedule, index, "schedule.html drifted from index.html; run npm run build:site");

  const built = site["index.html"];
  const version = /assets\/site\.js\?v=([0-9a-f]{10})/.exec(built)?.[1];
  assert.ok(version, "a fresh build has no asset version");
  assert.ok(index.includes(`assets/site.js?v=${version}`),
    "index.html points at a stale script; run npm run build:site");
  assert.ok(index.includes(`assets/site.css?v=${version}`),
    "index.html points at a stale stylesheet; run npm run build:site");

  const seed = (html) => /window\.SCHEDULER_SEED = (.*?);<\/script>/.exec(html)?.[1] ?? "";
  assert.equal(seed(index), seed(built), "the embedded seed drifted from schedule.csv; run npm run build:site");
});

test("the reader document prefers saved data, then the seed, then a demo", () => {
  const memory = (text) => ({
    text: text,
    get() { return this.text; },
    set(value) { this.text = value; return true; },
  });
  const saved = memory(JSON.stringify({ professors: [{ id: "p-saved", name: "Saved Professor" }] }));
  assert.equal(loadDocument({
    storage: saved,
    seed: { professors: [{ id: "p-seed", name: "Seed Professor" }] },
    demo: () => ({ professors: [{ id: "p-demo", name: "Demo Professor" }] }),
  }).professors[0].name, "Saved Professor", "saved data did not win");

  assert.equal(loadDocument({
    storage: memory(null),
    seed: { professors: [{ id: "p-seed", name: "Seed Professor" }] },
    demo: () => ({ professors: [{ id: "p-demo", name: "Demo Professor" }] }),
  }).professors[0].name, "Seed Professor", "the seed did not beat the demo");

  assert.equal(loadDocument({
    storage: memory(null),
    demo: () => ({ professors: [{ id: "p-demo", name: "Demo Professor" }] }),
  }).professors[0].name, "Demo Professor", "the demo term was not generated");

  assert.equal(loadDocument({
    storage: memory("not json"),
    seed: { professors: [{ id: "p-seed", name: "Seed Professor" }] },
  }).professors.length, 0, "a corrupt save did not fall back to an empty document");

  const document = {
    version: 2,
    professors: [{ id: "p1", name: "Ada", days: ["Mon"], start: "08:00", end: "17:00" }],
    sections: [],
    subjects: [],
    rooms: [],
    assignments: [],
  };
  const store = memory(null);
  assert.equal(saveDocument(store, document), true, "a document was not saved");
  assert.deepEqual(JSON.parse(store.text), document, "the saved document changed shape");
  assert.equal(saveDocument(null, document), false, "a missing storage adapter reported success");
});

test("a published schedule becomes a reader document at the seam", () => {
  const placement = {
    section_id: "SEED-1",
    course_id: "CS101",
    course_name: "Introduction to Computing",
    instructor: "Dr. Ada Reyes",
    room_id: "R101",
    room_name: "Room 101",
    day: "Mon",
    start: 540,
    end: 630,
  };
  const document = documentFromPublished(data, [placement]);
  assert.ok(document, "a published placement produced no document");
  assert.equal(document.sections[0].name, "SEED-1", "the section name was lost");
  assert.equal(document.professors[0].name, "Dr. Ada Reyes", "the professor was lost");
  assert.equal(document.assignments[0].start, "09:00", "the class start did not become a readable time");
  assert.equal(document.assignments[0].end, "10:30", "the class end did not become a readable time");
  assert.equal(documentFromPublished(data, []), null, "an empty schedule still produced a document");
});

test("the reader computes workload from the document", () => {
  const assignments = [
    { day: "Mon", start: "08:00", end: "10:00", class_type: "LEC" },
    { day: "Mon", start: "10:00", end: "11:00", class_type: "LAB" },
    { day: "Tue", start: "09:00", end: "10:00", class_type: "LEC" },
    { day: "Wed", start: "11:00", end: "10:00", class_type: "LEC" },
  ];
  const stats = documentStats(assignments);
  assert.equal(stats.classes, 4, "the class count is wrong");
  assert.equal(stats.totalMinutes, 240, "the weekly minutes are wrong");
  assert.ok(Math.abs(stats.units - (10 / 3)) < 0.0001, `the units are wrong: ${stats.units}`);
  assert.equal(stats.busiestDay, "Mon", "the busiest day is wrong");
  assert.equal(stats.busiestMinutes, 180, "the busiest day's minutes are wrong");
  assert.equal(documentStats([]).busiestDay, "", "an empty document reported a busiest day");

  assert.equal(hhmm(510), "08:30", "hhmm lost its time format");
  assert.equal(timeLabel(510), "08:30 AM", "the time label lost its suffix");
  assert.equal(timeLabel(13 * 60 + 5), "01:05 PM", "the time label did not wrap the hour");
});

test("one timetable model computes slots, columns, blocks and bands", () => {
  const grid = buildTimetableModel({
    days: ["Mon", "Tue"],
    start: 7 * 60,
    end: 9 * 60,
    slot_minutes: 30,
    items: [
      { day: "Mon", start: 9 * 60, end: 10 * 60, id: "late" },
      { day: "Mon", start: 7 * 60 + 30, end: 8 * 60, id: "early" },
      { day: "Wed", start: 8 * 60, end: 9 * 60, id: "off-grid" },
      { day: "Tue", start: 9 * 60, end: 9 * 60, id: "empty" },
    ],
    bands: [{ day: "Mon", start: 8 * 60, end: 8 * 60 + 30, kind: "preferred" }],
  });
  assert.equal(grid.slots, 4, "the slot count is wrong");
  assert.deepEqual(grid.ticks.map((tick) => tick.minutes), [420, 450, 480, 510], "the ticks are wrong");
  assert.deepEqual(grid.ticks.map((tick) => tick.topPx), [0, 30, 60, 90], "the pixel offsets are wrong");
  assert.deepEqual(grid.ticks.map((tick) => tick.hour), [true, false, true, false], "the hour marks are wrong");
  assert.equal(grid.days.length, 2, "the model lost a day");
  assert.equal(grid.columns.length, 2, "the model lost a column");
  assert.deepEqual(grid.columns[0].blocks.map((block) => block.item.id), ["early", "late"],
    "the column blocks are not ordered by start");
  assert.equal(grid.columns[1].blocks.length, 0, "an invalid item was kept");
  assert.equal(grid.blocks.length, 2, "an item outside the days was kept");
  const late = grid.blocks.find((block) => block.item.id === "late");
  assert.equal(late.gridFrom, 6, "the block start did not land on its row");
  assert.equal(late.gridTo, 8, "the block end did not land on its row");
  assert.equal(late.topPx, 120, "the block start did not become a pixel offset");
  assert.equal(late.heightPx, 60, "the block height is wrong");
  assert.equal(grid.bands.length, 1, "the band was dropped");
  assert.equal(grid.bands[0].gridFrom, 4, "the band start did not land on its row");
  assert.equal(grid.bands[0].gridTo, 5, "the band end did not land on its row");

  const reader = buildTimetableModel({
    days: ["Mon"],
    start: 7 * 60,
    end: 21 * 60,
    slot_minutes: 30,
    clamp: [7 * 60, 21 * 60],
    pixel_origin: 7 * 60,
    items: [
      { day: "Mon", start: "06:00", end: "07:30" },
      { day: "Mon", start: "20:00", end: "22:00" },
    ],
  });
  assert.equal(reader.ticks.length, 28, "the reader grid is not 28 half-hours");
  assert.equal(reader.blocks[0].start, 420, "the early block was not clamped");
  assert.equal(reader.blocks[0].end, 450, "the early block lost its end");
  assert.equal(reader.blocks[0].rawStart, 360, "the label lost the original start");
  assert.equal(reader.blocks[1].end, 1260, "the late block was not clamped");
  assert.equal(reader.blocks[1].rawEnd, 1320, "the label lost the original end");
  assert.equal(reader.blocks[1].topPx, 780, "the clamped block is not measured in reader pixels");
  assert.equal(reader.blocks[1].heightPx, 60, "the clamped block height is wrong");
});

test("the admin timetable adapter renders the model as CSS grid cells", () => {
  const grid = { days: ["Mon", "Tue"], start: 7 * 60, end: 9 * 60, slot_minutes: 30 };
  const placements = [
    {
      section_id: "S1", course_id: "CS101", course_name: "Intro", instructor: "Ada",
      room_id: "R1", room_name: "Room 1", day: "Mon", start: 9 * 60, end: 10 * 60,
    },
  ];
  const html = timetableHtml(grid, placements, {
    bands: [{ day: "Mon", start: 8 * 60, end: 8 * 60 + 30, kind: "availability" }],
    lockable: () => ({ locked: false, next: "/timetable" }),
  });
  assert.ok(html.includes("grid-template-rows:44px repeat(4, 44px)"),
    "the grid rows did not come from the model");
  assert.ok(html.includes('<div class="cell day" style="grid-column:2; grid-row:1;">Mon</div>'),
    "the day header is wrong");
  assert.ok(html.includes('<div class="band band-availability" style="grid-column:2; grid-row:4 / 5;"></div>'),
    "the band is not on its model rows");
  assert.ok(html.includes('<div class="unit" style="grid-column:2; grid-row:6 / 8;">'),
    "the block is not on its model rows");
  assert.ok(html.includes('<button class="block block-button"'),
    "the lock button is missing");
});

test("a published schedule seeds only a browser with no saved data", () => {
  const placement = {
    section_id: "SEED-1",
    course_id: "CS101",
    course_name: "Introduction to Computing",
    instructor: "Dr. Ada Reyes",
    room_id: "R101",
    room_name: "Room 101",
    day: "Mon",
    start: 540,
    end: 630,
  };
  const site = buildSite({
    data,
    placements: [placement],
    generatedAt: new Date("2026-09-01T10:00:00Z"),
  });
  const index = site["index.html"];
  const js = site["assets/site.js"];
  const match = /window\.SCHEDULER_SEED = (.*?);<\/script>/.exec(index);
  assert.ok(match, "a published schedule is not offered as a starting point");
  const seed = JSON.parse(match[1]);
  assert.equal(seed.version, 2, "the seed uses an old data version");
  assert.equal(seed.sections.length, 1, "the seed lost its section");
  assert.equal(seed.sections[0].name, "SEED-1", "the seed section kept the wrong name");
  assert.equal(seed.sections[0].year, "1st Year", "the seed section did not read its year");
  assert.equal(seed.professors.length, 1, "the seed lost its professor");
  assert.equal(seed.subjects.length, 1, "the seed lost its subject");
  assert.equal(seed.rooms.length, 1, "the seed lost its room");
  assert.equal(seed.assignments.length, 1, "the seed lost its class");
  assert.equal(seed.assignments[0].section_id, seed.sections[0].id, "the seed class is not in the seed section");
  assert.equal(seed.assignments[0].class_type, "LEC", "the seed class lost its type");
  assert.equal(seed.assignments[0].category, "MAJOR", "the seed class lost its category");
  assert.equal(seed.assignments[0].day, "Mon", "the seed lost the class day");
  assert.equal(seed.assignments[0].start, "09:00", "the seed lost the class start");
  assert.equal(seed.assignments[0].end, "10:30", "the seed lost the class end");
  assert.ok(js.includes("window.SCHEDULER_SEED"), "the reader never reads the published seed");
  assert.ok(js.includes("localStorage.setItem(STORAGE_KEY"), "the first visit is not saved to localStorage");

  const emptySite = buildSite({ data, generatedAt: new Date("2026-09-01T10:00:00Z") });
  assert.ok(!emptySite["index.html"].includes("window.SCHEDULER_SEED"), "an empty install still ships a seed");

  const tbdSite = buildSite({
    data,
    placements: [{ ...placement, instructor: "" }],
    generatedAt: new Date("2026-09-01T10:00:00Z"),
  });
  const tbdSeed = JSON.parse(/window\.SCHEDULER_SEED = (.*?);<\/script>/.exec(tbdSite["index.html"])[1]);
  assert.equal(tbdSeed.professors.length, 0, "an empty instructor still creates a professor");
  assert.equal(tbdSeed.assignments[0].professor_id, "", "an empty instructor did not become FACULTY TBD");
});

test("the timetable is a searchable split view grouped by year", () => {
  const site = buildSite({ data, generatedAt: new Date("2026-09-01T10:00:00Z") });
  const index = site["index.html"];
  const css = site["assets/site.css"];
  const js = site["assets/site.js"];

  for (const id of ["timetable-view", "section-sidebar", "section-rail", "section-picker", "section-picker-search"]) {
    assert.ok(index.includes(`id="${id}"`), `the split timetable is missing ${id}`);
  }
  assert.ok(index.includes('placeholder="Search section, e.g. CCIS 2A..."'), "the section search hint is missing");
  assert.ok(!/<section[^>]*id="timetable"[^>]*>\s*<h2>Timetable<\/h2>/.test(index), "the timetable still has a plain heading");

  assert.ok(css.includes("transition: width .3s cubic-bezier(.22, 1, .36, 1), box-shadow .3s ease"),
    "the sidebar does not glide open with the Apple spring");
  assert.ok(css.includes(".section-sidebar:focus-within"), "the sidebar does not stay open while focused");
  assert.ok(css.includes(".section-card.is-active"), "the active section has no highlight");
  assert.ok(css.includes(".section-card[hidden]"), "a filtered-out section would still show");
  assert.ok(css.includes(".year-heading"), "the year group headings have no style");
  assert.ok(css.includes(".schedule-days-head"), "the day header row has no style");
  assert.ok(css.includes(".schedule-times"), "the time gutters have no style");
  assert.ok(css.includes(".class-block"), "the class blocks have no style");
  for (const role of ["lec", "lab", "major", "minor"]) {
    assert.ok(css.includes(`.role-badge.${role}`), `the ${role.toUpperCase()} badge has no style`);
  }
  assert.ok(/@media \(max-width: 860px\)[\s\S]*\.section-split \{ flex-direction: column; \}/.test(css),
    "the split view does not stack on a narrow screen");

  for (const text of ["function renderSectionPicker", "function renderTimetable", "function clockLabel", "function classBlock"]) {
    assert.ok(js.includes(text), `the reader script is missing ${text}`);
  }
  assert.ok(js.includes("class-scheduler-section-v1"), "the active section is not remembered");
  assert.ok(js.includes("sec-unassigned"), "old classes have no migration section");
  assert.ok(js.includes("minute += slotMinutes"), "the model does not step by the slot size");
  assert.ok(js.includes("minute < end"), "the model does not stop at the grid end");
  assert.ok(js.includes("start: 7 * 60"), "the grid does not start at 7 AM");
  assert.ok(js.includes("end: 21 * 60"), "the grid does not end at 9 PM");
  for (const field of ["section_id", "class_type", "category", "professor_id"]) {
    assert.ok(js.includes(field), `the class model is missing ${field}`);
  }
  assert.ok(js.includes("FACULTY TBD"), "the reader cannot show an unassigned professor");
});

test("the layout fills the screen and shares one card system", () => {
  const site = buildSite({ data, generatedAt: new Date("2026-09-01T10:00:00Z") });
  const index = site["index.html"];
  const css = site["assets/site.css"];
  const js = site["assets/site.js"];

  assert.ok(/\.wrap \{[^}]*width: 100%/.test(css) && /\.wrap \{[^}]*padding: 20px 20px/.test(css),
    "the page wrapper does not stretch to the full width");
  assert.ok(!/\.wrap \{[^}]*max-width:\s*(?:1200|1280)px/.test(css), "the page wrapper still has a max width");
  assert.ok(/\.wrap,[\s\S]*?max-width: none !important/.test(css),
    "the timetable shell has no forced full-bleed rules");
  assert.ok(/\.section-split \{[\s\S]*?width: 100% !important/.test(css),
    "the sidebar and schedule flex row does not stretch");
  assert.ok(/\.section-main \{[\s\S]*?flex: 1 1 auto !important/.test(css),
    "the schedule column cannot fill the remaining width");
  assert.ok(/href="assets\/site\.css\?v=[a-f0-9]{10}"/.test(index), "asset URLs are not cache-busted");
  assert.ok(css.includes("--slot-size: 30px"), "the timetable rows are not a fixed 30px slot");
  assert.ok(/\.schedule-day \{[\s\S]*?height: calc\(var\(--slot-size\) \* 28\)/.test(css),
    "the full day is not drawn with exact 30px rows");
  assert.ok(/\.schedule-body \{[\s\S]*?grid-template-columns: 80px minmax\(0, 1fr\) 80px/.test(css),
    "the timetable gutters are not compact and fixed");
  assert.ok(/\.schedule-days \{[\s\S]*?repeat\(6, minmax\(0, 1fr\)\) !important/.test(css),
    "the six day columns do not stretch evenly");
  assert.ok(css.includes(".manage-tabs") && css.includes(".manage-tab.is-active"),
    "the Manage Data sub-tabs have no style");
  assert.ok(index.includes('class="manage-tabs"') && index.includes('data-subtab="classes"'),
    "Manage Data has no sub-tab bar");
  for (const key of ["sections", "professors", "subjects", "rooms", "classes"]) {
    assert.ok(index.includes(`data-count="${key}"`), `the ${key} live counter is missing`);
  }
  assert.ok(/data-panel="professors"[^>]*hidden/.test(index), "an inactive sub-tab is still visible");
  assert.ok(index.includes('<div class="card manage-card">'), "each sub-tab has no elevated card");
  assert.ok(index.includes('id="manage-modal"') && index.includes("data-modal-close"),
    "the add/edit modal is missing");
  assert.ok(css.includes("backdrop-filter: blur(20px) saturate(180%)"), "the modal backdrop is not blurred");
  assert.ok(index.includes('data-add="section"') && index.includes('data-csv="sections"'),
    "the panel action bar is incomplete");
  assert.ok(index.includes('data-tip="CSV columns: Name, Program, Year, Term"'),
    "the CSV import helper is missing");
  assert.ok(index.includes('id="section-filter"'), "the data table has no live search");
  assert.ok(/id="section-form"[^>]*hidden/.test(index), "the add form is still visible on the page");
  assert.ok(js.includes("function importCsv") && js.includes("function parseCsvText"),
    "bulk CSV import is not implemented");
  assert.ok(js.includes("dayPills(") && css.includes(".day-pill"),
    "professor days are not pill badges");
  assert.ok(/\.manage-table td \{[\s\S]*?padding: 14px 16px/.test(css),
    "the data table rows do not have generous padding");
  assert.ok(/\.manage-table tbody tr:hover td/.test(css), "the data table rows have no hover highlight");
  assert.ok(css.includes(".row-action.is-danger:hover"), "the row actions are not low-profile");
  assert.ok(css.includes(".card {") && css.includes("box-shadow: var(--shadow-sm)"), "plain cards are not elevated");
  assert.ok(css.includes(".list-card"), "the class list has no card wrapper");
  assert.ok(js.includes("function renderGroups") && js.includes('data-group="') && js.includes("group-select"),
    "the professor and room views have no selector");
  assert.ok(js.includes("buildSectionGrid(list)"), "the professor and room views do not share the timetable grid");
});

test("class blocks land on their exact time lines with a gentle stagger", () => {
  const site = buildSite({ data, generatedAt: new Date("2026-09-01T10:00:00Z") });
  const css = site["assets/site.css"];
  const js = site["assets/site.js"];

  // One pixel per minute: 30px rows, no vertical margins, exact top/height in px.
  assert.ok(css.includes("--slot-size: 30px"), "the half-hour slot is not exactly 30px");
  assert.ok(/\.schedule-day \{[\s\S]*?box-sizing: border-box;[\s\S]*?height: calc\(var\(--slot-size\) \* 28\)/.test(css),
    "the day column has no fixed 28-slot height");
  assert.ok(/\.schedule-time \{[\s\S]*?height: var\(--slot-size\);[\s\S]*?min-height: var\(--slot-size\);[\s\S]*?max-height: var\(--slot-size\);/.test(css),
    "a half-hour row is not pinned to the slot height");
  assert.ok(/\.class-block \{[\s\S]*?margin-top: 0;[\s\S]*?margin-bottom: 0;/.test(css),
    "class blocks keep a vertical margin and drift off their lines");
  assert.ok(js.includes("function buildTimetableModel("),
    "the timetable geometry is not computed in one shared model");
  assert.ok(/style="--enter-delay:' \+/.test(js) &&
    /block\.topPx/.test(js) && /block\.heightPx/.test(js),
    "the class block does not use the model's 1px-per-minute geometry");
  assert.ok(/top:' \+ tick\.topPx \+ 'px/.test(js),
    "the grid lines are not measured in the same pixels as the class blocks");
  assert.ok(/\(Math\.max\(0, index \|\| 0\) \* 25\)/.test(js), "class cards do not stagger by 25ms");
});

test("the auto-generate wizard builds conflict-free drafts", () => {
  const site = buildSite({ data, generatedAt: new Date("2026-09-01T10:00:00Z") });
  const index = site["index.html"];
  const css = site["assets/site.css"];
  const js = site["assets/site.js"];

  assert.ok(index.includes('href="#auto-generate" data-view="auto-generate"'),
    "Auto-Generate is not in the navigation");
  assert.ok(index.includes('<section class="page-section" id="auto-generate">'),
    "the Auto-Generate view is missing");
  for (const step of ["1", "2", "3"]) {
    assert.ok(index.includes(`data-wizard-step="${step}"`), `wizard step ${step} is missing`);
  }
  for (const id of ["ag-select-all", "ag-sections", "ag-subjects", "ag-start", "ag-end",
    "ag-generate", "ag-preview", "ag-section-select", "ag-conflicts", "ag-shuffle",
    "ag-back-1", "ag-back-2", "ag-apply"]) {
    assert.ok(index.includes(`id="${id}"`), `the wizard is missing ${id}`);
  }
  for (const rule of ["availability", "conflicts", "labrooms", "lunch"]) {
    assert.ok(index.includes(`id="ag-rule-${rule}"`), `the ${rule} rule toggle is missing`);
  }
  assert.ok(
    /id="ag-rule-availability"[^>]*checked/.test(index) &&
      /id="ag-rule-conflicts"[^>]*checked/.test(index) &&
      /id="ag-rule-labrooms"[^>]*checked/.test(index),
    "the safe scheduling rules are not on by default"
  );
  assert.ok(
    index.includes('name="ag-mode" value="append"') && index.includes('name="ag-mode" value="replace"'),
    "the publish mode selector is missing"
  );

  assert.ok(index.includes('id="room-type"') && index.includes("Computer Lab"),
    "rooms have no type selector");
  assert.ok(index.includes('data-tip="CSV columns: Name, Capacity, Type"'),
    "the rooms CSV helper does not mention the type");
  assert.ok(js.includes("room_type") && js.includes('roomType === "LAB"'),
    "room types are not normalized");

  for (const text of ["function initAutoGenerate", "function generateDraft", "function findSlots",
    "function conflictReason", "var PAIRS", "Math.random", "No Computer Lab", "No matching M/W"]) {
    assert.ok(js.includes(text), `the scheduler is missing ${text}`);
  }
  assert.ok(js.includes('task.pattern === "2x"') && js.includes('cfg.type === "LAB"'),
    "the scheduler ignores patterns or room types");
  for (const selector of [".wizard-card", ".wizard-progress", ".ag-subject-row", ".ag-banner", ".ag-conflict"]) {
    assert.ok(css.includes(selector), `${selector} has no style`);
  }
});

test("the timetable supports dark mode and color themes", () => {
  const site = buildSite({ data, generatedAt: new Date("2026-09-01T10:00:00Z") });
  const index = site["index.html"];
  const availability = site["availability.html"];
  const css = site["assets/site.css"];
  const js = site["assets/site.js"];

  assert.ok(index.includes('id="theme-toggle"'), "the header has no dark mode toggle");
  assert.ok(index.includes('id="palette-toggle"'), "the header has no theme picker");
  for (const palette of ["royal", "indigo", "emerald", "crimson"]) {
    assert.ok(index.includes(`data-palette="${palette}"`), `the ${palette} theme is missing`);
  }
  assert.ok(index.includes("Royal Blue &amp; Gold"), "the royal theme has no label");
  assert.ok(index.includes("Classic Indigo") && index.includes("Emerald Green") && index.includes("Crimson"),
    "a color theme lost its label");

  const boot = index.indexOf("class-scheduler-theme-v1");
  assert.ok(boot >= 0 && boot < index.indexOf("assets/site.css"), "the saved theme is not applied before the stylesheet");
  assert.ok(availability.includes("class-scheduler-theme-v1"), "the availability page ignores the saved theme");

  for (const token of ["--bg-page: #0f172a", "--bg-card: #1e293b", "--border-color: #334155",
    "--accent-primary: #1d4ed8", "--accent-highlight: #eab308"]) {
    assert.ok(css.includes(token), `the palette is missing ${token}`);
  }
  assert.ok(css.includes('html[data-theme="dark"]'), "dark mode has no token overrides");
  assert.ok(css.includes("--accent-text: #93c5fd"), "dark mode has no high-contrast link color");
  assert.ok(css.includes('html[data-theme="dark"][data-palette="emerald"]'), "a palette has no dark-mode text color");
  assert.ok(css.includes("--ease-spring: cubic-bezier(.22, 1, .36, 1)"),
    "the Apple spring curve is missing");
  assert.ok(css.includes(".schedule-card {") && css.includes("border-top: 3px solid var(--accent-highlight)"),
    "the schedule has no elevated themed card");
  assert.ok(/\.schedule-top \{[\s\S]*?position: sticky/.test(css), "the day header is not sticky");
  assert.ok(/\.class-block \{[\s\S]*?border-left: 3\.5px/.test(css), "class blocks have no 3.5px color edge");
  assert.ok(/\.class-block:hover \{[\s\S]*?translateY\(-2px\)/.test(css), "class blocks have no hover lift");
  assert.ok(css.includes("--grid-hour") && css.includes("--grid-half"), "the grid has no hour and half-hour tokens");
  assert.ok(/@media print \{[\s\S]*\.theme-tools[\s\S]*?display: none/.test(css), "printing still shows the theme tools");
  assert.ok(/@media print \{[\s\S]*\.section-sidebar[\s\S]*?display: none/.test(css), "printing still shows the sidebar");

  for (const text of ["function initTheme", "function clockRange", "print-timetable", "edgeFor("]) {
    assert.ok(js.includes(text), `the reader script is missing ${text}`);
  }
  for (const key of ["class-scheduler-theme-v1", "class-scheduler-palette-v1"]) {
    assert.ok(js.includes(key), `the reader does not save ${key}`);
  }
});

test("the reader timetable offers warm light mode, quick edit, sharing and print", () => {
  const site = buildSite({ data, generatedAt: new Date("2026-09-01T10:00:00Z") });
  const index = site["index.html"];
  const css = site["assets/site.css"];
  const js = site["assets/site.js"];

  // Warm beige light mode with legible class cards.
  for (const token of ["--bg-page: #efeae1", "--bg-card: #faf7f2", "--bg-header: #e6dfd3",
    "--border-color: #cfc6b6", "--grid-half: #e3dcd0", "--text-primary: #1c1917", "--text-secondary: #57534e"]) {
    assert.ok(css.includes(token), `light mode is missing ${token}`);
  }
  for (const tint of ["rgba(52, 199, 89, 0.16)", "rgba(0, 122, 255, 0.16)",
    "rgba(255, 149, 0, 0.16)", "rgba(175, 82, 222, 0.16)"]) {
    assert.ok(js.includes(tint), `class cards are missing the ${tint} tint`);
  }
  for (const edge of ["#34C759", "#007AFF", "#FF9500", "#AF52DE"]) {
    assert.ok(js.includes(edge), `class cards are missing the ${edge} edge`);
  }
  assert.ok(css.includes("-webkit-print-color-adjust: exact") && css.includes("print-color-adjust: exact"),
    "print colours are not preserved");
  assert.ok(/@media print \{[\s\S]*border-left: 3\.5px solid var\(--class-edge/.test(css),
    "printed class cards lose their colour edge");
  assert.ok(/\.class-block \{[^}]*border-left: 3\.5px solid var\(--class-edge/.test(css),
    "light class cards lose their 3.5px edge");

  // Mobile: horizontal grid scrolling and a tap-to-open section drawer.
  assert.ok(/\.schedule-scroll \{[^}]*overflow: auto/.test(css), "the timetable does not scroll");
  assert.ok(/@media \(max-width: 860px\)[\s\S]*\.schedule-scroll \{[^}]*overflow-x: auto/.test(css),
    "the mobile timetable does not scroll horizontally");
  assert.ok(/@media \(max-width: 860px\)[\s\S]*\.section-rail \{[\s\S]*?flex-direction: row/.test(css),
    "the mobile section drawer has no tap toggle");
  assert.ok(/\.section-sidebar\.is-open \.section-sidebar-inner/.test(css),
    "the mobile section drawer cannot open");

  // Click-to-edit modal with live conflict warnings.
  assert.ok(index.includes('id="quick-edit-modal"') && index.includes('id="quick-edit-form"'),
    "the quick-edit modal is missing");
  for (const id of ["qe-day", "qe-start", "qe-end", "qe-room", "qe-professor", "qe-warning", "qe-save"]) {
    assert.ok(index.includes(`id="${id}"`), `the quick-edit modal is missing ${id}`);
  }
  for (const text of ["function openQuickEdit", "function quickEditConflicts", "function quickEditRefresh",
    "data-assignment-id", "Save changes"]) {
    assert.ok(js.includes(text), `quick edit is missing ${text}`);
  }

  // Summary and workload strip.
  for (const text of ["function scheduleStatsHtml", "function datasetIssues", "Weekly hours",
    "Total units", "Busiest day", "function documentStats",
    "✓ 0 Conflicts", "over 24 h/week"]) {
    assert.ok(js.includes(text), `the workload strip is missing ${text}`);
  }
  assert.ok(css.includes(".schedule-stats") && css.includes(".schedule-status.is-warn"),
    "the workload strip has no style");
  assert.ok(/\.schedule-stat \{[^}]*flex: 1 1 130px/.test(css),
    "the stat widgets do not balance across the row");

  // The school name and term subtitle are editable in place, with no stale title.
  assert.ok(index.includes('id="site-school"') && index.includes('id="site-term"'),
    "the header labels are not editable");
  assert.ok(index.includes('contenteditable="true"'), "the header labels are not click-to-edit");
  assert.ok(index.includes("Class Schedule • A.Y. 2026–2027 • 2nd Semester"),
    "the default term subtitle is missing");
  assert.ok(!/fall\s+2026\s+timetable/i.test(index) && !/fall\s+2026\s+timetable/i.test(js),
    "the old term title still lingers");
  for (const text of ["initHeaderLabels", "class-scheduler-school-label-v1",
    "class-scheduler-term-label-v1", "legacyTitle"]) {
    assert.ok(js.includes(text), `the editable header is missing ${text}`);
  }
  assert.ok(css.includes(".editable-label"), "the editable header has no style");

  // Share link and print keep the timetable portable without an image pipeline.
  assert.ok(index.includes("lz-string"), "the share helper is not loaded");
  for (const text of ["function buildSharePayload", "function encodeShareToken", "function readShareFromHash",
    "function saveSharedCopy", "Share link", "Print / Save PDF"]) {
    assert.ok(js.includes(text), `sharing or print is missing ${text}`);
  }
  assert.ok(js.includes("share=") && js.includes("Save a copy to my browser"),
    "a shared link cannot be saved");
  assert.ok(!/Save as image/.test(index) && !/html2canvas/i.test(index) && !/html2canvas/i.test(js),
    "the image export still lingers");
  assert.ok(css.includes(".share-banner") && css.includes(".qe-warning"), "the new UI has no styles");
});

test("the timetable follows the Apple HIG without gradients", () => {
  const site = buildSite({ data, generatedAt: new Date("2026-09-01T10:00:00Z") });
  const index = site["index.html"];
  const css = site["assets/site.css"];
  const js = site["assets/site.js"];

  // SF-style typography and tabular numbers.
  assert.ok(css.includes('-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", sans-serif'),
    "the Apple system font stack is missing");
  assert.ok(/h1 \{[^}]*letter-spacing: -\.02em/.test(css), "large headings are not tight");
  assert.ok(css.includes("font-variant-numeric: tabular-nums"), "times and stats are not tabular");

  // Matte surfaces with hairlines and ultra-soft ambient shadows, never gradients.
  assert.ok(css.includes("--hairline: rgba(0, 0, 0, .08)"), "the light hairline token is missing");
  assert.ok(css.includes("--hairline: rgba(255, 255, 255, .1)"), "the dark hairline token is missing");
  assert.ok(css.includes("--shadow-sm: 0 2px 10px rgba(0, 0, 0, .04)"),
    "the ambient shadow is missing");
  assert.ok(!/gradient/i.test(css) && !/gradient/i.test(js), "a gradient is still present");
  assert.ok(css.includes("@media (hover: hover)"), "hover styles are not gated to hover-capable pointers");
  assert.ok(/\.manage-modal-dialog \{[\s\S]*?overscroll-behavior: contain/.test(css),
    "the dialog scroll chain can leak to the page behind it");
  assert.ok(/\.manage-modal \{[\s\S]*?position: fixed;[\s\S]*?top: 0;[\s\S]*?left: 0;[\s\S]*?right: 0;[\s\S]*?bottom: 0;[\s\S]*?width: 100vw;[\s\S]*?height: 100vh;[\s\S]*?z-index: 9999;/.test(css),
    "the modal overlay is not locked to the viewport");
  assert.ok(/\.manage-modal-dialog \{[\s\S]*?max-height: 85vh;[\s\S]*?overflow-y: auto;[\s\S]*?margin: auto;/.test(css),
    "the modal card does not fit and scroll inside the viewport");
  assert.ok(css.includes("body.modal-open { overflow: hidden; }"),
    "the page behind an open modal can still scroll");
  assert.ok(js.includes("function hoistModals") && js.includes("document.body.appendChild(modal)"),
    "the modals are not hoisted out of transformed tab containers");
  assert.ok(/\.schedule-lines \{/.test(css) && /\.schedule-line\.is-hour/.test(css),
    "the grid lines are not drawn with borders");

  // Frosted glass toolbar, segmented navigation and section drawer.
  assert.ok(css.includes("--glass-track: rgba(120, 120, 128, .12)"), "the segmented track is missing");
  assert.ok(css.includes("backdrop-filter: blur(20px) saturate(180%)"), "frosted glass is missing");
  assert.ok(/\.jump \{[\s\S]*?border-radius: 10px/.test(css), "the navigation is not a segmented control");
  assert.ok(/\.jump a\.active \{[\s\S]*?background: var\(--accent-primary\)/.test(css),
    "the active segment is not an elevated solid pill");
  assert.ok(/\.section-sidebar \{[\s\S]*?backdrop-filter: blur\(20px\) saturate\(180%\)/.test(css),
    "the sections drawer is not frosted");
  assert.ok(/\.schedule-top \{[\s\S]*?backdrop-filter: blur\(20px\) saturate\(180%\)/.test(css),
    "the sticky day bar is not frosted");

  // Calendar event blocks and macOS widget stats.
  assert.ok(/\.class-block \{[\s\S]*?border-left: 3\.5px solid/.test(css), "class blocks lack the 3.5px edge");
  assert.ok(/\.class-block \{[\s\S]*?border-radius: 8px/.test(css), "class blocks are not 8px rounded");
  assert.ok(/\.class-block \{[^}]*padding: 5px 8px;/.test(css),
    "class cards do not use the compact inner padding");
  assert.ok(/\.class-block \{[^}]*line-height: 1\.25;/.test(css),
    "class cards do not use the compact line height");
  assert.ok(/\.schedule-stat \{[\s\S]*?border-radius: 14px/.test(css), "the stat widgets are not squircles");
  assert.ok(css.includes("--apple-green: #34c759") && css.includes("--apple-amber: #ff9500"),
    "Apple system status colours are missing");
  assert.ok(js.includes("rgba(52, 199, 89, 0.16)") && js.includes("#34C759"),
    "class blocks are not tinted like Calendar events");
  assert.ok(/\.role-badge \{[\s\S]*?border-radius: 999px/.test(css), "the class badges are not capsules");

  // Tactile spring transitions, staggered entrances and press feedback.
  assert.ok(css.includes("--ease-spring: cubic-bezier(.22, 1, .36, 1)"), "the Apple spring curve is missing");
  assert.ok(css.includes("transition: transform .2s var(--ease-spring)"), "controls are not spring-animated");
  assert.ok(css.includes("transform: scale(.985)"), "class cards have no press feedback");
  assert.ok(/@keyframes class-card-in \{[\s\S]*?translateY\(6px\) scale\(\.98\)/.test(css),
    "class cards have no fade-and-scale entrance");
  assert.ok(/\.class-block \{[\s\S]*?animation: class-card-in \.32s var\(--ease-spring\) backwards;/.test(css),
    "class cards do not use the entrance animation");
  assert.ok(/@keyframes tab-view-in \{[\s\S]*?opacity: 0;[\s\S]*?translateY\(5px\)/.test(css),
    "tabs have no fade-slide transition");
  assert.ok(/body\.tabs-ready \.page-section\.is-active \{[\s\S]*?animation: tab-view-in \.2s/.test(css),
    "the active tab does not animate in");
  assert.ok(/@keyframes manage-modal-in \{[\s\S]*?scale\(\.95\)/.test(css),
    "modals do not spring up from 95 percent");
  assert.ok(/\.manage-modal\.is-closing \.manage-modal-dialog \{[\s\S]*?opacity: 0;[\s\S]*?transition: opacity \.18s ease, transform \.18s ease/.test(css),
    "modals do not fade out before closing");
  assert.ok(js.includes("function showModalLayer") && js.includes("function hideModalLayer"),
    "the modal close animation is not wired");
  assert.ok(js.includes("function replayCards") && js.includes("void card.offsetWidth"),
    "tab switches do not replay the class-card stagger");
  assert.ok(css.includes("transition: width .3s cubic-bezier(.22, 1, .36, 1), box-shadow .3s ease"),
    "the sections drawer does not glide with the Apple spring");
  assert.ok(/\.section-sidebar-inner \{[\s\S]*?transform: translateX\(-6px\)/.test(css),
    "the drawer items do not fade in from the side");
});

test("the setup forms use half-hour time dropdowns", () => {
  const site = buildSite({ data, generatedAt: new Date("2026-09-01T10:00:00Z") });
  const index = site["index.html"];
  const availability = site["availability.html"];
  const js = site["assets/site.js"];

  assert.ok(!index.includes('type="time"'), "Manage Data still uses a browser time picker");
  assert.ok(!availability.includes('type="time"'), "the availability page still uses a browser time picker");
  for (const id of ["professor-start", "professor-end", "assignment-start", "assignment-end"]) {
    assert.ok(index.includes(`<select id="${id}"`), `${id} is not a dropdown`);
  }
  for (const id of ["from", "to"]) {
    assert.ok(availability.includes(`<select id="${id}"`), `availability ${id} is not a dropdown`);
  }
  for (const value of ["07:00", "07:30", "08:00", "12:00", "20:30", "21:00"]) {
    assert.ok(index.includes(`<option value="${value}"`), `the ${value} option is missing`);
  }
  assert.ok(index.includes("07:00 AM"), "time options are not labelled with AM/PM");
  assert.ok(index.includes("09:00 PM"), "the last time option is missing");
  for (const id of ["section-form", "professor-form", "subject-form", "room-form", "assignment-form"]) {
    assert.ok(
      new RegExp(`id="${id}"[^>]*novalidate`).test(index),
      `${id} still relies on native validation`
    );
  }
  assert.ok(!js.includes("assignmentSubmit.disabled"), "the Add class button can still be disabled");
  assert.ok(
    !/addEventListener\("reset"/.test(js),
    "a reset listener must not call a reset function that calls form.reset() again"
  );
});

test("the reader site keeps page sections out of the timetable styles", () => {
  const saved = readSavedSchedule(ROOT);
  assert.ok(saved, "schedule.csv is missing, so there is nothing to publish");

  const site = buildSite({
    data,
    placements: saved.placements,
    generatedAt: new Date("2026-09-01T10:00:00Z"),
  });

  const index = site["index.html"];
  const availability = site["availability.html"];
  const css = site["assets/site.css"];
  const js = site["assets/site.js"];

  assert.ok(index.includes('<section class="page-section"'), "the reader page did not use page-section");
  assert.ok(availability.includes('<section class="page-section"'), "the availability page did not use page-section");
  assert.ok(!index.includes('<section class="block"'), "a page section still uses the timetable block class");
  assert.ok(!availability.includes('<section class="block"'), "the availability form still uses the timetable block class");
  assert.ok(css.includes(".timetable .block"), "the timetable block styles are not scoped");
  assert.ok(!/^\.block\s*\{/m.test(css), "a bare .block rule leaked into the page");
  assert.ok(/\.narrow\s*\{[^}]*margin:\s*0 auto/.test(css), "the availability form is not centered");

  // The reader tables are built in the browser from localStorage, so the
  // static page should stay empty and the script should make one header row.
  assert.ok(!index.includes("<table"), "the reader page still has static class tables");
  const tableLines = js.split("\n").filter((line) => line.includes('<table class="table">'));
  assert.ok(tableLines.length > 0, "the reader script has no table markup");
  for (const line of tableLines) {
    assert.ok((line.match(/<thead>/g) ?? []).length <= 1, "a table has more than one header row");
  }
});

test("the reader site routes between tabbed views by hash", () => {
  const saved = readSavedSchedule(ROOT);
  assert.ok(saved, "schedule.csv is missing, so there is nothing to publish");

  const site = buildSite({
    data,
    placements: saved.placements,
    generatedAt: new Date("2026-09-01T10:00:00Z"),
  });

  const index = site["index.html"];
  const css = site["assets/site.css"];
  const js = site["assets/site.js"];
  const nav = index.match(/<nav class="jump"[\s\S]*?<\/nav>/);
  assert.ok(nav, "the reader site has no view navigation");

  for (const view of ["timetable", "my-timetable", "all-classes", "professors", "rooms", "auto-generate"]) {
    assert.ok(
      nav[0].includes(`href="#${view}" data-view="${view}"`),
      `the ${view} button is not routed`
    );
    assert.ok(
      index.includes(`<section class="page-section" id="${view}">`),
      `the ${view} view is missing`
    );
  }

  assert.ok(!index.includes('id="mine"'), "the old mine view id remains");
  assert.ok(!index.includes('id="classes"'), "the old classes view id remains");
  assert.ok(css.includes("body.tabs-ready .page-section.is-active"), "the active view has no style");
  assert.ok(css.includes(".jump a.active"), "the active button has no style");
  assert.ok(js.includes("function initTabs()"), "the tab router is missing");
  assert.ok(js.includes('window.addEventListener("hashchange"'), "the router ignores hash changes");
  assert.ok(
    js.includes('return sectionsById[wanted] ? wanted : "timetable"'),
    "Timetable is not the default view"
  );
});

test("pre-flight blocks without a draft and warns without git", () => {
  const empty = buildPreflight({ data, draft: null, git: { isRepo: false } });
  assert.equal(empty.blocked, true, "publishing without a draft was allowed");

  const draft = {
    placements: solution.map((placement) => ({
      section_id: placement.section.section_id,
      room_id: placement.room.id,
      day: placement.day,
      start: placement.start,
    })),
  };
  const result = buildPreflight({
    data,
    draft,
    locks: [],
    lockCheck: { dropped: [] },
    draftStale: false,
    git: { isRepo: false, branch: "", remote: "", pagesUrl: "" },
  });

  assert.equal(result.blocked, false, "a complete draft was blocked");
  assert.ok(
    result.checks.some((check) => check.ok && check.label.includes("Every section is in the draft")),
    "the complete draft did not pass the section check"
  );
  assert.ok(
    result.checks.some((check) => !check.ok && check.label.includes("git repository")),
    "a missing git repository was not reported"
  );
});

// ---------------------------------------------------------------------------
// Uploads
// ---------------------------------------------------------------------------

test("a multipart upload is split into fields and a file", async () => {
  const { parseMultipart } = await import("./upload.js");
  const boundary = "----test-boundary";
  const body = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="kind"\r\n\r\n` +
      `sections\r\n` +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="sections.csv"\r\n` +
      `Content-Type: text/csv\r\n\r\n` +
      `section_id,course_id\r\nA,B\r\n` +
      `--${boundary}--\r\n`
  );

  const { fields, files } = parseMultipart(body, `multipart/form-data; boundary=${boundary}`);
  assert.equal(fields.kind, "sections");
  assert.equal(files.file.filename, "sections.csv");
  assert.equal(files.file.text, "section_id,course_id\r\nA,B");
});

// ---------------------------------------------------------------------------
// Network password
// ---------------------------------------------------------------------------

test("the network password protects editing but not readers", async () => {
  const { server, port } = await startServer({
    port: 0,
    host: "0.0.0.0",
    openBrowser: false,
    password: "test-password",
  });
  const base = `http://127.0.0.1:${port}`;

  try {
    const app = await fetch(`${base}/timetable`, { redirect: "manual" });
    assert.equal(app.status, 303, "a network visitor was not redirected");
    assert.match(app.headers.get("location") ?? "", /^\/login\?next=/, "the redirect did not name the login page");

    const login = await fetch(`${base}/login`);
    assert.equal(login.status, 200, "the login page did not load");
    assert.match(await login.text(), /Registrar sign in/);

    const wrong = await fetch(`${base}/login`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "password=nope&next=%2Ftimetable",
    });
    assert.equal(wrong.status, 401, "a wrong password was accepted");

    const good = await fetch(`${base}/login`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "password=test-password&next=%2Ftimetable",
    });
    assert.equal(good.status, 303, "a good password did not redirect");
    const cookie = (good.headers.get("set-cookie") ?? "").split(";")[0];
    assert.match(cookie, /^scheduler_session=/, "no session cookie was set");

    const authed = await fetch(`${base}/timetable`, { headers: { cookie }, redirect: "manual" });
    assert.equal(authed.status, 200, "the session cookie did not open the app");

    const offSite = await fetch(`${base}/login`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "password=test-password&next=%2F%5Cevil.example",
    });
    assert.equal(offSite.status, 303);
    assert.equal(offSite.headers.get("location"), "/timetable", "an off-site next was followed");

    const reader = await fetch(`${base}/index.html`);
    assert.equal(reader.status, 200, "the published timetable asked for a login");
  } finally {
    server.close();
  }
});


// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

let failed = 0;
for (const { name, fn } of checks) {
  try {
    await fn();
    console.log(`  ok    ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL  ${name}`);
    console.log(`        ${String(error.message).split("\n").join("\n        ")}`);
  }
}

console.log("");
console.log(failed === 0 ? `All ${checks.length} checks passed.` : `${failed} of ${checks.length} checks failed.`);
process.exit(failed === 0 ? 0 : 1);
