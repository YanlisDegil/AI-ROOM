"use client";

type Props = { size?: "small" | "medium" | "large"; active?: boolean; label?: boolean };

export default function UltronAvatar({size="medium",active=false,label=false}:Props) {
  return <div className={`ultron-avatar ultron-${size} ${active?"is-active":""}`} aria-label="ULTRON yapay zekâ çekirdeği">
    <div className="ultron-aura"/><div className="ultron-ring ring-one"/><div className="ultron-ring ring-two"/>
    <svg viewBox="0 0 240 230" role="img" aria-hidden="true">
      <defs>
        <linearGradient id="ultronMetal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#edf2f7"/><stop offset=".24" stopColor="#8291a1"/><stop offset=".58" stopColor="#263544"/><stop offset="1" stopColor="#c2ccd6"/></linearGradient>
        <linearGradient id="ultronShadow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#405264"/><stop offset="1" stopColor="#0a121c"/></linearGradient>
        <linearGradient id="ultronCore" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff2f2"/><stop offset=".38" stopColor="#ff5269"/><stop offset="1" stopColor="#8f1025"/></linearGradient>
        <filter id="ultronGlow"><feGaussianBlur stdDeviation="5" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <path d="M120 11 165 27 194 61 203 112 189 161 160 190 120 210 80 190 51 161 37 112 46 61 75 27Z" fill="url(#ultronShadow)" stroke="#9eafbf" strokeWidth="3"/>
      <path d="M120 20 158 35 184 66 192 111 178 151 153 179 120 195 87 179 62 151 48 111 56 66 82 35Z" fill="url(#ultronMetal)" stroke="#d5dce4" strokeOpacity=".7" strokeWidth="1.3"/>
      <path d="M78 51 120 39 162 51 177 83 159 103 120 93 81 103 63 83Z" fill="#182431" opacity=".88"/>
      <path d="M66 104 94 91 120 100 146 91 174 104 165 149 143 169 120 177 97 169 75 149Z" fill="#101b28" stroke="#758494" strokeWidth="2"/>
      <path d="M67 105 95 94 112 108 91 119 70 118Z" fill="#7e8d9c"/><path d="M173 105 145 94 128 108 149 119 170 118Z" fill="#7e8d9c"/>
      <path d="M78 119 107 111 114 126 91 135 75 131Z" fill="url(#ultronCore)" filter="url(#ultronGlow)"/><path d="M162 119 133 111 126 126 149 135 165 131Z" fill="url(#ultronCore)" filter="url(#ultronGlow)"/>
      <path d="M111 130 120 124 129 130 124 152 120 156 116 152Z" fill="#455565" stroke="#aab7c4" strokeWidth="1"/>
      <path d="M91 147 120 158 149 147 140 168 120 178 100 168Z" fill="#263544" stroke="#8d9aaa" strokeWidth="1.4"/>
      <path d="M104 163 120 168 136 163 128 183 120 186 112 183Z" fill="#111c29"/>
      <path d="M55 70 35 91 45 128 61 143 68 126 61 95Z" fill="#657587" stroke="#d0d7df" strokeWidth="1"/><path d="M185 70 205 91 195 128 179 143 172 126 179 95Z" fill="#657587" stroke="#d0d7df" strokeWidth="1"/>
      <path d="M88 36 120 26 152 36 142 49 120 53 98 49Z" fill="#d2d9e1" opacity=".55"/><path d="M111 16 120 3 129 16 120 28Z" fill="#aab8c6"/>
      <path d="M92 188 120 199 148 188 142 208 120 222 98 208Z" fill="#152331" stroke="#8797a7" strokeWidth="1.5"/>
      <path d="M119 186 119 208" stroke="#ff4459" strokeWidth="2" strokeLinecap="round" filter="url(#ultronGlow)"/>
      <path d="M70 57 54 75M170 57 186 75M82 179 69 162M158 179 171 162" stroke="#d3dde7" strokeOpacity=".5" strokeWidth="2"/>
    </svg>
    <div className="ultron-scanline"/>
    {label&&<div className="ultron-caption"><span className="ultron-live-dot"/>ULTRON <small>COMMAND CORE</small></div>}
  </div>;
}
