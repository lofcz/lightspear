import type { ComputeEngine, Expression, MathJsonExpression } from "@cortex-js/compute-engine";
import {
  expandSceneFunctionsInAst,
  extractCasCallFromAst,
  isAsciiIdentifier,
  mightBeCasCall,
  type CasCallOp,
  type CompiledSceneFunction,
} from "./mathJsonAst";
import { formatMathJsonForDisplay, formatMathJsonForGeoGebra } from "./mathJsonFormat";

export { mightBeCasCall } from "./mathJsonAst";
export type { CasCallOp } from "./mathJsonAst";
export { formatMathJsonForDisplay, formatMathJsonForGeoGebra } from "./mathJsonFormat";

export interface ParsedCasCall {
  op: CasCallOp;
  arg: string;
  argJson: MathJsonExpression;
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
  displayText: string;
  ggbLatex: string;
  numeric?: number;
}

export interface CasExpandResult {
  input: string;
  latex: string;
  json: MathJsonExpression;
  displayText: string;
  ggbLatex: string;
}

export interface CasFactorResult {
  input: string;
  latex: string;
  json: MathJsonExpression;
  displayText: string;
  ggbLatex: string;
}

export interface CasSolveResult {
  input: string;
  variable: string;
  solutions: string[];
  solutionJsons: MathJsonExpression[];
  displaySolutions: string[];
  numericSolutions: number[];
  /** True when the input had no unknown variables and was evaluated directly (e.g. `solve(2 + 2)` -> `4`) */
  isScalarEvaluation?: boolean;
}

export interface CasDifferentiateResult {
  input: string;
  variable: string;
  order: number;
  latex: string;
  json: MathJsonExpression;
  displayText: string;
  ggbLatex: string;
}

export interface CasEvaluateResult {
  input: string;
  latex: string;
  json: MathJsonExpression;
  displayText: string;
  ggbLatex: string;
  numeric?: number;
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

function compileSceneFunctions(
  ce: ComputeEngine,
  functions?: Record<string, { param: string; body: string }>,
): Map<string, CompiledSceneFunction> {
  const compiled = new Map<string, CompiledSceneFunction>();
  if (!functions) return compiled;

  for (const [fnName, def] of Object.entries(functions)) {
    if (!isAsciiIdentifier(fnName) || !isAsciiIdentifier(def.param)) continue;
    const trimmedBody = def.body.trim();
    if (!trimmedBody) continue;
    const bodyJson = ce.parse(trimmedBody, { strict: false }).json;
    compiled.set(fnName, { param: def.param, bodyJson });
  }
  return compiled;
}

function parseWithSceneFunctions(
  ce: ComputeEngine,
  latex: string,
  ctx?: CasSceneContext,
): Expression {
  const parsed = parseExpr(ce, latex);
  const compiledFunctions = compileSceneFunctions(ce, ctx?.functions);
  const hasNumbers = Boolean(ctx?.numbers && Object.keys(ctx.numbers).length > 0);
  if (compiledFunctions.size === 0 && !hasNumbers) {
    return parsed;
  }

  const transformedJson = expandSceneFunctionsInAst(
    parsed.json,
    compiledFunctions,
    ctx?.numbers,
    4,
  );
  if (transformedJson === parsed.json) {
    return parsed;
  }
  return ce.box(transformedJson);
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
  const parsed = parseWithSceneFunctions(ce, latex, ctx);
  const simplified = parsed.simplify();
  const json = simplified.json;
  const numeric = extractRealNumber(simplified);
  const result: CasSimplifyResult = {
    input: latex,
    latex: simplified.latex,
    json,
    displayText: formatMathJsonForDisplay(json),
    ggbLatex: formatMathJsonForGeoGebra(json),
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
  const parsed = parseWithSceneFunctions(ce, latex, ctx);
  const expanded = ce.box(["ExpandAll", parsed]).evaluate();
  const json = expanded.json;
  return {
    input: latex,
    latex: expanded.latex,
    json,
    displayText: formatMathJsonForDisplay(json),
    ggbLatex: formatMathJsonForGeoGebra(json),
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
  const parsed = parseWithSceneFunctions(ce, latex, ctx);
  const factored = ce.box(["Factor", parsed]).evaluate();
  const json = factored.json;
  return {
    input: latex,
    latex: factored.latex,
    json,
    displayText: formatMathJsonForDisplay(json),
    ggbLatex: formatMathJsonForGeoGebra(json),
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
  const parsedRaw = parseWithSceneFunctions(ce, latex, ctx);

  // If the user typed a constant expression without unknowns (e.g. `solve(2 + 2)`, `solve(sin(pi/6))`,
  // or `solve(a + h)` where all symbols are known scene sliders) and did not specify an explicit variable,
  // evaluate it directly instead of returning empty set ∅.
  const hasExplicitVar = typeof variable === "string" && variable.trim().length > 0;
  const rawHead =
    Array.isArray(parsedRaw.json) && typeof parsedRaw.json[0] === "string"
      ? parsedRaw.json[0]
      : null;
  const allUnknownsAreSceneNumbers =
    !hasExplicitVar &&
    rawHead !== "Equal" &&
    parsedRaw.unknowns.length > 0 &&
    Boolean(ctx?.numbers) &&
    parsedRaw.unknowns.every((u) => typeof ctx?.numbers?.[u] === "number");
  const targetVar = detectSolveVariable(parsedRaw, variable, ctx?.numbers);
  const parsed = substituteSceneNumbers(
    parsedRaw,
    ctx?.numbers,
    allUnknownsAreSceneNumbers ? undefined : targetVar,
  );

  if (!hasExplicitVar && parsed.unknowns.length === 0) {
    const rawJson = parsed.json;
    const head = Array.isArray(rawJson) && typeof rawJson[0] === "string" ? rawJson[0] : null;
    if (head === "Equal") {
      const truth = parsed.evaluate();
      if (truth.json === "True") {
        return {
          input: latex,
          variable: "",
          solutions: ["\\text{true}"],
          solutionJsons: ["True"],
          displaySolutions: ["true"],
          numericSolutions: [],
          isScalarEvaluation: true,
        };
      }
      return {
        input: latex,
        variable: "",
        solutions: [],
        solutionJsons: [],
        displaySolutions: [],
        numericSolutions: [],
      };
    }

    const evaluated = parsed.evaluate();
    const finalExpr = evaluated.isSame(parsed) ? parsed.simplify() : evaluated;
    const evalJson = finalExpr.json;
    const display = formatMathJsonForDisplay(evalJson);
    const numeric = extractRealNumber(finalExpr);
    return {
      input: latex,
      variable: "",
      solutions: [finalExpr.latex],
      solutionJsons: [evalJson],
      displaySolutions: [display],
      numericSolutions: numeric !== undefined ? [numeric] : [],
      isScalarEvaluation: true,
    };
  }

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
    json: MathJsonExpression;
    display: string;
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
    const solJson = simplified.json;
    entries.push({
      latex: solLatex,
      json: solJson,
      display: formatMathJsonForDisplay(solJson),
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
  const solutionJsons = entries.map((e) => e.json);
  const displaySolutions = entries.map((e) => e.display);
  const numericSolutions = entries
    .map((e) => e.numeric)
    .filter((n): n is number => n !== undefined);

  return {
    input: latex,
    variable: targetVar,
    solutions,
    solutionJsons,
    displaySolutions,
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

  const json = current.json;
  return {
    input: latex,
    variable: targetVar,
    order,
    latex: current.latex,
    json,
    displayText: formatMathJsonForDisplay(json),
    ggbLatex: formatMathJsonForGeoGebra(json),
  };
}

/**
 * Evaluates an expression both symbolically and numerically (when constant and real).
 */
export async function casEvaluate(latex: string): Promise<CasEvaluateResult> {
  const ce = await getComputeEngine();
  const parsed = parseExpr(ce, latex);
  const evaluated = parsed.evaluate();
  const json = evaluated.json;
  const numeric = extractRealNumber(evaluated);
  const result: CasEvaluateResult = {
    input: latex,
    latex: evaluated.latex,
    json,
    displayText: formatMathJsonForDisplay(json),
    ggbLatex: formatMathJsonForGeoGebra(json),
  };
  if (numeric !== undefined) {
    result.numeric = numeric;
  }
  return result;
}

/**
 * Parses a user-entered CAS function call such as `Solve(x^2 - 2 = 0)`,
 * `Solve(a*t + b = 0, t)`, `Factor(x^2 - 9)`, `Expand((x + 1)^3)`, or
 * `Simplify(\frac{x^2 - 1}{x - 1})` using `@cortex-js/compute-engine`'s real
 * MathJSON AST parser (guarded by the O(n) `mightBeCasCall` pre-filter so
 * ordinary graphing expressions incur zero CAS chunk load).
 */
export async function parseCasCall(input: string): Promise<ParsedCasCall | null> {
  if (!mightBeCasCall(input)) return null;

  const trimmed = input.trim();
  const ce = await getComputeEngine();
  const strictExpr = ce.parse(trimmed, { strict: false });
  const rawExpr = ce.parse(trimmed, { form: "raw" });
  const extracted = extractCasCallFromAst(strictExpr.json, rawExpr.json);
  if (!extracted) return null;

  const boxedArg = ce.box(extracted.argJson);
  const argLatex = boxedArg.latex.trim();
  if (!argLatex) return null;

  const result: ParsedCasCall = {
    op: extracted.op,
    arg: argLatex,
    argJson: boxedArg.json,
  };
  if (extracted.variable !== undefined) {
    result.variable = extracted.variable;
  }
  return result;
}

/**
 * Parses a LaTeX expression via ComputeEngine and formats its MathJSON AST into
 * GeoGebra-compatible LaTeX (zero regex post-processing).
 */
export async function normalizeCasLatexForGeoGebra(latex: string): Promise<string> {
  const trimmed = latex.trim();
  if (!trimmed) return "";
  const ce = await getComputeEngine();
  const parsed = ce.parse(trimmed, { strict: false });
  return formatMathJsonForGeoGebra(parsed.json);
}

/**
 * Parses a LaTeX expression via ComputeEngine and formats its MathJSON AST into
 * a compact, readable string for UI pills (zero regex post-processing).
 */
export async function formatCasLatexForDisplay(latex: string): Promise<string> {
  const trimmed = latex.trim();
  if (!trimmed) return "";
  const ce = await getComputeEngine();
  const parsed = ce.parse(trimmed, { strict: false });
  return formatMathJsonForDisplay(parsed.json);
}
