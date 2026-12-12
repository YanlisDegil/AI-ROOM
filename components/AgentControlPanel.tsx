"use client";

import { useEffect, useMemo, useState } from "react";

type ProviderId = "gemini" | "openrouter" | "groq" | "deepseek" | "openai" | "ollama";
type ProviderStatus = {
  id: ProviderId;
  label: string;
  configured: boolean;
  enabled: boolean;
  costClass: "free-tier" | "paid";
  model: string;
  roleAssignments: string[];
};
type ProviderProbe = {
  id: ProviderId;
  label: string;
  status: "missing" | "disabled" | "online" | "error";
  model: string;
  durationMs?: number;
  error?: string;
};
type Agent = { id: string; title: string; responsibility: string };
type StatusPayload = {
  providers: ProviderStatus[];
  memory: { configured: boolean; type: string };
  projectTools: { githubConfigured: boolean; vercelConfigured: boolean };
  agents: Agent[];
  note: string;
};

const statusLabel: Record<ProviderProbe["status"], string> = {
  missing: "Anahtar yok",
  disabled: "Ücretli sağlayıcı kapalı",
  online: "Bağlantı başarılı",
  error: "Bağlantı hatası"
};

export default function AgentControlPanel() {
  const [data, setData] = useState<StatusPayload | null>(null);
  const [probes, setProbes] = useState<ProviderProbe[]>([]);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState("");

  async function refresh() {
    setLoading(true);
    try {
      const response = await fetch("/api/agents/status", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Durum bilgisi alınamadı.");
      setData(result);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Durum bilgisi alınamadı.");
    } finally {
      setLoading(false);
    }
  }

  async function introduceRoom() {
    if (testing) return;
    setTesting(true);
    setMessage("Oda tanıtımı gönderiliyor. Yalnızca tanımlı sağlayıcılar kısa bağlantı testi alacak.");
    try {
      const response = await fetch("/api/agents/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Bağlantı testi tamamlanamadı.");
      setProbes(result.results || []);
      const active = (result.results || []).filter((item: ProviderProbe) => item.status === "online").length;
      setMessage(`Oda tanıtımı tamamlandı: ${active} sağlayıcı bağlantısı başarılı.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Bağlantı testi tamamlanamadı.");
    } finally {
      setTesting(false);
      await refresh();
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const probeById = useMemo(
    () => new Map(probes.map((item) => [item.id, item])),
    [probes]
  );

  const onlineIds = new Set(probes.filter((item) => item.status === "online").map((item) => item.id));

  return (
    <div className="agent-control">
      <section className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">Çalışma odası</div>
            <div className="panel-subtitle">Tek görev yöneticisi, dört uzman ajan ve ortak görev bağlamı</div>
          </div>
          <span className="tag">AI ROOM TEAM</span>
        </div>
        <p className="agent-control-copy">
          İlk bağlantı testinde her sağlayıcıya oda tanıtımı ve kendi görev sınırları gönderilir.
          Bir sağlayıcı kota, kimlik doğrulama veya zaman aşımı hatası verirse ilgili ajan sıradaki
          kullanılabilir sağlayıcıya geçer.
        </p>
        <div className="agent-control-actions">
          <button className="primary-button" type="button" onClick={introduceRoom} disabled={testing}>
            {testing ? "Bağlantılar test ediliyor..." : "Odayı tanıt ve bağlantıları test et"}
          </button>
          <button className="secondary-button" type="button" onClick={() => void refresh()} disabled={loading}>
            {loading ? "Yenileniyor..." : "Durumu yenile"}
          </button>
        </div>
        {message && <div className="agent-control-message" role="status">{message}</div>}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">Ajan çalışma paneli</div>
            <div className="panel-subtitle">Görev dağıtımı ve uzmanlık sınırları</div>
          </div>
          <span className="tag">4 UZMAN AJAN</span>
        </div>
        <div className="agent-control-grid">
          {(data?.agents || []).map((agent) => {
            const candidates = (data?.providers || []).filter((provider) =>
              provider.roleAssignments.includes(agent.id)
            );
            const active = candidates.some((provider) => onlineIds.has(provider.id));
            const hasConfigured = candidates.some((provider) => provider.configured && provider.enabled);
            const hasPaidDisabled = candidates.some((provider) => provider.configured && !provider.enabled);
            return (
              <article className="agent-control-card" key={agent.id}>
                <div className="agent-control-card-head">
                  <strong>{agent.title}</strong>
                  <span className={active ? "live-state online" : hasConfigured ? "live-state pending" : "live-state offline"}>
                    {active ? "Aktif sağlayıcı var" : hasConfigured ? "Bağlantı test edilmedi" : hasPaidDisabled ? "Ücretli sağlayıcı kapalı" : "Sağlayıcı bekliyor"}
                  </span>
                </div>
                <div className="agent-control-role">{agent.responsibility}</div>
                <div className="agent-control-candidates">
                  {candidates.map((provider) => {
                    const probe = probeById.get(provider.id);
                    const status = probe?.status || (provider.configured ? (provider.enabled ? "pending" : "disabled") : "missing");
                    return (
                      <span className="agent-provider-chip" key={provider.id}>
                        {provider.label}: {status === "pending" ? "Test edilmedi" : statusLabel[status as ProviderProbe["status"]]}
                      </span>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">Model sağlayıcıları</div>
            <div className="panel-subtitle">Vercel Environment Variables üzerinden sunucu tarafında okunur</div>
          </div>
          <span className="tag">{data?.providers.filter((p) => p.configured).length ?? 0} anahtar tanımlı</span>
        </div>
        <div className="provider-status-list">
          {(data?.providers || []).map((provider) => {
            const probe = probeById.get(provider.id);
            const statusText = probe
              ? statusLabel[probe.status]
              : provider.configured
                ? (provider.enabled ? "Anahtar tanımlı · test bekliyor" : "Anahtar tanımlı · ücretli sağlayıcı kapalı")
                : "Anahtar tanımlı değil";
            const statusClass = probe?.status === "online"
              ? "online"
              : probe?.status === "error"
                ? "offline"
                : "pending";
            return (
              <div className="provider-status-row" key={provider.id}>
                <div className="provider-status-main">
                  <strong>{provider.label}</strong>
                  <span>{provider.model} · {provider.costClass === "paid" ? "Ücretli olabilir" : "Ücretsiz kota olabilir"}</span>
                </div>
                <div className={`live-state ${statusClass}`}>{statusText}</div>
                {probe?.durationMs !== undefined && <small>{probe.durationMs} ms</small>}
                {probe?.error && <small className="provider-error">{probe.error}</small>}
              </div>
            );
          })}
        </div>
        <p className="helper-text">
          Anahtarın tanımlı olması tek başına bağlantının veya kotanın çalıştığını kanıtlamaz.
          Yeşil durum yalnızca bu ekrandaki son gerçek testin başarılı olduğu anlamına gelir.
        </p>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">Ortak altyapı</div>
            <div className="panel-subtitle">Kalıcı hafıza ve proje araçları</div>
          </div>
        </div>
        <div className="infra-status-list">
          <div className="infra-status-row">
            <span>Supabase ortak hafızası</span>
            <strong className={data?.memory.configured ? "text-good" : "text-warning"}>
              {data?.memory.configured ? "Ortam değişkenleri hazır" : "Kurulum gerekli"}
            </strong>
          </div>
          <div className="infra-status-row">
            <span>GitHub sunucu erişimi</span>
            <strong className={data?.projectTools.githubConfigured ? "text-good" : "text-warning"}>
              {data?.projectTools.githubConfigured ? "Anahtar tanımlı" : "Henüz tanımlı değil"}
            </strong>
          </div>
          <div className="infra-status-row">
            <span>Vercel sunucu erişimi</span>
            <strong className={data?.projectTools.vercelConfigured ? "text-good" : "text-warning"}>
              {data?.projectTools.vercelConfigured ? "Anahtar tanımlı" : "Henüz tanımlı değil"}
            </strong>
          </div>
        </div>
        {!data?.memory.configured && (
          <p className="helper-text">
            Kalıcı hafıza için Supabase SQL şeması çalıştırılmalı ve SUPABASE_URL ile
            SUPABASE_SERVICE_ROLE_KEY Vercel'e eklenmeli.
          </p>
        )}
      </section>
    </div>
  );
}
