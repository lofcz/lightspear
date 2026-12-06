import type { MathJsonExpression } from "@cortex-js/compute-engine";

export type CasCallOp = "solve" | "factor" | "expand" | "simplify";

export interface ExtractedCasCall {
  op: CasCallOp;
  argJson: MathJsonExpression;
  variable?: string;
}

export interface CompiledSceneFunction {
  param: string;
  bodyJson: MathJsonExpression;
}

const CAS_OP_ALIASES: Record<string, CasCallOp> = {
  solve: "solve",
  nsolve: "solve",
  factor: "factor",
  expand: "expand",
  simplify: "simplify",
};

const LATEX_WRAPPER_COMMANDS = new Set([
  "operatorname",
  "mathrm",
  "text",
  "mathit",
  "mathsf",
  "mathbf",
]);

const MATHJSON_STYLE_SUFFIXES = [
  "_upright",
  "_italic",
  "_bold",
  "_sansserif",
  "_monospace",
  "_normal",
  "_double",
  "_calligraphic",
  "_fraktur",
  "_script",
];

const RESERVED_NON_VAR_SYMBOLS = new Set([
  "Error",
  "ErrorCode",
  "Nothing",
  "Missing",
  "EmptySet",
  "True",
  "False",
  "NaN",
  "Infinity",
  "PositiveInfinity",
  "NegativeInfinity",
  "ComplexInfinity",
]);

const MAX_CAS_KEYWORD_LEN = 8; // "simplify"

function isAsciiLetter(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isAsciiDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isAsciiSpace(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 12;
}

/**
 * Pure linear O(n) check whether `value` is a valid ASCII math identifier
 * (starts with a letter, followed by letters, digits, or underscores).
 */
export function isAsciiIdentifier(value: string): boolean {
  if (value.length === 0) return false;
  if (!isAsciiLetter(value.charCodeAt(0))) return false;
  for (let i = 1; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (!isAsciiLetter(c) && !isAsciiDigit(c) && c !== 95) {
      return false;
    }
  }
  return true;
}

/**
 * Strips ComputeEngine LaTeX font-style suffixes (e.g. `x_upright` -> `x`,
 * `Solve_bold` -> `Solve`) without regexes.
 */
export function stripMathJsonStyleSuffix(symbol: string): string {
  for (const suffix of MATHJSON_STYLE_SUFFIXES) {
    if (symbol.length > suffix.length && symbol.endsWith(suffix)) {
      return symbol.slice(0, symbol.length - suffix.length);
    }
  }
  return symbol;
}

export function normalizeCasOpName(raw: string): CasCallOp | null {
  const base = stripMathJsonStyleSuffix(raw).toLowerCase();
  return Object.prototype.hasOwnProperty.call(CAS_OP_ALIASES, base)
    ? CAS_OP_ALIASES[base]
    : null;
}

function skipWhitespace(str: string, pos: number, end: number): number {
  let i = pos;
  while (i < end && isAsciiSpace(str.charCodeAt(i))) {
    i++;
  }
  return i;
}

function skipLatexSpacing(str: string, pos: number, end: number): number {
  let i = pos;
  while (i < end) {
    const c = str.charCodeAt(i);
    if (isAsciiSpace(c) || c === 126 /* '~' */) {
      i++;
      continue;
    }
    if (c === 92 /* '\\' */ && i + 1 < end) {
      const next = str.charCodeAt(i + 1);
      // \, \; \: \! \ (space)
      if (next === 44 || next === 59 || next === 58 || next === 33 || next === 32) {
        i += 2;
        continue;
      }
    }
    break;
  }
  return i;
}

/**
 * Guaranteed O(n), zero-regex, zero-backtracking pre-filter that detects
 * whether `input` could be a top-level CAS call (`Solve(...)`, `NSolve(...)`,
 * `Factor(...)`, `Expand(...)`, `Simplify(...)`, including LaTeX wrappers like
 * `\operatorname{solve}\left(...\right)` or `\mathrm{Factor}(...)`).
 *
 * Normal graphing expressions (`y = sin(x)`, `f(x) = x^2`, `A = (1, 2)`) and
 * adversarial inputs (`"(".repeat(50000)`) return `false` immediately without
 * loading the async `@cortex-js/compute-engine` chunk.
 */
export function mightBeCasCall(input: string): boolean {
  let end = input.length;
  while (end > 0 && isAsciiSpace(input.charCodeAt(end - 1))) {
    end--;
  }
  let i = skipWhitespace(input, 0, end);
  if (i >= end) return false;

  // A standalone top-level CAS call must end with ')' or ']' (including \right) / \right]).
  const lastChar = input.charCodeAt(end - 1);
  if (lastChar !== 41 /* ')' */ && lastChar !== 93 /* ']' */) {
    return false;
  }

  if (input.charCodeAt(i) === 92 /* '\\' */) {
    // Parse wrapper command like \operatorname{solve}, \mathrm{Factor}, \text{Expand}
    const cmdStart = i + 1;
    let cmdEnd = cmdStart;
    while (cmdEnd < end && isAsciiLetter(input.charCodeAt(cmdEnd))) {
      cmdEnd++;
      if (cmdEnd - cmdStart > 16) return false;
    }
    const cmd = input.slice(cmdStart, cmdEnd);
    if (!LATEX_WRAPPER_COMMANDS.has(cmd)) return false;

    i = skipWhitespace(input, cmdEnd, end);
    if (i >= end || input.charCodeAt(i) !== 123 /* '{' */) return false;
    i = skipWhitespace(input, i + 1, end);

    const kwStart = i;
    while (i < end && isAsciiLetter(input.charCodeAt(i))) {
      i++;
      if (i - kwStart > MAX_CAS_KEYWORD_LEN) return false;
    }
    if (normalizeCasOpName(input.slice(kwStart, i)) === null) return false;

    i = skipWhitespace(input, i, end);
    if (i >= end || input.charCodeAt(i) !== 125 /* '}' */) return false;
    i++;
  } else {
    const kwStart = i;
    while (i < end && isAsciiLetter(input.charCodeAt(i))) {
      i++;
      if (i - kwStart > MAX_CAS_KEYWORD_LEN) return false;
    }
    if (i === kwStart) return false;
    // Reject longer identifiers like `solve1(...)` or `factor_x(...)`
    if (i < end) {
      const next = input.charCodeAt(i);
      if (isAsciiDigit(next) || next === 95 /* '_' */) return false;
    }
    if (normalizeCasOpName(input.slice(kwStart, i)) === null) return false;
  }

  i = skipLatexSpacing(input, i, end);
  if (i >= end) return false;

  // Opening delimiter must match the trailing closing delimiter
  let openChar = input.charCodeAt(i);
  if (openChar === 92 /* '\\' */) {
    if (input.startsWith("\\left", i)) {
      i = skipWhitespace(input, i + 5, end);
      if (i >= end) return false;
      openChar = input.charCodeAt(i);
    } else {
      return false;
    }
  }

  if (openChar === 40 /* '(' */) return lastChar === 41 /* ')' */;
  if (openChar === 91 /* '[' */) return lastChar === 93 /* ']' */;
  return false;
}

export function isErrorNode(node: MathJsonExpression | undefined): boolean {
  if (!Array.isArray(node) || node.length === 0) return false;
  return node[0] === "Error" || node[0] === "ErrorCode";
}

function unwrapDelimiter(node: MathJsonExpression): MathJsonExpression {
  let current = node;
  while (Array.isArray(current) && current[0] === "Delimiter" && current.length >= 2) {
    current = current[1];
  }
  return current;
}

function unquoteStringLiteral(value: string): string | null {
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1);
  }
  return null;
}

export function normalizeVariableSymbol(node: MathJsonExpression | undefined): string | undefined {
  if (node === undefined) return undefined;
  const unwrapped = unwrapDelimiter(node);
  if (typeof unwrapped !== "string") return undefined;
  // Reject MathJSON string literals like `'x'`
  if (unquoteStringLiteral(unwrapped) !== null) return undefined;

  const cleaned = stripMathJsonStyleSuffix(unwrapped);
  if (RESERVED_NON_VAR_SYMBOLS.has(cleaned)) return undefined;
  if (!isAsciiIdentifier(cleaned)) return undefined;
  return cleaned;
}

/**
 * Inspects a ComputeEngine `form: "raw"` AST to determine whether the user
 * explicitly supplied a second (variable) argument to a CAS call.
 *
 * Needed because `ce.parse("Solve(x^2 - 2 = 0)", { strict: false })` automatically
 * appends a default `"x"` as `node[2]` even when no explicit variable was written.
 */
export function rawAstHasExplicitSecondArg(rawJson: MathJsonExpression): boolean {
  if (!Array.isArray(rawJson) || rawJson.length < 2) return false;
  const head = rawJson[0];

  if (typeof head === "string" && normalizeCasOpName(head) !== null) {
    if (rawJson.length === 3 && !isErrorNode(rawJson[2])) {
      return true;
    }
    // `\operatorname{Solve}[eq, x]` parses in raw mode as `["Solve", ["List", eq, x]]`
    if (
      rawJson.length === 2 &&
      Array.isArray(rawJson[1]) &&
      rawJson[1][0] === "List" &&
      rawJson[1].length === 3
    ) {
      return true;
    }
    return false;
  }

  if (head === "InvisibleOperator") {
    const last = rawJson[rawJson.length - 1];
    if (!Array.isArray(last) || last.length < 2) return false;

    if (last[0] === "Delimiter") {
      const inner = last[1];
      return (
        Array.isArray(inner) &&
        (inner[0] === "Sequence" || inner[0] === "Tuple") &&
        inner.length === 3
      );
    }

    if (last[0] === "At") {
      // `["At", baseLetter, arg1, arg2]`
      return last.length === 4;
    }
  }

  return false;
}

function isUsableArgNode(node: MathJsonExpression | undefined): node is MathJsonExpression {
  if (node === undefined) return false;
  if (node === "Nothing") return false;
  if (isErrorNode(node)) return false;
  return true;
}

/**
 * Extracts `{ op, argJson, variable? }` from ComputeEngine's parsed MathJSON ASTs.
 *
 * Handles:
 * - Standard canonical calls (`["Solve", arg, var]`, `["Factor", arg]`, `["Expand", arg]`, `["Simplify", arg]`, `["NSolve", ...]`, case-insensitive & styled heads)
 * - `\text{Solve}(...)` / `\text{Expand}(...)` (`["Text", "'Solve'", body]`)
 * - `\operatorname{Solve}[...]` (`["Solve", ["Boole", eq]]` or `["Solve", ["List", eq, var]]`)
 * - GeoGebra square-bracket calls `Solve[...]` (`["InvisibleOperator", ..., ["At", lastChar, ...args]]` in `rawJson`)
 */
export function extractCasCallFromAst(
  strictJson: MathJsonExpression,
  rawJson?: MathJsonExpression,
): ExtractedCasCall | null {
  if (Array.isArray(strictJson) && strictJson.length >= 2) {
    const head = strictJson[0];

    // 1. Direct operator head: Solve / solve / NSolve / Factor / Expand / Simplify
    if (typeof head === "string") {
      const op = normalizeCasOpName(head);
      if (op !== null) {
        const args = strictJson.slice(1);

        // Handle `\operatorname{Solve}[eq]` -> `["Solve", ["Boole", eq]]`
        // or `\operatorname{Solve}[eq, x]` -> `["Solve", ["List", eq, x]]`
        if (args.length === 1 && Array.isArray(args[0])) {
          const inner = args[0];
          if (inner[0] === "Boole" && inner.length === 2 && isUsableArgNode(inner[1])) {
            return { op, argJson: inner[1] };
          }
          if (inner[0] === "List" && inner.length === 3 && isUsableArgNode(inner[1])) {
            const variable = normalizeVariableSymbol(inner[2]);
            if (!variable) return null;
            return { op, argJson: inner[1], variable };
          }
        }

        if (args.length < 1 || args.length > 2) return null;
        const argNode = args[0];
        if (!isUsableArgNode(argNode)) return null;

        if (args.length === 1) {
          return { op, argJson: argNode };
        }

        const second = args[1];
        if (isErrorNode(second) || second === "Nothing") {
          return { op, argJson: argNode };
        }

        // Distinguish ComputeEngine's auto-inserted default variable from an explicit 2nd arg
        if (op === "solve" && rawJson !== undefined && !rawAstHasExplicitSecondArg(rawJson)) {
          return { op, argJson: argNode };
        }

        const variable = normalizeVariableSymbol(second);
        if (!variable) return null;
        return { op, argJson: argNode, variable };
      }

      // 2. `\text{Solve}(...)` / `\text{Expand}(...)` -> `["Text", "'Solve'", body]`
      if (head === "Text" && strictJson.length === 3 && typeof strictJson[1] === "string") {
        const label = unquoteStringLiteral(strictJson[1]);
        const op = label !== null ? normalizeCasOpName(label.trim()) : null;
        if (op !== null) {
          const body = strictJson[2];
          if (Array.isArray(body) && (body[0] === "Tuple" || body[0] === "Sequence")) {
            if (body.length === 2 && isUsableArgNode(body[1])) {
              return { op, argJson: body[1] };
            }
            if (body.length === 3 && isUsableArgNode(body[1])) {
              const variable = normalizeVariableSymbol(body[2]);
              if (!variable) return null;
              return { op, argJson: body[1], variable };
            }
            return null;
          }
          if (!isUsableArgNode(body)) return null;
          return { op, argJson: body };
        }
      }
    }
  }

  // 3. Square-bracket GeoGebra call syntax (e.g. `Solve[x^2 - 4 = 0]`, `Factor[x^2 - 9]`)
  if (Array.isArray(rawJson) && rawJson[0] === "InvisibleOperator" && rawJson.length >= 3) {
    const last = rawJson[rawJson.length - 1];
    if (Array.isArray(last) && last[0] === "At" && last.length >= 3 && typeof last[1] === "string") {
      let keyword = "";
      let validLetters = true;
      for (let i = 1; i < rawJson.length - 1; i++) {
        const part = rawJson[i];
        if (typeof part !== "string" || part.length !== 1 || !isAsciiLetter(part.charCodeAt(0))) {
          validLetters = false;
          break;
        }
        keyword += part;
      }
      if (validLetters) {
        keyword += last[1];
        const op = normalizeCasOpName(keyword);
        const atArgs = last.slice(2);
        if (op !== null && atArgs.length >= 1 && atArgs.length <= 2) {
          const argNode = atArgs[0];
          if (!isUsableArgNode(argNode)) return null;
          if (atArgs.length === 1) {
            return { op, argJson: argNode };
          }
          const variable = normalizeVariableSymbol(atArgs[1]);
          if (!variable) return null;
          return { op, argJson: argNode, variable };
        }
      }
    }
  }

  return null;
}

/**
 * Pure recursive MathJSON AST symbol substitution: replaces every free
 * occurrence of symbol `param` with `replacement` while leaving operator heads
 * untouched.
 */
export function substituteSymbolInAst(
  node: MathJsonExpression,
  param: string,
  replacement: MathJsonExpression,
): MathJsonExpression {
  if (typeof node === "string") {
    return node === param ? replacement : node;
  }
  if (!Array.isArray(node)) {
    return node;
  }
  if (node.length === 0) return node;

  const [head, ...args] = node;
  let changed = false;
  const nextArgs: MathJsonExpression[] = new Array(args.length);
  for (let i = 0; i < args.length; i++) {
    const next = substituteSymbolInAst(args[i], param, replacement);
    if (next !== args[i]) changed = true;
    nextArgs[i] = next;
  }
  return changed ? ([head, ...nextArgs] as MathJsonExpression) : node;
}

/**
 * Pure recursive MathJSON AST transformer that expands single-variable scene
 * function calls (e.g. `["f", arg]` -> substituted body of `f`) up to `maxDepth`
 * to prevent infinite cycles, and also fixes implicit multiplication with known
 * numeric sliders that ComputeEngine may parse as function application
 * (e.g. `a(x - 1)` -> `["Multiply", "a", ["Add", "x", -1]]`).
 */
export function expandSceneFunctionsInAst(
  node: MathJsonExpression,
  functions: ReadonlyMap<string, CompiledSceneFunction>,
  numbers?: Record<string, number>,
  maxDepth = 4,
  depth = 0,
): MathJsonExpression {
  if (!Array.isArray(node) || node.length === 0) {
    return node;
  }

  const [head, ...rawArgs] = node;
  if (head === "Error" || head === "ErrorCode") {
    return node;
  }

  let argsChanged = false;
  const expandedArgs: MathJsonExpression[] = new Array(rawArgs.length);
  for (let i = 0; i < rawArgs.length; i++) {
    const next = expandSceneFunctionsInAst(rawArgs[i], functions, numbers, maxDepth, depth);
    if (next !== rawArgs[i]) argsChanged = true;
    expandedArgs[i] = next;
  }

  if (typeof head === "string" && expandedArgs.length === 1) {
    const fnDef = functions.get(head);
    if (fnDef) {
      if (depth >= maxDepth) {
        return argsChanged ? ([head, ...expandedArgs] as MathJsonExpression) : node;
      }
      const substituted = substituteSymbolInAst(fnDef.bodyJson, fnDef.param, expandedArgs[0]);
      return expandSceneFunctionsInAst(substituted, functions, numbers, maxDepth, depth + 1);
    }

    // If `head` is a known scene numeric slider/constant (not a function),
    // treat `a(expr)` as implicit multiplication `a * (expr)`.
    if (
      numbers &&
      Object.prototype.hasOwnProperty.call(numbers, head) &&
      typeof numbers[head] === "number" &&
      Number.isFinite(numbers[head])
    ) {
      return ["Multiply", head, expandedArgs[0]];
    }
  }

  return argsChanged ? ([head, ...expandedArgs] as MathJsonExpression) : node;
}
