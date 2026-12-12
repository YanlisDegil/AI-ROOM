import { getProviderInventory } from "@/lib/ai-room-orchestrator";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await getSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return Response.json({ error: "Giriş gerekli." }, { status: 401 });
  } catch {
    return Response.json({ error: "Supabase Auth yapılandırması gerekli." }, { status: 503 });
  }

  return Response.json({
    providers: getProviderInventory(),
    memory: {
      configured: Boolean((process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) && (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)),
      authConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)),
      type: "Supabase Auth + PostgreSQL"
    },
    projectTools: {
      githubConfigured: Boolean(process.env.GITHUB_TOKEN),
      vercelConfigured: Boolean(process.env.VERCEL_TOKEN)
    },
    agents: [
      { id: "ULTRON", title: "ULTRON · Baş Yönetici", responsibility: "İsteği yorumlar, görevleri böler ve uzmanlara talimat verir." },
      { id: "Planner", title: "Planner · Planlama", responsibility: "Kapsam, bağımlılık, risk ve kabul ölçütlerini çıkarır." },
      { id: "Coder", title: "Coder · Geliştirme", responsibility: "Çözüm ve kod taslağı üretir." },
      { id: "Reviewer", title: "Reviewer · Denetim", responsibility: "Kalite, güvenlik ve çelişki kontrolü yapar." },
      { id: "Tester", title: "Tester · Test", responsibility: "Test senaryoları ve doğrulama raporu üretir." }
    ],
    note: "Anahtarın tanımlı olması sağlayıcının aktif olduğunu kanıtlamaz. Yeşil durum yalnızca gerçek bağlantı veya görev çağrısından sonra gösterilir."
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
