// Zero-dependency strict TOML parser & serializer for Cadenz v7 (.cadenz/custom/*.toml,
// .codex/config.toml). Supports scalars (string, multiline string, int, float, bool),
// arrays (single & multi-line), inline tables, [table] headers, and [[array_of_tables]].

export type TomlValue =
  | string
  | number
  | boolean
  | TomlValue[]
  | { [key: string]: TomlValue };

export type TomlDocument = { [key: string]: TomlValue };

function stripComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inDouble) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (ch === '"') inDouble = true;
    else if (ch === "'") inSingle = true;
    else if (ch === '#') return line.slice(0, i);
  }
  return line;
}

function splitTopLevel(input: string, delimiter: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depthBracket = 0;
  let depthBrace = 0;
  let inSingle = false;
  let inDouble = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (inDouble) {
      current += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (inSingle) {
      current += ch;
      if (ch === "'") inSingle = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      current += ch;
    } else if (ch === "'") {
      inSingle = true;
      current += ch;
    } else if (ch === '[') {
      depthBracket++;
      current += ch;
    } else if (ch === ']') {
      depthBracket--;
      current += ch;
    } else if (ch === '{') {
      depthBrace++;
      current += ch;
    } else if (ch === '}') {
      depthBrace--;
      current += ch;
    } else if (ch === delimiter && depthBracket === 0 && depthBrace === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.length > 0) parts.push(current);
  return parts;
}

function parseKeyPath(raw: string): string[] {
  const keys: string[] = [];
  let cur = '';
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (inDouble) {
      if (ch === '"') inDouble = false;
      else cur += ch;
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      else cur += ch;
      continue;
    }
    if (ch === '"') inDouble = true;
    else if (ch === "'") inSingle = true;
    else if (ch === '.') {
      keys.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  keys.push(cur.trim());
  return keys.filter((k) => k.length > 0);
}

function unescapeDoubleString(raw: string): string {
  return raw.replace(/\\(["\\nrtbf])/g, (_, ch: string) => {
    switch (ch) {
      case '"': return '"';
      case '\\': return '\\';
      case 'n': return '\n';
      case 'r': return '\r';
      case 't': return '\t';
      case 'b': return '\b';
      case 'f': return '\f';
      default: return ch;
    }
  });
}

function parseValue(rawInput: string, lineNum: number): TomlValue {
  const raw = rawInput.trim();
  if (raw === 'true') return true;
  if (raw === 'false') return false;

  if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
    return unescapeDoubleString(raw.slice(1, -1));
  }
  if (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2) {
    return raw.slice(1, -1);
  }
  if (/^[+-]?\d[\d_]*$/.test(raw)) {
    return Number.parseInt(raw.replace(/_/g, ''), 10);
  }
  if (/^[+-]?\d[\d_]*\.\d[\d_]*$/.test(raw)) {
    return Number.parseFloat(raw.replace(/_/g, ''));
  }
  if (raw.startsWith('[') && raw.endsWith(']')) {
    const inner = raw.slice(1, -1).trim();
    if (!inner) return [];
    const items = splitTopLevel(inner, ',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return items.map((item) => parseValue(item, lineNum));
  }
  if (raw.startsWith('{') && raw.endsWith('}')) {
    const inner = raw.slice(1, -1).trim();
    const obj: TomlDocument = {};
    if (!inner) return obj;
    const pairs = splitTopLevel(inner, ',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const pair of pairs) {
      const eq = pair.indexOf('=');
      if (eq === -1) {
        throw new Error(`TOML syntax error at line ${lineNum}: invalid inline table entry "${pair}"`);
      }
      const keyPath = parseKeyPath(pair.slice(0, eq));
      const val = parseValue(pair.slice(eq + 1), lineNum);
      setNested(obj, keyPath, val);
    }
    return obj;
  }

  throw new Error(`TOML syntax error at line ${lineNum}: unsupported value "${raw}"`);
}

function setNested(target: TomlDocument, keyPath: string[], value: TomlValue): void {
  let cursor: TomlDocument = target;
  for (let i = 0; i < keyPath.length - 1; i++) {
    const key = keyPath[i]!;
    const existing = cursor[key];
    if (existing === undefined) {
      const next: TomlDocument = {};
      cursor[key] = next;
      cursor = next;
    } else if (typeof existing === 'object' && existing !== null && !Array.isArray(existing)) {
      cursor = existing;
    } else {
      throw new Error(`TOML key conflict on "${keyPath.join('.')}"`);
    }
  }
  const leaf = keyPath[keyPath.length - 1]!;
  cursor[leaf] = value;
}

function ensureTable(root: TomlDocument, path: string[]): TomlDocument {
  let cursor: TomlDocument = root;
  for (const key of path) {
    const existing = cursor[key];
    if (existing === undefined) {
      const next: TomlDocument = {};
      cursor[key] = next;
      cursor = next;
    } else if (Array.isArray(existing)) {
      const last = existing[existing.length - 1];
      if (!last || typeof last !== 'object' || Array.isArray(last)) {
        throw new Error(`TOML array-of-tables conflict on "${path.join('.')}"`);
      }
      cursor = last;
    } else if (typeof existing === 'object' && existing !== null) {
      cursor = existing;
    } else {
      throw new Error(`TOML table conflict on "${path.join('.')}"`);
    }
  }
  return cursor;
}

function appendArrayTable(root: TomlDocument, path: string[]): TomlDocument {
  const parent = path.length > 1 ? ensureTable(root, path.slice(0, -1)) : root;
  const leaf = path[path.length - 1]!;
  const existing = parent[leaf];
  const item: TomlDocument = {};
  if (existing === undefined) {
    parent[leaf] = [item];
  } else if (Array.isArray(existing)) {
    existing.push(item);
  } else {
    throw new Error(`TOML [[${path.join('.')}]] conflicts with non-array key`);
  }
  return item;
}

function bracketsBalanced(str: string): boolean {
  let depthBracket = 0;
  let depthBrace = 0;
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i]!;
    if (inDouble) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (ch === '"') inDouble = true;
    else if (ch === "'") inSingle = true;
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket--;
    else if (ch === '{') depthBrace++;
    else if (ch === '}') depthBrace--;
  }
  return depthBracket <= 0 && depthBrace <= 0 && !inSingle && !inDouble;
}

export function parseToml(source: string): TomlDocument {
  const root: TomlDocument = {};
  let current: TomlDocument = root;
  const rawLines = source.replace(/\r\n/g, '\n').split('\n');

  for (let i = 0; i < rawLines.length; i++) {
    const lineNum = i + 1;
    const stripped = stripComment(rawLines[i]!).trim();
    if (!stripped) continue;

    if (stripped.startsWith('[[') && stripped.endsWith(']]')) {
      const path = parseKeyPath(stripped.slice(2, -2));
      current = appendArrayTable(root, path);
      continue;
    }

    if (stripped.startsWith('[') && stripped.endsWith(']')) {
      const path = parseKeyPath(stripped.slice(1, -1));
      current = ensureTable(root, path);
      continue;
    }

    const eqIdx = stripped.indexOf('=');
    if (eqIdx === -1) {
      throw new Error(`TOML syntax error at line ${lineNum}: expected "key = value"`);
    }

    const keyPath = parseKeyPath(stripped.slice(0, eqIdx));
    let valueStr = stripped.slice(eqIdx + 1).trim();

    // Handle triple-quoted multiline strings (''' or """)
    if (valueStr.startsWith("'''") || valueStr.startsWith('"""')) {
      const delim = valueStr.slice(0, 3);
      let rest = valueStr.slice(3);
      const collected: string[] = [];
      if (rest.includes(delim)) {
        const endIdx = rest.indexOf(delim);
        const content = rest.slice(0, endIdx);
        setNested(current, keyPath, delim === '"""' ? unescapeDoubleString(content) : content);
        continue;
      }
      if (rest.length > 0) collected.push(rest);
      let closed = false;
      while (i + 1 < rawLines.length) {
        i++;
        const nextLine = rawLines[i]!;
        const endIdx = nextLine.indexOf(delim);
        if (endIdx !== -1) {
          collected.push(nextLine.slice(0, endIdx));
          closed = true;
          break;
        }
        collected.push(nextLine);
      }
      if (!closed) {
        throw new Error(`TOML syntax error at line ${lineNum}: unterminated multiline string`);
      }
      const joined = collected.join('\n');
      setNested(current, keyPath, delim === '"""' ? unescapeDoubleString(joined) : joined);
      continue;
    }

    // Handle multi-line arrays / inline tables
    while (!bracketsBalanced(valueStr) && i + 1 < rawLines.length) {
      i++;
      const nextPart = stripComment(rawLines[i]!).trim();
      if (nextPart) valueStr += ' ' + nextPart;
    }

    const parsed = parseValue(valueStr, lineNum);
    setNested(current, keyPath, parsed);
  }

  return root;
}

function formatScalar(val: TomlValue): string {
  if (typeof val === 'string') {
    return JSON.stringify(val);
  }
  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  if (Array.isArray(val)) {
    return `[${val.map((v) => formatScalar(v)).join(', ')}]`;
  }
  const pairs = Object.entries(val).map(([k, v]) => `${formatKey(k)} = ${formatScalar(v)}`);
  return `{ ${pairs.join(', ')} }`;
}

function formatKey(key: string): string {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : JSON.stringify(key);
}

export function stringifyToml(doc: TomlDocument): string {
  const lines: string[] = [];

  const writeSection = (obj: TomlDocument, prefix: string[]): void => {
    const scalars: Array<[string, TomlValue]> = [];
    const tables: Array<[string, TomlDocument]> = [];
    const arrayTables: Array<[string, TomlDocument[]]> = [];

    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined) continue;
      if (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'object' && x !== null && !Array.isArray(x))) {
        arrayTables.push([k, v as TomlDocument[]]);
      } else if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
        tables.push([k, v]);
      } else {
        scalars.push([k, v]);
      }
    }

    for (const [k, v] of scalars) {
      lines.push(`${formatKey(k)} = ${formatScalar(v)}`);
    }

    for (const [k, v] of tables) {
      const nextPath = [...prefix, k];
      if (lines.length > 0) lines.push('');
      lines.push(`[${nextPath.map(formatKey).join('.')}]`);
      writeSection(v, nextPath);
    }

    for (const [k, arr] of arrayTables) {
      const nextPath = [...prefix, k];
      for (const item of arr) {
        if (lines.length > 0) lines.push('');
        lines.push(`[[${nextPath.map(formatKey).join('.')}]]`);
        writeSection(item, nextPath);
      }
    }
  };

  writeSection(doc, []);
  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}
