import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from './csv';

describe('csvCell', () => {
  it('quotes everything, so a comma in a reason cannot shift a column', () => {
    expect(csvCell('Late, again')).toBe('"Late, again"');
  });

  it('doubles a quote rather than ending the field early', () => {
    expect(csvCell('He said "no"')).toBe('"He said ""no"""');
  });

  it('survives a newline inside a reason', () => {
    expect(csvCell('one\ntwo')).toBe('"one\ntwo"');
  });

  it('defuses a formula, which a spreadsheet would otherwise run', () => {
    for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)']) {
      expect(csvCell(bad).startsWith('"\'')).toBe(true);
    }
  });

  it('leaves ordinary text and numbers alone', () => {
    expect(csvCell('Eish')).toBe('"Eish"');
    expect(csvCell(500)).toBe('"500"');
  });

  it('writes nothing for nothing', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
  });
});

describe('toCsv', () => {
  it('puts the headers first and separates rows with CRLF for Excel', () => {
    const out = toCsv(['When', 'Who'], [['2026-01-01', 'Thabo']]);
    expect(out).toBe('"When","Who"\r\n"2026-01-01","Thabo"');
  });

  it('handles an empty ledger without producing a broken file', () => {
    expect(toCsv(['When'], [])).toBe('"When"');
  });
});
