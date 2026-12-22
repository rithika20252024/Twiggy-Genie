import { NextResponse } from "next/server";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";

export async function GET() {
  const isGroq = (process.env.OPENAI_BASE_URL || "").includes("groq");
  const resolvedModel = process.env.OPENAI_API_KEY
    ? (isGroq ? "openai/gpt-oss-120b" : (process.env.LLM_MODEL || "gpt-4o-mini"))
    : "none";

  const envInfo = {
    hasOpenAI: !!process.env.OPENAI_API_KEY,
    hasGoogle: !!process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    baseURL: process.env.OPENAI_BASE_URL || "not set",
    modelEnvVar: process.env.LLM_MODEL || "not set",
    resolvedModel,
    isGroq,
    openAIKeyPrefix: process.env.OPENAI_API_KEY?.slice(0, 8) || "none",
    nodeEnv: process.env.NODE_ENV,
  };

  // Live LLM test
  let llmTest: { ok: boolean; response?: string; error?: string } = { ok: false };
  if (process.env.OPENAI_API_KEY) {
    try {
      const client = createOpenAI({
        apiKey: process.env.OPENAI_API_KEY,
        baseURL: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
      });
      const { text } = await generateText({
        model: client(resolvedModel),
        prompt: "Reply with just the word OK",
        maxTokens: 5,
      });
      llmTest = { ok: true, response: text };
    } catch (e) {
      llmTest = { ok: false, error: String(e) };
    }
  }

  return NextResponse.json({ ...envInfo, llmTest });
}
