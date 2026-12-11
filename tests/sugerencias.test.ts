import { describe, expect, test } from "vitest";
import catalogo from "../data/catalogo-fiscal/catalogo.json";
import { notaParaProfesional } from "@/lib/fiscal/notas";
import { buscarClave, UNIDADES_PRODUCTO } from "@/lib/sat/claves";
import {
  claveDentroDe,
  nombreDesdeSat,
  sugerirClaves,
  tasaCeroPermitida,
  tipoSugerido,
  todasLasVariantes,
  unidadSugerida,
  varianteDe,
} from "@/lib/sat/sugerencias";

const filas = catalogo.filas as { Concepto: string; Tipo: string; "Clave SAT": string }[];

describe("opciones en palabras para los conceptos «Según …»", () => {
  test("cada concepto «Según …» del catálogo tiene sus opciones", () => {
    const segun = [...new Set(filas.filter((f) => f["Clave SAT"].startsWith("Según")).map((f) => f.Concepto))];
    expect(segun.length).toBeGreaterThan(0);
    for (const c of segun) expect(varianteDe(c), c).not.toBeNull();
  });

  test("cada opción existe en el catálogo del SAT, con unidad válida y dentro de su familia", () => {
    for (const [concepto, v] of Object.entries(todasLasVariantes())) {
      expect(filas.some((f) => f.Concepto === concepto), concepto).toBe(true);
      const servicio = filas.find((f) => f.Concepto === concepto)!.Tipo === "Servicio";
      for (const o of v.opciones) {
        expect(buscarClave(o.clave), `${concepto} → ${o.nombre}`).not.toBeNull();
        expect(claveDentroDe(o.clave, v), `${o.nombre} dentro de ${concepto}`).toBe(true);
        if (servicio) expect(o.unidad).toBe("E48");
        else expect(UNIDADES_PRODUCTO as readonly string[]).toContain(o.unidad);
      }
    }
  });

  test("la medicina no deja elegir un suplemento (ese va al 16%)", () => {
    const m = varianteDe("Medicina de patente vendida aparte (ej. antimicótico)")!;
    expect(claveDentroDe("51142106", m)).toBe(true);
    expect(claveDentroDe("51191905", m)).toBe(false);
    expect(claveDentroDe("46182208", m)).toBe(false);
    expect(claveDentroDe("51191500", m)).toBe(true); // los diuréticos sí son medicina
  });
});

describe("buscar en palabras", () => {
  const primera = (q: string, opciones?: Parameters<typeof sugerirClaves>[1]) => sugerirClaves(q, { soloProductos: true, ...opciones })[0]?.clave;

  test.each([
    ["manzana", "50301500"],
    ["plátano", "50301700"],
    ["ibuprofeno", "51142106"],
    ["Paracetamol", "51142001"],
    ["ketoconazol", "51101811"],
    ["rodillera", "42241703"],
    ["tobillera", "42241701"],
    ["gel antibacterial", "53131626"],
  ])("«%s» → %s", (q, clave) => {
    expect(primera(q)).toBe(clave);
  });

  test("plantillas propone plantillas, no plantas", () => {
    const r = sugerirClaves("plantillas", { soloProductos: true, limite: 3 }).map((x) => x.clave);
    expect(r).toContain("46182208");
    expect(r.some((c) => c.startsWith("5012"))).toBe(false);
  });

  test("dentro de alimentos, «avena» encuentra cereales y no forraje", () => {
    const alimentos = varianteDe("Alimentos no preparados (fruta, verdura, despensa)");
    const r = sugerirClaves("avena", { dentro: alimentos });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.clave.startsWith("50"))).toBe(true);
  });

  test("una clave escrita con número también funciona, y sin palabras no hay nada", () => {
    expect(primera("46182208")).toBe("46182208");
    expect(sugerirClaves("de la")).toEqual([]);
  });

  test("es rápido", () => {
    sugerirClaves("calentar");
    const t = performance.now();
    for (const q of ["huevo", "vendas", "báscula", "termómetro", "crema para pies"]) sugerirClaves(q);
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe("IVA y unidad que se proponen", () => {
  test("medicina y alimento al 0%, suplementos y lo demás al 16%", () => {
    expect(tipoSugerido("51142106")).toBe("medicina");
    expect(tipoSugerido("50301500")).toBe("alimento");
    expect(tipoSugerido("51191905")).toBe("otro");
    expect(tipoSugerido("46182208")).toBe("otro");
    expect(tasaCeroPermitida("46182208")).toBe(false);
    expect(tasaCeroPermitida("51101805")).toBe(true);
  });

  test("unidad y nombre", () => {
    expect(unidadSugerida("46182208", "Plantillas para zapatos")).toBe("PR");
    expect(unidadSugerida("51241208", "Cremas o ungüentos hidrofilacios")).toBe("XTU");
    expect(unidadSugerida("51142106", "Ibuprofeno")).toBe("XBX");
    expect(unidadSugerida("50301500", "Manzanas")).toBe("KGM");
    expect(unidadSugerida("42211502", "Muletas o accesorios para muletas")).toBe("PR");
    expect(nombreDesdeSat("Bastones o accesorios para bastones")).toBe("Bastones");
    expect(nombreDesdeSat("vendajes de gasa")).toBe("Vendajes de gasa");
  });
});

describe("notas del catálogo para el profesional", () => {
  test("quita las frases con claves y unidades del SAT", () => {
    expect(
      notaParaProfesional(
        "Ficha técnica. Validar principio activo, presentación, clasificación sanitaria y registro cuando corresponda. 51101805 clotrimazol. 51101818 terbinafina clorhidrato. XBX por caja.",
      ),
    ).toBe("Validar principio activo, presentación, clasificación sanitaria y registro cuando corresponda.");
    expect(notaParaProfesional("Ficha técnica. 46182208 para plantilla de calzado. H87 por pieza o PR por par.")).toBeNull();
    expect(notaParaProfesional("Confirmar con SAT solo si se pretende exentar.")).toBe("Confirmar con SAT solo si se pretende exentar.");
    expect(notaParaProfesional("51101805 clotrimazol.")).toBeNull();
  });
  test("todas las notas del catálogo quedan sin claves", () => {
    for (const f of catalogo.filas as { Nota: string }[]) expect(notaParaProfesional(f.Nota) ?? "").not.toMatch(/\b\d{8}\b|clave|fila \d/i);
  });
});
