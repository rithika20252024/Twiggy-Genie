import { NextResponse } from "next/server";

export async function GET() {
  const isGroq = (process.env.OPENAI_BASE_URL || "").includes("groq");
  const resolvedModel = process.env.OPENAI_API_KEY
    ? (isGroq ? "openai/gpt-oss-120b" : (process.env.LLM_MODEL || "gpt-4o-mini"))
    : "none";

  return NextResponse.json({
    hasOpenAI: !!process.env.OPENAI_API_KEY,
    hasGoogle: !!process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    baseURL: process.env.OPENAI_BASE_URL || "not set",
    modelEnvVar: process.env.LLM_MODEL || "not set",
    resolvedModel,
    isGroq,
    openAIKeyPrefix: process.env.OPENAI_API_KEY?.slice(0, 8) || "none",
    nodeEnv: process.env.NODE_ENV,
  });
}
