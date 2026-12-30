import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import { host } from './host.ts';

const ADDRESS_BOX = { title: 'Set doc link of 100', prompt: 'Enter the address of the doc.', placeHolder: 'https://docs.example/late-fees', value: '' };

describe('the box of window.showInputBox', () => {
  beforeEach(() => host.reset());

  it('keeps what the box was given and answers the text the test says, and the box closes', async () => {
    host.answerInputBoxes('https://docs.example/late-fees');
    await expect(vscode.window.showInputBox(ADDRESS_BOX)).resolves.toBe('https://docs.example/late-fees');
    expect(host.inputBoxes).toEqual([
      {
        title: 'Set doc link of 100',
        prompt: 'Enter the address of the doc.',
        placeHolder: 'https://docs.example/late-fees',
        value: '',
        ignoreFocusOut: false,
        rejected: [],
        answer: 'https://docs.example/late-fees',
        open: false,
      },
    ]);
  });

  it('keeps ignoreFocusOut of the box, false when it was given none', async () => {
    host.answerInputBoxes('a', 'b', 'c');
    await vscode.window.showInputBox({ title: 'Commit 101 in billing-api', ignoreFocusOut: true });
    await vscode.window.showInputBox({ title: 'Set doc link of 100', ignoreFocusOut: false });
    await vscode.window.showInputBox({ title: 'Add a Story' });
    expect(host.inputBoxes.map((box) => box.ignoreFocusOut)).toEqual([true, false, false]);
  });

  it('keeps the selection the box was given, as the two offsets of its value, and nothing when it was given none', async () => {
    host.answerInputBoxes('ACME-101: add it', 'a');
    await vscode.window.showInputBox({ title: 'Commit 101 in billing-api', value: 'ACME-101: ', valueSelection: [10, 10] });
    await vscode.window.showInputBox({ title: 'Commit 101 in web-app', value: 'ACME-101: ' });
    expect(host.inputBoxes.map((box) => box.valueSelection)).toEqual([[10, 10], undefined]);
  });

  it('answers undefined for Esc', async () => {
    host.answerInputBoxes(undefined);
    await expect(vscode.window.showInputBox(ADDRESS_BOX)).resolves.toBeUndefined();
    expect(host.inputBoxes.map((box) => [box.answer, box.open])).toEqual([[undefined, false]]);
  });

  it('gives each box the next answer, in order', async () => {
    host.answerInputBoxes('https://docs.example/late-fees', 'Late fees design');
    expect(await vscode.window.showInputBox(ADDRESS_BOX)).toBe('https://docs.example/late-fees');
    expect(await vscode.window.showInputBox({ title: 'Set doc link of 100', prompt: 'Enter a name.', value: 'Old name' })).toBe('Late fees design');
    expect(host.inputBoxes.map((box) => [box.prompt, box.placeHolder, box.value])).toEqual([
      ['Enter the address of the doc.', 'https://docs.example/late-fees', ''],
      ['Enter a name.', undefined, 'Old name'],
    ]);
  });

  it('passes each answer through validateInput: a refused one is kept with its message, the box stays open and takes the next answer', async () => {
    const validateInput = (value: string): string | undefined => (value.startsWith('https://') ? undefined : 'Enter an http or https address.');
    host.answerInputBoxes('docs.example', 'ftp://docs.example', 'https://docs.example/late-fees');
    await expect(vscode.window.showInputBox({ ...ADDRESS_BOX, validateInput })).resolves.toBe('https://docs.example/late-fees');
    expect(host.inputBoxes[0]?.rejected).toEqual([
      { value: 'docs.example', message: 'Enter an http or https address.' },
      { value: 'ftp://docs.example', message: 'Enter an http or https address.' },
    ]);
  });

  it('takes a message given by a promise, and null or an empty text as no message', async () => {
    host.answerInputBoxes('a', 'b', 'c');
    const answers: Record<string, string | null> = { a: 'Not a.', b: null, c: '' };
    await expect(vscode.window.showInputBox({ validateInput: (value) => Promise.resolve(answers[value] ?? null) })).resolves.toBe('b');
    expect(host.inputBoxes[0]?.rejected).toEqual([{ value: 'a', message: 'Not a.' }]);
    host.answerInputBoxes('c');
    await expect(vscode.window.showInputBox({ validateInput: (value) => answers[value] })).resolves.toBe('c');
  });

  it('lets Esc close a box that refused an answer', async () => {
    host.answerInputBoxes('docs.example', undefined);
    await expect(vscode.window.showInputBox({ validateInput: () => 'Enter an http or https address.' })).resolves.toBeUndefined();
    expect(host.inputBoxes[0]?.rejected).toEqual([{ value: 'docs.example', message: 'Enter an http or https address.' }]);
  });

  it('leaves a box open, with no answer, while the test has given it none', () => {
    void vscode.window.showInputBox(ADDRESS_BOX);
    expect(host.inputBoxes.map((box) => [box.answer, box.open])).toEqual([[undefined, true]]);
  });

  it('forgets the boxes and the answers on reset', async () => {
    host.answerInputBoxes('left over');
    await vscode.window.showInputBox(ADDRESS_BOX);
    host.answerInputBoxes('left over');
    host.reset();
    void vscode.window.showInputBox(ADDRESS_BOX);
    expect(host.inputBoxes.map((box) => box.open)).toEqual([true]);
  });
});
