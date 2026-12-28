import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { verificadorSimulado } from "@/lib/compras/cfdi-compra";
import { importarCompras } from "@/lib/compras/servicio";
import { datosDelAnio, deduciblesDePaciente, facturasPorCobrar, pacientesConDeducibles, resumenDelMes } from "@/lib/resumen/datos";
import { indice } from "./ayuda/catalogo";
import { xmlCompra } from "./ayuda/compra";
import { clientePruebas, crearProfesional, hayDb, vaciar } from "./ayuda/db";

const db = clientePruebas();
afterAll(() => db.$disconnect());

// Fechas al mediodía del centro de México (UTC−6).
const dia = (iso: string) => new Date(`${iso}T18:00:00Z`);

describe.skipIf(!hayDb)("resumen del mes y deducibles en PostgreSQL", () => {
  let pro: { id: string };
  let consultorio: { id: string };
  let cecilia: { id: string };
  let otra: { id: string };

  beforeEach(async () => {
    await vaciar(db);
    pro = await crearProfesional(db);
    consultorio = await db.consultorio.create({ data: { profesionalId: pro.id, nombre: "Roma", codigoPostal: "06700" } });
    cecilia = await db.paciente.create({ data: { profesionalId: pro.id, nombre: "CECILIA MIRANDA SANCHEZ", rfc: "MISC491214B86", email: "cecilia@paciente.test" } });
    otra = await db.paciente.create({ data: { profesionalId: pro.id, nombre: "ROSA SIN CORREO", rfc: "XOCC800101AB1" } });
  });

  type Opciones = {
    paciente?: { id: string } | null;
    rfc?: string;
    fecha: string;
    subtotal: number;
    iva?: number;
    tratamiento?: "TASA_16" | "TASA_0" | "EXENTO";
    forma?: string;
    metodo?: "PUE" | "PPD";
    estado?: "TIMBRADA" | "CANCELADA" | "VENTA_PUBLICO";
    uso?: string;
    isr?: number;
    ivaRet?: number;
    folio?: number;
  };
  let folio = 1;
  async function factura(o: Opciones) {
    const iva = o.iva ?? 0;
    const total = o.subtotal + iva - (o.isr ?? 0) - (o.ivaRet ?? 0);
    return db.factura.create({
      data: {
        profesionalId: pro.id,
        consultorioId: consultorio.id,
        pacienteId: o.paciente === null ? null : (o.paciente ?? cecilia).id,
        serie: "A",
        folio: o.folio ?? folio++,
        formaPago: o.forma ?? "28",
        metodoPago: o.metodo ?? "PUE",
        usoCfdi: o.uso ?? "D01",
        subtotal: o.subtotal,
        ivaTrasladado: iva,
        isrRetenido: o.isr ?? 0,
        ivaRetenido: o.ivaRet ?? 0,
        total,
        estado: o.estado ?? "TIMBRADA",
        timbrada: o.estado === "VENTA_PUBLICO" ? null : dia(o.fecha),
        creado: dia(o.fecha),
        receptorRfc: o.rfc ?? "MISC491214B86",
        receptorNombre: "CECILIA MIRANDA SANCHEZ",
        receptorRegimen: "605",
        renglones: {
          create: [
            {
              descripcion: "Consulta",
              tipo: "SERVICIO",
              iva: o.tratamiento === "EXENTO" ? "EXENTO" : o.tratamiento === "TASA_0" ? "TASA_0" : "TASA_16",
              claveSat: "85121800",
              unidad: "E48",
              cantidad: 1,
              precioCapturado: o.subtotal,
              precioConIva: false,
              valorUnitario: o.subtotal,
              importe: o.subtotal,
              tratamientoIva: o.tratamiento ?? "TASA_16",
              objetoImp: "02",
              ivaImporte: iva,
            },
          ],
        },
      },
    });
  }

  it("cuenta lo cobrado: PUE al timbrar, PPD con cada pago y ventas al público al venderse", async () => {
    await factura({ fecha: "2026-03-05", subtotal: 1000, iva: 160 }); // tarjeta
    await factura({ fecha: "2026-03-06", subtotal: 500, iva: 80, forma: "01" }); // efectivo
    await factura({ fecha: "2026-03-07", subtotal: 800, tratamiento: "EXENTO" });
    await factura({ fecha: "2026-03-08", subtotal: 300, iva: 48, estado: "CANCELADA" });
    await factura({ fecha: "2026-03-09", subtotal: 200, iva: 32, estado: "VENTA_PUBLICO", paciente: null, forma: "01" });
    const ppd = await factura({ fecha: "2026-02-20", subtotal: 1000, iva: 160, metodo: "PPD", forma: "99" });
    await db.pago.create({ data: { facturaId: ppd.id, monto: 580, fecha: dia("2026-03-10"), formaPago: "03", saldoAnterior: 1160, saldoInsoluto: 580, uuidComplemento: "P-1" } });
    await db.pago.create({ data: { facturaId: ppd.id, monto: 100, fecha: dia("2026-03-11"), formaPago: "03", saldoAnterior: 580, saldoInsoluto: 480 } }); // sin timbrar: no cuenta

    const { meses } = await datosDelAnio(db, pro.id, 2026);
    const marzo = meses[2];
    expect(marzo.ingresos).toBe(1000 + 500 + 800 + 200 + 500);
    expect(marzo.exento).toBe(800);
    expect(marzo.gravado).toBe(2200);
    expect(marzo.ivaCobrado).toBe(160 + 80 + 32 + 80);
    expect(marzo.efectivo).toBe(580 + 232);
    expect(marzo.facturado).toBe(1160 + 580 + 800); // timbradas en marzo, sin cancelada ni venta
    expect(meses[1].ingresos).toBe(0); // la PPD se factura en febrero pero no se cobra
    expect(meses[1].facturado).toBe(1160);

    const porCobrar = await facturasPorCobrar(db, pro.id);
    expect(porCobrar).toHaveLength(1);
    expect(porCobrar[0].saldo).toBe(580);
  });

  it("estima ISR del 612 con los gastos y el IVA con la proporción de exentos", async () => {
    await factura({ fecha: "2026-03-05", subtotal: 15_000, iva: 2_400 });
    await factura({ fecha: "2026-03-06", subtotal: 5_000, tratamiento: "EXENTO" });
    await db.gastoMes.create({ data: { profesionalId: pro.id, anio: 2026, mes: 3, subtotal: 2_000, iva: 320 } });
    const r = await resumenDelMes(db, pro.id, 2026, 3, "612");
    expect(r.gastos).toBe(2_000);
    expect(r.isr?.regimen).toBe("612");
    // Enero a marzo: base 18,000 con la tarifa de 3 meses
    expect(r.isr && "base" in r.isr ? r.isr.base : 0).toBe(18_000);
    expect(r.iva.proporcion).toBe(0.75);
    expect(r.iva.acreditable).toBe(240);
    expect(r.iva.aPagar).toBe(2_160);
    expect(r.apartar).toBe(r2((r.isr?.aPagar ?? 0) + 2_160));

    const resico = await resumenDelMes(db, pro.id, 2026, 3, "626");
    expect(resico.isr).toMatchObject({ regimen: "626", tasa: 0.01, causado: 200 }); // 1% de 20,000, sin gastos
  });

  it("las compras subidas en XML cuentan como gasto con su IVA", async () => {
    await db.profesional.update({ where: { id: pro.id }, data: { rfc: "CACX7605101P8" } });
    await importarCompras(db, {
      profesionalId: pro.id,
      rfc: "CACX7605101P8",
      indice,
      verificador: verificadorSimulado,
      archivos: [{ nombre: "c.xml", contenido: xmlCompra({ lineas: [{ desc: "Gasa", clave: "42311505", unidad: "XBX" }] }) }],
    });
    const { meses } = await datosDelAnio(db, pro.id, 2026);
    expect(meses[11].gastosCompras).toMatchObject({ subtotal: 200, iva: 32, cuantas: 1, sinDesglose: 0 });
  });

  it("deducibles: por paciente y año, separando efectivo y otros usos", async () => {
    await factura({ fecha: "2026-03-05", subtotal: 600 });
    await factura({ fecha: "2026-04-05", subtotal: 450, forma: "01" });
    await factura({ fecha: "2026-05-05", subtotal: 300, uso: "G03" });
    await factura({ fecha: "2025-12-05", subtotal: 999 }); // otro año
    await factura({ fecha: "2026-06-05", subtotal: 700, paciente: otra, rfc: "XOCC800101AB1" });

    const { lista, totales } = await deduciblesDePaciente(db, pro.id, cecilia.id, 2026);
    expect(lista.map((d) => d.estado)).toEqual(["DEDUCIBLE", "NO_DEDUCIBLE", "OTRO_USO"]);
    expect(totales).toEqual({ deducible: 600, revisar: 0, noDeducible: 450, facturas: 2 });

    const pacientes = await pacientesConDeducibles(db, pro.id, 2026);
    expect(pacientes.map((p) => [p.nombre, p.totales.deducible])).toEqual([
      ["CECILIA MIRANDA SANCHEZ", 600],
      ["ROSA SIN CORREO", 700],
    ]);
    // Otra cuenta no ve a estos pacientes
    const ajena = await crearProfesional(db, "EKU9003173C9");
    expect(await pacientesConDeducibles(db, ajena.id, 2026)).toEqual([]);
    expect((await deduciblesDePaciente(db, ajena.id, cecilia.id, 2026)).lista).toEqual([]);
  });
});

const r2 = (n: number) => Math.round(n * 100) / 100;
