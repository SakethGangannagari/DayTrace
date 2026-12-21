import sanitizeHtmlLib from 'sanitize-html';

export function sanitizeRichText(dirty = '') {
  return sanitizeHtmlLib(String(dirty || ''), {
    allowedTags: [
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
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
  });
}

export function cleanText(value, maxLength = 5000) {
  if (value === null || value === undefined) return '';
  return String(value).trim().slice(0, maxLength);
}
