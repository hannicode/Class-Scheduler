// The shared timetable view model: one calculation of days, slots, columns,
// blocks and bands, consumed by both the admin HTML adapter in pages.js and the
// published reader adapter in site.js.
//
// This is reader source. site.js concatenates it into the published classic
// script, so it imports nothing and holds no browser state
// (docs/adr/0001-classic-script-reader.md).
//
// The interface is one plain call:
//
//   buildTimetableModel({
//     days, start, end, slot_minutes,
//     items, bands, clamp, pixel_origin
//   })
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

function numberValue(value, fallback) {
  var number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function buildTimetableModel(options) {
  var opts = options || {};
  var days = Array.isArray(opts.days) ? opts.days.slice() : [];
  var start = numberValue(opts.start, 7 * 60);
  var end = numberValue(opts.end, 21 * 60);
  var slotMinutes = numberValue(opts.slot_minutes, 30);
  if (!(slotMinutes > 0)) slotMinutes = 30;
  var origin = numberValue(opts.pixel_origin, start);
  var clamp = Array.isArray(opts.clamp) && opts.clamp.length === 2 ? opts.clamp : null;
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
      topPx: Math.round((from - origin) * 100) / 100,
      heightPx: Math.round((to - from) * 100) / 100,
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
