"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { AuthChangeEvent, Session, SupabaseClient } from "@supabase/supabase-js";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import AgentControlPanel from "@/components/AgentControlPanel";
import LiveView, { type LiveAgent } from "@/components/LiveView";
import UltronAvatar from "@/components/UltronAvatar";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Section = "Dashboard" | "Chat Room" | "Live View" | "Agents" | "Models" | "Projects";
type Reasoning = "low" | "medium" | "high" | "very-high";
type Message = {
  id: string;
  role: "assistant" | "user";
  text: string;
  time?: string;
  attachments?: string[];
};
type RoomSession = { id: string; title: string; updated_at: string };
type AgentRun = {
  agent: string;
  status: "queued" | "running" | "completed" | "failed" | "skipped";
  provider?: string;
  providerLabel?: string;
  model?: string;
  durationMs?: number;
  error?: string;
};
type ProviderInfo = {
  id: string;
  label: string;
  configured: boolean;
  enabled: boolean;
  costClass: "free-tier" | "potentially-paid";
  model: string;
};

const navigation: { name: Section; icon: string }[] = [
  { name: "Dashboard", icon: "⌂" },
  { name: "Chat Room", icon: "◌" },
  { name: "Live View", icon: "◈" },
  { name: "Agents", icon: "✳" },
  { name: "Models", icon: "◇" },
  { name: "Projects", icon: "▣" }
];

const agentDetails: Record<string, { title: string; task: string }> = {
  ULTRON: { title: "ULTRON", task: "Yönetici zekâ · görev dağıtımı" },
  Planner: { title: "Planner", task: "Planlama ve kabul ölçütleri" },
  Coder: { title: "Coder", task: "Çözüm ve kod geliştirme" },
  Reviewer: { title: "Reviewer", task: "Kalite ve güvenlik denetimi" },
  Tester: { title: "Tester", task: "Test ve doğrulama" }
};

function clock() {
  return new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
}

function formatElapsed(ms: number) {
  const total = Math.floor(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function roleForMessage(role: Message["role"]) {
  return role === "user" ? "Sen" : "ULTRON";
}

function IntroMessage() {
  return (
    <div className="welcome-message">
      <UltronAvatar size="small" />
      <div>
        <strong>ULTRON çevrimiçi.</strong>
        <p>Talimatını bekliyorum. İsteğini alacağım, görevleri uzman ajanlara dağıtacağım ve denetlenmiş tek bir cevap sunacağım.</p>
      </div>
    </div>
  );
}

export default function Home() {
  const [activeSection, setActiveSection] = useState<Section>("Dashboard");
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");

  const [sessions, setSessions] = useState<RoomSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [sessionBusy, setSessionBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [reasoning, setReasoning] = useState<Reasoning>("medium");
  const [sending, setSending] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [phase, setPhase] = useState("ULTRON görevi bekliyor");
  const [systemNotice, setSystemNotice] = useState("");
  const [agentRuns, setAgentRuns] = useState<AgentRun[]>([]);
  const [providerInventory, setProviderInventory] = useState<ProviderInfo[]>([]);
  const [degraded, setDegraded] = useState(false);
  const [testingProviders, setTestingProviders] = useState(false);
  const [fileError, setFileError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const cancelStreamRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("auth");
    if (!result) return;

    if (result === "verified") {
      setAuthMode("signin");
      setAuthError("");
      setAuthMessage("E-posta adresin doğrulandı. Artık giriş yapabilirsin.");
    } else if (result === "verification-failed" || result === "invalid-link") {
      setAuthError("E-posta doğrulama bağlantısı geçersiz veya süresi dolmuş. Yeni bir doğrulama e-postası iste.");
    } else if (result === "verification-error") {
      setAuthError("E-posta doğrulaması tamamlanamadı. Birkaç dakika sonra yeniden dene.");
    }

    url.searchParams.delete("auth");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  useEffect(() => {
    try {
      const client = getSupabaseBrowserClient();
      setSupabase(client);
      void client.auth.getSession().then((result: { data: { session: Session | null }; error: unknown }) => {
        if (result.error) {
          setAuthError(result.error instanceof Error ? `Supabase oturumu okunamadı: ${result.error.message}` : "Supabase oturumu okunamadı.");
        }
        setSession(result.data.session);
        setAuthReady(true);
      }).catch((error: unknown) => {
        const detail = error instanceof Error ? error.message : "Bilinmeyen bağlantı hatası.";
        setAuthConfigured(true);
        setAuthError(`Supabase sunucusuna bağlanılamadı: ${detail}`);
        setAuthReady(true);
      });
      const { data: listener } = client.auth.onAuthStateChange((_event: AuthChangeEvent, newSession: Session | null) => {
        setSession(newSession);
        setAuthReady(true);
      });
      return () => listener.subscription.unsubscribe();
    } catch (error) {
      const hasUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
      const hasKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
      setAuthConfigured(hasUrl && hasKey);
      setAuthError(error instanceof Error ? error.message : "Supabase istemcisi başlatılamadı.");
      setAuthReady(true);
    }
  }, []);

  const refreshSessions = useCallback(async () => {
    const response = await fetch("/api/chat/sessions", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Sohbet listesi alınamadı.");
    setSessions(data.sessions || []);
    return (data.sessions || []) as RoomSession[];
  }, []);

  const createSession = useCallback(async () => {
    setSessionBusy(true);
    try {
      const response = await fetch("/api/chat/sessions", { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Yeni sohbet oluşturulamadı.");
      const next = data.session as RoomSession;
      setSessions((current) => [next, ...current.filter((item) => item.id !== next.id)]);
      setActiveSessionId(next.id);
      setMessages([]);
      setAgentRuns([]);
      setPhase("ULTRON yeni görev bekliyor");
      setSystemNotice("");
      setActiveSection("Chat Room");
    } catch (error) {
      setSystemNotice(error instanceof Error ? error.message : "Yeni sohbet oluşturulamadı.");
    } finally {
      setSessionBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setSessions([]);
      setActiveSessionId("");
      setMessages([]);
      return;
    }
    let cancelled = false;
    void refreshSessions().then((items) => {
      if (cancelled) return;
      if (items.length) setActiveSessionId((current) => current || items[0].id);
      else void createSession();
    }).catch((error) => {
      if (!cancelled) setSystemNotice(error instanceof Error ? error.message : "Sohbetler yüklenemedi.");
    });
    return () => { cancelled = true; };
  }, [session?.user?.id, refreshSessions, createSession]);

  useEffect(() => {
    if (!session?.user || !activeSessionId) return;
    let cancelled = false;
    setSessionBusy(true);
    void fetch(`/api/chat?sessionId=${encodeURIComponent(activeSessionId)}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Sohbet geçmişi yüklenemedi.");
        return data.messages || [];
      })
      .then((items) => {
        if (cancelled) return;
        setMessages(items.map((item: { role: "user" | "assistant"; text: string; createdAt?: string }, index: number) => ({
          id: `history-${index}-${item.createdAt || ""}`,
          role: item.role,
          text: item.text,
          time: item.createdAt ? new Date(item.createdAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : ""
        })));
      })
      .catch((error) => {
        if (!cancelled) setSystemNotice(error instanceof Error ? error.message : "Sohbet geçmişi yüklenemedi.");
      })
      .finally(() => { if (!cancelled) setSessionBusy(false); });
    return () => { cancelled = true; };
  }, [session?.user?.id, activeSessionId]);

  useEffect(() => {
    if (!sending || startedAt === null) return;
    const update = () => setElapsed(Date.now() - startedAt);
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [sending, startedAt]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  useEffect(() => {
    if (!session?.user) return;
    void fetch("/api/agents/status", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => setProviderInventory(data.providers || []))
      .catch(() => {});
  }, [session?.user?.id]);

  async function resendConfirmationEmail() {
    if (!supabase || authBusy) return;
    const email = authEmail.trim();
    if (!email) {
      setAuthError("Önce e-posta adresini yaz.");
      return;
    }
    setAuthBusy(true);
    setAuthError("");
    setAuthMessage("");
    try {
      const redirectBase = (process.env.NEXT_PUBLIC_AUTH_REDIRECT_URL || "https://ai-room-auth.vercel.app").replace(/\/+$/, "");
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${redirectBase}/` }
      });
      if (error) throw error;
      setAuthMessage("Yeni doğrulama e-postası istendi. Gelen kutunu ve gereksiz e-posta klasörünü kontrol et.");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Doğrulama e-postası yeniden gönderilemedi.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || authBusy) return;
    setAuthBusy(true);
    setAuthError("");
    setAuthMessage("");
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
          options: {
            emailRedirectTo: `${(process.env.NEXT_PUBLIC_AUTH_REDIRECT_URL || "https://ai-room-auth.vercel.app").replace(/\/+$/, "")}/`
          }
        });
        if (error) throw error;
        if (!data.session) {
          setAuthMessage("Hesap oluşturuldu. E-posta doğrulaması açıksa gelen kutunu kontrol et; doğruladıktan sonra giriş yap.");
        } else {
          setAuthMessage("Hesap oluşturuldu ve oturum açıldı.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword
        });
        if (error) throw error;
        setAuthMessage("Giriş başarılı.");
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Hesap işlemi başarısız.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setActiveSection("Dashboard");
  }

  function chooseFiles(fileList: FileList | null) {
    if (!fileList) return;
    const selected = Array.from(fileList);
    const supportedImages = ["image/png", "image/jpeg", "image/webp", "image/gif"];
    const codeExtensions = ["txt", "md", "json", "csv", "js", "jsx", "ts", "tsx", "py", "html", "css", "sql", "xml", "yaml", "yml", "log", "sh"];
    const allowed = selected.filter((file) => {
      const ext = file.name.toLowerCase().split(".").pop() || "";
      return supportedImages.includes(file.type) || file.type === "application/pdf" || ext === "pdf" || codeExtensions.includes(ext);
    });
    const rejectedCount = selected.length - allowed.length;
    const combined = [...attachments, ...allowed];
    if (combined.some((file) => file.size > 2 * 1024 * 1024)) {
      setFileError("Tek dosya en fazla 2 MB olabilir.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (combined.reduce((sum, file) => sum + file.size, 0) > 3 * 1024 * 1024) {
      setFileError("Eklerin toplam boyutu 3 MB sınırını aşamaz.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (combined.length > 5) {
      setFileError("Bir mesaja en fazla 5 dosya ekleyebilirsin.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setAttachments(combined);
    setFileError(rejectedCount ? "Desteklenmeyen dosyalar atlandı. PNG/JPG/WebP/GIF, PDF, metin veya kod dosyası ekleyebilirsin." : "");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function updateAgentRun(run: AgentRun) {
    setAgentRuns((current) => {
      const existing = current.filter((item) => item.agent !== run.agent);
      return [...existing, run].sort((a, b) =>
        ["ULTRON", "Planner", "Coder", "Reviewer", "Tester"].indexOf(a.agent) -
        ["ULTRON", "Planner", "Coder", "Reviewer", "Tester"].indexOf(b.agent)
      );
    });
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (text.length > 4000) {
      setSystemNotice(`Mesajın ${text.length} karakter. En fazla 4.000 karakter gönderebilirsin.`);
      return;
    }
    if (!text && !attachments.length) return;
    if (sending || !activeSessionId) return;

    const sentFiles = [...attachments];
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      text: text || "Ekli dosyaları incele.",
      time: clock(),
      attachments: sentFiles.map((file) => file.name)
    };
    setMessages((current) => [...current, userMessage]);
    setDraft("");
    setAttachments([]);
    setFileError("");
    setSending(true);
    setStartedAt(Date.now());
    setElapsed(0);
    setPhase("İstek ULTRON'a iletildi");
    setSystemNotice("");
    setDegraded(false);
    setAgentRuns([
      { agent: "ULTRON", status: "queued" },
      { agent: "Planner", status: "queued" },
      { agent: "Coder", status: "queued" },
      { agent: "Reviewer", status: "queued" },
      { agent: "Tester", status: "queued" }
    ]);

    const controller = new AbortController();
    cancelStreamRef.current = controller;

    try {
      const form = new FormData();
      form.set("message", text || "Ekli dosyaları incele.");
      form.set("sessionId", activeSessionId);
      form.set("reasoning", reasoning);
      sentFiles.forEach((file) => form.append("files", file, file.name));

      const response = await fetch("/api/chat", {
        method: "POST",
        body: form,
        signal: controller.signal
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "ULTRON isteği başlatamadı.");
      }
      if (!response.body) throw new Error("Sunucu canlı yanıt akışı başlatamadı.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completed = false;

      const handleEvent = (payload: any) => {
        if (payload.type === "phase") setPhase(payload.phase || "İşleniyor");
        if (payload.type === "agent" && payload.agent) {
          updateAgentRun({
            agent: payload.agent,
            status: payload.status || "running",
            provider: payload.provider,
            providerLabel: payload.providerLabel,
            model: payload.model,
            durationMs: payload.durationMs,
            error: payload.status === "failed" ? payload.detail : undefined
          });
        }
        if (payload.type === "provider" && payload.agent) {
          setPhase(`${payload.agent}: ${payload.providerLabel || "yedek sağlayıcı"} deneniyor`);
        }
        if (payload.type === "complete") {
          completed = true;
          setAgentRuns((payload.agents || []) as AgentRun[]);
          setDegraded(Boolean(payload.degraded));
          setMessages((current) => [...current, {
            id: crypto.randomUUID(),
            role: "assistant",
            text: payload.reply || "ULTRON boş yanıt döndürdü.",
            time: clock()
          }]);
          setPhase(payload.memorySaved ? "Yanıt ortak hafızaya kaydedildi" : "Yanıt tamamlandı · hafıza kaydı eksik");
          setSystemNotice(payload.memorySaved ? "Görev tamamlandı ve bu hesaba ait sohbet geçmişine kaydedildi." : "Yanıt geldi; ancak bazı çalışma kayıtları hafızaya yazılamadı.");
          void refreshSessions();
        }
        if (payload.type === "error") throw new Error(payload.message || "ULTRON işlemi tamamlayamadı.");
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const records = buffer.split("\n\n");
        buffer = records.pop() || "";
        for (const record of records) {
          const dataLine = record.split("\n").find((line) => line.startsWith("data:"));
          if (!dataLine) continue;
          const payload = JSON.parse(dataLine.slice(5).trim());
          handleEvent(payload);
        }
      }
      if (!completed) throw new Error("Sunucu bağlantısı nihai cevap gelmeden kapandı.");
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Bir hata oluştu.";
      setSystemNotice(reason);
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: "assistant",
        text: `ULTRON işlemi tamamlayamadı: ${reason}`,
        time: clock()
      }]);
      setPhase("İşlem hata ile durdu");
    } finally {
      setSending(false);
      setStartedAt(null);
      cancelStreamRef.current = null;
    }
  }

  const liveAgents = useMemo<LiveAgent[]>(() => {
    const latest = new Map(agentRuns.map((run) => [run.agent, run]));
    return ["Planner", "Coder", "Reviewer", "Tester"].map((id) => {
      const run = latest.get(id);
      const detail = agentDetails[id];
      return {
        id,
        title: detail.title,
        task: detail.task,
        status: run?.status || "idle",
        provider: run?.providerLabel || run?.provider,
        model: run?.model,
        durationMs: run?.durationMs
      };
    });
  }, [agentRuns]);

  const title = activeSection === "Dashboard" ? "Kontrol Merkezi" : activeSection;
  const configuredFreeProviders = providerInventory.filter((provider) => provider.configured && provider.enabled).length;
  const finishedAgents = agentRuns.filter((run) => run.status === "completed").length;

  if (!authReady) {
    return <main className="auth-loading"><div className="auth-spinner" /><span>ULTRON komuta bağlantısı hazırlanıyor...</span></main>;
  }

  if (!session?.user) {
    return (
      <main className="auth-screen">
        <div className="auth-card">
          <div className="auth-brand"><UltronAvatar size="medium" active /><div><span>AI ROOM</span><small>ULTRON COMMAND SYSTEM</small></div></div>
          <div className="auth-kicker">GÜVENLİ ÇALIŞMA ALANI</div>
          <h1>{authMode === "signin" ? "Komuta odasına giriş" : "Hesabını oluştur"}</h1>
          <p>Eski sohbetlerin ve çalışma odaların hesabınla eşleştirilir. Eklenen dosyaların içeriği yalnızca ilgili istekte işlenir.</p>
          {authError && <div className="auth-error" role="alert" aria-live="polite">{authError}</div>}
          <form onSubmit={submitAuth} className="auth-form">
            <label>E-posta<input type="email" autoComplete="email" required value={authEmail} onChange={(e)=>setAuthEmail(e.target.value)} placeholder="ornek@mail.com" /></label>
            <label>Parola<input type="password" autoComplete={authMode==="signin"?"current-password":"new-password"} minLength={8} required value={authPassword} onChange={(e)=>setAuthPassword(e.target.value)} placeholder="En az 8 karakter" /></label>
            <button className="primary-button auth-submit" disabled={authBusy || !authConfigured}>{authBusy ? "İşleniyor..." : authMode==="signin" ? "Giriş yap" : "Hesap oluştur"}</button>
          </form>
          {authMessage && <div className="auth-success" role="status">{authMessage}</div>}
          <button className="auth-switch" onClick={resendConfirmationEmail} disabled={authBusy || !authEmail.trim()} type="button">
            Doğrulama e-postasını yeniden gönder
          </button>
          <button className="auth-switch" onClick={()=>{setAuthMode(authMode==="signin"?"signup":"signin");setAuthError("");setAuthMessage("");}} type="button">
            {authMode==="signin" ? "İlk kez mi geliyorsun? Hesap oluştur" : "Zaten hesabın var mı? Giriş yap"}
          </button>
          <small className="auth-footnote">Hesap ve sohbet geçmişi Supabase Auth ile korunur. API anahtarların bu ekranda istenmez.</small>
        </div>
      </main>
    );
  }

  return (
    <div className="app-shell ultron-app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">A</div>
          <div><div className="brand-name">AI ROOM</div><div className="brand-sub">ULTRON COMMAND SYSTEM</div></div>
        </div>
        <div className="nav-label">Çalışma alanı</div>
        <nav className="nav-list" aria-label="Ana menü">
          {navigation.map((item) => (
            <button className={`nav-button ${activeSection===item.name?"active":""}`} key={item.name}
              onClick={()=>setActiveSection(item.name)} type="button" aria-current={activeSection===item.name?"page":undefined}>
              <span className="nav-icon">{item.icon}</span><span className="nav-text">{item.name}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="connection-card">
            <div className="connection-title"><span className="connection-dot" />ULTRON sistemi</div>
            <div className="connection-copy">{configuredFreeProviders} ücretsiz kota sağlayıcısı tanımlı · ücretli yedekler kapalı</div>
          </div>
          <div className="sidebar-user">
            <div className="avatar">{(session.user.email||"A").slice(0,1).toUpperCase()}</div>
            <div className="sidebar-user-copy"><strong>{session.user.email}</strong><span>Hesap bağlı</span></div>
            <button className="icon-button" title="Oturumu kapat" onClick={signOut}>↗</button>
          </div>
        </div>
      </aside>

      <main className="main-area" id="main-content">
        <header className="topbar">
          <div><div className="eyebrow">AI ROOM / ULTRON WORKSPACE</div><h1 className="page-title">{title}</h1></div>
          <div className="top-actions">
            <div className="status-pill"><span className={sending?"status-dot live":"status-dot"} />{sending?"ULTRON çalışıyor":"Komuta bağlantısı hazır"}</div>
            <div className="user-pill"><span className="avatar">{(session.user.email||"A").slice(0,1).toUpperCase()}</span><span>{session.user.email}</span></div>
          </div>
        </header>

        {activeSection === "Dashboard" && (
          <>
            <div className="dashboard-hero">
              <div className="dashboard-hero-copy">
                <div className="eyebrow">MERKEZİ YÖNETİM / ULTRON</div>
                <h2>Talimat ver. ULTRON ekibi yönetsin.</h2>
                <p>Beş aşamalı model iş akışı: planlama, kod taslağı, model tabanlı inceleme, test planı ve nihai cevap. Kod depoya yazılmaz; test komutları otomatik çalıştırılmaz.</p>
                <button className="primary-button" onClick={()=>setActiveSection("Chat Room")} type="button">＋ Yeni görev başlat</button>
              </div>
              <div className="dashboard-hero-robot"><UltronAvatar size="large" active={sending} label /></div>
            </div>
            <section className="stats-grid">
              <div className="stat-card"><div className="stat-label">Uzman ajan</div><div className="stat-value">05</div><div className="stat-note">ULTRON + dört uzman</div></div>
              <div className="stat-card"><div className="stat-label">Ücretsiz kota sağlayıcısı</div><div className="stat-value">{configuredFreeProviders}</div><div className="stat-note">Anahtar tanımlı ve etkin</div></div>
              <div className="stat-card"><div className="stat-label">Sohbet oturumu</div><div className="stat-value">{sessions.length}</div><div className="stat-note">Hesabına bağlı kalıcı geçmiş</div></div>
              <div className="stat-card"><div className="stat-label">Son görev</div><div className="stat-value">{agentRuns.length? `${finishedAgents}/5`:"—"}</div><div className="stat-note">{degraded?"Kısmi sonuç":"Tamamlanan ajan"}</div></div>
            </section>
            <div className="dashboard-columns">
              <section className="panel">
                <div className="panel-header"><div><div className="panel-title">Komuta sırası</div><div className="panel-subtitle">ULTRON görevleri tek merkezden yönetir.</div></div><button className="text-link" onClick={()=>setActiveSection("Live View")}>Canlı görünüm →</button></div>
                {["ULTRON","Planner","Coder","Reviewer","Tester"].map((id)=>(
                  <div className="command-row" key={id}><span className="command-bullet">{id==="ULTRON"?"U":id[0]}</span><div><strong>{agentDetails[id].title}</strong><small>{agentDetails[id].task}</small></div><span className="command-role">{id==="ULTRON"?"YÖNETİCİ":"UZMAN"}</span></div>
                ))}
              </section>
              <section className="panel">
                <div className="panel-header"><div><div className="panel-title">Son görev durumu</div><div className="panel-subtitle">Bu oturumdaki en son ajan çalışması</div></div></div>
                {agentRuns.length ? agentRuns.map((run)=><div className="mini-run" key={run.agent}><strong>{run.agent}</strong><span className={`mini-run-state ${run.status}`}>{run.status.toUpperCase()}</span></div>) : <div className="empty-state">Henüz görev çalıştırılmadı. ULTRON'u başlat.</div>}
              </section>
            </div>
          </>
        )}

        {activeSection === "Chat Room" && (
          <section className="chat-workspace">
            <aside className="conversation-sidebar">
              <div className="conversation-heading"><strong>Geçmiş</strong><button className="new-chat-button" type="button" onClick={()=>void createSession()} disabled={sessionBusy || sending}>＋ Yeni sohbet</button></div>
              <div className="conversation-list">
                {sessions.map((item)=>(
                  <button className={`conversation-item ${activeSessionId===item.id?"selected":""}`} key={item.id}
                    onClick={()=>setActiveSessionId(item.id)} type="button" disabled={sending || sessionBusy}>
                    <span title={item.title || "Yeni konuşma"}>{item.title || "Yeni konuşma"}</span><small>{new Date(item.updated_at).toLocaleDateString("tr-TR",{day:"2-digit",month:"short"})}</small>
                  </button>
                ))}
                {!sessions.length && <div className="empty-state">Henüz sohbet yok.</div>}
              </div>
              <div className="conversation-sidebar-foot">Hesabına ait sohbetler cihazlar arasında eşitlenir.</div>
            </aside>

            <div className="chat-main">
              <div className="chat-topline">
                <div><span className="live-pulse" /> <strong>ULTRON</strong><small>Ortak çalışma odası</small></div>
                <button className="secondary-button" type="button" onClick={()=>setActiveSection("Live View")}>◈ Canlı görünüm</button>
              </div>

              <div className="chat-messages" aria-live="polite">
                {!messages.length && !sessionBusy && <IntroMessage />}
                {sessionBusy && !messages.length && <div className="chat-loading">Sohbet geçmişi yükleniyor...</div>}
                {messages.map((message)=>(
                  <article className={`chat-message ${message.role}`} key={message.id}>
                    <div className={`chat-message-avatar ${message.role}`}>{message.role==="user"?"S":<span>U</span>}</div>
                    <div className="chat-message-content">
                      <div className="chat-message-meta"><strong>{roleForMessage(message.role)}</strong><span>{message.time}</span></div>
                      <div className="chat-message-body">
                        {message.role==="assistant"
                          ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.text}</ReactMarkdown>
                          : <p>{message.text}</p>}
                      </div>
                      {message.attachments?.length ? <div className="message-files">{message.attachments.map((name)=><span key={name}>▧ {name}</span>)}</div> : null}
                    </div>
                  </article>
                ))}
                {sending && (
                  <article className="chat-message assistant">
                    <div className="chat-message-avatar ai"><span>U</span></div>
                    <div className="chat-message-content">
                      <div className="chat-message-meta"><strong>ULTRON</strong><span>{formatElapsed(elapsed)}</span></div>
                      <div className="thinking-status"><span className="thinking-dots"><i/><i/><i/></span><span>{phase}</span></div>
                      <div className="thinking-track"><span /></div>
                    </div>
                  </article>
                )}
                <div ref={messagesEndRef} />
              </div>

              {agentRuns.length>0 && (
                <div className="active-run-strip">
                  {agentRuns.map((run)=>(
                    <span className={`run-chip ${run.status}`} key={run.agent}>
                      <i />{run.agent}
                      {run.providerLabel ? <small>{run.providerLabel}</small> : null}
                    </span>
                  ))}
                </div>
              )}

              {systemNotice && <div className="system-notice" role="status">{systemNotice}</div>}
              {fileError && <div className="file-error" role="alert">{fileError}</div>}

              <form className="composer" onSubmit={sendMessage}>
                {attachments.length>0 && (
                  <div className="attachment-list">
                    {attachments.map((file,index)=>(
                      <div className="attachment-chip" key={`${file.name}-${index}`}>
                        <span>▧</span><span>{file.name}</span><button type="button" onClick={()=>setAttachments((current)=>current.filter((_,i)=>i!==index))}>×</button>
                      </div>
                    ))}
                  </div>
                )}
                <textarea
                  value={draft}
                  onChange={(event)=>{setDraft(event.target.value);if(systemNotice) setSystemNotice("");}}
                  onKeyDown={(event)=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();void sendMessage(event as unknown as FormEvent<HTMLFormElement>);}}}
                  placeholder="ULTRON'a bir görev ver..."
                  rows={3}
                  maxLength={4000}
                  aria-label="ULTRON'a mesaj"
                  disabled={sending}
                />
                <div className="composer-toolbar">
                  <div className="composer-tools">
                    <input ref={fileInputRef} type="file" multiple hidden
                      accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.txt,.md,.json,.csv,.js,.jsx,.ts,.tsx,.py,.html,.css,.sql,.xml,.yaml,.yml,.log,.sh"
                      onChange={(event)=>chooseFiles(event.target.files)} />
                    <button className="composer-icon-button" type="button" title="Fotoğraf, PDF veya kod dosyası ekle" onClick={()=>fileInputRef.current?.click()} disabled={sending}>＋ <span>Dosya ekle</span></button>
                    <label className="reasoning-control"><span>Düşünme</span>
                      <select value={reasoning} onChange={(event)=>setReasoning(event.target.value as Reasoning)} disabled={sending}>
                        <option value="low">Düşük</option><option value="medium">Orta</option><option value="high">Yüksek</option><option value="very-high">Çok yüksek</option>
                      </select>
                    </label>
                  </div>
                  <div className="composer-send">
                    {sending && <span className="elapsed-counter">{formatElapsed(elapsed)}</span>}
                    <button className="send-button" type="submit" disabled={sending || (!draft.trim()&&!attachments.length)}>
                      {sending ? "İşleniyor…" : "Gönder ↑"}
                    </button>
                  </div>
                </div>
                <div className="composer-disclaimer">ULTRON yanıtı Planner, Coder, Reviewer ve Tester model çıktılarından hazırlanır. Coder kod taslağı üretir; Reviewer bağımsız statik analiz yapmaz; Tester test senaryoları çıkarır ancak komut çalıştırmaz. Ek dosya içeriği sağlayıcıya gönderilebilir; geçmişte yalnızca dosya adı saklanır.</div>
              </form>
            </div>
          </section>
        )}

        {activeSection === "Live View" && <LiveView agents={liveAgents} phase={phase} elapsed={sending ? formatElapsed(elapsed) : "00:00"} active={sending} />}

        {activeSection === "Agents" && (
          <div className="agent-page">
            <div className="agent-page-intro"><UltronAvatar size="medium" active={sending}/><div><h2>ULTRON ve uzman ajanlar</h2><p>Bir görev başlatıldığında ULTRON yönetir; uzman ajanlar birbirine sınırsız görev aktaramaz.</p></div></div>
            <AgentControlPanel />
          </div>
        )}

        {activeSection === "Models" && (
          <section className="models-page">
            <div className="panel-header"><div><div className="panel-title">Model sağlayıcıları</div><div className="panel-subtitle">Ücretsiz kota ve ücretli yedekler ayrı tutulur.</div></div></div>
            <div className="model-list">
              {providerInventory.map((provider)=>(
                <article className="model-row" key={provider.id}>
                  <div><strong>{provider.label}</strong><small>{provider.model}</small></div>
                  <span className={provider.enabled?"model-pill free":"model-pill locked"}>{provider.enabled?"Etkin rota":"Ücretli yedek · kapalı"}</span>
                  <span className={provider.configured?"provider-configured":"provider-missing"}>{provider.configured?"Anahtar tanımlı":"Anahtar yok"}</span>
                </article>
              ))}
            </div>
            <p className="helper-text">Ücretsiz kota da sınırlıdır. Groq, DeepSeek, OpenAI ve Ollama otomatik ücretli yedek olarak etkinleştirilmez. Ücretli kullanım kapısını bilerek açman gerekir.</p>
          </section>
        )}

        {activeSection === "Projects" && (
          <section className="projects-page panel">
            <div className="panel-header"><div><div className="panel-title">Proje bağlantıları</div><div className="panel-subtitle">Model ajanları anahtarları doğrudan göremez.</div></div></div>
            <div className="integration-row"><strong>GitHub</strong><span>{providerInventory.length ? "Sunucu tarafı araç geçidi hazırlanıyor" : "Yapılandırılmadı"}</span><small>Yalnızca izin verilen depoda branch/PR işlemleri; main'e doğrudan yazım yok.</small></div>
            <div className="integration-row"><strong>Vercel</strong><span>Onaylı dağıtım akışı bekliyor</span><small>Önizleme öncelikli; canlı yayın öncesi kullanıcı onayı ve kayıt zorunlu.</small></div>
            <div className="integration-row"><strong>Oculus Mini</strong><span>Depo erişimi bulunamadı</span><small>Bağlı GitHub hesabında bu depo görünmüyor. Paylaşılan token güvenlik nedeniyle kullanılmayacak.</small></div>
            <div className="integration-note">API tokenlarını sohbet mesajı olarak gönderme. Açığa çıkan anahtarları iptal et; yeni anahtarları yalnızca Vercel gizli ortam değişkenlerinde sakla.</div>
            <a className="project-url" href="https://github.com/YanlisDegil/AI-ROOM" target="_blank" rel="noreferrer">AI ROOM GitHub deposu ↗</a>
          </section>
        )}

        <footer className="app-footer">AI ROOM · ULTRON COMMAND SYSTEM · Hesap geçmişi Supabase'de korunur.</footer>
      </main>
    </div>
  );
}
