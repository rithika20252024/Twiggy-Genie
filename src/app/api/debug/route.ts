import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    hasOpenAI: !!process.env.OPENAI_API_KEY,
    hasGoogle: !!process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    baseURL: process.env.OPENAI_BASE_URL || "not set",
    model: process.env.LLM_MODEL || "not set",
    openAIKeyPrefix: process.env.OPENAI_API_KEY?.slice(0, 8) || "none",
    googleKeyPrefix: process.env.GOOGLE_GENERATIVE_AI_API_KEY?.slice(0, 6) || "none",
    nodeEnv: process.env.NODE_ENV,
  });
}
