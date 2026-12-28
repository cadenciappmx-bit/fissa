// Datos y reglas de la landing pública (perfiles de ejemplo, parámetro ?profesion=, calculadora y registro).
import { describe, expect, it } from "vitest";
import { SLUGS, SLUG_INICIAL, perfil, pestanas, slugDeImagen, slugDeParametro, textos, totalMensual, urlRegistro } from "@/components/landing/datos";
import { profesionPorClave } from "@/lib/profesiones";

describe("landing: perfiles de ejemplo", () => {
  it("18 perfiles, ocho con foto y objeto propios y diez genéricos; empieza en Nutrición", () => {
    expect(SLUGS).toHaveLength(18);
    expect(SLUGS.filter((k) => perfil(k).recursos)).toEqual(["nutricion", "psicologia", "odontologia", "medicina", "fisioterapia", "podologia", "optometria", "veterinaria"]);
    expect(SLUG_INICIAL).toBe("nutricion");
    expect(slugDeImagen("audiologia")).toBe("medicina");
    expect(slugDeImagen("veterinaria")).toBe("veterinaria");
  });

  it("solo reconoce las claves previstas del parámetro ?profesion=", () => {
    expect(slugDeParametro("psicologia")).toBe("psicologia");
    expect(slugDeParametro("terapia-de-lenguaje")).toBe("terapia-de-lenguaje");
    for (const raro of ["Psicologia", "NUT", "toString", "__proto__", "constructor", "", undefined, ["psicologia"]]) expect(slugDeParametro(raro)).toBeNull();
  });

  it("cada profesión activable lleva al registro con una clave que existe en el catálogo de Fissa", () => {
    for (const k of SLUGS) {
      const clave = perfil(k).clave;
      if (clave) {
        expect(profesionPorClave(clave), k).toBeDefined();
        expect(urlRegistro(k)).toBe(`/registro?profesion=${clave}`);
      }
    }
    expect(urlRegistro("veterinaria")).toBe("/registro"); // Fissa no tiene Veterinaria: no se preselecciona
    expect(urlRegistro(null)).toBe("/registro");
  });

  it("textos que cambian con la profesión", () => {
    expect(textos("nutricion", false).eyebrow).toBe("Facturación para la salud");
    expect(textos("medicina", true).eyebrow).toBe("Facturación para medicina general");
    expect(textos("veterinaria", true).pitch).toMatch(/^Tu cliente llena/);
    expect(textos("psicologia", true).pitch).toMatch(/^Tu paciente llena/);
    expect(textos("odontologia", true).answer).toMatch(/cirujano dentista/);
    expect(textos("audiologia", true)).toMatchObject({ question: "¿Cómo reviso el IVA en mi factura?", condition: "Este ejemplo deja el tratamiento fiscal por confirmar." });
    expect(textos("medicina", true).condition).toMatch(/exige el título/);
    expect(textos("fisioterapia", true).condition).toMatch(/sin estímulos regionales/);
  });

  it("selector: las seis primeras, y la elegida en el último lugar si no estaba", () => {
    expect(pestanas("nutricion")).toEqual(SLUGS.slice(0, 6));
    expect(pestanas("veterinaria")).toEqual([...SLUGS.slice(0, 5), "veterinaria"]);
  });

  it("calculadora: $199 más $99 por profesional adicional", () => {
    expect([1, 2, 3, 10].map(totalMensual)).toEqual(["$199 MXN", "$298 MXN", "$397 MXN", "$1,090 MXN"]);
    expect(totalMensual(0)).toBe("$199 MXN");
  });
});
