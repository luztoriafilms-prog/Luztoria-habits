/**
 * Formato de números de Costa Rica: espacio para miles y coma decimal.
 * `useGrouping: 'always'` fuerza el separador también en 4 cifras
 * (por defecto el español escribe "1500" sin separar).
 */
const intFmt = new Intl.NumberFormat('es-CR', {
  maximumFractionDigits: 0,
  useGrouping: 'always',
} as Intl.NumberFormatOptions);

export function formatInt(n: number): string {
  return intFmt.format(Math.round(n));
}

export function formatNumber(n: number, decimals = 2): string {
  return new Intl.NumberFormat('es-CR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: 'always',
  } as Intl.NumberFormatOptions).format(n);
}

export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)} %`;
}

/** Monto en céntimos/centavos -> "₡15 000,00" o "$1 500,00". */
export function formatMoney(minor: number, currency: 'CRC' | 'USD'): string {
  const sign = minor < 0 ? '−' : '';
  const symbol = currency === 'CRC' ? '₡' : '$';
  return `${sign}${symbol}${formatNumber(Math.abs(minor) / 100, 2)}`;
}

/**
 * Lee lo que escribe el usuario ("15 000,50", "15.000,50", "15000.5") y lo
 * devuelve en céntimos. Devuelve null si no se entiende.
 */
export function parseMoney(input: string): number | null {
  let s = input.replace(/[₡$\s  ]/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    // El que aparece de último es el decimal.
    const dec = lastComma > lastDot ? ',' : '.';
    const thou = dec === ',' ? '.' : ',';
    s = s.split(thou).join('').replace(dec, '.');
  } else if (lastComma > -1) {
    // Solo comas: decimal si hay 1-2 cifras después, si no son miles.
    const tail = s.length - lastComma - 1;
    s = tail <= 2 && s.split(',').length === 2 ? s.replace(',', '.') : s.split(',').join('');
  } else if (lastDot > -1) {
    const tail = s.length - lastDot - 1;
    if (!(tail <= 2 && s.split('.').length === 2)) s = s.split('.').join('');
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

/**
 * Para pantallas: colones sin céntimos (₡15 000) salvo que los tenga,
 * dólares siempre con dos decimales ($1 500,00).
 */
export function formatAmount(minor: number, currency: 'CRC' | 'USD'): string {
  const m = Math.round(minor);
  if (currency === 'USD' || m % 100 !== 0) return formatMoney(m, currency);
  const sign = m < 0 ? '−' : '';
  return `${sign}₡${formatInt(Math.abs(m) / 100)}`;
}
