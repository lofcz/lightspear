import type { ComputeEngine, Expression, MathJsonExpression } from "@cortex-js/compute-engine";

export type CasCallOp = "solve" | "factor" | "expand" | "simplify";

export interface ParsedCasCall {
  op: CasCallOp;
  arg: string;
  variable?: string;
}

export interface CasSceneContext {
  /** Single-variable function definitions from the active scene, e.g. f -> { param: "x", body: "a*(x-h)^2+k" } */
  functions?: Record<string, { param: string; body: string }>;
  /** Numeric sliders / constants from the active scene, e.g. { a: 0.6, h: 1, k: -1.5 } */
  numbers?: Record<string, number>;
}

export interface CasSimplifyResult {
  input: string;
  latex: string;
  json: MathJsonExpression;
  numeric?: number;
}

export interface CasExpandResult {
  input: string;
  latex: string;
  json: MathJsonExpression;
}

export interface CasFactorResult {
  input: string;
  latex: string;
  json: MathJsonExpression;
}

export interface CasSolveResult {
  input: string;
  variable: string;
  solutions: string[];
  numericSolutions: number[];
}

export interface CasDifferentiateResult {
  input: string;
  variable: string;
  order: number;
  latex: string;
  json: MathJsonExpression;
}

export interface CasEvaluateResult {
  input: string;
  latex: string;
  numeric?: number;
  json: MathJsonExpression;
}

let cePromise: Promise<ComputeEngine> | null = null;

function attachToMathfieldIfPresent(ce: ComputeEngine): void {
  try {
    const customElementsRegistry =
      typeof globalThis !== "undefined" && "customElements" in globalThis
        ? globalThis.customElements
        : undefined;
    if (!customElementsRegistry || typeof customElementsRegistry.get !== "function") {
      return;
    }
    const mathfieldCtor = customElementsRegistry.get("math-field") as
      | { computeEngine?: unknown }
      | undefined;
    if (mathfieldCtor && !mathfieldCtor.computeEngine) {
      mathfieldCtor.computeEngine = ce;
    }
  } catch {
    // Ignore in non-DOM / SSR / headless environments
  }
}

/**
 * Lazily loads `@cortex-js/compute-engine` in an async chunk and returns a shared
 * `ComputeEngine` instance so initial app boot pays zero CAS bundle cost.
 */
export async function getComputeEngine(): Promise<ComputeEngine> {
  if (!cePromise) {
    cePromise = import("@cortex-js/compute-engine")
      .then((mod) => {
        const ce = new mod.ComputeEngine();
        attachToMathfieldIfPresent(ce);
        return ce;
      })
      .catch((err) => {
        cePromise = null;
        throw err;
      });
  }
  return cePromise;
}

function parseExpr(ce: ComputeEngine, input: string): Expression {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("CAS input expression must be a non-empty string");
  }
  return ce.parse(trimmed, { strict: false });
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function expandSceneFunctionsInLatex(
  latex: string,
  functions?: Record<string, { param: string; body: string }>,
): string {
  if (!functions || Object.keys(functions).length === 0) return latex;
  let current = latex;
  // Multi-pass expansion to handle composed scene functions (up to depth 3)
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const [fnName, def] of Object.entries(functions)) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(fnName)) continue;
      // Match fnName(arg) or fnName\left(arg\right) at word boundary (not preceded by \ or identifier char)
      const callRe = new RegExp(
        `(?<![\\\\a-zA-Z0-9_])${escapeRegExp(fnName)}\\s*(?:\\\\left\\(|\\()([^()]*?)(?:\\\\right\\)|\\))`,
        "g",
      );
      const next = current.replace(callRe, (_m, argRaw: string) => {
        const arg = argRaw.trim();
        if (!arg) return _m;
        changed = true;
        const paramRe = new RegExp(`(?<![\\\\a-zA-Z0-9_])${escapeRegExp(def.param)}(?![a-zA-Z0-9_])`, "g");
        const substitutedBody =
          arg === def.param ? def.body : def.body.replace(paramRe, `(${arg})`);
        return `(${substitutedBody})`;
      });
      current = next;
    }
    if (!changed) break;
  }
  return current;
}

function substituteSceneNumbers(
  expr: Expression,
  numbers?: Record<string, number>,
  excludeVar?: string,
): Expression {
  if (!numbers || Object.keys(numbers).length === 0) return expr;
  const unknowns = expr.unknowns;
  if (unknowns.length === 0) return expr;

  const subs: Record<string, number> = {};
  let hasSub = false;
  for (const u of unknowns) {
    if (u === excludeVar) continue;
    const val = numbers[u];
    if (typeof val === "number" && Number.isFinite(val)) {
      subs[u] = val;
      hasSub = true;
    }
  }
  if (!hasSub) return expr;
  return expr.subs(subs);
}

function detectSolveVariable(
  expr: Expression,
  explicitVar?: string,
  numbers?: Record<string, number>,
): string {
  if (typeof explicitVar === "string" && explicitVar.trim()) {
    return explicitVar.trim();
  }
  const unknowns = expr.unknowns;
  if (unknowns.includes("x")) return "x";
  // Prefer an unknown that is NOT a known scene slider/constant
  if (numbers) {
    const free = unknowns.find((u) => !(u in numbers));
    if (free) return free;
  }
  if (unknowns.length > 0) return unknowns[0];
  return "x";
}

function extractRealNumber(expr: Expression): number | undefined {
  if (expr.unknowns.length > 0) return undefined;
  const numericExpr = expr.N();
  const re = numericExpr.re;
  const im = numericExpr.im;
  if (typeof re !== "number" || !Number.isFinite(re)) {
    return undefined;
  }
  const imagTol = Math.max(1, Math.abs(re)) * 1e-12;
  if (typeof im === "number" && Math.abs(im) > imagTol) {
    return undefined;
  }
  return Object.is(re, -0) ? 0 : re;
}

function detectVariable(expr: Expression, explicitVar?: string): string {
  if (typeof explicitVar === "string" && explicitVar.trim()) {
    return explicitVar.trim();
  }
  const unknowns = expr.unknowns;
  if (unknowns.includes("x")) return "x";
  if (unknowns.length > 0) return unknowns[0];
  return "x";
}

function isExpression(val: unknown): val is Expression {
  return (
    typeof val === "object" &&
    val !== null &&
    "latex" in val &&
    "json" in val &&
    typeof (val as Expression).simplify === "function"
  );
}

/**
 * Symbolically simplifies a LaTeX or ASCII math expression.
 */
export async function casSimplify(
  latex: string,
  ctx?: CasSceneContext,
): Promise<CasSimplifyResult> {
  const ce = await getComputeEngine();
  const expandedInput = expandSceneFunctionsInLatex(latex, ctx?.functions);
  const parsed = parseExpr(ce, expandedInput);
  const simplified = parsed.simplify();
  const numeric = extractRealNumber(simplified);
  const result: CasSimplifyResult = {
    input: latex,
    latex: simplified.latex,
    json: simplified.json,
  };
  if (numeric !== undefined) {
    result.numeric = numeric;
  }
  return result;
}

/**
 * Expands algebraic products and powers in a LaTeX or ASCII math expression.
 */
export async function casExpand(
  latex: string,
  ctx?: CasSceneContext,
): Promise<CasExpandResult> {
  const ce = await getComputeEngine();
  const expandedInput = expandSceneFunctionsInLatex(latex, ctx?.functions);
  const parsed = parseExpr(ce, expandedInput);
  const expanded = ce.box(["ExpandAll", parsed]).evaluate();
  return {
    input: latex,
    latex: expanded.latex,
    json: expanded.json,
  };
}

/**
 * Factors a polynomial or algebraic expression.
 */
export async function casFactor(
  latex: string,
  ctx?: CasSceneContext,
): Promise<CasFactorResult> {
  const ce = await getComputeEngine();
  const expandedInput = expandSceneFunctionsInLatex(latex, ctx?.functions);
  const parsed = parseExpr(ce, expandedInput);
  const factored = ce.box(["Factor", parsed]).evaluate();
  return {
    input: latex,
    latex: factored.latex,
    json: factored.json,
  };
}

/**
 * Solves an equation (or expression `f = 0`) for the given or auto-detected unknown variable.
 */
export async function casSolve(
  latex: string,
  variable?: string,
  ctx?: CasSceneContext,
): Promise<CasSolveResult> {
  const ce = await getComputeEngine();
  const expandedInput = expandSceneFunctionsInLatex(latex, ctx?.functions);
  const parsedRaw = parseExpr(ce, expandedInput);
  const targetVar = detectSolveVariable(parsedRaw, variable, ctx?.numbers);
  const parsed = substituteSceneNumbers(parsedRaw, ctx?.numbers, targetVar);
  const raw = parsed.solve(targetVar);

  const rawExprs: Expression[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (isExpression(item)) {
        rawExprs.push(item);
      } else if (item && typeof item === "object" && targetVar in item) {
        const candidate = (item as Record<string, unknown>)[targetVar];
        if (isExpression(candidate)) {
          rawExprs.push(candidate);
        }
      }
    }
  } else if (raw && typeof raw === "object" && targetVar in raw) {
    const candidate = (raw as Record<string, unknown>)[targetVar];
    if (isExpression(candidate)) {
      rawExprs.push(candidate);
    }
  }

  interface SolutionEntry {
    latex: string;
    numeric?: number;
    originalIndex: number;
  }

  const seenLatex = new Set<string>();
  const entries: SolutionEntry[] = [];

  for (let i = 0; i < rawExprs.length; i++) {
    const simplified = rawExprs[i].simplify();
    const solLatex = simplified.latex;
    if (!solLatex || seenLatex.has(solLatex)) continue;
    seenLatex.add(solLatex);
    entries.push({
      latex: solLatex,
      numeric: extractRealNumber(simplified),
      originalIndex: i,
    });
  }

  // Sort real numeric solutions in ascending order; keep symbolic/complex solutions after them
  entries.sort((a, b) => {
    const aNum = a.numeric !== undefined;
    const bNum = b.numeric !== undefined;
    if (aNum && bNum) return (a.numeric as number) - (b.numeric as number);
    if (aNum) return -1;
    if (bNum) return 1;
    return a.originalIndex - b.originalIndex;
  });

  const solutions = entries.map((e) => e.latex);
  const numericSolutions = entries
    .map((e) => e.numeric)
    .filter((n): n is number => n !== undefined);

  return {
    input: latex,
    variable: targetVar,
    solutions,
    numericSolutions,
  };
}

/**
 * Computes the n-th symbolic derivative of an expression with respect to a variable.
 */
export async function casDifferentiate(
  latex: string,
  variable?: string,
  order = 1,
): Promise<CasDifferentiateResult> {
  if (!Number.isInteger(order) || order < 1 || order > 12) {
    throw new Error(`Differentiation order must be an integer between 1 and 12 (got ${order})`);
  }
  const ce = await getComputeEngine();
  const parsed = parseExpr(ce, latex);
  const targetVar = detectVariable(parsed, variable);

  let current = parsed;
  for (let i = 0; i < order; i++) {
    current = ce.box(["D", current, targetVar]).evaluate().simplify();
  }

  return {
    input: latex,
    variable: targetVar,
    order,
    latex: current.latex,
    json: current.json,
  };
}

/**
 * Evaluates an expression both symbolically and numerically (when constant and real).
 */
export async function casEvaluate(latex: string): Promise<CasEvaluateResult> {
  const ce = await getComputeEngine();
  const parsed = parseExpr(ce, latex);
  const evaluated = parsed.evaluate();
  const numeric = extractRealNumber(evaluated);
  const result: CasEvaluateResult = {
    input: latex,
    latex: evaluated.latex,
    json: evaluated.json,
  };
  if (numeric !== undefined) {
    result.numeric = numeric;
  }
  return result;
}

const CAS_OP_PREFIX_RE =
  /^(?:\\(?:operatorname|mathrm|text|mathit|mathsf|mathbf)\s*\{\s*(n?solve|factor|expand|simplify)\s*\}|(n?solve|factor|expand|simplify))(?:\s|\\[,;:! ]|~)*/i;

function splitTopLevelCommas(content: string): string[] {
  const parts: string[] = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let start = 0;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (ch === "\\") {
      // Skip escaped control sequence or symbol so \{ \} don't alter braceDepth
      const rest = content.slice(i);
      const cmdMatch = rest.match(/^\\([a-zA-Z]+|[^a-zA-Z])/);
      if (cmdMatch) {
        const cmd = cmdMatch[1];
        if (cmd === "left") {
          // Next non-space delimiter will increment depth normally
        } else if (cmd === "right") {
          // Next non-space delimiter will decrement depth normally
        }
        i += cmdMatch[0].length - 1;
      }
      continue;
    }

    if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;
    else if (ch === "[") bracketDepth++;
    else if (ch === "]" && bracketDepth > 0) bracketDepth--;
    else if (ch === "{") braceDepth++;
    else if (ch === "}" && braceDepth > 0) braceDepth--;
    else if (ch === "," && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      parts.push(content.slice(start, i));
      start = i + 1;
    }
  }

  parts.push(content.slice(start));
  return parts;
}

function cleanVariableArg(raw: string): string | null {
  let cleaned = raw
    .replace(/\\[,;:! ]/g, " ")
    .replace(/~/g, " ")
    .trim();
  const wrapped = cleaned.match(
    /^\\(?:mathrm|mathit|text|operatorname)\s*\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}$/,
  );
  if (wrapped) {
    cleaned = wrapped[1];
  }
  if (/^[a-zA-Z][a-zA-Z0-9_]*$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

/**
 * Extracts the inner content if `str` starts with an opening delimiter (`\left(`, `(`,
 * `\left[`, or `[`) whose matching closing delimiter sits at the very end of `str`.
 */
function unwrapOuterDelimiters(str: string): string | null {
  let openEnd = 0;
  let openChar: "(" | "[" = "(";
  let closeChar: ")" | "]" = ")";

  if (str.startsWith("\\left(")) {
    openEnd = 6;
    openChar = "(";
    closeChar = ")";
  } else if (str.startsWith("\\left[")) {
    openEnd = 6;
    openChar = "[";
    closeChar = "]";
  } else if (str.startsWith("(")) {
    openEnd = 1;
    openChar = "(";
    closeChar = ")";
  } else if (str.startsWith("[")) {
    openEnd = 1;
    openChar = "[";
    closeChar = "]";
  } else {
    return null;
  }

  let depth = 1;
  let braceDepth = 0;

  for (let i = openEnd; i < str.length; i++) {
    const ch = str[i];
    if (ch === "\\") {
      if (str.startsWith(`\\left${openChar}`, i)) {
        if (braceDepth === 0) depth++;
        i += 5;
        continue;
      }
      if (str.startsWith(`\\right${closeChar}`, i)) {
        if (braceDepth === 0) {
          depth--;
          if (depth === 0) {
            const trailing = str.slice(i + 7).trim();
            if (trailing.length > 0) return null;
            return str.slice(openEnd, i);
          }
        }
        i += 6;
        continue;
      }
      const cmdMatch = str.slice(i).match(/^\\([a-zA-Z]+|[^a-zA-Z])/);
      if (cmdMatch) {
        i += cmdMatch[0].length - 1;
      }
      continue;
    }

    if (ch === "{") {
      braceDepth++;
    } else if (ch === "}" && braceDepth > 0) {
      braceDepth--;
    } else if (braceDepth === 0) {
      if (ch === openChar) {
        depth++;
      } else if (ch === closeChar) {
        depth--;
        if (depth === 0) {
          const trailing = str.slice(i + 1).trim();
          if (trailing.length > 0) return null;
          return str.slice(openEnd, i);
        }
      }
    }
  }

  return null;
}

/**
 * Parses a user-entered CAS function call such as `Solve(x^2 - 2 = 0)`,
 * `Solve(a x + b = 0, x)`, `Factor(x^2 - 9)`, `Expand((x + 1)^3)`, or
 * `Simplify(\frac{x^2 - 1}{x - 1})` (case-insensitive, supporting MathLive LaTeX
 * wrappers like `\operatorname{...}` and `\left( ... \right)`).
 */
export function parseCasCall(input: string): ParsedCasCall | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const prefixMatch = CAS_OP_PREFIX_RE.exec(trimmed);
  if (!prefixMatch) return null;

  const rawOp = (prefixMatch[1] ?? prefixMatch[2]).toLowerCase();
  const op = (rawOp === "nsolve" ? "solve" : rawOp) as CasCallOp;
  const remainder = trimmed.slice(prefixMatch[0].length).trim();
  const inner = unwrapOuterDelimiters(remainder);
  if (inner === null) return null;

  const trimmedInner = inner.trim();
  if (!trimmedInner) return null;

  const parts = splitTopLevelCommas(trimmedInner);
  if (parts.length === 2) {
    const arg = parts[0].trim();
    const variable = cleanVariableArg(parts[1]);
    if (arg && variable) {
      return { op, arg, variable };
    }
  }

  return { op, arg: trimmedInner };
}

/**
 * Normalizes Cortex ComputeEngine LaTeX output into GeoGebra-friendly LaTeX
 * for plotting via `api.evalLaTeX`.
 */
export function normalizeCasLatexForGeoGebra(latex: string): string {
  return latex
    .replace(/\\times\b/g, "\\cdot ")
    .replace(/\\imaginaryI\b/g, "i")
    .replace(/\\exponentialE\b/g, "e");
}

function replaceSimpleFrac(s: string): string {
  // Iteratively replace innermost \frac{num}{den} with readable fraction text
  let current = s;
  for (let pass = 0; pass < 6; pass++) {
    const next = current.replace(
      /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
      (_m, num: string, den: string) => {
        const n = num.trim();
        const d = den.trim();
        const wrapN = /[+\-\s]/.test(n) && !/^-?[a-zA-Z0-9_√π]+$/.test(n) ? `(${n})` : n;
        const wrapD = /[+\-\s]/.test(d) && !/^[a-zA-Z0-9_√π]+$/.test(d) ? `(${d})` : d;
        return `${wrapN}/${wrapD}`;
      },
    );
    if (next === current) break;
    current = next;
  }
  return current;
}

function replaceSimpleSqrt(s: string): string {
  let current = s;
  for (let pass = 0; pass < 6; pass++) {
    const next = current.replace(/\\sqrt\{([^{}]+)\}/g, (_m, inner: string) => {
      const t = inner.trim();
      return /^[a-zA-Z0-9.]+$/.test(t) ? `√${t}` : `√(${t})`;
    });
    if (next === current) break;
    current = next;
  }
  return current;
}

/**
 * Converts a Cortex LaTeX result into a compact, readable string for the UI pill.
 */
export function formatCasLatexForDisplay(latex: string): string {
  let out = latex.trim();
  out = out
    .replace(/\\left/g, "")
    .replace(/\\right/g, "")
    .replace(/\\operatorname\{([^}]+)\}/g, "$1")
    .replace(/\\imaginaryI\b/g, "i")
    .replace(/\\exponentialE\b/g, "e")
    .replace(/\\pi\b/g, "π")
    .replace(/\\infty\b/g, "∞")
    .replace(/\\times\b/g, "·")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\,/g, "");
  out = replaceSimpleSqrt(out);
  out = replaceSimpleFrac(out);
  out = out.replace(/\\(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp)\b/g, "$1");
  out = out.replace(/\{([^{}]+)\}/g, "$1");
  return out.replace(/\s+/g, " ").trim();
}
