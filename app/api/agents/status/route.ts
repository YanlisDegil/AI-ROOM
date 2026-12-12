import { getProviderInventory } from "@/lib/ai-room-orchestrator";

export const dynamic = "force-dynamic";

export async function GET() {
  const providers = getProviderInventory();
  return Response.json({
    providers,
    memory: {
      configured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
      type: "Supabase PostgreSQL"
    },
    projectTools: {
      githubConfigured: Boolean(process.env.GITHUB_TOKEN),
      vercelConfigured: Boolean(process.env.VERCEL_TOKEN)
    },
    agents: [
      { id: "Planner", title: "Planlama", responsibility: "İsteği analiz eder; iş planı ve kabul ölçütleri çıkarır." },
      { id: "Coder", title: "Geliştirme", responsibility: "Çözüm taslağını ve kod önerisini üretir." },
      { id: "Reviewer", title: "İnceleme", responsibility: "Çelişki, güvenlik ve kalite kontrolü yapar." },
      { id: "Tester", title: "Test", responsibility: "Test senaryoları üretir; çalıştırılmayan testleri başarılı göstermez." }
    ],
    note: "Anahtar tanımlı olması bağlantının doğrulandığı anlamına gelmez. Gerçek durum bağlantı testi veya görev çalıştırmasıyla belirlenir."
  }, {
    headers: { "Cache-Control": "no-store, max-age=0" }
  });
}
