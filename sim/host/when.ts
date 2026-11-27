// Evaluates the `when` clauses of a manifest: the subset VS Code documents and Ticketree uses.
// Supported: key, !key, key == value, key != value, key =~ /regex/, &&, ||, parentheses, true, false.

export type ContextKeys = Readonly<Record<string, unknown>>;

type Operator = '&&' | '||' | '==' | '!=' | '=~' | '!' | '(' | ')';
type Token = { kind: 'operator'; value: Operator } | { kind: 'word'; value: string } | { kind: 'regex'; value: RegExp };

const OPERATORS = new Set<string>(['&&', '||', '==', '!=', '=~', '!', '(', ')']);

function tokenize(expression: string): Token[] {
  const pattern = /\s*(&&|\|\||==|!=|=~|!|\(|\)|\/(?:\\.|[^/\\])+\/[a-z]*|'[^']*'|[^\s()!&|=]+)/gy;
  const tokens: Token[] = [];
  let position = 0;
  while (position < expression.length) {
    pattern.lastIndex = position;
    const match = pattern.exec(expression);
    if (!match?.[1]) {
      if (expression.slice(position).trim() === '') break;
      throw new Error(`Cannot read the when clause "${expression}" at position ${position}`);
    }
    const text = match[1];
    position = pattern.lastIndex;
    if (OPERATORS.has(text)) tokens.push({ kind: 'operator', value: text as Operator });
    else if (text.startsWith('/')) {
      const end = text.lastIndexOf('/');
      tokens.push({ kind: 'regex', value: new RegExp(text.slice(1, end), text.slice(end + 1)) });
    } else if (text.startsWith("'")) tokens.push({ kind: 'word', value: text.slice(1, -1) });
    else tokens.push({ kind: 'word', value: text });
  }
  return tokens;
}

function asText(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export function evaluateWhen(expression: string | undefined, keys: ContextKeys): boolean {
  if (expression === undefined || expression.trim() === '') return true;
  const tokens = tokenize(expression);
  let position = 0;

  const isOperator = (value: Operator): boolean => {
    const token = tokens[position];
    return token?.kind === 'operator' && token.value === value;
  };
  const fail = (): never => {
    throw new Error(`Cannot read the when clause "${expression}"`);
  };

  const parseComparison = (): boolean => {
    const left = tokens[position++];
    if (left?.kind !== 'word') return fail();
    const actual = asText(keys[left.value]);
    if (isOperator('==') || isOperator('!=')) {
      const negate = isOperator('!=');
      position++;
      const right = tokens[position++];
      if (right?.kind !== 'word') return fail();
      return (actual === right.value) !== negate;
    }
    if (isOperator('=~')) {
      position++;
      const right = tokens[position++];
      if (right?.kind !== 'regex') return fail();
      return right.value.test(actual);
    }
    if (left.value === 'true') return true;
    if (left.value === 'false') return false;
    return Boolean(keys[left.value]);
  };

  const parseUnary = (): boolean => {
    if (isOperator('!')) {
      position++;
      return !parseUnary();
    }
    if (isOperator('(')) {
      position++;
      const value = parseOr();
      if (!isOperator(')')) return fail();
      position++;
      return value;
    }
    return parseComparison();
  };

  const parseAnd = (): boolean => {
    let value = parseUnary();
    while (isOperator('&&')) {
      position++;
      const right = parseUnary();
      value = value && right;
    }
    return value;
  };

  function parseOr(): boolean {
    let value = parseAnd();
    while (isOperator('||')) {
      position++;
      const right = parseAnd();
      value = value || right;
    }
    return value;
  }

  const result = parseOr();
  if (position < tokens.length) return fail();
  return result;
}
