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

  describe('with a validateInput that answers an InputBoxValidationMessage { message, severity }', () => {
    const info = { message: 'Branch export-totals is on the remote. Press Enter to start on it.', severity: vscode.InputBoxValidationSeverity.Info };

    it('has the three severities of VS Code', () => {
      expect(vscode.InputBoxValidationSeverity).toEqual({ Info: 1, Warning: 2, Error: 3 });
    });

    it.each([
      ['Info', vscode.InputBoxValidationSeverity.Info],
      ['Warning', vscode.InputBoxValidationSeverity.Warning],
    ])('closes the box with the text when the severity is %s, and keeps the message and the severity', async (_name, severity) => {
      host.answerInputBoxes('export-totals');
      await expect(vscode.window.showInputBox({ validateInput: () => ({ ...info, severity }) })).resolves.toBe('export-totals');
      expect(host.inputBoxes[0]).toMatchObject({ answer: 'export-totals', open: false, rejected: [], message: { text: info.message, severity } });
    });

    it('keeps the box open when the severity is Error: the answer is refused with its message, and the next answer closes the box', async () => {
      const validateInput = (value: string): vscode.InputBoxValidationMessage | undefined => (value === 'bad' ? { message: 'Not that.', severity: vscode.InputBoxValidationSeverity.Error } : undefined);
      host.answerInputBoxes('bad', 'good');
      await expect(vscode.window.showInputBox({ validateInput })).resolves.toBe('good');
      expect(host.inputBoxes[0]?.rejected).toEqual([{ value: 'bad', message: 'Not that.' }]);
      expect(host.inputBoxes[0]?.message).toBeUndefined();
    });

    it('takes a promise of the message, as it takes one of a text', async () => {
      host.answerInputBoxes('export-totals');
      await expect(vscode.window.showInputBox({ validateInput: () => Promise.resolve(info) })).resolves.toBe('export-totals');
      expect(host.inputBoxes[0]?.message).toEqual({ text: info.message, severity: vscode.InputBoxValidationSeverity.Info });
    });

    it('takes a message with an empty text as no message', async () => {
      host.answerInputBoxes('a');
      await expect(vscode.window.showInputBox({ validateInput: () => ({ message: '', severity: vscode.InputBoxValidationSeverity.Error }) })).resolves.toBe('a');
      expect(host.inputBoxes[0]).toMatchObject({ rejected: [], message: undefined });
    });
  });

  describe('typing without confirming, which is what the user does before the Enter', () => {
    it('keeps the text typed and the message the box shows under it, with its severity, and leaves the box open', async () => {
      const validateInput = (value: string): vscode.InputBoxValidationMessage | undefined => (value === 'export-totals' ? { message: 'On the remote.', severity: vscode.InputBoxValidationSeverity.Info } : { message: 'Not found.', severity: vscode.InputBoxValidationSeverity.Error });
      void vscode.window.showInputBox({ title: 'Start 303', value: 'ACME-303-', validateInput });
      const box = host.inputBoxes[0]!;
      await host.typeInInputBox(box, 'export-totals');
      expect(box).toMatchObject({ value: 'ACME-303-', typed: 'export-totals', message: { text: 'On the remote.', severity: vscode.InputBoxValidationSeverity.Info }, open: true, answer: undefined });
      await host.typeInInputBox(box, 'other');
      expect(box).toMatchObject({ typed: 'other', message: { text: 'Not found.', severity: vscode.InputBoxValidationSeverity.Error }, open: true });
      expect(box.rejected).toEqual([]);
    });

    it('shows no message when the text is accepted, or when the box has no validateInput', async () => {
      void vscode.window.showInputBox({ validateInput: (value) => (value === 'a' ? 'No.' : undefined) });
      void vscode.window.showInputBox({});
      const [checked, free] = host.inputBoxes;
      await host.typeInInputBox(checked!, 'a');
      expect(checked?.message).toEqual({ text: 'No.', severity: vscode.InputBoxValidationSeverity.Error });
      await host.typeInInputBox(checked!, 'b');
      expect(checked).toMatchObject({ typed: 'b', message: undefined });
      await host.typeInInputBox(free!, 'c');
      expect(free).toMatchObject({ typed: 'c', message: undefined });
    });
  });

  describe('untilInputBox', () => {
    it('resolves at once with a box that is open and wanted', async () => {
      void vscode.window.showInputBox({ title: 'Start 303' });
      await expect(host.untilInputBox((box) => box.title === 'Start 303')).resolves.toBe(host.inputBoxes[0]);
    });

    it('waits for the box the test wants to open, and skips the ones it does not', async () => {
      const waiting = host.untilInputBox((box) => box.title === 'Start 303');
      void vscode.window.showInputBox({ title: 'Add a Story' });
      void vscode.window.showInputBox({ title: 'Start 303' });
      await expect(waiting).resolves.toBe(host.inputBoxes[1]);
    });

    it('does not take a box that is closed', async () => {
      host.answerInputBoxes('ACME-400');
      await vscode.window.showInputBox({ title: 'Add a Story' });
      const waiting = host.untilInputBox((box) => box.title === 'Add a Story');
      void vscode.window.showInputBox({ title: 'Add a Story' });
      await expect(waiting).resolves.toBe(host.inputBoxes[1]);
    });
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
