import { useState } from 'react';
import { Loader2, Sheet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiLocale } from '@/hooks/use-ui-locale';

interface GoogleSheetImportProps {
  onImportPermanent: (url: string) => Promise<void>;
  onImportTemp: (url: string) => Promise<void>;
}

export function GoogleSheetImport({
  onImportPermanent,
  onImportTemp,
}: GoogleSheetImportProps) {
  const { t } = useUiLocale();
  const [sheetUrl, setSheetUrl] = useState('');
  const [importing, setImporting] = useState<'permanent' | 'temp' | null>(null);
  const trimmedUrl = sheetUrl.trim();
  const canImport = trimmedUrl.length > 0 && importing === null;
  const buttonClassName =
    'h-auto w-full min-w-0 items-start justify-start gap-2 whitespace-normal py-2.5';

  const runImport = (kind: 'permanent' | 'temp') => {
    if (!canImport) return;
    setImporting(kind);
    const task =
      kind === 'permanent'
        ? onImportPermanent(trimmedUrl)
        : onImportTemp(trimmedUrl);
    void Promise.resolve(task).finally(() => setImporting(null));
  };

  return (
    <div className="space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/20 p-3">
      <label
        htmlFor="google-sheet-url"
        className="text-xs font-medium text-[var(--color-foreground)]"
      >
        {t('right.googleSheetLabel')}
      </label>
      <input
        id="google-sheet-url"
        type="url"
        inputMode="url"
        dir="ltr"
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder={t('right.googleSheetPlaceholder')}
        aria-describedby="google-sheet-hint"
        value={sheetUrl}
        disabled={importing !== null}
        onChange={(event) => setSheetUrl(event.target.value)}
        className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-left text-sm shadow-sm placeholder:text-[var(--color-muted-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:cursor-not-allowed disabled:opacity-50"
      />
      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="outline"
          className={buttonClassName}
          disabled={!canImport}
          onClick={() => runImport('permanent')}
        >
          {importing === 'permanent' ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <Sheet className="h-4 w-4 shrink-0" />
          )}
          <span className="min-w-0 text-start">{t('right.importPermanentSheet')}</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          className={buttonClassName}
          disabled={!canImport}
          onClick={() => runImport('temp')}
        >
          {importing === 'temp' ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <Sheet className="h-4 w-4 shrink-0" />
          )}
          <span className="min-w-0 text-start">{t('right.importTempSheet')}</span>
        </Button>
      </div>
      <p
        id="google-sheet-hint"
        className="text-xs leading-relaxed text-[var(--color-muted-foreground)]"
      >
        {t('right.googleSheetHint')}
      </p>
    </div>
  );
}
