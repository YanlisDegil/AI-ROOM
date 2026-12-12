import { runRoom } from "@/lib/ai-room-orchestrator";
import {
  consumeRoomRateLimit,
  ensureRoomSession,
  loadRoomHistory,
  saveAgentRuns,
  saveRoomMessage
} from "@/lib/ai-room-memory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" }
  });
}

function getClientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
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

  let body: { message?: unknown; sessionId?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Geçersiz JSON isteği." }, 400);
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
  if (!message || message.length > 4000) {
    return json({ error: "Mesaj 1–4000 karakter arasında olmalı." }, 400);
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
    return json({ error: "Oturum kimliği bulunamadı. Sayfayı yenileyip tekrar dene." }, 400);
  }

  try {
    const allowed = await consumeRoomRateLimit(getClientIp(request));
    if (!allowed) {
      return json({ error: "İstek sınırına ulaşıldı. Bir dakika sonra tekrar dene." }, 429);
    }

    await ensureRoomSession(sessionId);
    const history = await loadRoomHistory(sessionId);
    await saveRoomMessage(sessionId, "user", message);

    const result = await runRoom(message, history);
    const requestId = crypto.randomUUID();

    let memorySaved = true;
    try {
      await saveAgentRuns(sessionId, requestId, result.agentOutputs);
      await saveRoomMessage(sessionId, "assistant", result.reply);
    } catch {
      memorySaved = false;
    }

    return json({
      ...result,
      requestId,
      memorySaved
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Sunucu hatası oluştu.";
    const configurationError = reason.includes("SUPABASE_URL") || reason.includes("SUPABASE_SERVICE_ROLE_KEY");
    return json(
      {
        error: configurationError
          ? "Ortak hafıza henüz bağlanmadı. Vercel'e SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY eklenmeli."
          : reason
      },
      configurationError ? 503 : 502
    );
  }
}


export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("sessionId") || "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
    return json({ error: "Geçersiz sohbet oturumu." }, 400);
  }
  try {
    await ensureRoomSession(sessionId);
    const messages = await loadRoomHistory(sessionId);
    return json({ messages });
  } catch {
    return json({ error: "Sohbet geçmişi yüklenemedi. Ortak hafıza yapılandırmasını kontrol et." }, 503);
  }
}
