export type ProviderId = "gemini" | "openrouter" | "groq" | "deepseek" | "openai" | "ollama";
export type AgentId = "Planner" | "Coder" | "Reviewer" | "Tester";

type ProviderConfig = {
  id: ProviderId;
  label: string;
  envKeys: string[];
  modelEnv: string;
  defaultModel: string;
  endpoint: string;
  protocol: "gemini" | "responses" | "chat";
  costClass: "free-tier" | "paid";
};

type Candidate = {
  provider: ProviderConfig;
  envKey: string;
  key: string;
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
    costClass: "free-tier"
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    envKeys: ["DeepSeek", "DEEPSEEK_API_KEY"],
    modelEnv: "DEEPSEEK_MODEL",
    defaultModel: "deepseek-flash",
    endpoint: "https://api.deepseek.com/chat/completions",
    protocol: "chat",
    costClass: "paid"
  },
  {
    id: "openai",
    label: "OpenAI API",
    envKeys: ["CHATGPT", "OPENAI_API_KEY"],
    modelEnv: "OPENAI_MODEL",
    defaultModel: "gpt-6-luna",
    endpoint: "https://api.openai.com/v1/responses",
    protocol: "responses",
    costClass: "paid"
  },
  {
    id: "ollama",
    label: "Ollama Cloud",
    envKeys: ["ollama", "OLLAMA_API_KEY"],
    modelEnv: "OLLAMA_MODEL",
    defaultModel: "gemma4:31b",
    endpoint: "https://ollama.com/v1/chat/completions",
    protocol: "chat",
    costClass: "paid"
  }
];

const rolePriority: Record<AgentId, ProviderId[]> = {
  Planner: ["gemini", "deepseek", "groq", "openrouter", "openai", "ollama"],
  Coder: ["deepseek", "groq", "gemini", "openrouter", "openai", "ollama"],
  Reviewer: ["gemini", "deepseek", "groq", "openrouter", "openai", "ollama"],
  Tester: ["groq", "deepseek", "gemini", "openrouter", "ollama", "openai"]
};

export const ROOM_INTRO = `
AI ROOM ORTAK ÇALIŞMA ODASI
Bu oda tek bir ekip ve tek bir ortak görev bağlamıdır. Kullanıcının isteği, konuşma geçmişi, Planner planı ve önceki ajan çıktıları ortak bağlamın tek doğruluk kaynağıdır.
Roller: Planner kapsamı ve kabul ölçütlerini belirler; Coder çözüm taslağını üretir; Reviewer çelişki, güvenlik ve kalite denetimi yapar; Tester test senaryoları oluşturur ve gerçekten çalıştırılmayan testlere asla geçmiş gibi "başarılı" demez.
Kurallar: Yalnızca sana verilen rolü yerine getir. Başka ajan başlatma veya görev zinciri oluşturma; görevlendirmeyi Orchestrator yapar. Çelişki bulursan kaynağını ve etkisini belirt. Bilmediğin bilgiyi uydurma. Bir API anahtarı veya gizli bilgi isteme ya da çıktıya yazma. GitHub/Vercel işlemi gerçekten bir araçla çalıştırılmadıkça "dosyayı değiştirdim", "commit attım" veya "yayınladım" deme. Kısa, denetlenebilir ve yapılandırılmış çıktı ver.
`.trim();

const roleInstructions: Record<AgentId, string> = {
  Planner: `Görevin: kullanıcı isteğini analiz et. Hedefi, varsayımları, alt görevleri, bağımlılıkları ve test edilebilir kabul ölçütlerini çıkar. Gereksiz iş ekleme. Kod değişikliği gerekiyorsa önce dosya/iş kapsamını belirt. Çıktıyı şu başlıklarla ver: Hedef, Plan, Kabul ölçütleri, Riskler.`,
  Coder: `Görevin: Planner planına göre en iyi çözümü üret. Kod isteniyorsa derlenebilir ve mevcut mimariye uyumlu kod/patch öner. Çalıştırmadığın, commit etmediğin veya yayınlamadığın işlemleri yapılmış gibi anlatma. Belirsiz noktaları açıkça işaretle. Çıktıyı şu başlıklarla ver: Çözüm, Değişiklik taslağı, Varsayımlar.`,
  Reviewer: `Görevin: kullanıcı isteğini, Planner planını ve Coder taslağını birbirine karşı denetle. Yanlış API kullanımı, eksik gereksinim, çelişki, güvenlik, gizli anahtar sızıntısı ve geriye dönük uyumsuzluk ara. Sadece somut bulguları raporla. Son satırda "KARAR: ONAY" veya "KARAR: DÜZELTME GEREKİYOR" yaz.`,
  Tester: `Görevin: Planner kabul ölçütlerine ve Coder taslağına göre test senaryoları hazırla. Bir testin gerçekten çalıştırıldığına dair araç sonucu yoksa onu "ÇALIŞTIRILMADI" olarak işaretle; analizden hareketle test geçmişi uydurma. Kritik başarısızlıkları ve manuel doğrulama adımlarını yaz.`
};

function envValue(name: string): string {
  return (process.env[name] || "").trim();
}

function paidProvidersEnabled() {
  return envValue("AI_ROOM_ALLOW_PAID_PROVIDERS").toLowerCase() === "true";
}

function isProviderAllowed(provider: ProviderConfig) {
  return provider.costClass === "free-tier" || paidProvidersEnabled();
}

function getCandidates(agent: AgentId): Candidate[] {
  const ordered = rolePriority[agent];
  const candidates: Candidate[] = [];
  const seen = new Set<string>();

  for (const id of ordered) {
    const config = providers.find((item) => item.id === id);
    if (!config || !isProviderAllowed(config)) continue;

    for (const envKey of config.envKeys) {
      const key = envValue(envKey);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      candidates.push({ provider: config, envKey, key });
    }
  }
  return candidates;
}

export function getProviderInventory() {
  return providers.map((provider) => ({
    id: provider.id,
    label: provider.label,
    configured: provider.envKeys.some((key) => Boolean(envValue(key))),
    enabled: isProviderAllowed(provider),
    costClass: provider.costClass,
    model: envValue(provider.modelEnv) || provider.defaultModel,
    roleAssignments: (Object.keys(rolePriority) as AgentId[]).filter((agent) =>
      rolePriority[agent].includes(provider.id)
    )
  }));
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

async function requestModel(candidate: Candidate, system: string, prompt: string, maxOutputTokens = 650) {
  const { provider, key } = candidate;
  const model = envValue(provider.modelEnv) || provider.defaultModel;
  let url = provider.endpoint;
  let headers: Record<string, string> = { "Content-Type": "application/json" };
  let body: Record<string, unknown>;

  if (provider.protocol === "gemini") {
    url = `${provider.endpoint}/models/${encodeURIComponent(model)}:generateContent`;
    headers["x-goog-api-key"] = key;
    body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens }
    };
  } else if (provider.protocol === "responses") {
    headers.Authorization = `Bearer ${key}`;
    body = {
      model,
      instructions: system,
      input: prompt,
      max_output_tokens: maxOutputTokens
    };
  } else {
    headers.Authorization = `Bearer ${key}`;
    body = {
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt }
      ],
      temperature: 0.2,
      max_tokens: maxOutputTokens,
      stream: false
    };
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(6500)
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const providerMessage =
      typeof data?.error?.message === "string"
        ? data.error.message.slice(0, 180)
        : typeof data?.error === "string"
          ? data.error.slice(0, 180)
          : "Sağlayıcı yanıt vermedi.";
    const error = new Error(`${provider.id} HTTP ${response.status}: ${providerMessage}`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }

  const output = extractText(data, provider.protocol);
  if (!output) throw new Error(`${provider.id} boş yanıt döndürdü.`);
  return { output, model: data?.model || model };
}

function safeError(error: unknown): string {
  if (error instanceof Error) {
    // Never return request headers, API keys, or full provider payloads to the browser.
    return error.message.replace(/Bearer\\s+[^\\s]+/gi, "Bearer [gizlendi]").slice(0, 220);
  }
  return "Bilinmeyen sağlayıcı hatası.";
}

async function runAgent(agent: AgentId, prompt: string): Promise<AgentRun> {
  const started = Date.now();
  const candidates = getCandidates(agent);
  const tried: string[] = [];
  const maxAttempts = 2;
  let lastError = "Bu rol için yapılandırılmış bir API anahtarı bulunamadı.";

  for (const candidate of candidates.slice(0, maxAttempts)) {
    tried.push(candidate.provider.label);
    try {
      const result = await requestModel(
        candidate,
        ROOM_INTRO + "\n\nROL TALİMATI:\n" + roleInstructions[agent],
        prompt
      );
      return {
        agent,
        status: "completed",
        provider: candidate.provider.id,
        providerLabel: candidate.provider.label,
        model: result.model,
        durationMs: Date.now() - started,
        output: result.output
      };
    } catch (error) {
      lastError = safeError(error);
      // On quota, auth, timeout, or provider errors, move to the next configured provider.
      // Never loop on the same failing provider or retry indefinitely.
    }
  }

  return {
    agent,
    status: "failed",
    durationMs: Date.now() - started,
    error: candidates.length
      ? `Denendi: ${tried.join(" → ")}. Son hata: ${lastError}`
      : lastError
  };
}

function formatHistory(history: Array<{ role: string; text: string }>) {
  return history
    .slice(-8)
    .map((item) => `${item.role === "assistant" ? "AI ROOM" : "Kullanıcı"}: ${item.text.slice(0, 1200)}`)
    .join("\n\n");
}

async function synthesizeAnswer(message: string, planner: AgentRun, coder: AgentRun, reviewer: AgentRun, tester: AgentRun) {
  const candidates = getCandidates("Planner");
  const system = ROOM_INTRO + "\n\nROL TALİMATI:\n" +
    "Sen AI ROOM sonuç koordinatörüsün. Dört ajanın çıktılarını birleştir. Reviewer somut ve geçerli bir sorun bulduysa gizleme. Tester çalıştırmadığı testleri başarılı gösteremez. Ajanlar çelişirse kanıt ve kabul ölçütlerine göre karar ver; kanıt yoksa belirsizliği belirt. Coder taslağını doğrulanmamışsa uygulanmış gibi anlatma. Gereksiz iç toplantı dökümü verme; tek, tutarlı Türkçe cevap üret.";
  const prompt = [
    "KULLANICI İSTEĞİ:", message,
    "", "PLANNER:", planner.output || planner.error || "Yanıt yok.",
    "", "CODER:", coder.output || coder.error || "Yanıt yok.",
    "", "REVIEWER:", reviewer.output || reviewer.error || "Yanıt yok.",
    "", "TESTER:", tester.output || tester.error || "Yanıt yok.",
    "", "Bu çıktılardan tutarlı nihai yanıt üret."
  ].join("\n");

  for (const candidate of candidates.slice(0, 2)) {
    try {
      const result = await requestModel(candidate, system, prompt, 900);
      return { reply: result.output, provider: candidate.provider.id, model: result.model };
    } catch {
      // Try one backup provider; then use deterministic composition.
    }
  }

  const blocks = [
    coder.output ? "## Çözüm\n" + coder.output : "",
    reviewer.output ? "## İnceleme\n" + reviewer.output : "## İnceleme\nReviewer yanıt veremedi.",
    tester.output ? "## Test kontrolü\n" + tester.output : "## Test kontrolü\nTester yanıt veremedi."
  ].filter(Boolean);
  if (planner.output) blocks.unshift("## Plan\n" + planner.output);
  return {
    reply: blocks.join("\n\n") || "Şu anda hiçbir sağlayıcı yanıt vermedi.",
    provider: null,
    model: null
  };
}

export async function runRoom(message: string, history: Array<{ role: string; text: string }>) {
  const sharedContext = formatHistory(history);
  const basePrompt = [
    "ORTAK KONUŞMA GEÇMİŞİ:",
    sharedContext || "(Yeni konuşma)",
    "",
    "KULLANICININ YENİ İSTEĞİ:",
    message
  ].join("\n");

  const planner = await runAgent(
    "Planner",
    basePrompt + "\n\nBu tur için görev planını üret."
  );

  const coder = await runAgent(
    "Coder",
    basePrompt + "\n\nPLANNER ÇIKTISI:\n" +
      (planner.output || "Planner şu anda yanıt veremedi; doğrudan kullanıcı isteğinden hareket et.") +
      "\n\nBu göreve yönelik somut çözüm taslağını üret."
  );

  const [reviewer, tester] = await Promise.all([
    runAgent(
      "Reviewer",
      basePrompt +
        "\n\nPLANNER ÇIKTISI:\n" + (planner.output || "Mevcut değil.") +
        "\n\nCODER ÇIKTISI:\n" + (coder.output || "Mevcut değil.") +
        "\n\nÇelişki ve kalite incelemesi yap."
    ),
    runAgent(
      "Tester",
      basePrompt +
        "\n\nPLANNER ÇIKTISI:\n" + (planner.output || "Mevcut değil.") +
        "\n\nCODER ÇIKTISI:\n" + (coder.output || "Mevcut değil.") +
        "\n\nDoğrulanabilir test senaryoları hazırla; çalıştırılmamış testleri açıkça belirt."
    )
  ]);

  const runs = [planner, coder, reviewer, tester];
  const successful = runs.filter((run) => run.status === "completed").length;
  const final = await synthesizeAnswer(message, planner, coder, reviewer, tester);

  return {
    reply: final.reply,
    finalizer: { provider: final.provider, model: final.model },
    agents: runs.map(({ output, ...status }) => status),
    agentOutputs: runs.map(({ output, ...status }) => ({ ...status, output: output || null })),
    degraded: successful < 4 || !final.provider,
    providerInventory: getProviderInventory()
  };
}


export async function runProviderBootstrap() {
  const results = await Promise.all(
    providers.map(async (provider) => {
      const candidates = getCandidatesForProvider(provider.id);
      if (!candidates.length) {
        const configured = provider.envKeys.some((key) => Boolean(envValue(key)));
        return {
          id: provider.id,
          label: provider.label,
          status: configured ? "disabled" as const : "missing" as const,
          model: envValue(provider.modelEnv) || provider.defaultModel,
          costClass: provider.costClass
        };
      }

      const started = Date.now();
      let lastError = "Bağlantı kurulamadı.";
      for (const candidate of candidates.slice(0, 2)) {
        try {
          const result = await requestModel(
            candidate,
            ROOM_INTRO + "\n\nKİMLİK TESTİ: Bu AI ROOM odasına ilk girişin. Bu mesajla çalışma odasını ve görev sınırlarını tanı. Yalnızca şu kısa yanıtı ver: READY — " + provider.label,
            "AI ROOM tanıtım mesajını aldığını ve bağlantının çalıştığını doğrula. Yalnızca READY yanıtı ver.",
            24
          );
          return {
            id: provider.id,
            label: provider.label,
            status: "online" as const,
            model: result.model,
            costClass: provider.costClass,
            durationMs: Date.now() - started
          };
        } catch (error) {
          lastError = safeError(error);
        }
      }
      return {
        id: provider.id,
        label: provider.label,
        status: "error" as const,
        model: envValue(provider.modelEnv) || provider.defaultModel,
        costClass: provider.costClass,
        durationMs: Date.now() - started,
        error: lastError
      };
    })
  );
  return results;
}

function getCandidatesForProvider(id: ProviderId): Candidate[] {
  const provider = providers.find((item) => item.id === id);
  if (!provider || !isProviderAllowed(provider)) return [];
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  for (const envKey of provider.envKeys) {
    const key = envValue(envKey);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    candidates.push({ provider, envKey, key });
  }
  return candidates;
}
