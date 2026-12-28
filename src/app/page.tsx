import Link from "next/link";
import { Logotipo, Simbolo } from "@/components/marca";
import { BotonLink } from "@/components/ui";
import { EnlacesLegales } from "@/components/legal";
import { PROFESIONES } from "@/lib/profesiones";

const FRICCIONES = [
  {
    titulo: "Tu IVA, fijo y correcto",
    texto: "Eliges tu profesión y tu catálogo llega con el IVA que le toca: 16%, 0% o exento. Sin adivinar.",
  },
  {
    titulo: "Consulta y producto en una factura",
    texto: "¿Vendiste también un medicamento o unas plantillas? Cada renglón lleva su propio IVA.",
  },
  {
    titulo: "El paciente llena sus datos",
    texto: "Mándale un link: sube su constancia o escribe sus datos. Tú ya no persigues RFC ni códigos postales.",
  },
  {
    titulo: "Sabes cuánto apartar",
    texto: "Cada mes ves cuánto facturaste, cuánto IVA cobraste y un estimado de cuánto guardar para impuestos.",
  },
];

export default function Inicio() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5">
        <Logotipo className="text-2xl" />
        <nav className="flex items-center gap-2">
          <BotonLink href="/entrar" variante="fantasma">
            Entrar
          </BotonLink>
          <BotonLink href="/registro">Crear cuenta</BotonLink>
        </nav>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 md:grid-cols-2 md:py-20">
          <div>
            <p className="mb-4 inline-block rounded-full bg-menta px-3 py-1 text-sm font-semibold text-verde">
              Facturación para la salud
            </p>
            <h1 className="text-4xl font-semibold leading-tight sm:text-5xl">
              Factura tu consulta en dos clics, con el IVA correcto de tu profesión.
            </h1>
            <p className="mt-5 text-lg text-gris">
              Para podólogos, nutriólogos, psicólogos, fisioterapeutas, terapeutas, enfermeras, médicos y dentistas que
              trabajan por su cuenta en México.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <BotonLink href="/registro" className="px-6 py-3 text-base">
                Empieza ahora
              </BotonLink>
              <BotonLink href="#precio" variante="secundario" className="px-6 py-3 text-base">
                Ver precio
              </BotonLink>
            </div>
          </div>
          <EjemploFactura />
        </section>

        <section className="bg-white py-16">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="text-2xl font-semibold sm:text-3xl">Lo que hoy te quita tiempo, resuelto</h2>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FRICCIONES.map((f) => (
                <div key={f.titulo} className="rounded-2xl border border-linea p-5">
                  <h3 className="font-semibold">{f.titulo}</h3>
                  <p className="mt-2 text-sm text-gris">{f.texto}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="text-2xl font-semibold sm:text-3xl">Hecho para todo el gremio de la salud</h2>
          <p className="mt-2 text-gris">Elige la tuya y empieza con tu catálogo listo.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {PROFESIONES.map((p) => (
              <Link
                key={p.clave}
                href={`/registro?profesion=${p.clave}`}
                className="rounded-full border border-linea bg-white px-4 py-2 text-sm font-medium hover:border-verde hover:text-verde"
              >
                {p.nombre}
              </Link>
            ))}
          </div>
        </section>

        <section id="precio" className="bg-tinta py-16 text-white">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-semibold text-white sm:text-3xl">Un solo plan, sin letras chiquitas</h2>
              <p className="mt-2 text-white/70">Facturas ilimitadas. Profesional adicional en tu consultorio: $99 al mes.</p>
            </div>
            <div className="rounded-2xl bg-white p-6 text-tinta">
              <p className="font-marca text-4xl font-semibold">
                $199<span className="text-base font-normal text-gris"> al mes</span>
              </p>
              <p className="text-sm text-gris">IVA incluido · facturas ilimitadas</p>
              <BotonLink href="/registro" className="mt-4 w-full">
                Crear mi cuenta
              </BotonLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-8 text-sm text-gris">
        <Logotipo className="text-lg" />
        <EnlacesLegales />
      </footer>
    </div>
  );
}

function EjemploFactura() {
  const renglones = [
    { c: "Consulta podológica", iva: "16%", m: "$600.00" },
    { c: "Antimicótico (medicina de patente)", iva: "0%", m: "$180.00" },
  ];
  return (
    <div className="relative mx-auto w-full max-w-sm rounded-3xl border border-linea bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <span className="font-marca font-semibold">Nueva factura</span>
        <Simbolo className="h-7 w-7" />
      </div>
      <p className="text-sm text-gris">Paciente</p>
      <p className="mb-4 font-medium">María López · LOPM850312AB2</p>
      <ul className="space-y-2">
        {renglones.map((r) => (
          <li key={r.c} className="flex items-center justify-between rounded-xl bg-hueso px-3 py-2 text-sm">
            <span>{r.c}</span>
            <span className="flex items-center gap-2">
              <span className="rounded-full bg-menta px-2 py-0.5 text-xs font-semibold text-verde">IVA {r.iva}</span>
              {r.m}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-gris">¿Cómo te pagó?</p>
      <div className="mt-2 flex gap-2 text-sm">
        <span className="rounded-full border border-linea px-3 py-1">Efectivo</span>
        <span className="rounded-full bg-verde px-3 py-1 text-white">Transferencia</span>
        <span className="rounded-full border border-linea px-3 py-1">Tarjeta</span>
      </div>
      <div className="mt-5 rounded-xl bg-verde py-3 text-center font-semibold text-white">Timbrar factura</div>
    </div>
  );
}
