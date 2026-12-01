/**
 * Normalizes Egyptian mobile phone numbers into E.164 format (+201XXXXXXXXX).
 * Supports inputs such as:
 * - 01012345678
 * - 1012345678
 * - +201012345678
 * - 00201012345678
 * - 201012345678
 */
export function normalizeEgyptianPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, '');

  let local = '';
  if (digits.startsWith('0020')) {
    local = digits.slice(4);
  } else if (digits.startsWith('20') && digits.length === 12) {
    local = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    local = digits.slice(1);
  } else if (digits.length === 10 && digits.startsWith('1')) {
    local = digits;
  } else {
    return null;
  }

  // Egyptian mobile prefixes: 10 (Vodafone), 11 (Etisalat/e&), 12 (Orange), 15 (WE)
  if (!/^1[0125]\d{8}$/.test(local)) {
    return null;
  }

  return `+20${local}`;
}

export function formatEgyptianPhone(e164: string): string {
  const clean = e164.replace(/[^\d]/g, '');
  if (clean.length === 12 && clean.startsWith('20')) {
    const local = clean.slice(2); // 10XXXXXXXX
    return `+20 ${local.slice(0, 2)} ${local.slice(2, 6)} ${local.slice(6)}`;
  }
  return e164;
}

export function phoneToSyntheticEmail(e164Phone: string): string {
  const digits = e164Phone.replace(/[^\d]/g, '');
  return `member.${digits}@fibersheliopolis.eg`;
}

export function toWhatsAppDigits(e164Phone: string): string {
  return e164Phone.replace(/[^\d]/g, '');
}
