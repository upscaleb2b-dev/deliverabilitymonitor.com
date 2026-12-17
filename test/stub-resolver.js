/**
 * A resolver with a fixed DNS zone, so tests drive the real analysis and tool
 * code without touching the network.
 */

import crypto from 'node:crypto';

import { RCODE } from '../api/_lib/resolver.js';

/** A real 2048-bit RSA public key, so DKIM fixtures parse like the real thing. */
export const TEST_DKIM_KEY = crypto
  .generateKeyPairSync('rsa', { modulusLength: 2048 })
  .publicKey.export({ type: 'spki', format: 'der' })
  .toString('base64');

export function stubResolver(zone = {}) {
  const txt = zone.txt || {};
  const mx = zone.mx || {};
  const a = zone.a || {};
  const ns = zone.ns || {};
  const calls = [];

  return {
    calls,
    async txt(name) {
      calls.push(['txt', name]);
      return txt[name] ? [].concat(txt[name]) : [];
    },
    async mx(name) {
      calls.push(['mx', name]);
      return (mx[name] || []).slice().sort((x, y) => x.preference - y.preference);
    },
    async a(name) {
      calls.push(['a', name]);
      return a[name] ? [].concat(a[name]) : [];
    },
    async ns(name) {
      calls.push(['ns', name]);
      return ns[name] ? [].concat(ns[name]) : [];
    },
    async query(name, type) {
      calls.push(['query', name, type]);
      const hit = a[name];
      if (!hit) return { status: RCODE.NXDOMAIN, answers: [] };
      return {
        status: RCODE.NOERROR,
        answers: [].concat(hit).map((data) => ({ name, type: 1, TTL: 60, data })),
      };
    },
  };
}

/** A domain with everything configured correctly. */
export const HEALTHY_ZONE = {
  txt: {
    'good.test': 'v=spf1 include:_spf.provider.test -all',
    '_spf.provider.test': 'v=spf1 ip4:198.51.100.0/24 -all',
    '_dmarc.good.test': 'v=DMARC1; p=reject; rua=mailto:dmarc@good.test; adkim=s; aspf=s',
    'google._domainkey.good.test': 'v=DKIM1; k=rsa; p=' + TEST_DKIM_KEY,
  },
  mx: {
    'good.test': [
      { preference: 1, exchange: 'aspmx.l.google.com' },
      { preference: 5, exchange: 'alt1.aspmx.l.google.com' },
    ],
  },
};

/** A domain whose SPF goes over the 10-lookup limit once includes expand. */
export const OVER_LIMIT_ZONE = {
  txt: {
    'bloated.test': 'v=spf1 include:i1.test include:i2.test include:i3.test ~all',
    'i1.test': 'v=spf1 include:j1.test include:j2.test include:j3.test ~all',
    'i2.test': 'v=spf1 include:j4.test include:j5.test include:j6.test ~all',
    'i3.test': 'v=spf1 include:j7.test include:j8.test ~all',
    'j1.test': 'v=spf1 ip4:203.0.113.1 ~all',
    'j2.test': 'v=spf1 ip4:203.0.113.2 ~all',
    'j3.test': 'v=spf1 ip4:203.0.113.3 ~all',
    'j4.test': 'v=spf1 ip4:203.0.113.4 ~all',
    'j5.test': 'v=spf1 ip4:203.0.113.5 ~all',
    'j6.test': 'v=spf1 ip4:203.0.113.6 ~all',
    'j7.test': 'v=spf1 ip4:203.0.113.7 ~all',
    'j8.test': 'v=spf1 ip4:203.0.113.8 ~all',
  },
};
