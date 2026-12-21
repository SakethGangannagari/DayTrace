import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'h1',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'a',
  'div',
  'span',
];

const ALLOWED_ATTR = ['href', 'target', 'rel'];

export function sanitizeHtml(dirtyHtml = '') {
  return DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
  });
}

export function stripHtml(html = '') {
  const spaced = String(html).replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>|<br\s*\/?>/gi, ' ');
  const clean = DOMPurify.sanitize(spaced, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
  return clean.replace(/\s+/g, ' ').trim();
}

export function getExcerpt(entry, maxLength = 155) {
  const text = stripHtml(entry?.contentHtml || entry?.personalExperiences || '');
  if (!text) return 'No diary body text recorded yet.';
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trimEnd()}…`;
}

export function countWords(entry) {
  const combined = [
    stripHtml(entry?.contentHtml || ''),
    entry?.workCompleted || '',
    entry?.pendingWork || '',
    entry?.learnedToday || '',
    entry?.personalExperiences || '',
    entry?.tomorrowPlan || '',
  ]
    .join(' ')
    .trim();
  if (!combined) return 0;
  return combined.split(/\s+/).filter(Boolean).length;
}
