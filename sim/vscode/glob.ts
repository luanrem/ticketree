// The glob syntax of the VS Code documentation, for the file watchers of the imitation:
// `*`, `**`, `?` and `{a,b}` groups. Nothing else, because nothing else is used.

/** Whether `path`, written with `/` and with no leading `/`, is matched by `pattern`. */
export function globMatches(pattern: string, path: string): boolean {
  let source = '';
  let depth = 0;
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern.charAt(index);
    if (char === '*' && pattern.charAt(index + 1) === '*') {
      const atEnd = index + 2 === pattern.length;
      if (pattern.charAt(index + 2) === '/') {
        source += '(?:.*/)?';
        index += 2;
      } else if (atEnd && source.endsWith('/')) {
        // `a/**` matches the folder `a` itself and everything under it.
        source = `${source.slice(0, -1)}(?:/.*)?`;
        index += 1;
      } else {
        source += '.*';
        index += 1;
      }
    } else if (char === '*') source += '[^/]*';
    else if (char === '?') source += '[^/]';
    else if (char === '{') {
      depth++;
      source += '(?:';
    } else if (char === '}' && depth > 0) {
      depth--;
      source += ')';
    } else if (char === ',' && depth > 0) source += '|';
    else source += char.replace(/[.+^$()|[\]\\{}]/g, '\\$&');
  }
  return new RegExp(`^${source}$`).test(path);
}
