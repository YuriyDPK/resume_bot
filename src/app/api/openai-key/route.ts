import { NextResponse } from "next/server";
import { deleteOpenAIKey, readOpenAIKey, saveOpenAIKey } from "@/lib/openai-key";
import { hhRunner } from "@/lib/hh/runner";
import { foreignRequest } from "@/lib/request-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ configured: Boolean(await readOpenAIKey()) }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  if (foreignRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса" }, { status: 403 });
  if (hhRunner.getState().running) return NextResponse.json({ error: "Остановите текущий процесс перед изменением ключа" }, { status: 409 });
  const body = await request.json().catch(() => null);
  if (typeof body?.key !== "string") return NextResponse.json({ error: "Укажите ключ OpenAI" }, { status: 400 });
  try { await saveOpenAIKey(body.key.trim()); return NextResponse.json({ configured: true }); }
  catch { return NextResponse.json({ error: "Не удалось сохранить ключ OpenAI" }, { status: 400 }); }
}

export async function DELETE(request: Request) {
  if (foreignRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса" }, { status: 403 });
  if (hhRunner.getState().running) return NextResponse.json({ error: "Остановите текущий процесс перед удалением ключа" }, { status: 409 });
  await deleteOpenAIKey();
  return NextResponse.json({ configured: false });
}

export async function POST(request: Request) {
  if (foreignRequest(request)) return NextResponse.json({ error: "Недопустимый источник запроса" }, { status: 403 });
  const key = await readOpenAIKey();
  if (!key) return NextResponse.json({ error: "Сначала сохраните ключ OpenAI" }, { status: 400 });
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ model: "gpt-6-luna", store: false, reasoning: { effort: "none" }, max_output_tokens: 8, input: "Ответь: ok" })
    });
    if (!response.ok) return NextResponse.json({ error: `OpenAI отклонил запрос (HTTP ${response.status}). Проверьте ключ, доступ к модели и баланс API.` }, { status: 502 });
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: "Сервер не смог связаться с OpenAI" }, { status: 502 }); }
}
