import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DataExportBox } from '@/components/sidebar/right/DataExportBox';
import type { ExportFormat } from '@/components/sidebar/right/FormatTabs';
import { GoogleSheetImport } from '@/components/sidebar/right/GoogleSheetImport';

const SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit';

describe('GoogleSheetImport', () => {
  it('imports the pasted link as permanent or temp data', async () => {
    const user = userEvent.setup();
    const onImportPermanent = vi.fn(async () => undefined);
    const onImportTemp = vi.fn(async () => undefined);
    render(
      <GoogleSheetImport
        onImportPermanent={onImportPermanent}
        onImportTemp={onImportTemp}
      />,
    );

    const permanent = screen.getByRole('button', { name: 'right.importPermanentSheet' });
    const temp = screen.getByRole('button', { name: 'right.importTempSheet' });
    expect(permanent).toBeDisabled();
    expect(temp).toBeDisabled();

    await user.type(screen.getByLabelText('right.googleSheetLabel'), SHEET_URL);
    await user.click(permanent);
    expect(onImportPermanent).toHaveBeenCalledWith(SHEET_URL);

    await user.click(temp);
    expect(onImportTemp).toHaveBeenCalledWith(SHEET_URL);
  });
});

describe('DataExportBox google sheet link', () => {
  it('shows the sheet link on Excel and hides it on JSON', async () => {
    const user = userEvent.setup();

    function Harness() {
      const [format, setFormat] = useState<ExportFormat>('excel');
      return (
        <DataExportBox
          format={format}
          onFormatChange={setFormat}
          accept=".xlsx"
          onDownloadPermanentTemplate={vi.fn()}
          onDownloadTempTemplate={vi.fn()}
          onExportPermanent={vi.fn()}
          onImportPermanent={vi.fn()}
          onImportPermanentFile={vi.fn()}
          onExportTemp={vi.fn()}
          onImportTemp={vi.fn()}
          onImportTempFile={vi.fn()}
          onInvalidImportFile={vi.fn()}
          onImportPermanentSheet={vi.fn(async () => undefined)}
          onImportTempSheet={vi.fn(async () => undefined)}
        />
      );
    }

    render(<Harness />);
    expect(screen.getByLabelText('right.googleSheetLabel')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'right.formatJson' }));
    expect(screen.queryByLabelText('right.googleSheetLabel')).not.toBeInTheDocument();
  });
});
