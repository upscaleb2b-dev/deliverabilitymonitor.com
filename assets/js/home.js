/**
 * Homepage domain checker.
 *
 * Progressive enhancement: the markup is a plain form, and without JS the page
 * still reads fine — the button simply does nothing rather than breaking.
 */
(function () {
  'use strict';

  var form = document.getElementById('domain-check');
  if (!form) return;

  var input = form.querySelector('input[name="domain"]');
  var button = form.querySelector('button');
  var out = document.getElementById('domain-check-result');
  if (!input || !button || !out) return;

  var COLOUR = { pass: '#067647', warn: '#B54708', fail: '#B42318', unknown: '#475467' };
  var LABEL = { pass: 'PASS', warn: 'WARN', fail: 'FAIL', unknown: '—' };
  var busy = false;

  function escape(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function message(html) {
    out.innerHTML = html;
    out.hidden = false;
  }

  function render(data) {
    var rows = data.checks.map(function (c) {
      return (
        '<div style="display:flex;gap:10px;align-items:baseline;padding:7px 0;border-top:1px solid #EAECF0">' +
        '<strong style="min-width:52px;color:' + (COLOUR[c.verdict] || COLOUR.unknown) + ';font-size:12px;letter-spacing:.04em">' +
        (LABEL[c.verdict] || LABEL.unknown) + '</strong>' +
        '<span style="min-width:62px;font-weight:600">' + escape(c.name) + '</span>' +
        '<span style="color:#475467">' + escape(c.detail) + '</span>' +
        '</div>'
      );
    }).join('');

    message(
      '<div style="margin-top:18px;max-width:640px;margin-left:auto;margin-right:auto;text-align:left;' +
      'background:#FFFFFF;border:1px solid #E4E7EC;border-radius:12px;padding:18px 20px">' +
      '<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">' +
      '<span style="font-size:30px;font-weight:700;line-height:1">' + escape(data.grade) + '</span>' +
      '<span><strong>' + escape(data.domain) + '</strong><br>' +
      '<span style="color:#475467;font-size:13px">' + escape(data.headline) + '</span></span>' +
      '</div>' + rows +
      '<p style="margin:12px 0 0;color:#667085;font-size:12px;line-height:1.5">' + escape(data.note) + '</p>' +
      '</div>'
    );
  }

  function check() {
    if (busy) return;
    var domain = input.value.trim();
    if (!domain) {
      message('<p style="margin-top:12px;color:#B42318;font-size:13px">Enter a domain first.</p>');
      return;
    }

    busy = true;
    var original = button.textContent;
    button.textContent = 'Checking…';
    button.disabled = true;
    message('<p style="margin-top:12px;color:#475467;font-size:13px">Looking up DNS for ' + escape(domain) + '…</p>');

    fetch('/api/check?domain=' + encodeURIComponent(domain))
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (body) {
          if (!r.ok) throw new Error(body.error || 'That check could not be completed.');
          return body;
        });
      })
      .then(render)
      .catch(function (err) {
        message('<p style="margin-top:12px;color:#B42318;font-size:13px">' + escape(err.message) + '</p>');
      })
      .finally(function () {
        busy = false;
        button.textContent = original;
        button.disabled = false;
      });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    check();
  });
  button.addEventListener('click', function (event) {
    event.preventDefault();
    check();
  });
})();
