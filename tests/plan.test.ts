import { describe, expect, it } from "vitest";
import { fechaCorta } from "@/lib/fechas";
import {
  estadoCuenta,
  etiquetaEstado,
  fechaDelPlan,
  finDePrueba,
  limitesCiclo,
  limitesPeriodo,
  montoMensual,
  nombreCiclo,
  nombrePeriodo,
  periodoDe,
  periodoPorPagar,
  ultimoDia,
} from "@/lib/plan";

const dia = (iso: string) => new Date(`${iso}T18:00:00Z`); // mediodía en CDMX

describe("plan y estado de la cuenta", () => {
  const creado = dia("2026-10-01");
  const base = { creado, pruebaHasta: finDePrueba(creado), pagos: [] as { periodo: string; pagado: boolean }[] };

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

  it("la prueba dura 30 días contando el del registro y acaba a medianoche", () => {
    expect(finDePrueba(dia("2026-10-01")).toISOString()).toBe("2026-10-31T06:00:00.000Z");
    expect(fechaCorta(ultimoDia(finDePrueba(dia("2026-10-01"))))).toBe("30 de octubre");
    // A las 23:30 del 27 de diciembre (hora del centro) cuenta el 27 como primer día
    expect(finDePrueba(new Date("2026-12-28T05:30:00Z")).toISOString()).toBe("2027-01-26T06:00:00.000Z");
  });

  it("en prueba: cuántos días quedan; el último día cuenta como 1", () => {
    expect(estadoCuenta(base, dia("2026-10-01"))).toMatchObject({ estado: "PRUEBA", dias: 30, puedeFacturar: true });
    expect(estadoCuenta(base, dia("2026-10-21"))).toMatchObject({ estado: "PRUEBA", dias: 10 });
    expect(estadoCuenta(base, dia("2026-10-30"))).toMatchObject({ estado: "PRUEBA", dias: 1 });
    expect(fechaDelPlan(estadoCuenta(base, dia("2026-10-21")))).toMatchObject({ texto: "Prueba gratis hasta el" });
  });

  it("al terminar la prueba sin pagar no hay días extra: ya no factura, pero la cuenta sigue", () => {
    const e = estadoCuenta(base, dia("2026-10-31"));
    expect(e).toMatchObject({ estado: "VENCIDA", finDePrueba: true, puedeFacturar: false, ancla: 31 });
    expect(etiquetaEstado(e).texto).toBe("Prueba terminada");
    expect(fechaDelPlan(e).texto).toBe("La prueba terminó el");
    expect(fechaCorta(fechaDelPlan(e).fecha)).toBe("30 de octubre");
    expect(periodoPorPagar(e, dia("2026-10-31"))).toBe("2026-10");
    expect(nombreCiclo("2026-10", 31)).toBe("31 oct – 29 nov 2026");
  });

  it("los meses pagados empiezan el día en que terminó la prueba", () => {
    const registro = dia("2026-10-16");
    const c = { creado: registro, pruebaHasta: finDePrueba(registro), pagos: [] as { periodo: string; pagado: boolean }[] };
    const prueba = estadoCuenta(c, dia("2026-11-10"));
    expect(prueba).toMatchObject({ estado: "PRUEBA", ancla: 15 });
    expect(periodoPorPagar(prueba, dia("2026-11-10"))).toBe("2026-11");
    expect(nombreCiclo("2026-11", 15)).toBe("15 nov – 14 dic 2026");
    expect(nombreCiclo("2026-12", 15, true)).toBe("15 dic 2026 – 14 ene 2027");

    const pagado = { ...c, pagos: [{ periodo: "2026-11", pagado: true }] };
    const e = estadoCuenta(pagado, dia("2026-11-20"));
    expect(e).toMatchObject({ estado: "ACTIVA" });
    expect(fechaCorta(fechaDelPlan(e).fecha)).toBe("14 de diciembre");
    expect(periodoPorPagar(e, dia("2026-11-20"))).toBe("2026-12");
    // Si ya pagó un mes y se atrasa, tiene días de gracia; luego vence
    expect(estadoCuenta(pagado, dia("2026-12-20"))).toMatchObject({ estado: "POR_PAGAR", puedeFacturar: true });
    const vencida = estadoCuenta(pagado, dia("2026-12-28"));
    expect(vencida).toMatchObject({ estado: "VENCIDA", finDePrueba: false, puedeFacturar: false });
    expect(etiquetaEstado(vencida).texto).toBe("Vencida");
    // Atrasado se cobra el mes en curso (15 dic – 14 ene), no los que no usó
    expect(periodoPorPagar(vencida, dia("2027-01-05"))).toBe("2026-12");
    expect(periodoPorPagar(vencida, dia("2027-01-20"))).toBe("2027-01");
  });

  it("con ancla 31 los meses cortos terminan antes; con ancla 1 son los del calendario", () => {
    expect(limitesCiclo("2027-01", 31).fin.toISOString()).toBe("2027-02-28T06:00:00.000Z");
    expect(limitesCiclo("2027-02", 31).fin.toISOString()).toBe("2027-03-31T06:00:00.000Z");
    expect(limitesCiclo("2027-01", 1)).toEqual(limitesPeriodo("2027-01"));
    expect(nombreCiclo("2027-01", 1, true)).toBe("Enero 2027");
  });

  it("las cuentas de antes (prueba hasta el día 1) siguen con meses del calendario", () => {
    const vieja = { creado, pruebaHasta: limitesPeriodo("2026-11").inicio, pagos: [{ periodo: "2026-11", pagado: true }] };
    const e = estadoCuenta(vieja, dia("2026-11-20"));
    expect(e).toMatchObject({ estado: "ACTIVA", ancla: 1 });
    if (e.estado === "ACTIVA") expect(e.hasta.toISOString()).toBe("2026-12-01T06:00:00.000Z");
  });

  it("un registro sin pagar no cuenta y la prueba manda si es más larga", () => {
    expect(estadoCuenta({ ...base, pagos: [{ periodo: "2026-11", pagado: false }] }, dia("2026-11-20")).estado).toBe("VENCIDA");
    expect(estadoCuenta({ ...base, pruebaHasta: dia("2027-01-31"), pagos: [{ periodo: "2026-11", pagado: true }] }, dia("2026-12-20")).estado).toBe("PRUEBA");
  });

  it("sin fecha de prueba guardada: 30 días desde el registro", () => {
    expect(estadoCuenta({ ...base, pruebaHasta: null }, dia("2026-10-30")).estado).toBe("PRUEBA");
    expect(estadoCuenta({ ...base, pruebaHasta: null }, dia("2026-10-31"))).toMatchObject({ estado: "VENCIDA", finDePrueba: true });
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
