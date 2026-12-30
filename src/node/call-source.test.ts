import { describe, expect, it } from 'vitest';
import { askCallSource } from './call-source.ts';

describe('what the source of the environment gives for one call', () => {
  it('gives the environment and the credential of the source when there is one', () => {
    const environment = { GH_HOST: 'github.example' };
    expect(askCallSource({ environment: () => ({ environment, credential: 'ownGhLogin' }), env: { OTHER: 'ignored' } })).toEqual({ kind: 'ready', environment, credential: 'ownGhLogin' });
  });

  it('asks the source at each call', () => {
    let credential: 'ownGhLogin' | 'environmentToken' = 'environmentToken';
    const options = { environment: () => ({ environment: {}, credential }) };
    expect(askCallSource(options)).toMatchObject({ credential: 'environmentToken' });
    credential = 'ownGhLogin';
    expect(askCallSource(options)).toMatchObject({ credential: 'ownGhLogin' });
  });

  it('gives the option env as it is, with no credential, when there is no source', () => {
    const env = { GH_HOST: 'github.example' };
    const call = askCallSource({ env });
    expect(call).toEqual({ kind: 'ready', environment: env });
    expect(call.kind === 'ready' && call.environment).toBe(env);
  });

  it('gives the environment of the process when there is neither a source nor an option env', () => {
    expect(askCallSource({})).toEqual({ kind: 'ready', environment: process.env });
  });

  it('gives the failure as the first line of the error, with no password in an address, and does not throw, when the source fails', () => {
    const failing = (message: string) => ({ environment: () => { throw new Error(message); } });
    expect(askCallSource(failing('Could not read the settings.\nsecond line'))).toEqual({ kind: 'failed', reason: 'Could not read the settings.' });
    expect(askCallSource(failing('\n  Could not read the settings.\nsecond'))).toEqual({ kind: 'failed', reason: 'Could not read the settings.' });
    expect(askCallSource(failing('bad https://user:secret@example.com/repo'))).toEqual({ kind: 'failed', reason: 'bad https://example.com/repo' });
    expect(askCallSource(failing(''))).toEqual({ kind: 'failed', reason: '' });
  });
});
