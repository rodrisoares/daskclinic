/**
 * Parser leve de User-Agent. Não cobre 100% dos casos, mas resolve os
 * navegadores/sistemas mais comuns sem adicionar dependência externa.
 *
 * Retorna sempre strings curtas (cabem em VARCHAR(60)/(40)).
 */

export interface ParsedUserAgent {
  browser: string | null;
  os: string | null;
  device: string | null;
}

const BROWSER_PATTERNS: Array<[RegExp, string]> = [
  [/Edg\/[\d.]+/i, 'Edge'],
  [/OPR\/[\d.]+/i, 'Opera'],
  [/Opera\/[\d.]+/i, 'Opera'],
  [/Vivaldi\/[\d.]+/i, 'Vivaldi'],
  [/Brave\/[\d.]+/i, 'Brave'],
  [/Chrome\/[\d.]+/i, 'Chrome'],
  [/Firefox\/[\d.]+/i, 'Firefox'],
  [/Safari\/[\d.]+/i, 'Safari'],
  [/MSIE [\d.]+|Trident\/[\d.]+/i, 'Internet Explorer'],
  [/PostmanRuntime/i, 'Postman'],
  [/curl\//i, 'curl'],
];

const OS_PATTERNS: Array<[RegExp, string]> = [
  [/Windows NT 10\.0/i, 'Windows 10/11'],
  [/Windows NT 6\.3/i, 'Windows 8.1'],
  [/Windows NT 6\.2/i, 'Windows 8'],
  [/Windows NT 6\.1/i, 'Windows 7'],
  [/Windows/i, 'Windows'],
  [/Android [\d.]+/i, 'Android'],
  [/iPhone|iPad|iPod/i, 'iOS'],
  [/Mac OS X/i, 'macOS'],
  [/CrOS/i, 'ChromeOS'],
  [/Ubuntu/i, 'Ubuntu'],
  [/Linux/i, 'Linux'],
];

function detectDevice(ua: string): string | null {
  if (/iPad|Tablet|PlayBook/i.test(ua)) return 'Tablet';
  if (/iPhone|iPod|Android.*Mobile|Mobile/i.test(ua)) return 'Mobile';
  if (!ua) return null;
  return 'Desktop';
}

export function parseUserAgent(ua: string | null | undefined): ParsedUserAgent {
  if (!ua) return { browser: null, os: null, device: null };

  let browser: string | null = null;
  for (const [pattern, label] of BROWSER_PATTERNS) {
    if (pattern.test(ua)) {
      browser = label;
      break;
    }
  }

  let os: string | null = null;
  for (const [pattern, label] of OS_PATTERNS) {
    if (pattern.test(ua)) {
      os = label;
      break;
    }
  }

  return {
    browser,
    os,
    device: detectDevice(ua),
  };
}
