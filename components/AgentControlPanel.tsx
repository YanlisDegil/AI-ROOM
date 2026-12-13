"use client";

import { useEffect, useMemo, useState } from "react";

type Provider = {
  id:string;label:string;configured:boolean;configuredEnvKey:string|null;configuredEnvKeys:string[];expectedEnvKeys:string[];enabled:boolean;
  costClass:"free-tier"|"potentially-paid";model:string;roleAssignments:string[];
};
type Probe = {id:string;label:string;status:"online"|"error";model:string;durationMs?:number;error?:string};
type Agent = {id:string;title:string;responsibility:string};
type Payload = {
  environment:string;
  build?:{commit:string;ref:string};
  providers:Provider[];
  memory:{configured:boolean;authConfigured:boolean;databaseReady:boolean;databaseError?:string|null;type:string};
  projectTools:{githubConfigured:boolean;vercelConfigured:boolean};
  agents:Agent[];
  note:string;
};

export default function AgentControlPanel() {
  const [data,setData]=useState<Payload|null>(null);
  const [probes,setProbes]=useState<Probe[]>([]);
  const [loading,setLoading]=useState(true);
  const [testing,setTesting]=useState(false);
  const [message,setMessage]=useState("");

  async function refresh() {
    setLoading(true);
    try {
      const response=await fetch("/api/agents/status",{cache:"no-store"});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error||"Durum bilgisi alınamadı.");
      setData(result);
    } catch(error) {
      setMessage(error instanceof Error?error.message:"Durum bilgisi alınamadı.");
    } finally {setLoading(false);}
  }

  async function introduceRoom() {
    if(testing)return;
    setTesting(true);
    setProbes([]);
    setMessage("ULTRON çalışma odası tanıtımını gönderiyor; sadece etkin ücretsiz sağlayıcılar test edilecek.");
    try {
      const response=await fetch("/api/agents/bootstrap",{method:"POST"});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error||"Bağlantı testi tamamlanamadı.");
      setProbes(result.results||[]);
      const results:Probe[]=result.results||[];
      const active=results.filter((item)=>item.status==="online").length;
      const failed=results.filter((item)=>item.status==="error");
      const failureSummary=failed
        .map((item)=>item.label+": "+(item.error||"Bilinmeyen sağlayıcı hatası"))
        .join(" · ");
      setMessage(
        active
          ? `Gerçek bağlantı testi tamamlandı: ${active}/${results.length} sağlayıcı yanıt verdi.${failureSummary ? " Başarısız: "+failureSummary : ""}`
          : results.length
            ? `Hiçbir sağlayıcı yanıt vermedi. Ayrıntı: ${failureSummary}`
            : "Test edilebilecek ücretsiz sağlayıcı anahtarı bulunamadı. Vercel Preview değişkenlerini kontrol et."
      );
    } catch(error) {
      setMessage(error instanceof Error?error.message:"Bağlantı testi tamamlanamadı.");
    } finally {setTesting(false);await refresh();}
  }

  useEffect(()=>{void refresh();},[]);
  const probeById=useMemo(()=>new Map(probes.map(item=>[item.id,item])),[probes]);

  return <div className="agent-control">
    <section className="panel">
      <div className="panel-header"><div><div className="panel-title">ULTRON çalışma odası</div><div className="panel-subtitle">Tek merkezî yönetici, dört uzman ajan ve ortak hafıza</div></div><span className="tag">COMMAND CORE</span></div>
      <p className="agent-control-copy">Her mesajda ULTRON görevleri dağıtır. Ajanların gerçek istek/yanıt durumu Canlı Görünüm sayfasında gösterilir. Bu düğme sağlayıcılara kısa bağlantı testi ve oda tanıtımı gönderir.</p>
      <div className="agent-control-actions"><button className="primary-button" type="button" disabled={testing} onClick={introduceRoom}>{testing?"Bağlantılar test ediliyor...":"Odayı tanıt ve bağlantıları test et"}</button><button className="secondary-button" type="button" disabled={loading} onClick={()=>void refresh()}>{loading?"Yenileniyor...":"Durumu yenile"}</button></div>
      {message&&<div className="agent-control-message" role="status">{message}</div>}
    </section>
    <section className="panel">
      <div className="panel-header"><div><div className="panel-title">Ajan rolleri</div><div className="panel-subtitle">Birbirinin görevini devralmayan kontrollü uzmanlar</div></div><span className="tag">5 AJAN</span></div>
      <div className="agent-control-grid">{(data?.agents||[]).map(agent=>{
        const candidates=(data?.providers||[]).filter(provider=>provider.roleAssignments.includes(agent.id));
        const online=candidates.filter(provider=>probeById.get(provider.id)?.status==="online");
        const usable=candidates.filter(provider=>provider.configured&&provider.enabled);
        return <article className="agent-control-card" key={agent.id}>
          <div className="agent-control-card-head"><strong>{agent.title}</strong><span className={online.length?"live-state online":usable.length?"live-state pending":"live-state offline"}>{online.length?"Bağlantı doğrulandı":usable.length?"Test bekliyor":"Sağlayıcı bekliyor"}</span></div>
          <div className="agent-control-role">{agent.responsibility}</div>
          <div className="agent-control-candidates">{candidates.map(provider=>{
            const probe=probeById.get(provider.id);
            const status=!provider.configured?"Anahtar yok":!provider.enabled?"Ücretli kapalı":probe?.status==="online"?"Yanıt verdi":probe?.status==="error"?"Bağlantı hatası":"Test edilmedi";
            return <span className="agent-provider-chip" key={provider.id} title={probe?.error||undefined} aria-label={provider.label+": "+status+(probe?.error?": "+probe.error:"")}>{provider.label}: {status}</span>;
          })}</div>
        </article>;
      })}</div>
    </section>
    <section className="panel">
      <div className="panel-header"><div><div className="panel-title">Model sağlayıcıları</div><div className="panel-subtitle">Çalışma ortamı: {data?.environment==="preview"?"Preview":data?.environment==="production"?"Production":data?.environment||"Bilinmiyor"} · Sürüm: {data?.build?.commit||"Bilinmiyor"} · Dal: {data?.build?.ref||"Bilinmiyor"} · Anahtar değerleri yalnızca sunucuda okunur</div></div><span className="tag">{data?.providers.filter(p=>p.configured).length??0} anahtar tanımlı</span></div>
      <div className="provider-status-list">{(data?.providers||[]).map(provider=>{
        const probe=probeById.get(provider.id);
        const status=probe?.status==="online"?"Bağlantı başarılı":probe?.status==="error"?"Bağlantı hatası":!provider.configured?"Anahtar yok":!provider.enabled?"Ücretli kullanım kapalı":"Anahtar tanımlı · test bekliyor";
        const state=probe?.status==="online"?"online":probe?.status==="error"?"offline":"pending";
        return <div className="provider-status-row" key={provider.id}>
          <div className="provider-status-main"><strong>{provider.label}</strong><span>{provider.model} · {provider.costClass==="potentially-paid"?"Ücretli olabilir":"Ücretsiz kota olabilir"}</span><small>{provider.configured?(`Algılanan değişken(ler): ${provider.configuredEnvKeys.join(", ")}`):(`Beklenen Vercel değişkeni: ${provider.expectedEnvKeys.join(" veya ")}`)}</small></div>
          <div className={`live-state ${state}`}>{status}</div>
          {probe?.durationMs!==undefined&&<small>{probe.durationMs} ms</small>}
          {probe?.error&&<small className="provider-error" role="status" title={probe.error}>Tanılama: {probe.error}</small>}
        </div>;
      })}</div>
      <p className="helper-text">Yeşil durum, sadece bu panelde yapılan son gerçek testin yanıt verdiğini gösterir. Anahtarın listede bulunması sağlayıcının aktif olduğu anlamına gelmez.</p>
    </section>
    <section className="panel">
      <div className="panel-header"><div><div className="panel-title">Ortak altyapı</div><div className="panel-subtitle">Hesap sistemi, hafıza ve proje araçları</div></div></div>
      <div className="infra-status-list">
        <div className="infra-status-row"><span>Supabase Auth</span><strong className={data?.memory.authConfigured?"text-good":"text-warning"}>{data?.memory.authConfigured?"Anahtarlar hazır":"Kurulum gerekli"}</strong></div>
        <div className="infra-status-row"><span>Supabase kalıcı hafıza</span><strong className={data?.memory.databaseReady?"text-good":"text-warning"}>{data?.memory.databaseReady?"Veritabanı erişimi doğrulandı":data?.memory.authConfigured?"Şema veya erişim kontrolü başarısız":"Kurulum gerekli"}</strong></div>
        <div className="infra-status-row"><span>GitHub araç geçidi</span><strong className="text-warning">{data?.projectTools.githubConfigured?"Token tanımlı · geçit henüz kapalı":"Henüz yapılandırılmadı"}</strong></div>
        <div className="infra-status-row"><span>Vercel araç geçidi</span><strong className="text-warning">{data?.projectTools.vercelConfigured?"Token tanımlı · geçit henüz kapalı":"Henüz yapılandırılmadı"}</strong></div>
      </div>
      <p className="helper-text">Ham GitHub/Vercel tokenları hiçbir modele gönderilmez. Yazma ve canlıya alma işlemleri, izin listesi ve kullanıcı onayı olan ayrı bir araç geçidinden yapılmalıdır.</p>
    </section>
  </div>;
}
