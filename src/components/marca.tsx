// Símbolo y logotipo de fissa: una factura con borde dentado y la cruz de la salud dentro;
// la palabra va en minúsculas con la doble «s» en verde.

export function Simbolo({ className = "h-8 w-8", claro = false }: { className?: string; claro?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M6 3H26A2 2 0 0 1 28 5V28L25 26L22 28L19 26L16 28L13 26L10 28L7 26L4 28V5A2 2 0 0 1 6 3Z"
        fill={claro ? "#FFFFFF" : "#0B6E5B"}
      />
      <rect x="14" y="8.5" width="4" height="11" rx="0.8" fill={claro ? "#0B6E5B" : "#FFFFFF"} />
      <rect x="10.5" y="12" width="11" height="4" rx="0.8" fill={claro ? "#0B6E5B" : "#FFFFFF"} />
    </svg>
  );
}

export function Logotipo({ className = "text-2xl", conSimbolo = true }: { className?: string; conSimbolo?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-marca font-semibold tracking-tight ${className}`}>
      {conSimbolo && <Simbolo className="h-[1.1em] w-[1.1em]" />}
      <span aria-label="fissa">
        <span className="text-tinta">fi</span>
        <span className="text-verde">ss</span>
        <span className="text-tinta">a</span>
      </span>
    </span>
  );
}
