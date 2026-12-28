// Marco del celular del diseño aprobado (SVG .phone-hardware, viewBox 0 0 340 680, proporción 1:2):
// titanio, botones laterales, cámara frontal, barra de estado y barra inferior. Medidas sin cambios.
export function MarcoTelefono() {
  return (
    <svg className="phone-hardware" viewBox="0 0 340 680" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="fl-titanium" x2="1" y2=".08">
          <stop stopColor="#505655" /><stop offset=".015" stopColor="#e3e6e3" /><stop offset=".034" stopColor="#9da4a4" /><stop offset=".08" stopColor="#eef0ed" /><stop offset=".16" stopColor="#6e7576" /><stop offset=".38" stopColor="#bfc7c6" /><stop offset=".6" stopColor="#596061" /><stop offset=".86" stopColor="#c1c6c6" /><stop offset=".945" stopColor="#eef0ef" /><stop offset="1" stopColor="#606769" />
        </linearGradient>
        <linearGradient id="fl-rim" x2="0" y2="1">
          <stop stopColor="#f6faf8" /><stop offset=".04" stopColor="#373e40" /><stop offset=".09" stopColor="#d4d9d8" /><stop offset=".17" stopColor="#697071" /><stop offset=".49" stopColor="#999f9d" /><stop offset=".76" stopColor="#555a5b" /><stop offset=".93" stopColor="#c3ccca" /><stop offset=".98" stopColor="#383e40" /><stop offset="1" stopColor="#e8eeee" />
        </linearGradient>
        <linearGradient id="fl-key-metal">
          <stop stopColor="#434a49" /><stop offset=".34" stopColor="#d9deda" /><stop offset=".63" stopColor="#787e7e" /><stop offset="1" stopColor="#343b3c" />
        </linearGradient>
        <radialGradient id="fl-front-camera"><stop stopColor="#172447" /><stop offset=".43" stopColor="#0b0f20" /><stop offset=".77" stopColor="#24303f" /><stop offset="1" stopColor="#080911" /></radialGradient>
        <linearGradient id="fl-glass" x2=".4" y2="1"><stop stopColor="#ffffff" /><stop offset="1" stopColor="#f5f8f7" /></linearGradient>
      </defs>
      <g fill="url(#fl-key-metal)" stroke="#424a49" strokeWidth=".6">
        <rect x="1" y="113" width="5" height="25" rx="2.4" /><rect x=".6" y="161" width="6" height="49" rx="2.4" /><rect x=".6" y="221" width="6" height="49" rx="2.4" />
        <rect x="333.5" y="192" width="6" height="80" rx="2.4" />
      </g>
      <rect x="3.5" y="1" width="333" height="678" rx="53" fill="url(#fl-titanium)" stroke="#444b4a" />
      <rect x="4.9" y="2.4" width="330.2" height="675.2" rx="51.6" stroke="url(#fl-rim)" strokeWidth="2.4" fill="none" />
      <path d="M3.2 77H8M332 77h4.8M3.2 603H8M332 603h4.8M81 .8v5M259 674v5" stroke="#434849" strokeWidth="3.4" opacity=".68" />
      <rect x="7.4" y="4.9" width="325.2" height="670.2" rx="49.7" fill="#090a0b" stroke="#222627" strokeWidth="1.4" />
      <rect x="8.4" y="6" width="323.2" height="668" rx="48.6" stroke="#414443" strokeWidth=".6" fill="none" />
      <rect x="14" y="11.6" width="312" height="656.8" rx="43.2" fill="url(#fl-glass)" />
      <rect x="144" y="6.3" width="52" height="2.2" rx="1.1" fill="#292c2e" />
      <rect x="124" y="20" width="92" height="25.5" rx="12.75" fill="#030405" />
      <circle cx="202.6" cy="32.75" r="5.2" fill="url(#fl-front-camera)" /><circle cx="204.2" cy="31.2" r="1.2" fill="#567099" opacity=".65" />
      <g fill="#101514">
        {/* La fuente es la Inter de la landing (variable de next/font); en el original, «inter, sans-serif». */}
        <text x="64" y="38" textAnchor="middle" style={{ fontFamily: "var(--fl-inter), sans-serif" }} fontSize="14" fontWeight="700" letterSpacing="-.35">
          9:41
        </text>
        <rect x="236" y="34" width="3" height="4" rx=".8" /><rect x="240" y="32" width="3" height="6" rx=".8" /><rect x="244" y="30" width="3" height="8" rx=".8" /><rect x="248" y="28" width="3" height="10" rx=".8" />
        <path d="M256 30.8q7-6 14 0l-1.7 1.8q-5.3-4.3-10.6 0zm2.9 3q4.1-3.5 8.2 0l-1.6 1.7q-2.5-2-5 0zm2.7 2.9q1.4-1.4 2.8 0l-1.4 1.6z" />
        <rect x="275" y="27.9" width="20.6" height="10.2" rx="2.8" stroke="#78807e" strokeWidth="1" fill="none" /><rect x="276.5" y="29.4" width="17.6" height="7.2" rx="1.6" /><path d="M297 31q3 2 0 4z" />
        <rect x="113" y="654" width="114" height="4.5" rx="2.25" />
      </g>
    </svg>
  );
}
