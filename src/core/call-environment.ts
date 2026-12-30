/** The environment of a process: variable names to values. The core does not use Node, so this is its own type for what Node calls `ProcessEnv`. */
export type Environment = Record<string, string | undefined>;

/** Where the credential of a call comes from: the login the user made in gh, or the token the environment gives (ADR 0008). */
export type Credential = 'ownGhLogin' | 'environmentToken';

/** What a call of the extension to gh runs with: its environment, and the credential that environment leaves gh to use. */
export interface CallEnvironment {
  readonly environment: Environment;
  readonly credential: Credential;
}

/** Asked at each call to gh, so that the setting counts from the next call on. */
export type CallEnvironmentSource = () => CallEnvironment;

/** The variables gh takes a token from, before it looks at the login of the user. */
export const TOKEN_VARIABLES: readonly string[] = ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN'];

/**
 * The environment a call of the extension runs with, and the credential that goes with it. With the setting off it is a copy of `environment`, token included. With it on the four
 * token variables are left out and all the others stay, so that gh finds no token and takes the login the user made. `environment` is never changed.
 */
export function callEnvironment(environment: Readonly<Environment>, ownLogin: boolean): CallEnvironment {
  if (!ownLogin) return { environment: { ...environment }, credential: 'environmentToken' };
  const rest = Object.fromEntries(Object.entries(environment).filter(([name]) => !TOKEN_VARIABLES.includes(name)));
  return { environment: rest, credential: 'ownGhLogin' };
}

/** Whether the setting `ticketree.useOwnGitHubLogin` is on, from the value it has in the user settings: only `true` turns it on, so a text, a number or no value leave it off. */
export function ownGitHubLoginIsOn(userValue: unknown): boolean {
  return userValue === true;
}
