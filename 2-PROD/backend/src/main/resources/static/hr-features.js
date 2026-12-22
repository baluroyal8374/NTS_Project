/* Leave, issued certificates and audit tabs share the portal login and API helpers. */
(function () {
  let leaveFilter = 'PENDING';
  let auditBefore = '';
  const roleLabel = {EMPLOYEE: 'Employee', INTERN: 'Intern', STUDENT: 'Student'};
  const leaveLabel = {PAID: 'Paid', UNPAID: 'Unpaid'};
  const statusLabel = {PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected'};
  const certLabel = {INTERNSHIP: 'Internship', COMPLETION: 'Completion'};
  const displayTime = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata'
  });
  const safeDate = value => esc(value ? dfmt(value) : '–');
  const statusTag = {PENDING: 'L', APPROVED: 'P', REJECTED: 'A'};
  const isStaff = role => role === 'EMPLOYEE' || role === 'INTERN';
  const hasCertificates = role => role === 'STUDENT' || role === 'INTERN';

  window.hrFeatureTabs = role => role === 'ADMIN'
    ? [['leave', 'Leave'], ['certificates', 'Certificates'], ['audit', 'Audit log']]
    : [...(isStaff(role) ? [['leave', 'My leave']] : []),
       ...(hasCertificates(role) ? [['certificates', 'My certificates']] : [])];

  window.hrFeaturePage = (selected, role) => {
    const admin = role === 'ADMIN';
    if (selected === 'leave' && (admin || isStaff(role))) return admin ? hrLeavePage() : myLeavePage();
    if (selected === 'certificates' && (admin || hasCertificates(role))) return certificatePage(admin);
    if (selected === 'audit' && admin) return auditPage();
    return null;
  };

  async function submit(form, action) {
    const button = form.querySelector('button[type="submit"]');
    const feedback = form.querySelector('[data-feedback]');
    button.disabled = true;
    feedback.textContent = '';
    try {
      await action(new FormData(form));
      await draw();
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  const feedback = '<span class="err" role="alert" data-feedback></span>';

  async function myLeavePage() {
    const {remainingDays, requests} = await api('/api/leave/me');
    return `<div class="grid"><div class="stat"><b>${esc(remainingDays)}</b><span>Paid leave days available</span></div></div>
      <section class="card"><h3>Apply for leave</h3>
        <form class="row" onsubmit="event.preventDefault();hrApplyLeave(this)">
          <label>Leave type<select name="leaveType"><option value="PAID">Paid leave</option><option value="UNPAID">Unpaid leave</option></select></label>
          <label>From<input name="startDate" type="date" required></label>
          <label>To<input name="endDate" type="date" required></label>
          <label>Reason (optional)<input name="reason" maxlength="500"></label>
          <button class="b" type="submit">Submit request</button>${feedback}
        </form><p class="hint">Leave days are counted Monday through Saturday.</p>
      </section>
      <section class="card"><h3>My requests</h3>${leaveTable(requests, {}, false)}</section>`;
  }

  window.hrApplyLeave = form => submit(form, values => api('/api/leave/me', 'POST', Object.fromEntries(values)));

  async function hrLeavePage() {
    const [requests, balances] = await Promise.all([
      api('/api/admin/leave/requests?status=' + encodeURIComponent(leaveFilter)),
      api('/api/admin/leave/balances')
    ]);
    const names = Object.fromEntries(balances.map(person => [person.userCode, person.name]));
    const statusOptions = Object.entries({...statusLabel, ALL: 'All requests'}).map(([value, display]) =>
      `<option value="${value}" ${value === leaveFilter ? 'selected' : ''}>${display}</option>`).join('');
    const balancesRows = balances.map(person => `<tr><td>${esc(person.userCode)}</td><td>${esc(person.name)}</td>
      <td>${esc(roleLabel[person.role] || person.role)}</td>
      <td><form class="row" data-user="${esc(person.userCode)}" onsubmit="event.preventDefault();hrSaveBalance(this)">
      <label>Available days<input name="remainingDays" type="number" min="0" step="1" max="2147483647" required value="${esc(person.remainingDays)}"></label>
      <button class="g" type="submit">Save</button>${feedback}</form></td></tr>`).join('');
    return `<section class="card"><h3>Leave requests</h3>
      <div class="row"><label>Status<select onchange="hrLeaveFilter(this.value)">${statusOptions}</select></label></div>
      <p class="hint">Approval updates attendance and recalculates any existing employee payslip for the affected month.</p>
      ${leaveTable(requests, names, true)}</section>
      <section class="card"><h3>Paid leave balances</h3>
      <div class="tw"><table><thead><tr><th>NTS ID</th><th>Name</th><th>Role</th><th>Paid leave balance</th></tr></thead>
      <tbody>${balancesRows || '<tr><td colspan="4">No employees or interns found.</td></tr>'}</tbody></table></div>
      </section>`;
  }

  function leaveTable(requests, names, admin) {
    const rows = requests.map(request => {
      const principal = admin ? `<td>${esc(names[request.userCode] || request.userCode)}<br><small>${esc(request.userCode)}</small></td>` : '';
      const review = admin && request.status === 'PENDING'
        ? `<form class="row" data-id="${esc(request.id)}" onsubmit="event.preventDefault()">
            <label>Review note (optional)<input name="note" maxlength="500"></label>
            <button class="g" type="button" data-decision value="APPROVED" onclick="hrReviewLeave(this.form,this)">Approve</button>
            <button class="g" type="button" data-decision value="REJECTED" onclick="hrReviewLeave(this.form,this)">Reject</button>${feedback}
          </form>`
        : `${esc(request.reviewedBy || '–')}${request.reviewNote ? `<br><span class="hr-wrap">${esc(request.reviewNote)}</span>` : ''}`;
      return `<tr>${principal}<td>${safeDate(request.startDate)} to ${safeDate(request.endDate)}</td>
        <td>${esc(leaveLabel[request.leaveType] || request.leaveType)}</td><td>${esc(request.workDays)}</td>
        <td><span class="hr-wrap">${esc(request.reason || '–')}</span></td>
        <td><span class="tag ${statusTag[request.status] || ''}">${esc(statusLabel[request.status] || request.status)}</span></td><td>${review}</td></tr>`;
    }).join('');
    return `<div class="tw"><table><thead><tr>${admin ? '<th>Person</th>' : ''}<th>Dates</th><th>Type</th>
      <th>Working days</th><th>Reason</th><th>Status</th><th>HR review</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="${admin ? 7 : 6}">No leave requests for this view.</td></tr>`}</tbody></table></div>`;
  }

  window.hrLeaveFilter = value => { leaveFilter = value; draw(); };
  window.hrSaveBalance = form => submit(form, values => api('/api/admin/leave/balances/' + encodeURIComponent(form.dataset.user),
    'PUT', {remainingDays: Number(values.get('remainingDays'))}));
  window.hrReviewLeave = async (form, button) => {
    if (!button) return;
    const buttons = [...form.querySelectorAll('[data-decision]')];
    const status = button.value;
    const feedback = form.querySelector('[data-feedback]');
    buttons.forEach(item => { item.disabled = true; });
    feedback.textContent = '';
    try {
      await api('/api/admin/leave/requests/' + encodeURIComponent(form.dataset.id), 'PUT', {
        status, note: new FormData(form).get('note')
      });
      await draw();
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      buttons.forEach(item => { item.disabled = false; });
    }
  };

  async function certificatePage(admin) {
    const issued = admin ? '/api/admin/certificates' : '/api/certificates/me';
    const [certificates, people] = await Promise.all([api(issued), admin ? api('/api/admin/users') : []]);
    const eligible = people.filter(person => hasCertificates(person.role));
    const options = eligible.map(person => `<option value="${esc(person.userId)}">
      ${esc(person.name)} · ${esc(person.userId)} · ${roleLabel[person.role]}</option>`).join('');
    const form = !admin ? '' : `<section class="card"><h3>Issue a certificate</h3>
      <form class="row" onsubmit="event.preventDefault();hrIssueCertificate(this)">
        <label>Student or intern<select name="userCode" required><option value="">Choose a person</option>${options}</select></label>
        <label>Certificate type<select name="certificateType"><option value="COMPLETION">Completion</option><option value="INTERNSHIP">Internship</option></select></label>
        <label>Course or internship title<input name="programme" maxlength="120" required></label>
        <label>Start date<input name="startDate" type="date" required></label>
        <label>End date<input name="endDate" type="date" required></label>
        <button class="b" type="submit">Issue certificate</button>${feedback}
      </form></section>`;
    const rows = certificates.map(cert => `<tr><td>${esc(cert.certificateNumber)}</td>
      ${admin ? `<td>${esc(cert.recipientName)}<br><small>${esc(cert.userCode)}</small></td>` : ''}
      <td>${esc(certLabel[cert.certificateType] || cert.certificateType)}</td><td><span class="hr-wrap">${esc(cert.programme)}</span></td>
      <td>${safeDate(cert.issuedDate)}</td><td><button class="g" type="button" data-id="${esc(cert.id)}" onclick="hrDownloadCertificate(this)">Download PDF</button></td>
      <td><a href="${esc(cert.verificationUrl)}" target="_blank" rel="noopener noreferrer">Verify</a></td></tr>`).join('');
    return form + `<section class="card"><h3>${admin ? 'Issued certificates' : 'My certificates'}</h3><div class="tw">
      <table><thead><tr><th>Certificate</th>${admin ? '<th>Recipient</th>' : ''}<th>Type</th><th>Course or internship</th>
      <th>Issued</th><th>PDF</th><th>Verification</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="${admin ? 7 : 6}">No certificates issued yet.</td></tr>`}</tbody></table>
      </div></section>`;
  }

  window.hrIssueCertificate = form => submit(form, values => api('/api/admin/certificates', 'POST', Object.fromEntries(values)));
  window.hrDownloadCertificate = async button => {
    button.disabled = true;
    const id = button.dataset.id;
    const token = tok;
    try {
      const prefix = me.role === 'ADMIN' ? '/api/admin/certificates/' : '/api/certificates/';
      const response = await fetch(API + prefix + encodeURIComponent(id) + '/pdf', {
        headers: {Authorization: 'Bearer ' + tok}, cache: 'no-store'
      });
      if (response.status === 401) { logout(); throw new Error('Sign in again to download the certificate.'); }
      if (!response.ok) throw new Error('The certificate could not be downloaded.');
      const pdf = await response.blob();
      if (token !== tok) return;
      const url = URL.createObjectURL(pdf);
      const file = document.createElement('a');
      file.href = url;
      file.download = 'NTS-certificate-' + id + '.pdf';
      file.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      alert(error.message);
    } finally {
      button.disabled = false;
    }
  };

  window.hrEditRecoveryEmail = async button => {
    button.disabled = true;
    const user = button.dataset.user;
    try {
      const path = '/api/admin/recovery-email/' + encodeURIComponent(user);
      const account = await api(path);
      const value = prompt('Verified recovery email for ' + user + '. Leave blank to remove the address.', account.email);
      if (value === null) return;
      await api(path, 'PUT', {email: value});
      alert('Recovery email saved.');
    } catch (error) {
      alert(error.message);
    } finally {
      button.disabled = false;
    }
  };

  async function auditPage() {
    const {entries, nextBefore} = await api('/api/admin/audit' + (auditBefore ? '?before=' + encodeURIComponent(auditBefore) : ''));
    const rows = entries.map(entry => `<tr><td>${displayTime.format(new Date(entry.occurredAt))}</td>
      <td>${esc(entry.actor)}</td><td>${esc(entry.action.toLowerCase().replaceAll('_', ' '))}</td>
      <td>${esc(entry.target)}</td><td><span class="hr-wrap">${esc(entry.details)}</span></td></tr>`).join('');
    return `<section class="card"><h3>HR audit log</h3><div class="tw"><table><thead>
      <tr><th>Time (IST)</th><th>Changed by</th><th>Action</th><th>Account or record</th><th>Details</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="5">No audit entries yet.</td></tr>'}</tbody></table></div>
      <div class="row" style="margin-top:12px"><button class="g" type="button" onclick="hrAuditPage()">${auditBefore ? 'Latest entries' : 'Refresh'}</button>
      ${nextBefore ? `<button class="g" type="button" data-before="${esc(nextBefore)}" onclick="hrAuditPage(this.dataset.before)">Older entries</button>` : ''}
      </div></section>`;
  }

  window.hrAuditPage = (before = '') => { auditBefore = before; draw(); };
})();
