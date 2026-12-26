// POST /api/waitlist — pushes an application for the closed beta into GoHighLevel.
// The route keeps its old name because the CRM and past links use it.
//
// Two delivery modes, picked by whichever env var is set:
//   1. GHL_WEBHOOK_URL   — an inbound webhook from a GHL workflow trigger (no key needed).
//   2. GHL_API_TOKEN     — a Private Integration token for the GHL v2 contacts API.
// GHL_WEBHOOK_URL wins if both are present.

const GHL_LOCATION_ID = process.env.GHL_LOCATION_ID || 'rEOhehvSrqKntIWlFlWl';
const GHL_API_VERSION = '2021-07-28';
const CONTACTS_ENDPOINT = 'https://services.leadconnectorhq.com/contacts/';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_FIELD = 200;

// Best-effort throttle. Serverless instances are ephemeral and not shared, so this
// blunts a single noisy client rather than acting as real abuse protection.
const RATE_LIMIT = { windowMs: 60_000, max: 5 };
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_LIMIT.windowMs);
  recent.push(now);
  hits.set(ip, recent);

  if (hits.size > 5000) hits.clear();
  return recent.length > RATE_LIMIT.max;
}

function clean(value) {
  return typeof value === 'string' ? value.trim().slice(0, MAX_FIELD) : '';
}

// The answers an application may carry. Anything outside these lists is
// dropped rather than passed on, so a tag in the CRM is always one of these.
const CHOICES = {
  sends_for: { own: 'Their own company', clients: 'Clients, as an agency' },
  mailboxes: { 'under-20': 'Under 20', '20-100': '20 to 100', '100-500': '100 to 500', 'over-500': 'Over 500' },
  sequencer: { instantly: 'Instantly', smartlead: 'Smartlead', plusvibe: 'PlusVibe', emailbison: 'EmailBison', lemlist: 'lemlist', salesforge: 'Salesforge', other: 'Something else' }
};
const TAG_PREFIX = { sends_for: 'sends-for', mailboxes: 'mailboxes', sequencer: 'sequencer' };
const MAX_REASON = 1000;

function readApplication(body) {
  const answers = {};
  const tags = [];
  for (const [field, options] of Object.entries(CHOICES)) {
    const value = clean(body[field]);
    if (Object.hasOwn(options, value)) {
      answers[field] = options[value];
      tags.push(`${TAG_PREFIX[field]}-${value}`);
    }
  }
  const profile = clean(body.profile);
  if (profile) answers.profile = profile;
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, MAX_REASON) : '';
  if (reason) answers.reason = reason;
  return { answers, tags };
}

function applicationNote(answers) {
  const lines = [
    ['Sends for', answers.sends_for],
    ['Mailboxes', answers.mailboxes],
    ['Sequencer', answers.sequencer],
    ['LinkedIn or X', answers.profile],
    ['Why they applied', answers.reason]
  ].filter(([, value]) => value);
  return lines.length
    ? 'Beta application, deliverabilitymonitor.com\n\n' + lines.map(([k, v]) => `${k}: ${v}`).join('\n')
    : '';
}

function splitName(full) {
  const parts = full.split(/\s+/).filter(Boolean);
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') };
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return null; }
  }
  return {};
}

async function sendToWebhook(url, payload) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`GHL webhook responded ${response.status}: ${await response.text()}`);
  }
}

async function sendToContactsApi(token, payload) {
  const { firstName, lastName } = splitName(payload.name);
  const headers = {
    Authorization: `Bearer ${token}`,
    Version: GHL_API_VERSION,
    'Content-Type': 'application/json',
    Accept: 'application/json'
  };

  const response = await fetch(CONTACTS_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      locationId: GHL_LOCATION_ID,
      email: payload.email,
      firstName,
      lastName,
      name: payload.name || undefined,
      source: payload.source,
      tags: payload.tags,
      customFields: [],
      attributionSource: {
        url: payload.attribution.referrer,
        campaign: payload.attribution.utm_campaign,
        utmSource: payload.attribution.utm_source,
        utmMedium: payload.attribution.utm_medium,
        utmContent: payload.attribution.utm_content,
        referrer: payload.attribution.referrer
      }
    })
  });

  const text = await response.text();
  let data = {};
  try { data = JSON.parse(text); } catch { /* not JSON; handled below */ }

  let contactId;
  if (response.ok) {
    contactId = data.contact?.id;
  } else if (response.status === 400 && /duplicat/i.test(text)) {
    // Already a contact, for example a Pulse reader. The contact is kept, but
    // the application is new, so its tags still have to be added.
    contactId = data.meta?.contactId;
    if (contactId) {
      await addToContact(contactId, 'tags', { tags: payload.tags }, headers);
    }
  } else {
    throw new Error(`GHL contacts API responded ${response.status}: ${text}`);
  }

  if (payload.note) {
    if (contactId) await addToContact(contactId, 'notes', { body: payload.note }, headers);
    else console.error('GHL gave no contact id, so the application answers were not saved as a note.');
  }
}

// The contact already exists by the time this runs, so a failure here is
// logged and not shown to the applicant: asking them to try again would not help.
async function addToContact(contactId, what, body, headers) {
  try {
    const response = await fetch(`${CONTACTS_ENDPOINT}${encodeURIComponent(contactId)}/${what}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
    if (!response.ok) console.error(`GHL ${what} for an application responded ${response.status}`);
  } catch (error) {
    console.error(`GHL ${what} for an application failed:`, error.message);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'unknown';

  if (rateLimited(ip)) {
    return res.status(429).json({ error: 'Too many applications from this connection. Try again shortly.' });
  }

  const body = readBody(req);
  if (!body) return res.status(400).json({ error: 'Invalid request body.' });

  // Honeypot: real people never fill this in.
  if (clean(body.company_website)) return res.status(200).json({ ok: true });

  const email = clean(body.email).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  const attribution = {};
  if (body.attribution && typeof body.attribution === 'object') {
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'referrer']) {
      const value = clean(body.attribution[key]);
      if (value) attribution[key] = value;
    }
  }

  const { answers, tags } = readApplication(body);

  const payload = {
    email,
    name: clean(body.name),
    source: 'Website Waitlist — deliverabilitymonitor.com',
    tags: ['waitlist', 'deliverability-monitor', ...tags],
    // Flat as well as in the note, so a GHL workflow can map either one.
    ...answers,
    note: applicationNote(answers),
    locationId: GHL_LOCATION_ID,
    submittedAt: new Date().toISOString(),
    attribution
  };

  const webhookUrl = process.env.GHL_WEBHOOK_URL;
  const apiToken = process.env.GHL_API_TOKEN;

  if (!webhookUrl && !apiToken) {
    console.error('Waitlist signup dropped — set GHL_WEBHOOK_URL or GHL_API_TOKEN.', { email });
    return res.status(500).json({ error: 'Applications are not open yet. Please email us instead.' });
  }

  try {
    if (webhookUrl) {
      await sendToWebhook(webhookUrl, payload);
    } else {
      await sendToContactsApi(apiToken, payload);
    }
  } catch (error) {
    console.error('GHL delivery failed:', error.message);
    return res.status(502).json({ error: 'We could not save your application just now. Please try again.' });
  }

  return res.status(200).json({ ok: true });
}
