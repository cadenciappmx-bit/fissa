import Link from "next/link";
import { Logotipo } from "@/components/marca";
import { EnlacesLegales } from "@/components/legal";
import { Icono, type NombreIcono } from "@/components/sistema/iconos";

const VENTAJAS: { icono: NombreIcono; texto: string }[] = [
  { icono: "ReceiptText", texto: "El IVA correcto según tu profesión y tu consultorio" },
  { icono: "Link2", texto: "Tu paciente llena sus datos fiscales desde su celular" },
  { icono: "PiggyBank", texto: "Sabes cuánto apartar para tus impuestos cada mes" },
];

/** Entrar, registro, recuperar e invitación: la marca a la izquierda en escritorio y el formulario al centro. */
export default function LayoutCuenta({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh flex-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-verde p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <svg aria-hidden="true" viewBox="0 0 400 400" className="pointer-events-none absolute -top-40 -right-40 size-[560px] text-white/10">
          {[60, 100, 140, 180].map((r) => (
            <circle key={r} cx="200" cy="200" r={r} fill="none" stroke="currentColor" strokeWidth="1" />
          ))}
        </svg>
        <Link href="/" className="relative w-fit rounded-xl bg-white px-3 py-2">
          <Logotipo className="text-[26px]" />
        </Link>
        <div className="relative max-w-md">
          <p className="font-marca text-[40px] leading-[1.08] font-semibold tracking-[-0.055em]">Factura en dos clics, con el IVA correcto.</p>
          <ul className="mt-8 space-y-4">
            {VENTAJAS.map((v) => (
              <li key={v.texto} className="flex items-center gap-3 text-[15px] text-white/90">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/12">
                  <Icono nombre={v.icono} className="size-[18px]" />
                </span>
                {v.texto}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/70">Para profesionales de la salud independientes en México.</p>
      </aside>
      <div className="flex flex-col items-center px-4 py-10 sm:py-14">
        <Link href="/" className="mb-8 lg:hidden">
          <Logotipo className="text-3xl" />
        </Link>
        <main className="my-auto w-full max-w-md">{children}</main>
        <footer className="mt-8 text-sm text-gris">
          <EnlacesLegales className="justify-center" />
        </footer>
      </div>
    </div>
  );
}
