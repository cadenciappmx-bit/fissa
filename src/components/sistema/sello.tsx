// Sello de Fissa (recibo con la cruz) para el timbrado. «esperando» gira mientras la operación real sigue en
// curso; «confirmado» cambia la cruz por una palomita dibujada y solo se usa cuando ya llegó el UUID del CFDI.
const RECIBO = "M3 11Q3 2 12 2H52Q61 2 61 11V60Q61 64 58 62L47 55L34 62Q32 64 30 62L17 55L6 62Q3 64 3 60Z";

export function Sello({ estado }: { estado: "esperando" | "confirmado" }) {
  return (
    <div className="fissa-sello" data-estado={estado} aria-hidden="true">
      <svg viewBox="0 0 64 64" width="50" height="50">
        <path d={RECIBO} fill="#0b6e5b" />
        <g fill="white" className="cruz">
          <rect x="26" y="13" width="12" height="34" rx="2" />
          <rect x="15" y="24" width="34" height="12" rx="2" />
        </g>
        {estado === "confirmado" && (
          <path className="palomita" d="M17 31l10 10 20-22" fill="none" stroke="white" strokeWidth="6.5" strokeLinejoin="round" strokeLinecap="round" pathLength={1} />
        )}
      </svg>
    </div>
  );
}
