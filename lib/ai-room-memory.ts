import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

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
export type RoomDbClient = SupabaseClient<any>;

function isUuid(value:string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function ensureRoomSession(
  supabase:RoomDbClient,
  sessionId:string,
  userId:string,
  title="Yeni konuşma"
) {
  if(!isUuid(sessionId)) throw new Error("Geçersiz oda kimliği.");

  const {data:owned,error:readError}=await supabase
    .from("ai_room_sessions")
    .select("id")
    .eq("id",sessionId)
    .eq("user_id",userId)
    .maybeSingle();

  if(readError) throw new Error("Sohbet sahipliği kontrol edilemedi.");
  if(owned) return;

  const {error:insertError}=await supabase
    .from("ai_room_sessions")
    .insert({id:sessionId,user_id:userId,title});

  if(insertError) {
    // A duplicate ID belonging to another account is never adopted.
    throw new Error("Sohbet oluşturulamadı; bu oda kimliği kullanılıyor veya erişimin yok.");
  }
}

export async function listRoomSessions(supabase:RoomDbClient,userId:string):Promise<RoomSession[]> {
  const {data,error}=await supabase
    .from("ai_room_sessions")
    .select("id,title,updated_at")
    .eq("user_id",userId)
    .order("updated_at",{ascending:false})
    .limit(60);

  if(error) throw new Error("Sohbet listesi yüklenemedi.");
  return (data||[]) as RoomSession[];
}

export async function loadRoomHistory(
  supabase:RoomDbClient,
  sessionId:string,
  userId:string
):Promise<StoredMessage[]> {
  await ensureRoomSession(supabase,sessionId,userId);
  const {data,error}=await supabase
    .from("ai_room_messages")
    .select("role,content,created_at")
    .eq("session_id",sessionId)
    .order("created_at",{ascending:true})
    .limit(60);

  if(error) throw new Error("Sohbet geçmişi okunamadı.");
  return (data||[]).map((row:{role:"user"|"assistant";content:string;created_at:string})=>({
    role:row.role,
    text:row.content,
    createdAt:row.created_at
  }));
}

export async function saveRoomMessage(
  supabase:RoomDbClient,
  sessionId:string,
  userId:string,
  role:"user"|"assistant",
  content:string
) {
  await ensureRoomSession(supabase,sessionId,userId);
  const {error}=await supabase
    .from("ai_room_messages")
    .insert({session_id:sessionId,role,content:content.slice(0,24000)});
  if(error) throw new Error("Mesaj ortak hafızaya kaydedilemedi.");

  const patch:Record<string,unknown>={updated_at:new Date().toISOString()};
  if(role==="user") patch.title=content.replace(/\s+/g," ").slice(0,70);
  const {error:patchError}=await supabase
    .from("ai_room_sessions")
    .update(patch)
    .eq("id",sessionId)
    .eq("user_id",userId);
  if(patchError) throw new Error("Sohbet başlığı güncellenemedi.");
}

export async function saveAgentRuns(
  supabase:RoomDbClient,
  sessionId:string,
  userId:string,
  requestId:string,
  runs:Array<{
    agent:string;
    status:string;
    provider?:string;
    model?:string;
    durationMs:number;
    error?:string;
    output?:string|null;
  }>
) {
  await ensureRoomSession(supabase,sessionId,userId);
  const rows=runs.map(run=>({
    session_id:sessionId,
    request_id:requestId,
    agent:run.agent,
    status:run.status,
    provider:run.provider||null,
    model:run.model||null,
    duration_ms:run.durationMs,
    error:run.error||null,
    output:run.output||null
  }));
  const {error}=await supabase.from("ai_room_agent_runs").insert(rows);
  if(error) throw new Error("Ajan çalışma kayıtları kaydedilemedi.");
}

export async function consumeRoomRateLimit(
  supabase:RoomDbClient,
  ipAddress:string,
  userId:string
) {
  const salt=process.env.AI_ROOM_RATE_LIMIT_SALT||"ai-room-rate-limit";
  const bucketKey=createHash("sha256").update(`${salt}:${userId}:${ipAddress}`).digest("hex");
  const {data,error}=await supabase.rpc("ai_room_consume_rate_limit",{
    p_bucket_key:bucketKey,
    p_limit:3,
    p_window_seconds:60
  });
  if(error) throw new Error("İstek limiti kontrol edilemedi.");
  return data===true;
}
