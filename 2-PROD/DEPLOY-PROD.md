# Deploy to production

## Required settings (v4.8 security update)

- `JWT_SECRET` must be set in the backend service to 32 or more random characters. The backend now refuses to
  start without it, instead of using a built-in default. Generate one with `openssl rand -base64 48`. If the
  service never had `JWT_SECRET` set, everyone has to sign in again once after this change.
- The backend now listens only on `127.0.0.1:9091`, so only Nginx on the same VM can reach it. Set
  `SERVER_ADDRESS=0.0.0.0` only if something else must call it directly.
- Demo accounts (ADMIN/admin123 and others) are no longer created automatically. Set `SEED_DEMO_USERS=true`
  only for a local test database. Accounts that already exist are not touched, so change or remove any demo
  logins left in production from **People**.

## HR workflows on the GCP VM

1. From the extracted project root on the VM, apply
   `mysql -u YOUR_MYSQL_ADMIN -p < 2-PROD/migrate-hr-workflows.sql` to the existing `nts_hrms` database.
   The migration adds six tables. The backend's schema initializer can also create them when
   its database user has permission. For a direct upgrade from a pre-Site Visits build, apply
   `2-PROD/migrate-site-visit-details.sql` too.
2. Use the existing DB and JWT settings. Set `PORTAL_PUBLIC_URL=https://narayanadritechnology.com`
   to the public HTTPS base that serves the portal and verification pages. For email delivery, set
   the following variables in the backend service configuration.

   | Variable | Typical value |
   |---|---|
   | `SMTP_HOST` | Your SMTP provider host |
   | `SMTP_PORT` | `587` for SMTP with STARTTLS |
   | `SMTP_USERNAME` | Mailbox or provider username |
   | `SMTP_PASSWORD` | Provider credential |
   | `SMTP_FROM` | Authorized sender address |
   | `SMTP_AUTH` | `true` |
   | `SMTP_STARTTLS` | `true` |

   The certificate renderer uses Java 2D fonts. On a minimal Ubuntu image, install
   `fontconfig` and `fonts-dejavu-core`. Add `fonts-noto-core` for names written in scripts such as Telugu.
3. With Java 21, run `mvn clean package` in `2-PROD/backend` and restart the existing backend service
   using the new jar. Deploy the updated `login.html`, `index.html`, `privacy.html`,
   `hr-features.js`, `reset-password.html`, `verify-certificate.html`, `hr-public.js`, and
   `hr-public.css` from `2-PROD/netlify-site` into the existing web root.
4. Merge the `recovery` rate-limit zone and password-recovery location from
   `nginx-narayanadritechnology.com.conf` into the active Nginx configuration. Keep the current
   HTTPS configuration. Validate it with `sudo nginx -t`, then reload Nginx.
5. Sign in again after upgrading. In **People**, set verified recovery email addresses. In **Leave**,
   set paid balances. Use test accounts to verify an approved unpaid day in attendance and a test
   payslip, the certificate PDF and verification page, and a reset email. Check **Audit log**.

Approved leave uses the portal's Monday–Saturday workweek. The balance is the number of paid days
HR has made available. An approval can update an existing payslip for the affected employee and month.
Days with recorded work require an attendance correction before they can become leave.

## Missed attendance (2-day rule)

Employees and interns can fill in a missed Monday–Saturday day for 2 calendar days, from **My attendance**.
After that, a day with nothing recorded becomes Absent. The check runs at 00:10 IST each night and whenever the
backend starts. A check-in without a check-out stays Present with a blank check-out. Students are not included.

The first start also marks old blank days. Each person counts from the day after their account was created, or from
their first attendance record if the audit log has no creation entry. Days that hold any record, and days in a
pending leave request, are left alone. Payslips do not change, because a blank day is already loss of pay.
There is no holiday list: mark public holidays as Leave (L) in the register, or they become Absent.

1. Back up the database.
2. Run `mysql -u YOUR_MYSQL_ADMIN -p < 2-PROD/preview-auto-absent.sql` to see how many days each person would get.
   It only reads. Correct anything that looks wrong in the register first.
3. Run `mvn clean package` in `2-PROD/backend` with Java 21 and restart `nts-hrms`. No table changes are needed.
4. **Audit log** then shows one "ATTENDANCE_AUTO_ABSENT" entry per person. HR can still correct any day.

## Site Visits on the GCP VM

1. On the VM, run `mysql -u YOUR_MYSQL_ADMIN -p < 2-PROD/migrate-site-visit-details.sql` from the extracted project root.
   This adds `site_visit_details` and keeps the existing daily counts. The backend's schema initializer also creates
   the table on startup when the database user has permission.
2. Rebuild and restart the backend with Java 21 and `mvn clean package`. Use your existing database and service settings.
3. In the active HTTPS server block for `narayanadritechnology.com`, check that the `/api/public/visit` location proxies to
   `http://127.0.0.1:9091` and sets `proxy_set_header X-Real-IP $remote_addr;` as shown in
   `nginx-narayanadritechnology.com.conf`. Keep the existing HTTPS configuration. If you changed Nginx, run
   `sudo nginx -t` and then `sudo systemctl reload nginx`.
4. Deploy `index.html`, `login.html` and `privacy.html` from `2-PROD/netlify-site` into your website's existing document root.
   Open the home page in a new private window. Sign in as an admin and open **Site visits** to check the timestamp,
   device and IP address.

The production build trusts Nginx's `X-Real-IP` only on connections from the same VM's loopback address.
When the API receives a request directly, it records the connection address it sees. A separate proxy, CDN,
or VPN can change the IP visible to the VM. Use `VISIT_TRUST_LOOPBACK_PROXY=false` on deployments that do
not use the configured same-host Nginx forwarding.

## Backend settings (GCP VM)

The site and the API both run on the GCP VM. Nginx serves the files from `2-PROD/netlify-site` out of
`/var/www/narayanadritechnology.com` and proxies `/api/` to the Spring Boot backend on `127.0.0.1:9091`
(see `nginx-narayanadritechnology.com.conf`). The `netlify-site` folder name is historical; nothing is hosted on Netlify.

Set these environment variables in the backend service configuration (use your real DB values, nothing is hard-coded):

    DB_HOST=<mysql host>
    DB_USER=<your db user>
    DB_PASS=<your db password>
    JWT_SECRET=<32+ random characters, NOT the default>
    UPLOAD_DIR=/var/nts-uploads       # where certificates are saved (see "Certificate storage" below)

`CORS_ORIGINS` defaults to the narayanadritechnology.com origins, so it only needs setting if the domain changes.
Build/run: `mvn clean package` then `java -jar target/nts-hrms-1.0.0.jar` (port from `PORT`, default 9091).

## Before real use
- The demo-login hint is already hidden in this build, but the demo users (ADMIN/admin123 etc.) still exist in the
  database: sign in as ADMIN, change its password, and remove the demo NTS/STU users.
- Payroll rules (PF, PT, TDS) should be confirmed by your CA before real salaries are paid.

## Certificate storage (profile feature, v4)
Interns and employees upload certificates and experience letters. They are saved as files in `UPLOAD_DIR`.
- Use a folder outside the web root, for example `/var/nts-uploads`, owned by the user that runs the jar.
  The new `client_max_body_size 30m;` line in `nginx-narayanadritechnology.com.conf` is needed, otherwise nginx rejects uploads.
- Back this folder up together with the database.
- The four new tables (`education`, `experience`, `work_logs`, `sheet_links`) are created automatically on the next start.
  No manual SQL is needed and existing tables are untouched.
- Deploy these together with `index.html`: `home.css`, `home.js`, `home-scene.js`, `home-objects.js`, `smooth-scroll.js` and the `assets/vendor/` folder (GSAP, three.js, Lenis). `home.css` is required; without the scripts the page still works, just without 3D and smooth scrolling.
- Deploy `portal-3d.css`, `portal-3d.js`, `home-scene.js` and `assets/contours.svg` together with `login.html`, `reset-password.html`, `verify-certificate.html`, `privacy.html` and `terms.html`. They only change the look. The copies in the backend's `static/` folder must stay the same as these.
- Deploy `profile.js` together with `login.html` (it is in `netlify-site/`, and for nginx copy it to `/var/www/narayanadritechnology.com/`).
- After deploying, test one real upload through the live site. If the browser shows 413 or 502, tell me which one.
