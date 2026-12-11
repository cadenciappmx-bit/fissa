"use server";

import type { ValoresFiscales } from "@/components/campos-fiscales";
import { db } from "@/lib/db";
import { timbrarBorrador } from "@/lib/facturacion/emitir";
import { enlaceDescarga } from "@/lib/facturacion/entregar";
import { usoSugerido, validarPaciente } from "@/lib/pacientes/datos";
import { buscarLink, type EstadoDelLink } from "@/lib/pacientes/links";
import { leerConstancia, MENSAJE_CONSTANCIA } from "@/lib/sat/constancia";

// Acciones públicas del link del paciente: no hay sesión, la autorización es el token (vigente y sin usar).

export type EstadoLectura = {
  error?: string;
  valores?: ValoresFiscales;
  regimenes?: string[];
  avisos?: string[];
  leido?: number; // cambia en cada lectura para volver a montar el formulario con lo leído
};

export type EstadoConfirmacion = {
  error?: string;
  campos?: Record<string, string>;
  valores?: ValoresFiscales;
  ok?: boolean;
  facturasTimbradas?: number;
  descargas?: { folio: string; url: string }[];
};

const MENSAJE_LINK: Record<Exclude<EstadoDelLink, "vigente">, string> = {
  usado: "Este link ya se usó: tus datos ya llegaron.",
  vencido: "Este link ya venció. Pide uno nuevo a quien te lo mandó.",
  "no-existe": "Este link no existe. Revisa que esté completo.",
};

const NOMBRES_FALTANTES = { rfc: "el RFC", nombre: "el nombre", codigoPostal: "el código postal", regimen: "el régimen" } as const;

export async function leerConstanciaDelPaciente(token: string, _: EstadoLectura, form: FormData): Promise<EstadoLectura> {
  const { estado } = await buscarLink(token);
  if (estado !== "vigente") return { error: MENSAJE_LINK[estado] };

  const archivo = form.get("constancia");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige el PDF de tu constancia." };
  const r = await leerConstancia(new Uint8Array(await archivo.arrayBuffer()));
  if (!r.ok) return { error: MENSAJE_CONSTANCIA[r.error], leido: Date.now() };

  const { datos, faltantes } = r;
  const regimen = datos.regimenes.length === 1 ? datos.regimenes[0] : "";
  const avisos: string[] = [];
  if (faltantes.length) {
    const lista = faltantes.map((f) => NOMBRES_FALTANTES[f]);
    avisos.push(`No encontramos ${lista.join(", ").replace(/, ([^,]*)$/, " ni $1")} en tu constancia: complétalo abajo.`);
  }
  if (datos.estatus && datos.estatus !== "ACTIVO") {
    avisos.push(`Tu constancia dice que tu RFC está ${datos.estatus.toLowerCase()}. Revisa con el SAT: la factura podría no poder hacerse.`);
  }
  return {
    leido: Date.now(),
    regimenes: datos.regimenes,
    avisos,
    valores: {
      rfc: datos.rfc ?? "",
      nombre: datos.nombre ?? "",
      codigoPostal: datos.codigoPostal ?? "",
      regimenFiscal: regimen,
      usoCfdi: regimen ? usoSugerido(regimen, datos.tipo) : "",
    },
  };
}

export async function confirmarDatosDelPaciente(token: string, _: EstadoConfirmacion, form: FormData): Promise<EstadoConfirmacion> {
  const entrada = {
    nombre: String(form.get("nombre") ?? ""),
    rfc: String(form.get("rfc") ?? ""),
    regimenFiscal: String(form.get("regimenFiscal") ?? ""),
    codigoPostal: String(form.get("codigoPostal") ?? ""),
    usoCfdi: String(form.get("usoCfdi") ?? ""),
    email: String(form.get("email") ?? ""),
  };
  const { estado, link } = await buscarLink(token);
  if (estado !== "vigente" || !link) return { error: MENSAJE_LINK[estado as Exclude<EstadoDelLink, "vigente">], valores: entrada };

  const r = validarPaciente(entrada, { completo: true });
  if (!r.ok) return { campos: r.campos, valores: entrada };

  const ahora = new Date();
  try {
    await db.$transaction(async (tx) => {
      // Un solo uso: solo gana quien cambia el link de PENDIENTE a COMPLETADO.
      const usado = await tx.linkPaciente.updateMany({
        where: { id: link.id, estado: "PENDIENTE", vence: { gt: ahora } },
        data: { estado: "COMPLETADO", usado: ahora },
      });
      if (usado.count !== 1) throw new Error("link-usado");
      // El celular lo pone el profesional; el paciente no lo cambia aquí.
      const { nombre, rfc, regimenFiscal, codigoPostal, usoCfdi, email } = r.datos;
      await tx.paciente.update({
        where: { id: link.pacienteId },
        data: {
          nombre,
          rfc,
          regimenFiscal,
          codigoPostal,
          usoCfdi,
          ...(email ? { email } : {}),
          confirmado: ahora,
          desdeConstancia: form.get("origen") === "constancia",
        },
      });
    });
  } catch (e) {
    if (e instanceof Error && e.message === "link-usado") return { error: MENSAJE_LINK.usado };
    throw e;
  }

  // Las facturas que esperaban sus datos se timbran ya (si algo falla, el profesional lo ve y reintenta).
  const pendientes = await db.factura.findMany({
    where: { pacienteId: link.pacienteId, estado: "BORRADOR", facturapiId: null },
    select: { id: true },
  });
  let facturasTimbradas = 0;
  const descargas: { folio: string; url: string }[] = [];
  for (const f of pendientes) {
    if (!(await timbrarBorrador(f.id)).ok) continue;
    facturasTimbradas++;
    const timbrada = await db.factura.findUniqueOrThrow({ where: { id: f.id }, select: { serie: true, folio: true } });
    descargas.push({ folio: `${timbrada.serie}-${timbrada.folio}`, url: (await enlaceDescarga(f.id)).url });
  }
  return { ok: true, facturasTimbradas, descargas };
}
