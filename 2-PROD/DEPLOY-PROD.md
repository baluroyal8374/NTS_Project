# Deploy to production

Netlify hosts only the static website. The Spring Boot API and MySQL must run on a server with HTTPS
(Render, Railway, AWS, a VPS, ...). Order matters: backend first, then the Netlify site.

## 1. Backend (`2-PROD/backend`)
Set these environment variables on the server (use your real DB values – nothing is hard-coded):

    DB_HOST=<mysql host>
    DB_USER=<your db user>
    DB_PASS=<your db password>
    JWT_SECRET=<32+ random characters, NOT the default>
    CORS_ORIGINS=https://narayanadri-tech.netlify.app
    UPLOAD_DIR=/data/uploads          # where certificates are saved (see "Certificate storage" below)

Build/run: `mvn clean package` then `java -jar target/nts-hrms-1.0.0.jar` (port from `PORT`, default 9091).
It must be reachable over **HTTPS**, e.g. `https://hrms.narayanadritech.com`.

## 2. Point the site to the backend (already done in this build)
The browser only talks to `/api/...` on your Netlify site. Netlify forwards those calls to the backend, so the backend
address is never shown to visitors, and there are no CORS problems.
The backend address lives in ONE place: `netlify-site/netlify.toml`, on the line `to = "https://.../api/:splat"`.
To move the backend (new Railway address or your own domain), change only that line and redeploy the folder.

## 3. Netlify
Deploy the **`netlify-site`** folder (must include `netlify.toml`, otherwise `/api` will not be forwarded) (Netlify > Sites > narayanadri-tech > Deploys > drag & drop,
or connect the repo with publish directory `netlify-site`). Then open
https://narayanadri-tech.netlify.app/login.html

## Before real use
- The demo-login hint is already hidden in this build, but the demo users (ADMIN/admin123 etc.) still exist in the
  database: sign in as ADMIN, change its password, and remove the demo NTS/STU users.
- Payroll rules (PF, PT, TDS) should be confirmed by your CA before real salaries are paid.

## Certificate storage (profile feature, v4)
Interns and employees upload certificates and experience letters. They are saved as files in `UPLOAD_DIR`.
- **Railway / Render:** the container disk is erased on every deploy, so the files would be lost. Attach a **Volume**
  (for example mounted at `/data`) and set `UPLOAD_DIR=/data/uploads`. Without a volume, the database rows survive
  but "View file" will say the file is missing after the next deploy.
- **VPS (nginx):** use a folder outside the web root, for example `/var/nts-uploads`, owned by the user that runs the jar.
  The new `client_max_body_size 30m;` line in `nginx-narayanadritechnology.com.conf` is needed, otherwise nginx rejects uploads.
- Back this folder up together with the database.
- The four new tables (`education`, `experience`, `work_logs`, `sheet_links`) are created automatically on the next start.
  No manual SQL is needed and existing tables are untouched.
- Deploy `profile.js` together with `login.html` (it is in `netlify-site/`, and for nginx copy it to `/var/www/narayanadritechnology.com/`).
- After deploying, test one real upload through the live site. If the browser shows 413 or 502, tell me which one.
