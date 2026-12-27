export type TokenKind = 'plain' | 'keyword' | 'string' | 'comment' | 'number' | 'type';

export interface CodeToken {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set([
  'import', 'export', 'from', 'default', 'function', 'async', 'await', 'return',
  'const', 'let', 'var', 'class', 'extends', 'implements', 'interface', 'type',
  'enum', 'new', 'if', 'else', 'for', 'of', 'in', 'while', 'switch', 'case',
  'break', 'continue', 'try', 'catch', 'finally', 'throw', 'typeof', 'instanceof',
  'true', 'false', 'null', 'undefined', 'void', 'def', 'elif', 'pass', 'with',
  'as', 'lambda', 'None', 'True', 'False', 'func', 'package', 'struct', 'defer',
  'go', 'chan', 'pub', 'fn', 'mod', 'use', 'match', 'impl', 'trait', 'mut', 'ref',
]);

const TOKEN_RE =
  /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Z][A-Za-z0-9_]*\b|\b[A-Za-z_$][A-Za-z0-9_$]*\b)/g;

export function tokenizeCodeLine(line: string, language: string): CodeToken[] {
  if (!line) return [{ kind: 'plain', text: '' }];
  const allowHashComment = ['Python', 'Shell', 'YAML', 'TOML', 'Ruby', 'Docker', 'Make'].includes(language);

  const tokens: CodeToken[] = [];
  let lastIndex = 0;
  TOKEN_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ kind: 'plain', text: line.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    let kind: TokenKind = 'plain';

    if (raw.startsWith('//') || raw.startsWith('/*')) {
      kind = 'comment';
    } else if (raw.startsWith('#')) {
      kind = allowHashComment ? 'comment' : 'plain';
    } else if (raw.startsWith('"') || raw.startsWith("'") || raw.startsWith('`')) {
      kind = 'string';
    } else if (/^\d/.test(raw)) {
      kind = 'number';
    } else if (KEYWORDS.has(raw)) {
      kind = 'keyword';
    } else if (/^[A-Z]/.test(raw) && raw.length > 1) {
      kind = 'type';
    }

    tokens.push({ kind, text: raw });
    lastIndex = TOKEN_RE.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ kind: 'plain', text: line.slice(lastIndex) });
  }

  return tokens;
}
