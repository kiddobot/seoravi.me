(function () {
  var CFG = window.SITE_CONFIG || {};
  var EMAIL = CFG.EMAIL || "ravichaurasia@seoravi.me";
  document.getElementById("yr").textContent = new Date().getFullYear();

  // ---------- Scroll reveal ----------
  var revealEls = document.querySelectorAll("section h2, section > p.muted, .grid .card, .steps li, .audit, .book, .about, .faq");
  revealEls.forEach(function (el, i) { el.classList.add("reveal"); el.style.transitionDelay = ((i % 3) * 0.08) + "s"; });
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { var t = e.target; t.classList.add("in"); io.unobserve(t); setTimeout(function () { t.style.transitionDelay = ""; t.classList.remove("reveal"); }, 1000); } });
    }, { threshold: 0, rootMargin: "0px 0px -40px 0px" });
    // Safety net: never leave content hidden (e.g. a very tall saved audit report)
    setTimeout(function () { revealEls.forEach(function (el) { var r = el.getBoundingClientRect(); if (r.top < window.innerHeight) el.classList.add("in"); }); }, 1500);
    revealEls.forEach(function (el) { io.observe(el); });
  } else { revealEls.forEach(function (el) { el.classList.add("in"); }); }

  // count-up for score rings
  function countUp(ring, target, col) {
    var start = null, span = ring.querySelector("span");
    function step(t) {
      if (!start) start = t;
      var p = Math.min((t - start) / 1200, 1), v = Math.round(target * (1 - Math.pow(1 - p, 3)));
      ring.style.setProperty("--v", v); span.textContent = v;
      if (p < 1) requestAnimationFrame(step);
    }
    ring.style.setProperty("--c", col); requestAnimationFrame(step);
  }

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
// reveal obfuscated email (keeps it away from spam bots)
(function () {
  var e = ["ravichaurasia", "seoravi.me"].join("@");
  document.querySelectorAll("a.eml").forEach(function (a) {
    a.href = "mailto:" + e;
    var sp = a.querySelector("span"); if (sp) sp.textContent = e; else a.textContent = e;
  });
})();
