import { getProviderInventory } from "@/lib/ai-room-orchestrator";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await getSupabaseServerClient();
    const { data, error: authError } = await supabase.auth.getUser();
    if (authError) {
      const status = (authError as { status?: number }).status;
      return Response.json(
        { error: status && status < 500 ? "Giriş gerekli." : "Supabase Auth doğrulaması başarısız." },
        { status: status && status < 500 ? 401 : 503 }
      );
    }
    if (!data.user) return Response.json({ error: "Giriş gerekli." }, { status: 401 });

    const supabaseUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const publishable = Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );
    const { error: memoryError } = await supabase
      .from("ai_room_sessions")
      .select("id")
      .limit(0);
    const databaseReady = !memoryError;

    return Response.json({
      environment: process.env.VERCEL_ENV || "unknown",
      build: {
        commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || "local",
        ref: process.env.VERCEL_GIT_COMMIT_REF || "unknown"
      },
      providers: getProviderInventory(),
      memory: {
        configured: supabaseUrl && publishable && databaseReady,
        authConfigured: supabaseUrl && publishable,
        databaseReady,
        databaseError: memoryError ? "AI ROOM tabloları veya erişim politikaları bulunamadı." : null,
        type: "Supabase Auth + kullanıcı JWT + PostgreSQL RLS"
      },
      projectTools: {
        githubConfigured: Boolean(process.env.GITHUB_TOKEN),
        vercelConfigured: Boolean(process.env.VERCEL_TOKEN)
      },
      agents: [
        { id: "ULTRON", title: "ULTRON · Baş Yönetici", responsibility: "İsteği yorumlar, görevleri böler ve uzmanlara talimat verir." },
        { id: "Planner", title: "Planner · Planlama", responsibility: "Kapsam, bağımlılık, risk ve kabul ölçütlerini çıkarır." },
        { id: "Coder", title: "Coder · Geliştirme", responsibility: "Kod taslağı ve uygulanabilir değişiklik önerisi üretir; depoya doğrudan yazmaz." },
        { id: "Reviewer", title: "Reviewer · Denetim", responsibility: "Model çıktısını kalite, güvenlik ve tutarlılık açısından inceler; bağımsız statik analiz değildir." },
        { id: "Tester", title: "Tester · Test", responsibility: "Test senaryoları ve doğrulama adımları üretir; araçla çalıştırılmayan testleri başarılı saymaz." }
      ],
      note: "Veritabanı erişimi giriş yapan kullanıcının JWT'si ve kullanıcıya özel RLS politikalarıyla sınırlandırılır. Ajan rolleri şu an model tabanlıdır; Coder depoya yazmaz, Tester komut çalıştırmaz."
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return Response.json(
      { error: "Ajan durumu okunurken veritabanı veya oturum hizmeti yanıt vermedi." },
      { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
