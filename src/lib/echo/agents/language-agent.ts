import { ECHO_LIMITS } from "../config";
import { validateInterpretation, type LanguageInterpreter } from "../language/interpreter";
import type { EchoContext } from "../context";
import type { EchoRequest, NormalizedInput, ReasonCode } from "../types";

/* ════════════════════════════════════════════════════════════════
   THE LANGUAGE AGENT
   Normalises what was said and splits it into clauses: numbers in any
   of the forms people use ("three and a half", "dedh", "teen ghante
   bees minute"), units into canonical ones, relative dates into
   calendar dates in the person's zone. It runs whichever interpreter
   it is given and trusts none of them: the output is checked against
   the text before anything else reads it. Over-long input is refused
   whole, never cut short.
   ════════════════════════════════════════════════════════════════ */

export type LanguageOutcome = { input: NormalizedInput } | { refused: ReasonCode; problems?: string[] };

export async function runLanguage(request: EchoRequest, ctx: EchoContext, interpreter: LanguageInterpreter, signal?: AbortSignal): Promise<LanguageOutcome> {
  const text = request.text;
  if (!text.trim()) return { refused: "input_empty" };
  if (text.length > ECHO_LIMITS.maxInputChars) return { refused: "input_too_long" };
  const input = await interpreter.interpret({ text, reference: request.reference, protectedNames: ctx.protectedNames, anchorNames: ctx.anchorNames, maxClauses: ECHO_LIMITS.maxClauses }, signal);
  const problems = validateInterpretation(input, text);
  if (problems.length) return { refused: "interpretation_invalid", problems };
  if (input.tokens.length > ECHO_LIMITS.maxTokens) return { refused: "input_too_long" };
  if (input.clauses.length > ECHO_LIMITS.maxClauses) return { refused: "too_many_clauses" };
  return { input };
}
