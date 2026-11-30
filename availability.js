// availability.js - the paste-back codes professors send.
//
// The published availability form runs in the professor's browser and produces
// one line per professor:
//
//   P101|Mon,Wed|09:00|17:00
//
// This file parses those lines, checks them against the data folder, and writes
// the result back to the professor's CSV. Nothing here touches the published
// site; it only edits the data the solver reads.

import { DAYS, splitDays, parseHhmm, formatHhmm, saveProfessorFile } from "./data.js";

const EXAMPLE = "P101|Mon,Wed|09:00|17:00";

/**
 * Parse pasted codes. Returns the valid updates plus every problem found, so the
 * page can show all of them at once instead of one per submit.
 */
export function parseAvailabilityCodes(text, data) {
  const byId = new Map(data.professorList.map((professor) => [professor.id, professor]));
  const seen = new Set();
  const updates = [];
  const errors = [];

  const lines = String(text ?? "")
    .split(/\r?\n/)
    .map((raw, index) => ({ raw: raw.trim(), line: index + 1 }))
    .filter((item) => item.raw !== "");

  for (const { raw, line } of lines) {
    const parts = raw.split("|").map((part) => part.trim());
    if (parts.length !== 4) {
      errors.push(`Line ${line}: expected ${EXAMPLE}.`);
      continue;
    }

    const [id, dayText, startText, endText] = parts;
    const professor = byId.get(id);
    if (!professor) {
      errors.push(`Line ${line}: there is no professor with id “${id}”.`);
      continue;
    }
    if (seen.has(id)) {
      errors.push(`Line ${line}: ${id} appears more than once.`);
      continue;
    }
    seen.add(id);

    const days = dayText === "" ? [] : splitDays(dayText);
    const badDays = days.filter((day) => !DAYS.includes(day));
    if (badDays.length > 0) {
      errors.push(`Line ${line}: unknown day(s) ${badDays.join(", ")}.`);
      continue;
    }
    const gridDays = data.grid?.days ?? [];
    const offGrid = gridDays.length > 0 ? days.filter((day) => !gridDays.includes(day)) : [];
    if (offGrid.length > 0) {
      errors.push(`Line ${line}: ${offGrid.join(", ")} is not a teaching day in this timetable.`);
      continue;
    }

    const start = parseHhmm(startText);
    const end = parseHhmm(endText);
    if (start === null || end === null) {
      errors.push(`Line ${line}: times must look like 09:00.`);
      continue;
    }
    if (start >= end) {
      errors.push(`Line ${line}: the end time must be after the start time.`);
      continue;
    }

    updates.push({ professor, days, start, end, line });
  }

  return { updates, errors };
}

/** Warnings about classes already placed outside the new window. */
export function availabilityWarnings(updates, placements) {
  const warnings = [];
  for (const update of updates) {
    const name = update.professor.name;
    const affected = placements.filter((placement) => placement.instructor === name);
    const outside = affected.filter(
      (placement) =>
        (update.days.length > 0 && !update.days.includes(placement.day)) ||
        placement.start < update.start ||
        placement.end > update.end
    );
    if (outside.length > 0) {
      warnings.push(
        `${name}: ${outside.length} class(es) in the current timetable fall outside the new window. Generate again after applying.`
      );
    }
  }
  return warnings;
}

/** Write each update back to its professor file, keeping every other field. */
export function applyAvailability(updates) {
  for (const update of updates) {
    const professor = update.professor;
    saveProfessorFile(professor.file, {
      professor_id: professor.id,
      name: professor.name,
      preferred_days: professor.preferred_days,
      preferred_start: professor.preferred_start ? formatHhmm(professor.preferred_start) : "",
      preferred_end: professor.preferred_end ? formatHhmm(professor.preferred_end) : "",
      availability_days: update.days,
      availability_start: formatHhmm(update.start),
      availability_end: formatHhmm(update.end),
      max_sections: professor.max_sections ? String(professor.max_sections) : "",
    });
  }
}

export { EXAMPLE as AVAILABILITY_EXAMPLE };
