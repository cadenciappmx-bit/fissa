import type { Metadata } from "next";
import Link from "next/link";
import { Aviso, BotonLink } from "@/components/ui";
import { requerirProfesional } from "@/lib/auth";
import { indiceVigenteONulo } from "@/lib/catalogo/servidor";
import { db } from "@/lib/db";
import { emisorParaMotor } from "@/lib/facturacion/emitir";
import { diasParaRegistrar, NOMBRE_PERIODICIDAD } from "@/lib/fiscal/periodos";
import { MENSAJE_VENCIDA, puedeFacturarNuevas } from "@/lib/plan-datos";
import { conceptosParaFacturar } from "../../../facturar/conceptos";
import { CapturaVentas } from "./captura";

export const metadata: Metadata = { title: "Registrar ventas al público" };

export default async function PaginaCapturar() {
  const { profesional: sesion } = await requerirProfesional("facturar");
  const profesional = await db.profesional.findUniqueOrThrow({ where: { id: sesion.id } });
  const encabezado = (
    <div>
      <Link href="/app/facturas/globales" className="text-sm text-verde hover:underline">
        ← Facturas globales
      </Link>
      <h1 className="mt-1 text-2xl font-semibold">Registrar ventas al público</h1>
    </div>
  );

  if (profesional.pasoAlta < 4) {
    return (
      <div className="space-y-4">
        {encabezado}
        <Aviso tipo="aviso" titulo="Antes de registrar ventas, termina tu alta">
          Faltan tus precios, tus consultorios o tus datos fiscales y sellos.
        </Aviso>
        <BotonLink href="/app/alta">Terminar mi alta</BotonLink>
      </div>
    );
  }
  if (!(await puedeFacturarNuevas(db, profesional.id))) {
    return (
      <div className="space-y-4">
        {encabezado}
        <p className="text-gris">{MENSAJE_VENCIDA}</p>
      </div>
    );
  }
  const indice = await indiceVigenteONulo();
  if (!indice) {
    return (
      <div className="space-y-4">
        {encabezado}
        <Aviso tipo="aviso">Todavía no hay una edición del catálogo publicada: no se pueden registrar ventas hasta que administración la publique.</Aviso>
      </div>
    );
  }

  const [consultorios, conceptos] = await Promise.all([
    db.consultorio.findMany({ where: { profesionalId: profesional.id, activo: true }, orderBy: { serie: "asc" } }),
    conceptosParaFacturar(indice, profesional),
  ]);
  // Solo los que ya están resueltos: uno con una pregunta pendiente se resuelve en Facturar o en tu catálogo.
  const listos = conceptos.filter((c) => !c.bloqueo && !c.resolver && c.iva && c.claveSat);
  const pendientes = conceptos.length - listos.length;
  const { desde, hasta, periodo } = diasParaRegistrar(profesional.periodicidadGlobal, new Date());

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        {encabezado}
        <p className="max-w-3xl text-gris">
          Para lo que cobraste sin que te pidieran factura. Mete varias ventas de una vez, cuando te acomode: cada una queda con su
          ticket dentro de tu factura global, como pide el SAT.
        </p>
      </div>
      <Aviso titulo={`Tu factura global es ${NOMBRE_PERIODICIDAD[profesional.periodicidadGlobal].toLowerCase()}: ahora va la de ${periodo.nombre}`}>
        Puedes registrar ventas con fecha de ese periodo hasta hoy. Regístralas antes de que cierre: lo que capturas después cae en la
        global siguiente y en otro mes de tus impuestos.
      </Aviso>
      {listos.length === 0 ? (
        <Aviso tipo="aviso" titulo="No tienes conceptos listos para vender">
          Agrega tus servicios y productos con su precio en tu catálogo.
          <div className="mt-3">
            <BotonLink href="/app/catalogo" variante="secundario">
              Ir a mi catálogo
            </BotonLink>
          </div>
        </Aviso>
      ) : (
        <>
          {pendientes > 0 && (
            <p className="text-sm text-gris">
              {pendientes === 1 ? "1 concepto no aparece" : `${pendientes} conceptos no aparecen`} porque le falta una respuesta:
              resuélvelo en{" "}
              <Link href="/app/facturar" className="text-verde hover:underline">
                Facturar
              </Link>
              .
            </p>
          )}
          <CapturaVentas
            emisor={{ ...emisorParaMotor(profesional), sellosVencen: profesional.sellosVencen?.toISOString() ?? null }}
            consultorios={consultorios.map((c) => ({
              id: c.id,
              nombre: c.nombre,
              codigoPostal: c.codigoPostal,
              zona: c.zona,
              avisoFronterizo: c.avisoFronterizo,
              acuseEstimulo: c.acuseEstimulo,
            }))}
            conceptos={listos.map((c) => ({ ...c, resolver: undefined }))}
            desde={desde}
            hasta={hasta}
            periodo={periodo.nombre}
          />
        </>
      )}
    </div>
  );
}
