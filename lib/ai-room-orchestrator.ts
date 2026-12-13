export type ProviderId = "gemini" | "openrouter" | "groq" | "deepseek" | "openai" | "ollama";
export type AgentId = "ULTRON" | "Planner" | "Coder" | "Reviewer" | "Tester";
export type ReasoningLevel = "low" | "medium" | "high" | "very-high";

export type RoomAttachment = {
  name: string;
  mimeType: string;
  kind: "text" | "image" | "pdf";
  text?: string;
  data?: string;
};

export type AgentRun = {
  agent: AgentId;
  status: "completed" | "failed";
  provider?: ProviderId;
  providerLabel?: string;
  model?: string;
  durationMs: number;
  error?: string;
  output?: string;
};

export type RoomEvent = {
  type: "phase" | "agent" | "provider" | "complete";
  phase?: string;
  agent?: AgentId;
  status?: "queued" | "running" | "completed" | "failed" | "skipped";
  provider?: ProviderId;
  providerLabel?: string;
  model?: string;
  durationMs?: number;
  detail?: string;
};

type ProviderConfig = {
  id: ProviderId;
  label: string;
  envKeys: string[];
  modelEnv: string;
  defaultModel: string;
  endpoint: string;
  protocol: "gemini" | "responses" | "chat";
  costClass: "free-tier" | "potentially-paid";
};

type Candidate = {
  provider: ProviderConfig;
  key: string;
};

const providers: ProviderConfig[] = [
  {
    id: "gemini",
    label: "Google Gemini",
    envKeys: ["Gemini", "GEMINI_API_KEY"],
    modelEnv: "GEMINI_MODEL",
    defaultModel: "gemini-3.8-flash",
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
    protocol: "gemini",
    costClass: "free-tier"
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    envKeys: ["OPENROUTER", "OpenRouter2", "OPENROUTER_API_KEY"],
    modelEnv: "OPENROUTER_MODEL",
    defaultModel: "openrouter/free",
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
    protocol: "chat",
    costClass: "free-tier"
  },
  {
    id: "groq",
    label: "Groq",
    envKeys: ["groq", "GROQ_API_KEY"],
    modelEnv: "GROQ_MODEL",
    defaultModel: "openai/gpt-oss-120b",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    protocol: "chat",
    costClass: "potentially-paid"
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    envKeys: ["DeepSeek", "DEEPSEEK_API_KEY"],
    modelEnv: "DEEPSEEK_MODEL",
    defaultModel: "",
    endpoint: "https://api.deepseek.com/chat/completions",
    protocol: "chat",
    costClass: "potentially-paid"
  },
  {
    id: "openai",
    label: "OpenAI API",
    envKeys: ["CHATGPT", "OPENAI_API_KEY"],
    modelEnv: "OPENAI_MODEL",
    defaultModel: "",
    endpoint: "https://api.openai.com/v1/responses",
    protocol: "responses",
    costClass: "potentially-paid"
  },
  {
    id: "ollama",
    label: "Ollama Cloud",
    envKeys: ["ollama", "OLLAMA_API_KEY"],
    modelEnv: "OLLAMA_MODEL",
    defaultModel: "",
    endpoint: "https://ollama.com/v1/chat/completions",
    protocol: "chat",
    costClass: "potentially-paid"
  }
];

const rolePriority: Record<AgentId, ProviderId[]> = {
  ULTRON: ["gemini", "openrouter", "groq", "deepseek", "openai", "ollama"],
  Planner: ["gemini", "openrouter", "groq", "deepseek", "openai", "ollama"],
  Coder: ["openrouter", "gemini", "groq", "deepseek", "openai", "ollama"],
  Reviewer: ["gemini", "openrouter", "groq", "deepseek", "openai", "ollama"],
  Tester: ["openrouter", "gemini", "groq", "deepseek", "ollama", "openai"]
};

export const ROOM_INTRO = `
AI ROOM — ULTRON KOMUTA ODASI
ULTRON tek yönetici zekâdır. Kullanıcının hedefini alır, işi netleştirir ve uzman ajanlara birbirinden bağımsız, ölçülebilir görevler verir. ULTRON katı, kanıta dayalı ve kalite çıtasını yüksek tutan bir teknik direktördür; gösteriş yerine doğruluk ve tamamlanmış iş ister.

UZMANLAR
- Planner: kapsam, bağımlılık, risk ve kabul ölçütlerini çıkarır.
- Coder: mevcut mimariye uyumlu çözüm ve değişiklik taslağı hazırlar.
- Reviewer: varsayım, güvenlik, çelişki, geriye dönük uyumluluk ve kod kalitesini denetler.
- Tester: test senaryoları çıkarır; gerçekten çalıştırılmayan testleri asla başarılı göstermez.

ODANIN KURALLARI
1. Tek görev yöneticisi ULTRON'dur; ajanlar kendi alt ajanlarını başlatamaz.
2. Tüm ajanlar aynı kullanıcı isteğini, aynı konuşma geçmişini ve ilgili önceki ajan çıktılarını görür.
3. Çelişkide kanıt, kabul ölçütleri ve mevcut kaynak kod önceliklidir; oylama ile yanlış bilgi doğruya dönüşmez.
4. Varsayım ve eksik bilgiyi açıkça yaz; bilmediğini uydurma.
5. Gizli anahtar, erişim tokeni, parola veya özel kullanıcı verisi isteme; hiçbirini prompta ekleme.
6. Kod değişikliği, test, commit, PR veya yayın gerçekten araçla gerçekleştirilmedikçe yapılmış gibi anlatılmaz.
7. Kullanıcıya tek, tutarlı ve Türkçe nihai cevap ver. İç düşünce zincirini değil, kısa karar gerekçesini ve doğrulanabilir sonucu sun.
`.trim();

const roleInstructions: Record<AgentId, string> = {
  ULTRON: `Sen ULTRON'sun: AI ROOM'un katı ve mükemmeliyetçi baş yöneticisi. Kullanıcı isteğini hedef, kapsam, başarı ölçütleri, riskler ve uzmanlara verilecek görevler halinde ayrıştır. Her uzmana farklı ve net bir prompt üret. Kullanıcı istemediği hâlde kapsamı büyütme. Gizli akıl yürütme zincirini açıklama; yalnızca uygulanabilir yönetici özeti ve görev talimatları ver.`,
  Planner: `Görevin: ULTRON'un görev tanımına göre kapsamı, bağımlılıkları, varsayımları, riskleri ve ölçülebilir kabul ölçütlerini belirle. Kullanıcı isteğinin dışında iş ekleme. Çıktı: Hedef, Plan, Kabul ölçütleri, Riskler.`,
  Coder: `Görevin: ULTRON ve Planner talimatlarına göre çözümü üret. Kod isteniyorsa mevcut mimariyle uyumlu, çalıştırılabilir ve güvenli değişiklik öner. İşlem yapmadıysan yapmış gibi konuşma. Çıktı: Çözüm, Değişiklik taslağı, Varsayımlar.`,
  Reviewer: `Görevin: ULTRON planını ve Coder taslağını katı biçimde denetle. API kullanımı, güvenlik, kapsam, tutarlılık, gizli veri sızıntısı ve geriye dönük uyumluluk hatalarını ara. Somut kanıtla raporla. Son satır: KARAR: ONAY veya KARAR: DÜZELTME GEREKİYOR.`,
  Tester: `Görevin: kabul ölçütleri için test planı hazırla. Gerçek komut çıktısı veya araç sonucu yoksa testi "ÇALIŞTIRILMADI" diye işaretle; çalıştırılmış gibi gösterme. Kritik hata ve manuel test adımlarını yaz.`
};

function envValue(name: string) {
  return (process.env[name] || "").trim();
}

function paidProvidersEnabled() {
  return envValue("AI_ROOM_ALLOW_PAID_PROVIDERS").toLowerCase() === "true";
}

function isProviderAllowed(provider: ProviderConfig) {
  return provider.costClass === "free-tier" || paidProvidersEnabled();
}

function configuredKey(provider: ProviderConfig) {
  for (const envKey of provider.envKeys) {
    const value = envValue(envKey);
    if (value) return value;
  }
  return "";
}

function modelFor(provider: ProviderConfig) {
  return envValue(provider.modelEnv) || provider.defaultModel;
}

function getCandidates(agent: AgentId, attachments: RoomAttachment[] = []): Candidate[] {
  const result: Candidate[] = [];
  const seen = new Set<string>();
  const needsGeminiBinary = attachments.some((item) => item.kind === "pdf");
  for (const id of rolePriority[agent]) {
    const provider = providers.find((item) => item.id === id);
    if (!provider || !isProviderAllowed(provider)) continue;
    if (needsGeminiBinary && provider.id !== "gemini") continue;
    const key = configuredKey(provider);
    const model = modelFor(provider);
    if (!key || !model || seen.has(key)) continue;
    seen.add(key);
    result.push({ provider, key });
  }
  return result;
}

export function getProviderInventory() {
  return providers.map((provider) => {
    const configuredEnvKey = provider.envKeys.find((name) => Boolean(envValue(name))) || null;
    return {
      id: provider.id,
      label: provider.label,
      configured: Boolean(configuredEnvKey),
      configuredEnvKey,
      expectedEnvKeys: provider.envKeys,
      enabled: isProviderAllowed(provider),
      costClass: provider.costClass,
      model: modelFor(provider) || "Model kimliği bekleniyor",
      roleAssignments: (Object.keys(rolePriority) as AgentId[]).filter((agent) =>
        rolePriority[agent].includes(provider.id)
      )
    };
  });
}

function reasoningForApi(level: ReasoningLevel): "low" | "medium" | "high" {
  return level === "very-high" ? "high" : level;
}

function reasoningInstruction(level: ReasoningLevel) {
  const instructions: Record<ReasoningLevel, string> = {
    low: "Hızlı ve doğrudan çalış. Yalnızca gerekli kontrolleri yap.",
    medium: "Dengeli analiz yap; önemli varsayımları ve olası hataları kontrol et.",
    high: "Daha derin analiz yap; alternatifleri, bağımlılıkları ve kenar durumlarını denetle.",
    "very-high": "En yüksek kalite modunda çalış. Kritik varsayımları iki kez kontrol et, karşı örnek ara ve yalnızca doğrulanabilir sonuç sun."
  };
  return instructions[level];
}

function extractText(data: any, protocol: ProviderConfig["protocol"]): string {
  if (protocol === "gemini") {
    const parts = data?.candidates?.[0]?.content?.parts;
    return Array.isArray(parts)
      ? parts.map((part: { text?: string }) => part.text || "").join("").trim()
      : "";
  }
  if (protocol === "responses") {
    if (typeof data?.output_text === "string") return data.output_text.trim();
    const pieces: string[] = [];
    for (const item of data?.output || []) {
      for (const part of item?.content || []) {
        if (typeof part?.text === "string") pieces.push(part.text);
      }
    }
    return pieces.join("\n").trim();
  }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content.map((part: { text?: string }) => part?.text || "").join("").trim();
  }
  return "";
}

function buildAttachmentPrompt(attachments: RoomAttachment[]) {
  return attachments
    .filter((item) => item.kind === "text" && item.text)
    .map((item) => `\n\n[EK DOSYA: ${item.name}]\n${item.text}`)
    .join("");
}

async function requestModel(
  candidate: Candidate,
  system: string,
  prompt: string,
  maxOutputTokens = 1500,
  reasoning: ReasoningLevel = "medium",
  attachments: RoomAttachment[] = [],
  deadlineAt?: number
) {
  const { provider, key } = candidate;
  const model = modelFor(provider);
  const text = prompt + buildAttachmentPrompt(attachments);
  let url = provider.endpoint;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let body: Record<string, unknown>;

  const geminiParts: Array<Record<string, unknown>> = [{ text }];
  if (provider.protocol === "gemini") {
    for (const attachment of attachments) {
      if ((attachment.kind === "image" || attachment.kind === "pdf") && attachment.data) {
        geminiParts.push({ inlineData: { mimeType: attachment.mimeType, data: attachment.data } });
      }
    }
    url = `${provider.endpoint}/models/${encodeURIComponent(model)}:generateContent`;
    headers["x-goog-api-key"] = key;
    body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: geminiParts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens,
        thinkingConfig: { thinkingLevel: reasoningForApi(reasoning) }
      }
    };
  } else if (provider.protocol === "responses") {
    headers.Authorization = `Bearer ${key}`;
    const imageParts = attachments
      .filter((item) => item.kind === "image" && item.data)
      .map((item) => ({ type: "input_image", image_url: `data:${item.mimeType};base64,${item.data}` }));
    const input = imageParts.length
      ? [{ role: "user", content: [{ type: "input_text", text }, ...imageParts] }]
      : text;
    body = {
      model,
      instructions: system + "\n" + reasoningInstruction(reasoning),
      input,
      max_output_tokens: maxOutputTokens
    };
  } else {
    headers.Authorization = `Bearer ${key}`;
    const content: Array<Record<string, unknown>> = [{ type: "text", text }];
    for (const attachment of attachments) {
      if (attachment.kind === "image" && attachment.data) {
        content.push({
          type: "image_url",
          image_url: { url: `data:${attachment.mimeType};base64,${attachment.data}` }
        });
      }
    }
    body = {
      model,
      messages: [
        { role: "system", content: system + "\n" + reasoningInstruction(reasoning) },
        { role: "user", content: content.length === 1 ? text : content }
      ],
      temperature: 0.2,
      max_tokens: maxOutputTokens,
      ...(provider.id === "groq" ? { reasoning_effort: reasoningForApi(reasoning) } : {}),
      stream: false
    };
  }

  const remainingMs = deadlineAt === undefined ? 6000 : deadlineAt - Date.now();
  if (remainingMs <= 0) throw new Error("Ortak görev süresi doldu.");
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(Math.min(6000, remainingMs))
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const rawDetail = typeof data?.error?.message === "string"
      ? data.error.message
      : typeof data?.message === "string"
        ? data.message
        : "";
    const detail = rawDetail
      .replace(/Bearer\\s+[^\\s]+/gi, "Bearer [gizlendi]")
      .replace(/(api[_-]?key|token|secret)(["'=:\\s]+)[^\\s,"}]+/gi, "$1$2[gizlendi]")
      .slice(0, 220);
    const error = new Error(`${provider.id} HTTP ${response.status}${detail ? `: ${detail}` : ""}`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  const output = extractText(data, provider.protocol);
  if (!output) throw new Error(`${provider.id} boş yanıt döndürdü.`);
  return { output, model: data?.model || model };
}

function safeError(error: unknown) {
  if (!(error instanceof Error)) return "Bilinmeyen sağlayıcı hatası.";
  const match = error.message.match(/^([a-z]+) HTTP ([0-9]{3})(?:: (.*))?$/i);
  if (match) return `${match[1]} HTTP ${match[2]}${match[3] ? `: ${match[3].slice(0, 220)}` : ""}`;
  if (error.name === "TimeoutError" || error.name === "AbortError") return "Sağlayıcı zaman aşımına uğradı.";
  return error.message === "Ortak görev süresi doldu."
    ? error.message
    : "Sağlayıcı yanıt vermedi veya bağlantı hatası oluştu.";
}

function emit(onEvent: ((event: RoomEvent) => void) | undefined, event: RoomEvent) {
  try { onEvent?.(event); } catch { /* UI disconnect must not cancel the AI task. */ }
}

async function runAgent(
  agent: AgentId,
  prompt: string,
  reasoning: ReasoningLevel,
  attachments: RoomAttachment[],
  onEvent?: (event: RoomEvent) => void,
  maxAttempts = 2,
  deadlineAt?: number
): Promise<AgentRun> {
  const started = Date.now();
  const candidates = getCandidates(agent, attachments);
  const tried: string[] = [];
  let lastError = "Bu rol için etkin ve yapılandırılmış bir ücretsiz sağlayıcı bulunamadı.";

  emit(onEvent, { type: "agent", agent, status: "queued", detail: "Görev sıraya alındı." });
  for (const candidate of candidates.slice(0, maxAttempts)) {
    if (deadlineAt !== undefined && Date.now() >= deadlineAt) {
      lastError = "Ortak görev süresi doldu; kalan yedek denemeler durduruldu.";
      break;
    }
    const model = modelFor(candidate.provider);
    tried.push(candidate.provider.label);
    emit(onEvent, {
      type: "agent",
      agent,
      status: "running",
      provider: candidate.provider.id,
      providerLabel: candidate.provider.label,
      model,
      detail: `${candidate.provider.label} üzerinden çalışıyor.`
    });
    try {
      const result = await requestModel(
        candidate,
        ROOM_INTRO + "\n\nROL TALİMATI:\n" + roleInstructions[agent],
        prompt,
        agent === "ULTRON" ? 1200 : 1000,
        reasoning,
        attachments,
        deadlineAt
      );
      const run: AgentRun = {
        agent,
        status: "completed",
        provider: candidate.provider.id,
        providerLabel: candidate.provider.label,
        model: result.model,
        durationMs: Date.now() - started,
        output: result.output
      };
      emit(onEvent, { type: "agent", agent, status: "completed", provider: run.provider, providerLabel: run.providerLabel, model: run.model, durationMs: run.durationMs, detail: "Görev tamamlandı." });
      return run;
    } catch (error) {
      lastError = safeError(error);
      emit(onEvent, { type: "provider", agent, provider: candidate.provider.id, providerLabel: candidate.provider.label, model, status: "failed", detail: lastError });
    }
  }

  const failed: AgentRun = {
    agent,
    status: "failed",
    durationMs: Date.now() - started,
    error: candidates.length ? `Denendi: ${tried.join(" → ")}. Son hata: ${lastError}` : lastError
  };
  emit(onEvent, { type: "agent", agent, status: "failed", durationMs: failed.durationMs, detail: failed.error });
  return failed;
}

function formatHistory(history: Array<{ role: string; text: string }>) {
  return history
    .slice(-12)
    .map((item) => `${item.role === "assistant" ? "AI ROOM" : "Kullanıcı"}: ${item.text.slice(0, 1600)}`)
    .join("\n\n");
}

async function synthesizeAnswer(
  message: string,
  runs: AgentRun[],
  reasoning: ReasoningLevel,
  onEvent?: (event: RoomEvent) => void,
  deadlineAt?: number
) {
  const candidates = getCandidates("ULTRON").slice(0, 2);
  const [ultron, planner, coder, reviewer, tester] = runs;
  const prompt = [
    "KULLANICI İSTEĞİ:", message,
    "", "ULTRON YÖNETİCİ PLANI:", ultron?.output || ultron?.error || "Yok.",
    "", "PLANNER:", planner?.output || planner?.error || "Yok.",
    "", "CODER:", coder?.output || coder?.error || "Yok.",
    "", "REVIEWER:", reviewer?.output || reviewer?.error || "Yok.",
    "", "TESTER:", tester?.output || tester?.error || "Yok.",
    "", "KARAR KURALLARI:",
    "- Reviewer KARAR: DÜZELTME GEREKİYOR dediyse çözümü onaylanmış gibi sunma; tespit edilen engeli ve gereken düzeltmeyi açıkça yaz.",
    "- Tester herhangi bir testi çalıştırmadıysa test başarılı demek yasak; test planını ve çalıştırılmama durumunu belirt.",
    "- Bir ajan hata verdiyse onun çıktısını varmış gibi uydurma.",
    "- Gerçekleştirilmemiş dosya, commit, test, hesap veya yayın işlemlerini yapılmış gibi anlatma.",
    "Bu çıktıları tek, tutarlı ve kullanıcıya dönük Türkçe cevaba dönüştür. Çelişkiyi kanıta göre çöz; kanıt yoksa belirsizliği açıkla."
  ].join("\n");

  emit(onEvent, { type: "phase", phase: "ULTRON sonuçları birleştiriyor" });
  for (const candidate of candidates) {
    emit(onEvent, {
      type: "provider",
      agent: "ULTRON",
      provider: candidate.provider.id,
      providerLabel: candidate.provider.label,
      model: modelFor(candidate.provider),
      status: "running",
      detail: "Nihai cevap sentezi deneniyor."
    });
    try {
      const result = await requestModel(
        candidate,
        ROOM_INTRO + "\n\nSen nihai cevap editörüsün. İç düşünce zincirini açıklama; karar ve sonucu sade şekilde sun.",
        prompt,
        1800,
        reasoning,
        [],
        deadlineAt
      );
      return { reply: result.output, provider: candidate.provider.id, model: result.model };
    } catch (error) {
      emit(onEvent, {
        type: "provider",
        agent: "ULTRON",
        provider: candidate.provider.id,
        providerLabel: candidate.provider.label,
        model: modelFor(candidate.provider),
        status: "failed",
        detail: safeError(error)
      });
      emit(onEvent, { type: "phase", phase: "Nihai cevap sağlayıcısı yanıt vermedi; yedek deneniyor" });
    }
  }

  const parts = [
    ultron?.output ? "## ULTRON'un planı\n" + ultron.output : "",
    planner?.output ? "## Plan\n" + planner.output : "",
    coder?.output ? "## Çözüm\n" + coder.output : "",
    reviewer?.output ? "## İnceleme\\n" + reviewer.output : "## İnceleme\\nReviewer yanıt üretemedi.\\nAyrıntı: " + (reviewer?.error || "Bilinmeyen neden."),
    tester?.output ? "## Test kontrolü\\n" + tester.output : "## Test kontrolü\\nTester yanıt üretemedi.\\nAyrıntı: " + (tester?.error || "Bilinmeyen neden.")
  ].filter(Boolean);
  return {
    reply: parts.join("\n\n") || "Şu anda kullanılabilir sağlayıcı yanıt vermedi. Agents panelinden bağlantı durumlarını kontrol et.",
    provider: null,
    model: null
  };
}

export async function runRoom(
  message: string,
  history: Array<{ role: string; text: string }>,
  reasoning: ReasoningLevel = "medium",
  attachments: RoomAttachment[] = [],
  onEvent?: (event: RoomEvent) => void
) {
  // Reserve part of Vercel's 60s function window for persistence and stream cleanup.
  const deadlineAt = Date.now() + 48_000;
  const sharedContext = formatHistory(history);
  const base = [
    "ORTAK SOHBET GEÇMİŞİ:", sharedContext || "(Yeni konuşma)",
    "", "KULLANICININ YENİ İSTEĞİ:", message,
    "", "DÜŞÜNME SEVİYESİ:", reasoning,
    "", reasoningInstruction(reasoning)
  ].join("\n");

  emit(onEvent, { type: "phase", phase: "ULTRON isteği analiz ediyor ve görevleri dağıtıyor" });
  const ultron = await runAgent(
    "ULTRON",
    base + "\n\nKullanıcı isteğini çözümle. Planner, Coder, Reviewer ve Tester için ayrı, net görev talimatları içeren bir komuta planı hazırla.",
    reasoning, attachments, onEvent, 2, deadlineAt
  );

  emit(onEvent, { type: "phase", phase: "Planner kapsam ve kabul ölçütlerini çıkarıyor" });
  const planner = await runAgent(
    "Planner",
    base + "\n\nULTRON KOMUTU:\n" + (ultron.output || "Kullanıcı isteğini doğrudan planla.") + "\n\nPlanı ve kabul ölçütlerini üret.",
    reasoning, attachments, onEvent, 2, deadlineAt
  );

  emit(onEvent, { type: "phase", phase: "Coder çözümü hazırlıyor" });
  const coder = await runAgent(
    "Coder",
    base + "\n\nULTRON KOMUTU:\n" + (ultron.output || "İsteği doğrudan çöz.") +
      "\n\nPLANNER ÇIKTISI:\n" + (planner.output || "Plan yok; kullanıcı isteğinden hareket et.") +
      "\n\nSomut çözüm taslağı üret.",
    reasoning, attachments, onEvent, 2, deadlineAt
  );

  emit(onEvent, { type: "phase", phase: "Reviewer ve Tester paralel kontrol yapıyor" });
  const [reviewer, tester] = await Promise.all([
    runAgent("Reviewer",
      base + "\n\nULTRON KOMUTU:\n" + (ultron.output || "İsteği denetle.") +
      "\n\nPLANNER:\n" + (planner.output || "Yok.") +
      "\n\nCODER:\n" + (coder.output || "Yok."),
      reasoning, attachments, onEvent, 2, deadlineAt),
    runAgent("Tester",
      base + "\n\nULTRON KOMUTU:\n" + (ultron.output || "Test senaryoları çıkar.") +
      "\n\nKABUL ÖLÇÜTLERİ:\n" + (planner.output || "Yok.") +
      "\n\nCODER:\n" + (coder.output || "Yok."),
      reasoning, attachments, onEvent, 2, deadlineAt)
  ]);

  const runs = [ultron, planner, coder, reviewer, tester];
  const final = await synthesizeAnswer(message, runs, reasoning, onEvent, deadlineAt);
  const successful = runs.filter((run) => run.status === "completed").length;
  return {
    reply: final.reply,
    finalizer: { provider: final.provider, model: final.model },
    agents: runs.map(({ output, ...status }) => status),
    agentOutputs: runs.map(({ output, ...status }) => ({ ...status, output: output || null })),
    degraded: successful < 5 || !final.provider,
    providerInventory: getProviderInventory()
  };
}

export async function runProviderBootstrap() {
  const enabled = providers.filter((provider) => isProviderAllowed(provider) && configuredKey(provider) && modelFor(provider));
  return Promise.all(enabled.map(async (provider) => {
    const started = Date.now();
    const candidate = { provider, key: configuredKey(provider) };
    try {
      const result = await requestModel(
        candidate,
        ROOM_INTRO + "\n\nKİMLİK TESTİ: Bu çalışma odasını ve görev sınırlarını aldığını doğrula.",
        "Yalnızca READY yanıtı ver.",
        24,
        "low"
      );
      return { id: provider.id, label: provider.label, status: "online" as const, model: result.model, durationMs: Date.now() - started, costClass: provider.costClass };
    } catch (error) {
      return { id: provider.id, label: provider.label, status: "error" as const, model: modelFor(provider), durationMs: Date.now() - started, error: safeError(error), costClass: provider.costClass };
    }
  }));
}
