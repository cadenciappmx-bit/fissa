import type { Metadata } from "next";
import Link from "next/link";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { pesos } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import { pacientesConDeducibles } from "@/lib/resumen/datos";
import { anioPorOmision, aniosDisponibles, temporadaDeDeclaracion } from "@/lib/resumen/deducibles";
import { BotonMandarATodos } from "./formularios";

export const metadata: Metadata = { title: "Deducibles de tus pacientes" };

export default async function Deducibles({ searchParams }: PageProps<"/app/deducibles">) {
  const { profesional } = await requerirProfesional("pacientes");
  const parametros = await searchParams;
  const ahora = new Date();
  const anios = aniosDisponibles(ahora);
  const pedido = Number(parametros.anio);
  const anio = anios.includes(pedido) ? pedido : anioPorOmision(ahora);
  const pacientes = await pacientesConDeducibles(db, profesional.id, anio);
  const porMandar = pacientes.filter((p) => p.email && !p.envio?.correoEnviado);
  const total = pacientes.reduce((s, p) => s + p.totales.deducible, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Deducibles de tus pacientes</h1>
          <p className="text-gris">Para su declaración anual: las facturas que pueden deducir, listas para mandar.</p>
        </div>
        <nav aria-label="Año" className="flex gap-2 text-sm">
          {anios.map((a) => (
            <Link
              key={a}
              href={`/app/deducibles?anio=${a}`}
              aria-current={a === anio ? "page" : undefined}
              className={`rounded-xl border px-3 py-2 ${a === anio ? "border-verde bg-menta font-semibold text-verde" : "border-linea bg-white hover:border-verde"}`}
            >
              {a}
            </Link>
          ))}
        </nav>
      </div>

      {temporadaDeDeclaracion(ahora) && anio === anioPorOmision(ahora) && (
        <Aviso titulo={`Tus pacientes declaran en abril`}>
          Mándales su lista de {anio}: con ella ven en un solo lugar lo que pueden deducir y tienen los XML a la mano.
        </Aviso>
      )}

      {pacientes.length === 0 ? (
        <Tarjeta>
          <p className="text-gris">
            En {anio} no hay facturas que tus pacientes hayan pedido para deducir (uso «Gastos médicos»). Aparecen aquí en cuanto factures con ese uso.
          </p>
        </Tarjeta>
      ) : (
        <>
          <Tarjeta className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-gris">
                {pacientes.length} {pacientes.length === 1 ? "paciente" : "pacientes"} con facturas para deducir en {anio}
              </p>
              <p className="font-marca text-2xl font-semibold tabular-nums text-verde">{pesos(total)}</p>
              <p className="text-xs text-gris">deducible en total, pagado con tarjeta, transferencia o cheque</p>
            </div>
            <BotonMandarATodos anio={anio} cuantos={porMandar.length} />
          </Tarjeta>

          <Tarjeta className="p-0">
            <ul className="divide-y divide-linea">
              {pacientes.map((p) => (
                <li key={p.pacienteId}>
                  <Link href={`/app/deducibles/${p.pacienteId}?anio=${anio}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-hueso">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.nombre}</span>
                      <span className="block text-xs text-gris">
                        {p.totales.facturas} {p.totales.facturas === 1 ? "factura" : "facturas"}
                        {p.totales.noDeducible > 0 ? ` · ${pesos(p.totales.noDeducible)} no deducible` : ""}
                        {p.totales.revisar > 0 ? ` · ${pesos(p.totales.revisar)} por revisar` : ""}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      {p.envio?.correoEnviado ? (
                        <Etiqueta tono="verde">Enviado el {fechaCorta(p.envio.correoEnviado)}</Etiqueta>
                      ) : p.email ? (
                        <Etiqueta tono="gris">Por mandar</Etiqueta>
                      ) : (
                        <Etiqueta tono="ambar">Sin correo</Etiqueta>
                      )}
                      <span className="font-semibold tabular-nums">{pesos(p.totales.deducible)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Tarjeta>
          <p className="text-xs text-gris">
            Fissa revisa el uso de la factura, el régimen del paciente y cómo te pagó. El paciente aplica el tope de deducciones en su declaración.
          </p>
        </>
      )}
    </div>
  );
}
