/* NTS Portal: profile module.
   Staff (interns/employees): ONE form for education + experience (up to 10 + 10 rows, one Save button),
   daily work log, Google Sheet link.  Students: work log + Google Sheet link.  HR: document verification.
   Loaded BEFORE the main portal script. It uses the portal's globals (API, tok, me, month, draw, logout, esc, $, loc)
   only when called, so the load order is safe. */
(function () {
  const ST = { PENDING: 'L', VERIFIED: 'P', REJECTED: 'A' }, STL = { PENDING: 'Pending', VERIFIED: 'Verified', REJECTED: 'Rejected' };
  const QUAL = ['10th', '12th', 'Diploma', 'UG', 'PG'];
  const WST = [['DONE', 'Done'], ['IN_PROGRESS', 'In progress'], ['BLOCKED', 'Blocked']], WL = Object.fromEntries(WST);
  const KIND = { INTERNSHIP: 'Internship', JOB: 'Job' };
  const MAXB = 2 * 1024 * 1024, MAXROWS = 10, pf = { status: 'PENDING', user: '' }, cnt = { edu: 0, exp: 0 };

  const css = document.createElement('style');
  css.textContent =
    '.pfn{display:flex;gap:8px;align-items:center;font-weight:600;margin-bottom:10px;cursor:pointer}.pfn input{width:auto}' +
    '.pfb{display:flex;gap:6px;flex-wrap:wrap}.pfb .g{padding:4px 10px;font-size:12.5px}.pfr{margin-top:14px}.pfhide{display:none}' +
    '.pfh{margin:20px 0 8px;font-size:12.5px;color:var(--mu);text-transform:uppercase;letter-spacing:1px}.pfh:first-of-type{margin-top:0}' +
    '.pfd{border:1px dashed var(--bd);border-radius:12px;padding:12px 14px;margin:10px 0;background:var(--soft)}' +
    '.pfdh{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.pfdh .g{padding:3px 10px;font-size:12.5px}' +
    '#pf-edu-new{counter-reset:pfe}#pf-exp-new{counter-reset:pfx}' +
    '.pf-edu .pfdh b::before{counter-increment:pfe;content:"New qualification " counter(pfe)}' +
    '.pf-exp .pfdh b::before{counter-increment:pfx;content:"New company " counter(pfx)}' +
    '.pfg{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}' +
    '.pfg label{display:flex;flex-direction:column;font-size:12px;color:var(--mu);gap:3px;font-weight:600}.pfg input,.pfg select{width:100%}' +
    '.pfw{grid-column:span 2}.pfsave{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-top:20px;padding-top:16px;border-top:1px solid var(--bd)}' +
    '.pft{position:fixed;left:50%;bottom:26px;transform:translate(-50%,20px);background:#0b2a5e;color:#fff;border-bottom:3px solid var(--gold);padding:10px 18px;border-radius:10px;opacity:0;pointer-events:none;transition:.25s;z-index:20}' +
    '.pft.show{opacity:1;transform:translate(-50%,0)}@media(max-width:560px){.pfw{grid-column:auto}}';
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
  const fresh = () => localStorage.getItem('nts_fresher_' + me.userId) === '1';
  const run = async fn => { try { await fn(); } catch (e) { alert(e.message); return; } draw(); };
  const fileBtn = (k, x) => x.hasFile ? `<button class="g" onclick="pfOpen('${k}',${x.id})">View file</button>` : '';
  const val = (row, f) => row.querySelector('[data-f="' + f + '"]');

  /* ---------------- tabs and routing (called from the portal) ---------------- */
  window.profTabs = adm => adm ? [['docs', 'Documents']] : [['prof', 'My profile']];
  window.profilePage = adm => adm ? docsPage() : myPage();

  /* ---------------- My profile ---------------- */
  async function myPage() {
    const b = await fx('/api/profile/me?month=' + month), staff = me.role !== 'STUDENT';
    cnt.edu = b.education.length; cnt.exp = b.experience.length;
    return (staff ? bgCard(b) : '') + `<div id="pf-log">${logCard(b.logs)}</div><div id="pf-sheet">${sheetCard(b.sheet)}</div>`;
  }

  /* one card, one Save button: education + experience */
  const addLabel = (tot, word) => `+ Add ${tot ? 'another ' : 'a '}${word} (${tot} of ${MAXROWS})`;
  function bgCard(b) {
    const fr = fresh() && !b.experience.length;
    const e0 = b.education.length ? 0 : 1, x0 = b.experience.length || fr ? 0 : 1;
    return `<div class="card"><h3>Education &amp; experience</h3>
    <div class="pfh">Education</div>
    <div id="pf-edu-saved">${eduSaved(b.education)}</div>
    <div id="pf-edu-new">${eduDraft().repeat(e0)}</div>
    <button class="g" id="pf-edu-add" onclick="pfAddRow('edu')" ${b.education.length + e0 >= MAXROWS ? 'disabled' : ''}>${addLabel(b.education.length + e0, 'qualification')}</button>

    <div class="pfh">Previous experience (internships and jobs)</div>
    <label class="pfn"><input type="checkbox" id="pf-fr" ${fr ? 'checked' : ''} ${b.experience.length ? 'disabled' : ''} onchange="pfFresher(this.checked)"> I am a fresher (no previous experience)</label>
    <div id="pf-exp-box" class="${fr ? 'pfhide' : ''}">
      <div id="pf-exp-saved">${expSaved(b.experience)}</div>
      <div id="pf-exp-new">${expDraft().repeat(x0)}</div>
      <button class="g" id="pf-exp-add" onclick="pfAddRow('exp')" ${b.experience.length + x0 >= MAXROWS ? 'disabled' : ''}>${addLabel(b.experience.length + x0, 'company')}</button>
    </div>

    <div class="pfsave"><button class="b" id="pf-save" onclick="pfSaveBg()">Save education &amp; experience</button>
    <span class="hint">Saves every new row above in one go. HR reviews each certificate; it shows as Pending until then.</span></div></div>`;
  }

  const eduSaved = l => l.length ? `<div class="tw"><table><tr><th>Qualification</th><th>Institution</th><th>Year</th><th>Score</th><th>Status</th><th></th></tr>
    ${l.map(x => `<tr><td>${esc(x.qualification)}</td><td>${esc(x.institution)}</td><td>${x.passingYear}</td><td>${esc(x.score || '–')}</td><td>${sTag(x.status)}</td>
      <td><div class="pfb">${fileBtn('education', x)}<button class="g" onclick="pfDel('education',${x.id})">Delete</button></div></td></tr>`).join('')}</table></div>`
    : '<p class="hint">No qualification saved yet.</p>';

  const expSaved = l => l.length ? `<div class="tw"><table><tr><th>Type</th><th>Company</th><th>Role</th><th>Period</th><th>Status</th><th></th></tr>
    ${l.map(x => `<tr><td>${KIND[x.kind] || esc(x.kind)}</td><td>${esc(x.company)}</td><td>${esc(x.roleTitle)}</td>
      <td>${x.startDate} to ${x.current ? 'present' : x.endDate}</td><td>${sTag(x.status)}</td>
      <td><div class="pfb">${fileBtn('experience', x)}<button class="g" onclick="pfDel('experience',${x.id})">Delete</button></div></td></tr>`).join('')}</table></div>`
    : '<p class="hint">No company saved yet.</p>';

  const eduDraft = () => `<div class="pfd pf-edu"><div class="pfdh"><b></b><button class="g" onclick="pfRm(this)">✕ Remove</button></div>
    <div class="pfg"><label>Qualification<select data-f="qualification">${QUAL.map(q => `<option>${q}</option>`).join('')}</select></label>
    <label class="pfw">Institution<input data-f="institution" maxlength="120"></label>
    <label>Passing year<input data-f="passingYear" type="number" min="1960" max="2100"></label>
    <label>Percentage / CGPA<input data-f="score" maxlength="20"></label>
    <label class="pfw">Certificate (PDF, JPG, PNG · max 2 MB)<input data-f="file" type="file" accept=".pdf,.jpg,.jpeg,.png"></label></div></div>`;

  const expDraft = () => `<div class="pfd pf-exp"><div class="pfdh"><b></b><button class="g" onclick="pfRm(this)">✕ Remove</button></div>
    <div class="pfg"><label>Type<select data-f="kind"><option value="INTERNSHIP">Internship</option><option value="JOB">Job</option></select></label>
    <label class="pfw">Company<input data-f="company" maxlength="120"></label>
    <label class="pfw">Role<input data-f="roleTitle" maxlength="80"></label>
    <label>From<input data-f="startDate" type="date"></label>
    <label>To<input data-f="endDate" type="date"></label>
    <label class="pfn" style="margin:0;align-self:end;padding-bottom:9px"><input type="checkbox" data-f="current" onchange="pfCur(this)"> Currently working here</label>
    <label class="pfw">Responsibilities<input data-f="notes" maxlength="500"></label>
    <label class="pfw">Experience letter (PDF, JPG, PNG · max 2 MB)<input data-f="file" type="file" accept=".pdf,.jpg,.jpeg,.png"></label></div></div>`;

  /* ---------------- work log + sheet ---------------- */
  const logCard = l => `<div class="card"><h3>Daily work log</h3>
    <div class="row"><label>Date<input id="w1" type="date" value="${loc(new Date())}" max="${loc(new Date())}"></label>
    <label>Task<input id="w2" maxlength="200" style="min-width:260px"></label>
    <label>Hours<input id="w3" type="number" min="0.5" max="24" step="0.5" style="width:90px"></label>
    <label>Status<select id="w4">${WST.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
    <button class="b" onclick="pfAddLog()">Add entry</button></div>
    <div class="row pfr"><label>Month<input type="month" value="${month}" onchange="pfMonth(this.value)"></label>
    <span class="hint">Total this month: <b>${l.reduce((s, x) => s + +x.hours, 0)} h</b></span></div>
    <div class="tw pfr"><table><tr><th>Date</th><th>Task</th><th>Hours</th><th>Status</th><th></th></tr>
    ${l.map(x => `<tr><td>${x.logDate}</td><td style="white-space:normal">${esc(x.task)}</td><td>${x.hours}</td><td>${WL[x.status] || esc(x.status)}</td>
      <td><button class="g" onclick="pfDel('work-logs',${x.id})">Delete</button></td></tr>`).join('') || '<tr><td colspan=5>No entries for this month.</td></tr>'}
    </table></div></div>`;

  const sheetCard = url => `<div class="card"><h3>Google Sheet (optional)</h3>
    <div class="row"><label style="flex:1;min-width:260px">Sheet link<input id="s1" type="url" value="${esc(url)}" placeholder="https://docs.google.com/spreadsheets/..." style="width:100%"></label>
    <button class="b" onclick="pfSheet()">Save link</button>
    ${url ? `<a class="g" href="${esc(url)}" target="_blank" rel="noopener" style="text-decoration:none">Open sheet</a>` : ''}</div>
    <p class="hint">Only the link is stored. The portal never reads your sheet.</p></div>`;

  /* refresh parts of the page WITHOUT redrawing it, so rows the user is still typing are never lost */
  async function reload(parts = ['edu', 'exp', 'log']) {
    try {
      const b = await fx('/api/profile/me?month=' + month);
      if (parts.includes('edu') && $('pf-edu-saved')) { cnt.edu = b.education.length; $('pf-edu-saved').innerHTML = eduSaved(b.education); }
      if (parts.includes('exp') && $('pf-exp-saved')) {
        cnt.exp = b.experience.length; $('pf-exp-saved').innerHTML = expSaved(b.experience);
        const fr = $('pf-fr'); if (fr) fr.disabled = b.experience.length > 0;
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

  /* ---------------- HR: documents ---------------- */
  async function docsPage() {
    const [u, docs] = await Promise.all([fx('/api/admin/users'), fx('/api/admin/profile/documents?status=' + pf.status)]);
    const nm = Object.fromEntries(u.map(x => [x.userId, x.name])), rows = docs.filter(d => !pf.user || d.userCode === pf.user);
    const who = u.filter(x => x.role !== 'ADMIN');
    let extra = '';
    if (pf.user) extra = userCard(await fx('/api/admin/profile/' + pf.user + '?month=' + month), nm[pf.user] || pf.user);
    return `<div class="card"><h3>Certificate and experience verification</h3>
    <div class="row"><label>Show<select onchange="pf.status=this.value;draw()"><option value="PENDING" ${pf.status === 'PENDING' ? 'selected' : ''}>Waiting for review</option><option value="ALL" ${pf.status === 'ALL' ? 'selected' : ''}>All documents</option></select></label>
    <label>Person<select onchange="pf.user=this.value;draw()"><option value="">Everyone</option>${who.map(x => `<option value="${x.userId}" ${pf.user === x.userId ? 'selected' : ''}>${x.userId} · ${esc(x.name)}</option>`).join('')}</select></label></div>
    <div class="tw pfr"><table><tr><th>ID</th><th>Name</th><th>Document</th><th>Details</th><th>Status</th><th></th></tr>
    ${rows.map(d => `<tr><td>${d.userCode}</td><td>${esc(nm[d.userCode] || '')}</td><td>${esc(d.title)}</td><td>${esc(d.detail)}</td><td>${sTag(d.status)}</td>
      <td><div class="pfb">${fileBtn(d.type, d)}
      <button class="b" onclick="pfStatus('${d.type}',${d.id},'VERIFIED')" ${d.status === 'VERIFIED' ? 'disabled' : ''}>Verify</button>
      <button class="g" onclick="pfStatus('${d.type}',${d.id},'REJECTED')" ${d.status === 'REJECTED' ? 'disabled' : ''}>Reject</button>
      ${d.status !== 'PENDING' ? `<button class="g" onclick="pfStatus('${d.type}',${d.id},'PENDING')">Reset</button>` : ''}</div></td></tr>`).join('') || '<tr><td colspan=6>Nothing to review.</td></tr>'}
    </table></div></div>${extra}`;
  }
  const userCard = (b, name) => `<div class="card"><h3>${esc(name)}: work log</h3>
    <div class="row"><label>Month<input type="month" value="${month}" onchange="month=this.value;draw()"></label>
    <span class="hint">Total: <b>${b.logs.reduce((s, x) => s + +x.hours, 0)} h</b></span>
    ${b.sheet ? `<a class="g" href="${esc(b.sheet)}" target="_blank" rel="noopener" style="text-decoration:none">Open their Google Sheet</a>` : '<span class="hint">No Google Sheet link.</span>'}</div>
    <div class="tw pfr"><table><tr><th>Date</th><th>Task</th><th>Hours</th><th>Status</th></tr>
    ${b.logs.map(x => `<tr><td>${x.logDate}</td><td style="white-space:normal">${esc(x.task)}</td><td>${x.hours}</td><td>${WL[x.status] || esc(x.status)}</td></tr>`).join('') || '<tr><td colspan=4>No entries for this month.</td></tr>'}
    </table></div></div>`;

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
  window.pfFresher = v => {
    localStorage.setItem('nts_fresher_' + me.userId, v ? '1' : '0');
    $('pf-exp-box').classList.toggle('pfhide', v);
    if (!v && !cnt.exp && !$('pf-exp-new').querySelector('.pfd')) window.pfAddRow('exp');
  };

  /* ONE save for every new education and experience row; nothing is saved if any row has a problem */
  window.pfSaveBg = async () => {
    const btn = $('pf-save');
    try {
      const f = new FormData(); let n = 0, m = 0;
      document.querySelectorAll('#pf-edu-new .pf-edu').forEach((r, i) => {
        const g = x => val(r, x), file = g('file').files[0];
        if (!g('institution').value.trim() && !g('passingYear').value && !g('score').value.trim() && !file) return;   // untouched row
        if (file && file.size > MAXB) throw new Error('New qualification ' + (i + 1) + ': the file must be 2 MB or smaller');
        ['qualification', 'institution', 'passingYear', 'score'].forEach(k => f.append('edu.' + i + '.' + k, g(k).value));
        if (file) f.append('edu.' + i + '.file', file);
        n++;
      });
      if (!($('pf-fr') && $('pf-fr').checked)) document.querySelectorAll('#pf-exp-new .pf-exp').forEach((r, i) => {
        const g = x => val(r, x), file = g('file').files[0], cur = g('current').checked;
        if (!g('company').value.trim() && !g('roleTitle').value.trim() && !g('startDate').value && !g('endDate').value && !g('notes').value.trim() && !file && !cur) return;
        if (file && file.size > MAXB) throw new Error('New company ' + (i + 1) + ': the file must be 2 MB or smaller');
        ['kind', 'company', 'roleTitle', 'startDate', 'notes'].forEach(k => f.append('exp.' + i + '.' + k, g(k).value));
        f.append('exp.' + i + '.endDate', cur ? '' : g('endDate').value); f.append('exp.' + i + '.current', cur);
        if (file) f.append('exp.' + i + '.file', file);
        m++;
      });
      if (!n && !m) throw new Error('Nothing new to save. Fill in a row, or click "+ Add" to enter another one.');
      btn.disabled = true;
      const r = await fx('/api/profile/background', 'POST', f);
      $('pf-edu-new').innerHTML = ''; $('pf-exp-new').innerHTML = '';
      toast('Saved ' + (r.education || 0) + ' qualification(s) and ' + (r.experience || 0) + ' company record(s). HR will review them.');
      await reload(['edu', 'exp']);
    } catch (e) { alert(e.message); }
    finally { if (btn) btn.disabled = false; }
  };

  window.pfAddLog = async () => {
    try {
      await fx('/api/profile/work-logs', 'POST', { logDate: $('w1').value, task: $('w2').value, hours: parseFloat($('w3').value), status: $('w4').value });
      toast('Entry added'); reload(['log']);
    } catch (e) { alert(e.message); }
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
