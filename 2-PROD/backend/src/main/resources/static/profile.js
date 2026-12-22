/* NTS Portal: profile module.
   Staff (interns/employees): tab "My documents" (ONE form for education + experience, up to 10 + 10 rows) and tab "Work log"
   (daily work log with a 7-day window + Google Sheet link).  Students: "Work log" only.
   HR (full access): tab "Documents" (verify / reject / reset / delete) and tab "Work logs" (everyone's entries, add, delete).
   Loaded BEFORE the main portal script. It uses the portal's globals (API, tok, me, month, draw, logout, esc, $, loc)
   only when called, so the load order is safe. */
(function () {
  const ST = { PENDING: 'L', VERIFIED: 'P', REJECTED: 'A' }, STL = { PENDING: 'Pending', VERIFIED: 'Verified', REJECTED: 'Rejected' };
  const QUAL = ['10th', '12th', 'Diploma', 'UG', 'PG'];
  const WST = [['DONE', 'Completed'], ['IN_PROGRESS', 'In progress'], ['BLOCKED', 'Blocked']], WL = Object.fromEntries(WST);
  const KIND = { INTERNSHIP: 'Internship', JOB: 'Job' };
  const MAXMB = 5, MAXB = MAXMB * 1024 * 1024, MAXTOTAL = 25 * 1024 * 1024, MAXROWS = 10, pf = { status: 'PENDING', user: '', wlUser: '' }, cnt = { edu: 0, exp: 0, days: 7 };

  const css = document.createElement('style');
  css.textContent =
    '.pfn{display:flex;gap:8px;align-items:center;font-weight:600;margin-bottom:10px;cursor:pointer}.pfn input{width:auto}' +
    '.pfb{display:flex;gap:6px;flex-wrap:wrap}.pfb .g{padding:4px 10px;font-size:12.5px}.pfr{margin-top:22px}' +
    '.pf-log-status summary{cursor:pointer}.pf-log-status .pfb{margin-top:6px}' +
    '.pf-wl table{table-layout:fixed;min-width:820px}.pf-wl.pf-wla table{min-width:1000px}.pf-wl th,.pf-wl td{white-space:normal;overflow-wrap:anywhere;vertical-align:top}' +
    '.pf-wl .c-d{width:112px}.pf-wl .c-i{width:84px}.pf-wl .c-n{width:112px}.pf-wl .c-h{width:68px}.pf-wl .c-s{width:122px}.pf-wl .tag{margin:0}.pf-wl td .hint{margin:0}.pf-wl .c-t{width:110px}.pf-wl .c-a{width:118px}' +
    '.pfd{border:1px solid var(--bd);border-radius:10px;padding:12px 14px;margin:10px 0;background:var(--soft)}' +
    '.pfdh{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.pfdh .g{padding:3px 10px;font-size:12.5px}' +
    '#pf-edu-new{counter-reset:pfe}#pf-exp-new{counter-reset:pfx}' +
    '.pf-edu .pfdh b::before{counter-increment:pfe;content:"New qualification " counter(pfe)}' +
    '.pf-exp .pfdh b::before{counter-increment:pfx;content:"New company " counter(pfx)}' +
    '.pfg{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}' +
    '.pfg label{display:flex;flex-direction:column;font-size:12px;color:var(--mu);gap:3px;font-weight:600}.pfg input,.pfg select{width:100%}' +
    '.pfw{grid-column:span 2}.pfsave{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-top:20px;padding-top:16px;border-top:1px solid var(--bd)}' +
    '.pft{position:fixed;left:50%;bottom:26px;transform:translate(-50%,20px);background:#0b2a5e;color:#fff;padding:11px 18px;border-radius:8px;box-shadow:0 8px 28px rgba(3,10,30,.3);opacity:0;pointer-events:none;transition:.25s;z-index:20}' +
    '.pft.show{opacity:1;transform:translate(-50%,0)}@media(max-width:560px){.pfw{grid-column:auto}}';
  css.textContent += `
    .pf-docs { padding: clamp(16px, 3vw, 26px); }
    .pf-docs h3 { font-size: 17px; margin-bottom: 18px; }
    .pf-doc-section + .pf-doc-section {
      border-top: 1px solid var(--bd);
      margin-top: 24px;
      padding-top: 22px;
    }
    .pf-doc-section h4 { margin: 0 0 12px; font-size: 15px; }
    .pf-docs .pf-doc-add { margin-top: 10px; font-size: 13px; }
    .pf-docs .pfd { margin: 12px 0 0; }
    .pfg label { font-size: 13px; font-weight: 500; gap: 5px; }
    .pf-docs .pfg > label { min-width: 0; }
    .pf-docs .pfg .pfn { flex-direction: row; align-items: center; }
    .pf-docs .pfg .pfn input { width: auto; }
    .pf-fresher-choice {
      margin-bottom: 14px;
      padding: 12px 14px;
      background: var(--soft);
      border: 1px solid var(--bd);
      border-radius: 10px;
    }
    .pf-fresher-choice .pfn { align-items: flex-start; margin: 0; font-size: 14px; }
    .pf-fresher-choice input { margin: 4px 0 0; accent-color: var(--ac); }
    .pf-fresher-choice .hint { display: block; font-weight: 400; margin-top: 3px; }
    .pf-fresher-choice strong { font-size: 14px; }
    .pf-doc-save { margin-top: 24px; }
    .pf-doc-header { display: flex; justify-content: space-between; gap: 14px 22px; align-items: flex-start; flex-wrap: wrap; }
    .pf-doc-header h3 { margin: 0; padding: 4px 0; }
    .pf-doc-filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 12px; }
    .pf-doc-filters label { display: grid; gap: 4px; min-width: 0; font-size: 12px; color: var(--mu); font-weight: 600; }
    .pf-doc-filters select { font-size: 13px; width: 100%; max-width: 240px; }
    .pf-doc-table { border: 1px solid var(--bd); border-radius: 10px; }
    .pf-doc-table th, .pf-doc-table td { white-space: normal; overflow-wrap: anywhere; }
    .pf-doc-table tbody tr:last-child td { border-bottom: 0; }
    .pf-doc-table .pfb { align-items: center; gap: 0; margin: -3px; }
    .pf-doc-table .pfb > * { margin: 3px; }
    .pf-doc-table .pfb button { font-size: 12.5px; line-height: 1.25; min-height: 34px; padding: 5px 9px; }
    .pf-doc-table .pf-danger { color: var(--bad); }
    .pf-doc-table .tag { display: inline-block; white-space: nowrap; margin: 0; }
    .pf-doc-table .pf-action-head { width: 29%; }
    .pf-doc-table .hint { margin: 0; }
    .pf-review-table .pfb { max-width: 295px; }
    .pf-review-table .pf-cell-secondary { display: block; color: var(--mu); font-size: 12px; margin-top: 3px; }
    .pf-doc-empty { color: var(--mu); padding: 16px; }
    .pf-fresher-list {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
      gap: 10px;
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .pf-fresher-list li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      border: 1px solid var(--bd);
      border-radius: 10px;
      padding: 10px 12px;
      background: var(--soft);
    }
    .pf-fresher-list strong { display: block; font-size: 14px; overflow-wrap: anywhere; }
    .pf-fresher-list .tag { color: var(--ok); background: var(--okb); margin: 0; }
    .pf-docs .pf-fresher-empty { margin: 0; }
    @media (max-width: 700px) {
      .pf-doc-header { display: block; }
      .pf-doc-filters { margin-top: 12px; }
      .pf-doc-filters select { max-width: none; }
      .pf-doc-table thead {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
      .pf-doc-table table, .pf-doc-table tbody { display: block; }
      .pf-doc-table tbody tr {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px 16px;
        padding: 12px;
      }
      .pf-doc-table tbody tr + tr { border-top: 1px solid var(--bd); }
      .pf-doc-table td { display: block; border: 0; padding: 0; min-width: 0; max-width: 100%; }
      .pf-doc-table td[data-label]::before {
        content: attr(data-label);
        display: block;
        font-size: 11px;
        font-weight: 600;
        color: var(--mu);
      }
      .pf-doc-table .pf-actions-cell { grid-column: 1 / -1; padding-top: 4px; }
      .pf-doc-table .pfb button { min-height: 40px; }
      .pf-review-table tbody tr { grid-template-columns: minmax(0, 1fr) auto; }
      .pf-review-table .pf-review-document, .pf-review-table .pf-doc-empty { grid-column: 1 / -1; }
      .pf-review-table tbody td:nth-child(3) { grid-row: 1; grid-column: 2; }
      .pf-review-table .pfb { max-width: none; }
    }
    @media (max-width: 420px) {
      .pf-doc-filters { grid-template-columns: 1fr; }
    }
  `;
  document.head.appendChild(css);

  /* JSON or multipart; tolerates empty replies */
  async function fx(p, method = 'GET', body) {
    const h = tok ? { Authorization: 'Bearer ' + tok } : {};
    let b;
    if (body instanceof FormData) b = body; else if (body) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    let r;
    try { r = await fetch(API + p, { method, headers: h, body: b }); }
    catch (e) { throw new Error('Cannot reach the server right now. Please try again in a moment.'); }
    if (r.status === 401 && tok) { logout(); throw new Error('Session expired'); }
    if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.message || 'Error ' + r.status); }
    return r.json().catch(() => ({}));
  }
  function toast(t) {
    let e = $('pf-toast');
    if (!e) { e = document.createElement('div'); e.id = 'pf-toast'; document.body.appendChild(e); }
    e.textContent = t; e.className = 'pft show'; clearTimeout(e._t); e._t = setTimeout(() => { e.className = 'pft'; }, 3500);
  }
  const sTag = s => `<span class="tag ${ST[s] || 'L'}">${STL[s] || esc(s)}</span>`;
  const fresherKey = userId => 'nts_fresher_' + userId;
  const staffRole = { EMPLOYEE: 'Employee', INTERN: 'Intern' };
  const run = async fn => { try { await fn(); } catch (e) { alert(e.message); return; } draw(); };
  const fileBtn = (k, x) => x.hasFile ? `<button class="g" onclick="pfOpen('${k}',${x.id})">View file</button>` : '';
  /* a saved row without a file gets an "Attach file" button instead of a dead end */
  const fileCell = (k, x) => x.hasFile ? fileBtn(k, x)
    : `<span class="hint">No file</span><button class="g" onclick="this.nextElementSibling.click()">Attach file</button><input type="file" hidden accept=".pdf,.jpg,.jpeg,.png" onchange="pfAttach('${k}',${x.id},this)">`;
  /* once HR has verified a document the employee can no longer delete it or replace its file (the server enforces this too) */
  const rowActions = (k, x) => x.status === 'VERIFIED'
    ? `<div class="pfb">${x.hasFile ? fileBtn(k, x) : ''}<span class="hint">Locked: verified by HR</span></div>`
    : `<div class="pfb">${fileCell(k, x)}<button class="g" onclick="pfDel('${k}',${x.id})">Delete</button></div>`;
  /* phone photos are often 3 to 8 MB: shrink JPG/PNG to about 1800 px before upload (PDFs are sent as they are) */
  async function shrink(file) {
    if (!file || !/^image\/(jpeg|png)$/.test(file.type) || file.size < 1024 * 1024) return file;
    try {
      const bmp = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
      return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
    } catch (e) { return file; }
  }
  const val = (row, f) => row.querySelector('[data-f="' + f + '"]');

  /* ---------------- tabs and routing (called from the portal) ---------------- */
  const TABS = ['prof', 'mywl', 'docs', 'wl'];
  window.isProfTab = t => TABS.includes(t);
  window.profTabs = adm => adm ? [['docs', 'Documents'], ['wl', 'Work logs']]
    : me.role === 'STUDENT' ? [['mywl', 'Work log']] : [['prof', 'My documents'], ['mywl', 'Work log']];
  window.profilePage = adm => adm ? (tab === 'wl' ? adminWlPage() : docsPage())
    : (tab === 'mywl' || me.role === 'STUDENT' ? myWorkPage() : myDocsPage());

  /* ---------------- My profile ---------------- */
  async function myDocsPage() {
    const b = await fx('/api/profile/me?month=' + month);
    cnt.edu = b.education.length; cnt.exp = b.experience.length;
    return bgCard(b);
  }
  async function myWorkPage() {
    const b = await fx('/api/profile/me?month=' + month);
    cnt.days = b.logWindowDays || 7;
    return `<div id="pf-log">${logCard(b.logs)}</div><div id="pf-sheet">${sheetCard(b.sheet)}</div>`;
  }

  const addLabel = (tot, word) => `+ Add ${tot ? 'another ' : 'a '}${word} (${tot} of ${MAXROWS})`;
  const fresherOption = (saved, checked, hasExperience) => saved
    ? '<div class="pf-fresher-choice"><strong>Fresher</strong><span class="hint">Declaration saved and locked</span></div>'
    : `<div class="pf-fresher-choice"><label class="pfn">
      <input type="checkbox" id="pf-fr" ${checked ? 'checked' : ''} ${hasExperience ? 'disabled' : ''}
        aria-describedby="pf-fr-help" onchange="pfFresher(this.checked)">
      <span>I am a fresher (no previous experience)
        <span id="pf-fr-help" class="hint">${hasExperience
          ? 'You have previous experience on file.'
          : 'Saving this declaration shares it with HR and locks the selection.'}</span>
      </span>
    </label></div>`;

  function bgCard(b) {
    const draft = !b.fresher && !b.experience.length && localStorage.getItem(fresherKey(me.userId)) === '1';
    const e0 = b.education.length ? 0 : 1;
    const x0 = b.experience.length || b.fresher || draft ? 0 : 1;
    return `<section class="card pf-docs" aria-labelledby="pf-docs-heading">
    <h3 id="pf-docs-heading">Education &amp; experience</h3>
    <section class="pf-doc-section" aria-labelledby="pf-edu-heading">
      <h4 id="pf-edu-heading">Education</h4>
      <div id="pf-edu-saved">${eduSaved(b.education)}</div>
      <div id="pf-edu-new">${eduDraft().repeat(e0)}</div>
      <button class="g pf-doc-add" id="pf-edu-add" onclick="pfAddRow('edu')"
        ${b.education.length + e0 >= MAXROWS ? 'disabled' : ''}>${addLabel(b.education.length + e0, 'qualification')}</button>
    </section>
    <section class="pf-doc-section" aria-labelledby="pf-exp-heading">
      <h4 id="pf-exp-heading">Previous experience</h4>
      <div id="pf-fresher">${fresherOption(b.fresher, draft, b.experience.length > 0)}</div>
      <div id="pf-exp-box" ${b.fresher || draft ? 'hidden' : ''}>
        <div id="pf-exp-saved">${expSaved(b.experience)}</div>
        <div id="pf-exp-new">${expDraft().repeat(x0)}</div>
        <button class="g pf-doc-add" id="pf-exp-add" onclick="pfAddRow('exp')"
          ${b.experience.length + x0 >= MAXROWS ? 'disabled' : ''}>${addLabel(b.experience.length + x0, 'company')}</button>
      </div>
    </section>
    <div class="pfsave pf-doc-save"><button class="b" id="pf-save" onclick="pfSaveBg()">Save education &amp; experience</button>
      <span class="hint">HR reviews submitted documents. Verified documents are locked.</span></div>
    </section>`;
  }

  const eduSaved = l => l.length ? `<div class="tw pf-doc-table"><table aria-label="Saved education" role="table">
    <thead><tr><th scope="col">Qualification</th><th scope="col">Institution</th><th scope="col">Year</th><th scope="col">Score</th><th scope="col">Status</th><th class="pf-action-head" scope="col">Actions</th></tr></thead>
    <tbody>${l.map(x => `<tr><td data-label="Qualification">${esc(x.qualification)}</td><td data-label="Institution">${esc(x.institution)}</td>
      <td data-label="Year">${x.passingYear}</td><td data-label="Score">${esc(x.score || '–')}</td><td data-label="Status">${sTag(x.status)}</td>
      <td class="pf-actions-cell">${rowActions('education', x)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="hint">No qualifications saved.</p>';

  const expSaved = l => l.length ? `<div class="tw pf-doc-table"><table aria-label="Saved previous experience" role="table">
    <thead><tr><th scope="col">Type</th><th scope="col">Company</th><th scope="col">Role</th><th scope="col">Period</th><th scope="col">Status</th><th class="pf-action-head" scope="col">Actions</th></tr></thead>
    <tbody>${l.map(x => `<tr><td data-label="Type">${KIND[x.kind] || esc(x.kind)}</td><td data-label="Company">${esc(x.company)}</td><td data-label="Role">${esc(x.roleTitle)}</td>
      <td data-label="Period">${x.startDate} to ${x.current ? 'present' : x.endDate}</td><td data-label="Status">${sTag(x.status)}</td>
      <td class="pf-actions-cell">${rowActions('experience', x)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="hint">No previous experience saved.</p>';

  const eduDraft = () => `<div class="pfd pf-edu"><div class="pfdh"><b></b><button class="g" onclick="pfRm(this)">✕ Remove</button></div>
    <div class="pfg"><label>Qualification<select data-f="qualification">${QUAL.map(q => `<option>${q}</option>`).join('')}</select></label>
    <label class="pfw">Institution<input data-f="institution" maxlength="120"></label>
    <label>Passing year<input data-f="passingYear" type="number" min="1960" max="2100"></label>
    <label>Percentage / CGPA<input data-f="score" maxlength="20"></label>
    <label class="pfw">Certificate (PDF, JPG, PNG · max ${MAXMB} MB)<input data-f="file" type="file" accept=".pdf,.jpg,.jpeg,.png"></label></div></div>`;

  const expDraft = () => `<div class="pfd pf-exp"><div class="pfdh"><b></b><button class="g" onclick="pfRm(this)">✕ Remove</button></div>
    <div class="pfg"><label>Type<select data-f="kind"><option value="INTERNSHIP">Internship</option><option value="JOB">Job</option></select></label>
    <label class="pfw">Company<input data-f="company" maxlength="120"></label>
    <label class="pfw">Role<input data-f="roleTitle" maxlength="80"></label>
    <label>From<input data-f="startDate" type="date"></label>
    <label>To<input data-f="endDate" type="date"></label>
    <label class="pfn" style="margin:0;align-self:end;padding-bottom:9px"><input type="checkbox" data-f="current" onchange="pfCur(this)"> Currently working here</label>
    <label class="pfw">Responsibilities<input data-f="notes" maxlength="500"></label>
    <label class="pfw">Experience letter (PDF, JPG, PNG · max ${MAXMB} MB)<input data-f="file" type="file" accept=".pdf,.jpg,.jpeg,.png"></label></div></div>`;

  /* ---------------- work log + sheet ---------------- */
  const WT = { DONE: 'P', BLOCKED: 'A' };
  const logTag = s => `<span class="tag ${WT[s] || ''}">${WL[s] || esc(s)}</span>`;
  const logTimes = x => `<td>${logTime(x.inProgressAt)}</td><td>${logTime(x.completedAt)}</td>`;
  const logTime = value => value ? esc(value.replace('T', ' ').slice(0, 19)) : '—';
  const logStatusEditor = x => x.status === 'DONE' ? '' : `<details class="pf-log-status">
    <summary>Edit status</summary>
    <form class="pfb" onsubmit="pfSaveLogStatus(event,${x.id})">
      <select name="status" aria-label="Work log status">${WST.map(([value, label]) =>
        `<option value="${value}" ${x.status === value ? 'selected' : ''}>${label}</option>`).join('')}</select>
      <button class="g" type="submit">Save status</button>
    </form></details>`;
  const logRow = (x, min) => `<tr><td>${dfmt(x.logDate)}</td><td style="white-space:normal">${esc(x.task)}</td><td>${x.hours}</td><td>${logTag(x.status)}</td>
    ${logTimes(x)}<td><div class="pfb">${logStatusEditor(x)}
    ${x.logDate >= min ? `<button class="g" onclick="pfDel('work-logs',${x.id})">Delete</button>` : ''}</div></td></tr>`;
  const logCard = l => {
    const today = loc(new Date()), min = loc(new Date(Date.now() - cnt.days * 864e5));
    return `<div class="card"><h3>Daily work log</h3>
    <div class="row"><label>Date<input id="w1" type="date" value="${today}" min="${min}" max="${today}"></label>
    <label>Task<input id="w2" maxlength="200" style="min-width:260px"></label>
    <label>Hours<input id="w3" type="number" min="0.5" max="24" step="0.5" style="width:90px"></label>
    <label>Status<select id="w4">${WST.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
    <button class="b" onclick="pfAddLog()">Add entry</button></div>
    <p class="hint">Add and delete entries for today and the last ${cnt.days} days. Log up to 24 hours per day. Open entries can be completed later.</p>
    <div class="row pfr"><label>Month<input type="month" value="${month}" onchange="pfMonth(this.value)"></label>
    <span class="hint">Total this month: <b>${l.reduce((s, x) => s + +x.hours, 0)} h</b></span></div>
    <div class="tw pfr pf-wl"><table><tr><th class="c-d">Date</th><th>Task</th><th class="c-h">Hours</th><th class="c-s">Status</th><th class="c-t">In progress since (IST)</th><th class="c-t">Completed at (IST)</th><th class="c-a">Actions</th></tr>
    ${l.map(x => logRow(x, min)).join('') || '<tr><td colspan=7>No entries for this month.</td></tr>'}
    </table></div></div>`;
  };

  const sheetCard = url => `<div class="card"><h3>Google Sheet (optional)</h3>
    <div class="row"><label style="flex:1;min-width:260px">Sheet link<input id="s1" type="url" value="${esc(url)}" placeholder="https://docs.google.com/spreadsheets/..." style="width:100%"></label>
    <button class="b" onclick="pfSheet()">Save link</button>
    ${url ? `<a class="g" href="${esc(url)}" target="_blank" rel="noopener" style="text-decoration:none">Open sheet</a>` : ''}</div>
    <p class="hint">Only the link is stored. The portal never reads your sheet.</p></div>`;

  /* refresh parts of the page WITHOUT redrawing it, so rows the user is still typing are never lost */
  async function reload(parts = ['edu', 'exp', 'log']) {
    try {
      const b = await fx('/api/profile/me?month=' + month);
      cnt.days = b.logWindowDays || cnt.days;
      if (parts.includes('edu') && $('pf-edu-saved')) { cnt.edu = b.education.length; $('pf-edu-saved').innerHTML = eduSaved(b.education); }
      if (parts.includes('exp') && $('pf-exp-saved')) {
        cnt.exp = b.experience.length; $('pf-exp-saved').innerHTML = expSaved(b.experience);
        const draft = !b.fresher && !cnt.exp && $('pf-fr')?.checked;
        $('pf-fresher').innerHTML = fresherOption(b.fresher, draft, cnt.exp > 0);
        $('pf-exp-box').hidden = Boolean(b.fresher || draft);
      }
      if (parts.includes('log') && $('pf-log')) $('pf-log').innerHTML = logCard(b.logs);
      if (parts.includes('sheet') && $('pf-sheet')) $('pf-sheet').innerHTML = sheetCard(b.sheet);
      sync();
    } catch (e) { alert(e.message); }
  }
  function sync() {
    [['edu', 'qualification'], ['exp', 'company']].forEach(([k, w]) => {
      const btn = $('pf-' + k + '-add'), box = $('pf-' + k + '-new'); if (!btn || !box) return;
      const tot = cnt[k] + box.querySelectorAll('.pfd').length;
      btn.textContent = addLabel(tot, w); btn.disabled = tot >= MAXROWS;
    });
  }

  /* ---------------- HR: document review and fresher declarations ---------------- */
  async function docsPage() {
    const [users, docs, fresherCodes] = await Promise.all([
      fx('/api/admin/users'),
      fx('/api/admin/profile/documents?status=' + pf.status),
      fx('/api/admin/profile/freshers')
    ]);
    const people = users.filter(x => x.role !== 'ADMIN');
    const personById = Object.fromEntries(people.map(x => [x.userId, x]));
    const rows = docs.filter(d => !pf.user || d.userCode === pf.user);
    const declared = new Set(fresherCodes);
    const freshers = people.filter(x => declared.has(x.userId) && (!pf.user || pf.user === x.userId));
    const personLabel = p => `${esc(p.userId)} · ${esc(staffRole[p.role] || 'Student')}`;

    return `<section class="card pf-docs" aria-labelledby="pf-review-heading">
    <div class="pf-doc-header"><h3 id="pf-review-heading">Document review</h3>
      <div class="pf-doc-filters">
        <label>Document status<select onchange="pf.status=this.value;draw()">
          <option value="PENDING" ${pf.status === 'PENDING' ? 'selected' : ''}>Waiting for review</option>
          <option value="ALL" ${pf.status === 'ALL' ? 'selected' : ''}>All documents</option>
        </select></label>
        <label>Person<select onchange="pf.user=this.value;draw()"><option value="">Everyone</option>
          ${people.map(x => `<option value="${esc(x.userId)}" ${pf.user === x.userId ? 'selected' : ''}>${esc(x.name)} · ${esc(x.userId)}</option>`).join('')}
        </select></label>
      </div>
    </div>
    <div class="tw pfr pf-doc-table pf-review-table"><table aria-label="Documents for review" role="table">
    <thead><tr><th scope="col">Person</th><th scope="col">Document</th><th scope="col">Status</th><th class="pf-action-head" scope="col">Actions</th></tr></thead>
    <tbody>${rows.map(d => `<tr>
      <td><strong>${esc(personById[d.userCode]?.name || d.userCode)}</strong>
        <span class="pf-cell-secondary">${personById[d.userCode] ? personLabel(personById[d.userCode]) : esc(d.userCode)}</span></td>
      <td class="pf-review-document"><strong>${esc(d.title)}</strong>
        <span class="pf-cell-secondary">${[d.place, d.detail].filter(Boolean).map(esc).join(' · ')}</span></td>
      <td>${sTag(d.status)}</td>
      <td class="pf-actions-cell"><div class="pfb">
        ${d.hasFile ? fileBtn(d.type, d) : '<span class="hint">No file uploaded</span>'}
        <button class="b" onclick="pfStatus('${d.type}',${d.id},'VERIFIED')" ${d.status === 'VERIFIED' || !d.hasFile ? 'disabled' : ''} title="${d.hasFile ? '' : 'There is no file to verify'}">Verify</button>
        <button class="g" onclick="pfStatus('${d.type}',${d.id},'REJECTED')" ${d.status === 'REJECTED' ? 'disabled' : ''}>Reject</button>
        ${d.status !== 'PENDING' ? `<button class="g" onclick="pfStatus('${d.type}',${d.id},'PENDING')">Reset</button>` : ''}
        <button class="g pf-danger" onclick="pfAdminDel('${d.type}',${d.id})">Delete</button>
      </div></td></tr>`).join('') || '<tr><td class="pf-doc-empty" colspan="4">No documents match these filters.</td></tr>'}</tbody>
    </table></div></section>
    <section class="card pf-docs" aria-labelledby="pf-freshers-heading"><h3 id="pf-freshers-heading">Fresher declarations</h3>
      ${freshers.length ? `<ul class="pf-fresher-list">${freshers.map(x => `<li>
        <div><strong>${esc(x.name)}</strong><span class="hint">${personLabel(x)}</span></div>
        <span class="tag">Fresher</span>
      </li>`).join('')}</ul>` : '<p class="hint pf-fresher-empty">No fresher declarations for this selection.</p>'}
    </section>`;
  }

  /* ---------------- HR: work logs of everyone (full access: view, add for anyone, delete any) ---------------- */
  async function adminWlPage() {
    const [u, l] = await Promise.all([fx('/api/admin/users'),
      fx('/api/admin/profile/work-logs?month=' + month + (pf.wlUser ? '&userCode=' + encodeURIComponent(pf.wlUser) : ''))]);
    const nm = Object.fromEntries(u.map(x => [x.userId, x.name])), who = u.filter(x => x.role !== 'ADMIN');
    const by = {}; l.forEach(x => { const o = by[x.userCode] || (by[x.userCode] = { n: 0, h: 0 }); o.n++; o.h += +x.hours; });
    const total = l.reduce((s, x) => s + +x.hours, 0), opts = sel => who.map(x => `<option value="${x.userId}" ${sel === x.userId ? 'selected' : ''}>${x.userId} · ${esc(x.name)}</option>`).join('');
    return `<div class="card"><h3>Work logs</h3>
    <div class="row"><label>Month<input type="month" value="${month}" onchange="month=this.value;draw()"></label>
    <label>Person<select onchange="pf.wlUser=this.value;draw()"><option value="">Everyone</option>${opts(pf.wlUser)}</select></label>
    <span class="hint">${l.length} entries · <b>${total} h</b></span></div>
    ${!pf.wlUser && l.length ? `<div class="tw pfr"><table><tr><th>ID</th><th>Name</th><th>Entries</th><th>Hours</th></tr>
      ${Object.keys(by).sort().map(k => `<tr><td>${k}</td><td>${esc(nm[k] || '')}</td><td>${by[k].n}</td><td>${by[k].h}</td></tr>`).join('')}</table></div>` : ''}
    <div class="tw pfr pf-wl pf-wla"><table><tr><th class="c-d">Date</th><th class="c-i">ID</th><th class="c-n">Name</th><th>Task</th><th class="c-h">Hours</th><th class="c-s">Status</th><th class="c-t">In progress since (IST)</th><th class="c-t">Completed at (IST)</th><th class="c-a">Actions</th></tr>
    ${l.map(x => `<tr><td>${dfmt(x.logDate)}</td><td>${x.userCode}</td><td>${esc(nm[x.userCode] || '')}</td><td style="white-space:normal">${esc(x.task)}</td><td>${x.hours}</td><td>${logTag(x.status)}</td>
      ${logTimes(x)}<td><button class="g" onclick="pfAdminDelLog(${x.id})">Delete</button></td></tr>`).join('') || '<tr><td colspan=9>No entries for this selection.</td></tr>'}
    </table></div></div>
    <div class="card"><h3>Add an entry for someone</h3>
    <div class="row"><label>Person<select id="pfa1"><option value="">Choose…</option>${opts('')}</select></label>
    <label>Date<input id="pfa2" type="date" value="${loc(new Date())}" max="${loc(new Date())}"></label>
    <label>Task<input id="pfa3" maxlength="200" style="min-width:240px"></label>
    <label>Hours<input id="pfa4" type="number" min="0.5" max="24" step="0.5" style="width:90px"></label>
    <label>Status<select id="pfa5">${WST.map(([v, tx]) => `<option value="${v}">${tx}</option>`).join('')}</select></label>
    <button class="b" onclick="pfAdminAddLog()">Add entry</button></div>
    <p class="hint">HR has no date limit, so you can add or correct older entries. A day still cannot go over 24 hours.</p></div>`;
  }

  /* ---------------- actions (called from onclick) ---------------- */
  window.pf = pf;
  window.pfAddRow = k => {
    const box = $('pf-' + k + '-new'), tot = cnt[k] + box.querySelectorAll('.pfd').length;
    if (tot >= MAXROWS) return alert('You can keep up to ' + MAXROWS + (k === 'edu' ? ' qualifications.' : ' companies.'));
    box.insertAdjacentHTML('beforeend', k === 'edu' ? eduDraft() : expDraft());
    sync();
  };
  window.pfRm = btn => { btn.closest('.pfd').remove(); sync(); };
  window.pfCur = cb => { const to = val(cb.closest('.pfd'), 'endDate'); to.disabled = cb.checked; if (cb.checked) to.value = ''; };
  window.pfFresher = checked => {
    const choice = $('pf-fr');
    if (!choice || choice.disabled) return;
    localStorage.setItem(fresherKey(me.userId), checked ? '1' : '0');
    $('pf-exp-box').hidden = checked;
    if (!checked && !cnt.exp && !$('pf-exp-new').querySelector('.pfd')) window.pfAddRow('exp');
  };

  /* ONE save for every new education and experience row; nothing is saved if any row has a problem.
     A certificate is required for every qualification; an experience letter is optional. */
  window.pfSaveBg = async () => {
    const btn = $('pf-save');
    if (!btn || btn.disabled) return;
    const choice = $('pf-fr');
    const canDeclare = choice && !choice.disabled;
    const declaring = canDeclare && choice.checked;
    const key = fresherKey(me.userId);
    btn.disabled = true;
    if (canDeclare) choice.disabled = true;
    try {
      const f = new FormData(); let n = 0, m = 0, total = 0;
      if (declaring) f.append('fresher', 'true');
      const eduRows = [...document.querySelectorAll('#pf-edu-new .pf-edu')];
      for (let i = 0; i < eduRows.length; i++) {
        const g = x => val(eduRows[i], x); let file = g('file').files[0];
        if (!g('institution').value.trim() && !g('passingYear').value && !g('score').value.trim() && !file) continue;   // untouched row
        if (!file) throw new Error('New qualification ' + (i + 1) + ': please attach the certificate (PDF, JPG or PNG)');
        file = await shrink(file);
        if (file.size > MAXB) throw new Error('New qualification ' + (i + 1) + ': the file must be ' + MAXMB + ' MB or smaller');
        total += file.size;
        ['qualification', 'institution', 'passingYear', 'score'].forEach(k => f.append('edu.' + i + '.' + k, g(k).value));
        f.append('edu.' + i + '.file', file, file.name);
        n++;
      }
      if (choice && !choice.checked) {
        const expRows = [...document.querySelectorAll('#pf-exp-new .pf-exp')];
        for (let i = 0; i < expRows.length; i++) {
          const g = x => val(expRows[i], x), cur = g('current').checked; let file = g('file').files[0];
          if (!g('company').value.trim() && !g('roleTitle').value.trim() && !g('startDate').value && !g('endDate').value && !g('notes').value.trim() && !file && !cur) continue;
          if (file) {
            file = await shrink(file);
            if (file.size > MAXB) throw new Error('New company ' + (i + 1) + ': the file must be ' + MAXMB + ' MB or smaller');
            total += file.size;
          }
          ['kind', 'company', 'roleTitle', 'startDate', 'notes'].forEach(k => f.append('exp.' + i + '.' + k, g(k).value));
          f.append('exp.' + i + '.endDate', cur ? '' : g('endDate').value); f.append('exp.' + i + '.current', cur);
          if (file) f.append('exp.' + i + '.file', file, file.name);
          m++;
        }
      }
      if (!n && !m && !declaring) throw new Error('Fill in a qualification or company, or select the fresher declaration.');
      if (total > MAXTOTAL) throw new Error('The files add up to more than 25 MB. Please save a few rows at a time.');
      const r = await fx('/api/profile/background', 'POST', f);
      if (declaring) localStorage.removeItem(key);
      if (!btn.isConnected) return;
      $('pf-edu-new').innerHTML = '';
      $('pf-exp-new').innerHTML = '';
      if (declaring) {
        $('pf-fresher').innerHTML = fresherOption(true, false, false);
        $('pf-exp-box').hidden = true;
      }
      toast(declaring ? 'Fresher declaration saved' : 'Saved ' + (r.education || 0) + ' qualification(s) and ' + (r.experience || 0) + ' company record(s). HR will review them.');
      await reload(['edu', 'exp']);
    } catch (e) { alert(e.message); }
    finally {
      btn.disabled = false;
      if (canDeclare) choice.disabled = false;
    }
  };

  /* attach (or replace) the file of a row that is already saved */
  window.pfAttach = async (k, id, input) => {
    try {
      let file = input.files[0]; if (!file) return;
      file = await shrink(file);
      if (file.size > MAXB) throw new Error('The file must be ' + MAXMB + ' MB or smaller');
      const f = new FormData(); f.append('file', file, file.name);
      await fx('/api/profile/' + k + '/' + id + '/file', 'POST', f);
      toast('File attached. HR will review it.'); await reload(['edu', 'exp']);
    } catch (e) { alert(e.message); input.value = ''; }
  };

  window.pfAddLog = async () => {
    try {
      await fx('/api/profile/work-logs', 'POST', { logDate: $('w1').value, task: $('w2').value, hours: parseFloat($('w3').value), status: $('w4').value });
      toast('Entry added'); reload(['log']);
    } catch (e) { alert(e.message); }
  };
  window.pfSaveLogStatus = async (event, id) => {
    event.preventDefault();
    const form = event.currentTarget, select = form.elements.status, button = form.querySelector('button');
    const status = select.value;
    select.disabled = button.disabled = true;
    try {
      const log = await fx('/api/profile/work-logs/' + id + '/status', 'PUT', { status });
      const row = form.closest('tr');
      if (row.isConnected) row.outerHTML = logRow(log, $('w1').min);
      toast('Status saved');
    } catch (e) { alert(e.message); }
    finally { select.disabled = button.disabled = false; }
  };
  window.pfMonth = v => { month = v; reload(['log']); };
  window.pfSheet = async () => {
    try { await fx('/api/profile/sheet', 'PUT', { url: $('s1').value }); toast('Link saved'); reload(['sheet']); } catch (e) { alert(e.message); }
  };
  window.pfDel = async (k, id) => {
    if (!confirm('Delete this entry?')) return;
    try { await fx('/api/profile/' + k + '/' + id, 'DELETE'); toast('Deleted'); reload(k === 'work-logs' ? ['log'] : ['edu', 'exp']); }
    catch (e) { alert(e.message); }
  };
  window.pfAdminDel = (k, id) => { if (confirm('Delete this document and its file permanently? This cannot be undone.')) run(() => fx('/api/admin/profile/' + k + '/' + id, 'DELETE')); };
  window.pfAdminDelLog = id => { if (confirm('Delete this work-log entry?')) run(() => fx('/api/admin/profile/work-logs/' + id, 'DELETE')); };
  window.pfAdminAddLog = () => run(() => fx('/api/admin/profile/work-logs', 'POST',
    { userCode: $('pfa1').value, logDate: $('pfa2').value, task: $('pfa3').value, hours: parseFloat($('pfa4').value), status: $('pfa5').value }));
  window.pfStatus = (k, id, s) => run(() => fx('/api/admin/profile/' + k + '/' + id + '/status', 'PUT', { status: s }));
  /* files need the login header, so fetch them and open the result in a new tab */
  window.pfOpen = async (k, id) => {
    const w = window.open('', '_blank');
    try {
      const r = await fetch(API + '/api/profile/file/' + k + '/' + id, { headers: { Authorization: 'Bearer ' + tok } });
      if (!r.ok) throw new Error('File not found');
      const url = URL.createObjectURL(await r.blob());
      if (w) w.location = url; else location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (e) { if (w) w.close(); alert(e.message); }
  };
})();
