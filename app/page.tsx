"use client";

import { useEffect, useState, type FormEvent } from "react";

type Section = "Dashboard" | "Chat Room" | "Agents" | "Models" | "Projects";
type Provider = "gemini" | "openrouter";
type Message = { id: number; role: "assistant" | "user"; text: string; time: string };

const navigation: { name: Section; icon: string }[] = [
  { name: "Dashboard", icon: "⌂" },
  { name: "Chat Room", icon: "◌" },
  { name: "Agents", icon: "✳" },
  { name: "Models", icon: "◇" },
  { name: "Projects", icon: "▣" }
];

const agents = [
  { name: "Planner", role: "Görevleri analiz eder ve iş planı çıkarır.", icon: "⌘", specialty: "Planning" },
  { name: "Coder", role: "Kod taslakları ve özellik geliştirme.", icon: "‹/›", specialty: "Development" },
  { name: "Reviewer", role: "Kod kalitesi, güvenlik ve mantık kontrolü.", icon: "⌕", specialty: "Code review" },
  { name: "Tester", role: "Test senaryoları ve hata raporları.", icon: "✓", specialty: "Quality assurance" }
];

export default function Home() {
  const [activeSection, setActiveSection] = useState<Section>("Dashboard");
  const [provider, setProvider] = useState<Provider>("gemini");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      role: "assistant",
      text: "AI ROOM'a hoş geldin. Gemini veya OpenRouter sağlayıcısını seçip benimle sohbet edebilirsin.",
      time: "Şimdi"
    }
  ]);
  const [draft, setDraft] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [accessDraft, setAccessDraft] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sending, setSending] = useState(false);
  const [apiError, setApiError] = useState("");

  async function verifyAccess(code: string) {
    const value = code.trim();
    if (value.length < 24) {
      setApiError("Erişim kodu en az 24 karakter olmalı.");
      return;
    }

    setVerifying(true);
    setApiError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-ai-room-access-code": value
        },
        body: JSON.stringify({ action: "verify" })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Erişim doğrulanamadı.");

      setAccessCode(value);
      sessionStorage.setItem("ai-room-access-code", value);
      setUnlocked(true);
      setApiError("");
    } catch (error) {
      setApiError(error instanceof Error ? error.message : "Bağlantı kurulamadı.");
    } finally {
      setVerifying(false);
    }
  }

  useEffect(() => {
    const saved = sessionStorage.getItem("ai-room-access-code");
    if (saved) {
      setAccessDraft(saved);
      void verifyAccess(saved);
    }
    // Restore access for this browser tab only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    const history = messages.slice(-10).map((item) => ({
      role: item.role,
      text: item.text
    }));
    const now = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    setMessages((current) => [...current, { id: Date.now(), role: "user", text, time: now }]);
    setDraft("");
    setSending(true);
    setApiError("");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-ai-room-access-code": accessCode
        },
        body: JSON.stringify({ provider, message: text, history })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "AI yanıtı alınamadı.");

      setMessages((current) => [
        ...current,
        {
          id: Date.now() + 1,
          role: "assistant",
          text: data.reply,
          time: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })
        }
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Bir hata oluştu.";
      setApiError(reason);
      setMessages((current) => [
        ...current,
        {
          id: Date.now() + 2,
          role: "assistant",
          text: reason,
          time: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })
        }
      ]);
    } finally {
      setSending(false);
    }
  }

  const title = activeSection === "Dashboard" ? "Kontrol Merkezi" : activeSection;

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
            <div className="connection-title"><span className="connection-dot" />Korumalı oturum</div>
            <div className="connection-copy">Model anahtarları yalnızca sunucu tarafında kullanılır.</div>
          </div>
        </div>
      </aside>

      {!unlocked && (
        <div className="access-overlay">
          <form
            className="access-card"
            onSubmit={(event) => {
              event.preventDefault();
              void verifyAccess(accessDraft);
            }}
          >
            <div className="brand-mark access-mark">A</div>
            <div className="eyebrow">AI ROOM / SECURE ACCESS</div>
            <h2>Çalışma alanına giriş</h2>
            <p>Devam etmek için Vercel'de tanımladığın AI_ROOM_ACCESS_CODE değerini gir. Bu kod, Gemini veya OpenRouter API anahtarından farklıdır.</p>
            <input
              className="access-input"
              type="password"
              autoComplete="current-password"
              value={accessDraft}
              onChange={(event) => setAccessDraft(event.target.value)}
              placeholder="AI ROOM erişim kodu"
              aria-label="AI ROOM erişim kodu"
            />
            {apiError && <div className="api-error" role="alert">{apiError}</div>}
            <button className="primary-button access-submit" disabled={verifying || accessDraft.length < 24} type="submit">
              {verifying ? "Kontrol ediliyor..." : "Güvenli giriş"}
            </button>
            <div className="helper-text">Erişim kodunu sohbetlerde veya GitHub'da paylaşma.</div>
          </form>
        </div>
      )}

      <main className="main-area" id="main-content">
        <header className="topbar">
          <div>
            <div className="eyebrow">AI ROOM / WORKSPACE</div>
            <h1 className="page-title">{title}</h1>
          </div>
          <div className="top-actions">
            <div className="status-pill"><span className="status-dot" /> Korumalı bağlantı</div>
            <div className="user-pill"><span className="avatar">Y</span> YanlisDegil</div>
          </div>
        </header>

        {activeSection === "Dashboard" && (
          <>
            <div className="welcome-row">
              <div>
                <div className="eyebrow">GENEL BAKIŞ</div>
                <div className="welcome-copy">Yapay zekâ ekibinin, modellerinin ve projelerinin durumunu tek yerden takip et.</div>
              </div>
              <button className="primary-button" onClick={() => setActiveSection("Chat Room")} type="button">＋ Yeni sohbet başlat</button>
            </div>
            <section className="stats-grid" aria-label="Sistem özeti">
              <div className="stat-card"><div className="stat-label">Tanımlı ajan</div><div className="stat-value">04</div><div className="stat-note">Dört uzman rolü hazır</div></div>
              <div className="stat-card"><div className="stat-label">Model sağlayıcısı</div><div className="stat-value">02</div><div className="stat-note">Gemini ve OpenRouter desteği</div></div>
              <div className="stat-card"><div className="stat-label">Aktif proje</div><div className="stat-value">01</div><div className="stat-note">AI ROOM çalışma alanı</div></div>
              <div className="stat-card"><div className="stat-label">Çalışan görev</div><div className="stat-value">01</div><div className="stat-note">Sohbet isteği gönderilebilir</div></div>
            </section>
            <div className="content-grid">
              <section className="panel">
                <div className="panel-header">
                  <div><div className="panel-title">Uzman ajanlar</div><div className="panel-subtitle">AI ROOM ekibindeki roller</div></div>
                  <button className="text-link" onClick={() => setActiveSection("Agents")} type="button">Tümünü gör →</button>
                </div>
                <div className="agent-list">
                  {agents.map((agent) => (
                    <div className="agent-row" key={agent.name}>
                      <div className="agent-icon">{agent.icon}</div>
                      <div className="agent-info"><div className="agent-name">{agent.name}</div><div className="agent-role">{agent.role}</div></div>
                      <div className="agent-state">Hazır</div>
                    </div>
                  ))}
                </div>
              </section>
              <section className="panel">
                <div className="panel-header"><div><div className="panel-title">Sağlayıcılar</div><div className="panel-subtitle">Sunucu tarafı bağlantıları</div></div></div>
                <div className="activity-list">
                  <div className="activity-item"><span className="activity-mark" /><div><div className="activity-title">Gemini API</div><div className="activity-time">Vercel anahtarı bekleniyor</div></div></div>
                  <div className="activity-item"><span className="activity-mark" /><div><div className="activity-title">OpenRouter API</div><div className="activity-time">Vercel anahtarı bekleniyor</div></div></div>
                  <div className="activity-item"><span className="activity-mark" /><div><div className="activity-title">Erişim kodu koruması</div><div className="activity-time">Sunucu tarafında etkin</div></div></div>
                </div>
              </section>
            </div>
          </>
        )}

        {activeSection === "Chat Room" && (
          <section className="panel chat-panel">
            <div className="panel-header">
              <div><div className="panel-title">Ortak sohbet odası</div><div className="panel-subtitle">Mesajlar şu anda bu tarayıcı oturumunda tutulur.</div></div>
              <select className="provider-select" value={provider} onChange={(event) => setProvider(event.target.value as Provider)} aria-label="AI sağlayıcısı">
                <option value="gemini">Gemini</option>
                <option value="openrouter">OpenRouter Free</option>
              </select>
            </div>
            <div className="chat-intro">Seçtiğin sağlayıcıya güvenli sunucu bağlantısı üzerinden mesaj gönderilir. API anahtarların tarayıcıya aktarılmaz.</div>
            <div className="message-list" aria-live="polite">
              {messages.map((message) => (
                <div className={`message ${message.role === "user" ? "user" : ""}`} key={message.id}>
                  <div className="message-avatar">{message.role === "user" ? "Y" : "AI"}</div>
                  <div><div className="message-bubble">{message.text}</div><div className="message-meta">{message.role === "user" ? "Sen" : "AI ROOM"} · {message.time}</div></div>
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
                disabled={sending}
              />
              <button className="primary-button" type="submit" disabled={sending || !draft.trim()}>
                {sending ? "Yanıt bekleniyor..." : "Gönder ↗"}
              </button>
            </form>
            {apiError && <div className="api-error" role="alert">{apiError}</div>}
            <div className="helper-text">Mesaj geçmişi şu an yalnızca bu oturumda tutulur. API anahtarlarını bu ekrana yazma.</div>
          </section>
        )}

        {activeSection === "Agents" && (
          <section>
            <div className="welcome-row"><div className="welcome-copy">Her ajan tek bir uzmanlık alanına sahip olacak. Ajanlar şimdilik ayrı ayrı çalıştırılmıyor.</div><span className="tag">4 AJAN</span></div>
            <div className="cards-grid">
              {agents.map((agent) => (
                <article className="agent-card" key={agent.name}>
                  <div className="agent-card-top"><div className="agent-icon">{agent.icon}</div><span className="tag">Tanımlı</span></div>
                  <h3>{agent.name}</h3><p>{agent.role}</p>
                  <div style={{ marginTop: 15 }}><span className="tag">{agent.specialty}</span></div>
                </article>
              ))}
            </div>
          </section>
        )}

        {activeSection === "Models" && (
          <section>
            <div className="welcome-copy" style={{ marginBottom: 18 }}>Sohbet odasında iki sağlayıcı arasında geçiş yapabilirsin. API anahtarları Vercel'de tutulur.</div>
            <div className="cards-grid">
              <article className="model-card"><span className="tag">SAĞLAYICI 01</span><h3>Google Gemini</h3><p>Gemini API üzerinden sohbet yanıtları.</p><button className="secondary-button" type="button" onClick={() => { setProvider("gemini"); setActiveSection("Chat Room"); }}>Gemini ile sohbet et</button></article>
              <article className="model-card"><span className="tag">SAĞLAYICI 02</span><h3>OpenRouter</h3><p>Ücretsiz model yönlendiricisi varsayılanı.</p><button className="secondary-button" type="button" onClick={() => { setProvider("openrouter"); setActiveSection("Chat Room"); }}>OpenRouter ile sohbet et</button></article>
            </div>
          </section>
        )}

        {activeSection === "Projects" && (
          <section>
            <div className="project-box">
              <div className="eyebrow">BAĞLI GITHUB PROJESİ</div>
              <h2 style={{ fontSize: 19, margin: "12px 0 7px" }}>AI-ROOM</h2>
              <p className="welcome-copy" style={{ marginBottom: 13 }}>AI ROOM uygulamasının kaynak kodu için ayrılmış depo.</p>
              <a className="project-url" href="https://github.com/YanlisDegil/AI-ROOM" target="_blank" rel="noreferrer">github.com/YanlisDegil/AI-ROOM ↗</a>
              <div style={{ marginTop: 17 }}><span className="tag">Public repository</span></div>
            </div>
          </section>
        )}

        <footer className="helper-text" style={{ marginTop: 25 }}>AI ROOM · Model bağlantıları sunucu tarafında · Gizli anahtarlar istemciye gönderilmez.</footer>
      </main>
    </div>
  );
}
