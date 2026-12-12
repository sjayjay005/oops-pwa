/**
 * A spreadsheet of the ledger, built in the browser.
 *
 * Quoting is not optional: a fine's reason is free text somebody typed, and it
 * will contain commas, quotes and newlines. A naive join would shift every
 * column after it and quietly corrupt the row.
 *
 * The leading apostrophe guard is for formula injection: a cell beginning =,
 * +, - or @ is executed by Excel and Sheets when the file is opened, so a
 * reason of "=HYPERLINK(...)" becomes a live link in the treasurer's
 * spreadsheet.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function toCsv(headers: string[], rows: (string | number | null)[][]): string {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push(row.map(csvCell).join(','));
  // CRLF, because Excel on Windows treats a bare LF as one long line.
  return lines.join('\r\n');
}

export function downloadCsv(filename: string, csv: string): void {
  // The BOM makes Excel read it as UTF-8 rather than mangling anything accented.
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
