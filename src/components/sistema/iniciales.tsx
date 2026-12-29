import { iniciales } from "@/lib/iniciales";

// Círculo con iniciales para pacientes y clientes en listas y tablas. El tono sale del nombre (siempre el mismo
// para la misma persona) y es solo decorativo: el nombre va escrito al lado.
const TONOS = ["bg-menta text-verde", "bg-[#efeaf7] text-[#5d4596]", "bg-[#e8f0f7] text-[#2f5f86]", "bg-[#f6efe4] text-[#7a5a24]"];

export function Iniciales({ nombre, apagado = false, className = "size-9 text-xs" }: { nombre: string; apagado?: boolean; className?: string }) {
  let h = 0;
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const tono = apagado ? "bg-hueso text-gris ring-1 ring-inset ring-linea" : TONOS[h % TONOS.length];
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full font-semibold ${tono} ${className}`}>
      {iniciales(nombre)}
    </span>
  );
}
