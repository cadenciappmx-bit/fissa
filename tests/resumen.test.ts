import { describe, expect, it } from "vitest";
import { anioPorOmision, clasificar, temporadaDeDeclaracion, totales, type FacturaParaDeducir } from "@/lib/resumen/deducibles";
import { estimarIva, fechaLimite, isrResico, isrTarifa, pagosProvisionales612, tasaResico } from "@/lib/resumen/impuestos";

describe("ISR de RESICO (art. 113-E)", () => {
  it("la tasa se aplica a todo lo cobrado del mes, según su monto", () => {
    expect(tasaResico(0)).toBe(0);
    expect(tasaResico(25_000)).toBe(0.01);
    expect(tasaResico(25_000.01)).toBe(0.011);
    expect(tasaResico(60_000)).toBe(0.015);
    expect(tasaResico(100_000)).toBe(0.02);
    expect(tasaResico(300_000)).toBe(0.025);
  });
  it("resta lo que retuvieron las empresas y nunca da negativo", () => {
    const r = isrResico({ ingresos: 40_000, gastos: 9_999, isrRetenido: 125 }, 40_000);
    expect(r.causado).toBe(440); // 1.1%, sin deducir gastos
    expect(r.aPagar).toBe(315);
    expect(isrResico({ ingresos: 10_000, gastos: 0, isrRetenido: 500 }, 10_000).aPagar).toBe(0);
  });
  it("avisa si el año pasa de 3.5 millones", () => {
    expect(isrResico({ ingresos: 1, gastos: 0, isrRetenido: 0 }, 3_500_001).sobreLimite).toBe(true);
  });
});

describe("ISR del régimen 612 (art. 96 y 106)", () => {
  it("tarifa mensual: cuota fija más el porcentaje del excedente", () => {
    expect(isrTarifa(20_000, 1)).toBe(2604); // 1,640.18 + (20,000 − 15,487.72) × 21.36%
    expect(isrTarifa(500, 1)).toBe(9.6); // 1.92%
    expect(isrTarifa(0, 1)).toBe(0);
  });
  it("la tarifa se acumula con los meses del año", () => {
    expect(isrTarifa(40_000, 2)).toBe(5208.01); // el doble de un mes de 20,000 (con el redondeo a centavos)
  });
  it("el pago de cada mes resta los anteriores y las retenciones del año", () => {
    const pagos = pagosProvisionales612([
      { ingresos: 30_000, gastos: 10_000, isrRetenido: 0 },
      { ingresos: 30_000, gastos: 10_000, isrRetenido: 1_000 },
    ]);
    expect(pagos[0].base).toBe(20_000);
    expect(pagos[0].aPagar).toBe(2604);
    expect(pagos[1].causado).toBe(5208.01);
    expect(pagos[1].pagosAnteriores).toBe(2604);
    expect(pagos[1].aPagar).toBe(1604.01);
  });
  it("si los gastos superan lo cobrado no hay pago", () => {
    expect(pagosProvisionales612([{ ingresos: 5_000, gastos: 8_000, isrRetenido: 0 }])[0].aPagar).toBe(0);
  });
});

describe("IVA del mes", () => {
  it("IVA cobrado menos el de los gastos y lo retenido", () => {
    const iva = estimarIva({ gravado: 10_000, exento: 0, ivaCobrado: 1_600, ivaRetenido: 0, ivaGastos: 400 });
    expect(iva).toMatchObject({ proporcion: 1, acreditable: 400, aPagar: 1_200, aFavor: 0 });
  });
  it("con actos exentos, el IVA de los gastos se acredita en proporción", () => {
    const iva = estimarIva({ gravado: 2_500, exento: 7_500, ivaCobrado: 400, ivaRetenido: 0, ivaGastos: 800 });
    expect(iva.proporcion).toBe(0.25);
    expect(iva.acreditable).toBe(200);
    expect(iva.aPagar).toBe(200);
  });
  it("todo exento: no se paga IVA y el de los gastos no se recupera", () => {
    const iva = estimarIva({ gravado: 0, exento: 10_000, ivaCobrado: 0, ivaRetenido: 0, ivaGastos: 800 });
    expect(iva).toMatchObject({ todoExento: true, acreditable: 0, aPagar: 0, aFavor: 0 });
  });
  it("saldo a favor cuando el acreditable es mayor", () => {
    expect(estimarIva({ gravado: 1_000, exento: 0, ivaCobrado: 160, ivaRetenido: 0, ivaGastos: 500 }).aFavor).toBe(340);
  });
  it("la retención de 2/3 del IVA que hace una empresa se resta", () => {
    expect(estimarIva({ gravado: 1_000, exento: 0, ivaCobrado: 160, ivaRetenido: 106.67, ivaGastos: 0 }).aPagar).toBe(53.33);
  });
  it("se declara el 17 del mes siguiente", () => {
    expect(fechaLimite(2026, 12)).toEqual({ anio: 2027, mes: 1, dia: 17 });
    expect(fechaLimite(2026, 3)).toEqual({ anio: 2026, mes: 4, dia: 17 });
  });
});

describe("Deducibles del paciente", () => {
  const base: FacturaParaDeducir = {
    id: "f1",
    serie: "A",
    folio: 7,
    estado: "TIMBRADA",
    usoCfdi: "D01",
    formaPago: "28",
    metodoPago: "PUE",
    receptorRfc: "MISC491214B86",
    receptorRegimen: "605",
    timbrada: new Date("2026-03-10T18:00:00Z"),
    total: 600,
    avisos: [],
    renglones: [{ conceptoRef: "C002", descripcion: "Consulta podológica" }],
    pagos: [],
  };
  it("con tarjeta y uso D01 es deducible", () => {
    expect(clasificar(base, 2026)).toMatchObject({ estado: "DEDUCIBLE", montoDeducible: 600, montoNoDeducible: 0, folio: "A-7" });
  });
  it("en efectivo no es deducible", () => {
    expect(clasificar({ ...base, formaPago: "01" }, 2026)).toMatchObject({ estado: "NO_DEDUCIBLE", montoDeducible: 0, montoNoDeducible: 600 });
  });
  it("otro año, cancelada o a nombre de una empresa: no entra", () => {
    expect(clasificar(base, 2025)).toBeNull();
    expect(clasificar({ ...base, estado: "CANCELADA" }, 2026)).toBeNull();
    expect(clasificar({ ...base, receptorRfc: "EKU9003173C9" }, 2026)).toBeNull();
  });
  it("el año se corta a la medianoche del centro de México", () => {
    const f = { ...base, timbrada: new Date("2027-01-01T05:30:00Z") }; // 31 de dic, 11:30 p.m. en CDMX
    expect(clasificar(f, 2026)).not.toBeNull();
    expect(clasificar(f, 2027)).toBeNull();
  });
  it("otro uso: se lista aparte y no suma", () => {
    expect(clasificar({ ...base, usoCfdi: "G03" }, 2026)?.estado).toBe("OTRO_USO");
  });
  it("paciente en RESICO: no deducible", () => {
    expect(clasificar({ ...base, receptorRegimen: "626" }, 2026)?.estado).toBe("NO_DEDUCIBLE");
  });
  it("a plazos: cuenta lo pagado en el año, separando el efectivo", () => {
    const f: FacturaParaDeducir = {
      ...base,
      metodoPago: "PPD",
      formaPago: "99",
      timbrada: new Date("2025-12-20T18:00:00Z"),
      total: 1_000,
      pagos: [
        { monto: 300, fecha: new Date("2025-12-28T18:00:00Z"), formaPago: "03", vigente: true },
        { monto: 400, fecha: new Date("2026-01-15T18:00:00Z"), formaPago: "03", vigente: true },
        { monto: 300, fecha: new Date("2026-02-15T18:00:00Z"), formaPago: "01", vigente: true },
        { monto: 999, fecha: new Date("2026-02-20T18:00:00Z"), formaPago: "03", vigente: false },
      ],
    };
    expect(clasificar(f, 2026)).toMatchObject({ estado: "DEDUCIBLE", montoDeducible: 400, montoNoDeducible: 300 });
    expect(clasificar(f, 2025)).toMatchObject({ montoDeducible: 300 });
  });
  it("sin cédula o con lentes: por revisar, con el motivo", () => {
    expect(clasificar({ ...base, avisos: [{ regla: "R002" }] }, 2026)?.estado).toBe("REVISAR");
    const lentes = clasificar({ ...base, renglones: [{ conceptoRef: "C035", descripcion: "Lentes graduados" }] }, 2026);
    expect(lentes?.estado).toBe("REVISAR");
    expect(lentes?.motivos.join(" ")).toContain("$2,500");
  });
  it("los totales separan deducible, por revisar y no deducible", () => {
    const lista = [
      clasificar(base, 2026)!,
      clasificar({ ...base, id: "f2", formaPago: "01" }, 2026)!,
      clasificar({ ...base, id: "f3", avisos: [{ regla: "R002" }] }, 2026)!,
      clasificar({ ...base, id: "f4", usoCfdi: "G03" }, 2026)!,
    ];
    expect(totales(lista)).toEqual({ deducible: 600, revisar: 600, noDeducible: 600, facturas: 3 });
  });
  it("hasta abril se muestra el año que se declara", () => {
    expect(anioPorOmision(new Date("2027-04-20T18:00:00Z"))).toBe(2026);
    expect(anioPorOmision(new Date("2026-12-28T18:00:00Z"))).toBe(2026);
    expect(temporadaDeDeclaracion(new Date("2027-03-01T18:00:00Z"))).toBe(true);
    expect(temporadaDeDeclaracion(new Date("2026-12-28T18:00:00Z"))).toBe(false);
  });
});
