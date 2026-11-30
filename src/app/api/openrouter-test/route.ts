import { alphaAuthorized, alphaChallenge, alphaEnabled } from "../../../ai/alpha-access";
import { allowsLocalTest } from "../../../ai/local-test-access";
import { generateFreeStructured, generateFreeText } from "../../../ai/openrouter";
import { listFreeModels } from "../../../ai/openrouter-catalog";
import { testOutputSchema, testRequestSchema } from "../../../ai/openrouter-contracts";
import { OpenRouterError } from "../../../ai/openrouter-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: noStore });
}
function failure(error: unknown) {
  const safe = error instanceof OpenRouterError ? error : new OpenRouterError("upstream_error");
  return json({ error: { code: safe.code, message: safe.message } }, safe.status);
}

export async function GET(request: Request) {
  if (alphaEnabled() && !alphaAuthorized(request.headers)) return alphaChallenge();
  if (!alphaEnabled() && !allowsLocalTest(request.headers)) return new Response(null, { status: 404, headers: noStore });
  try {
    return json({ models: await listFreeModels(request.signal) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  if (!allowsLocalTest(request.headers, true)) return new Response(null, { status: 404, headers: noStore });
  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  if (contentType !== "application/json") return failure(new OpenRouterError("invalid_request"));
  const parsed = testRequestSchema.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) return failure(new OpenRouterError("invalid_request"));

  const { modelId, message, mode } = parsed.data;
  try {
    const input = { modelId, message, signal: request.signal };
    if (mode === "structured") {
      const { value, metrics } = await generateFreeStructured(input, testOutputSchema);
      return json({ answer: value.answer, metrics });
    }
    const { value, metrics } = await generateFreeText(input);
    return json({ answer: value, metrics });
  } catch (error) {
    return failure(error);
  }
}
