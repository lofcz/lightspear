import type { MathJsonExpression } from "@cortex-js/compute-engine";
import { stripMathJsonStyleSuffix } from "./mathJsonAst";

const PREC_LOWEST = 0;
const PREC_RELATION = 10;
const PREC_ADD = 20;
const PREC_MUL = 30;
const PREC_NEG = 35;
const PREC_POW = 40;
const PREC_ATOM = 50;

const DISPLAY_CONSTANTS: Record<string, string> = {
  Pi: "π",
  ExponentialE: "e",
  ImaginaryUnit: "i",
  Infinity: "∞",
  PositiveInfinity: "∞",
  NegativeInfinity: "-∞",
  ComplexInfinity: "∞",
  EmptySet: "∅",
  Nothing: "",
  NaN: "NaN",
  Alpha: "α",
  Beta: "β",
  Gamma: "γ",
  Delta: "δ",
  Epsilon: "ε",
  Zeta: "ζ",
  Eta: "η",
  Theta: "θ",
  Lambda: "λ",
  Mu: "μ",
  Nu: "ν",
  Xi: "ξ",
  Rho: "ρ",
  Sigma: "σ",
  Tau: "τ",
  Phi: "φ",
  Chi: "χ",
  Psi: "ψ",
  Omega: "ω",
};

const LATEX_CONSTANTS: Record<string, string> = {
  Pi: "\\pi",
  ExponentialE: "e",
  ImaginaryUnit: "i",
  Infinity: "\\infty",
  PositiveInfinity: "\\infty",
  NegativeInfinity: "-\\infty",
  ComplexInfinity: "\\infty",
  EmptySet: "\\{\\}",
  Nothing: "",
  NaN: "\\mathrm{NaN}",
  Alpha: "\\alpha",
  Beta: "\\beta",
  Gamma: "\\gamma",
  Delta: "\\delta",
  Epsilon: "\\varepsilon",
  Zeta: "\\zeta",
  Eta: "\\eta",
  Theta: "\\theta",
  Lambda: "\\lambda",
  Mu: "\\mu",
  Nu: "\\nu",
  Xi: "\\xi",
  Rho: "\\rho",
  Sigma: "\\sigma",
  Tau: "\\tau",
  Phi: "\\varphi",
  Chi: "\\chi",
  Psi: "\\psi",
  Omega: "\\omega",
};

const DISPLAY_FUNCTIONS: Record<string, string> = {
  Sin: "sin",
  Cos: "cos",
  Tan: "tan",
  Cot: "cot",
  Sec: "sec",
  Csc: "csc",
  Arcsin: "arcsin",
  Arccos: "arccos",
  Arctan: "arctan",
  Arccot: "arccot",
  Arcsec: "arcsec",
  Arccsc: "arccsc",
  Sinh: "sinh",
  Cosh: "cosh",
  Tanh: "tanh",
  Coth: "coth",
  Sech: "sech",
  Csch: "csch",
  Arsinh: "arsinh",
  Arcosh: "arcosh",
  Artanh: "artanh",
  Ln: "ln",
  Log: "log",
  Lb: "log2",
  Lg: "log10",
  Exp: "exp",
  Sign: "sgn",
  Min: "min",
  Max: "max",
  GCD: "gcd",
  LCM: "lcm",
};

const LATEX_FUNCTIONS: Record<string, string> = {
  Sin: "\\sin",
  Cos: "\\cos",
  Tan: "\\tan",
  Cot: "\\cot",
  Sec: "\\sec",
  Csc: "\\csc",
  Arcsin: "\\arcsin",
  Arccos: "\\arccos",
  Arctan: "\\arctan",
  Sinh: "\\sinh",
  Cosh: "\\cosh",
  Tanh: "\\tanh",
  Coth: "\\coth",
  Ln: "\\ln",
  Log: "\\log",
  Exp: "\\exp",
  Min: "\\min",
  Max: "\\max",
  GCD: "\\gcd",
};

const DISPLAY_RELATIONS: Record<string, string> = {
  Equal: "=",
  NotEqual: "≠",
  Less: "<",
  LessEqual: "≤",
  Greater: ">",
  GreaterEqual: "≥",
};

const LATEX_RELATIONS: Record<string, string> = {
  Equal: "=",
  NotEqual: "\\neq",
  Less: "<",
  LessEqual: "\\le",
  Greater: ">",
  GreaterEqual: "\\ge",
};

interface NumberInfo {
  negative: boolean;
  magnitude: string;
  numericValue?: number;
}

function isNumberObject(node: MathJsonExpression): node is { num: string } {
  return (
    typeof node === "object" &&
    node !== null &&
    !Array.isArray(node) &&
    "num" in node &&
    typeof (node as { num?: unknown }).num === "string"
  );
}

function extractNumberInfo(node: MathJsonExpression): NumberInfo | null {
  if (typeof node === "number") {
    if (Number.isNaN(node)) {
      return { negative: false, magnitude: "NaN" };
    }
    if (!Number.isFinite(node)) {
      return { negative: node < 0, magnitude: "Infinity", numericValue: node };
    }
    const clean = Object.is(node, -0) ? 0 : node;
    const negative = clean < 0;
    const absVal = Math.abs(clean);
    return {
      negative,
      magnitude: String(absVal),
      numericValue: clean,
    };
  }

  if (isNumberObject(node)) {
    const raw = node.num.trim();
    if (raw === "NaN") return { negative: false, magnitude: "NaN" };
    if (raw === "Infinity" || raw === "+Infinity") {
      return { negative: false, magnitude: "Infinity", numericValue: Infinity };
    }
    if (raw === "-Infinity") {
      return { negative: true, magnitude: "Infinity", numericValue: -Infinity };
    }
    let negative = false;
    let body = raw;
    if (body.startsWith("-")) {
      negative = true;
      body = body.slice(1);
    } else if (body.startsWith("+")) {
      body = body.slice(1);
    }
    const parsed = Number(raw);
    return {
      negative,
      magnitude: body,
      numericValue: Number.isFinite(parsed) ? parsed : undefined,
    };
  }

  return null;
}

function makeUnsignedNumberNode(info: NumberInfo): MathJsonExpression {
  if (info.magnitude === "Infinity") return "PositiveInfinity";
  if (info.magnitude === "NaN") return "NaN";
  if (
    info.numericValue !== undefined &&
    Number.isFinite(info.numericValue) &&
    String(Math.abs(info.numericValue)) === info.magnitude
  ) {
    return Math.abs(info.numericValue);
  }
  return { num: info.magnitude };
}

function isExactOne(node: MathJsonExpression): boolean {
  const info = extractNumberInfo(node);
  return info !== null && !info.negative && info.magnitude === "1";
}

function isExactMinusOne(node: MathJsonExpression): boolean {
  const info = extractNumberInfo(node);
  return info !== null && info.negative && info.magnitude === "1";
}

function isExactZero(node: MathJsonExpression): boolean {
  const info = extractNumberInfo(node);
  return info !== null && (info.magnitude === "0" || info.numericValue === 0);
}

interface SignedSplit {
  negative: boolean;
  unsigned: MathJsonExpression;
}

function splitSignedTerm(node: MathJsonExpression): SignedSplit {
  const numInfo = extractNumberInfo(node);
  if (numInfo && numInfo.negative) {
    return { negative: true, unsigned: makeUnsignedNumberNode(numInfo) };
  }

  if (node === "NegativeInfinity") {
    return { negative: true, unsigned: "PositiveInfinity" };
  }

  if (!Array.isArray(node) || node.length < 2) {
    return { negative: false, unsigned: node };
  }

  const head = node[0];

  if (head === "Negate" && node.length === 2) {
    const inner = splitSignedTerm(node[1]);
    return { negative: !inner.negative, unsigned: inner.unsigned };
  }

  if (head === "Rational" && node.length === 3) {
    const p = extractNumberInfo(node[1]);
    const q = extractNumberInfo(node[2]);
    if (p && q) {
      const negative = p.negative !== q.negative;
      if (negative) {
        return {
          negative: true,
          unsigned: ["Rational", makeUnsignedNumberNode(p), makeUnsignedNumberNode(q)],
        };
      }
    }
    return { negative: false, unsigned: node };
  }

  if (head === "Multiply" && node.length >= 2) {
    const first = node[1];
    if (isExactMinusOne(first)) {
      const rest = node.slice(2);
      if (rest.length === 0) return { negative: true, unsigned: 1 };
      const unsigned = rest.length === 1 ? rest[0] : (["Multiply", ...rest] as MathJsonExpression);
      return { negative: true, unsigned };
    }
    const firstSplit = splitSignedTerm(first);
    if (firstSplit.negative) {
      return {
        negative: true,
        unsigned: ["Multiply", firstSplit.unsigned, ...node.slice(2)] as MathJsonExpression,
      };
    }
    return { negative: false, unsigned: node };
  }

  if (head === "Divide" && node.length === 3) {
    const numSplit = splitSignedTerm(node[1]);
    if (numSplit.negative) {
      return {
        negative: true,
        unsigned: ["Divide", numSplit.unsigned, node[2]],
      };
    }
    return { negative: false, unsigned: node };
  }

  if (head === "Complex" && node.length === 3 && isExactZero(node[1])) {
    const imSplit = splitSignedTerm(node[2]);
    if (imSplit.negative) {
      return {
        negative: true,
        unsigned: ["Complex", 0, imSplit.unsigned],
      };
    }
  }

  return { negative: false, unsigned: node };
}

function isSimpleAtomForRoot(node: MathJsonExpression): boolean {
  if (typeof node === "number") return node >= 0;
  if (isNumberObject(node)) return !node.num.trim().startsWith("-");
  if (typeof node === "string") return node !== "NegativeInfinity";
  return false;
}

function isSimplePositiveExp(node: MathJsonExpression): boolean {
  if (typeof node === "number") return node >= 0 && Number.isInteger(node);
  if (typeof node === "string") return node !== "NegativeInfinity";
  return false;
}

function isAsciiLetterCode(c: number): boolean {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
}

function isAsciiDigitCode(c: number): boolean {
  return c >= 48 && c <= 57;
}

function isWordLikeChar(ch: string): boolean {
  if (!ch) return false;
  const c = ch.charCodeAt(0);
  return isAsciiLetterCode(c) || isAsciiDigitCode(c) || c === 95;
}

/**
 * Decides whether two consecutive factors in a display product can be
 * juxtaposed implicitly (e.g. `2x`, `3√2`, `(x - 3)(x + 3)`, `2(x - 2)`) or
 * require an explicit middle dot `·` (e.g. `2·3`, `a·b`, `√2·x`).
 */
function needsDisplayMultiplyDot(prevText: string, nextText: string, prevNode: MathJsonExpression): boolean {
  if (!prevText || !nextText) return false;
  const prevLast = prevText[prevText.length - 1];
  const nextFirst = nextText[0];
  const prevLastCode = prevLast.charCodeAt(0);
  const nextFirstCode = nextFirst.charCodeAt(0);

  // Anything followed by a digit (e.g. `2` * `3`, `x` * `2`, `(x+1)` * `2`) needs a dot
  if (isAsciiDigitCode(nextFirstCode)) return true;

  // `√2` followed by `x` or `i` would visually blur into `√(2x)` -> insert dot (`√2·x`)
  if (Array.isArray(prevNode) && (prevNode[0] === "Sqrt" || prevNode[0] === "Root")) {
    if (nextFirst !== "(" && nextFirst !== "√" && nextFirst !== "∛" && nextFirst !== "∜") {
      return true;
    }
  }

  // Two adjacent parentheses `(x - 3)(x + 3)` or number followed by `(` (`2(x - 2)`) -> implicit
  if (nextFirst === "(") return false;

  // Number followed by symbol / `√` / `π` / function (`2x`, `3√2`, `2π`, `2sin(x)`) -> implicit
  if (isAsciiDigitCode(prevLastCode) && !isAsciiDigitCode(nextFirstCode)) {
    return false;
  }

  // `)` followed by letter / `√` / `π` (`(a + b)x`, `(a + b)√2`) -> implicit
  if (prevLast === ")" && !isAsciiDigitCode(nextFirstCode)) {
    return false;
  }

  // Letter followed by letter (`a` * `b`, `x` * `sin(x)`) -> dot avoids fusing into `ab`
  if (isWordLikeChar(prevLast) && isWordLikeChar(nextFirst)) {
    return true;
  }

  return false;
}

interface DisplayRendered {
  text: string;
  prec: number;
}

function wrapDisplay(rendered: DisplayRendered, minPrec: number, strictEqual = false): string {
  const needsParens = strictEqual ? rendered.prec <= minPrec : rendered.prec < minPrec;
  return needsParens ? `(${rendered.text})` : rendered.text;
}

function formatSymbolForDisplay(sym: string): string {
  if (sym.length >= 2 && sym.startsWith("'") && sym.endsWith("'")) {
    return sym.slice(1, -1);
  }
  if (Object.prototype.hasOwnProperty.call(DISPLAY_CONSTANTS, sym)) {
    return DISPLAY_CONSTANTS[sym];
  }
  const stripped = stripMathJsonStyleSuffix(sym);
  if (Object.prototype.hasOwnProperty.call(DISPLAY_CONSTANTS, stripped)) {
    return DISPLAY_CONSTANTS[stripped];
  }
  return stripped;
}

function renderDisplayNumber(info: NumberInfo): DisplayRendered {
  if (info.magnitude === "Infinity") {
    return info.negative
      ? { text: "-∞", prec: PREC_NEG }
      : { text: "∞", prec: PREC_ATOM };
  }
  if (info.magnitude === "NaN") {
    return { text: "NaN", prec: PREC_ATOM };
  }
  if (info.negative) {
    return { text: `-${info.magnitude}`, prec: PREC_NEG };
  }
  return { text: info.magnitude, prec: PREC_ATOM };
}

function renderDisplayProductFactors(factors: MathJsonExpression[]): DisplayRendered {
  if (factors.length === 0) return { text: "1", prec: PREC_ATOM };
  if (factors.length === 1) return renderDisplayNode(factors[0]);

  let out = "";
  let prevText = "";
  let prevNode: MathJsonExpression = factors[0];

  for (let i = 0; i < factors.length; i++) {
    const f = factors[i];
    const rendered = renderDisplayNode(f);
    // Parenthesize Add/Subtract/Relation/Negate inside a product
    const text =
      rendered.prec < PREC_MUL || (i > 0 && rendered.text.startsWith("-"))
        ? `(${rendered.text})`
        : rendered.text;

    if (i === 0) {
      out = text;
    } else {
      const sep = needsDisplayMultiplyDot(prevText, text, prevNode) ? "·" : "";
      out += sep + text;
    }
    prevText = text;
    prevNode = f;
  }

  return { text: out, prec: PREC_MUL };
}

function renderDisplayComplex(reNode: MathJsonExpression, imNode: MathJsonExpression): DisplayRendered {
  const reZero = isExactZero(reNode);
  const imZero = isExactZero(imNode);
  if (reZero && imZero) return { text: "0", prec: PREC_ATOM };
  if (imZero) return renderDisplayNode(reNode);

  const imSplit = splitSignedTerm(imNode);
  let imMagText: string;
  if (isExactOne(imSplit.unsigned)) {
    imMagText = "i";
  } else {
    const imR = renderDisplayNode(imSplit.unsigned);
    const wrapped = imR.prec < PREC_MUL ? `(${imR.text})` : imR.text;
    const dot = needsDisplayMultiplyDot(wrapped, "i", imSplit.unsigned) ? "·" : "";
    imMagText = `${wrapped}${dot}i`;
  }

  if (reZero) {
    return imSplit.negative
      ? { text: `-${imMagText}`, prec: PREC_NEG }
      : { text: imMagText, prec: PREC_MUL };
  }

  const reR = renderDisplayNode(reNode);
  const sign = imSplit.negative ? " - " : " + ";
  return { text: `${reR.text}${sign}${imMagText}`, prec: PREC_ADD };
}

function renderDisplayNode(node: MathJsonExpression): DisplayRendered {
  const numInfo = extractNumberInfo(node);
  if (numInfo !== null) {
    return renderDisplayNumber(numInfo);
  }

  if (typeof node === "string") {
    const text = formatSymbolForDisplay(node);
    return { text, prec: text.startsWith("-") ? PREC_NEG : PREC_ATOM };
  }

  if (!Array.isArray(node) || node.length === 0) {
    return { text: "", prec: PREC_ATOM };
  }

  const [head, ...args] = node;
  if (typeof head !== "string") {
    return { text: String(node), prec: PREC_ATOM };
  }

  if (head === "Delimiter" || head === "Hold") {
    return args.length >= 1 ? renderDisplayNode(args[0]) : { text: "", prec: PREC_ATOM };
  }

  if (head === "Error") {
    return { text: "Error", prec: PREC_ATOM };
  }

  if (head === "Negate" && args.length === 1) {
    const split = splitSignedTerm(args[0]);
    if (split.negative) {
      return renderDisplayNode(split.unsigned);
    }
    const inner = renderDisplayNode(args[0]);
    const text = wrapDisplay(inner, PREC_MUL);
    return { text: `-${text}`, prec: PREC_NEG };
  }

  if (head === "Rational" && args.length === 2) {
    const p = extractNumberInfo(args[0]);
    const q = extractNumberInfo(args[1]);
    if (p && q) {
      const negative = p.negative !== q.negative;
      if (q.magnitude === "1") {
        return renderDisplayNumber({
          negative,
          magnitude: p.magnitude,
          numericValue: p.numericValue !== undefined ? (negative ? -Math.abs(p.numericValue) : Math.abs(p.numericValue)) : undefined,
        });
      }
      return {
        text: `${negative ? "-" : ""}${p.magnitude}/${q.magnitude}`,
        prec: PREC_MUL,
      };
    }
    return renderDisplayNode(["Divide", args[0], args[1]]);
  }

  if (head === "Complex" && args.length === 2) {
    return renderDisplayComplex(args[0], args[1]);
  }

  if (head === "Add") {
    if (args.length === 0) return { text: "0", prec: PREC_ATOM };
    if (args.length === 1) return renderDisplayNode(args[0]);

    let out = "";
    for (let i = 0; i < args.length; i++) {
      const term = args[i];
      if (i === 0) {
        const rendered = renderDisplayNode(term);
        out = wrapDisplay(rendered, PREC_ADD);
      } else {
        const split = splitSignedTerm(term);
        const rendered = renderDisplayNode(split.unsigned);
        const part = wrapDisplay(rendered, PREC_ADD, split.negative);
        out += split.negative ? ` - ${part}` : ` + ${part}`;
      }
    }
    return { text: out, prec: PREC_ADD };
  }

  if (head === "Subtract" && args.length === 2) {
    const left = renderDisplayNode(args[0]);
    const splitRight = splitSignedTerm(args[1]);
    const right = renderDisplayNode(splitRight.unsigned);
    const leftText = wrapDisplay(left, PREC_ADD);
    const rightText = wrapDisplay(right, PREC_ADD, !splitRight.negative);
    return {
      text: `${leftText}${splitRight.negative ? " + " : " - "}${rightText}`,
      prec: PREC_ADD,
    };
  }

  if (head === "Multiply" || head === "InvisibleOperator") {
    if (args.length === 0) return { text: "1", prec: PREC_ATOM };
    if (args.length === 1) return renderDisplayNode(args[0]);

    // Extract overall sign and optional rational coefficient p/q so
    // `["Multiply", ["Rational", 1, 2], "Pi"]` formats as `π/2` and `["Multiply", ["Rational", 5, 6], "Pi"]` as `5π/6`.
    let negative = false;
    let ratDen: MathJsonExpression | null = null;
    const positiveFactors: MathJsonExpression[] = [];

    for (const arg of args) {
      if (isExactOne(arg)) continue;
      if (isExactMinusOne(arg)) {
        negative = !negative;
        continue;
      }
      if (
        ratDen === null &&
        Array.isArray(arg) &&
        arg[0] === "Rational" &&
        arg.length === 3
      ) {
        const p = extractNumberInfo(arg[1]);
        const q = extractNumberInfo(arg[2]);
        if (p && q && q.magnitude !== "1") {
          if (p.negative !== q.negative) negative = !negative;
          if (p.magnitude !== "1") {
            positiveFactors.push(makeUnsignedNumberNode(p));
          }
          ratDen = makeUnsignedNumberNode(q);
          continue;
        }
      }

      const split = splitSignedTerm(arg);
      if (split.negative) {
        negative = !negative;
      }
      if (!isExactOne(split.unsigned)) {
        positiveFactors.push(split.unsigned);
      }
    }

    if (ratDen !== null) {
      const numRendered = renderDisplayProductFactors(positiveFactors);
      const denRendered = renderDisplayNode(ratDen);
      const numText = wrapDisplay(numRendered, PREC_MUL);
      const denText = wrapDisplay(denRendered, PREC_MUL, true);
      return {
        text: `${negative ? "-" : ""}${numText}/${denText}`,
        prec: PREC_MUL,
      };
    }

    const prod = renderDisplayProductFactors(positiveFactors);
    if (negative) {
      const text = wrapDisplay(prod, PREC_MUL);
      return { text: `-${text}`, prec: PREC_NEG };
    }
    return prod;
  }

  if (head === "Divide" && args.length === 2) {
    const numSplit = splitSignedTerm(args[0]);
    const denSplit = splitSignedTerm(args[1]);
    const negative = numSplit.negative !== denSplit.negative;

    const numR = renderDisplayNode(numSplit.unsigned);
    const denR = renderDisplayNode(denSplit.unsigned);
    const numText = wrapDisplay(numR, PREC_MUL);
    const denText = wrapDisplay(denR, PREC_MUL, true);
    return {
      text: `${negative ? "-" : ""}${numText}/${denText}`,
      prec: PREC_MUL,
    };
  }

  if (head === "Power" && args.length === 2) {
    const [base, exp] = args;
    const baseR = renderDisplayNode(base);
    const expR = renderDisplayNode(exp);
    const baseText =
      baseR.prec < PREC_ATOM || baseR.text.startsWith("-")
        ? `(${baseR.text})`
        : baseR.text;
    const expText = isSimplePositiveExp(exp) ? expR.text : `(${expR.text})`;
    return { text: `${baseText}^${expText}`, prec: PREC_POW };
  }

  if (head === "Sqrt" && args.length === 1) {
    const inner = renderDisplayNode(args[0]);
    const text = isSimpleAtomForRoot(args[0]) ? `√${inner.text}` : `√(${inner.text})`;
    return { text, prec: PREC_ATOM };
  }

  if (head === "Root" && args.length === 2) {
    const [radicand, index] = args;
    const idxInfo = extractNumberInfo(index);
    const radR = renderDisplayNode(radicand);
    const simple = isSimpleAtomForRoot(radicand);
    if (idxInfo && !idxInfo.negative) {
      if (idxInfo.magnitude === "2") {
        return { text: simple ? `√${radR.text}` : `√(${radR.text})`, prec: PREC_ATOM };
      }
      if (idxInfo.magnitude === "3") {
        return { text: simple ? `∛${radR.text}` : `∛(${radR.text})`, prec: PREC_ATOM };
      }
      if (idxInfo.magnitude === "4") {
        return { text: simple ? `∜${radR.text}` : `∜(${radR.text})`, prec: PREC_ATOM };
      }
    }
    const idxR = renderDisplayNode(index);
    const baseText = simple ? radR.text : `(${radR.text})`;
    return { text: `${baseText}^(1/${wrapDisplay(idxR, PREC_MUL, true)})`, prec: PREC_POW };
  }

  if (head === "Abs" && args.length === 1) {
    return { text: `|${renderDisplayNode(args[0]).text}|`, prec: PREC_ATOM };
  }

  if (head === "Floor" && args.length === 1) {
    return { text: `⌊${renderDisplayNode(args[0]).text}⌋`, prec: PREC_ATOM };
  }

  if (head === "Ceil" && args.length === 1) {
    return { text: `⌈${renderDisplayNode(args[0]).text}⌉`, prec: PREC_ATOM };
  }

  if (head === "Factorial" && args.length === 1) {
    const inner = renderDisplayNode(args[0]);
    const text = inner.prec < PREC_ATOM ? `(${inner.text})!` : `${inner.text}!`;
    return { text, prec: PREC_ATOM };
  }

  if (Object.prototype.hasOwnProperty.call(DISPLAY_RELATIONS, head) && args.length >= 2) {
    const op = DISPLAY_RELATIONS[head];
    const parts = args.map((a) => wrapDisplay(renderDisplayNode(a), PREC_RELATION, true));
    return { text: parts.join(` ${op} `), prec: PREC_RELATION };
  }

  if (head === "Set") {
    const items = args.map((a) => renderDisplayNode(a).text);
    return { text: `{${items.join(", ")}}`, prec: PREC_ATOM };
  }

  if (head === "List") {
    const items = args.map((a) => renderDisplayNode(a).text);
    return { text: `[${items.join(", ")}]`, prec: PREC_ATOM };
  }

  if (head === "Tuple" || head === "Pair" || head === "Triple") {
    const items = args.map((a) => renderDisplayNode(a).text);
    return { text: `(${items.join(", ")})`, prec: PREC_ATOM };
  }

  if (head === "Sequence") {
    const items = args.map((a) => renderDisplayNode(a).text);
    return { text: items.join(", "), prec: PREC_LOWEST };
  }

  // Known elementary math functions & generic user functions (`f(x)`, `sin(x)`, etc.)
  const fnName = Object.prototype.hasOwnProperty.call(DISPLAY_FUNCTIONS, head)
    ? DISPLAY_FUNCTIONS[head]
    : stripMathJsonStyleSuffix(head);
  const renderedArgs = args.map((a) => renderDisplayNode(a).text);
  return { text: `${fnName}(${renderedArgs.join(", ")})`, prec: PREC_ATOM };
}

/**
 * Pure recursive MathJSON AST pretty-printer for UI pills and readable math
 * display (e.g. `{-√2, √2}`, `(x - 3)(x + 3)`, `π/2`, `-1/2`).
 * Zero regexes, guaranteed linear in AST node count.
 */
export function formatMathJsonForDisplay(json: MathJsonExpression): string {
  return renderDisplayNode(json).text;
}

// ---------------------------------------------------------------------------
// GeoGebra LaTeX serializer (pure MathJSON AST -> GeoGebra-compatible LaTeX)
// ---------------------------------------------------------------------------

interface LatexRendered {
  text: string;
  prec: number;
}

function wrapLatex(rendered: LatexRendered, minPrec: number, strictEqual = false): string {
  const needsParens = strictEqual ? rendered.prec <= minPrec : rendered.prec < minPrec;
  return needsParens ? `\\left(${rendered.text}\\right)` : rendered.text;
}

function formatSymbolForLatex(sym: string): string {
  if (sym.length >= 2 && sym.startsWith("'") && sym.endsWith("'")) {
    return `\\text{${sym.slice(1, -1)}}`;
  }
  if (Object.prototype.hasOwnProperty.call(LATEX_CONSTANTS, sym)) {
    return LATEX_CONSTANTS[sym];
  }
  const stripped = stripMathJsonStyleSuffix(sym);
  if (Object.prototype.hasOwnProperty.call(LATEX_CONSTANTS, stripped)) {
    return LATEX_CONSTANTS[stripped];
  }
  return stripped;
}

function renderLatexNumber(info: NumberInfo): LatexRendered {
  if (info.magnitude === "Infinity") {
    return info.negative
      ? { text: "-\\infty", prec: PREC_NEG }
      : { text: "\\infty", prec: PREC_ATOM };
  }
  if (info.magnitude === "NaN") {
    return { text: "\\mathrm{NaN}", prec: PREC_ATOM };
  }
  // Convert JS scientific notation like `1.5e-7` to `1.5 \cdot 10^{-7}` for GeoGebra LaTeX
  const eIdx = info.magnitude.indexOf("e");
  const EIdx = eIdx === -1 ? info.magnitude.indexOf("E") : eIdx;
  let magLatex = info.magnitude;
  let prec = PREC_ATOM;
  if (EIdx > 0) {
    const mantissa = info.magnitude.slice(0, EIdx);
    let exp = info.magnitude.slice(EIdx + 1);
    if (exp.startsWith("+")) exp = exp.slice(1);
    magLatex = `${mantissa} \\cdot 10^{${exp}}`;
    prec = PREC_MUL;
  }
  if (info.negative) {
    return { text: `-${magLatex}`, prec: PREC_NEG };
  }
  return { text: magLatex, prec };
}

function needsLatexCdot(prevText: string, nextText: string, prevNode: MathJsonExpression): boolean {
  if (!prevText || !nextText) return false;
  const prevLast = prevText[prevText.length - 1];
  const nextFirst = nextText[0];
  const prevLastCode = prevLast.charCodeAt(0);
  const nextFirstCode = nextFirst.charCodeAt(0);

  if (isAsciiDigitCode(nextFirstCode)) return true;
  if (Array.isArray(prevNode) && (prevNode[0] === "Sqrt" || prevNode[0] === "Root")) {
    return !nextText.startsWith("\\left(");
  }
  if (nextText.startsWith("\\left(")) return false;
  if (isAsciiDigitCode(prevLastCode) && !isAsciiDigitCode(nextFirstCode)) return false;
  if (prevText.endsWith("\\right)") && !isAsciiDigitCode(nextFirstCode)) return false;
  if (isWordLikeChar(prevLast) && isWordLikeChar(nextFirst)) return true;
  if (prevText.endsWith("\\pi") && isAsciiLetterCode(nextFirstCode)) return true;
  return false;
}

function renderLatexProductFactors(factors: MathJsonExpression[]): LatexRendered {
  if (factors.length === 0) return { text: "1", prec: PREC_ATOM };
  if (factors.length === 1) return renderLatexNode(factors[0]);

  let out = "";
  let prevText = "";
  let prevNode: MathJsonExpression = factors[0];

  for (let i = 0; i < factors.length; i++) {
    const f = factors[i];
    const rendered = renderLatexNode(f);
    const text =
      rendered.prec < PREC_MUL || (i > 0 && rendered.text.startsWith("-"))
        ? `\\left(${rendered.text}\\right)`
        : rendered.text;

    if (i === 0) {
      out = text;
    } else {
      const sep = needsLatexCdot(prevText, text, prevNode) ? " \\cdot " : "";
      out += sep + text;
    }
    prevText = text;
    prevNode = f;
  }

  return { text: out, prec: PREC_MUL };
}

function renderLatexComplex(reNode: MathJsonExpression, imNode: MathJsonExpression): LatexRendered {
  const reZero = isExactZero(reNode);
  const imZero = isExactZero(imNode);
  if (reZero && imZero) return { text: "0", prec: PREC_ATOM };
  if (imZero) return renderLatexNode(reNode);

  const imSplit = splitSignedTerm(imNode);
  let imMagLatex: string;
  if (isExactOne(imSplit.unsigned)) {
    imMagLatex = "i";
  } else {
    const imR = renderLatexNode(imSplit.unsigned);
    const wrapped = imR.prec < PREC_MUL ? `\\left(${imR.text}\\right)` : imR.text;
    const sep = needsLatexCdot(wrapped, "i", imSplit.unsigned) ? " \\cdot " : "";
    imMagLatex = `${wrapped}${sep}i`;
  }

  if (reZero) {
    return imSplit.negative
      ? { text: `-${imMagLatex}`, prec: PREC_NEG }
      : { text: imMagLatex, prec: PREC_MUL };
  }

  const reR = renderLatexNode(reNode);
  const sign = imSplit.negative ? " - " : " + ";
  return { text: `${reR.text}${sign}${imMagLatex}`, prec: PREC_ADD };
}

function renderLatexNode(node: MathJsonExpression): LatexRendered {
  const numInfo = extractNumberInfo(node);
  if (numInfo !== null) {
    return renderLatexNumber(numInfo);
  }

  if (typeof node === "string") {
    const text = formatSymbolForLatex(node);
    return { text, prec: text.startsWith("-") ? PREC_NEG : PREC_ATOM };
  }

  if (!Array.isArray(node) || node.length === 0) {
    return { text: "", prec: PREC_ATOM };
  }

  const [head, ...args] = node;
  if (typeof head !== "string") {
    return { text: String(node), prec: PREC_ATOM };
  }

  if (head === "Delimiter" || head === "Hold") {
    return args.length >= 1 ? renderLatexNode(args[0]) : { text: "", prec: PREC_ATOM };
  }

  if (head === "Error") {
    return { text: "", prec: PREC_ATOM };
  }

  if (head === "Negate" && args.length === 1) {
    const split = splitSignedTerm(args[0]);
    if (split.negative) {
      return renderLatexNode(split.unsigned);
    }
    const inner = renderLatexNode(args[0]);
    const text = wrapLatex(inner, PREC_MUL);
    return { text: `-${text}`, prec: PREC_NEG };
  }

  if (head === "Rational" && args.length === 2) {
    const p = extractNumberInfo(args[0]);
    const q = extractNumberInfo(args[1]);
    if (p && q) {
      const negative = p.negative !== q.negative;
      if (q.magnitude === "1") {
        return renderLatexNumber({
          negative,
          magnitude: p.magnitude,
          numericValue: p.numericValue !== undefined ? (negative ? -Math.abs(p.numericValue) : Math.abs(p.numericValue)) : undefined,
        });
      }
      return {
        text: `${negative ? "-" : ""}\\frac{${p.magnitude}}{${q.magnitude}}`,
        prec: PREC_MUL,
      };
    }
    return renderLatexNode(["Divide", args[0], args[1]]);
  }

  if (head === "Complex" && args.length === 2) {
    return renderLatexComplex(args[0], args[1]);
  }

  if (head === "Add") {
    if (args.length === 0) return { text: "0", prec: PREC_ATOM };
    if (args.length === 1) return renderLatexNode(args[0]);

    let out = "";
    for (let i = 0; i < args.length; i++) {
      const term = args[i];
      if (i === 0) {
        out = wrapLatex(renderLatexNode(term), PREC_ADD);
      } else {
        const split = splitSignedTerm(term);
        const rendered = renderLatexNode(split.unsigned);
        const part = wrapLatex(rendered, PREC_ADD, split.negative);
        out += split.negative ? ` - ${part}` : ` + ${part}`;
      }
    }
    return { text: out, prec: PREC_ADD };
  }

  if (head === "Subtract" && args.length === 2) {
    const left = renderLatexNode(args[0]);
    const splitRight = splitSignedTerm(args[1]);
    const right = renderLatexNode(splitRight.unsigned);
    const leftText = wrapLatex(left, PREC_ADD);
    const rightText = wrapLatex(right, PREC_ADD, !splitRight.negative);
    return {
      text: `${leftText}${splitRight.negative ? " + " : " - "}${rightText}`,
      prec: PREC_ADD,
    };
  }

  if (head === "Multiply" || head === "InvisibleOperator") {
    if (args.length === 0) return { text: "1", prec: PREC_ATOM };
    if (args.length === 1) return renderLatexNode(args[0]);

    let negative = false;
    let ratDen: MathJsonExpression | null = null;
    const positiveFactors: MathJsonExpression[] = [];

    for (const arg of args) {
      if (isExactOne(arg)) continue;
      if (isExactMinusOne(arg)) {
        negative = !negative;
        continue;
      }
      if (
        ratDen === null &&
        Array.isArray(arg) &&
        arg[0] === "Rational" &&
        arg.length === 3
      ) {
        const p = extractNumberInfo(arg[1]);
        const q = extractNumberInfo(arg[2]);
        if (p && q && q.magnitude !== "1") {
          if (p.negative !== q.negative) negative = !negative;
          if (p.magnitude !== "1") {
            positiveFactors.push(makeUnsignedNumberNode(p));
          }
          ratDen = makeUnsignedNumberNode(q);
          continue;
        }
      }

      const split = splitSignedTerm(arg);
      if (split.negative) {
        negative = !negative;
      }
      if (!isExactOne(split.unsigned)) {
        positiveFactors.push(split.unsigned);
      }
    }

    if (ratDen !== null) {
      const numR = renderLatexProductFactors(positiveFactors);
      const denR = renderLatexNode(ratDen);
      return {
        text: `${negative ? "-" : ""}\\frac{${numR.text}}{${denR.text}}`,
        prec: PREC_MUL,
      };
    }

    const prod = renderLatexProductFactors(positiveFactors);
    if (negative) {
      return { text: `-${wrapLatex(prod, PREC_MUL)}`, prec: PREC_NEG };
    }
    return prod;
  }

  if (head === "Divide" && args.length === 2) {
    const numSplit = splitSignedTerm(args[0]);
    const denSplit = splitSignedTerm(args[1]);
    const negative = numSplit.negative !== denSplit.negative;

    const numR = renderLatexNode(numSplit.unsigned);
    const denR = renderLatexNode(denSplit.unsigned);
    return {
      text: `${negative ? "-" : ""}\\frac{${numR.text}}{${denR.text}}`,
      prec: PREC_MUL,
    };
  }

  if (head === "Power" && args.length === 2) {
    const [base, exp] = args;
    const baseR = renderLatexNode(base);
    const expR = renderLatexNode(exp);
    const baseText =
      baseR.prec < PREC_ATOM || baseR.text.startsWith("-")
        ? `\\left(${baseR.text}\\right)`
        : baseR.text;
    return { text: `${baseText}^{${expR.text}}`, prec: PREC_POW };
  }

  if (head === "Sqrt" && args.length === 1) {
    return { text: `\\sqrt{${renderLatexNode(args[0]).text}}`, prec: PREC_ATOM };
  }

  if (head === "Root" && args.length === 2) {
    const radR = renderLatexNode(args[0]);
    const idxR = renderLatexNode(args[1]);
    return { text: `\\sqrt[${idxR.text}]{${radR.text}}`, prec: PREC_ATOM };
  }

  if (head === "Abs" && args.length === 1) {
    return { text: `\\left|${renderLatexNode(args[0]).text}\\right|`, prec: PREC_ATOM };
  }

  if (head === "Floor" && args.length === 1) {
    return { text: `\\lfloor ${renderLatexNode(args[0]).text} \\rfloor`, prec: PREC_ATOM };
  }

  if (head === "Ceil" && args.length === 1) {
    return { text: `\\lceil ${renderLatexNode(args[0]).text} \\rceil`, prec: PREC_ATOM };
  }

  if (head === "Factorial" && args.length === 1) {
    const inner = renderLatexNode(args[0]);
    const text = inner.prec < PREC_ATOM ? `\\left(${inner.text}\\right)!` : `${inner.text}!`;
    return { text, prec: PREC_ATOM };
  }

  if (Object.prototype.hasOwnProperty.call(LATEX_RELATIONS, head) && args.length >= 2) {
    const op = LATEX_RELATIONS[head];
    const parts = args.map((a) => wrapLatex(renderLatexNode(a), PREC_RELATION, true));
    return { text: parts.join(` ${op} `), prec: PREC_RELATION };
  }

  if (head === "Set" || head === "List") {
    const items = args.map((a) => renderLatexNode(a).text);
    return { text: `\\{${items.join(", ")}\\}`, prec: PREC_ATOM };
  }

  if (head === "Tuple" || head === "Pair" || head === "Triple") {
    const items = args.map((a) => renderLatexNode(a).text);
    return { text: `\\left(${items.join(", ")}\\right)`, prec: PREC_ATOM };
  }

  if (head === "Sequence") {
    const items = args.map((a) => renderLatexNode(a).text);
    return { text: items.join(", "), prec: PREC_LOWEST };
  }

  if (Object.prototype.hasOwnProperty.call(LATEX_FUNCTIONS, head)) {
    const fnLatex = LATEX_FUNCTIONS[head];
    const renderedArgs = args.map((a) => renderLatexNode(a).text);
    return { text: `${fnLatex}\\left(${renderedArgs.join(", ")}\\right)`, prec: PREC_ATOM };
  }

  const fnName = stripMathJsonStyleSuffix(head);
  const renderedArgs = args.map((a) => renderLatexNode(a).text);
  return { text: `${fnName}\\left(${renderedArgs.join(", ")}\\right)`, prec: PREC_ATOM };
}

/**
 * Pure recursive MathJSON AST -> GeoGebra-compatible LaTeX serializer.
 * Emits standard GeoGebra symbols (`e`, `i`, `\cdot `, `\pi`, `\frac`, `\sqrt`)
 * with clean decimal numbers (no `\,` grouping) and zero regex post-processing.
 */
export function formatMathJsonForGeoGebra(json: MathJsonExpression): string {
  return renderLatexNode(json).text;
}
