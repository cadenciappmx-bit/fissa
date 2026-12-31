// Logo del profesional (revisión de la imagen) y documentos legales.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DOCUMENTOS_LEGALES, PRIVACIDAD, PRIVACIDAD_PACIENTES, TERMINOS, VERSION_LEGAL, pendientesDe } from "@/lib/legal";
import { LOGO_MAX_BYTES, medidaEnCaja, revisarLogo } from "@/lib/logo";

const logo = (n: string) => new Uint8Array(readFileSync(`tests/fixtures/logos/${n}`));

describe("logo", () => {
  it("acepta PNG (con transparencia) y JPG y lee su tamaño", async () => {
    expect(await revisarLogo(logo("logo.png"))).toEqual({ ok: true, tipo: "image/png", ancho: 640, alto: 200 });
    expect(await revisarLogo(logo("logo.jpg"))).toEqual({ ok: true, tipo: "image/jpeg", ancho: 640, alto: 200 });
  });

  it("rechaza lo que no es imagen, aunque se llame .png, y lo dice en palabras", async () => {
    expect(await revisarLogo(logo("no-es-imagen.png"))).toEqual({ ok: false, error: "El logo tiene que ser una imagen PNG o JPG." });
    expect(await revisarLogo(new Uint8Array())).toMatchObject({ ok: false, error: "Elige la imagen de tu logo." });
  });

  it("un PNG o JPG cortado o dañado se rechaza sin trabar el servidor", async () => {
    // pdf-lib se queda en un ciclo sin fin con un PNG cortado: Fissa lo revisa antes de dárselo.
    const png = logo("logo.png");
    for (const n of [9, 40, 200, png.length - 13, png.length - 1]) {
      expect(await revisarLogo(png.slice(0, n))).toMatchObject({ ok: false, error: expect.stringContaining("incompleta o dañada") });
    }
    const alterado = png.slice();
    alterado[60] ^= 0xff; // cambia un byte dentro de un bloque: la suma de control ya no cuadra
    expect(await revisarLogo(alterado)).toMatchObject({ ok: false, error: expect.stringContaining("incompleta o dañada") });
    const jpg = logo("logo.jpg");
    expect(await revisarLogo(jpg.slice(0, 400))).toMatchObject({ ok: false, error: expect.stringContaining("incompleta o dañada") });
  });

  it("rechaza imágenes muy chicas o muy pesadas", async () => {
    expect(await revisarLogo(logo("chico.png"))).toMatchObject({ ok: false, error: expect.stringContaining("muy chica (30×30 px)") });
    const pesada = new Uint8Array(LOGO_MAX_BYTES + 1);
    pesada.set(logo("logo.png").slice(0, 8));
    expect(await revisarLogo(pesada)).toMatchObject({ ok: false, error: expect.stringContaining("el máximo es 300 KB") });
  });

  it("cabe en la caja del encabezado sin deformarse", () => {
    expect(medidaEnCaja(640, 200, 130, 44)).toEqual({ ancho: 130, alto: 40.625 });
    expect(medidaEnCaja(200, 200, 130, 44)).toEqual({ ancho: 44, alto: 44 });
  });
});

describe("aviso de privacidad y términos", () => {
  it("hay tres documentos con su ruta, título y secciones", () => {
    expect(DOCUMENTOS_LEGALES.map((d) => d.ruta)).toEqual(["/privacidad", "/privacidad/pacientes", "/terminos"]);
    for (const d of DOCUMENTOS_LEGALES) expect(d.secciones.length).toBeGreaterThan(3);
    expect(VERSION_LEGAL).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("dice lo que Fissa promete en seguridad y lo que no hace", () => {
    const texto = (d: typeof PRIVACIDAD) => JSON.stringify(d.secciones);
    expect(texto(PRIVACIDAD)).toContain("Fissa no los guarda"); // sellos
    expect(texto(PRIVACIDAD)).toContain("no se guarda"); // constancia
    expect(texto(PRIVACIDAD)).toContain("No vendemos ni rentamos");
    expect(texto(PRIVACIDAD_PACIENTES)).toContain("no se guarda");
    expect(texto(TERMINOS)).toContain("no sustituye a un contador");
    expect(texto(TERMINOS)).toContain(`$199`);
  });

  it("marca lo que falta llenar antes de publicarlo", () => {
    expect(pendientesDe(PRIVACIDAD)).toEqual(expect.arrayContaining([expect.stringContaining("90 días")]));
    expect(JSON.stringify(PRIVACIDAD.secciones)).toContain("Fissa, con domicilio en Hermosillo, Sonora, México, es responsable");
    expect(pendientesDe(TERMINOS)).toEqual(expect.arrayContaining([expect.stringContaining("Factura de la suscripción")]));
  });
});
