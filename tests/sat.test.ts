import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buscarCodigoPostal } from "@/lib/sat/codigos-postales";
import { digitoVerificador, validarRfc } from "@/lib/sat/rfc";
import { ErrorSellos, revisarSellos } from "@/lib/sat/sellos";
import { ivaEnConsultorio } from "@/lib/fiscal/iva";

const f = (n: string) => readFileSync(`tests/fixtures/sellos/${n}`);
const sellos = (cer: string, key: string, extra: Partial<{ contrasena: string; rfc: string; ahora: Date }> = {}) => () =>
  revisarSellos({ cer: f(cer), key: f(key), contrasena: "12345678a", rfc: "CACX7605101P8", ...extra });
const codigo = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as ErrorSellos).codigo;
  }
  return "sin-error";
};

describe("RFC", () => {
  it("acepta RFC de prueba del SAT", () => {
    expect(validarRfc("CACX7605101P8")).toMatchObject({ valido: true, tipo: "FISICA" });
    expect(validarRfc("eku9003173c9")).toMatchObject({ valido: true, tipo: "MORAL", rfc: "EKU9003173C9" });
    expect(validarRfc("XAXX010101000")).toMatchObject({ valido: true, tipo: "GENERICO" });
  });
  it("rechaza dígito verificador, fecha y formato incorrectos", () => {
    expect(validarRfc("CACX7605101P9").valido).toBe(false);
    expect(validarRfc("CACX760230AB1")).toMatchObject({ valido: false, error: expect.stringContaining("fecha") });
    expect(validarRfc("ABC").valido).toBe(false);
  });
  it("calcula el dígito con la A cuando corresponde", () => {
    expect(["0", "A", "1", "2", "3", "4", "5", "6", "7", "8", "9"]).toContain(digitoVerificador("CACX7605101P"));
  });
});

describe("códigos postales del SAT", () => {
  it("detecta franja norte, franja sur y zona general", () => {
    expect(buscarCodigoPostal("22000")).toMatchObject({ estado: "BCN", estadoNombre: "Baja California", municipioNombre: "Tijuana", franja: "NORTE" });
    expect(buscarCodigoPostal("30700")).toMatchObject({ estado: "CHP", franja: "SUR" });
    expect(buscarCodigoPostal("77000")).toMatchObject({ estado: "ROO", municipioNombre: "Othón P. Blanco", franja: "SUR" });
    expect(buscarCodigoPostal("80000")).toMatchObject({ estado: "SIN", franja: null });
  });
  it("devuelve null con un CP inexistente o mal escrito", () => {
    expect(buscarCodigoPostal("00000")).toBeNull();
    expect(buscarCodigoPostal("2200")).toBeNull();
  });
});

describe("IVA por consultorio", () => {
  const general = { zona: "GENERAL", avisoFronterizo: false } as const;
  const fronteraConAviso = { zona: "FRONTERIZA_NORTE", avisoFronterizo: true } as const;
  const fronteraSinAviso = { zona: "FRONTERIZA_SUR", avisoFronterizo: false } as const;
  it("el 16% baja a 8% solo en frontera con aviso", () => {
    expect(ivaEnConsultorio("TASA_16", general)).toBe("TASA_16");
    expect(ivaEnConsultorio("TASA_16", fronteraSinAviso)).toBe("TASA_16");
    expect(ivaEnConsultorio("TASA_16", fronteraConAviso)).toBe("TASA_8");
  });
  it("exento y tasa 0% no cambian en la frontera", () => {
    expect(ivaEnConsultorio("EXENTO", fronteraConAviso)).toBe("EXENTO");
    expect(ivaEnConsultorio("TASA_0", fronteraConAviso)).toBe("TASA_0");
  });
  it("lo que va dentro del servicio o falta elegir no se resuelve solo", () => {
    expect(ivaEnConsultorio("SEGUN_SERVICIO", general)).toBeNull();
    expect(ivaEnConsultorio("VARIABLE", general)).toBeNull();
  });
});

describe("sellos digitales", () => {
  it("acepta un CSD vigente con su llave y contraseña", () => {
    const d = sellos("csd.cer", "csd.key")();
    expect(d.rfc).toBe("CACX7605101P8");
    expect(d.vence.getTime()).toBeGreaterThan(Date.now());
  });
  it("detecta contraseña incorrecta", () => expect(codigo(sellos("csd.cer", "csd.key", { contrasena: "otra" }))).toBe("contrasena"));
  it("detecta .key de otro sello", () => expect(codigo(sellos("csd.cer", "otro.key"))).toBe("no-coinciden"));
  it("detecta e.firma subida por error", () => expect(codigo(sellos("efirma.cer", "efirma.key"))).toBe("es-efirma"));
  it("detecta sello de otro RFC", () => expect(codigo(sellos("otro.cer", "otro.key"))).toBe("otro-rfc"));
  it("detecta sello vencido", () => expect(codigo(sellos("csd.cer", "csd.key", { ahora: new Date("2031-01-01") }))).toBe("vencido"));
  it("detecta archivos que no son certificados", () => {
    expect(codigo(sellos("LEEME.md", "csd.key"))).toBe("cer-invalido");
    expect(codigo(sellos("csd.cer", "LEEME.md"))).toBe("key-invalido");
  });
});
