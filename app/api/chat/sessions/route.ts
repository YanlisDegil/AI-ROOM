import { randomUUID } from "node:crypto";
import { ensureRoomSession, listRoomSessions } from "@/lib/ai-room-memory";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSameOriginMutation } from "@/lib/http-security";

export const runtime="nodejs";
export const dynamic="force-dynamic";

async function getAuthContext() {
  const supabase=await getSupabaseServerClient();
  const {data,error}=await supabase.auth.getUser();
  if(error) {
    const status=(error as {status?:number}).status;
    if(status && status<500) return null;
    throw new Error("Supabase Auth doğrulama hizmeti yanıt vermedi.");
  }
  return !data.user?null:{supabase,user:data.user};
}

export async function GET() {
  const auth=await getAuthContext().catch(()=>null);
  if(!auth)return Response.json({error:"Giriş gerekli."},{status:401});
  try {
    const sessions=await listRoomSessions(auth.supabase,auth.user.id);
    return Response.json({sessions},{headers:{"Cache-Control":"no-store"}});
  } catch {
    return Response.json({error:"Sohbetler yüklenemedi. Supabase yapılandırmasını kontrol et."},{status:503});
  }
}

export async function POST(request:Request) {
  if(!isSameOriginMutation(request)) return Response.json({error:"Bu istek güvenilir bir aynı-kaynak tarayıcı bağlamından gelmeli."},{status:403});
  const auth=await getAuthContext().catch(()=>null);
  if(!auth)return Response.json({error:"Giriş gerekli."},{status:401});
  const id=randomUUID();
  try {
    await ensureRoomSession(auth.supabase,id,auth.user.id);
    return Response.json({session:{id,title:"Yeni konuşma",updated_at:new Date().toISOString()}});
  } catch {
    return Response.json({error:"Yeni sohbet oluşturulamadı."},{status:503});
  }
}
