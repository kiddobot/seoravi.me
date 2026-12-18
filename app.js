(function () {
  var CFG = window.SITE_CONFIG || {};
  var EMAIL = CFG.EMAIL || "ravichaurasia@seoravi.me";
  document.getElementById("yr").textContent = new Date().getFullYear();

  // ---------- Free SEO audit (scores only) ----------
  var form = document.getElementById("auditForm");
  var input = document.getElementById("siteUrl");
  var btn = document.getElementById("auditBtn");
  var status = document.getElementById("auditStatus");
  var result = document.getElementById("auditResult");
  var CATS = ["seo", "performance", "accessibility", "best-practices"];

  function normalise(u) {
    u = (u || "").trim();
    if (!u) return null;
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    try { var x = new URL(u); if (!x.hostname.includes(".")) return null; return x.href; }
    catch (e) { return null; }
  }
  function colour(v) { return v >= 90 ? "var(--accent)" : v >= 50 ? "var(--warn)" : "var(--bad)"; }
  function setStatus(html, err) { status.innerHTML = html; status.className = "status" + (err ? " err" : ""); }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var url = normalise(input.value);
    if (!url) { setStatus("Please enter a valid website, like example.com", true); return; }
    var strategy = document.getElementById("strategy").value;
    var api = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=" + encodeURIComponent(url) +
      "&strategy=" + strategy + CATS.map(function (c) { return "&category=" + c.toUpperCase().replace("-", "_"); }).join("");
    if (CFG.PSI_API_KEY) api += "&key=" + encodeURIComponent(CFG.PSI_API_KEY);

    btn.disabled = true; result.hidden = true;
    setStatus('<span class="spinner"></span>Checking ' + url.replace(/</g, "") + " … this takes 20–40 seconds.");

    fetch(api).then(function (r) { return r.json(); }).then(function (data) {
      if (data.error) throw new Error(data.error.message || "error");
      var lr = data.lighthouseResult, scores = {}, failed = 0;
      CATS.forEach(function (c) {
        var cat = lr.categories[c];
        scores[c] = cat && cat.score != null ? Math.round(cat.score * 100) : null;
        if (cat) cat.auditRefs.forEach(function (ref) {
          var a = lr.audits[ref.id];
          if (a && a.score !== null && a.score < 0.9 && ref.weight > 0) failed++;
        });
      });
      document.getElementById("resUrl").textContent = lr.finalDisplayedUrl || lr.finalUrl || url;
      document.querySelectorAll(".score").forEach(function (el) {
        var v = scores[el.dataset.key], ring = el.querySelector(".ring");
        ring.style.setProperty("--v", v || 0);
        ring.style.setProperty("--c", v == null ? "var(--muted)" : colour(v));
        ring.querySelector("span").textContent = v == null ? "–" : v;
      });
      document.getElementById("issueCount").textContent = failed
        ? failed + " issues found that are holding your site back."
        : "Nice, your site looks healthy. I can still help you rank higher.";
      var body = "Hi Ravi,\n\nI ran the free audit on " + url + " (" + strategy + ").\n\n" +
        "SEO: " + scores.seo + "\nPerformance: " + scores.performance +
        "\nAccessibility: " + scores.accessibility + "\nBest Practices: " + scores["best-practices"] +
        "\nIssues found: " + failed + "\n\nPlease send me the fixes and your price.\n\nMy name:\nPhone (optional):\n";
      document.getElementById("fixMail").href = "mailto:" + EMAIL +
        "?subject=" + encodeURIComponent("SEO fixes for " + new URL(url).hostname) +
        "&body=" + encodeURIComponent(body);
      setStatus(""); result.hidden = false;
      result.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }).catch(function (err) {
      var msg = String(err.message || err);
      if (/quota|rate|429/i.test(msg)) {
        setStatus('The audit tool is busy right now. Try again in a minute, or <a href="mailto:' + EMAIL + '?subject=' +
          encodeURIComponent("Free SEO audit for " + url) + '">email me</a> for a free manual audit.', true);
      } else {
        setStatus("Couldn't check that site. Make sure the address is right and the site is online. (" +
          msg.replace(/</g, "").slice(0, 120) + ")", true);
      }
    }).finally(function () { btn.disabled = false; });
  });

  // ---------- Booking form -> email ----------
  document.getElementById("bookForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = new FormData(e.target);
    var body = "Hi Ravi,\n\nI'd like to book SEO work.\n\n" +
      "Name: " + f.get("name") + "\nEmail: " + f.get("email") + "\nWebsite: " + f.get("website") +
      "\nService: " + f.get("service") + "\n\n" + (f.get("message") || "") + "\n";
    window.location.href = "mailto:" + EMAIL + "?subject=" +
      encodeURIComponent("SEO booking: " + f.get("website")) + "&body=" + encodeURIComponent(body);
  });
})();
