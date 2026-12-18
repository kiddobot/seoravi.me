// seoravi.me audit API: one free audit per device/IP + page fetcher for the audit tool.
// Node 20+, no dependencies. Data stored in DATA_DIR/claims.json
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const dns = require("dns").promises;
const net = require("net");

const PORT = +process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || "/data";
const SALT = process.env.SALT || "rdm-change-me";
const ORIGINS = (process.env.ALLOWED_ORIGINS || "https://seoravi.me,https://www.seoravi.me").split(",");
const IP_DAYS = +process.env.IP_DAYS || 1; // short: Indian mobile networks share IPs (CGNAT)
const FILE = path.join(DATA_DIR, "claims.json");

fs.mkdirSync(DATA_DIR, { recursive: true });
let db = { fp: {}, ip: {}, log: [] };
try { db = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) {}
let saveT;
function save() { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(FILE, JSON.stringify(db), () => {}), 200); }
const h = (s) => crypto.createHash("sha256").update(SALT + "|" + s).digest("hex").slice(0, 32);

function clientIp(req) {
  const xf = (req.headers["cf-connecting-ip"] || req.headers["x-real-ip"] || (req.headers["x-forwarded-for"] || "").split(",")[0] || req.socket.remoteAddress || "").trim();
  return xf.replace(/^::ffff:/, "");
}
function ipKey(ip) { return net.isIPv6(ip) ? ip.split(":").slice(0, 4).join(":") : ip; } // IPv6 /64

function used(fps, ip) {
  const now = Date.now();
  for (const f of fps) if (f && db.fp[h("fp:" + f)]) return true;
  const ipe = db.ip[h("ip:" + ipKey(ip))];
  return !!(ipe && now - ipe < IP_DAYS * 864e5);
}

function send(res, code, obj, origin, type) {
  const head = { "Content-Type": type || "application/json", "Cache-Control": "no-store" };
  if (origin && ORIGINS.includes(origin)) { head["Access-Control-Allow-Origin"] = origin; head["Vary"] = "Origin"; }
  res.writeHead(code, head);
  res.end(typeof obj === "string" ? obj : JSON.stringify(obj));
}
function body(req) {
  return new Promise((ok) => { let b = ""; req.on("data", (c) => { b += c; if (b.length > 1e5) req.destroy(); }); req.on("end", () => { try { ok(JSON.parse(b || "{}")); } catch (e) { ok({}); } }); });
}

// --- safe fetcher (blocks private networks) ---
function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const l = ip.toLowerCase();
  return l === "::1" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:");
}
async function safeFetch(url, hops = 0) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error("bad protocol");
  const addrs = await dns.lookup(u.hostname, { all: true });
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) throw new Error("blocked host");
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(u, { redirect: "manual", signal: ctrl.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; RaviSEOAudit/1.0; +https://seoravi.me)", "Accept": "text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.8" } });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location") && hops < 5) return safeFetch(new URL(r.headers.get("location"), u).href, hops + 1);
    const buf = Buffer.from(await r.arrayBuffer());
    return { ok: r.ok, status: r.status, finalUrl: u.href, contents: buf.subarray(0, 3e6).toString("utf8") };
  } finally { clearTimeout(t); }
}

http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const u = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") {
    res.writeHead(204, { "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" });
    return res.end();
  }
  try {
    if (u.pathname === "/health") return send(res, 200, { ok: true }, origin);
    if (origin && !ORIGINS.includes(origin)) return send(res, 403, { error: "origin" }, origin);
    const ip = clientIp(req);

    if (u.pathname === "/check" && req.method === "POST") {
      const b = await body(req);
      return send(res, 200, { allowed: !used([b.fp, b.fp2], ip) }, origin);
    }
    if (u.pathname === "/claim" && req.method === "POST") {
      const b = await body(req);
      if (used([b.fp, b.fp2], ip)) return send(res, 403, { allowed: false }, origin);
      const now = Date.now();
      if (b.fp) db.fp[h("fp:" + b.fp)] = now;
      if (b.fp2) db.fp[h("fp:" + b.fp2)] = now;
      db.ip[h("ip:" + ipKey(ip))] = now;
      db.log.push({ t: new Date(now).toISOString(), site: String(b.url || "").slice(0, 200) });
      if (db.log.length > 5000) db.log = db.log.slice(-5000);
      save();
      return send(res, 200, { allowed: true }, origin);
    }
    if (u.pathname === "/fetch" && req.method === "GET") {
      const target = u.searchParams.get("url");
      if (!target) return send(res, 400, { error: "url" }, origin);
      try { return send(res, 200, await safeFetch(target), origin); }
      catch (e) { return send(res, 200, { ok: false, status: 0, error: String(e.message || e) }, origin); }
    }
    send(res, 404, { error: "not found" }, origin);
  } catch (e) { send(res, 500, { error: "server" }, origin); }
}).listen(PORT, () => console.log("audit api on " + PORT));
