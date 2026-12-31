// Phone numbers for delivery addresses: Iraq (+964) by default, other countries selectable.
export const COUNTRIES = [
  { code: 'IQ', dial: '964', ar: 'العراق', en: 'Iraq', flag: '🇮🇶' },
  { code: 'SA', dial: '966', ar: 'السعودية', en: 'Saudi Arabia', flag: '🇸🇦' },
  { code: 'KW', dial: '965', ar: 'الكويت', en: 'Kuwait', flag: '🇰🇼' },
  { code: 'AE', dial: '971', ar: 'الإمارات', en: 'UAE', flag: '🇦🇪' },
  { code: 'QA', dial: '974', ar: 'قطر', en: 'Qatar', flag: '🇶🇦' },
  { code: 'BH', dial: '973', ar: 'البحرين', en: 'Bahrain', flag: '🇧🇭' },
  { code: 'OM', dial: '968', ar: 'عُمان', en: 'Oman', flag: '🇴🇲' },
  { code: 'JO', dial: '962', ar: 'الأردن', en: 'Jordan', flag: '🇯🇴' },
  { code: 'SY', dial: '963', ar: 'سوريا', en: 'Syria', flag: '🇸🇾' },
  { code: 'LB', dial: '961', ar: 'لبنان', en: 'Lebanon', flag: '🇱🇧' },
  { code: 'TR', dial: '90', ar: 'تركيا', en: 'Turkey', flag: '🇹🇷' },
  { code: 'IR', dial: '98', ar: 'إيران', en: 'Iran', flag: '🇮🇷' },
  { code: 'EG', dial: '20', ar: 'مصر', en: 'Egypt', flag: '🇪🇬' },
  { code: 'GB', dial: '44', ar: 'بريطانيا', en: 'United Kingdom', flag: '🇬🇧' },
  { code: 'DE', dial: '49', ar: 'ألمانيا', en: 'Germany', flag: '🇩🇪' },
  { code: 'SE', dial: '46', ar: 'السويد', en: 'Sweden', flag: '🇸🇪' },
  { code: 'NL', dial: '31', ar: 'هولندا', en: 'Netherlands', flag: '🇳🇱' },
  { code: 'US', dial: '1', ar: 'أمريكا / كندا', en: 'USA / Canada', flag: '🇺🇸' },
  { code: 'AU', dial: '61', ar: 'أستراليا', en: 'Australia', flag: '🇦🇺' }
];

const ARABIC = '٠١٢٣٤٥٦٧٨٩', PERSIAN = '۰۱۲۳۴۵۶۷۸۹';
export function digits(value) {
  return String(value || '')
    .replace(/[٠-٩]/g, d => ARABIC.indexOf(d))
    .replace(/[۰-۹]/g, d => PERSIAN.indexOf(d))
    .replace(/\D/g, '');
}

// Full number "+<dial> <national>" or null when it does not look valid for that country.
export function joinPhone(dial, local) {
  let n = digits(local);
  if (n.startsWith('00' + dial)) n = n.slice(2 + dial.length);
  else if (n.startsWith(dial) && n.length > dial.length + 6) n = n.slice(dial.length);
  n = n.replace(/^0+/, '');
  if (dial === '964') return /^7\d{9}$/.test(n) ? `+964 ${n}` : null;
  return /^\d{6,13}$/.test(n) && dial.length + n.length <= 15 ? `+${dial} ${n}` : null;
}

// Splits a saved number back into country + national part (Iraq when it cannot tell).
export function splitPhone(full) {
  const raw = String(full || '').trim();
  const d = digits(raw);
  if (raw.startsWith('+') || raw.startsWith('00')) {
    const rest = raw.startsWith('00') ? d.slice(2) : d;
    const match = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find(c => rest.startsWith(c.dial));
    if (match) return { dial: match.dial, local: rest.slice(match.dial.length) };
  }
  return { dial: '964', local: d.replace(/^964/, '') };
}

export function phoneValid(full) {
  const { dial, local } = splitPhone(full);
  return !!joinPhone(dial, local);
}
