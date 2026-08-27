/** Сумма в рублях прописью (для счетов и актов). */

const ONES_M = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
const ONES_F = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
const TEENS = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
const TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
const HUNDREDS = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];

/** Выбор формы слова: 1 рубль / 2 рубля / 5 рублей */
export function plural(n: number, forms: [string, string, string]): string {
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 14) return forms[2];
  if (mod10 === 1) return forms[0];
  if (mod10 >= 2 && mod10 <= 4) return forms[1];
  return forms[2];
}

function tripletToWords(n: number, feminine: boolean): string[] {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const o = n % 10;
  if (h) parts.push(HUNDREDS[h]);
  if (t === 1) {
    parts.push(TEENS[o]);
  } else {
    if (t) parts.push(TENS[t]);
    if (o) parts.push(feminine ? ONES_F[o] : ONES_M[o]);
  }
  return parts;
}

function intToWords(value: number): string {
  if (value === 0) return 'ноль';
  const groups: Array<{ divider: number; feminine: boolean; forms: [string, string, string] | null }> = [
    { divider: 1_000_000_000, feminine: false, forms: ['миллиард', 'миллиарда', 'миллиардов'] },
    { divider: 1_000_000, feminine: false, forms: ['миллион', 'миллиона', 'миллионов'] },
    { divider: 1_000, feminine: true, forms: ['тысяча', 'тысячи', 'тысяч'] },
    { divider: 1, feminine: false, forms: null },
  ];

  let rest = value;
  const words: string[] = [];
  for (const g of groups) {
    const count = Math.floor(rest / g.divider);
    rest %= g.divider;
    if (!count) continue;
    words.push(...tripletToWords(count, g.feminine));
    if (g.forms) words.push(plural(count, g.forms));
  }
  return words.join(' ');
}

/** «двадцать» — целое число прописью в нижнем регистре (для «20 (двадцать) рабочих дней»). */
export function numInWords(value: number): string {
  return intToWords(Math.round(Math.abs(value)));
}



/** «Пятьсот шестьдесят тысяч семьсот восемьдесят девять рублей 87 копеек» */
export function rubInWords(amount: number): string {
  const rounded = Math.round(Math.abs(amount) * 100);
  const rubles = Math.floor(rounded / 100);
  const kopecks = rounded % 100;
  const words = intToWords(rubles);
  const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
  const rubWord = plural(rubles, ['рубль', 'рубля', 'рублей']);
  const kopWord = plural(kopecks, ['копейка', 'копейки', 'копеек']);
  return `${capitalized} ${rubWord} ${String(kopecks).padStart(2, '0')} ${kopWord}`;
}
