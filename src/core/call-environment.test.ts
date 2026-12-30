import { describe, expect, it } from 'vitest';
import { callEnvironment, ownGitHubLoginIsOn } from './call-environment.ts';

const TOKENS = { GH_TOKEN: 'ghs_fake_token_for_tests', GITHUB_TOKEN: 'ghs_fake_github', GH_ENTERPRISE_TOKEN: 'ghs_fake_enterprise', GITHUB_ENTERPRISE_TOKEN: 'ghs_fake_github_enterprise' };
const OTHERS = { PATH: '/usr/bin', HOME: '/home/user', GH_HOST: 'github.example', GITHUB_USER: 'someone', GH_TOKEN_FILE: '/tmp/token' };

describe('the environment of a call of the extension to gh', () => {
  it('gives, with the setting off, an environment equal to the one it was given, token variables included, and the credential environmentToken', () => {
    const environment = { ...OTHERS, ...TOKENS };
    const call = callEnvironment(environment, false);
    expect(call.environment).toEqual(environment);
    expect(call.credential).toBe('environmentToken');
  });

  it('takes, with the setting on, the four token variables and only them, and says the credential is ownGhLogin', () => {
    const call = callEnvironment({ ...OTHERS, ...TOKENS }, true);
    expect(call.environment).toEqual(OTHERS);
    expect(call.credential).toBe('ownGhLogin');
  });

  it.each(Object.keys(TOKENS))('takes %s alone when it is the only token variable the environment has', (name) => {
    expect(callEnvironment({ ...OTHERS, [name]: 'ghs_fake_token_for_tests' }, true).environment).toEqual(OTHERS);
  });

  it('takes a token variable that is empty, because gh would take it for a token', () => {
    expect(callEnvironment({ ...OTHERS, GH_TOKEN: '' }, true).environment).toEqual(OTHERS);
  });

  it('gives, with the setting on and an environment with no token, an equal environment and the credential ownGhLogin', () => {
    const call = callEnvironment(OTHERS, true);
    expect(call.environment).toEqual(OTHERS);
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

describe('whether the setting of the own gh login is on', () => {
  it('is on for true alone', () => {
    expect(ownGitHubLoginIsOn(true)).toBe(true);
  });

  it.each([[undefined], [false], [null], ['true'], ['yes'], [1], [0], [{}], [[true]]])('is off for %j, a value that is not true', (value) => {
    expect(ownGitHubLoginIsOn(value)).toBe(false);
  });
});
