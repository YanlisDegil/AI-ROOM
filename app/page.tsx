"use client";

import { useState, type FormEvent } from "react";

type Section = "Dashboard" | "Chat Room" | "Agents" | "Models" | "Projects";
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

const initialMessages: Message[] = [
  {
    id: 1,
    role: "assistant",
    text: "AI ROOM'a hoş geldin. Burası farklı yapay zekâ modellerini ve uzman ajanları aynı çalışma alanında buluşturacağımız merkez. Şu anda arayüz demo modunda; Gemini ve OpenRouter bağlantıları henüz kurulmadı.",
    time: "Şimdi"
  }
];

export default function Home() {
  const [activeSection, setActiveSection] = useState<Section>("Dashboard");
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [draft, setDraft] = useState("");

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;

    const now = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    setMessages((current) => [
      ...current,
      { id: Date.now(), role: "user", text, time: now },
      {
        id: Date.now() + 1,
        role: "assistant",
        text: "Mesajın demo odasına eklendi. Gerçek model yanıtları için sonraki geliştirme aşamasında Gemini ve OpenRouter API bağlantılarını güvenli sunucu tarafında kuracağız.",
        time: now
      }
    ]);
    setDraft("");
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
            <div className="connection-title"><span className="connection-dot" />Demo ortamı</div>
            <div className="connection-copy">Arayüz hazır. AI sağlayıcıları ve veritabanı henüz bağlanmadı.</div>
          </div>
        </div>
      </aside>

      <a className="skip-link" href="#main-content">Ana içeriğe geç</a>
      <main className="main-area" id="main-content">
        <header className="topbar">
          <div>
            <div className="eyebrow">AI ROOM / WORKSPACE</div>
            <h1 className="page-title">{title}</h1>
          </div>
          <div className="top-actions">
            <div className="status-pill"><span className="status-dot" /> Sağlayıcılar beklemede</div>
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
              <div className="stat-card"><div className="stat-label">Bağlı model sağlayıcısı</div><div className="stat-value">00</div><div className="stat-note">API bağlantısı bekleniyor</div></div>
              <div className="stat-card"><div className="stat-label">Aktif proje</div><div className="stat-value">01</div><div className="stat-note">AI ROOM çalışma alanı</div></div>
              <div className="stat-card"><div className="stat-label">Çalışan görev</div><div className="stat-value">00</div><div className="stat-note">Henüz ajan çalıştırılmadı</div></div>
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
                      <div className="agent-state">Kurulum bekliyor</div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="panel">
                <div className="panel-header">
                  <div><div className="panel-title">Başlangıç durumu</div><div className="panel-subtitle">İlk geliştirme adımları</div></div>
                </div>
                <div className="activity-list">
                  <div className="activity-item"><span className="activity-mark" /><div><div className="activity-title">GitHub deposu oluşturuldu</div><div className="activity-time">Tamamlandı</div></div></div>
                  <div className="activity-item"><span className="activity-mark" /><div><div className="activity-title">Arayüz iskeleti hazırlanıyor</div><div className="activity-time">İlk sürüm</div></div></div>
                  <div className="activity-item"><span className="activity-mark" /><div><div className="activity-title">Model bağlantıları</div><div className="activity-time">Sonraki aşama</div></div></div>
                  <div className="activity-item"><span className="activity-mark" /><div><div className="activity-title">Supabase ve GitHub otomasyonu</div><div className="activity-time">Planlandı</div></div></div>
                </div>
              </section>
            </div>
          </>
        )}

        {activeSection === "Chat Room" && (
          <section className="panel chat-panel">
            <div className="panel-header">
              <div><div className="panel-title">Ortak sohbet odası</div><div className="panel-subtitle">Mesajlar bu prototipte yalnızca tarayıcı durumunda tutulur.</div></div>
              <span className="tag">DEMO MODE</span>
            </div>
            <div className="chat-intro">Görevini yaz; ilerleyen sürümlerde Orchestrator bunu Planner, Coder, Reviewer ve Tester ajanlarına dağıtacak. Şimdilik gerçek AI çağrısı yapılmıyor.</div>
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
              <input className="chat-input" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="AI ekibine bir görev yaz..." aria-label="Mesajın" />
              <button className="primary-button" type="submit">Gönder ↗</button>
            </form>
            <div className="helper-text">Demo mesajları kalıcı olarak kaydedilmez. API anahtarlarını bu ekrana yazma.</div>
          </section>
        )}

        {activeSection === "Agents" && (
          <section>
            <div className="welcome-row"><div className="welcome-copy">Her ajan tek bir uzmanlık alanına sahip olacak. Model atamaları henüz yapılmadı.</div><span className="tag">4 AJAN</span></div>
            <div className="cards-grid">
              {agents.map((agent) => (
                <article className="agent-card" key={agent.name}>
                  <div className="agent-card-top"><div className="agent-icon">{agent.icon}</div><span className="tag">Beklemede</span></div>
                  <h3>{agent.name}</h3><p>{agent.role}</p>
                  <div style={{ marginTop: 15 }}><span className="tag">{agent.specialty}</span></div>
                </article>
              ))}
            </div>
          </section>
        )}

        {activeSection === "Models" && (
          <section>
            <div className="welcome-copy" style={{ marginBottom: 18 }}>Farklı sağlayıcıların modellerini ajanlara atayacağız. Henüz hiçbir API anahtarı veya model bağlantısı eklenmedi.</div>
            <div className="cards-grid">
              <article className="model-card"><span className="tag">SAĞLAYICI 01</span><h3>Google Gemini</h3><p>Planlama ve test görevleri için model sağlayıcısı.</p><button className="secondary-button" type="button" disabled>Bağlantı sonraki aşamada</button></article>
              <article className="model-card"><span className="tag">SAĞLAYICI 02</span><h3>OpenRouter</h3><p>Farklı model ailelerini tek bir API üzerinden kullanma.</p><button className="secondary-button" type="button" disabled>Bağlantı sonraki aşamada</button></article>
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

        <footer className="helper-text" style={{ marginTop: 25 }}>AI ROOM · İlk arayüz prototipi · Gerçek sağlayıcı bağlantıları henüz etkin değil.</footer>
      </main>
    </div>
  );
}
