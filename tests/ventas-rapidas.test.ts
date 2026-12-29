import { describe, expect, it } from "vitest";
import { diaLocal, diasParaRegistrar, instanteDeVenta, periodoDe } from "@/lib/fiscal/periodos";

// 29 de diciembre de 2026, 10:00 en el centro de México (16:00 UTC)
const ahora = new Date("2026-12-29T16:00:00Z");

describe("captura rápida de ventas al público: fechas", () => {
  it("el día local se corta a la medianoche del centro, no la de UTC", () => {
    expect(diaLocal(new Date("2026-12-30T03:00:00Z"))).toBe("2026-12-29"); // 21:00 del 29 en México
    expect(diaLocal(new Date("2026-12-30T06:00:00Z"))).toBe("2026-12-30");
  });

  it("mensual: del 1 del mes a hoy", () => {
    const r = diasParaRegistrar("MENSUAL", ahora);
    expect([r.desde, r.hasta, r.periodo.nombre]).toEqual(["2026-12-01", "2026-12-29", "dic 2026"]);
  });

  it("diaria: solo hoy; semanal: desde el lunes; quincenal: desde el 16", () => {
    expect(diasParaRegistrar("DIARIA", ahora).desde).toBe("2026-12-29");
    expect(diasParaRegistrar("SEMANAL", ahora).desde).toBe("2026-12-28"); // lunes
    expect(diasParaRegistrar("QUINCENAL", ahora).desde).toBe("2026-12-16");
  });

  it("hoy se guarda con la hora actual; un día anterior, a mediodía de ese día", () => {
    expect(instanteDeVenta("2026-12-29", "MENSUAL", ahora)).toEqual(ahora);
    const antes = instanteDeVenta("2026-12-03", "MENSUAL", ahora)!;
    expect(antes.toISOString()).toBe("2026-12-03T18:00:00.000Z");
    expect(diaLocal(antes)).toBe("2026-12-03");
  });

  it("cada venta cae en la global del periodo abierto", () => {
    for (const dia of ["2026-12-01", "2026-12-15", "2026-12-28"]) {
      expect(periodoDe(instanteDeVenta(dia, "MENSUAL", ahora)!, "MENSUAL").nombre).toBe("dic 2026");
    }
  });

  it("rechaza fechas de un periodo ya cerrado, futuras o que no existen", () => {
    expect(instanteDeVenta("2026-11-30", "MENSUAL", ahora)).toBeNull(); // la global de noviembre ya se hizo
    expect(instanteDeVenta("2026-12-30", "MENSUAL", ahora)).toBeNull(); // mañana
    expect(instanteDeVenta("2026-12-27", "SEMANAL", ahora)).toBeNull(); // domingo de la semana anterior
    expect(instanteDeVenta("2026-12-15", "QUINCENAL", ahora)).toBeNull();
    expect(instanteDeVenta("2026-02-30", "MENSUAL", new Date("2026-02-28T16:00:00Z"))).toBeNull();
    expect(instanteDeVenta("29/12/2026", "MENSUAL", ahora)).toBeNull();
    expect(instanteDeVenta("", "MENSUAL", ahora)).toBeNull();
  });
});
