export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type HistoryItem = { role: "user" | "assistant"; text: string };

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" }
  });
}

function getProviderKey(provider: "gemini" | "openrouter") {
  if (provider === "gemini") {
    return process.env.Gemini || process.env.GEMINI_API_KEY || "";
  }
  return process.env.OPENROUTER || process.env.OpenRouter2 || process.env.OPENROUTER_API_KEY || "";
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

async function gemini(key: string, message: string, history: HistoryItem[]) {
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const contents = [
    ...history.map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.text }]
    })),
    { role: "user", parts: [{ text: message }] }
  ];

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: "Sen AI ROOM içindeki yardımcı asistansın. Türkçe, doğru ve açık cevap ver. Bilmediğin bilgileri uydurma. Gizli anahtarları isteme." }]
          },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 900 }
        }),
        signal: AbortSignal.timeout(30000),
        cache: "no-store"
      }
    );
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = typeof data?.error?.message === "string"
        ? data.error.message.slice(0, 240)
        : "Ayrıntı alınamadı.";
      return {
        error: response.status === 429
          ? "Gemini kullanım sınırına ulaşıldı; daha sonra tekrar dene."
          : `Gemini isteği başarısız oldu (HTTP ${response.status}): ${detail}`,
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

async function openrouter(key: string, message: string, history: HistoryItem[]) {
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
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://ai-room-cengiz6.vercel.app",
        "X-Title": "AI ROOM"
      },
      body: JSON.stringify({ model, messages, max_tokens: 900, temperature: 0.7 }),
      signal: AbortSignal.timeout(30000),
      cache: "no-store"
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        error: response.status === 429
          ? "OpenRouter kullanım sınırına ulaşıldı; daha sonra tekrar dene."
          : `OpenRouter isteği başarısız oldu (HTTP ${response.status}). API anahtarını, model adını veya kotanı kontrol et.`,
        status: response.status === 429 ? 429 : 502
      };
    }
    const answer = data?.choices?.[0]?.message?.content;
    const reply = typeof answer === "string"
      ? answer.trim()
      : Array.isArray(answer)
        ? answer.map((part: { text?: string }) => part.text ?? "").join("").trim()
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

  let body: { provider?: string; message?: string; history?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Geçersiz JSON isteği." }, 400);
  }

  const provider = body.provider === "gemini" || body.provider === "openrouter" ? body.provider : null;
  if (!provider) return json({ error: "Desteklenmeyen model sağlayıcısı." }, 400);

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 4000) {
    return json({ error: "Mesaj 1–4000 karakter arasında olmalı." }, 400);
  }

  const key = getProviderKey(provider);
  if (!key) {
    const variableNames = provider === "gemini"
      ? "Gemini veya GEMINI_API_KEY"
      : "OPENROUTER, OpenRouter2 veya OPENROUTER_API_KEY";
    return json({ error: `${variableNames} Vercel ortam değişkeninde bulunamadı.` }, 503);
  }

  const history = cleanHistory(body.history);
  const result = provider === "gemini"
    ? await gemini(key, message, history)
    : await openrouter(key, message, history);

  if ("error" in result) return json({ error: result.error }, result.status);
  return json({ reply: result.reply, model: result.model, provider });
}
