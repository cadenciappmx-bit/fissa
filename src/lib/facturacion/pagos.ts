import "server-only";
import { db } from "@/lib/db";
import { revisarPago, saldoDe } from "@/lib/fiscal/pagos";
import { cfdiDePago } from "./cfdi";
import { comprobanteDePago } from "./comprobante";
import { enviarPagoPorCorreo } from "./entregar";
import { ErrorTimbrado, proveedorDe, proveedorFacturacion } from "./proveedor";

// Registrar un pago de una factura PPD y timbrar su complemento (CFDI de pago 2.0).

export type ResultadoPago = { ok: true; pagoId: string; correo: string | null } | { ok: false; error: string };

export async function registrarPago(d: {
  facturaId: string;
  monto: number;
  fecha: Date;
  formaPago: string;
  usuarioId: string;
  correo: boolean;
}): Promise<ResultadoPago> {
  const f = await db.factura.findUniqueOrThrow({
    where: { id: d.facturaId },
    include: {
      renglones: true,
      pagos: { select: { monto: true, cancelado: true } },
      profesional: { select: { facturapiOrgId: true, noCertificado: true } },
      paciente: { select: { email: true } },
    },
  });
  if (f.estado !== "TIMBRADA" || f.metodoPago !== "PPD" || !f.timbrada || !f.uuid) return { ok: false, error: "Solo se registran pagos de facturas a crédito timbradas." };
  if (f.cancelacionSolicitada) return { ok: false, error: "Esta factura tiene una cancelación pendiente." };
  if (!f.profesional.facturapiOrgId) return { ok: false, error: "Termina tu alta para poder timbrar." };
  if (d.formaPago === "99") return { ok: false, error: "Elige cómo te pagaron." };

  const s = saldoDe(f.total, f.pagos);
  const problema = revisarPago({ monto: d.monto, fecha: d.fecha, saldo: s.saldo, timbrada: f.timbrada, ahora: new Date() });
  if (problema) return { ok: false, error: problema };

  const consultorio = await db.consultorio.update({
    where: { id: f.consultorioId },
    data: { folioSiguiente: { increment: 1 } },
    select: { folioSiguiente: true, serie: true },
  });
  const folio = consultorio.folioSiguiente - 1;
  const devolverFolio = () =>
    db.consultorio.updateMany({ where: { id: f.consultorioId, folioSiguiente: folio + 1 }, data: { folioSiguiente: folio } });

  const saldoInsoluto = Math.round((s.saldo - d.monto) * 100) / 100;
  const pago = await db.pago.create({
    data: {
      facturaId: f.id,
      monto: d.monto,
      fecha: d.fecha,
      formaPago: d.formaPago,
      parcialidad: s.parcialidad,
      saldoAnterior: s.saldo,
      saldoInsoluto,
      serie: consultorio.serie,
      folio,
      lugarExpedicion: f.lugarExpedicion,
      noCertificado: f.profesional.noCertificado,
      creadoPorId: d.usuarioId,
    },
  });
  // Dos pagos al mismo tiempo: si el saldo cambió entre que se leyó y se guardó, el segundo se descarta.
  const vigentes = await db.pago.findMany({ where: { facturaId: f.id, cancelado: null }, select: { id: true, monto: true, cancelado: true } });
  if (saldoDe(f.total, vigentes).saldo < 0 || vigentes.filter((p) => p.id !== pago.id).length !== s.parcialidad - 1) {
    await db.pago.delete({ where: { id: pago.id } });
    await devolverFolio();
    return { ok: false, error: "Se registró otro pago al mismo tiempo. Revisa el saldo y vuelve a intentar." };
  }

  const cfdi = cfdiDePago(comprobanteDePago({ ...pago, timbrado: new Date() }, f));
  let timbrado;
  try {
    // El complemento va con el mismo proveedor que timbró la factura (uno del simulador no existe para el SAT).
    timbrado = await (f.facturapiId ? proveedorDe(f.facturapiId) : proveedorFacturacion()).timbrarPago(f.profesional.facturapiOrgId, cfdi);
  } catch (e) {
    await db.pago.delete({ where: { id: pago.id } });
    await devolverFolio();
    if (e instanceof ErrorTimbrado) return { ok: false, error: e.codigo === "organizacion" ? e.message : `El servicio de timbrado lo rechazó: ${e.message}` };
    return { ok: false, error: "No pudimos conectar con el servicio de timbrado. Intenta de nuevo en unos minutos." };
  }
  await db.pago.update({
    where: { id: pago.id },
    data: {
      uuidComplemento: timbrado.uuid,
      facturapiId: timbrado.id,
      timbrado: timbrado.fecha,
      cfdi,
      ...(timbrado.xml ? { lugarExpedicion: timbrado.xml.lugarExpedicion, noCertificado: timbrado.xml.noCertificado } : {}),
    },
  });

  let correo: string | null = null;
  if (d.correo && f.paciente?.email) {
    const r = await enviarPagoPorCorreo(pago.id, f.paciente.email);
    if (r.ok) correo = r.para;
  }
  return { ok: true, pagoId: pago.id, correo };
}
