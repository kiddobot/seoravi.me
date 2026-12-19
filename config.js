// Site settings.
// PSI_API_KEY: a free Google PageSpeed Insights API key (Google Cloud Console →
// APIs & Services → enable "PageSpeed Insights API" → Credentials → API key).
// Restrict it to HTTP referrer https://seoravi.me/* . Without a key the audit
// still works but shares Google's small public quota and can say "busy".
window.SITE_CONFIG = {
  EMAIL: "ravichaurasia@seoravi.me",
  PSI_API_KEY: "",
  // Audit API (one free audit per device/IP + page fetcher). Empty = browser-only limit.
  API_BASE: "https://api.seoravi.me"
};
