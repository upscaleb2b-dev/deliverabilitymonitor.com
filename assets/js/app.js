/**
 * The closed-beta application on /join. The form and endpoint are still named
 * waitlist, which is what the CRM and /api/waitlist expect.
 */
(function () {
  'use strict';

  var form = document.getElementById('waitlist');
  if (!form) return;

  var status = document.getElementById('form-status');
  var button = form.querySelector('.submit');
  var email = document.getElementById('email');
  var name = document.getElementById('name');
  var honeypot = document.getElementById('company_website');

  var IDLE_NOTE = status.innerHTML;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function setNote(message, state) {
    if (message === IDLE_NOTE) status.innerHTML = IDLE_NOTE;
    else status.textContent = message;
    status.classList.toggle('is-error', state === 'error');
    status.classList.toggle('is-success', state === 'success');
  }

  // Keep whatever the ad or link carried so GHL sees the source.
  function attribution() {
    var params = new URLSearchParams(window.location.search);
    var out = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(function (key) {
      var value = params.get(key);
      if (value) out[key] = value.slice(0, 120);
    });
    if (document.referrer) out.referrer = document.referrer.slice(0, 300);
    return out;
  }

  function choice(field) {
    var picked = form.querySelector('input[name="' + field + '"]:checked');
    return picked ? picked.value : '';
  }

  // Each question that needs an answer, in the order it appears.
  var REQUIRED = [
    { name: 'email', message: 'That email address does not look right.', ok: function () { return EMAIL_RE.test(email.value.trim()); } },
    { name: 'sends_for', message: 'Tell us who you send for.', ok: function () { return choice('sends_for'); } },
    { name: 'mailboxes', message: 'Tell us how many mailboxes you run.', ok: function () { return choice('mailboxes'); } },
    { name: 'sequencer', message: 'Choose your sequencer.', ok: function () { return form.elements.sequencer.value; } }
  ];

  function mark(field, bad) {
    var el = form.querySelector('[name="' + field + '"]');
    if (el.type === 'radio') el.closest('.field').classList.toggle('is-missing', bad);
    else if (bad) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
    return el;
  }

  ['input', 'change'].forEach(function (type) {
    form.addEventListener(type, function (event) {
      if (REQUIRED.some(function (q) { return q.name === event.target.name; })) mark(event.target.name, false);
      if (status.classList.contains('is-error')) setNote(IDLE_NOTE, 'idle');
    });
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();

    if (form.classList.contains('is-loading') || form.dataset.done === 'true') return;

    var address = email.value.trim();
    for (var i = 0; i < REQUIRED.length; i++) {
      if (!REQUIRED[i].ok()) {
        mark(REQUIRED[i].name, true).focus();
        setNote(REQUIRED[i].message, 'error');
        return;
      }
    }

    form.classList.add('is-loading');
    button.disabled = true;
    setNote('Sending your application…', 'idle');

    fetch('/api/waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: address,
        name: name.value.trim(),
        sends_for: choice('sends_for'),
        mailboxes: choice('mailboxes'),
        sequencer: form.elements.sequencer.value,
        profile: form.elements.profile.value.trim(),
        reason: form.elements.reason.value.trim(),
        company_website: honeypot.value, // honeypot, must stay empty
        attribution: attribution()
      })
    })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (body) {
          if (!response.ok) throw new Error(body.error || 'Request failed');
          return body;
        });
      })
      .then(function () {
        form.dataset.done = 'true';
        form.classList.remove('is-loading');
        var done = document.createElement('div');
        done.className = 'form-done';
        done.tabIndex = -1;
        var title = document.createElement('h2');
        title.textContent = 'Your application is in';
        var next = document.createElement('p');
        next.textContent = 'When there is a place for you, we will email your invite to ' + address + '.';
        done.append(title, next);
        form.append(done);
        form.classList.add('is-done');
        done.focus();
      })
      .catch(function (error) {
        form.classList.remove('is-loading');
        button.disabled = false;
        setNote(
          error && error.message && error.message !== 'Request failed'
            ? error.message
            : 'Request failed. Try again, or email hello@deliverabilitymonitor.com.',
          'error'
        );
      });
  });
})();
