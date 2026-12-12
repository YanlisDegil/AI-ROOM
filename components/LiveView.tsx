"use client";

import UltronAvatar from "@/components/UltronAvatar";

export type LiveAgent = {
  id:string; title:string; task:string;
  status:"idle"|"queued"|"running"|"completed"|"failed"|"skipped";
  provider?:string; model?:string; durationMs?:number;
};
const initial:LiveAgent[]=[
  {id:"Planner",title:"Planner",task:"Kapsam ve kabul ölçütleri",status:"idle"},
  {id:"Coder",title:"Coder",task:"Çözüm ve kod geliştirme",status:"idle"},
  {id:"Reviewer",title:"Reviewer",task:"Kalite ve güvenlik denetimi",status:"idle"},
  {id:"Tester",title:"Tester",task:"Test ve doğrulama",status:"idle"}
];
function stateText(s:LiveAgent["status"]){return s==="queued"?"SIRADA":s==="running"?"ÇALIŞIYOR":s==="completed"?"TAMAMLANDI":s==="failed"?"HATA":s==="skipped"?"ATLANDI":"BEKLEMEDE";}

export default function LiveView({agents=initial,phase="ULTRON görevi bekliyor",elapsed="00:00",active=false}:{agents?:LiveAgent[];phase?:string;elapsed?:string;active?:boolean}) {
  const byId=new Map(agents.map(a=>[a.id,a]));
  const positions=[{id:"Planner",x:"23%",y:"40%"},{id:"Coder",x:"77%",y:"40%"},{id:"Reviewer",x:"32%",y:"75%"},{id:"Tester",x:"69%",y:"75%"}];
  return <section className="live-view">
    <div className="live-view-heading"><div><div className="eyebrow">ULTRON COMMAND CENTER / LIVE FEED</div><h2>Canlı Görünüm</h2><p>Ajanların o anki görevi, sağlayıcısı ve durum geçişleri.</p></div><div className="live-clock"><span className={`live-pulse ${active?"active":"inactive"}`}/>{active?"CANLI":"BEKLEMEDE"} <b>{elapsed}</b></div></div>
    <div className="live-scene-shell">
      <div className="scene-topline"><span><i className="scene-dot"/> KOMUTA ODASI / SEKTÖR 01</span><span>{phase}</span></div>
      <div className="live-scene">
        <svg className="office-map" viewBox="0 0 960 570" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <defs><linearGradient id="officeFloor" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c58a53"/><stop offset=".55" stopColor="#a96c3e"/><stop offset="1" stopColor="#6d422c"/></linearGradient><filter id="officeShadow"><feGaussianBlur stdDeviation="9"/></filter></defs>
          <ellipse cx="480" cy="501" rx="405" ry="46" fill="#000" opacity=".28" filter="url(#officeShadow)"/>
          <path d="M480 26 910 275 480 535 50 278Z" fill="#162331" stroke="#52657a" strokeWidth="5"/><path d="M480 42 887 279 480 513 73 279Z" fill="url(#officeFloor)" stroke="#d19a63" strokeWidth="2"/>
          {Array.from({length:12},(_,i)=><path key={i} d={`M${135+i*31} ${279-i*18} 480 ${513-i*17} ${825-i*31} ${279+i*18}`} stroke="#5c3827" strokeOpacity=".3" strokeWidth="1.5" fill="none"/>)}
          {Array.from({length:12},(_,i)=><path key={i} d={`M${91+i*32} ${279+i*18} 480 ${42+i*39} ${869-i*32} ${279-i*18}`} stroke="#e5b477" strokeOpacity=".2" strokeWidth="1.2" fill="none"/>)}
          <path d="M73 279 73 205 480 0 480 42M887 279 887 205 480 0" fill="none" stroke="#6e8497" strokeWidth="13" opacity=".8"/><path d="M73 205 480 0 887 205" fill="none" stroke="#0b1723" strokeWidth="8"/><path d="M73 205 480 441 887 205" fill="none" stroke="#d1a16c" strokeOpacity=".7" strokeWidth="2"/>
          <path d="M480 42 480 513M73 279 887 279" stroke="#e9bd86" strokeOpacity=".25" strokeWidth="2" strokeDasharray="8 10"/>
          <g><path d="M381 139 480 82 580 139 480 199Z" fill="#213144" stroke="#7890a5" strokeWidth="3"/><path d="M406 141 480 99 554 141 480 185Z" fill="#101b29"/><path d="M435 140 480 114 526 140 480 168Z" fill="#1c3144" stroke="#678198" strokeWidth="2"/></g>
          <g><path d="M100 285 250 198 367 266 215 356Z" fill="#101c29" stroke="#6e8194" strokeWidth="3"/><path d="M100 285 100 309 215 379 215 356Z" fill="#25394a"/><path d="M215 356 367 266 367 290 215 379Z" fill="#1a2b3b"/><path d="M129 282 245 215 335 267 218 335Z" fill="#4a5d70"/></g>
          <g><path d="M599 233 738 153 862 225 720 307Z" fill="#30283d" stroke="#8d82a4" strokeWidth="3"/><path d="M599 233 599 258 720 329 720 307Z" fill="#272338"/><path d="M720 307 862 225 862 251 720 329Z" fill="#1a1c31"/><path d="M628 235 738 173 831 226 720 289Z" fill="#5b506e"/></g>
          <g><path d="M290 405 398 344 490 399 381 462Z" fill="#293a4b" stroke="#8596a5" strokeWidth="3"/><path d="M290 405 290 423 381 478 381 462Z" fill="#172536"/><path d="M381 462 490 399 490 419 381 478Z" fill="#111f2e"/></g>
          <g><path d="M526 390 635 327 738 389 628 452Z" fill="#24374a" stroke="#778ea2" strokeWidth="3"/><path d="M526 390 526 410 628 472 628 452Z" fill="#152536"/><path d="M628 452 738 389 738 411 628 472Z" fill="#101e2d"/></g>
          <g fill="#90a8b7" opacity=".4"><path d="M112 220 112 157 133 145 133 208ZM143 202 143 141 164 129 164 190ZM174 184 174 125 195 114 195 173Z"/><path d="M787 172 787 112 808 124 808 184ZM818 190 818 132 839 144 839 202ZM849 208 849 150 870 162 870 220Z"/></g>
          <g fill="#66d6c1"><circle cx="93" cy="362" r="13"/><circle cx="106" cy="349" r="11"/><circle cx="115" cy="364" r="10"/><circle cx="847" cy="354" r="13"/><circle cx="862" cy="340" r="11"/><circle cx="871" cy="358" r="10"/><circle cx="495" cy="476" r="13"/><circle cx="508" cy="463" r="10"/><circle cx="517" cy="478" r="10"/></g>
        </svg>
        <div className="live-ultron-node"><UltronAvatar size="large" active={agents.some(a=>a.status==="running")} label/><div className="live-ultron-name">Baş Yönetici / ULTRON</div><div className="live-ultron-task">{phase}</div></div>
        {positions.map(p=>{const a=byId.get(p.id)||initial.find(x=>x.id===p.id)!;return <div className={`live-agent-node state-${a.status}`} key={a.id} style={{left:p.x,top:p.y}}><div className="live-agent-avatar">{a.id[0]}</div><div className="live-agent-text"><strong>{a.title}</strong><span>{stateText(a.status)}</span><small>{a.provider||a.task}</small>{a.model&&<small>{a.model}</small>}{a.durationMs!==undefined&&<small>{(a.durationMs/1000).toFixed(1)} sn</small>}</div></div>;})}
      </div>
      <div className="scene-legend"><span><i className="legend-dot running"/>Çalışıyor</span><span><i className="legend-dot waiting"/>Sırada</span><span><i className="legend-dot completed"/>Tamamlandı</span><span><i className="legend-dot failed"/>Hata</span></div>
    </div>
    <div className="live-agent-grid">{agents.map(a=><article className="live-agent-card" key={a.id}><div className={`live-agent-icon state-${a.status}`}>{a.id[0]}</div><div className="live-agent-card-copy"><strong>{a.title}</strong><span>{a.task}</span><small>{a.provider?`${a.provider} · ${a.model||"Model"}`:"Görev bekliyor"}</small></div><b className={`live-agent-state state-${a.status}`}>{stateText(a.status)}</b></article>)}</div>
  </section>;
}
