import { describe, expect, it } from 'vitest';
import { callEnvironment, ownGitHubLoginIsOn } from './call-environment.ts';

const TOKENS = { GH_TOKEN: 'ghs_fake_token_for_tests', GITHUB_TOKEN: 'ghs_fake_github', GH_ENTERPRISE_TOKEN: 'ghs_fake_enterprise', GITHUB_ENTERPRISE_TOKEN: 'ghs_fake_github_enterprise' };
const OTHERS = { PATH: '/usr/bin', HOME: '/home/user', GH_HOST: 'github.example', GITHUB_USER: 'someone', GH_TOKEN_FILE: '/tmp/token' };
const HELPER_KEY = 'credential.https://github.com.helper';
const HELPER_VALUE = '!gh auth git-credential';
/** The two entries of git configuration that the setting on adds, from position `at`, and the count that says them. */
function helperAt(at: number): Record<string, string> {
  return { [`GIT_CONFIG_KEY_${at}`]: HELPER_KEY, [`GIT_CONFIG_VALUE_${at}`]: '', [`GIT_CONFIG_KEY_${at + 1}`]: HELPER_KEY, [`GIT_CONFIG_VALUE_${at + 1}`]: HELPER_VALUE, GIT_CONFIG_COUNT: String(at + 2) };
}

describe('the environment of a call of the extension to gh and to git', () => {
  it('gives, with the setting off, an environment equal to the one it was given, token variables included, and the credential environmentToken', () => {
    const environment = { ...OTHERS, ...TOKENS };
    const call = callEnvironment(environment, false);
    expect(call.environment).toEqual(environment);
    expect(call.credential).toBe('environmentToken');
  });

  it('takes, with the setting on, the four token variables and only them, adds the two entries of the credential helper, and says the credential is ownGhLogin', () => {
    const call = callEnvironment({ ...OTHERS, ...TOKENS }, true);
    expect(call.environment).toEqual({ ...OTHERS, ...helperAt(0) });
    expect(call.credential).toBe('ownGhLogin');
  });

  it.each(Object.keys(TOKENS))('takes %s alone when it is the only token variable the environment has', (name) => {
    expect(callEnvironment({ ...OTHERS, [name]: 'ghs_fake_token_for_tests' }, true).environment).toEqual({ ...OTHERS, ...helperAt(0) });
  });

  it('takes a token variable that is empty, because gh would take it for a token', () => {
    expect(callEnvironment({ ...OTHERS, GH_TOKEN: '' }, true).environment).toEqual({ ...OTHERS, ...helperAt(0) });
  });

  it('gives, with the setting on and an environment with no token, the environment with the helper and the credential ownGhLogin', () => {
    const call = callEnvironment(OTHERS, true);
    expect(call.environment).toEqual({ ...OTHERS, ...helperAt(0) });
    expect(call.credential).toBe('ownGhLogin');
  });

  it('gives, with the setting off and an environment with no token, an equal environment and the credential environmentToken', () => {
    const call = callEnvironment(OTHERS, false);
    expect(call.environment).toEqual(OTHERS);
    expect(call.credential).toBe('environmentToken');
  });

  it('keeps the environment it was given as it was, with the setting on and off', () => {
    const environment = { ...OTHERS, ...TOKENS };
    const before = { ...environment };
    callEnvironment(environment, true);
    callEnvironment(environment, false);
    expect(environment).toEqual(before);
  });

  it('gives a new environment that a change of its own does not carry back to the one it was given, with the setting off', () => {
    const environment = { ...OTHERS };
    const call = callEnvironment(environment, false);
    call.environment.PATH = '/elsewhere';
    expect(environment.PATH).toBe('/usr/bin');
  });
});

describe('the credential helper of git that the setting on adds to the environment of a call', () => {
  it('gives, with the setting off, no entry of configuration of git, whatever the count of the environment', () => {
    const environment = { ...OTHERS, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'user.name', GIT_CONFIG_VALUE_0: 'someone' };
    expect(callEnvironment(environment, false).environment).toEqual(environment);
    expect(Object.keys(callEnvironment(OTHERS, false).environment).filter((name) => name.startsWith('GIT_CONFIG'))).toEqual([]);
  });

  it('puts the two entries at the positions 0 and 1 when the environment has no GIT_CONFIG_COUNT', () => {
    expect(callEnvironment(OTHERS, true).environment).toEqual({ ...OTHERS, ...helperAt(0) });
  });

  it('keeps the entries the environment already has and puts the two after them, with the count at n + 2', () => {
    const existing = { GIT_CONFIG_COUNT: '2', GIT_CONFIG_KEY_0: 'user.name', GIT_CONFIG_VALUE_0: 'someone', GIT_CONFIG_KEY_1: 'core.editor', GIT_CONFIG_VALUE_1: 'vi' };
    expect(callEnvironment({ ...OTHERS, ...existing }, true).environment).toEqual({ ...OTHERS, ...existing, ...helperAt(2) });
  });

  it('takes a count of zero as no entry', () => {
    expect(callEnvironment({ ...OTHERS, GIT_CONFIG_COUNT: '0' }, true).environment).toEqual({ ...OTHERS, ...helperAt(0) });
  });

  it.each([[''], ['abc'], ['-1'], ['1.5'], ['2x'], ['0x2'], [' '], ['99999999999999999999999']])('takes a count that is %j, no whole number from zero up, as no entry', (count) => {
    expect(callEnvironment({ ...OTHERS, GIT_CONFIG_COUNT: count }, true).environment).toEqual({ ...OTHERS, ...helperAt(0) });
  });

  it('keeps the count as it was when the setting is off, even when it is not a number', () => {
    expect(callEnvironment({ ...OTHERS, GIT_CONFIG_COUNT: 'abc' }, false).environment.GIT_CONFIG_COUNT).toBe('abc');
  });

  it('does not change the environment it was given', () => {
    const environment = { ...OTHERS, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'user.name', GIT_CONFIG_VALUE_0: 'someone' };
    const before = { ...environment };
    callEnvironment(environment, true);
    expect(environment).toEqual(before);
  });
});

describe('whether the setting of the own gh login is on', () => {
  it('is on for true alone', () => {
    expect(ownGitHubLoginIsOn(true)).toBe(true);
  });

  it.each([[undefined], [false], [null], ['true'], ['yes'], [1], [0], [{}], [[true]]])('is off for %j, a value that is not true', (value) => {
    expect(ownGitHubLoginIsOn(value)).toBe(false);
  });
});
