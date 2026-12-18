/* Ravi Digital Marketing – Free SEO Audit
   Client-side audit: fetches the page HTML (via CORS-friendly readers) and
   Google PageSpeed Insights, runs 50+ checks, grades each category A+..F.
   Shows what is wrong; fixes are offered by email. One free audit per visitor. */
(function () {
  var CFG = window.SITE_CONFIG || {};
  var EMAIL = CFG.EMAIL || "ravichaurasia@seoravi.me";
  var STORE = "rdm_free_audit_v1";

  var form = document.getElementById("auditForm");
  if (!form) return;
  var input = document.getElementById("siteUrl");
  var btn = document.getElementById("auditBtn");
  var statusEl = document.getElementById("auditStatus");
  var progress = document.getElementById("auditProgress");
  var progSteps = document.getElementById("progSteps");
  var reportEl = document.getElementById("auditReport");

  // ---------- helpers ----------
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function setStatus(h, err) { statusEl.innerHTML = h; statusEl.className = "status" + (err ? " err" : ""); }
  function normalise(u) {
    u = (u || "").trim(); if (!u) return null;
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    try { var x = new URL(u); if (!/\./.test(x.hostname)) return null; return x.href; } catch (e) { return null; }
  }
  function timeout(p, ms) { return Promise.race([p, new Promise(function (_, r) { setTimeout(function () { r(new Error("timeout")); }, ms); })]); }
  function getCookie(n) { var m = (document.cookie || "").match(new RegExp("(?:^|; )" + n + "=([^;]*)")); return m ? decodeURIComponent(m[1]) : null; }

  // fetch raw text of any URL through CORS-friendly readers. Resolves {ok, status, text}
  function fetchText(url) {
    var tries = [];
    if (CFG.API_BASE) tries.push(function () {
      return timeout(fetch(CFG.API_BASE + "/fetch?url=" + encodeURIComponent(url)), 20000)
        .then(function (r) { return r.json(); })
        .then(function (j) { if (!j.status) throw new Error(j.error || "api fetch failed"); return { ok: j.ok, status: j.status, text: j.contents || "" }; });
    });
    tries.push(
      function () {
        return timeout(fetch("https://api.allorigins.win/get?url=" + encodeURIComponent(url)), 15000)
          .then(function (r) { return r.json(); })
          .then(function (j) { var st = j.status && j.status.http_code; if (!st) throw new Error("no status"); return { ok: st < 400, status: st, text: j.contents || "" }; });
      },
      function () {
        return timeout(fetch("https://r.jina.ai/" + url, { headers: { "X-Return-Format": "html", "X-No-Cache": "true" } }), 20000)
          .then(function (r) { return r.text().then(function (t) { return { ok: r.ok, status: r.status, text: t }; }); });
      }
    );
    var i = 0;
    function next(err) {
      if (i >= tries.length) return Promise.reject(err || new Error("fetch failed"));
      return tries[i++]().catch(next);
    }
    return next();
  }

  function runPSI(url) {
    var cats = ["PERFORMANCE", "ACCESSIBILITY", "BEST_PRACTICES", "SEO"];
    var api = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=" + encodeURIComponent(url) + "&strategy=mobile" +
      cats.map(function (c) { return "&category=" + c; }).join("") + (CFG.PSI_API_KEY ? "&key=" + encodeURIComponent(CFG.PSI_API_KEY) : "");
    return timeout(fetch(api).then(function (r) { return r.json(); }), 90000).then(function (d) {
      if (d.error) throw new Error(d.error.message); return d.lighthouseResult;
    });
  }


  // ---------- device fingerprint (stays the same in incognito and on VPN) ----------
  function hash(str) { var h1 = 0x811c9dc5, h2 = 0x1b873593; for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822507); } return ((h1 >>> 0).toString(16) + (h2 >>> 0).toString(16)); }
  function fingerprints() {
    var n = navigator, s = screen, gl = "", gpu = "";
    try { var c = document.createElement("canvas").getContext("webgl"); var d = c.getExtension("WEBGL_debug_renderer_info"); gl = c.getParameter(c.VERSION); gpu = d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : ""; } catch (e) {}
    var tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {}
    var stable = [n.platform, n.hardwareConcurrency, n.deviceMemory, n.maxTouchPoints, s.width + "x" + s.height, s.colorDepth, window.devicePixelRatio, tz, (n.languages || [n.language]).join(","), gpu, gl].join("|");
    var cv = "";
    try { var k = document.createElement("canvas"); k.width = 220; k.height = 40; var x = k.getContext("2d"); x.textBaseline = "top"; x.font = "16px Arial"; x.fillStyle = "#f60"; x.fillRect(0, 0, 100, 20); x.fillStyle = "#069"; x.fillText("Ravi SEO audit ✓", 4, 4); cv = k.toDataURL(); } catch (e) {}
    return { fp: hash(stable), fp2: hash(stable + "|" + cv + "|" + n.userAgent) };
  }
  function apiPost(p, data) {
    if (!CFG.API_BASE) return Promise.resolve(null);
    return timeout(fetch(CFG.API_BASE + p, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(data) }), 8000)
      .then(function (r) { return r.json(); }).catch(function () { return null; });
  }

  // ---------- progress UI ----------
  var STEPS = ["Fetching your page", "Checking on-page SEO", "Testing speed and Core Web Vitals", "Checking robots.txt, sitemap and llms.txt", "Analysing social, links and AI search", "Grading your website"];
  function showProgress() {
    progress.hidden = false;
    progSteps.innerHTML = STEPS.map(function (s, i) { return '<li data-i="' + i + '">' + esc(s) + "</li>"; }).join("");
  }
  function stepDone(i) {
    var li = progSteps.querySelector('[data-i="' + i + '"]'); if (li) li.className = "done";
    var bar = progress.querySelector(".bar i"); if (bar) bar.style.width = Math.round(((i + 1) / STEPS.length) * 100) + "%";
  }

  // ---------- analysis ----------
  var STOP = "a,about,above,after,again,all,am,an,and,any,are,as,at,be,because,been,before,being,below,between,both,but,by,can,could,did,do,does,doing,down,during,each,few,for,from,further,get,got,had,has,have,having,he,her,here,hers,him,his,how,i,if,in,into,is,it,its,just,me,more,most,my,no,nor,not,now,of,off,on,once,only,or,other,our,ours,out,over,own,same,she,should,so,some,such,than,that,the,their,them,then,there,these,they,this,those,through,to,too,under,until,up,very,was,we,were,what,when,where,which,while,who,whom,why,will,with,you,your,yours,also,us,new,one,use,see,like,may,make,many,much,well,way,even,back,any,via,per,let,yes,get,go".split(",");

  function analyse(url, html, extras, lh) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var host = new URL(url).hostname.replace(/^www\./, "");
    var checks = [];
    function add(cat, name, status, msg, detail, prio) { checks.push({ cat: cat, name: name, status: status, msg: msg, detail: detail || "", prio: prio || (status === "fail" ? "High" : status === "warn" ? "Medium" : "") }); }
    function meta(n) { var m = doc.querySelector('meta[name="' + n + '" i]') || doc.querySelector('meta[property="' + n + '" i]'); return m ? (m.getAttribute("content") || "").trim() : ""; }

    // text
    var bodyClone = doc.body ? doc.body.cloneNode(true) : doc.createElement("body");
    bodyClone.querySelectorAll("script,style,noscript,svg,template").forEach(function (n) { n.remove(); });
    var text = (bodyClone.textContent || "").replace(/\s+/g, " ").trim();
    var words = text ? text.split(" ").filter(function (w) { return /[a-z0-9\u0900-\u097F]/i.test(w); }) : [];

    // ===== On-Page SEO =====
    var title = doc.title ? doc.title.trim() : "";
    if (!title) add("On-Page SEO", "Title Tag", "fail", "Your page has no Title Tag.", "", "High");
    else if (title.length >= 50 && title.length <= 60) add("On-Page SEO", "Title Tag", "pass", "Your Title Tag is a good length.", title + " · Length: " + title.length);
    else add("On-Page SEO", "Title Tag", "warn", "You have a Title Tag, but ideally it should be between 50 and 60 characters.", title + " · Length: " + title.length, "Medium");

    var desc = meta("description");
    if (!desc) add("On-Page SEO", "Meta Description", "fail", "Your page has no Meta Description.", "", "High");
    else if (desc.length >= 120 && desc.length <= 160) add("On-Page SEO", "Meta Description", "pass", "Your Meta Description is a good length.", desc + " · Length: " + desc.length);
    else add("On-Page SEO", "Meta Description", "warn", "You have a Meta Description, but ideally it should be between 120 and 160 characters.", desc + " · Length: " + desc.length, "Medium");

    var serp = { title: title, desc: desc, url: url };

    var h = {}; for (var k = 1; k <= 6; k++) h[k] = doc.querySelectorAll("h" + k).length;
    var h1s = Array.prototype.map.call(doc.querySelectorAll("h1"), function (e) { return e.textContent.replace(/\s+/g, " ").trim(); });
    if (h[1] === 1) add("On-Page SEO", "H1 Header Tag", "pass", "Your page has exactly one H1 tag.", h1s[0]);
    else if (h[1] === 0) add("On-Page SEO", "H1 Header Tag", "fail", "Your page has no H1 tag.", "", "High");
    else add("On-Page SEO", "H1 Header Tag", "warn", "Your page has " + h[1] + " H1 tags. Use only one.", h1s.join(" | "), "Medium");
    var hTable = [2, 3, 4, 5, 6].map(function (n) { return "H" + n + ": " + h[n]; }).join(" · ");
    add("On-Page SEO", "H2–H6 Header Tags", h[2] > 0 ? "pass" : "warn", h[2] > 0 ? "Your page uses multiple levels of header tags." : "Your page is not using H2 subheadings.", hTable, "Low");

    var levels = Array.prototype.map.call(doc.querySelectorAll("h1,h2,h3,h4,h5,h6"), function (e) { return { l: +e.tagName[1], t: e.textContent.trim() }; });
    var skipped = 0, empty = 0, prev = 0;
    levels.forEach(function (x) { if (!x.t) empty++; if (prev && x.l > prev + 1) skipped++; prev = x.l; });
    add("On-Page SEO", "Heading Structure", skipped || empty ? "warn" : "pass", skipped || empty ? "Heading structure has " + skipped + " skipped level(s) and " + empty + " empty heading(s)." : "Your headings are well structured, with no skipped levels or empty headings.", "", "Low");

    // keywords
    var freq = {};
    words.forEach(function (w) { w = w.toLowerCase().replace(/[^a-z0-9\u0900-\u097F-]/g, ""); if (w.length > 2 && STOP.indexOf(w) < 0 && !/^\d+$/.test(w)) freq[w] = (freq[w] || 0) + 1; });
    var top = Object.keys(freq).sort(function (a, b) { return freq[b] - freq[a]; }).slice(0, 6);
    var headText = (title + " " + desc + " " + levels.map(function (x) { return x.t; }).join(" ")).toLowerCase();
    var inTags = top.filter(function (w) { return headText.indexOf(w) >= 0; }).length;
    add("On-Page SEO", "Keyword Consistency", top.length && inTags >= Math.ceil(top.length / 2) ? "pass" : "warn",
      top.length && inTags >= Math.ceil(top.length / 2) ? "Your main keywords are distributed well across important HTML tags." : "Your main keywords are not well distributed across your title, description and headings.",
      top.map(function (w) { return w + " (" + freq[w] + ")"; }).join(", "), "Medium");

    var wc = words.length;
    add("On-Page SEO", "Amount of Content", wc >= 500 ? "pass" : wc >= 300 ? "warn" : "fail", wc >= 500 ? "Your page has a good amount of text content." : "Your page has a low volume of text, which search engines may see as thin content.", "Word count: " + wc, wc >= 300 ? "Low" : "Medium");

    var imgs = doc.querySelectorAll("img"), noAlt = 0;
    imgs.forEach(function (i) { if (!i.hasAttribute("alt")) noAlt++; });
    add("On-Page SEO", "Image Alt Attributes", noAlt ? "fail" : "pass", noAlt ? noAlt + " of " + imgs.length + " images are missing Alt attributes." : "You have no images missing Alt attributes.", "Images found: " + imgs.length, "Medium");

    var canon = doc.querySelector('link[rel="canonical" i]');
    add("On-Page SEO", "Canonical Tag", canon ? "pass" : "warn", canon ? "Your page is using a Canonical Tag." : "Your page has no Canonical Tag.", canon ? canon.getAttribute("href") : "", "Medium");

    var lang = doc.documentElement.getAttribute("lang");
    var hreflang = doc.querySelectorAll('link[rel="alternate"][hreflang]').length;
    add("On-Page SEO", "Language & Hreflang", lang ? "pass" : "warn", lang ? "Your page declares its language" + (hreflang ? " and uses Hreflang." : ". Hreflang is not used (only needed for multi-language sites).") : "Your page does not declare a Lang attribute.", lang ? "Declared: " + lang : "", "Low");

    var isHttps = /^https:/i.test(lh ? (lh.finalDisplayedUrl || lh.finalUrl || url) : url);
    add("On-Page SEO", "SSL Enabled", isHttps ? "pass" : "fail", isHttps ? "Your website has SSL (HTTPS) enabled." : "Your website is not using HTTPS.", "", "High");

    var robotsMeta = meta("robots").toLowerCase();
    add("On-Page SEO", "Noindex Tag", /noindex/.test(robotsMeta) ? "fail" : "pass", /noindex/.test(robotsMeta) ? "Your page uses a Noindex tag, so search engines will not index it." : "Your page is not blocked by a Noindex tag.", robotsMeta, "High");

    var rob = extras.robots;
    var robotsOk = rob && rob.ok && /user-agent/i.test(rob.text);
    add("On-Page SEO", "Robots.txt", robotsOk ? "pass" : "warn", robotsOk ? "Your website has a robots.txt file." : "We could not find a robots.txt file.", robotsOk ? new URL("/robots.txt", url).href : "", "Medium");
    var blockedAll = robotsOk && /user-agent:\s*\*[\s\S]*?disallow:\s*\/\s*($|\n)/i.test(rob.text);
    add("On-Page SEO", "Search Engines Blocked", blockedAll ? "fail" : "pass", blockedAll ? "Your robots.txt appears to block all search engines." : "Your page is crawlable by major search engines.", "", "High");

    var sm = extras.sitemap;
    var smOk = sm && sm.ok && /<(urlset|sitemapindex)/i.test(sm.text);
    add("On-Page SEO", "XML Sitemap", smOk ? "pass" : "warn", smOk ? "Your website has an XML sitemap." : "We could not find an XML sitemap.", smOk ? extras.sitemapUrl : "", "Medium");

    var raw = html.toLowerCase();
    var analytics = [];
    if (/gtag\(|googletagmanager\.com|google-analytics\.com/.test(raw)) analytics.push("Google Analytics / GTM");
    if (/clarity\.ms/.test(raw)) analytics.push("Microsoft Clarity");
    if (/plausible\.io/.test(raw)) analytics.push("Plausible");
    if (/static\.hotjar\.com/.test(raw)) analytics.push("Hotjar");
    if (/matomo|piwik/.test(raw)) analytics.push("Matomo");
    if (/umami/.test(raw)) analytics.push("Umami");
    add("On-Page SEO", "Analytics", analytics.length ? "pass" : "warn", analytics.length ? "Analytics tracking detected." : "We could not detect an analytics tool on your page.", analytics.join(", "), "Low");

    var ld = doc.querySelectorAll('script[type="application/ld+json"]'), types = [];
    ld.forEach(function (s) { try { var j = JSON.parse(s.textContent); (Array.isArray(j) ? j : (j["@graph"] || [j])).forEach(function (o) { if (o && o["@type"]) types = types.concat(o["@type"]); }); } catch (e) {} });
    var micro = doc.querySelectorAll("[itemtype]").length;
    add("On-Page SEO", "Schema.org Structured Data", types.length || micro ? "pass" : "warn", types.length || micro ? "You are using structured data on your page." : "No Schema.org structured data found.", types.join(", ") + (micro ? (types.length ? ", " : "") + "Microdata" : ""), "Medium");

    var path = new URL(url).pathname;
    add("On-Page SEO", "Friendly URL", /[A-Z_?=&%]/.test(path) || path.length > 100 ? "warn" : "pass", /[A-Z_?=&%]/.test(path) || path.length > 100 ? "Your URL is not very readable." : "Your URL is clean and readable.", "", "Low");

    var fav = doc.querySelector('link[rel~="icon" i]');
    add("Usability", "Favicon", fav ? "pass" : "warn", fav ? "Your page has a favicon." : "No favicon was found.", "", "Low");

    // ===== GEO (AI Search) =====
    var llms = extras.llms;
    var llmsOk = llms && llms.ok && llms.text && !/<html/i.test(llms.text);
    add("GEO", "llms.txt", llmsOk ? "pass" : "warn", llmsOk ? "Your site has an llms.txt file for AI search engines." : "We could not find an llms.txt file.", "", "Low");
    var aiBots = ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended", "CCBot"];
    var aiBlocked = robotsOk ? aiBots.filter(function (b) { return new RegExp("user-agent:\\s*" + b + "[\\s\\S]*?disallow:\\s*/\\s*(\\n|$)", "i").test(rob.text); }) : [];
    add("GEO", "AI Crawlers Access", aiBlocked.length ? "warn" : "pass", aiBlocked.length ? "Your robots.txt blocks some AI crawlers." : "Your robots.txt allows the major AI crawlers.", aiBlocked.join(", "), "Medium");
    var idTypes = types.filter(function (t) { return /Organization|Person|LocalBusiness|ProfessionalService|Corporation|Store/i.test(t); });
    add("GEO", "Identity Schema", idTypes.length ? "pass" : "warn", idTypes.length ? "Organization or Person schema found." : "No Organization or Person schema found to describe who you are.", idTypes.join(", "), "Medium");
    add("GEO", "Content Readable Without JavaScript", wc >= 150 ? "pass" : "warn", wc >= 150 ? "Your main content is in the HTML, so AI crawlers can read it." : "Little content is visible without JavaScript, which AI crawlers may miss.", "Words in HTML: " + wc, "Medium");

    // ===== Links =====
    var aTags = Array.prototype.slice.call(doc.querySelectorAll("a[href]"));
    var internal = 0, extFollow = 0, extNofollow = 0, generic = 0, social = {};
    aTags.forEach(function (a) {
      var href = a.getAttribute("href"); if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) return;
      var u; try { u = new URL(href, url); } catch (e) { return; }
      var t = a.textContent.trim().toLowerCase();
      if (/^(click here|here|read more|more|learn more|link)$/.test(t)) generic++;
      var hn = u.hostname.replace(/^www\./, "");
      if (hn === host) internal++;
      else { if (/nofollow/i.test(a.getAttribute("rel") || "")) extNofollow++; else extFollow++; }
      if (/facebook\.com/.test(hn)) social.Facebook = 1;
      if (/(^|\.)x\.com$|twitter\.com/.test(hn)) social["X (Twitter)"] = 1;
      if (/instagram\.com/.test(hn)) social.Instagram = 1;
      if (/youtube\.com|youtu\.be/.test(hn)) social.YouTube = 1;
      if (/linkedin\.com/.test(hn)) social.LinkedIn = 1;
    });
    var totalLinks = internal + extFollow + extNofollow;
    add("Links", "On-Page Link Structure", internal > 0 ? "pass" : "warn", "We found " + totalLinks + " links on your page.", "Internal: " + internal + " · External follow: " + extFollow + " · External nofollow: " + extNofollow, "Low");
    add("Links", "Descriptive Anchor Text", generic ? "warn" : "pass", generic ? generic + " links use generic text like \"click here\"." : "Your links use descriptive anchor text.", "", "Low");
    add("Links", "Backlink Profile", "warn", "Backlinks are a top ranking factor. A full backlink analysis (domain strength, referring domains, toxic links) is included in the detailed report.", "Email me to get your backlink report", "High");

    // ===== Social =====
    var og = ["og:title", "og:description", "og:image", "og:url"].filter(function (n) { return meta(n); });
    add("Social", "Open Graph Tags", og.length === 4 ? "pass" : og.length ? "warn" : "fail", og.length === 4 ? "Your page has complete Open Graph tags for social sharing." : "Your Open Graph tags are " + (og.length ? "incomplete" : "missing") + ", so shares on Facebook/WhatsApp/LinkedIn look poor.", "Found: " + (og.join(", ") || "none"), og.length ? "Low" : "Medium");
    var tw = meta("twitter:card");
    add("Social", "X (Twitter) Cards", tw ? "pass" : "warn", tw ? "Your page has X (Twitter) Card tags." : "Your page has no X (Twitter) Card tags.", tw, "Low");
    ["Facebook", "X (Twitter)", "Instagram", "YouTube", "LinkedIn"].forEach(function (s) {
      add("Social", s + " Profile", social[s] ? "pass" : "warn", social[s] ? "Your page links to a " + s + " profile." : "No " + s + " profile linked from your page.", "", "Low");
    });
    var fbPixel = /fbq\(|connect\.facebook\.net/.test(raw);
    add("Social", "Facebook Pixel", fbPixel ? "pass" : "warn", fbPixel ? "Facebook Pixel detected." : "No Facebook Pixel detected (useful for ads retargeting).", "", "Low");

    // ===== Usability =====
    var vp = meta("viewport");
    add("Usability", "Mobile Viewport", /width=device-width/.test(vp) ? "pass" : "fail", /width=device-width/.test(vp) ? "Your page has a mobile viewport, so it renders well on phones." : "Your page has no mobile viewport tag.", vp, "High");
    var iframes = doc.querySelectorAll("iframe").length;
    add("Usability", "iFrames", iframes ? "warn" : "pass", iframes ? "Your page uses " + iframes + " iframe(s), which search engines may not read." : "Your page does not use iframes.", "", "Low");
    var flash = doc.querySelectorAll('object,embed[type*="flash"]').length;
    add("Usability", "Flash", flash ? "fail" : "pass", flash ? "Your page uses Flash, which no browser supports." : "No Flash used.", "", "Medium");
    var plainEmails = (text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).length;
    add("Usability", "Plain Text Emails", plainEmails ? "warn" : "pass", plainEmails ? "Your page shows email addresses in plain text, which spam bots can collect." : "No plain-text email addresses found.", "", "Low");

    // ===== Performance + Usability from Lighthouse =====
    var psi = null;
    if (lh) {
      var c = lh.categories, A = lh.audits;
      function sc(k) { return c[k] && c[k].score != null ? Math.round(c[k].score * 100) : null; }
      psi = { perf: sc("performance"), a11y: sc("accessibility"), bp: sc("best-practices"), seo: sc("seo") };
      function metric(id, label, good, ok) {
        var a = A[id]; if (!a || a.numericValue == null) return;
        var v = a.numericValue, st = v <= good ? "pass" : v <= ok ? "warn" : "fail";
        add("Performance", label, st, st === "pass" ? label + " is fast." : label + " is slower than recommended.", a.displayValue || "", st === "fail" ? "High" : "Medium");
      }
      metric("first-contentful-paint", "First Contentful Paint", 1800, 3000);
      metric("largest-contentful-paint", "Largest Contentful Paint", 2500, 4000);
      metric("total-blocking-time", "Total Blocking Time", 200, 600);
      metric("speed-index", "Speed Index", 3400, 5800);
      if (A["cumulative-layout-shift"]) { var cls = A["cumulative-layout-shift"].numericValue; add("Performance", "Cumulative Layout Shift", cls <= 0.1 ? "pass" : cls <= 0.25 ? "warn" : "fail", cls <= 0.1 ? "Your page layout is stable while loading." : "Your page layout shifts while loading.", A["cumulative-layout-shift"].displayValue, "Medium"); }
      if (A["total-byte-weight"]) { var kb = A["total-byte-weight"].numericValue / 1024; add("Performance", "Page Size", kb <= 2048 ? "pass" : kb <= 4096 ? "warn" : "fail", kb <= 2048 ? "Your page size is reasonable." : "Your page is heavy and loads slowly on mobile data.", (kb / 1024).toFixed(2) + " MB", "Medium"); }
      if (A["network-requests"] && A["network-requests"].details) { var n = (A["network-requests"].details.items || []).length; add("Performance", "Number of Requests", n <= 60 ? "pass" : n <= 100 ? "warn" : "fail", n <= 60 ? "Your page makes a reasonable number of requests." : "Your page makes too many requests.", n + " requests", "Low"); }
      // every other failing Lighthouse performance / best-practice / a11y opportunity, title only
      var seen = {};
      [["performance", "Performance"], ["best-practices", "Usability"], ["accessibility", "Usability"]].forEach(function (pair) {
        var cat = c[pair[0]]; if (!cat) return;
        cat.auditRefs.forEach(function (ref) {
          var a = A[ref.id]; if (!a || seen[ref.id] || a.score === null || a.score >= 0.9) return;
          if (/^(first-contentful-paint|largest-contentful-paint|total-blocking-time|speed-index|cumulative-layout-shift|interactive|max-potential-fid)$/.test(ref.id)) return;
          if (a.scoreDisplayMode === "informative" || a.scoreDisplayMode === "manual" || a.scoreDisplayMode === "notApplicable") return;
          seen[ref.id] = 1;
          add(pair[1], a.title.replace(/`/g, ""), a.score < 0.5 ? "fail" : "warn", pair[0] === "accessibility" ? "Accessibility issue found." : pair[0] === "best-practices" ? "Best-practice issue found." : "Speed opportunity found.", a.displayValue || "", ref.weight >= 3 && a.score < 0.5 ? "Medium" : "Low");
        });
      });
      add("Usability", "Accessibility Score", psi.a11y >= 90 ? "pass" : psi.a11y >= 70 ? "warn" : "fail", "Google Lighthouse accessibility score.", psi.a11y + " / 100", "Medium");
      if (lh.audits["final-screenshot"] && lh.audits["final-screenshot"].details) psi.shot = lh.audits["final-screenshot"].details.data;
    } else {
      var scripts = doc.querySelectorAll("head script[src]:not([async]):not([defer]):not([type=module])").length;
      var css = doc.querySelectorAll('link[rel="stylesheet" i]').length;
      add("Performance", "Render-Blocking Resources", scripts + css > 4 ? "warn" : "pass", scripts + css > 4 ? "Your page loads several render-blocking files." : "Few render-blocking files.", scripts + " scripts, " + css + " stylesheets", "Low");
      var kb2 = html.length / 1024;
      add("Performance", "HTML Size", kb2 <= 100 ? "pass" : "warn", kb2 <= 100 ? "Your HTML is a reasonable size." : "Your HTML is large.", kb2.toFixed(1) + " KB", "Low");
    }

    // ===== grades =====
    var CATS = ["On-Page SEO", "Performance", "Usability", "Social", "Links", "GEO"];
    var W = { High: 3, Medium: 2, Low: 1, "": 2 };
    var grades = {};
    CATS.forEach(function (cat) {
      var list = checks.filter(function (x) { return x.cat === cat; });
      var tot = 0, got = 0;
      list.forEach(function (x) { var w = x.status === "pass" ? 2 : W[x.prio] || 1; tot += w; got += x.status === "pass" ? w : x.status === "warn" ? w * 0.5 : 0; });
      var pct = tot ? (got / tot) * 100 : 0;
      if (cat === "Performance" && psi && psi.perf != null) pct = pct * 0.4 + psi.perf * 0.6;
      if (cat === "Links") pct = Math.min(pct, 70); // no backlink data yet
      if (cat === "Performance" && !psi) pct = Math.min(pct, 70); // no live speed test
      grades[cat] = Math.round(pct);
    });
    var overall = Math.round(grades["On-Page SEO"] * 0.3 + grades.Performance * 0.2 + grades.Usability * 0.15 + grades.Links * 0.15 + grades.Social * 0.1 + grades.GEO * 0.1);
    return { url: url, date: new Date().toISOString(), checks: checks, grades: grades, overall: overall, serp: serp, psi: psi, wc: wc, keywords: top.map(function (w) { return [w, freq[w]]; }) };
  }

  function letter(p) {
    var t = [[95, "A+"], [88, "A"], [82, "A-"], [76, "B+"], [70, "B"], [64, "B-"], [58, "C+"], [52, "C"], [46, "C-"], [40, "D+"], [34, "D"], [28, "D-"]];
    for (var i = 0; i < t.length; i++) if (p >= t[i][0]) return t[i][1];
    return "F";
  }
  function gcol(p) { return p >= 82 ? "var(--accent)" : p >= 58 ? "var(--warn)" : "var(--bad)"; }
  function verdict(p) { return p >= 88 ? "is very good" : p >= 70 ? "is good, but could be better" : p >= 52 ? "needs improvement" : "needs urgent attention"; }

  // ---------- render ----------
  var CAT_ORDER = ["On-Page SEO", "Performance", "Usability", "Social", "Links", "GEO"];
  var CAT_LABEL = { "GEO": "AI Search (GEO)" };
  function render(r, readOnly) {
    var hostName = new URL(r.url).hostname;
    var issues = r.checks.filter(function (c) { return c.status !== "pass"; });
    var prioRank = { High: 0, Medium: 1, Low: 2 };
    issues.sort(function (a, b) { return (prioRank[a.prio] || 1) - (prioRank[b.prio] || 1); });
    var passed = r.checks.length - issues.length;

    var mailBody = "Hi Ravi,\n\nI ran the free SEO audit for " + r.url + ".\n\nOverall grade: " + letter(r.overall) + " (" + r.overall + "/100)\n" +
      CAT_ORDER.map(function (c) { return (CAT_LABEL[c] || c) + ": " + letter(r.grades[c]); }).join("\n") +
      "\nIssues found: " + issues.length + "\n\nPlease send me the full fix plan and your price.\n\nName:\nPhone (optional):\n";
    var mailHref = "mailto:" + EMAIL + "?subject=" + encodeURIComponent("SEO fixes for " + hostName) + "&body=" + encodeURIComponent(mailBody);

    var h = "";
    h += '<div class="rep-head"><div class="big-grade" style="--c:' + gcol(r.overall) + '"><b>' + letter(r.overall) + '</b><small>' + r.overall + '/100</small></div>' +
      '<div><p class="muted small">SEO Audit for</p><h3 class="rep-url">' + esc(hostName) + '</h3><p>Your website ' + verdict(r.overall) + '. We ran ' + r.checks.length + ' checks: <strong>' + passed + ' passed</strong>, <strong class="bad">' + issues.length + ' need attention</strong>.</p>' +
      '<p class="muted small">Report generated ' + esc(new Date(r.date).toLocaleString()) + '</p></div></div>';

    h += '<div class="cat-grid">' + CAT_ORDER.map(function (c) {
      return '<a class="cat" href="#rep-' + c.replace(/\W+/g, "") + '" style="--c:' + gcol(r.grades[c]) + '"><b>' + letter(r.grades[c]) + '</b><span>' + esc(CAT_LABEL[c] || c) + "</span></a>";
    }).join("") + "</div>";

    if (r.psi && r.psi.shot) h += '<div class="shot"><img src="' + r.psi.shot + '" alt="Mobile preview of ' + esc(hostName) + '" loading="lazy"><p class="muted small">How your page looks on mobile</p></div>';

    h += '<div class="fix"><p><strong>Want all ' + issues.length + ' issues fixed?</strong> The step-by-step fix plan, backlink analysis and keyword research come in my detailed report. Email me and I\'ll get back within 24 hours.</p><a class="btn" href="' + mailHref + '">Email me for fixes</a></div>';

    h += '<h3 class="sec-title">Recommendations <span class="pill">' + issues.length + '</span></h3><ul class="recs">' +
      issues.map(function (c) { return '<li><span class="rec-name">' + esc(c.name) + '</span><span class="rec-cat">' + esc(CAT_LABEL[c.cat] || c.cat) + '</span><span class="prio p-' + (c.prio || "Low") + '">' + esc(c.prio || "Low") + "</span></li>"; }).join("") + "</ul>";

    CAT_ORDER.forEach(function (cat) {
      var list = r.checks.filter(function (c) { return c.cat === cat; });
      if (!list.length) return;
      var g = r.grades[cat];
      h += '<details class="cat-sec" id="rep-' + cat.replace(/\W+/g, "") + '" open><summary><span class="cg" style="--c:' + gcol(g) + '">' + letter(g) + '</span><span><strong>' + esc(CAT_LABEL[cat] || cat) + '</strong><small>Your ' + esc(CAT_LABEL[cat] || cat) + " " + verdict(g) + "</small></span></summary>";
      if (cat === "On-Page SEO" && r.serp) {
        h += '<div class="serp"><p class="muted small">Google search preview</p><cite>' + esc(r.serp.url) + '</cite><b>' + esc((r.serp.title || "No title").slice(0, 60)) + (r.serp.title && r.serp.title.length > 60 ? "…" : "") + '</b><p>' + esc((r.serp.desc || "No description").slice(0, 158)) + (r.serp.desc && r.serp.desc.length > 158 ? "…" : "") + "</p></div>";
      }
      if (cat === "Performance" && r.psi) {
        h += '<div class="psi">' + [["Performance", r.psi.perf], ["Accessibility", r.psi.a11y], ["Best Practices", r.psi.bp], ["Lighthouse SEO", r.psi.seo]].map(function (x) {
          return '<div style="--c:' + gcol(x[1] || 0) + '"><b>' + (x[1] == null ? "–" : x[1]) + "</b><span>" + x[0] + "</span></div>";
        }).join("") + "</div>";
      }
      if (cat === "Performance" && !r.psi) h += '<p class="muted small">Live speed test was busy, so these are basic checks. Email me for a full speed report.</p>';
      h += '<ul class="checks">' + list.map(function (c) {
        return '<li class="' + c.status + '"><i aria-hidden="true"></i><div><strong>' + esc(c.name) + "</strong><p>" + esc(c.msg) + "</p>" + (c.detail ? '<p class="det">' + esc(c.detail) + "</p>" : "") + "</div></li>";
      }).join("") + "</ul></details>";
    });

    h += '<div class="fix"><p><strong>Need help fixing these?</strong> I fix SEO issues for businesses worldwide. Email me with your audit and I\'ll send a clear plan and price.</p><a class="btn" href="' + mailHref + '">Email me for fixes</a></div>';
    h += '<div class="rep-actions"><button type="button" class="btn btn-ghost" id="printRep">Download as PDF</button></div>';

    reportEl.innerHTML = h;
    reportEl.hidden = false;
    var pr = document.getElementById("printRep"); if (pr) pr.onclick = function () { window.print(); };
  }

  // ---------- one free audit per visitor ----------
  function saved() { try { var s = localStorage.getItem(STORE); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function save(r) {
    try { localStorage.setItem(STORE, JSON.stringify(r)); } catch (e) {}
    document.cookie = STORE + "=" + encodeURIComponent(r.url) + "; max-age=31536000; path=/; SameSite=Lax";
  }
  function lockForm(r) {
    input.value = r ? new URL(r.url).hostname : ""; input.disabled = true; btn.disabled = true; btn.textContent = "Free audit used";
    setStatus('You have used your free audit' + (r ? " for <strong>" + esc(new URL(r.url).hostname) + "</strong>" : "") + '. Want another site checked or a full report? <a href="mailto:' + EMAIL + '?subject=' + encodeURIComponent("SEO audit request") + '">Email me</a>.');
  }

  var prev = saved();
  if (prev && prev.checks) { lockForm(prev); render(prev, true); }
  else if (getCookie(STORE)) { lockForm(null); }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (saved() || getCookie(STORE)) { lockForm(saved()); return; }
    var url = normalise(input.value);
    if (!url) { setStatus("Please enter a valid website, like example.com", true); return; }
    btn.disabled = true; reportEl.hidden = true; setStatus("");
    var ids = fingerprints();
    apiPost("/check", ids).then(function (chk) {
      if (chk && chk.allowed === false) { save({ url: url, blocked: true }); lockForm(null); return; }
      startAudit(url, ids);
    });
  });

  function startAudit(url, ids) {
    showProgress();
    var origin = new URL(url).origin;
    var htmlP = fetchText(url).then(function (r) { stepDone(0); stepDone(1); return r; });
    var psiP = runPSI(url).then(function (x) { stepDone(2); return x; }, function () { stepDone(2); return null; });
    var robotsP = fetchText(origin + "/robots.txt").catch(function () { return null; });
    var extrasP = robotsP.then(function (rob) {
      var smUrl = origin + "/sitemap.xml";
      if (rob && rob.ok) { var m = rob.text.match(/^\s*sitemap:\s*(\S+)/im); if (m) smUrl = m[1]; }
      return Promise.all([fetchText(smUrl).catch(function () { return null; }), fetchText(origin + "/llms.txt").catch(function () { return null; })])
        .then(function (a) { stepDone(3); return { robots: rob, sitemap: a[0], sitemapUrl: smUrl, llms: a[1] }; });
    });

    Promise.all([htmlP, extrasP, psiP]).then(function (res) {
      var page = res[0];
      if (!page || !page.ok || !page.text || page.text.length < 50) throw new Error("We couldn't open that website (status " + (page && page.status) + ").");
      stepDone(4);
      var report = analyse(url, page.text, res[1], res[2]);
      stepDone(5);
      save(report); apiPost("/claim", { fp: ids.fp, fp2: ids.fp2, url: url });
      setTimeout(function () {
        progress.hidden = true; render(report); lockForm(report);
        reportEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 400);
    }).catch(function (err) {
      progress.hidden = true; btn.disabled = false;
      setStatus(esc(err.message || "Something went wrong.") + ' Check the address and try again, or <a href="mailto:' + EMAIL + '?subject=' + encodeURIComponent("Free SEO audit for " + url) + '">email me</a> for a manual audit.', true);
    });
  }
})();
