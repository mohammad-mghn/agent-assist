import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPermanentExcel, parsePermanentExcel } from '@/lib/excel-export-import';
import {
  fetchGoogleSheetWorkbook,
  GOOGLE_SHEETS_ORIGINS,
  googleSheetsXlsxUrl,
  isGoogleSheetDownloadUrl,
  requestGoogleSheetsPermission,
} from '@/lib/google-sheet';
import { createSampleAppData } from '@/test/fixtures/app-data';

const SHEET_ID = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
const EXPORT_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`;

describe('googleSheetsXlsxUrl', () => {
  it.each([
    `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`,
    `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?usp=sharing`,
    `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit#gid=0`,
    `http://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`,
    `docs.google.com/spreadsheets/d/${SHEET_ID}/edit`,
    `https://docs.google.com/spreadsheets/u/0/d/${SHEET_ID}/edit?gid=0#gid=0`,
    `"https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit"`,
  ])('turns %s into the xlsx export', (input) => {
    expect(googleSheetsXlsxUrl(input)).toBe(EXPORT_URL);
  });

  it('keeps a resource key on the export url', () => {
    expect(
      googleSheetsXlsxUrl(
        `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?resourcekey=0-AbCd_Ef`,
      ),
    ).toBe(`${EXPORT_URL}&resourcekey=0-AbCd_Ef`);
  });

  it('accepts a published sheet link', () => {
    expect(
      googleSheetsXlsxUrl(
        'https://docs.google.com/spreadsheets/d/e/2PACX-1vAbCdEfGhIj/pubhtml?gid=0&single=true',
      ),
    ).toBe('https://docs.google.com/spreadsheets/d/e/2PACX-1vAbCdEfGhIj/pub?output=xlsx');
  });

  it('accepts an older key= link by rewriting it to docs.google.com', () => {
    expect(
      googleSheetsXlsxUrl(
        `https://spreadsheets.google.com/ccc?key=${SHEET_ID}`,
      ),
    ).toBe(EXPORT_URL);
  });

  it.each([
    'https://example.com/spreadsheets/d/abcdefghij/edit',
    'https://docs.google.com/document/d/abcdefghij/edit',
    'https://drive.google.com/file/d/abcdefghij/view',
    'https://docs.google.com/spreadsheets/d/short/edit',
    'not a link',
    '',
  ])('rejects %s', (input) => {
    expect(googleSheetsXlsxUrl(input)).toBeNull();
  });
});

describe('isGoogleSheetDownloadUrl', () => {
  it('allows the spreadsheet export and its googleusercontent redirect', () => {
    expect(isGoogleSheetDownloadUrl(EXPORT_URL)).toBe(true);
    expect(
      isGoogleSheetDownloadUrl(
        `https://doc-08-4o-sheets.googleusercontent.com/export/token/${SHEET_ID}?format=xlsx`,
      ),
    ).toBe(true);
  });

  it('rejects other hosts and paths', () => {
    expect(isGoogleSheetDownloadUrl('https://evil.example/export/file')).toBe(false);
    expect(
      isGoogleSheetDownloadUrl('https://docs.google.com.evil.com/spreadsheets/d/x'),
    ).toBe(false);
    expect(
      isGoogleSheetDownloadUrl(
        'https://sheets.googleusercontent.com.evil.com/export/file',
      ),
    ).toBe(false);
    expect(
      isGoogleSheetDownloadUrl('https://doc.googleusercontent.com/download/file'),
    ).toBe(false);
    expect(isGoogleSheetDownloadUrl('http://docs.google.com/spreadsheets/d/x')).toBe(
      false,
    );
  });
});

describe('fetchGoogleSheetWorkbook', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('downloads a shared sheet and keeps it readable as a workbook', async () => {
    const workbook = await buildPermanentExcel(createSampleAppData());
    const fetchMock = vi.fn(async (input: string) => {
      expect(input).toBe(EXPORT_URL);
      return new Response(workbook, { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchGoogleSheetWorkbook(
      `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit?usp=sharing`,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      const parsed = await parsePermanentExcel(result.buffer);
      expect(parsed.success).toBe(true);
    }
    expect(fetchMock).toHaveBeenCalledWith(
      EXPORT_URL,
      expect.objectContaining({ credentials: 'omit', redirect: 'follow' }),
    );
  });

  it('treats an HTML login page as unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<!doctype html><html>Sign in</html>', { status: 200 })),
    );
    await expect(
      fetchGoogleSheetWorkbook(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`),
    ).resolves.toEqual({ ok: false, error: 'unavailable' });
  });

  it('treats a failed response as unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 403 })),
    );
    await expect(
      fetchGoogleSheetWorkbook(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`),
    ).resolves.toEqual({ ok: false, error: 'unavailable' });
  });

  it('treats a network failure as unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await expect(
      fetchGoogleSheetWorkbook(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`),
    ).resolves.toEqual({ ok: false, error: 'unavailable' });
  });
});

describe('requestGoogleSheetsPermission', () => {
  afterEach(() => {
    delete (globalThis as { browser?: { permissions?: unknown } }).browser?.permissions;
  });

  it('asks for the spreadsheet hosts declared on the extension', async () => {
    const request = vi.fn(async () => true);
    const root = globalThis as unknown as {
      browser: { permissions: { request: typeof request } };
    };
    root.browser.permissions = { request };

    await expect(requestGoogleSheetsPermission()).resolves.toBe(true);
    expect(request).toHaveBeenCalledWith({ origins: [...GOOGLE_SHEETS_ORIGINS] });

    const manifest = readFileSync(resolve(process.cwd(), 'wxt.config.ts'), 'utf8');
    for (const origin of GOOGLE_SHEETS_ORIGINS) {
      expect(manifest).toContain(origin);
    }
  });

  it('reports a denied prompt', async () => {
    const request = vi.fn(async () => false);
    const root = globalThis as unknown as {
      browser: { permissions: { request: typeof request } };
    };
    root.browser.permissions = { request };
    await expect(requestGoogleSheetsPermission()).resolves.toBe(false);
  });
});
