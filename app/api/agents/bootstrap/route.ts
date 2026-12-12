import { runProviderBootstrap } from "@/lib/ai-room-orchestrator";
import { consumeRoomRateLimit } from "@/lib/ai-room-memory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

function getClientIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return Response.json({ error: "Bu isteğe izin verilmiyor." }, { status: 403 });
      }
    } catch {
      return Response.json({ error: "Geçersiz istek kaynağı." }, { status: 400 });
    }
  }

  try {
    const allowed = await consumeRoomRateLimit(getClientIp(request));
    if (!allowed) {
      return Response.json({ error: "Bağlantı testi için istek sınırına ulaşıldı. Bir dakika sonra tekrar dene." }, { status: 429 });
    }
    const results = await runProviderBootstrap();
    return Response.json({ results }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bağlantı testi yapılamadı.";
    return Response.json({ error: message }, { status: 503 });
  }
}
