"use client";

import { useEffect, useState, type FormEvent } from "react";
import AgentControlPanel from "@/components/AgentControlPanel";

type Section = "Dashboard" | "Chat Room" | "Agents" | "Models" | "Projects";
type Message = { id: string; role: "assistant" | "user"; text: string; time: string };
type AgentRun = {
  agent: string;
  status: "completed" | "failed";
  providerLabel?: string;
  model?: string;
  durationMs: number;
  error?: string;
};

const navigation: { name: Section; icon: string }[] = [
  { name: "Dashboard", icon: "⌂" },
  { name: "Chat Room", icon: "◌" },
  { name: "Agents", icon: "✳" },
  { name: "Models", icon: "◇" },
  { name: "Projects", icon: "▣" }
];

const roles = [
  { name: "Planner", description: "İsteği analiz eder, görev planı ve kabul ölçütleri çıkarır." },
  { name: "Coder", description: "Plan doğrultusunda çözüm ve kod taslağı üretir." },
  { name: "Reviewer", description: "Çelişki, güvenlik ve kalite incelemesi yapar." },
  { name: "Tester", description: "Test senaryoları üretir; çalıştırılmayan testleri açıkça belirtir." }
];

const providers = [
  { name: "Google Gemini", model: "gemini-3.8-flash", role: "Planlama ve inceleme" },
  { name: "DeepSeek", model: "deepseek-flash", role: "Kod geliştirme ve yedek" },
  { name: "Groq", model: "openai/gpt-oss-120b", role: "Hızlı test ve yedek" },
  { name: "OpenRouter", model: "openrouter/free", role: "Genel yedek" },
  { name: "OpenAI API", model: "gpt-6-luna", role: "Ek yedek sağlayıcı" },
  { name: "Ollama Cloud", model: "gemma4:31b", role: "Ek yedek sağlayıcı" }
];

function currentTime() {
  return new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
}

export default function Home() {
  const [activeSection, setActiveSection] = useState<Section>("Dashboard");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "AI ROOM ortak çalışma odasına hoş geldin. Mesajını gönderdiğinde Orchestrator görevi dört uzmana dağıtır; sonuçları denetleyip tek cevapta birleştirir.",
      time: "Şimdi"
    }
  ]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [historyLoading, setHistoryLoading] = useState(true);
  const [systemNotice, setSystemNotice] = useState("");
  const [lastAgentRuns, setLastAgentRuns] = useState<AgentRun[]>([]);
  const [degraded, setDegraded] = useState(false);

  useEffect(() => {
    try {
      const roomFromLink = new URLSearchParams(window.location.search).get("room");
      const validRoomLink = roomFromLink && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roomFromLink)
        ? roomFromLink
        : null;
      const existing = localStorage.getItem("ai-room-session-id");
      const id = validRoomLink || existing || crypto.randomUUID();
      localStorage.setItem("ai-room-session-id", id);
      setSessionId(id);
    } catch {
      setSystemNotice("Tarayıcı oturumu oluşturulamadı. Gizli mod veya yerel depolama ayarlarını kontrol et.");
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    async function restoreHistory() {
      setHistoryLoading(true);
      try {
        const response = await fetch(`/api/chat?sessionId=${encodeURIComponent(sessionId)}`, { cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Sohbet geçmişi yüklenemedi.");
        if (!cancelled && Array.isArray(data.messages) && data.messages.length) {
          setMessages(data.messages.map((item: { role: "user" | "assistant"; text: string }, index: number) => ({
            id: `history-${index}`,
            role: item.role,
            text: item.text,
            time: ""
          })));
        }
      } catch (error) {
        if (!cancelled) {
          setSystemNotice(error instanceof Error ? error.message : "Ortak hafıza bağlantısı kurulamadı.");
        }
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    }
    void restoreHistory();
    return () => { cancelled = true; };
  }, [sessionId]);

  async function shareRoom() {
    if (!sessionId) return;
    const link = new URL(window.location.href);
    link.searchParams.set("room", sessionId);
    try {
      await navigator.clipboard.writeText(link.toString());
      setSystemNotice("Oda bağlantısı kopyalandı. Bu bağlantıya sahip olanlar oda geçmişine erişebilir; yalnızca güvendiğin cihazlarda aç.");
    } catch {
      setSystemNotice("Bağlantı kopyalanamadı. Tarayıcı adres çubuğundaki ?room= kimliğini kullanabilirsin.");
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    if (!sessionId) {
      setSystemNotice("Oda oturumu henüz hazır değil. Sayfayı yenileyip tekrar dene.");
      return;
    }

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      text,
      time: currentTime()
    };
    setMessages((current) => [...current, userMessage]);
    setDraft("");
    setSending(true);
    setSystemNotice("");
    setLastAgentRuns([]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: text })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "AI ROOM yanıt üretemedi.");

      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: data.reply || "Ajanlar boş yanıt döndürdü.",
          time: currentTime()
        }
      ]);
      setLastAgentRuns(Array.isArray(data.agents) ? data.agents : []);
      setDegraded(Boolean(data.degraded));
      setSystemNotice(
        data.memorySaved
          ? "Yanıt tamamlandı ve ortak hafızaya kaydedildi."
          : "Yanıt geldi ancak ajan kayıtlarının tamamı hafızaya kaydedilemedi."
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Bilinmeyen bir hata oluştu.";
      setSystemNotice(reason);
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: `İstek tamamlanamadı: ${reason}`,
          time: currentTime()
        }
      ]);
    } finally {
      setSending(false);
    }
  }

  const title = activeSection === "Dashboard" ? "Kontrol Merkezi" : activeSection;
  const completedAgents = lastAgentRuns.filter((run) => run.status === "completed").length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">A</div>
          <div>
            <div className="brand-name">AI ROOM</div>
            <div className="brand-sub">MULTI-AGENT WORKSPACE</div>
          </div>
        </div>
        <div className="nav-label">Çalışma alanı</div>
        <nav className="nav-list" aria-label="Ana menü">
          {navigation.map((item) => (
            <button
              className={`nav-button ${activeSection === item.name ? "active" : ""}`}
              key={item.name}
              onClick={() => setActiveSection(item.name)}
              type="button"
              aria-current={activeSection === item.name ? "page" : undefined}
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span className="nav-text">{item.name}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="connection-card">
            <div className="connection-title"><span className="connection-dot" />Otomatik görev yöneticisi</div>
            <div className="connection-copy">Kullanılabilir sağlayıcılar sırayla denenir. Anahtarlar yalnızca sunucuda tutulur.</div>
          </div>
        </div>
      </aside>

      <main className="main-area" id="main-content">
        <header className="topbar">
          <div>
            <div className="eyebrow">AI ROOM / WORKSPACE</div>
            <h1 className="page-title">{title}</h1>
          </div>
          <div className="top-actions">
            <div className="status-pill"><span className="status-dot" /> Otomatik model yönlendirme</div>
            <div className="user-pill"><span className="avatar">A</span> AI ROOM</div>
          </div>
        </header>

        {activeSection === "Dashboard" && (
          <>
            <div className="welcome-row">
              <div>
                <div className="eyebrow">GENEL BAKIŞ</div>
                <div className="welcome-copy">Tek görev yöneticisi; planlama, kodlama, inceleme ve test için dört uzman ajanı koordine eder.</div>
              </div>
              <button className="primary-button" onClick={() => setActiveSection("Chat Room")} type="button">＋ Yeni görev başlat</button>
            </div>
            <section className="stats-grid" aria-label="Sistem özeti">
              <div className="stat-card"><div className="stat-label">Uzman ajan</div><div className="stat-value">04</div><div className="stat-note">Planner · Coder · Reviewer · Tester</div></div>
              <div className="stat-card"><div className="stat-label">Sağlayıcı adayı</div><div className="stat-value">06</div><div className="stat-note">Rol bazlı otomatik yedekleme</div></div>
              <div className="stat-card"><div className="stat-label">Ortak oda</div><div className="stat-value">01</div><div className="stat-note">Oturum bazlı kalıcı geçmiş</div></div>
              <div className="stat-card"><div className="stat-label">Son görev</div><div className="stat-value">{lastAgentRuns.length ? `${completedAgents}/4` : "—"}</div><div className="stat-note">{lastAgentRuns.length ? "Başarıyla yanıt veren ajan" : "Henüz görev çalıştırılmadı"}</div></div>
            </section>
            {lastAgentRuns.length > 0 && (
              <section className="panel dashboard-last-runs">
                <div className="panel-header">
                  <div><div className="panel-title">Son görev sonucu</div><div className="panel-subtitle">Ajan bazında son çalışma</div></div>
                  <span className={degraded ? "live-state pending" : "live-state online"}>{degraded ? "Kısmi yanıt" : "4/4 görev tamamlandı"}</span>
                </div>
                <div className="agent-list">
                  {lastAgentRuns.map((run) => (
                    <div className="agent-row" key={run.agent}>
                      <div className="agent-info"><div className="agent-name">{run.agent}</div><div className="agent-role">{run.providerLabel || "Sağlayıcı yok"} · {run.model || "Model yok"} · {run.durationMs} ms</div></div>
                      <div className={`live-state ${run.status === "completed" ? "online" : "offline"}`}>{run.status === "completed" ? "Tamamlandı" : "Hata"}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}
            <div className="content-grid">
              <section className="panel">
                <div className="panel-header">
                  <div><div className="panel-title">Uzman ajanlar</div><div className="panel-subtitle">Tek yönetici, kontrollü görev sırası</div></div>
                  <button className="text-link" onClick={() => setActiveSection("Agents")} type="button">Canlı panel →</button>
                </div>
                <div className="agent-list">
                  {roles.map((agent) => (
                    <div className="agent-row" key={agent.name}>
                      <div className="agent-icon">{agent.name.slice(0, 1)}</div>
                      <div className="agent-info"><div className="agent-name">{agent.name}</div><div className="agent-role">{agent.description}</div></div>
                      <div className="agent-state">Görev rolü</div>
                    </div>
                  ))}
                </div>
              </section>
              <section className="panel">
                <div className="panel-header"><div><div className="panel-title">Çalışma kuralları</div><div className="panel-subtitle">Tutarlı sonuç üretimi</div></div></div>
                <div className="activity-list">
                  <div className="activity-item"><span className="activity-mark" /><div><div className="activity-title">Ortak bağlam</div><div className="activity-time">Her ajan aynı oda geçmişini ve ilgili önceki çıktıları alır.</div></div></div>
                  <div className="activity-item"><span className="activity-mark" /><div><div className="activity-title">Yedek sağlayıcı</div><div className="activity-time">Kota, yetki veya zaman aşımında sıradaki sağlayıcı denenir.</div></div></div>
                  <div className="activity-item"><span className="activity-mark" /><div><div className="activity-title">Sonuç denetimi</div><div className="activity-time">Reviewer ve Tester çıktıları nihai cevapta dikkate alınır.</div></div></div>
                </div>
              </section>
            </div>
          </>
        )}

        {activeSection === "Chat Room" && (
          <section className="panel chat-panel">
            <div className="panel-header">
              <div><div className="panel-title">Ortak sohbet odası</div><div className="panel-subtitle">Ajanlar kullanıcı isteğini tek görev olarak paylaşır.</div></div>
              <div className="chat-header-actions">
                <span className="tag">OTOMATİK YÖNLENDİRME</span>
                <button className="secondary-button" type="button" onClick={shareRoom} disabled={!sessionId}>Oda bağlantısını kopyala</button>
              </div>
            </div>
            <div className="chat-intro">
              Mesajın önce Planner'a gider. Coder çözüm üretir; Reviewer ve Tester paralel kontrol yapar.
              Bir sağlayıcı yanıt vermezse sistem rol için sıradaki API sağlayıcısını dener.
            </div>
            {historyLoading && <div className="helper-text">Ortak sohbet geçmişi yükleniyor...</div>}
            <div className="message-list" aria-live="polite">
              {messages.map((message) => (
                <div className={`message ${message.role === "user" ? "user" : ""}`} key={message.id}>
                  <div className="message-avatar">{message.role === "user" ? "Y" : "AI"}</div>
                  <div>
                    <div className="message-bubble">{message.text}</div>
                    <div className="message-meta">{message.role === "user" ? "Sen" : "AI ROOM"}{message.time ? ` · ${message.time}` : ""}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="chat-spacer" />
            <form className="chat-form" onSubmit={sendMessage}>
              <input
                className="chat-input"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="AI ekibine bir görev yaz..."
                aria-label="Mesajın"
                maxLength={4000}
                disabled={sending || !sessionId}
              />
              <button className="primary-button" type="submit" disabled={sending || !draft.trim() || !sessionId}>
                {sending ? "Ajanlar çalışıyor..." : "Gönder ↗"}
              </button>
            </form>
            {lastAgentRuns.length > 0 && (
              <div className="last-agent-strip">
                {lastAgentRuns.map((run) => (
                  <div className="last-agent-chip" key={run.agent}>
                    <span className={run.status === "completed" ? "status-dot success" : "status-dot error"} />
                    {run.agent}: {run.status === "completed" ? run.providerLabel || "Tamamlandı" : "Yedekler başarısız"}
                  </div>
                ))}
              </div>
            )}
            {systemNotice && <div className="api-error" role="status">{systemNotice}</div>}
            <div className="helper-text">
              Aynı tarayıcıdaki oda geçmişi Supabase'de saklanır. Başka cihazlarla senkronizasyon için güvenli kullanıcı oturumu eklenmelidir.
            </div>
          </section>
        )}

        {activeSection === "Agents" && <AgentControlPanel />}

        {activeSection === "Models" && (
          <section>
            <div className="welcome-copy" style={{ marginBottom: 18 }}>Ajan yöneticisi bu sağlayıcıları rol önceliğine göre dener. Çalışan sağlayıcılar için Agents bölümündeki bağlantı testini kullan.</div>
            <div className="cards-grid">
              {providers.map((provider) => (
                <article className="model-card" key={provider.name}>
                  <span className="tag">SAĞLAYICI</span>
                  <h3>{provider.name}</h3>
                  <p>Varsayılan model: {provider.model}</p>
                  <p>Öncelikli kullanım: {provider.role}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        {activeSection === "Projects" && (
          <section>
            <div className="project-box">
              <div className="eyebrow">BAĞLI GITHUB PROJESİ</div>
              <h2 style={{ fontSize: 19, margin: "12px 0 7px" }}>AI-ROOM</h2>
              <p className="welcome-copy" style={{ marginBottom: 13 }}>Kaynak kod için ayrılmış tek depo. Uygulama içinden gerçek GitHub/Vercel işlemleri, kısıtlı sunucu entegrasyonu ve onay akışı tamamlandıktan sonra etkinleşecek.</p>
              <a className="project-url" href="https://github.com/YanlisDegil/AI-ROOM" target="_blank" rel="noreferrer">github.com/YanlisDegil/AI-ROOM ↗</a>
              <div style={{ marginTop: 17 }}><span className="tag">Public repository</span></div>
              <div style={{ marginTop: 14 }}><a className="project-url" href="https://ai-room-cengiz6.vercel.app" target="_blank" rel="noreferrer">Vercel uygulaması ↗</a></div>
            </div>
          </section>
        )}

        <footer className="helper-text" style={{ marginTop: 25 }}>AI ROOM · API anahtarları sunucu tarafında · Proje değişiklikleri onay akışından geçer.</footer>
      </main>
    </div>
  );
}
