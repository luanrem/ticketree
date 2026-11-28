import { describe, expect, it } from 'vitest';
import { formatVscodeSettings, parseVscodeSettings } from './vscode-settings-file.ts';

const PATTERN = 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**';
const VALUE = '${filename}.${extname} · 101';
const LOCK = 'billing-api/**';

describe('parseVscodeSettings', () => {
  it('reads the entries the extension wrote', () => {
    const reading = parseVscodeSettings(JSON.stringify({ version: 1, customLabels: { [PATTERN]: VALUE } }));
    expect(reading).toEqual({ kind: 'readable', customLabels: new Map([[PATTERN, VALUE]]), readonlyInclude: new Map() });
  });

  it('reads the lock entries the extension wrote next to the label entries', () => {
    const reading = parseVscodeSettings(JSON.stringify({ version: 1, customLabels: { [PATTERN]: VALUE }, readonlyInclude: { [LOCK]: true } }));
    expect(reading).toEqual({ kind: 'readable', customLabels: new Map([[PATTERN, VALUE]]), readonlyInclude: new Map([[LOCK, true]]) });
  });

  it('reads the file of the tab labels, which has no readonlyInclude, as no lock registered', () => {
    expect(parseVscodeSettings('{"version":1,"customLabels":{"a/**":"x"}}')).toEqual({ kind: 'readable', customLabels: new Map([['a/**', 'x']]), readonlyInclude: new Map() });
  });

  it('reads a lock the extension saw changed to false, which is a value of the file as much as true', () => {
    const reading = parseVscodeSettings(`{"version":1,"customLabels":{},"readonlyInclude":{"${LOCK}":false}}`);
    expect(reading).toEqual({ kind: 'readable', customLabels: new Map(), readonlyInclude: new Map([[LOCK, false]]) });
  });

  it('reads a file with no entries', () => {
    expect(parseVscodeSettings('{"version":1,"customLabels":{},"readonlyInclude":{}}')).toEqual({ kind: 'readable', customLabels: new Map(), readonlyInclude: new Map() });
  });

  it.each([
    ['text that is not JSON', 'not json', 'not valid JSON'],
    ['a JSON text that is not an object', '[1]', 'not a JSON object'],
    ['a version the extension does not know', '{"version":2,"customLabels":{}}', 'unknown version 2'],
    ['a file with no version', '{"customLabels":{}}', 'unknown version missing'],
    ['customLabels that is not an object', '{"version":1,"customLabels":[]}', '"customLabels" is not an object'],
    ['customLabels that is missing', '{"version":1}', '"customLabels" is not an object'],
    ['a value that is not text', '{"version":1,"customLabels":{"a/**":5}}', 'the value of a/** is not text'],
    ['readonlyInclude that is not an object', '{"version":1,"customLabels":{},"readonlyInclude":[]}', '"readonlyInclude" is not an object'],
    ['readonlyInclude that is null', '{"version":1,"customLabels":{},"readonlyInclude":null}', '"readonlyInclude" is not an object'],
    ['a lock that is neither true nor false', '{"version":1,"customLabels":{},"readonlyInclude":{"a/**":"yes"}}', 'the value of a/** is not true or false'],
  ])('finds %s unreadable, and says why in one line', (_what, text, detail) => {
    const reading = parseVscodeSettings(text);
    expect(reading.kind).toBe('unreadable');
    expect(reading.kind === 'unreadable' && reading.detail).toContain(detail);
    expect(reading.kind === 'unreadable' && reading.detail).not.toContain('\n');
  });
});

describe('formatVscodeSettings', () => {
  it('writes the entries as the file reads them back', () => {
    const labels = new Map([[PATTERN, VALUE]]);
    const locks = new Map([[LOCK, true]]);
    expect(parseVscodeSettings(formatVscodeSettings(labels, locks))).toEqual({ kind: 'readable', customLabels: labels, readonlyInclude: locks });
  });

  it('writes the version first, indented, with a line break at the end, as the file of the colors', () => {
    expect(formatVscodeSettings(new Map([['a/**', 'x']]), new Map([['b/**', true]]))).toBe(
      '{\n  "version": 1,\n  "customLabels": {\n    "a/**": "x"\n  },\n  "readonlyInclude": {\n    "b/**": true\n  }\n}\n',
    );
  });
});
