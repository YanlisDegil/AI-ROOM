import { getProviderInventory } from "@/lib/ai-room-orchestrator";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic="force-dynamic";

export async function GET() {
  try {
    const supabase=await getSupabaseServerClient();
    const {data}=await supabase.auth.getUser();
    if(!data.user)return Response.json({error:"Giriş gerekli."},{status:401});
  } catch {
    return Response.json({error:"Supabase Auth yapılandırması gerekli."},{status:503});
  }

  const supabaseUrl=Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const publishable=Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return Response.json({
    providers:getProviderInventory(),
    memory:{
      configured:supabaseUrl&&publishable,
      authConfigured:supabaseUrl&&publishable,
      type:"Supabase Auth + kullanıcı JWT + PostgreSQL RLS"
    },
    projectTools:{
      githubConfigured:Boolean(process.env.GITHUB_TOKEN),
      vercelConfigured:Boolean(process.env.VERCEL_TOKEN)
    },
    agents:[
      {id:"ULTRON",title:"ULTRON · Baş Yönetici",responsibility:"İsteği yorumlar, görevleri böler ve uzmanlara talimat verir."},
      {id:"Planner",title:"Planner · Planlama",responsibility:"Kapsam, bağımlılık, risk ve kabul ölçütlerini çıkarır."},
      {id:"Coder",title:"Coder · Geliştirme",responsibility:"Çözüm ve kod taslağı üretir."},
      {id:"Reviewer",title:"Reviewer · Denetim",responsibility:"Kalite, güvenlik ve çelişki kontrolü yapar."},
      {id:"Tester",title:"Tester · Test",responsibility:"Test senaryoları ve doğrulama raporu üretir."}
    ],
    note:"Veritabanı erişimi giriş yapan kullanıcının JWT'si ve kullanıcıya özel RLS politikalarıyla sınırlandırılır."
  },{headers:{"Cache-Control":"no-store, max-age=0"}});
}
