#!/usr/bin/env node
// Scans the /reports folder for *.html reports and generates a static
// index.html at the repo root. Designed to run locally and in CI (GitHub Pages).

import { readdir, readFile, writeFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPORTS_DIR = path.join(ROOT, "reports");
const OUTPUT = path.join(ROOT, "index.html");

const TIMESTAMP_RE = /(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/;

function extractTitle(html) {
  const title = html.match(/<title>([\s\S]*?)<\/title>/i);
  if (title) return decodeEntities(title[1].trim());
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1) return decodeEntities(h1[1].replace(/<[^>]+>/g, "").trim());
  return null;
}

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseTimestamp(name) {
  const m = name.match(TIMESTAMP_RE);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
}

async function collectReports() {
  let entries = [];
  try {
    entries = await readdir(REPORTS_DIR, { withFileTypes: true });
  } catch {
    return [];
  }

  const reports = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.toLowerCase().endsWith(".html")) continue;
    if (entry.name.toLowerCase() === "index.html") continue;

    const filePath = path.join(REPORTS_DIR, entry.name);
    const [html, stats] = await Promise.all([
      readFile(filePath, "utf8"),
      stat(filePath),
    ]);

    const ts = parseTimestamp(entry.name);
    reports.push({
      file: entry.name,
      href: `reports/${encodeURIComponent(entry.name)}`,
      title: extractTitle(html) || entry.name.replace(/\.html$/i, ""),
      timestamp: ts ? ts.toISOString() : null,
      modified: stats.mtime.toISOString(),
      size: stats.size,
    });
  }

  reports.sort((a, b) => {
    const at = a.timestamp || a.modified;
    const bt = b.timestamp || b.modified;
    return bt.localeCompare(at);
  });

  return reports;
}

function renderHtml(reports) {
  const data = JSON.stringify(reports);
  const generatedAt = new Date().toISOString();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Test Reports</title>
<style>
  :root {
    --bg: #0b1020;
    --bg-soft: #121933;
    --card: #161f3d;
    --border: #25305a;
    --text: #e7ecf6;
    --muted: #9aa6c6;
    --accent: #5b8cff;
    --accent-soft: rgba(91, 140, 255, 0.15);
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    background: radial-gradient(1200px 600px at 80% -10%, #1b2547 0%, var(--bg) 55%);
    color: var(--text);
    min-height: 100vh;
  }
  .wrap { max-width: 920px; margin: 0 auto; padding: 48px 24px 80px; }
  header { margin-bottom: 28px; }
  h1 { font-size: 28px; margin: 0 0 6px; letter-spacing: -0.02em; }
  .sub { color: var(--muted); font-size: 14px; }
  .toolbar { margin: 24px 0 16px; display: flex; gap: 12px; align-items: center; }
  input[type="search"] {
    flex: 1;
    background: var(--bg-soft);
    border: 1px solid var(--border);
    color: var(--text);
    padding: 12px 14px;
    border-radius: 10px;
    font-size: 15px;
    outline: none;
  }
  input[type="search"]:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
  .count { color: var(--muted); font-size: 13px; white-space: nowrap; }
  ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; }
  li a {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    text-decoration: none;
    color: inherit;
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 16px 18px;
    transition: border-color 0.15s ease, transform 0.05s ease;
  }
  li a:hover { border-color: var(--accent); }
  li a:active { transform: translateY(1px); }
  .r-title { font-size: 16px; font-weight: 600; margin: 0 0 4px; }
  .r-meta { color: var(--muted); font-size: 12.5px; display: flex; gap: 12px; flex-wrap: wrap; }
  .chev { color: var(--muted); font-size: 20px; }
  .empty { color: var(--muted); text-align: center; padding: 48px 0; }
  footer { margin-top: 40px; color: var(--muted); font-size: 12px; text-align: center; }
  code { background: var(--bg-soft); padding: 2px 6px; border-radius: 6px; font-size: 12px; }
</style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>Test Reports</h1>
      <div class="sub">Static archive of HTML reports from <code>/reports</code>.</div>
    </header>

    <div class="toolbar">
      <input id="search" type="search" placeholder="Filter reports…" autocomplete="off" />
      <span class="count" id="count"></span>
    </div>

    <ul id="list"></ul>
    <div class="empty" id="empty" hidden>No reports found.</div>

    <footer>Generated ${generatedAt} · ${reports.length} report(s)</footer>
  </div>

  <noscript>
    <div class="wrap">
      <ul>
        ${reports
          .map(
            (r) =>
              `<li><a href="${r.href}">${escapeHtml(r.title)} — ${escapeHtml(r.file)}</a></li>`,
          )
          .join("\n        ")}
      </ul>
    </div>
  </noscript>

  <script id="reports-data" type="application/json">${data}</script>
  <script>
    const reports = JSON.parse(document.getElementById("reports-data").textContent);
    const list = document.getElementById("list");
    const empty = document.getElementById("empty");
    const count = document.getElementById("count");
    const search = document.getElementById("search");

    const fmt = (iso) => {
      if (!iso) return "";
      try {
        return new Date(iso).toLocaleString(undefined, {
          year: "numeric", month: "short", day: "2-digit",
          hour: "2-digit", minute: "2-digit",
        });
      } catch { return iso; }
    };
    const fmtSize = (bytes) => {
      if (!bytes && bytes !== 0) return "";
      const units = ["B", "KB", "MB", "GB"];
      let i = 0, n = bytes;
      while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
      return n.toFixed(n < 10 && i > 0 ? 1 : 0) + " " + units[i];
    };

    function render(items) {
      list.innerHTML = "";
      empty.hidden = items.length > 0;
      count.textContent = items.length + (items.length === 1 ? " report" : " reports");
      for (const r of items) {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = r.href;
        const meta = [fmt(r.timestamp || r.modified), fmtSize(r.size), r.file]
          .filter(Boolean)
          .map((m) => '<span>' + escapeHtml(m) + '</span>')
          .join("");
        a.innerHTML =
          '<div><div class="r-title">' + escapeHtml(r.title) + '</div>' +
          '<div class="r-meta">' + meta + '</div></div>' +
          '<span class="chev">›</span>';
        li.appendChild(a);
        list.appendChild(li);
      }
    }

    function escapeHtml(s) {
      return String(s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    search.addEventListener("input", () => {
      const q = search.value.trim().toLowerCase();
      render(
        !q
          ? reports
          : reports.filter(
              (r) =>
                r.title.toLowerCase().includes(q) ||
                r.file.toLowerCase().includes(q),
            ),
      );
    });

    render(reports);
  </script>
</body>
</html>
`;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const reports = await collectReports();
await writeFile(OUTPUT, renderHtml(reports), "utf8");
console.log(`Generated ${path.relative(ROOT, OUTPUT)} with ${reports.length} report(s).`);
