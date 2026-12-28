import { round2 } from "@/lib/utils";

export type MathEvalResult =
  | { ok: true; value: number; isExpression: boolean }
  | { ok: false; error: string };

type Token =
  | { kind: "number"; value: number }
  | { kind: "op"; value: "+" | "-" | "*" | "/" }
  | { kind: "paren"; value: "(" | ")" };

function normalizeExpression(raw: string): string {
  return raw
    .replace(/^\s*(?:L\.|\$|HNL|USD)\s*/i, "")
    .replace(/,/g, "")
    .replace(/[×xX]/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–—]/g, "-")
    .replace(/\s+/g, "");
}

export function hasMathOperator(input: string): boolean {
  const clean = normalizeExpression(input);
  if (!clean) return false;
  // Detect binary operator (ignore a single leading +/- sign on a plain number)
  const withoutLeadingSign = clean.replace(/^[+-]/, "");
  return /[+\-*/()]/.test(withoutLeadingSign);
}

function tokenize(expr: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (ch === "(" || ch === ")") {
      tokens.push({ kind: "paren", value: ch });
      i += 1;
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/") {
      tokens.push({ kind: "op", value: ch });
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dotCount = 0;
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        if (expr[i] === ".") {
          dotCount += 1;
          if (dotCount > 1) return null;
        }
        numStr += expr[i];
        i += 1;
      }
      if (numStr === ".") return null;
      const num = Number(numStr);
      if (!Number.isFinite(num)) return null;
      tokens.push({ kind: "number", value: num });
      continue;
    }

    return null;
  }

  return tokens;
}

/**
 * Pure recursive-descent arithmetic evaluator supporting +, -, *, /, parentheses,
 * unary +/-, Unicode operators (×, ÷, −), and comma-formatted numbers.
 * Never uses eval() or new Function().
 */
export function evaluateMathExpression(
  rawInput: string,
  options: { allowNegative?: boolean } = {}
): MathEvalResult {
  const { allowNegative = false } = options;
  const cleaned = normalizeExpression(rawInput);

  if (!cleaned) {
    return { ok: true, value: 0, isExpression: false };
  }

  const tokens = tokenize(cleaned);
  if (!tokens || tokens.length === 0) {
    return { ok: false, error: "invalid_syntax" };
  }

  let pos = 0;
  let binaryOpCount = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token | undefined => {
    const t = tokens[pos];
    pos += 1;
    return t;
  };

  let divByZero = false;

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;

    while (peek()?.kind === "op" && (peek()?.value === "+" || peek()?.value === "-")) {
      const op = consume()!.value as "+" | "-";
      const right = parseTerm();
      if (right === null) return null;
      binaryOpCount += 1;
      left = op === "+" ? left + right : left - right;
    }

    return left;
  };

  const parseTerm = (): number | null => {
    let left = parseFactor();
    if (left === null) return null;

    while (peek()?.kind === "op" && (peek()?.value === "*" || peek()?.value === "/")) {
      const op = consume()!.value as "*" | "/";
      const right = parseFactor();
      if (right === null) return null;
      binaryOpCount += 1;
      if (op === "/") {
        if (right === 0) {
          divByZero = true;
          return null;
        }
        left = left / right;
      } else {
        left = left * right;
      }
    }

    return left;
  };

  const parseFactor = (): number | null => {
    const token = peek();
    if (!token) return null;

    if (token.kind === "op" && (token.value === "+" || token.value === "-")) {
      consume();
      const val = parseFactor();
      if (val === null) return null;
      return token.value === "-" ? -val : val;
    }

    if (token.kind === "number") {
      consume();
      return token.value;
    }

    if (token.kind === "paren" && token.value === "(") {
      consume();
      const val = parseExpr();
      if (val === null) return null;
      const closing = peek();
      if (!closing || closing.kind !== "paren" || closing.value !== ")") {
        return null;
      }
      consume();
      return val;
    }

    return null;
  };

  const result = parseExpr();
  if (divByZero) {
    return { ok: false, error: "division_by_zero" };
  }
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) {
    return { ok: false, error: "invalid_syntax" };
  }

  const rounded = round2(allowNegative ? result : Math.max(0, result));
  return {
    ok: true,
    value: rounded,
    isExpression: binaryOpCount > 0,
  };
}
