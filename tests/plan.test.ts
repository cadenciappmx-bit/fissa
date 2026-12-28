import { describe, expect, it } from "vitest";
import { estadoCuenta, finDePrueba, limitesPeriodo, montoMensual, nombrePeriodo, periodoDe, periodoPorPagar } from "@/lib/plan";

const dia = (iso: string) => new Date(`${iso}T18:00:00Z`); // mediodía en CDMX

describe("plan y estado de la cuenta", () => {
  const creado = dia("2026-10-01");
  const base = { creado, pruebaHasta: dia("2026-10-31"), pagos: [] as { periodo: string; pagado: boolean }[] };

  it("cobra $199 más $99 por profesional adicional; recepción va incluida", () => {
    expect(montoMensual(0)).toBe(199);
    expect(montoMensual(2)).toBe(397);
  });

  it("los meses se cortan a medianoche del centro de México", () => {
    expect(periodoDe(new Date("2026-12-01T05:59:00Z"))).toBe("2026-11");
    expect(periodoDe(new Date("2026-12-01T06:00:00Z"))).toBe("2026-12");
    expect(limitesPeriodo("2026-12").fin.toISOString()).toBe("2027-01-01T06:00:00.000Z");
    expect(nombrePeriodo("2026-12")).toBe("diciembre 2026");
  });

  it("en prueba: cuántos días quedan", () => {
    expect(estadoCuenta(base, dia("2026-10-21"))).toMatchObject({ estado: "PRUEBA", dias: 10, puedeFacturar: true });
  });

  it("sin pago después de la prueba: días de gracia y luego vencida", () => {
    expect(estadoCuenta(base, dia("2026-11-05"))).toMatchObject({ estado: "POR_PAGAR", puedeFacturar: true });
    const vencida = estadoCuenta(base, dia("2026-11-15"));
    expect(vencida).toMatchObject({ estado: "VENCIDA", puedeFacturar: false });
    expect(periodoPorPagar(vencida, dia("2026-11-15"))).toBe("2026-11"); // el mes en curso, no los atrasados
  });

  it("un mes pagado cubre hasta el fin de ese mes", () => {
    const pagado = { ...base, pagos: [{ periodo: "2026-11", pagado: true }] };
    const e = estadoCuenta(pagado, dia("2026-11-20"));
    expect(e).toMatchObject({ estado: "ACTIVA" });
    expect(periodoPorPagar(e, dia("2026-11-20"))).toBe("2026-12");
    expect(estadoCuenta(pagado, dia("2026-12-05")).estado).toBe("POR_PAGAR");
    expect(estadoCuenta(pagado, dia("2026-12-12")).estado).toBe("VENCIDA");
  });

  it("un registro sin pagar no cuenta y la prueba manda si es más larga", () => {
    expect(estadoCuenta({ ...base, pagos: [{ periodo: "2026-11", pagado: false }] }, dia("2026-11-20")).estado).toBe("VENCIDA");
    expect(estadoCuenta({ ...base, pruebaHasta: dia("2027-01-31"), pagos: [{ periodo: "2026-11", pagado: true }] }, dia("2026-12-20")).estado).toBe("PRUEBA");
  });

  it("la prueba dura al menos 30 días y acaba con el mes", () => {
    expect(finDePrueba(dia("2026-12-28")).toISOString()).toBe("2027-02-01T06:00:00.000Z");
    expect(finDePrueba(dia("2026-10-01")).toISOString()).toBe("2026-11-01T06:00:00.000Z");
  });

  it("sin fecha de prueba guardada: 30 días desde el registro", () => {
    expect(estadoCuenta({ ...base, pruebaHasta: null }, dia("2026-10-30")).estado).toBe("PRUEBA");
    expect(estadoCuenta({ ...base, pruebaHasta: null }, dia("2026-11-01")).estado).toBe("POR_PAGAR");
  });
});

describe("buscador de la ayuda", async () => {
  const { ARTICULOS, buscarAyuda, normalizar } = await import("@/lib/ayuda/articulos");

  it("cada artículo tiene slug único, texto y un destino dentro de la app", () => {
    expect(new Set(ARTICULOS.map((a) => a.slug)).size).toBe(ARTICULOS.length);
    for (const a of ARTICULOS) {
      expect(a.slug).toMatch(/^[a-z0-9-]+$/);
      expect(a.parrafos.length).toBeGreaterThan(0);
      if (a.ir) expect(a.ir.href).toMatch(/^\/app/);
    }
  });

  it("encuentra sin acentos, en plural y con sinónimos", () => {
    expect(normalizar("¿Cómo DECLARO?")).toBe("como declaro");
    expect(buscarAyuda("cancelar")[0].slug).toBe("cancelar-una-factura");
    expect(buscarAyuda("recepcionista")[0].slug).toBe("usuario-de-recepcion");
    expect(buscarAyuda("cuanto apartar de impuestos")[0].slug).toBe("cuanto-apartar");
    expect(buscarAyuda("e.firma")[0].slug).toBe("sellos-digitales");
    expect(buscarAyuda("deducibles")[0].slug).toBe("deducibles-de-tus-pacientes");
    expect(buscarAyuda("no quiere factura")[0].slug).toBe("venta-al-publico");
    expect(buscarAyuda("la de")).toEqual([]);
    expect(buscarAyuda("xyzzy")).toEqual([]);
  });
});
