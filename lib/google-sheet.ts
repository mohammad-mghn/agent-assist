import { browser } from 'wxt/browser';

/**
 * Public Google Sheets links are downloaded as xlsx.
 * Google redirects that export from docs.google.com to a googleusercontent.com URL,
 * so both hosts are requested together. Keep this list in sync with wxt.config.ts.
 */
export const GOOGLE_SHEETS_ORIGINS = [
  'https://docs.google.com/spreadsheets/*',
  'https://*.googleusercontent.com/export/*',
] as const;

const SHEET_HOSTS = new Set(['docs.google.com', 'spreadsheets.google.com']);
const SHEET_TOKEN = /^[a-zA-Z0-9-_]{10,200}$/;
const RESOURCE_KEY = /^[a-zA-Z0-9-_]{1,200}$/;
const BIDI_AND_ZERO_WIDTH = /[\u200B-\u200D\uFEFF\u200E\u200F\u202A-\u202E]/g;
const XLSX_MAGIC = [0x50, 0x4b, 0x03, 0x04];

export type GoogleSheetFetchResult =
  | { ok: true; buffer: ArrayBuffer }
  | { ok: false; error: 'invalid_url' | 'unavailable' };

function cleanSheetInput(input: string): string {
  let value = input.replace(BIDI_AND_ZERO_WIDTH, '').trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value.replace(/^\/+/, '')}`;
}

function isSheetToken(value: string): boolean {
  return SHEET_TOKEN.test(value);
}

function fileExportUrl(id: string, source: URL): string | null {
  if (!isSheetToken(id)) return null;
  const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${id}/export`);
  exportUrl.searchParams.set('format', 'xlsx');
  const resourceKey = source.searchParams.get('resourcekey');
  if (resourceKey && RESOURCE_KEY.test(resourceKey)) {
    exportUrl.searchParams.set('resourcekey', resourceKey);
  }
  return exportUrl.toString();
}

function publishedExportUrl(id: string): string | null {
  if (!isSheetToken(id)) return null;
  const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/e/${id}/pub`);
  exportUrl.searchParams.set('output', 'xlsx');
  return exportUrl.toString();
}

export function googleSheetsXlsxUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(cleanSheetInput(input));
  } catch {
    return null;
  }
  if (url.username || url.password || url.port !== '') return null;
  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.protocol !== 'https:') return null;
  if (!SHEET_HOSTS.has(url.hostname)) return null;

  const published = url.pathname.match(
    /\/spreadsheets\/(?:u\/\d+\/)?d\/e\/([a-zA-Z0-9-_]+)/,
  );
  if (published?.[1]) return publishedExportUrl(published[1]);

  const file = url.pathname.match(
    /\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9-_]+)/,
  );
  if (file?.[1] && file[1] !== 'e') return fileExportUrl(file[1], url);

  if (
    url.hostname === 'spreadsheets.google.com' ||
    url.pathname.toLowerCase().includes('spreadsheet')
  ) {
    const key = url.searchParams.get('key') ?? url.searchParams.get('id');
    if (key) return fileExportUrl(key, url);
  }
  return null;
}

export function isGoogleSheetDownloadUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  if (url.hostname === 'docs.google.com') {
    return url.pathname.startsWith('/spreadsheets/');
  }
  return (
    url.hostname.endsWith('.googleusercontent.com') &&
    url.pathname.startsWith('/export/')
  );
}

function isXlsxBuffer(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < XLSX_MAGIC.length) return false;
  const bytes = new Uint8Array(buffer, 0, XLSX_MAGIC.length);
  return XLSX_MAGIC.every((byte, index) => bytes[index] === byte);
}

/**
 * Must call permissions.request in the same turn as the click.
 * Awaiting anything before it drops the user gesture and Chrome blocks the prompt.
 */
export function requestGoogleSheetsPermission(): Promise<boolean> {
  const permissions = browser?.permissions;
  if (!permissions?.request) return Promise.resolve(true);
  try {
    return Promise.resolve(
      permissions.request({ origins: [...GOOGLE_SHEETS_ORIGINS] }),
    ).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

export async function fetchGoogleSheetWorkbook(
  input: string,
): Promise<GoogleSheetFetchResult> {
  const exportUrl = googleSheetsXlsxUrl(input);
  if (!exportUrl) return { ok: false, error: 'invalid_url' };

  try {
    const response = await fetch(exportUrl, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'follow',
    });
    if (!response.ok) return { ok: false, error: 'unavailable' };
    if (response.url && !isGoogleSheetDownloadUrl(response.url)) {
      return { ok: false, error: 'unavailable' };
    }
    const buffer = await response.arrayBuffer();
    if (!isXlsxBuffer(buffer)) return { ok: false, error: 'unavailable' };
    return { ok: true, buffer };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}
