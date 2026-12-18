# seoravi.me audit API
Tiny Node service (no deps) for the free audit on seoravi.me:
- `POST /check` `{fp, fp2}` → `{allowed}` – has this device/IP already used its free audit?
- `POST /claim` `{fp, fp2, url}` → records the audit (device fingerprints + IP, salted hashes only; IP blocked 1 day by default (IP_DAYS), since mobile networks share IPs).
- `GET /fetch?url=` → `{ok,status,finalUrl,contents}` page fetcher (private networks blocked).
- `GET /health`

Deploy (Coolify): new resource from GitHub repo kiddobot/seoravi.me, base directory `/api`, Dockerfile build, port 3000, domain `https://api.seoravi.me`, persistent volume at `/data`, env `SALT=<random>`.
DNS: A record `api` → 92.4.67.188.
Site: set `API_BASE: "https://api.seoravi.me"` in `config.js`.
