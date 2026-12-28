import "server-only";
import { db } from "@/lib/db";
import { revisarCancelacion, type MotivoCancelacion } from "@/lib/fiscal/cancelacion";
import { ErrorTimbrado, proveedorDe } from "./proveedor";

// Cancelación de facturas y complementos de pago ante el SAT. Se guarda en el mismo registro (motivo y sustituta).

export type ResultadoCancelar = { ok: true; estado: "cancelada" | "pendiente" } | { ok: false; error: string };

const errorDeProveedor = (e: unknown) =>
  e instanceof ErrorTimbrado ? `El SAT no la canceló: ${e.message}` : "No pudimos conectar con el servicio de timbrado. Intenta de nuevo en unos minutos.";

/** Cancela una factura. Con motivo 01 se pide el folio fiscal de su sustituta, que ya debe estar timbrada. */
export async function cancelarFactura(facturaId: string, motivo: Exclude<MotivoCancelacion, "04">): Promise<ResultadoCancelar> {
  const f = await db.factura.findUniqueOrThrow({
    where: { id: facturaId },
    include: {
      profesional: { select: { facturapiOrgId: true } },
      sustituta: { select: { uuid: true, estado: true } },
      _count: { select: { pagos: { where: { cancelado: null } } } },
    },
  });
  const revision = revisarCancelacion({ ...f, pagosActivos: f._count.pagos }, new Date());
  if (!revision.ok) return { ok: false, error: revision.razon };
  if (motivo === "01" && (f.sustituta?.estado !== "TIMBRADA" || !f.sustituta.uuid))
    return { ok: false, error: "Primero timbra la factura que la sustituye." };
  if (!f.facturapiId || !f.profesional.facturapiOrgId) return { ok: false, error: "Esta factura no está timbrada." };

  try {
    const r = await proveedorDe(f.facturapiId).cancelar(f.profesional.facturapiOrgId, f.facturapiId, motivo, f.sustituta?.uuid ?? undefined);
    const ahora = new Date();
    await db.factura.update({
      where: { id: facturaId },
      data:
        r.estado === "cancelada"
          ? { estado: "CANCELADA", motivoCancelacion: motivo, cancelada: ahora, cancelacionSolicitada: null, cancelacionError: null }
          : { motivoCancelacion: motivo, cancelacionSolicitada: ahora, cancelacionError: null },
    });
    return { ok: true, estado: r.estado };
  } catch (e) {
    const error = errorDeProveedor(e);
    await db.factura.update({ where: { id: facturaId }, data: { cancelacionError: error } });
    return { ok: false, error };
  }
}

/** Respuesta del paciente a una cancelación pendiente (con FacturAPI llega del SAT; en el simulador, de un botón). */
export async function respuestaDeCancelacion(facturaId: string, acepto: boolean) {
  const f = await db.factura.findUniqueOrThrow({ where: { id: facturaId }, select: { cancelacionSolicitada: true, estado: true } });
  if (!f.cancelacionSolicitada || f.estado !== "TIMBRADA") return;
  await db.factura.update({
    where: { id: facturaId },
    data: acepto
      ? { estado: "CANCELADA", cancelada: new Date(), cancelacionSolicitada: null, cancelacionError: null }
      : {
          cancelacionSolicitada: null,
          motivoCancelacion: null,
          cancelacionError: "El paciente rechazó la cancelación: la factura sigue vigente. Si fue un error, habla con él y vuelve a pedirla.",
        },
  });
}

/** Cancela un complemento de pago (motivo 02). No necesita aceptación del receptor. */
export async function cancelarPago(pagoId: string): Promise<ResultadoCancelar> {
  const p = await db.pago.findUniqueOrThrow({
    where: { id: pagoId },
    include: { factura: { select: { id: true, profesional: { select: { facturapiOrgId: true } } } } },
  });
  if (p.cancelado) return { ok: false, error: "Este pago ya está cancelado." };
  if (!p.facturapiId || !p.factura.profesional.facturapiOrgId) return { ok: false, error: "Este pago no está timbrado." };
  // Solo el último pago vigente: así las parcialidades y los saldos siguen en orden.
  const posterior = await db.pago.count({ where: { facturaId: p.facturaId, cancelado: null, parcialidad: { gt: p.parcialidad } } });
  if (posterior) return { ok: false, error: "Cancela primero los pagos que se registraron después de este." };
  try {
    await proveedorDe(p.facturapiId).cancelar(p.factura.profesional.facturapiOrgId, p.facturapiId, "02");
  } catch (e) {
    return { ok: false, error: errorDeProveedor(e) };
  }
  await db.pago.update({ where: { id: pagoId }, data: { cancelado: new Date() } });
  return { ok: true, estado: "cancelada" };
}

/**
 * Cancelaciones que esperan la respuesta del paciente en el portal del SAT (FacturAPI): se consulta cada una y se
 * guarda si la aceptó o la rechazó. Las del simulador se responden con un botón, así que aquí se saltan.
 */
export async function revisarCancelacionesPendientes(): Promise<{ revisadas: number; canceladas: number; rechazadas: number; errores: number }> {
  const pendientes = await db.factura.findMany({
    where: { estado: "TIMBRADA", cancelacionSolicitada: { not: null }, facturapiId: { not: null } },
    select: { id: true, facturapiId: true, profesional: { select: { facturapiOrgId: true } } },
    take: 200,
  });
  const r = { revisadas: 0, canceladas: 0, rechazadas: 0, errores: 0 };
  for (const f of pendientes) {
    try {
      const estado = await proveedorDe(f.facturapiId!).consultarCancelacion(f.profesional.facturapiOrgId ?? "", f.facturapiId!);
      if (estado === null) continue;
      r.revisadas++;
      if (estado === "cancelada") {
        await respuestaDeCancelacion(f.id, true);
        r.canceladas++;
      } else if (estado === "rechazada" || estado === "vigente") {
        await respuestaDeCancelacion(f.id, false);
        r.rechazadas++;
      }
    } catch (e) {
      r.errores++;
      console.error("No se pudo consultar la cancelación", f.id, e instanceof Error ? e.message : e);
    }
  }
  return r;
}
