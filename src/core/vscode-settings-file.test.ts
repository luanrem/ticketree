import { describe, expect, it } from 'vitest';
import { formatVscodeSettings, parseVscodeSettings } from './vscode-settings-file.ts';

const PATTERN = 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**';
const VALUE = '${filename}.${extname} · 101';

describe('parseVscodeSettings', () => {
  it('reads the entries the extension wrote', () => {
    const reading = parseVscodeSettings(JSON.stringify({ version: 1, customLabels: { [PATTERN]: VALUE } }));
    expect(reading).toEqual({ kind: 'readable', customLabels: new Map([[PATTERN, VALUE]]) });
  });

  it('reads a file with no entries', () => {
    expect(parseVscodeSettings('{"version":1,"customLabels":{}}')).toEqual({ kind: 'readable', customLabels: new Map() });
  });

  it.each([
    ['text that is not JSON', 'not json', 'not valid JSON'],
    ['a JSON text that is not an object', '[1]', 'not a JSON object'],
    ['a version the extension does not know', '{"version":2,"customLabels":{}}', 'unknown version 2'],
    ['a file with no version', '{"customLabels":{}}', 'unknown version missing'],
    ['customLabels that is not an object', '{"version":1,"customLabels":[]}', '"customLabels" is not an object'],
    ['customLabels that is missing', '{"version":1}', '"customLabels" is not an object'],
    ['a value that is not text', '{"version":1,"customLabels":{"a/**":5}}', 'the value of a/** is not text'],
  ])('finds %s unreadable, and says why in one line', (_what, text, detail) => {
    const reading = parseVscodeSettings(text);
    expect(reading.kind).toBe('unreadable');
    expect(reading.kind === 'unreadable' && reading.detail).toContain(detail);
    expect(reading.kind === 'unreadable' && reading.detail).not.toContain('\n');
  });
});

describe('formatVscodeSettings', () => {
  it('writes the entries as the file reads them back', () => {
    const entries = new Map([[PATTERN, VALUE]]);
    expect(parseVscodeSettings(formatVscodeSettings(entries))).toEqual({ kind: 'readable', customLabels: entries });
  });

  it('writes the version first, indented, with a line break at the end, as the file of the colors', () => {
    expect(formatVscodeSettings(new Map([['a/**', 'x']]))).toBe('{\n  "version": 1,\n  "customLabels": {\n    "a/**": "x"\n  }\n}\n');
  });
});
