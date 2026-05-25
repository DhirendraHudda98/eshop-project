export function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const regex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return regex.test(email.trim());
}

export function isValidName(name) {
  if (!name || typeof name !== 'string') return false;
  const trimmed = name.trim();
  // Name should be at least 2 characters, containing letters and spaces only
  return trimmed.length >= 2 && /^[a-zA-Z\s]+$/.test(trimmed);
}

export function isValidPhone(phone) {
  if (!phone || typeof phone !== 'string') return false;
  const clean = phone.replace(/[\s-]/g, '');
  // Matches optional +91 or 0 prefix followed by 10 digits starting with 6-9
  return /^(?:\+91|0)?[6-9]\d{9}$/.test(clean);
}

export function isValidPrice(price) {
  if (price === null || price === undefined) return false;
  const val = Number(price);
  return !isNaN(val) && val >= 0;
}

export function isValidCouponCode(code) {
  if (!code || typeof code !== 'string') return false;
  // Code should be alphanumeric, between 3 and 15 characters
  return /^[A-Z0-9]{3,15}$/.test(code.trim().toUpperCase());
}

export function sanitizeText(text, maxLength = 250) {
  if (!text || typeof text !== 'string') return '';
  let sanitized = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
  
  if (sanitized.length > maxLength) {
    sanitized = sanitized.substring(0, maxLength) + '...';
  }
  return sanitized;
}
