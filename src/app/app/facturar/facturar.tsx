"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { Iniciales } from "@/components/sistema/iniciales";
import { Icono, type NombreIcono } from "@/components/sistema/iconos";
import { Sello } from "@/components/sistema/sello";
import { useCambiosSinGuardar } from "@/components/sistema/cambios";
import { Aviso as Caja, Boton, Etiqueta, estiloCampo } from "@/components/ui";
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
import { estadoOperacion, facturar, type EstadoFacturar } from "./acciones";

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
  bloqueo: "border-error/25 bg-error-claro text-error",
  aviso: "border-ambar/70 bg-ambar-claro text-tinta",
  info: "border-linea bg-hueso text-gris",
} as const;

const ICONO_PAGO: Record<string, NombreIcono> = {
  "01": "Banknote",
  "28": "CreditCard",
  "04": "CreditCard",
  "03": "ArrowLeftRight",
  "02": "Landmark",
  pendiente: "Clock3",
};

import { PREFERENCIA_CONSULTORIO } from "./preferencias";
/** Tiempo antes de mostrar el sello girando: una respuesta rápida no hace parpadear la pantalla. */
const ESPERA_SELLO_MS = 250;

function numero(texto: string): number {
  const n = Number(texto.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** Una tarjeta numerada del flujo; la palomita aparece cuando el paso ya está completo. */
function Paso({ n, titulo, listo, accion, children }: { n: number; titulo: string; listo: boolean; accion?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-tarjeta border border-linea bg-white p-4 shadow-tarjeta sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold transition-colors ${listo ? "bg-menta text-verde" : "bg-verde text-white"}`}
          aria-hidden="true"
        >
          {listo ? <Icono nombre="Check" className="size-4" trazo={2.5} /> : n}
        </span>
        <h2 id={`paso-${n}`} className="flex-1 font-marca text-lg font-semibold tracking-[-0.035em]">
          {titulo}
          {listo && <span className="sr-only"> (listo)</span>}
        </h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

const Fila = ({ etiqueta, valor, fuerte = false }: { etiqueta: string; valor: ReactNode; fuerte?: boolean }) => (
  <div className={`flex justify-between gap-3 ${fuerte ? "" : "text-[15px]"}`}>
    <dt className="text-gris">{etiqueta}</dt>
    <dd className="cifra text-right">{valor}</dd>
  </div>
);

export function Facturar({
  emisor,
  consultorios,
  conceptos: conceptosDelCatalogo,
  pacientes,
  usos,
  pacienteInicial,
  ahora,
  corrige = null,
  titulo,
  consultorioPreferido = null,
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
  titulo: string;
  consultorioPreferido?: string | null;
}) {
  const router = useRouter();
  // Cada captura tiene su identificador: si el mismo envío llega dos veces, el servidor no crea otra factura.
  const [operacionId] = useState(() => crypto.randomUUID());
  const enviado = useRef(false);
  const [estado, accion, enviando] = useActionState<EstadoFacturar, FormData>(async (previo, form) => {
    try {
      return await facturar(previo, form);
    } catch (e) {
      unstable_rethrow(e); // la redirección a la factura no es un error
      // Se perdió la respuesta (conexión o servidor): no se vuelve a emitir, se pregunta por la operación.
      return { verificando: true };
    } finally {
      enviado.current = false;
    }
  }, {});
  // Con varios consultorios solo se preselecciona el que se usó la última vez (si sigue activo).
  const [consultorioId, setConsultorioId] = useState(() => {
    if (corrige && consultorios.some((c) => c.id === corrige.consultorioId)) return corrige.consultorioId;
    if (consultorios.length === 1) return consultorios[0].id;
    return consultorioPreferido && consultorios.some((c) => c.id === consultorioPreferido) ? consultorioPreferido : "";
  });
  const [destino, setDestino] = useState<string | "publico" | null>(corrige ? corrige.pacienteId : pacienteInicial);
  const [busqueda, setBusqueda] = useState("");
  const [pago, setPago] = useState<FormaDePago | "pendiente" | null>(corrige?.pago ?? null);
  const [usoElegido, setUsoElegido] = useState<string | null>(corrige?.usoCfdi ?? null);
  // Por omisión se manda por correo si el paciente tiene correo; se guarda a quién se le quitó la palomita.
  const [sinCorreoPara, setSinCorreoPara] = useState<string | null>(null);
  const [siguienteClave, setSiguienteClave] = useState((corrige?.lineas.length ?? 1) + 1);
  const [tocado, setTocado] = useState(false);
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
    const primero = conceptosDelCatalogo.find((c) => c.frecuente) ?? conceptosDelCatalogo.find((c) => c.tipo === "SERVICIO");
    return primero
      ? [{ clave: 1, conceptoId: primero.id, cantidad: "1", precio: primero.precio ? String(primero.precio) : "", descripcion: primero.nombre }]
      : [];
  });
  useCambiosSinGuardar("facturar", tocado && !enviando);

  const consultorio = consultorios.find((c) => c.id === consultorioId) ?? null;
  const paciente = destino && destino !== "publico" ? (pacientes.find((p) => p.id === destino) ?? null) : null;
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

  // Sin consultorio elegido se calcula con el primero solo para enseñar importes; no se deja emitir.
  const consultorioCalculo = consultorio ?? consultorios[0];
  const resultado = !consultorioCalculo
    ? null
    : calcularFactura({
        emisor: { ...emisor, sellosVencen: emisor.sellosVencen ? new Date(emisor.sellosVencen) : null },
        consultorio: consultorioCalculo,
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
        pago: { forma: pago === "pendiente" ? null : pago, pendiente: pago === "pendiente" },
        usoCfdi: uso,
        usos,
        ahora: new Date(ahora),
      });

  // Si aún no hay a quién facturarle, solo cuentan los avisos de los conceptos y el pago.
  const avisos: Aviso[] = (resultado?.avisos ?? []).filter((a) => {
    if (!destino) return !["R011", "R002", "R005"].includes(a.regla);
    if (paciente && !paciente.completo) return !["R011", "R002", "R005", "R003"].includes(a.regla);
    return true;
  });
  // Antes de elegir la forma de pago, su aviso es una pista neutra, no un error.
  const sinPagoTodavia = pago === null;
  const bloqueos = avisos.filter((a) => a.nivel === "bloqueo");
  const avisosVisibles = avisos.filter((a) => !(sinPagoTodavia && a.texto === "Elige cómo te pagó."));

  function agregar(c: ConceptoUI, precio?: number) {
    setTocado(true);
    const existente = lineas.find((l) => l.conceptoId === c.id);
    if (existente) {
      setLineas(lineas.map((l) => (l === existente ? { ...l, cantidad: String(numero(l.cantidad) + 1) } : l)));
    } else {
      setLineas([
        ...lineas,
        { clave: siguienteClave, conceptoId: c.id, cantidad: "1", precio: precio ? String(precio) : c.precio ? String(c.precio) : "", descripcion: c.nombre },
      ]);
      setSiguienteClave(siguienteClave + 1);
    }
  }
  const cambiar = (clave: number, cambio: Partial<Linea>) => {
    setTocado(true);
    setLineas(lineas.map((l) => (l.clave === clave ? { ...l, ...cambio } : l)));
  };

  const coincidencias = busqueda.trim()
    ? pacientes.filter((p) => `${p.nombre} ${p.rfc ?? ""}`.toLowerCase().includes(busqueda.trim().toLowerCase())).slice(0, 8)
    : pacientes.slice(0, 5);

  const tipoAccion = ventaPublico ? "venta-publico" : paciente && !paciente.completo ? "pedir-datos" : "timbrar";
  const pendientes = [
    !consultorio && "Elige el consultorio",
    !destino && "Elige a quién le facturas",
    lineas.length === 0 && "Agrega un concepto",
    sinPagoTodavia && "Elige cómo te pagaron",
  ].filter(Boolean) as string[];
  const textoBoton = ventaPublico ? "Registrar venta" : paciente && !paciente.completo ? "Guardar y pedirle sus datos" : "Revisar factura";
  const mandarCorreo = paciente?.completo && paciente.email && sinCorreoPara !== paciente.id;
  const listo = Boolean(consultorio && destino) && bloqueos.length === 0;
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
    pago: { forma: pago === "pendiente" ? null : pago, pendiente: pago === "pendiente" },
    usoCfdi: uso,
    correo: tipoAccion === "pedir-datos" || Boolean(mandarCorreo),
    corrige: corrige?.id ?? null,
    operacionId,
  });

  // Revisión explícita antes de timbrar
  const revision = useRef<HTMLDialogElement>(null);
  const formulario = useRef<HTMLFormElement>(null);
  // El sello girando aparece solo si el timbrado tarda más de un instante.
  const [selloVisible, setSelloVisible] = useState(false);
  useEffect(() => {
    if (!enviando || tipoAccion !== "timbrar") return;
    const t = setTimeout(() => setSelloVisible(true), ESPERA_SELLO_MS);
    return () => {
      clearTimeout(t);
      setSelloVisible(false);
    };
  }, [enviando, tipoAccion]);
  useEffect(() => {
    if (enviando) revision.current?.close();
  }, [enviando]);

  // Respuesta perdida: se consulta la operación existente cada 2 s, nunca se vuelve a emitir.
  const [sinRespuesta, setSinRespuesta] = useState(false);
  const verificacion = estado.verificando ? (sinRespuesta ? "sin-respuesta" : "buscando") : null;
  useEffect(() => {
    if (!estado.verificando) return;
    let vivo = true;
    let intentos = 0;
    const revisar = async () => {
      intentos++;
      try {
        const r = await estadoOperacion(operacionId);
        if (!vivo) return;
        if (r.estado === "lista") {
          router.replace(r.href);
          return;
        }
        if (r.estado === "no-existe" && intentos >= 3) {
          setSinRespuesta(true);
          return;
        }
      } catch {
        // sin conexión todavía: se vuelve a intentar
      }
      if (vivo && intentos < 40) setTimeout(revisar, 2000);
      else if (vivo) setSinRespuesta(true);
    };
    revisar();
    return () => {
      vivo = false;
    };
  }, [estado, operacionId, router]);

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    // Candado contra el doble clic: solo el primer envío sale.
    if (enviado.current || enviando) {
      e.preventDefault();
      return;
    }
    enviado.current = true;
    setSinRespuesta(false);
    if (consultorioId) document.cookie = `${PREFERENCIA_CONSULTORIO}=${consultorioId}; path=/app; max-age=31536000; samesite=lax`;
  };

  const pagoTexto =
    resultado?.metodoPago === "PPD" ? "Pago pendiente" : (FORMAS_DE_PAGO.find((f) => f.clave === resultado?.formaPago)?.texto ?? null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="font-marca text-[30px] leading-tight font-semibold tracking-[-0.05em] sm:text-[38px]">{titulo}</h1>
          <p className="mt-1 text-[15px] text-gris">Confirma los datos antes de timbrar. El IVA y las retenciones se ponen solos.</p>
        </div>
        {consultorios.length > 1 ? (
          <div role="radiogroup" aria-label="Consultorio" className="flex w-full flex-wrap gap-1 rounded-control border border-linea bg-white p-1 shadow-tarjeta sm:w-auto">
            {consultorios.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={c.id === consultorioId}
                onClick={() => {
                  setConsultorioId(c.id);
                  setTocado(true);
                }}
                className={`flex min-h-10 flex-1 items-center gap-2 rounded-[9px] px-3 text-left text-sm sm:flex-none ${c.id === consultorioId ? "bg-menta font-semibold text-verde" : "text-tinta hover:bg-hueso"}`}
              >
                <Icono nombre="MapPin" className="size-4 shrink-0" />
                <span>
                  {c.nombre}
                  <span className="sr-only">
                    , serie {c.serie}, CP {c.codigoPostal}
                  </span>
                  {c.zona !== "GENERAL" && c.avisoFronterizo && <span className="ml-1.5 text-xs font-normal text-gris">IVA 8%</span>}
                </span>
              </button>
            ))}
          </div>
        ) : (
          consultorio && (
            <p className="flex items-center gap-2 rounded-control border border-linea bg-white px-3.5 py-2.5 text-sm font-medium shadow-tarjeta">
              <Icono nombre="MapPin" className="size-4 text-verde" />
              {consultorio.nombre}
            </p>
          )
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-4">
          {corrige && (
            <Caja titulo={`Estás rehaciendo la factura ${corrige.folio}`}>
              Corrige lo que haga falta y tímbrala. En cuanto quede timbrada, Fissa cancela la {corrige.folio} y deja dicho en la nueva que la sustituye.
            </Caja>
          )}
          {!consultorio && consultorios.length > 1 && (
            <p className="flex items-center gap-2 rounded-control border border-linea bg-hueso px-3.5 py-2.5 text-sm text-gris">
              <Icono nombre="MapPin" className="size-4" />
              Elige arriba en qué consultorio estás: de eso dependen la serie, el folio y el IVA.
            </p>
          )}

          <Paso
            n={1}
            titulo="Paciente"
            listo={Boolean(destino)}
            accion={
              destino && (
                <button
                  type="button"
                  className="min-h-10 rounded-lg px-2 text-sm font-semibold text-verde hover:bg-menta"
                  onClick={() => {
                    setDestino(null);
                    setUsoElegido(null);
                  }}
                >
                  Cambiar
                </button>
              )
            }
          >
            {destino ? (
              <div className="flex items-center gap-3 rounded-2xl border border-linea bg-hueso/60 px-4 py-3">
                {ventaPublico ? (
                  <>
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-menta text-verde">
                      <Icono nombre="ShoppingBag" className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold">Sin factura · venta al público</p>
                      <p className="text-sm text-gris">
                        Se junta en tu factura global.{" "}
                        <Link href="/app/facturas/globales/capturar" className="font-semibold text-verde hover:underline">
                          ¿Varias? Regístralas juntas
                        </Link>
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <Iniciales nombre={paciente?.nombre ?? ""} className="size-10 text-xs" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{paciente?.nombre}</p>
                      <p className={`text-sm ${paciente?.completo ? "text-verde" : "text-[#8a5d00]"}`}>
                        {paciente?.completo ? (
                          <>
                            Datos fiscales completos <span className="text-gris">· {paciente.rfc} · CP {paciente.codigoPostal}</span>
                          </>
                        ) : (
                          "Faltan sus datos fiscales: le mandas un link y la factura se timbra cuando los llene."
                        )}
                      </p>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <label className="relative block">
                  <Icono nombre="Search" className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-gris" />
                  <input
                    type="search"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Busca por nombre o RFC"
                    aria-label="Buscar paciente"
                    className={`${estiloCampo} !pl-10`}
                  />
                </label>
                <ul className="divide-y divide-linea-suave overflow-hidden rounded-2xl border border-linea">
                  {coincidencias.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setDestino(p.id);
                          setUsoElegido(null);
                          setTocado(true);
                        }}
                        className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-hueso"
                      >
                        <Iniciales nombre={p.nombre} className="size-9 text-xs" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium">{p.nombre}</span>
                          <span className="block text-sm text-gris">{p.rfc ?? "Sin datos fiscales"}</span>
                        </span>
                        {!p.completo && <Etiqueta tono="ambar">Faltan datos</Etiqueta>}
                        <Icono nombre="ChevronRight" className="size-4 text-gris" />
                      </button>
                    </li>
                  ))}
                  {coincidencias.length === 0 && <li className="px-4 py-3 text-sm text-gris">Nadie coincide.</li>}
                </ul>
                <div className="flex flex-wrap gap-2">
                  {!corrige && (
                    <Boton type="button" variante="secundario" icono="ShoppingBag" chico onClick={() => setDestino("publico")}>
                      No quiere factura
                    </Boton>
                  )}
                  <Link href="/app/pacientes/nuevo" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-verde hover:bg-menta">
                    <Icono nombre="UserPlus" className="size-4" />
                    Paciente nuevo
                  </Link>
                </div>
              </div>
            )}
          </Paso>

          <Paso n={2} titulo="Conceptos" listo={lineas.length > 0 && !avisos.some((a) => a.nivel === "bloqueo" && a.renglon !== undefined)}>
            {lineas.length > 0 && (
              <ul className="mb-4 divide-y divide-linea-suave">
                {lineas.map((l, i) => {
                  const c = porId.get(l.conceptoId)!;
                  const calculado = resultado?.renglones[i];
                  const avisosDelRenglon = avisos.filter((a) => a.renglon === i);
                  return (
                    <li key={l.clave} className="space-y-2.5 py-3 first:pt-0">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-menta text-verde" aria-hidden="true">
                          <Icono nombre={c.tipo === "SERVICIO" ? "Stethoscope" : "Package"} className="size-5" />
                        </span>
                        <div className="min-w-0 flex-1 space-y-2">
                          <input
                            value={l.descripcion}
                            onChange={(e) => cambiar(l.clave, { descripcion: e.target.value })}
                            aria-label={`Descripción de ${c.nombre}`}
                            className="-ml-2 w-[calc(100%+0.5rem)] rounded-lg border border-transparent px-2 py-1 text-[15px] font-medium hover:border-linea focus:border-verde focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-1.5 text-sm text-gris">
                              <span>Cant.</span>
                              <input
                                value={l.cantidad}
                                onChange={(e) => cambiar(l.clave, { cantidad: e.target.value })}
                                inputMode="decimal"
                                aria-label={`Cantidad de ${c.nombre}`}
                                className="cifra h-9 w-16 rounded-lg border border-linea bg-white px-2 text-center text-tinta focus:border-verde focus:outline-none"
                              />
                            </label>
                            <label className="flex items-center gap-1.5 text-sm whitespace-nowrap text-gris">
                              <span>
                                Precio
                                {calculado?.tratamiento === "TASA_16" || calculado?.tratamiento === "TASA_8"
                                  ? c.precioConIva
                                    ? " con IVA"
                                    : " antes de IVA"
                                  : ""}
                              </span>
                              <span className="flex h-9 items-center rounded-lg border border-linea bg-white px-2 focus-within:border-verde">
                                <span className="text-gris">$</span>
                                <input
                                  value={l.precio}
                                  onChange={(e) => cambiar(l.clave, { precio: e.target.value })}
                                  inputMode="decimal"
                                  aria-label={`Precio de ${c.nombre}`}
                                  className="cifra w-20 px-1 text-tinta outline-none"
                                />
                              </span>
                            </label>
                            {calculado?.tratamiento && (
                              <Etiqueta tono={calculado.tratamiento === "TASA_8" ? "ambar" : "verde"}>
                                {calculado.tratamiento === "EXENTO" ? "Exento" : `IVA ${ETIQUETA_TRATAMIENTO[calculado.tratamiento]}`}
                              </Etiqueta>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-start gap-1">
                          {calculado && calculado.importe > 0 && calculado.tratamiento && (
                            <p className="pt-1 text-right">
                              <span className="cifra block font-semibold">{pesos(r2(calculado.importe + calculado.ivaImporte))}</span>
                              {calculado.ivaImporte > 0 && (
                                <span className="cifra block text-xs text-gris">
                                  {pesos(r2(calculado.importe))} + IVA {pesos(r2(calculado.ivaImporte))}
                                </span>
                              )}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setTocado(true);
                              setLineas(lineas.filter((x) => x.clave !== l.clave));
                            }}
                            aria-label={`Quitar ${c.nombre}`}
                            className="grid size-9 place-items-center rounded-lg text-gris hover:bg-error-claro hover:text-error"
                          >
                            <Icono nombre="Trash2" className="size-[18px]" />
                          </button>
                        </div>
                      </div>
                      {avisosDelRenglon.map((a) => (
                        <p key={a.texto} className={`rounded-xl border px-3 py-2 text-sm ${ESTILO_AVISO[a.nivel]}`}>
                          {a.texto}
                          {a.faltantes?.map((f) =>
                            f.href && !c.resolver ? (
                              <Link key={f.texto} href={f.href} className="ml-1 font-semibold underline">
                                {f.texto}
                              </Link>
                            ) : c.resolver ? null : (
                              <span key={f.texto} className="ml-1">
                                {f.texto}
                              </span>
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
            <div className="rounded-2xl bg-[#eef6f2] p-3 sm:p-4">
              <p className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-verde">
                <Icono nombre="CirclePlus" className="size-[18px]" />
                {lineas.length ? "Agregar concepto" : "Toca un concepto para agregarlo"}
              </p>
              <div className="flex flex-wrap gap-2">
                {conceptos.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => agregar(c)}
                    aria-label={`Agregar ${c.nombre}`}
                    className={`min-h-10 rounded-full border px-3.5 text-sm ${c.frecuente ? "border-verde/30 bg-white font-medium text-verde" : "border-linea bg-white text-tinta"} hover:border-verde hover:shadow-tarjeta`}
                  >
                    {c.nombre}
                    {c.precio ? <span className="cifra text-gris"> · {pesos(c.precio)}</span> : null}
                  </button>
                ))}
                <Link
                  href="/app/productos"
                  className="inline-flex min-h-10 items-center gap-1 rounded-full border border-dashed border-verde/60 px-3.5 text-sm font-semibold text-verde hover:bg-white"
                >
                  <Icono nombre="Plus" className="size-4" />
                  Otro producto
                </Link>
              </div>
            </div>
          </Paso>

          <Paso n={3} titulo="Forma de pago" listo={pago !== null}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Forma de pago">
              {FORMAS_DE_PAGO.map((f) => (
                <button
                  key={f.clave}
                  type="button"
                  role="radio"
                  aria-checked={pago === f.clave}
                  onClick={() => {
                    setPago(f.clave);
                    setTocado(true);
                  }}
                  className={`flex min-h-14 items-center justify-center gap-2.5 rounded-2xl border px-3 text-sm font-medium ${pago === f.clave ? "border-verde bg-menta text-verde ring-1 ring-verde" : "border-linea bg-white hover:border-verde/60"}`}
                >
                  <Icono nombre={ICONO_PAGO[f.clave] ?? "Wallet"} className="size-5 shrink-0" />
                  {f.texto}
                </button>
              ))}
            </div>
          </Paso>

          {paciente?.completo && (
            <Paso n={4} titulo="Uso de la factura" listo={Boolean(uso)}>
              <select value={uso ?? ""} onChange={(e) => setUsoElegido(e.target.value)} aria-label="Uso de la factura" className={estiloCampo}>
                {!uso && <option value="">Elige</option>}
                {usosDelPaciente.map((u) => (
                  <option key={u.clave} value={u.clave}>
                    {NOMBRE_USO[u.clave] ?? u.descripcion.replace(/\.$/, "")} ({u.clave})
                  </option>
                ))}
              </select>
              <p className="mt-2 text-sm text-gris">Viene de los datos de tu paciente; cámbialo solo si te lo pidió.</p>
            </Paso>
          )}
        </div>

        <aside id="vista-previa" className="scroll-mt-20 lg:sticky lg:top-24 lg:self-start" aria-label="Vista previa">
          <form ref={formulario} action={accion} onSubmit={enviar} className="overflow-hidden rounded-tarjeta border border-linea bg-white shadow-tarjeta">
            <input type="hidden" name="datos" value={datos} />
            <div className="flex items-center gap-2.5 bg-menta px-5 py-4 sm:px-6">
              <Icono nombre="ReceiptText" className="size-[22px] text-verde" />
              <h2 className="flex-1 font-marca text-lg font-semibold tracking-[-0.035em] text-verde">Vista previa</h2>
              <span className="text-xs font-semibold text-verde">MXN</span>
            </div>
            <div className="space-y-4 p-5 sm:p-6">
              {destino && (
                <dl>
                  <Fila etiqueta="Receptor" valor={<span className="font-medium">{ventaPublico ? "Público en general" : paciente?.nombre}</span>} />
                </dl>
              )}
              {resultado && lineas.length > 0 && (
                <ul className={`space-y-1.5 text-[15px] ${destino ? "border-t border-linea-suave pt-4" : ""}`}>
                  {lineas.map((l, i) => {
                    const r = resultado.renglones[i];
                    return (
                      <li key={l.clave} className="flex justify-between gap-3">
                        <span className="min-w-0 truncate">
                          {numero(l.cantidad) > 1 && <span className="text-gris">{numero(l.cantidad)} × </span>}
                          {l.descripcion}
                        </span>
                        <span className="cifra shrink-0">{r && r.importe > 0 ? pesos(r2(r.importe + r.ivaImporte)) : "—"}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {resultado && (
                <dl className="space-y-1.5 border-t border-linea-suave pt-4">
                  <Fila etiqueta="Subtotal" valor={pesos(resultado.subtotal)} />
                  <Fila etiqueta="IVA" valor={pesos(resultado.iva)} />
                  {resultado.isrRetenido > 0 && <Fila etiqueta="Retención de ISR" valor={`−${pesos(resultado.isrRetenido)}`} />}
                  {resultado.ivaRetenido > 0 && <Fila etiqueta="Retención de IVA" valor={`−${pesos(resultado.ivaRetenido)}`} />}
                  <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-dashed border-linea pt-4">
                    <dt className="font-marca text-lg font-semibold">Total</dt>
                    <dd data-testid="total" className="cifra font-marca text-[28px] font-semibold tracking-[-0.04em] text-verde">
                      {pesos(resultado.total)}
                    </dd>
                  </div>
                </dl>
              )}
              {paciente?.completo && resultado && consultorio && (
                <p className="text-sm text-gris">
                  {consultorio.nombre} · Serie {consultorio.serie}, folio {consultorio.folioSiguiente}
                  {pagoTexto && ` · ${pagoTexto}`}
                </p>
              )}

              {avisosVisibles.filter((a) => a.renglon === undefined).length > 0 && (
                <ul className="space-y-2">
                  {avisosVisibles
                    .filter((a) => a.renglon === undefined)
                    .sort((a, b) => Number(a.categoria === "deducibilidad") - Number(b.categoria === "deducibilidad"))
                    .map((a) => (
                      <li key={a.texto} className={`rounded-xl border px-3 py-2 text-sm ${ESTILO_AVISO[a.nivel]}`}>
                        {a.categoria === "deducibilidad" && <strong>Para que tu paciente deduzca: </strong>}
                        {a.texto}
                      </li>
                    ))}
                </ul>
              )}
              {pendientes.length > 0 && (
                <ul className="space-y-1.5 text-sm text-gris" aria-label="Falta">
                  {pendientes.map((t) => (
                    <li key={t} className="flex items-center gap-2">
                      <Icono nombre="Circle" className="size-4" />
                      {t}
                    </li>
                  ))}
                </ul>
              )}
              {paciente?.completo &&
                (paciente.email ? (
                  <label className="flex min-h-11 items-start gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={Boolean(mandarCorreo)}
                      onChange={(e) => setSinCorreoPara(e.target.checked ? null : paciente.id)}
                      className="mt-0.5 size-[18px] accent-verde"
                    />
                    <span>
                      Mandársela por correo a <span className="break-all">{paciente.email}</span>
                    </span>
                  </label>
                ) : (
                  <p className="text-sm text-gris">Sin correo guardado: al timbrar la compartes por WhatsApp o la descargas.</p>
                ))}
              {estado.error && <Caja tipo="error">{estado.error}</Caja>}
              {verificacion === "buscando" && (
                <div role="status" className="flex items-center gap-3 rounded-xl border border-linea bg-hueso px-3.5 py-3 text-sm">
                  <span className="size-4 shrink-0 animate-giro rounded-full border-2 border-verde-claro border-t-verde" aria-hidden="true" />
                  Estamos verificando el estado de tu factura…
                </div>
              )}
              {verificacion === "sin-respuesta" && (
                <Caja tipo="aviso" titulo="No pudimos confirmar tu factura">
                  No encontramos que haya llegado a Fissa. Revisa tu conexión y vuelve a intentarlo: si ya se había creado, te llevamos a ella sin
                  timbrar otra.
                </Caja>
              )}

              {tipoAccion === "timbrar" ? (
                <Boton
                  type="button"
                  className="w-full"
                  icono="ArrowRight"
                  disabled={!listo || enviando || verificacion === "buscando"}
                  onClick={() => revision.current?.showModal()}
                  data-accion="principal"
                >
                  {textoBoton}
                </Boton>
              ) : (
                <Boton type="submit" className="w-full" disabled={!listo || enviando} data-accion="principal">
                  {enviando ? "Guardando…" : textoBoton}
                </Boton>
              )}
              {paciente && !paciente.completo && (
                <p className="text-sm text-gris">Se guarda la factura y le mandas un link. Cuando llene sus datos, se timbra sola y, si deja su correo, le llega ahí.</p>
              )}
            </div>

            {/* Revisión: lo que va a timbrarse, con la confirmación explícita */}
            <dialog
              ref={revision}
              aria-labelledby="titulo-revision"
              className="fissa-dialogo m-auto w-[min(30rem,calc(100vw-2rem))] rounded-tarjeta border border-linea bg-white p-0 text-tinta shadow-flotante max-md:mb-0 max-md:w-full max-md:max-w-none max-md:rounded-b-none"
              onClick={(e) => {
                if (e.target === e.currentTarget) revision.current?.close();
              }}
            >
              <div className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 id="titulo-revision" className="font-marca text-xl font-semibold tracking-[-0.04em]">
                      Revisa antes de timbrar
                    </h2>
                    <p className="mt-1 text-sm text-gris">Una vez timbrada, solo se corrige cancelándola.</p>
                  </div>
                  <button type="button" aria-label="Cerrar" onClick={() => revision.current?.close()} className="grid size-10 place-items-center rounded-xl text-gris hover:bg-hueso">
                    <Icono nombre="X" className="size-5" />
                  </button>
                </div>
                <dl className="space-y-2 rounded-2xl bg-hueso p-4">
                  <Fila etiqueta="Paciente" valor={<span className="font-medium">{paciente?.nombre}</span>} />
                  <Fila etiqueta="RFC" valor={paciente?.rfc} />
                  {uso && <Fila etiqueta="Uso" valor={NOMBRE_USO[uso] ?? uso} />}
                  <Fila etiqueta="Consultorio" valor={consultorio ? `${consultorio.nombre} · ${consultorio.serie}-${consultorio.folioSiguiente}` : "—"} />
                  <Fila etiqueta="Pago" valor={pagoTexto ?? "—"} />
                  <Fila etiqueta="Conceptos" valor={lineas.length} />
                  {resultado && resultado.isrRetenido + resultado.ivaRetenido > 0 && (
                    <Fila etiqueta="Retenciones" valor={`−${pesos(r2(resultado.isrRetenido + resultado.ivaRetenido))}`} />
                  )}
                  <div className="flex items-baseline justify-between gap-2 border-t border-linea pt-3">
                    <dt className="font-semibold">Total</dt>
                    <dd className="cifra font-marca text-2xl font-semibold tracking-[-0.04em] text-verde">{resultado ? pesos(resultado.total) : "—"}</dd>
                  </div>
                </dl>
                {mandarCorreo && <p className="text-sm text-gris">Al timbrarse se le manda a {paciente?.email}.</p>}
                <div className="grid gap-2 sm:grid-cols-2">
                  <Boton type="button" variante="secundario" onClick={() => revision.current?.close()}>
                    Seguir editando
                  </Boton>
                  <Boton type="submit" icono="Check" disabled={enviando || !listo}>
                    Timbrar factura
                  </Boton>
                </div>
              </div>
            </dialog>
          </form>
        </aside>
      </div>

      {/* Celular y tablet: el total siempre a la vista, con acceso a la vista previa */}
      {resultado && lineas.length > 0 && (
        <a
          href="#vista-previa"
          className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 rounded-2xl bg-tinta px-4 py-3 text-white shadow-flotante md:bottom-4 md:mr-[84px] lg:hidden"
        >
          <span className="text-sm text-white/75">Total</span>
          <span className="cifra flex-1 font-marca text-lg font-semibold tracking-[-0.03em]">{pesos(resultado.total)}</span>
          <span className="flex items-center gap-1 text-sm font-semibold">
            Vista previa <Icono nombre="ArrowDown" className="size-4" />
          </span>
        </a>
      )}

      {selloVisible && enviando && (
        <div className="fixed inset-0 z-50 grid animate-velo place-items-center bg-[rgb(6_35_25/0.33)] p-4 backdrop-blur-[4px]">
          <div role="status" className="w-[min(22rem,100%)] animate-superficie rounded-tarjeta bg-white px-6 py-8 text-center shadow-flotante">
            <Sello estado="esperando" />
            <p className="mt-5 font-marca text-xl font-semibold tracking-[-0.04em]">Timbrando factura…</p>
            <p className="mt-1.5 text-sm text-gris">El SAT la está sellando. No cierres esta ventana.</p>
          </div>
        </div>
      )}
    </div>
  );
}
