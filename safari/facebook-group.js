// ==UserScript==
// @name         Facebook Group Focus - helyi diagnosztika
// @namespace    evgroup.local
// @version      0.1.0
// @description  Kezi, helyi feluletvizsgalat szemelyes adatok exportalasa nelkul.
// @match        https://www.facebook.com/*
// @match        https://m.facebook.com/*
// @match        https://web.facebook.com/*
// @match        https://facebook.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  "use strict";

  const VERSION = "0.1.0";
  const GROUPS = Object.freeze([
    "Villanyautosok",
    "vwgtehungary",
    "skodahybridlounge",
  ]);
  const HOSTS = new Set([
    "www.facebook.com",
    "m.facebook.com",
    "web.facebook.com",
    "facebook.com",
  ]);
  const ROLES = Object.freeze([
    "main", "feed", "article", "navigation", "dialog",
    "alert", "status", "button", "menu", "menuitem",
  ]);

  function classifyUrl(value, base) {
    let url;
    try {
      url = new URL(value, base);
    } catch (error) {
      if (error instanceof TypeError) return { kind: "invalid" };
      throw error;
    }

    if (url.protocol !== "https:" || !HOSTS.has(url.hostname) ||
        url.port || url.username || url.password) {
      return { kind: "outside" };
    }
    // Classification deliberately does not follow redirects or trust query parameters.
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] !== "groups") return { kind: "other-facebook" };
    const group = GROUPS.find((slug) => slug === parts[1]);
    if (!group) return { kind: "unverified-group" };
    if (parts.length === 2) return { kind: "group", group };
    if (parts.length === 4 && ["posts", "permalink"].includes(parts[2]) &&
        /^\d+$/.test(parts[3])) {
      return { kind: "group-post", group };
    }
    return { kind: "unverified-group-route", group };
  }

  function collectReport(doc, pageUrl, timestamp = new Date().toISOString()) {
    const links = {
      total: 0,
      allowedGroup: 0,
      allowedPost: 0,
      unverifiedGroup: 0,
      unverifiedGroupRoute: 0,
      otherFacebook: 0,
      outside: 0,
      invalid: 0,
    };
    const perGroup = Object.fromEntries(GROUPS.map((group) => [
      group, { groupLinks: 0, postLinks: 0, unverifiedRoutes: 0 },
    ]));
    const counters = {
      group: "allowedGroup",
      "group-post": "allowedPost",
      "unverified-group": "unverifiedGroup",
      "unverified-group-route": "unverifiedGroupRoute",
      "other-facebook": "otherFacebook",
      outside: "outside",
      invalid: "invalid",
    };

    for (const anchor of doc.querySelectorAll("a[href]")) {
      const result = classifyUrl(anchor.getAttribute("href"), pageUrl);
      links.total++;
      links[counters[result.kind]]++;
      if (result.group) {
        const key = result.kind === "group" ? "groupLinks" :
          result.kind === "group-post" ? "postLinks" : "unverifiedRoutes";
        perGroup[result.group][key]++;
      }
    }

    return {
      diagnosticVersion: VERSION,
      capturedAt: timestamp,
      page: classifyUrl(pageUrl),
      scope: "Loaded document only; no notification identity verified.",
      links,
      perGroup,
      structure: {
        roles: Object.fromEntries(ROLES.map((role) => [
          role, doc.querySelectorAll(`[role="${role}"]`).length,
        ])),
        articleElements: doc.querySelectorAll("article").length,
        navElements: doc.querySelectorAll("nav").length,
        mainElements: doc.querySelectorAll("main").length,
        forms: doc.querySelectorAll("form").length,
        frames: doc.querySelectorAll("iframe").length,
      },
    };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { classifyUrl, collectReport };
    return;
  }
  if (window.top !== window.self ||
      document.getElementById("evgroup-local-diagnostics")) return;

  const host = document.createElement("div");
  host.id = "evgroup-local-diagnostics";
  host.style.cssText = "all:initial!important;position:fixed!important;" +
    "left:8px!important;right:8px!important;bottom:calc(8px + env(safe-area-inset-bottom, 0px))!important;" +
    "z-index:2147483647!important;display:block!important;";
  const root = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = `
    :host { color-scheme: light; }
    * { box-sizing: border-box; }
    section { max-width: 560px; margin: auto; padding: 12px; background: #fff;
      color: #172b4d; border: 1px solid #cad4e0; border-radius: 14px;
      box-shadow: 0 4px 24px #172b4d33; font: 14px/1.45 system-ui, sans-serif; }
    h2 { font-size: 16px; margin: 0; }
    p { margin: 8px 0; }
    header, footer { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    header { justify-content: space-between; }
    button { min-height: 44px; padding: 8px 12px; font: inherit; border: 1px solid #c9d4e5;
      border-radius: 8px; background: #edf4ff; color: #174eae; cursor: pointer; }
    button:focus-visible, textarea:focus { outline: 3px solid #1877f2; outline-offset: 2px; }
    textarea { display: block; width: 100%; height: 140px; resize: vertical;
      max-height: 25dvh; margin: 8px 0; font: 12px/1.4 monospace; color: #172b4d;
      background: #f5f7fa; border: 1px solid #cad4e0; border-radius: 6px; }
    [hidden] { display: none !important; }
  `;
  const section = document.createElement("section");
  section.lang = "hu";
  section.setAttribute("aria-label", "EVGroup helyi diagnosztika");
  const header = document.createElement("header");
  const title = document.createElement("h2");
  title.textContent = "EVGroup diagnosztika";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = "Kinyitas";
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", "diagnostic-content");
  header.append(title, toggle);

  const content = document.createElement("div");
  content.id = "diagnostic-content";
  content.hidden = true;
  const description = document.createElement("p");
  description.textContent = "Csak kezi meres. Nem modositja a Facebookot, nem tilt " +
    "navigaciot es nem szur ertesiteseket. Nem olvas neveket vagy posztszoveget. " +
    "Semmit nem kuld el es nem tarol.";
  const scan = document.createElement("button");
  scan.type = "button";
  scan.textContent = "Meres";
  const copy = document.createElement("button");
  copy.type = "button";
  copy.textContent = "Jelentes masolasa";
  copy.disabled = true;
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.textContent = "Meg nem tortent meres.";
  const output = document.createElement("textarea");
  output.readOnly = true;
  output.spellcheck = false;
  output.setAttribute("aria-label", "Helyi diagnosztikai jelentes; kezzel is masolhato");
  output.placeholder = "Itt jelenik meg a szemelyes adatot nem tartalmazo JSON.";
  const actions = document.createElement("footer");
  actions.append(scan, copy);
  content.append(description, actions, status, output);
  section.append(header, content);
  root.append(style, section);
  document.documentElement.append(host);

  toggle.addEventListener("click", () => {
    content.hidden = !content.hidden;
    toggle.textContent = content.hidden ? "Kinyitas" : "Osszecsukas";
    toggle.setAttribute("aria-expanded", String(!content.hidden));
  });
  scan.addEventListener("click", () => {
    try {
      const report = collectReport(document, window.location.href);
      output.value = JSON.stringify(report, null, 2);
      copy.disabled = false;
      status.textContent = "Kesz. Csak a most betoltott oldal darabszamai; " +
        "az ertesitesek eredete ebbol meg nem igazolt.";
    } catch (error) {
      output.value = "";
      copy.disabled = true;
      status.textContent = "A meres sikertelen. Nincs ervenyes jelentes.";
      console.error("[EVGroup diagnostics] Measurement failed.", error);
    }
  });
  copy.addEventListener("click", async () => {
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      output.focus();
      output.select();
      status.textContent = "A vagolap nem erheto el. A kijelolt jelentest kezzel masold.";
      return;
    }
    try {
      await navigator.clipboard.writeText(output.value);
      status.textContent = "Jelentes a vagolapra masolva. Elkuldes csak a te donteseddel.";
    } catch (error) {
      console.warn("[EVGroup diagnostics] Clipboard write failed.", error);
      output.focus();
      output.select();
      status.textContent = "A masolast a bongeszo nem engedte. A kijelolt jelentest kezzel masold.";
    }
  });
})();
