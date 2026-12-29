"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Aviso as Caja, Boton, Etiqueta, Tarjeta } from "@/components/ui";
import { pesos } from "@/lib/dinero";
import { ETIQUETA_TRATAMIENTO } from "@/lib/fiscal/iva";
import {
  calcularFactura,
  FORMAS_DE_PAGO,
  r2,
  type Aviso,
  type EntradaMotor,
  type FormaDePago,
  type UsoParaMotor,
} from "@/lib/fiscal/motor";
import type { PreguntaServicio } from "@/lib/catalogo/decision";
import type { Pregunta } from "@/lib/compras/identificar";
import type { RenglonEntrada } from "@/lib/fiscal/motor";
import { PreguntaDeServicio } from "../catalogo/formulario";
import { PreguntaArticulo } from "../productos/componentes";
import { facturar, type EstadoFacturar } from "./acciones";

/** Lo que la pantalla necesita de cada concepto: el renglón ya decidido por el catálogo (o bloqueado con su ruta). */
export type ConceptoUI = Omit<RenglonEntrada, "precio"> & {
  id: string;
  nombre: string;
  frecuente: boolean;
  precio: number | null;
  /** Pregunta que se contesta aquí mismo para desbloquearlo (servicio o artículo). */
  resolver: { servicio: PreguntaServicio } | { articuloId: string; pregunta: Pregunta } | null;
};
export type PacienteUI = {
  id: string;
  nombre: string;
  rfc: string | null;
  regimenFiscal: string | null;
  codigoPostal: string | null;
  usoCfdi: string | null;
  persona: "FISICA" | "MORAL" | null;
  completo: boolean;
  email: string | null;
};
type ConsultorioUI = EntradaMotor["consultorio"] & {
  id: string;
  nombre: string;
  serie: string;
  folioSiguiente: number;
};
type UsoUI = UsoParaMotor & { descripcion: string };
/** Factura que se va a rehacer (cancelación con motivo 01): la pantalla empieza con sus datos. */
export type CorrigeUI = {
  id: string;
  folio: string;
  consultorioId: string;
  pacienteId: string | null;
  lineas: { conceptoId: string; cantidad: number; precio: number; descripcion: string }[];
  pago: FormaDePago | "pendiente" | null;
  usoCfdi: string | null;
};
type Linea = {
  clave: number;
  conceptoId: string;
  cantidad: string;
  precio: string;
  descripcion: string;
};

const NOMBRE_USO: Record<string, string> = {
  D01: "Gastos médicos (deducible)",
  D02: "Gastos por incapacidad o discapacidad",
  G03: "Gastos en general",
  S01: "Sin efectos fiscales",
};

const ESTILO_AVISO = {
  bloqueo: "border-error/30 bg-error-claro text-error",
  aviso: "border-ambar bg-ambar-claro text-tinta",
  info: "border-linea bg-hueso text-gris",
} as const;

function numero(texto: string): number {
  const n = Number(texto.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function Facturar({
  emisor,
  consultorios,
  conceptos: conceptosDelCatalogo,
  pacientes,
  usos,
  pacienteInicial,
  ahora,
  corrige = null,
}: {
  emisor: Omit<EntradaMotor["emisor"], "sellosVencen"> & {
    sellosVencen: string | null;
  };
  consultorios: ConsultorioUI[];
  conceptos: ConceptoUI[];
  pacientes: PacienteUI[];
  usos: UsoUI[];
  pacienteInicial: string | null;
  ahora: string;
  corrige?: CorrigeUI | null;
}) {
  const [estado, accion, enviando] = useActionState<EstadoFacturar, FormData>(
    facturar,
    {},
  );
  const [consultorioId, setConsultorioId] = useState(
    corrige && consultorios.some((c) => c.id === corrige.consultorioId)
      ? corrige.consultorioId
      : (consultorios[0]?.id ?? ""),
  );
  const [destino, setDestino] = useState<string | "publico" | null>(
    corrige ? corrige.pacienteId : pacienteInicial,
  );
  const [busqueda, setBusqueda] = useState("");
  const [pago, setPago] = useState<FormaDePago | "pendiente" | null>(corrige?.pago ?? null);
  const [usoElegido, setUsoElegido] = useState<string | null>(corrige?.usoCfdi ?? null);
  // Por omisión se manda por correo si el paciente tiene correo; se guarda a quién se le quitó la palomita.
  const [sinCorreoPara, setSinCorreoPara] = useState<string | null>(null);
  const [siguienteClave, setSiguienteClave] = useState((corrige?.lineas.length ?? 1) + 1);
  const conceptos = conceptosDelCatalogo;
  const [lineas, setLineas] = useState<Linea[]>(() => {
    if (corrige?.lineas.length) {
      return corrige.lineas.map((l, i) => ({
        clave: i + 1,
        conceptoId: l.conceptoId,
        cantidad: String(l.cantidad),
        precio: String(l.precio),
        descripcion: l.descripcion,
      }));
    }
    const primero =
      conceptosDelCatalogo.find((c) => c.frecuente) ??
      conceptosDelCatalogo.find((c) => c.tipo === "SERVICIO");
    return primero
      ? [
          {
            clave: 1,
            conceptoId: primero.id,
            cantidad: "1",
            precio: primero.precio ? String(primero.precio) : "",
            descripcion: primero.nombre,
          },
        ]
      : [];
  });

  const consultorio =
    consultorios.find((c) => c.id === consultorioId) ?? consultorios[0];
  const paciente =
    destino && destino !== "publico"
      ? (pacientes.find((p) => p.id === destino) ?? null)
      : null;
  const ventaPublico = destino === "publico";
  const porId = new Map(conceptos.map((c) => [c.id, c]));

  const usosDelPaciente = paciente?.completo
    ? usos.filter(
        (u) =>
          u.regimenes.includes(paciente.regimenFiscal!) &&
          (paciente.persona === "MORAL" ? u.moral : u.fisica) &&
          (NOMBRE_USO[u.clave] || u.clave === paciente.usoCfdi),
      )
    : [];
  const uso = usoElegido ?? paciente?.usoCfdi ?? null;

  const resultado = !consultorio
    ? null
    : calcularFactura({
        emisor: {
          ...emisor,
          sellosVencen: emisor.sellosVencen
            ? new Date(emisor.sellosVencen)
            : null,
        },
        consultorio,
        receptor: paciente?.completo
          ? {
              rfc: paciente.rfc!,
              nombre: paciente.nombre,
              regimen: paciente.regimenFiscal!,
              codigoPostal: paciente.codigoPostal!,
              persona: paciente.persona ?? "FISICA",
            }
          : null,
        renglones: lineas.map((l) => ({
          ...porId.get(l.conceptoId)!,
          descripcion: l.descripcion,
          cantidad: numero(l.cantidad),
          precio: l.precio.trim() ? numero(l.precio) : NaN,
        })),
        pago: {
          forma: pago === "pendiente" ? null : pago,
          pendiente: pago === "pendiente",
        },
        usoCfdi: uso,
        usos,
        ahora: new Date(ahora),
      });

  // Si aún no hay a quién facturarle, solo cuentan los avisos de los conceptos y el pago.
  const avisos: Aviso[] = (resultado?.avisos ?? []).filter((a) => {
    if (!destino)
      return !["R011", "R002", "R005"].includes(a.regla);
    if (paciente && !paciente.completo)
      return !["R011", "R002", "R005", "R003"].includes(a.regla);
    return true;
  });
  const bloqueos = avisos.filter((a) => a.nivel === "bloqueo");

  function agregar(c: ConceptoUI, precio?: number) {
    const existente = lineas.find((l) => l.conceptoId === c.id);
    if (existente) {
      setLineas(
        lineas.map((l) =>
          l === existente
            ? { ...l, cantidad: String(numero(l.cantidad) + 1) }
            : l,
        ),
      );
    } else {
      setLineas([
        ...lineas,
        {
          clave: siguienteClave,
          conceptoId: c.id,
          cantidad: "1",
          precio: precio ? String(precio) : c.precio ? String(c.precio) : "",
          descripcion: c.nombre,
        },
      ]);
      setSiguienteClave(siguienteClave + 1);
    }
  }
  const cambiar = (clave: number, cambio: Partial<Linea>) =>
    setLineas(lineas.map((l) => (l.clave === clave ? { ...l, ...cambio } : l)));

  const coincidencias = busqueda.trim()
    ? pacientes
        .filter((p) =>
          `${p.nombre} ${p.rfc ?? ""}`
            .toLowerCase()
            .includes(busqueda.trim().toLowerCase()),
        )
        .slice(0, 8)
    : pacientes.slice(0, 5);

  const tipoAccion = ventaPublico
    ? "venta-publico"
    : paciente && !paciente.completo
      ? "pedir-datos"
      : "timbrar";
  const textoBoton = !destino
    ? "Elige a quién le facturas"
    : ventaPublico
      ? "Registrar venta"
      : paciente && !paciente.completo
        ? "Guardar y pedirle sus datos"
        : "Timbrar factura";
  const mandarCorreo = paciente?.completo && paciente.email && sinCorreoPara !== paciente.id;
  const datos = JSON.stringify({
    accion: tipoAccion,
    consultorioId,
    pacienteId: paciente?.id ?? null,
    renglones: lineas.map((l) => ({
      conceptoId: l.conceptoId,
      cantidad: numero(l.cantidad),
      precio: l.precio.trim() ? numero(l.precio) : null,
      descripcion: l.descripcion,
    })),
    pago: {
      forma: pago === "pendiente" ? null : pago,
      pendiente: pago === "pendiente",
    },
    usoCfdi: uso,
    correo: tipoAccion === "pedir-datos" || Boolean(mandarCorreo),
    corrige: corrige?.id ?? null,
  });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5">
        {corrige && (
          <Caja titulo={`Estás rehaciendo la factura ${corrige.folio}`}>
            Corrige lo que haga falta y tímbrala. En cuanto quede timbrada, Fissa cancela la{" "}
            {corrige.folio} y deja dicho en la nueva que la sustituye.
          </Caja>
        )}
        {consultorios.length > 1 && (
          <Tarjeta className="space-y-3">
            <h2 className="font-semibold">¿En qué consultorio?</h2>
            <div
              className="flex flex-wrap gap-2"
              role="radiogroup"
              aria-label="Consultorio"
            >
              {consultorios.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={c.id === consultorioId}
                  onClick={() => setConsultorioId(c.id)}
                  className={`rounded-xl border px-3 py-2 text-left text-sm ${c.id === consultorioId ? "border-verde bg-menta" : "border-linea bg-white hover:border-verde"}`}
                >
                  <span className="block font-semibold">{c.nombre}</span>
                  <span className="block text-xs text-gris">
                    Serie {c.serie} · CP {c.codigoPostal}
                    {c.zona !== "GENERAL" && c.avisoFronterizo
                      ? " · IVA 8%"
                      : ""}
                  </span>
                </button>
              ))}
            </div>
          </Tarjeta>
        )}

        <Tarjeta className="space-y-3">
          <h2 className="font-semibold">¿A quién le facturas?</h2>
          {destino ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-verde bg-menta px-4 py-3">
              <div className="min-w-0">
                {ventaPublico ? (
                  <>
                    <p className="font-semibold">
                      Sin factura · venta al público
                    </p>
                    <p className="text-sm text-gris">
                      Se junta en tu factura global.{" "}
                      <Link href="/app/facturas/globales/capturar" className="font-semibold text-verde hover:underline">
                        ¿Varias? Regístralas juntas
                      </Link>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="truncate font-semibold">{paciente?.nombre}</p>
                    <p className="text-sm text-gris">
                      {paciente?.completo
                        ? `${paciente.rfc} · CP ${paciente.codigoPostal}`
                        : "Faltan sus datos fiscales: le mandas un link y la factura se timbra cuando los llene."}
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                className="text-sm font-semibold text-verde hover:underline"
                onClick={() => {
                  setDestino(null);
                  setUsoElegido(null);
                }}
              >
                Cambiar
              </button>
            </div>
          ) : (
            <>
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Busca por nombre o RFC"
                aria-label="Buscar paciente"
                className="w-full rounded-xl border border-linea bg-white px-3 py-2.5 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta"
              />
              <ul className="divide-y divide-linea rounded-xl border border-linea">
                {coincidencias.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setDestino(p.id);
                        setUsoElegido(null);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-hueso"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {p.nombre}
                        </span>
                        <span className="block text-xs text-gris">
                          {p.rfc ?? "Sin datos fiscales"}
                        </span>
                      </span>
                      {!p.completo && (
                        <Etiqueta tono="ambar">Faltan datos</Etiqueta>
                      )}
                    </button>
                  </li>
                ))}
                {coincidencias.length === 0 && (
                  <li className="px-4 py-2.5 text-sm text-gris">
                    Nadie coincide.
                  </li>
                )}
              </ul>
              <div className="flex flex-wrap gap-2">
                {!corrige && (
                  <Boton
                    type="button"
                    variante="secundario"
                    onClick={() => setDestino("publico")}
                  >
                    No quiere factura
                  </Boton>
                )}
                <Link
                  href="/app/pacientes/nuevo"
                  className="inline-flex items-center px-2 text-sm font-semibold text-verde hover:underline"
                >
                  + Paciente nuevo
                </Link>
              </div>
            </>
          )}
        </Tarjeta>

        <Tarjeta className="space-y-4">
          <h2 className="font-semibold">¿Qué le facturas?</h2>
          <div className="flex flex-wrap gap-2">
            {conceptos.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => agregar(c)}
                className={`rounded-full border px-3 py-1.5 text-sm ${c.frecuente ? "border-verde/40 bg-menta text-verde" : "border-linea bg-white text-tinta"} hover:border-verde`}
              >
                + {c.nombre}
                {c.precio ? (
                  <span className="text-gris"> · {pesos(c.precio)}</span>
                ) : null}
              </button>
            ))}
            <Link
              href="/app/productos"
              className="rounded-full border border-dashed border-verde px-3 py-1.5 text-sm font-semibold text-verde hover:bg-menta"
            >
              + Otro producto
            </Link>
          </div>
          {lineas.length === 0 ? (
            <p className="text-sm text-gris">
              Toca un concepto para agregarlo.
            </p>
          ) : (
            <ul className="space-y-3">
              {lineas.map((l, i) => {
                const c = porId.get(l.conceptoId)!;
                const calculado = resultado?.renglones[i];
                const avisosDelRenglon = avisos.filter((a) => a.renglon === i);
                return (
                  <li
                    key={l.clave}
                    className="space-y-2 rounded-xl border border-linea p-3"
                  >
                    <div className="flex items-start gap-2">
                      <input
                        value={l.descripcion}
                        onChange={(e) =>
                          cambiar(l.clave, { descripcion: e.target.value })
                        }
                        aria-label={`Descripción de ${c.nombre}`}
                        className="min-w-0 flex-1 rounded-lg border border-transparent px-2 py-1 font-medium hover:border-linea focus:border-verde focus:outline-none"
                      />
                      {calculado?.tratamiento && (
                        <Etiqueta
                          tono={
                            calculado.tratamiento === "TASA_8"
                              ? "ambar"
                              : "verde"
                          }
                        >
                          {calculado.tratamiento === "EXENTO"
                            ? "Exento"
                            : `IVA ${ETIQUETA_TRATAMIENTO[calculado.tratamiento]}`}
                        </Etiqueta>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setLineas(lineas.filter((x) => x.clave !== l.clave))
                        }
                        aria-label={`Quitar ${c.nombre}`}
                        className="rounded-lg px-2 text-gris hover:bg-error-claro hover:text-error"
                      >
                        ×
                      </button>
                    </div>
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="text-sm">
                        <span className="mb-1 block text-gris">Cantidad</span>
                        <input
                          value={l.cantidad}
                          onChange={(e) =>
                            cambiar(l.clave, { cantidad: e.target.value })
                          }
                          inputMode="decimal"
                          aria-label={`Cantidad de ${c.nombre}`}
                          className="w-20 rounded-lg border border-linea px-2 py-1.5"
                        />
                      </label>
                      <label className="text-sm">
                        <span className="mb-1 block text-gris">
                          Precio
                          {calculado?.tratamiento === "TASA_16" ||
                          calculado?.tratamiento === "TASA_8"
                            ? c.precioConIva
                              ? " con IVA"
                              : " antes de IVA"
                            : ""}
                        </span>
                        <span className="flex items-center rounded-lg border border-linea px-2">
                          <span className="text-gris">$</span>
                          <input
                            value={l.precio}
                            onChange={(e) =>
                              cambiar(l.clave, { precio: e.target.value })
                            }
                            inputMode="decimal"
                            aria-label={`Precio de ${c.nombre}`}
                            className="w-24 px-1 py-1.5 outline-none"
                          />
                        </span>
                      </label>
                      {calculado && calculado.importe > 0 && calculado.tratamiento && (
                        <p className="ml-auto text-sm text-gris">
                          {pesos(r2(calculado.importe))} + IVA{" "}
                          {pesos(r2(calculado.ivaImporte))} ={" "}
                          <span className="font-semibold text-tinta">
                            {pesos(
                              r2(calculado.importe + calculado.ivaImporte),
                            )}
                          </span>
                        </p>
                      )}
                    </div>
                    {avisosDelRenglon.map((a) => (
                      <p
                        key={a.texto}
                        className={`rounded-lg border px-3 py-2 text-xs ${ESTILO_AVISO[a.nivel]}`}
                      >
                        {a.texto}
                        {a.faltantes?.map((f) =>
                          f.href && !c.resolver ? (
                            <Link key={f.texto} href={f.href} className="ml-1 font-semibold underline">
                              {f.texto}
                            </Link>
                          ) : c.resolver ? null : (
                            <span key={f.texto} className="ml-1">{f.texto}</span>
                          ),
                        )}
                      </p>
                    ))}
                    {c.bloqueo && c.resolver && "servicio" in c.resolver && <PreguntaDeServicio id={c.id} pregunta={c.resolver.servicio} />}
                    {c.bloqueo && c.resolver && "articuloId" in c.resolver && (
                      <div className="rounded-xl bg-menta p-3">
                        <PreguntaArticulo articuloId={c.resolver.articuloId} pregunta={c.resolver.pregunta} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Tarjeta>

        <Tarjeta className="space-y-3">
          <h2 className="font-semibold">¿Cómo te pagó?</h2>
          <div
            className="grid grid-cols-2 gap-2 sm:grid-cols-3"
            role="radiogroup"
            aria-label="Forma de pago"
          >
            {FORMAS_DE_PAGO.map((f) => (
              <button
                key={f.clave}
                type="button"
                role="radio"
                aria-checked={pago === f.clave}
                onClick={() => setPago(f.clave)}
                className={`rounded-xl border px-3 py-2.5 text-sm font-medium ${pago === f.clave ? "border-verde bg-menta text-verde" : "border-linea bg-white hover:border-verde"}`}
              >
                {f.texto}
              </button>
            ))}
          </div>
        </Tarjeta>

        {paciente?.completo && (
          <Tarjeta className="space-y-3">
            <h2 className="font-semibold">¿Para qué usará la factura?</h2>
            <select
              value={uso ?? ""}
              onChange={(e) => setUsoElegido(e.target.value)}
              aria-label="Uso de la factura"
              className="w-full rounded-xl border border-linea bg-white px-3 py-2.5 text-base outline-none focus:border-verde focus:ring-2 focus:ring-menta"
            >
              {!uso && <option value="">Elige</option>}
              {usosDelPaciente.map((u) => (
                <option key={u.clave} value={u.clave}>
                  {NOMBRE_USO[u.clave] ?? u.descripcion.replace(/\.$/, "")} (
                  {u.clave})
                </option>
              ))}
            </select>
            <p className="text-xs text-gris">
              Viene de los datos de tu paciente; cámbialo solo si te lo pidió.
            </p>
          </Tarjeta>
        )}
      </div>

      <aside className="lg:sticky lg:top-6 lg:self-start" aria-label="Vista previa">
        <form
          action={accion}
          className="space-y-4 rounded-2xl border border-linea bg-white p-5"
        >
          <input type="hidden" name="datos" value={datos} />
          <h2 className="font-semibold">Vista previa</h2>
          {resultado && (
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-gris">Subtotal</dt>
                <dd>{pesos(resultado.subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-gris">IVA</dt>
                <dd>{pesos(resultado.iva)}</dd>
              </div>
              {resultado.isrRetenido > 0 && (
                <div className="flex justify-between gap-2">
                  <dt className="text-gris">Retención de ISR</dt>
                  <dd>−{pesos(resultado.isrRetenido)}</dd>
                </div>
              )}
              {resultado.ivaRetenido > 0 && (
                <div className="flex justify-between gap-2">
                  <dt className="text-gris">Retención de IVA</dt>
                  <dd>−{pesos(resultado.ivaRetenido)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2 border-t border-linea pt-2 text-base font-semibold">
                <dt>Total</dt>
                <dd data-testid="total">{pesos(resultado.total)}</dd>
              </div>
            </dl>
          )}
          {paciente?.completo && resultado && (
            <p className="text-xs text-gris">
              {consultorio?.nombre} · Serie {consultorio?.serie}, folio{" "}
              {consultorio?.folioSiguiente} ·{" "}
              {resultado.metodoPago === "PPD"
                ? "Pago pendiente"
                : FORMAS_DE_PAGO.find((f) => f.clave === resultado.formaPago)
                    ?.texto}
            </p>
          )}

          {avisos.filter((a) => a.renglon === undefined).length > 0 && (
            <ul className="space-y-2">
              {avisos
                .filter((a) => a.renglon === undefined)
                .sort((a, b) => Number(a.categoria === "deducibilidad") - Number(b.categoria === "deducibilidad"))
                .map((a) => (
                  <li
                    key={a.texto}
                    className={`rounded-lg border px-3 py-2 text-xs ${ESTILO_AVISO[a.nivel]}`}
                  >
                    {a.categoria === "deducibilidad" && <strong>Para que tu paciente deduzca: </strong>}
                    {a.texto}
                  </li>
                ))}
            </ul>
          )}
          {paciente?.completo &&
            (paciente.email ? (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(mandarCorreo)}
                  onChange={(e) => setSinCorreoPara(e.target.checked ? null : paciente.id)}
                  className="mt-0.5 h-4 w-4 accent-verde"
                />
                <span>
                  Mandársela por correo a <span className="break-all">{paciente.email}</span>
                </span>
              </label>
            ) : (
              <p className="text-xs text-gris">Sin correo guardado: al timbrar la compartes por WhatsApp o la descargas.</p>
            ))}
          {estado.error && <Caja tipo="error">{estado.error}</Caja>}

          <Boton
            type="submit"
            className="w-full"
            disabled={!destino || bloqueos.length > 0 || enviando}
          >
            {enviando
              ? tipoAccion === "timbrar"
                ? "Timbrando…"
                : "Guardando…"
              : textoBoton}
          </Boton>
          {paciente && !paciente.completo && (
            <p className="text-xs text-gris">
              Se guarda la factura y le mandas un link. Cuando llene sus datos,
              se timbra sola y, si deja su correo, le llega ahí.
            </p>
          )}
        </form>
      </aside>
    </div>
  );
}
