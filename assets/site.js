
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
        ].join("\n"));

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
      var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || "");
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

      var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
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
      return lines.map(fold).join("\r\n") + "\r\n";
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
