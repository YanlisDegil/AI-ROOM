import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type HistoryItem = { role: "user" | "assistant"; text: string };

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" }
  });
}

function authorized(request: Request) {
  const expected = process.env.AI_ROOM_ACCESS_CODE ?? "";
  const supplied = request.headers.get("x-ai-room-access-code") ?? "";
  if (expected.length < 24 || supplied.length < 24 || supplied.length > 256) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

function cleanHistory(value: unknown): HistoryItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is HistoryItem =>
      item !== null &&
      typeof item === "object" &&
      ((item as HistoryItem).role === "user" || (item as HistoryItem).role === "assistant") &&
      typeof (item as HistoryItem).text === "string"
    )
    .slice(-10)
    .map((item) => ({ role: item.role, text: item.text.slice(0, 2000) }));
}

async function gemini(message: string, history: HistoryItem[]) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { error: "GEMINI_API_KEY Vercel ortam değişkeninde tanımlanmamış.", status: 503 };

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const contents = [
    ...history.map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.text }]
    })),
    { role: "user", parts: [{ text: message }] }
  ];

  try {
    const response = await fetch(
      \`https://generativelanguage.googleapis.com/v1beta/models/\${encodeURIComponent(model)}:generateContent\`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: "Sen AI ROOM içindeki yardımcı asistansın. Türkçe, doğru ve açık cevap ver. Bilmediğin bilgileri uydurma. Gizli anahtarları isteme." }]
          },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 700 }
        }),
        signal: AbortSignal.timeout(30000),
        cache: "no-store"
      }
    );
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        error: response.status === 429
          ? "Gemini kullanım sınırına ulaşıldı; daha sonra tekrar dene."
          : \`Gemini isteği başarısız oldu (HTTP \${response.status}). Anahtar, model veya kota ayarını kontrol et.\`,
        status: response.status === 429 ? 429 : 502
      };
    }
    const parts = data?.candidates?.[0]?.content?.parts;
    const reply = Array.isArray(parts)
      ? parts.map((part: { text?: string }) => part.text ?? "").join("").trim()
      : "";
    return reply ? { reply, model } : { error: "Gemini boş yanıt döndürdü.", status: 502 };
  } catch {
    return { error: "Gemini servisine bağlanılamadı veya zaman aşımı oluştu.", status: 502 };
  }
}

async function openrouter(message: string, history: HistoryItem[]) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return { error: "OPENROUTER_API_KEY Vercel ortam değişkeninde tanımlanmamış.", status: 503 };

  const model = process.env.OPENROUTER_MODEL || "openrouter/free";
  const messages = [
    { role: "system", content: "Sen AI ROOM içindeki yardımcı asistansın. Türkçe, doğru ve açık cevap ver. Bilmediğin bilgileri uydurma. Gizli anahtarları isteme." },
    ...history.map((item) => ({ role: item.role, content: item.text })),
    { role: "user", content: message }
  ];

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: \`Bearer \${key}\`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://ai-room-cengiz6.vercel.app",
        "X-Title": "AI ROOM"
      },
      body: JSON.stringify({ model, messages, max_tokens: 700, temperature: 0.7 }),
      signal: AbortSignal.timeout(30000),
      cache: "no-store"
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        error: response.status === 429
          ? "OpenRouter kullanım sınırına ulaşıldı; daha sonra tekrar dene."
          : \`OpenRouter isteği başarısız oldu (HTTP \${response.status}). Anahtar, model veya kota durumunu kontrol et.\`,
        status: response.status === 429 ? 429 : 502
      };
    }
    const content = data?.choices?.[0]?.message?.content;
    const reply = typeof content === "string"
      ? content.trim()
      : Array.isArray(content)
        ? content.map((part: { text?: string }) => part.text ?? "").join("").trim()
        : "";
    return reply ? { reply, model: data?.model || model } : { error: "OpenRouter boş yanıt döndürdü.", status: 502 };
  } catch {
    return { error: "OpenRouter servisine bağlanılamadı veya zaman aşımı oluştu.", status: 502 };
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return json({ error: "Bu isteğe izin verilmiyor." }, 403);
      }
    } catch {
      return json({ error: "Geçersiz istek kaynağı." }, 400);
    }
  }

  let body: {
    action?: string;
    provider?: string;
    message?: string;
    history?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Geçersiz JSON isteği." }, 400);
  }

  if ((process.env.AI_ROOM_ACCESS_CODE ?? "").length < 24) {
    return json({ error: "AI_ROOM_ACCESS_CODE henüz Vercel ortam değişkenlerine eklenmemiş." }, 503);
  }
  if (!authorized(request)) return json({ error: "Erişim kodu hatalı veya eksik." }, 401);
  if (body.action === "verify") return json({ ok: true });

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 4000) {
    return json({ error: "Mesaj 1–4000 karakter arasında olmalı." }, 400);
  }

  const history = cleanHistory(body.history);
  const result = body.provider === "gemini"
    ? await gemini(message, history)
    : body.provider === "openrouter"
      ? await openrouter(message, history)
      : { error: "Desteklenmeyen model sağlayıcısı.", status: 400 };

  if ("error" in result) return json({ error: result.error }, result.status);
  return json({ reply: result.reply, model: result.model, provider: body.provider });
}
