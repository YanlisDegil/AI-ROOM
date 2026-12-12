import { createHash } from "node:crypto";

export type StoredMessage = {
  role: "user" | "assistant";
  text: string;
};

function configuration() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !key) {
    throw new Error("Ortak hafıza için SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ayarlanmalı.");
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

export async function ensureRoomSession(sessionId: string) {
  if (!isUuid(sessionId)) throw new Error("Geçersiz oda kimliği.");
  const { url, key } = configuration();
  const response = await fetch(`${url}/rest/v1/ai_room_sessions?on_conflict=id`, {
    method: "POST",
    headers: headers(key, { Prefer: "resolution=merge-duplicates,return=minimal" }),
    body: JSON.stringify({ id: sessionId }),
    cache: "no-store",
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error("Ortak hafıza oturumu oluşturulamadı.");
}

export async function loadRoomHistory(sessionId: string): Promise<StoredMessage[]> {
  if (!isUuid(sessionId)) throw new Error("Geçersiz oda kimliği.");
  const { url, key } = configuration();
  const query = new URLSearchParams({
    select: "role,content",
    session_id: `eq.${sessionId}`,
    order: "created_at.desc",
    limit: "8"
  });
  const response = await fetch(`${url}/rest/v1/ai_room_messages?${query.toString()}`, {
    headers: headers(key),
    cache: "no-store",
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error("Ortak hafıza okunamadı.");
  const rows = await response.json() as Array<{ role: "user" | "assistant"; content: string }>;
  return rows.reverse().map((row) => ({ role: row.role, text: row.content }));
}

export async function saveRoomMessage(sessionId: string, role: "user" | "assistant", content: string) {
  if (!isUuid(sessionId)) throw new Error("Geçersiz oda kimliği.");
  const { url, key } = configuration();
  const response = await fetch(`${url}/rest/v1/ai_room_messages`, {
    method: "POST",
    headers: headers(key, { Prefer: "return=minimal" }),
    body: JSON.stringify({ session_id: sessionId, role, content: content.slice(0, 12000) }),
    cache: "no-store",
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error("Mesaj ortak hafızaya kaydedilemedi.");
}

export async function saveAgentRuns(sessionId: string, requestId: string, runs: Array<{
  agent: string;
  status: string;
  provider?: string;
  model?: string;
  durationMs: number;
  error?: string;
  output?: string | null;
}>) {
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
  const response = await fetch(`${url}/rest/v1/ai_room_agent_runs`, {
    method: "POST",
    headers: headers(key, { Prefer: "return=minimal" }),
    body: JSON.stringify(rows),
    cache: "no-store",
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error("Ajan çalışma kayıtları kaydedilemedi.");
}

export async function consumeRoomRateLimit(ipAddress: string) {
  const { url, key } = configuration();
  const salt = process.env.AI_ROOM_RATE_LIMIT_SALT || key;
  const bucketKey = createHash("sha256").update(`${salt}:${ipAddress}`).digest("hex");
  const response = await fetch(`${url}/rest/v1/rpc/ai_room_consume_rate_limit`, {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify({ p_bucket_key: bucketKey, p_limit: 3, p_window_seconds: 60 }),
    cache: "no-store",
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error("İstek limiti kontrol edilemedi.");
  return response.json() as Promise<boolean>;
}
