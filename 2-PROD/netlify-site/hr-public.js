(function () {
  const apiBase = document.body.dataset.api;
  const get = id => document.getElementById(id);
  const validCode = code => typeof code === 'string' && /^[A-Za-z0-9_-]{43}$/.test(code);
  function status(text, error = false) {
    get('feedback').textContent = text;
    get('feedback').className = error ? 'error' : '';
  }

  async function call(path, payload) {
    let response;
    try {
      response = await fetch(apiBase + path, payload ? {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload), cache: 'no-store'
      } : {cache: 'no-store'});
    } catch {
      throw new Error('Unable to connect to the portal. Try again in a moment.');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 404 && path.startsWith('/api/public/certificates/'))
        throw new Error('Certificate record unavailable. Check the verification link.');
      if (response.status === 429) throw new Error('Too many requests. Try again in a minute.');
      throw new Error(data.message || 'Unable to complete this request. Try again later.');
    }
    return data;
  }

  if (document.body.dataset.page === 'verification') {
    const code = new URLSearchParams(location.search).get('code');
    if (!validCode(code)) {
      status('Open the verification link printed on the certificate.', true);
      return;
    }
    call('/api/public/certificates/' + encodeURIComponent(code)).then(certificate => {
      for (const field of ['certificateNumber', 'recipientName', 'programme', 'issuedDate']) {
        get(field).textContent = certificate[field];
      }
      get('certificateType').textContent = certificate.certificateType === 'INTERNSHIP' ? 'Internship' : 'Completion';
      get('period').textContent = certificate.startDate + ' to ' + certificate.endDate;
      get('certificate').hidden = false;
      status('Verified. NTS issued this certificate.');
    }).catch(error => status(error.message, true));
    return;
  }

  const token = new URLSearchParams(location.hash.slice(1)).get('token');
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  const request = get('request-form');
  const reset = get('reset-form');
  if (validCode(token)) {
    request.hidden = true;
    reset.hidden = false;
    get('new-link').hidden = false;
    get('instruction').textContent = 'Choose a new password of at least 8 characters.';
  } else if (token !== null) {
    status('This reset link is incomplete. You can request a new one below.', true);
  }

  const bind = (form, action) => form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    status('');
    try {
      await action(new FormData(form));
    } catch (error) {
      status(error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  bind(request, async values => {
    const reply = await call('/api/auth/forgot-password', Object.fromEntries(values));
    status(reply.message);
  });
  bind(reset, async values => {
    const newPassword = values.get('newPassword');
    if (newPassword !== values.get('confirmPassword')) throw new Error('The passwords must match.');
    if (new TextEncoder().encode(newPassword).length > 72) throw new Error('Use a shorter password.');
    await call('/api/auth/reset-password', {token, newPassword});
    reset.reset();
    reset.hidden = true;
    get('new-link').hidden = true;
    get('instruction').hidden = true;
    status('Password changed. You can sign in with your new password.');
  });
})();
