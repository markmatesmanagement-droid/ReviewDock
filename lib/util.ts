import crypto from 'crypto';

export const SITES: Record<string, string> = {
  google: 'Google',
  facebook: 'Facebook',
  yelp: 'Yelp',
  yp: 'Yellow Pages',
  bbb: 'BBB',
  tripadvisor: 'Tripadvisor',
  trustpilot: 'Trustpilot',
  clutch: 'Clutch',
  g2: 'G2',
  agencyspotter: 'Agency Spotter',
  goodfirms: 'GoodFirms',
  designrush: 'DesignRush',
  sortlist: 'Sortlist',
  other: 'Other',
};

export function siteName(s: string) {
  return SITES[s] || s;
}
export function appUrl() {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}
export function token(n = 16) {
  return crypto.randomBytes(n).toString('base64url');
}
export function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'business';
}
export function esc(s: any) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
export function stars(n: number) {
  return '★'.repeat(Math.max(0, Math.min(5, n))) + '☆'.repeat(5 - Math.max(0, Math.min(5, n)));
}
export function fmtDate(d: any) {
  if (!d) return '';
  const x = new Date(d);
  return x.toISOString().slice(0, 10);
}
// Minimal CSV parser (quotes, commas, newlines)
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}
export function csvRows(text: string): Record<string, string>[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}
export function toCsv(rows: any[][]): string {
  return rows.map((r) => r.map((v) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');
}
export function fill(tpl: string, vars: Record<string, string>) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => vars[k] ?? '');
}

export const DEFAULT_STEPS = [
  { delay_hours: 0, subject: 'How was your visit with {{business}}?',
    body: 'Hi {{first_name}},\n\nThanks for choosing {{business}}. Could you take a minute to tell us how we did?\n\n{{link}}\n\nThank you,\n{{business}}' },
  { delay_hours: 72, subject: 'A quick reminder from {{business}}',
    body: 'Hi {{first_name}},\n\nIn case this got buried: we would value your feedback on {{business}}.\n\n{{link}}\n\nThank you,\n{{business}}' },
  { delay_hours: 168, subject: 'Last note from {{business}}',
    body: 'Hi {{first_name}},\n\nOne last nudge. Sharing your experience takes about a minute and helps other customers.\n\n{{link}}\n\nThank you,\n{{business}}' },
];
export const DEFAULT_SMS = [
  { delay_hours: 0, subject: '', body: '{{business}}: thanks for your visit, {{first_name}}! Tell us how we did: {{link}} Reply STOP to opt out.' },
  { delay_hours: 72, subject: '', body: '{{business}}: a quick reminder to share your feedback: {{link}} Reply STOP to opt out.' },
];

export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
