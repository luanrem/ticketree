/** The environment of a process: variable names to values. The core does not use Node, so this is its own type for what Node calls `ProcessEnv`. */
export type Environment = Record<string, string | undefined>;

/** Where the credential of a call comes from: the login the user made in gh, or the token the environment gives (ADR 0008). */
export type Credential = 'ownGhLogin' | 'environmentToken';

/** What a call of the extension to git or gh runs with: its environment, and the credential that environment leaves gh to use. */
export interface CallEnvironment {
  readonly environment: Environment;
  readonly credential: Credential;
}

/** Asked at each call to git or gh, so that the setting counts from the next call on. */
export type CallEnvironmentSource = () => CallEnvironment;

/** The variables gh takes a token from, before it looks at the login of the user. */
export const TOKEN_VARIABLES: readonly string[] = ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN'];

/** The configuration of git that names the helper of the credential of `https://github.com`: the same key as `gh auth setup-git` writes, here only in the environment of a call. */
const HELPER_KEY = 'credential.https://github.com.helper';
/** The helper that asks the credential of gh. */
const HELPER_VALUE = '!gh auth git-credential';

/** How many entries of configuration the environment gives git by `GIT_CONFIG_COUNT`: a whole number from zero up, and any other value is none. */
function configCount(environment: Readonly<Environment>): number {
  const count = environment.GIT_CONFIG_COUNT;
  return count !== undefined && /^\d+$/.test(count) && Number.isSafeInteger(Number(count)) ? Number(count) : 0;
}

/**
 * Two entries of configuration that make git ask gh for the credential of `https://github.com`, put after the ones the environment already has: the first, with no value, clears the
 * helpers set before for that address, and the second names the helper of gh. It is `gh auth setup-git` in the environment of the call, with no file of configuration touched.
 */
function withCredentialHelper(environment: Environment): Environment {
  const at = configCount(environment);
  return {
    ...environment,
    GIT_CONFIG_COUNT: String(at + 2),
    [`GIT_CONFIG_KEY_${at}`]: HELPER_KEY,
    [`GIT_CONFIG_VALUE_${at}`]: '',
    [`GIT_CONFIG_KEY_${at + 1}`]: HELPER_KEY,
    [`GIT_CONFIG_VALUE_${at + 1}`]: HELPER_VALUE,
  };
}

/**
 * The environment a call of the extension runs with, and the credential that goes with it. With the setting off it is a copy of `environment`, token included. With it on the four
 * token variables are left out and all the others stay, so that gh finds no token and takes the login the user made, and the two entries of the credential helper of git are added, so
 * that git asks gh for the credential too. `environment` is never changed.
 */
export function callEnvironment(environment: Readonly<Environment>, ownLogin: boolean): CallEnvironment {
  if (!ownLogin) return { environment: { ...environment }, credential: 'environmentToken' };
  const rest = Object.fromEntries(Object.entries(environment).filter(([name]) => !TOKEN_VARIABLES.includes(name)));
  return { environment: withCredentialHelper(rest), credential: 'ownGhLogin' };
}

/** Whether the setting `ticketree.useOwnGitHubLogin` is on, from the value it has in the user settings: only `true` turns it on, so a text, a number or no value leave it off. */
export function ownGitHubLoginIsOn(userValue: unknown): boolean {
  return userValue === true;
}
