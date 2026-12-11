// Boots the published reader site in headless Chrome and checks the behaviour
// that only a real browser can prove: first visit, persistence, demo generation,
// sharing, availability and the mobile layout.
//
// Run with: npm run test:browser
// Override the browser with CHROME_PATH if it is not in a standard location.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startServer } from "./server.js";

const STORAGE_KEY = "class-scheduler-data-v1";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function assert(condition, label, detail = "") {
  if (!condition) throw new Error(`FAIL ${label}${detail ? `: ${detail}` : ""}`);
  console.log(`ok   ${label}`);
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  const found = candidates.find((file) => fs.existsSync(file));
  if (!found) {
    throw new Error("Chrome was not found. Set CHROME_PATH to a Chrome or Edge executable.");
  }
  return found;
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.waiters = new Map();
    this.listeners = new Map();
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
        return;
      }
      const waiters = this.waiters.get(message.method);
      if (waiters && waiters.length > 0) {
        this.waiters.set(message.method, []);
        for (const resolve of waiters) resolve(message.params);
      }
      for (const listener of this.listeners.get(message.method) ?? []) {
        listener(message.params);
      }
    };
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  once(method, timeout = 20000) {
    return new Promise((resolve, reject) => {
      const waiters = this.waiters.get(method) ?? [];
      waiters.push(resolve);
      this.waiters.set(method, waiters);
      setTimeout(() => reject(new Error(`Timed out waiting for ${method}`)), timeout);
    });
  }

  on(method, listener) {
    const listeners = this.listeners.get(method) ?? [];
    listeners.push(listener);
    this.listeners.set(method, listeners);
  }
}

async function main() {
  if (typeof WebSocket === "undefined") {
    throw new Error("This harness needs Node 22 or newer for the built-in WebSocket.");
  }

  const chromePath = findChrome();
  const { server, port } = await startServer({ port: 0, host: "127.0.0.1", openBrowser: false });
  const base = `http://127.0.0.1:${port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "class-scheduler-browser-"));
  const chrome = spawn(chromePath, [
    "--headless=new",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--disable-extensions",
    "--hide-scrollbars",
    "--no-first-run",
    "--no-default-browser-check",
    `--user-data-dir=${profile}`,
    "--remote-debugging-port=0",
    "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });

  let debugUrl = "";
  chrome.stderr.on("data", (chunk) => {
    const match = /DevTools listening on (ws:\/\/\S+)/.exec(chunk.toString());
    if (match) debugUrl = match[1];
  });

  try {
    for (let attempt = 0; attempt < 100 && !debugUrl; attempt += 1) await sleep(100);
    if (!debugUrl) throw new Error("Chrome did not open a debugging port.");
    const debugPort = new URL(debugUrl).port;
    let targets = [];
    for (let attempt = 0; attempt < 50; attempt += 1) {
      targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
      if (targets.some((target) => target.type === "page")) break;
      await sleep(100);
    }
    const page = targets.find((target) => target.type === "page");
    if (!page) throw new Error("Chrome opened no page target.");

    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error("Could not attach to Chrome."));
    });
    const cdp = new Cdp(ws);
    const exceptions = [];
    cdp.on("Runtime.exceptionThrown", (params) => {
      exceptions.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
    });
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    async function evaluate(expression) {
      const result = await cdp.send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      }
      return result.result.value;
    }

    async function waitFor(expression, label, timeout = 10000) {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        if (await evaluate(expression)) return;
        await sleep(50);
      }
      throw new Error(`Timed out waiting for ${label}`);
    }

    let navigations = 0;
    async function navigate(url) {
      navigations += 1;
      const target = new URL(url);
      target.searchParams.set("e2e", `run-${navigations}`);
      const loaded = cdp.once("Page.loadEventFired");
      await cdp.send("Page.navigate", { url: target.href });
      await loaded;
      await sleep(100);
    }

    const readDocument = `JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)}))`;

    await navigate(`${base}/index.html#timetable`);
    await waitFor(`document.querySelectorAll("#timetable-view .class-block").length > 0`, "the timetable");
    const boot = await evaluate(`(() => {
      const raw = localStorage.getItem(${JSON.stringify(STORAGE_KEY)});
      const reader = raw ? JSON.parse(raw) : null;
      return {
        title: document.title,
        stored: !!raw,
        sections: reader ? reader.sections.length : 0,
        professors: reader ? reader.professors.length : 0,
        assignments: reader ? reader.assignments.length : 0,
        blocks: document.querySelectorAll("#timetable-view .class-block").length,
      };
    })()`);
    assert(boot.stored, "the reader saves its document");
    assert(boot.sections > 0 && boot.assignments > 0, "the reader starts with a timetable",
      JSON.stringify({ sections: boot.sections, assignments: boot.assignments }));
    assert(boot.blocks > 0, "the timetable draws class blocks", String(boot.blocks));
    assert(/Class Schedule/i.test(boot.title), "the page has its title", boot.title);

    const geometry = await evaluate(`(() => {
      const reader = ${readDocument};
      const byId = {};
      for (const item of reader.assignments) byId[item.id] = item;
      const minutes = (value) => {
        const match = /^(\\d{1,2}):(\\d{2})$/.exec(String(value || ""));
        return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
      };
      const blocks = [...document.querySelectorAll("#timetable-view .class-block")];
      let checked = 0;
      for (const node of blocks) {
        const item = byId[node.dataset.assignmentId];
        if (!item) continue;
        const start = Math.max(420, Math.min(1260, minutes(item.start)));
        const end = Math.max(420, Math.min(1260, minutes(item.end)));
        if (!(end > start)) continue;
        const top = parseFloat(node.style.top);
        const height = parseFloat(node.style.height);
        if (Math.abs(top - (start - 420)) > 0.01) {
          return { ok: false, id: item.id, edge: "top", got: top, want: start - 420 };
        }
        if (Math.abs(height - (end - start)) > 0.01) {
          return { ok: false, id: item.id, edge: "height", got: height, want: end - start };
        }
        checked += 1;
      }
      return { ok: true, checked };
    })()`);
    assert(geometry.ok && geometry.checked > 0,
      "class blocks land on their minute geometry", JSON.stringify(geometry));

    const hoisted = await evaluate(`["manage-modal", "quick-edit-modal"].every(function (id) {
      return document.getElementById(id).parentElement === document.body;
    })`);
    assert(hoisted, "the modals are direct children of body");

    await evaluate(`window.scrollTo(0, document.body.scrollHeight); true`);
    await evaluate(`document.querySelector("#timetable-view .class-block[data-assignment-id]").click(); true`);
    await waitFor(`!document.getElementById("quick-edit-modal").hidden`, "the quick edit modal");
    const quickEdit = await evaluate(`(() => {
      const modal = document.getElementById("quick-edit-modal");
      const dialog = modal.querySelector(".manage-modal-dialog");
      const box = dialog.getBoundingClientRect();
      const overlay = modal.getBoundingClientRect();
      return {
        parent: modal.parentElement === document.body,
        locked: getComputedStyle(document.body).overflow === "hidden",
        covers: overlay.top <= 0 && overlay.left <= 0 &&
          overlay.width >= window.innerWidth - 1 && overlay.height >= window.innerHeight - 1,
        dx: Math.abs(box.left + box.width / 2 - window.innerWidth / 2),
        dy: Math.abs(box.top + box.height / 2 - window.innerHeight / 2),
      };
    })()`);
    assert(quickEdit.parent && quickEdit.covers && quickEdit.locked,
      "the quick edit modal does not lock the viewport", JSON.stringify(quickEdit));
    assert(quickEdit.dx < 2 && quickEdit.dy < 2,
      "the quick edit modal is not centered in the viewport", JSON.stringify(quickEdit));
    await evaluate(`document.querySelector("#quick-edit-modal [data-qe-close]").click(); true`);
    await waitFor(`document.getElementById("quick-edit-modal").hidden`, "the closed quick edit modal");
    assert(await evaluate(`getComputedStyle(document.body).overflow !== "hidden"`),
      "closing the quick edit modal does not restore page scrolling");

    await navigate(`${base}/index.html#timetable`);
    await waitFor(`document.querySelectorAll("#timetable-view .class-block").length > 0`, "the reloaded timetable");
    const reloaded = await evaluate(`(() => {
      const reader = ${readDocument};
      return {
        sections: reader.sections.length,
        assignments: reader.assignments.length,
        blocks: document.querySelectorAll("#timetable-view .class-block").length,
      };
    })()`);
    assert(reloaded.sections === boot.sections && reloaded.assignments === boot.assignments,
      "a reload keeps the saved reader document", JSON.stringify(reloaded));

    await navigate(`${base}/index.html#manage-data`);
    await waitFor(`!!document.querySelector('[data-count="sections"]')`, "the Manage Data counters");
    await evaluate(`window.scrollTo(0, document.body.scrollHeight); true`);
    await evaluate(`document.querySelector('[data-add="subject"]').click(); true`);
    await waitFor(`!document.getElementById("manage-modal").hidden`, "the add subject modal");
    const manageModal = await evaluate(`(() => {
      const modal = document.getElementById("manage-modal");
      const dialog = modal.querySelector(".manage-modal-dialog");
      const box = dialog.getBoundingClientRect();
      const overlay = modal.getBoundingClientRect();
      return {
        parent: modal.parentElement === document.body,
        locked: getComputedStyle(document.body).overflow === "hidden",
        covers: overlay.top <= 0 && overlay.left <= 0 &&
          overlay.width >= window.innerWidth - 1 && overlay.height >= window.innerHeight - 1,
        dx: Math.abs(box.left + box.width / 2 - window.innerWidth / 2),
        dy: Math.abs(box.top + box.height / 2 - window.innerHeight / 2),
        maxHeight: parseFloat(getComputedStyle(dialog).maxHeight),
        viewportHeight: window.innerHeight,
      };
    })()`);
    assert(manageModal.parent && manageModal.covers && manageModal.locked,
      "the add record modal does not lock the viewport", JSON.stringify(manageModal));
    assert(manageModal.dx < 2 && manageModal.dy < 2,
      "the add record modal is not centered in the viewport", JSON.stringify(manageModal));
    assert(manageModal.maxHeight <= manageModal.viewportHeight * 0.86,
      "the add record card exceeds 85vh", JSON.stringify(manageModal));
    await evaluate(`document.querySelector("#manage-modal [data-modal-close]").click(); true`);
    await waitFor(`document.getElementById("manage-modal").hidden`, "the closed add record modal");
    assert(await evaluate(`getComputedStyle(document.body).overflow !== "hidden"`),
      "closing the add record modal does not restore page scrolling");
    await evaluate(`window.__beforeDemo = localStorage.getItem(${JSON.stringify(STORAGE_KEY)}); true`);
    await evaluate(`(() => {
      window.confirm = () => true;
      document.getElementById("generate-demo-data").click();
      return true;
    })()`);
    await waitFor(`(() => {
      const raw = localStorage.getItem(${JSON.stringify(STORAGE_KEY)});
      if (!raw || raw === window.__beforeDemo) return false;
      const document = JSON.parse(raw);
      return document.sections.length >= 6 && document.sections.length <= 8;
    })()`, "the new demonstration term");
    const demo = await evaluate(`(() => {
      const reader = ${readDocument};
      const issues = [];
      const sectionIds = new Set(reader.sections.map((item) => item.id));
      const subjectIds = new Set(reader.subjects.map((item) => item.id));
      const roomIds = new Set(reader.rooms.map((item) => item.id));
      const professorIds = new Set(reader.professors.map((item) => item.id));
      const minutes = (value) => {
        const match = /^(\\d{1,2}):(\\d{2})$/.exec(String(value || ""));
        return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
      };
      for (const item of reader.assignments) {
        if (!sectionIds.has(item.section_id) || !subjectIds.has(item.subject_id) ||
          !roomIds.has(item.room_id) || (item.professor_id && !professorIds.has(item.professor_id))) {
          issues.push("a class points at a missing record");
        }
        if (!(minutes(item.start) < minutes(item.end))) issues.push("a class has an invalid time");
      }
      for (let i = 0; i < reader.assignments.length; i += 1) {
        for (let j = i + 1; j < reader.assignments.length; j += 1) {
          const a = reader.assignments[i];
          const b = reader.assignments[j];
          if (a.day !== b.day) continue;
          if (!(minutes(a.start) < minutes(b.end) && minutes(b.start) < minutes(a.end))) continue;
          if (a.section_id === b.section_id) issues.push("a section is in two places at once");
          if (a.professor_id && a.professor_id === b.professor_id) issues.push("a professor is in two places at once");
          if (a.room_id === b.room_id) issues.push("a room is in two places at once");
        }
      }
      return {
        sections: reader.sections.length,
        professors: reader.professors.length,
        rooms: reader.rooms.length,
        assignments: reader.assignments.length,
        years: [...new Set(reader.sections.map((item) => item.year))],
        issues,
      };
    })()`);
    assert(demo.sections >= 6 && demo.sections <= 8, "the demo has 6-8 sections", String(demo.sections));
    assert(demo.professors >= 8 && demo.professors <= 12, "the demo has 8-12 professors", String(demo.professors));
    assert(demo.rooms >= 6 && demo.rooms <= 10, "the demo has 6-10 rooms", String(demo.rooms));
    assert(demo.assignments > 0, "the demo has classes", String(demo.assignments));
    assert(demo.years.length === 4, "the demo covers all four year levels", demo.years.join(","));
    assert(demo.issues.length === 0, "the demo is conflict-free", demo.issues.join("; "));

    await navigate(`${base}/index.html#timetable`);
    await waitFor(`document.querySelectorAll("#timetable-view .class-block").length > 0`, "the timetable before sharing");
    await evaluate(`(() => {
      try {
        Object.defineProperty(navigator, "clipboard", {
          value: { writeText: () => Promise.reject(new Error("blocked")) },
          configurable: true,
        });
      } catch (error) { /* keep the browser clipboard */ }
      window.prompt = (message, value) => { window.__sharedUrl = value; return null; };
      document.getElementById("share-timetable").click();
      return true;
    })()`);
    await waitFor(`!!window.__sharedUrl`, "the share link");
    const sharedUrl = await evaluate(`window.__sharedUrl`);
    assert(/#share=/.test(sharedUrl), "Share link builds a share URL", sharedUrl.slice(0, 80));

    await navigate(sharedUrl);
    await waitFor(`!!document.querySelector("#timetable-view .share-banner")`, "the shared banner");
    const shared = await evaluate(`(() => ({
      banner: !!document.querySelector("#timetable-view .share-banner"),
      save: document.getElementById("share-save")?.textContent || "",
      blocks: document.querySelectorAll("#timetable-view .class-block").length,
      sections: ${readDocument}.sections.length,
      assignments: ${readDocument}.assignments.length,
    }))()`);
    assert(shared.banner, "a shared link opens read-only");
    assert(/Save a copy to my browser/.test(shared.save), "the shared view offers a copy", shared.save);
    assert(shared.blocks > 0, "the shared view draws the timetable", String(shared.blocks));

    await evaluate(`document.getElementById("share-save").click()`);
    await waitFor(`location.hash === "#timetable"`, "the saved shared copy");
    const saved = await evaluate(`(() => {
      const reader = ${readDocument};
      return { hash: location.hash, sections: reader.sections.length, assignments: reader.assignments.length };
    })()`);
    assert(saved.hash === "#timetable", "Save a copy returns to the timetable", saved.hash);
    assert(saved.sections === shared.sections, "Save a copy does not duplicate the section",
      `${shared.sections} -> ${saved.sections}`);

    await navigate(`${base}/availability.html`);
    await waitFor(`!!document.getElementById("availability-form")`, "the availability form");
    const availability = await evaluate(`(() => ({
      formHidden: document.getElementById("availability-form").hidden,
      professorOptions: document.getElementById("professor")?.options.length || 0,
    }))()`);
    assert(!availability.formHidden, "the availability form is visible");
    assert(availability.professorOptions > 0, "the availability form lists professors",
      String(availability.professorOptions));

    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await navigate(`${base}/index.html#timetable`);
    await waitFor(`document.querySelectorAll("#timetable-view .class-block").length > 0`, "the mobile timetable");
    const mobile = await evaluate(`(() => {
      const scroller = document.querySelector(".schedule-scroll");
      return {
        width: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
        gridScrolls: scroller ? scroller.scrollWidth > scroller.clientWidth : false,
      };
    })()`);
    assert(mobile.width <= mobile.viewport + 1, "the mobile page does not overflow", JSON.stringify(mobile));
    assert(mobile.gridScrolls, "the mobile timetable scrolls horizontally");

    assert(exceptions.length === 0, "the reader threw no errors", exceptions.join("; "));
    console.log("\nBrowser boot harness passed.");
  } finally {
    try { server.close(); } catch (error) { /* already closed */ }
    try { chrome.kill(); } catch (error) { /* already gone */ }
    await sleep(200);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (error) { /* Windows lock */ }
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
