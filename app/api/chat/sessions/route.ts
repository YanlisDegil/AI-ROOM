import { randomUUID } from "node:crypto";
import { ensureRoomSession, listRoomSessions } from "@/lib/ai-room-memory";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getUser() {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

export async function GET() {
  const user = await getUser().catch(() => null);
  if (!user) return Response.json({ error: "Giriş gerekli." }, { status: 401 });
  try {
    const sessions = await listRoomSessions(user.id);
    return Response.json({ sessions }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Sohbetler yüklenemedi. Supabase yapılandırmasını kontrol et." }, { status: 503 });
  }
}

export async function POST() {
  const user = await getUser().catch(() => null);
  if (!user) return Response.json({ error: "Giriş gerekli." }, { status: 401 });
  const id = randomUUID();
  try {
    await ensureRoomSession(id, user.id);
    return Response.json({ session: { id, title: "Yeni konuşma", updated_at: new Date().toISOString() } });
  } catch {
    return Response.json({ error: "Yeni sohbet oluşturulamadı." }, { status: 503 });
  }
}
