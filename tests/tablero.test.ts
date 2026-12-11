import { expect, test } from "vitest";
import { cambioPorcentual, ultimosMeses } from "@/lib/meses";

test("los meses se cortan a medianoche del centro de México", () => {
  // 1 de diciembre a las 3:00 UTC todavía es 30 de noviembre en México.
  const [a, b] = ultimosMeses(new Date("2026-12-01T03:00:00Z"), 2);
  expect([a.largo, b.largo]).toEqual(["octubre", "noviembre"]);
  expect(b.inicio.toISOString()).toBe("2026-11-01T06:00:00.000Z");
  expect(b.fin.toISOString()).toBe("2026-12-01T06:00:00.000Z");
  const meses = ultimosMeses(new Date("2027-01-15T18:00:00Z"), 3);
  expect(meses.map((m) => `${m.corto} ${m.anio}`)).toEqual(["nov 2026", "dic 2026", "ene 2027"]);
});

test("cambio contra el mes pasado", () => {
  expect(cambioPorcentual(1200, 1000)).toBe(20);
  expect(cambioPorcentual(800, 1000)).toBe(-20);
  expect(cambioPorcentual(500, 0)).toBeNull();
});
