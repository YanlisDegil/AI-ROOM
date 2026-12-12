import { createHash } from "node:crypto";

export type StoredMessage = {
  role: "user" | "assistant";
  text: string;
  createdAt?: string;
};

export type RoomSession = {
  id: string;
  title: string;
  updated_at: string;
};

function configuration() {
  const rawUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const url = rawUrl.endsWith("/") ? rawUrl.slice(0, -1) : rawUrl;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !key) {
    throw new Error("Ortak hafıza için SUPABASE_SECRET_KEY (veya eski SUPABASE_SERVICE_ROLE_KEY) ayarlanmalı.");
  }
  return { url, key };
}

function headers(key: string, extra: Record<string, string> = {}) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...extra
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function fetchWithTimeout(url: string, init: RequestInit = {}) {
  return fetch(url, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(5000)
  });
}

export async function ensureRoomSession(sessionId: string, userId: string, title = "Yeni konuşma") {
  if (!isUuid(sessionId)) throw new Error("Geçersiz oda kimliği.");
  const { url, key } = configuration();

  const insert = await fetchWithTimeout(`${url}/rest/v1/ai_room_sessions?on_conflict=id`, {
    method: "POST",
    headers: headers(key, { Prefer: "resolution=ignore-duplicates,return=minimal" }),
    body: JSON.stringify({ id: sessionId, user_id: userId, title })
  });
  if (!insert.ok) throw new Error("Sohbet oturumu oluşturulamadı.");

  // Never transfer ownership when a caller supplies another user's UUID.
  const verifyQuery = new URLSearchParams({
    select: "id",
    id: `eq.${sessionId}`,
    user_id: `eq.${userId}`,
    limit: "1"
  });
  const verify = await fetchWithTimeout(`${url}/rest/v1/ai_room_sessions?${verifyQuery}`, {
    headers: headers(key)
  });
  if (!verify.ok) throw new Error("Sohbet sahipliği doğrulanamadı.");
  const rows = await verify.json() as Array<{ id: string }>;
  if (!rows.length) throw new Error("Bu sohbet başka bir hesaba ait veya erişimin yok.");
}

export async function listRoomSessions(userId: string): Promise<RoomSession[]> {
  const { url, key } = configuration();
  const query = new URLSearchParams({
    select: "id,title,updated_at",
    user_id: `eq.${userId}`,
    order: "updated_at.desc",
    limit: "60"
  });
  const response = await fetchWithTimeout(`${url}/rest/v1/ai_room_sessions?${query}`, {
    headers: headers(key)
  });
  if (!response.ok) throw new Error("Sohbet listesi yüklenemedi.");
  return response.json() as Promise<RoomSession[]>;
}

export async function loadRoomHistory(sessionId: string, userId: string): Promise<StoredMessage[]> {
  await ensureRoomSession(sessionId, userId);
  const { url, key } = configuration();
  const query = new URLSearchParams({
    select: "role,content,created_at",
    session_id: `eq.${sessionId}`,
    order: "created_at.asc",
    limit: "60"
  });
  const response = await fetchWithTimeout(`${url}/rest/v1/ai_room_messages?${query}`, {
    headers: headers(key)
  });
  if (!response.ok) throw new Error("Sohbet geçmişi okunamadı.");
  const rows = await response.json() as Array<{ role: "user" | "assistant"; content: string; created_at: string }>;
  return rows.map((row) => ({ role: row.role, text: row.content, createdAt: row.created_at }));
}

export async function saveRoomMessage(
  sessionId: string,
  userId: string,
  role: "user" | "assistant",
  content: string
) {
  await ensureRoomSession(sessionId, userId);
  const { url, key } = configuration();
  const response = await fetchWithTimeout(`${url}/rest/v1/ai_room_messages`, {
    method: "POST",
    headers: headers(key, { Prefer: "return=minimal" }),
    body: JSON.stringify({ session_id: sessionId, role, content: content.slice(0, 24000) })
  });
  if (!response.ok) throw new Error("Mesaj ortak hafızaya kaydedilemedi.");

  const patchQuery = new URLSearchParams({
    id: `eq.${sessionId}`,
    user_id: `eq.${userId}`
  });
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (role === "user") patch.title = content.replace(/\\s+/g, " ").slice(0, 70);
  await fetchWithTimeout(`${url}/rest/v1/ai_room_sessions?${patchQuery}`, {
    method: "PATCH",
    headers: headers(key, { Prefer: "return=minimal" }),
    body: JSON.stringify(patch)
  });
}

export async function saveAgentRuns(
  sessionId: string,
  userId: string,
  requestId: string,
  runs: Array<{
    agent: string;
    status: string;
    provider?: string;
    model?: string;
    durationMs: number;
    error?: string;
    output?: string | null;
  }>
) {
  await ensureRoomSession(sessionId, userId);
  const { url, key } = configuration();
  const rows = runs.map((run) => ({
    session_id: sessionId,
    request_id: requestId,
    agent: run.agent,
    status: run.status,
    provider: run.provider || null,
    model: run.model || null,
    duration_ms: run.durationMs,
    error: run.error || null,
    output: run.output || null
  }));
  const response = await fetchWithTimeout(`${url}/rest/v1/ai_room_agent_runs`, {
    method: "POST",
    headers: headers(key, { Prefer: "return=minimal" }),
    body: JSON.stringify(rows)
  });
  if (!response.ok) throw new Error("Ajan çalışma kayıtları kaydedilemedi.");
}

export async function consumeRoomRateLimit(ipAddress: string, userId: string) {
  const { url, key } = configuration();
  const salt = process.env.AI_ROOM_RATE_LIMIT_SALT || key;
  const bucketKey = createHash("sha256").update(`${salt}:${userId}:${ipAddress}`).digest("hex");
  const response = await fetchWithTimeout(`${url}/rest/v1/rpc/ai_room_consume_rate_limit`, {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify({ p_bucket_key: bucketKey, p_limit: 3, p_window_seconds: 60 })
  });
  if (!response.ok) throw new Error("İstek limiti kontrol edilemedi.");
  return response.json() as Promise<boolean>;
}
