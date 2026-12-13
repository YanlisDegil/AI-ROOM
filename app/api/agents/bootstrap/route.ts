import { runProviderBootstrap } from "@/lib/ai-room-orchestrator";
import { consumeRoomRateLimit } from "@/lib/ai-room-memory";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=30;


export async function POST(request:Request) {
  const origin=request.headers.get("origin");
  if(origin) {
    try {if(new URL(origin).origin!==new URL(request.url).origin)return Response.json({error:"Bu isteğe izin verilmiyor."},{status:403});}
    catch {return Response.json({error:"Geçersiz istek kaynağı."},{status:400});}
  }
  try {
    const supabase=await getSupabaseServerClient();
    const {data,error}=await supabase.auth.getUser();
    if(error) {
      const status=(error as {status?:number}).status;
      if(status && status<500) return Response.json({error:"Giriş gerekli."},{status:401});
      return Response.json({error:"Supabase Auth doğrulama hizmeti yanıt vermiyor."},{status:503});
    }
    if(!data.user)return Response.json({error:"Giriş gerekli."},{status:401});
    const allowed=await consumeRoomRateLimit(supabase);
    if(!allowed)return Response.json({error:"Bağlantı testi için istek sınırına ulaşıldı."},{status:429});
    const results=await runProviderBootstrap();
    return Response.json({results},{headers:{"Cache-Control":"no-store, max-age=0"}});
  } catch(error) {
    return Response.json({error:error instanceof Error?error.message:"Bağlantı testi yapılamadı."},{status:503});
  }
}
