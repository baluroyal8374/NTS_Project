# Narayanadri Technology Solutions (NTS)

The public website and staff and student portal of Narayanadri Technology Solutions, a software company
and training provider with branches in Bengaluru, Tirupati and Nellore.

Live site: <https://narayanadritechnology.com>

## Who signs in

Everyone uses the same sign-in page (`/login`) with a user ID and password. The role decides which tabs they see.

| Role | ID | Tabs |
|---|---|---|
| **HR admin** | Set by NTS | Attendance, People, Payroll, Documents, Work logs, Leave, Certificates, Audit log, Site visits |
| **Employee** | `NTS…` | My attendance, Payslips, My documents, Work log, My leave |
| **Intern** | `INT…` | My attendance, My documents, Work log, My leave, My certificates |
| **Student** | `STU…` | My attendance, Work log, My certificates |

HR creates the accounts under **People**.

## Features

**Public website**
- Home page with software services, Placewise (the NTS placement-readiness product), courses, internships, branches, FAQ and an enquiry form.
- 3D scenes and scroll animations.
- Certificate verification page, privacy policy and terms.

**HR admin**
- **People**: add students, interns and employees, with a salary preview, and set recovery emails.
- **Attendance**: see and correct everyone's attendance.
- **Payroll**: run monthly payslips, calculated from annual CTC and attendance.
- **Documents and work logs**: verify or reject uploaded certificates, and review everyone's work logs.
- **Leave**: approve or reject requests and set paid-leave balances.
- **Certificates**: issue PDF certificates to students and interns.
- **Audit log and site visits**: a record of HR actions, and website visits by time, device and IP address.

**Employees and interns**
- Check in and check out each day.
- Upload education and experience certificates (PDF, JPG or PNG, up to 5 MB each).
- Keep a daily work log and link a Google Sheet.
- Request paid or unpaid leave.
- Employees see their payslips. Interns download their certificates.

**Students**
- Check in and check out, keep a work log and download their certificates.

**Everyone**
- Change their own password, or reset a forgotten one by an emailed link that works for 30 minutes (needs SMTP settings and a recovery email).

## Tech

| Part | Built with |
|---|---|
| Front end | HTML, CSS and plain JavaScript with no build step; three.js, GSAP and Lenis are included in `2-PROD/netlify-site/assets/vendor/` |
| Back end | Java 21, Spring Boot 3.3 (WebFlux, Security, R2DBC, Mail), JWT sign-in |
| Database | MySQL |
| Hosting | Google Cloud VM: Nginx serves the site and forwards `/api/` to the back end |

## Folder layout

```text
2-PROD/
├── netlify-site/          Public website and portal, served by Nginx
│   ├── index.html         Home page (home.css, home.js, home-scene.js, home-objects.js)
│   ├── login.html         Portal (profile.js, hr-features.js, portal-3d.css, portal-3d.js)
│   └── assets/            Images, video and JavaScript libraries
├── backend/               Spring Boot API
│   ├── pom.xml
│   └── src/main/
│       ├── java/com/nts/hrms/     config, controller, model, repository, service, util
│       └── resources/
│           ├── application.yml    Settings, read from environment variables
│           ├── schema.sql         Database tables
│           └── static/            Copy of the portal served by the back end
├── migrate-*.sql          Upgrade scripts for an existing database
├── nginx-narayanadritechnology.com.conf
└── DEPLOY-PROD.md         Production setup and upgrade steps
```

`netlify-site` is only a folder name. Nothing is hosted on Netlify.

## Run locally

Run the commands from the top folder of the repository.

You need Java 21, Maven and MySQL.

1. Create an empty database. The tables are created when the back end starts.

   ```sql
   CREATE DATABASE nts_hrms CHARACTER SET utf8mb4;
   ```

2. Set the environment variables and start the back end (macOS, Linux or Git Bash):

   ```bash
   cd 2-PROD/backend
   export DB_USER=<your database user>
   export DB_PASS=<your database password>
   export JWT_SECRET="$(openssl rand -base64 48)"
   export SEED_DEMO_USERS=true   # local test database only
   mvn clean package
   java -jar target/nts-hrms-1.0.0.jar
   ```

3. Open <http://localhost:9091> for the portal. `SEED_DEMO_USERS=true` adds demo accounts to an empty
   database; they are defined in `Seeder.java`.

To see the public website, serve its folder and open <http://localhost:5500>:

```bash
python3 -m http.server 5500 --directory 2-PROD/netlify-site
```

Served this way, the pages have no API behind them, so use port 9091 to test the portal.

## Settings

The back end reads these environment variables. Never commit real values.

| Variable | Purpose | Default |
|---|---|---|
| `JWT_SECRET` | Signs portal sessions; 32 or more random characters | None, required |
| `DB_HOST`, `DB_USER`, `DB_PASS` | MySQL connection (port 3306, database `nts_hrms`) | Local MySQL; always set your own user and password |
| `PORT`, `SERVER_ADDRESS` | Where the API listens | `9091`, `127.0.0.1` |
| `UPLOAD_DIR` | Folder for uploaded documents; keep it outside the web root | `./uploads` |
| `PORTAL_PUBLIC_URL` | Address used in reset and verification links | Live site |
| `CORS_ORIGINS` | Sites allowed to call the API | Live site and common local ports |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_AUTH`, `SMTP_STARTTLS` | Outgoing email for password recovery | Port `587` with sign-in and STARTTLS; the rest are empty |
| `VISIT_TRUST_LOOPBACK_PROXY` | Reads the visitor's address from Nginx on the same machine | `true` |
| `SEED_DEMO_USERS` | Adds demo accounts to an empty database; never use in production | `false` |

Payroll rules are under `payroll:` in `application.yml`.

## Branches and changes

- Work on a branch and open a pull request. Treat a merge to `main` as a change to the live site.
- These files exist in both `2-PROD/netlify-site/` and `2-PROD/backend/src/main/resources/static/` and must stay identical:
  `profile.js`, `hr-features.js`, `hr-public.js`, `hr-public.css`, `portal-3d.js`, `portal-3d.css`,
  `home-scene.js` and `verify-certificate.html`.
- `login.html` (called `index.html` in `static/`) and `reset-password.html` differ only in a few links, images
  and messages, so make portal changes in both copies.
- There are no automated tests yet. Check changes by hand on a phone and a computer.

## Deploy (GCP VM, Nginx)

Follow [DEPLOY-PROD.md](2-PROD/DEPLOY-PROD.md) for server settings, database upgrades, Nginx and the files to
copy. Back-end changes need a new jar and a restart of the back-end service.
