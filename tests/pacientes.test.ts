import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { datosCompletos, normalizarTelefono, usoSugerido, usosPara, validarPaciente } from "@/lib/pacientes/datos";
import { personaPorForma } from "@/lib/pacientes/usos";
import { interpretarConstancia, leerConstancia } from "@/lib/sat/constancia";

const fixture = (archivo: string) => new Uint8Array(readFileSync(join(__dirname, "fixtures", "constancias", archivo)));

const FISICA = {
  nombre: "  Xochilt   Casas chavez ",
  rfc: "cacx7605101p8",
  regimenFiscal: "605",
  codigoPostal: "06300",
  usoCfdi: "D01",
};

describe("validarPaciente", () => {
  it("acepta una persona física completa y normaliza nombre y RFC", () => {
    const r = validarPaciente({ ...FISICA, email: "X@Correo.MX", telefono: "+52 55 1234 5678" }, { completo: true });
    expect(r).toEqual({
      ok: true,
      datos: {
        nombre: "XOCHILT CASAS CHAVEZ",
        rfc: "CACX7605101P8",
        regimenFiscal: "605",
        codigoPostal: "06300",
        usoCfdi: "D01",
        email: "x@correo.mx",
        telefono: "5512345678",
      },
    });
  });

  it("sin RFC, al profesional le basta el nombre y descarta lo fiscal suelto", () => {
    const r = validarPaciente({ nombre: "Ana", regimenFiscal: "605" }, { completo: false });
    expect(r.ok && r.datos).toMatchObject({ nombre: "Ana", rfc: null, regimenFiscal: null });
  });

  it("con RFC, el profesional también debe dar régimen, CP y uso", () => {
    const r = validarPaciente({ nombre: "Ana", rfc: FISICA.rfc }, { completo: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.campos).sort()).toEqual(["codigoPostal", "regimenFiscal", "usoCfdi"]);
  });

  it("el link exige todos los datos fiscales", () => {
    const r = validarPaciente({ nombre: "Ana" }, { completo: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.campos.rfc).toBeDefined();
  });

  it("rechaza el RFC genérico y un RFC con dígito verificador incorrecto", () => {
    const generico = validarPaciente({ ...FISICA, rfc: "XAXX010101000" }, { completo: true });
    expect(!generico.ok && generico.campos.rfc).toMatch(/público en general/);
    const malo = validarPaciente({ ...FISICA, rfc: "CACX7605101P9" }, { completo: true });
    expect(!malo.ok && malo.campos.rfc).toMatch(/último carácter/);
  });

  it("el régimen debe ser del tipo de persona del RFC", () => {
    const r = validarPaciente({ ...FISICA, regimenFiscal: "601" }, { completo: true });
    expect(!r.ok && r.campos.regimenFiscal).toMatch(/empresas/);
  });

  it("RESICO no puede pedir D01 (regla: deducciones personales)", () => {
    const r = validarPaciente({ ...FISICA, regimenFiscal: "626", usoCfdi: "D01" }, { completo: true });
    expect(!r.ok && r.campos.usoCfdi).toMatch(/RESICO/);
    expect(validarPaciente({ ...FISICA, regimenFiscal: "626", usoCfdi: "G03" }, { completo: true }).ok).toBe(true);
  });

  it("el código postal debe existir en el catálogo del SAT", () => {
    const r = validarPaciente({ ...FISICA, codigoPostal: "00000" }, { completo: true });
    expect(!r.ok && r.campos.codigoPostal).toMatch(/catálogo/);
  });

  it("una empresa va sin régimen de capital", () => {
    const base = { rfc: "EKU9003173C9", regimenFiscal: "601", codigoPostal: "42501", usoCfdi: "G03" };
    for (const nombre of ["Escuela Kemper Urgate S.A. de C.V.", "ESCUELA KEMPER URGATE SA DE CV", "CLINICA DEL SOL, S.C."]) {
      const r = validarPaciente({ ...base, nombre }, { completo: true });
      expect(!r.ok && r.campos.nombre, nombre).toMatch(/capital/);
    }
    expect(validarPaciente({ ...base, nombre: "Escuela Kemper Urgate" }, { completo: true }).ok).toBe(true);
    const deducible = validarPaciente({ ...base, nombre: "Escuela Kemper Urgate", usoCfdi: "D01" }, { completo: true });
    expect(deducible.ok).toBe(false);
  });

  it("revisa correo y celular", () => {
    const r = validarPaciente({ nombre: "Ana", email: "ana@", telefono: "12345" }, { completo: false });
    expect(!r.ok && Object.keys(r.campos).sort()).toEqual(["email", "telefono"]);
    expect(normalizarTelefono("044 55-1234-5678")).toBeNull();
    expect(normalizarTelefono("+521 55 1234 5678")).toBe("5512345678");
  });

  it("datos completos solo con RFC, régimen, CP y uso", () => {
    expect(datosCompletos({ rfc: "X", regimenFiscal: "605", codigoPostal: "06300", usoCfdi: "D01" })).toBe(true);
    expect(datosCompletos({ rfc: "X", regimenFiscal: "605", codigoPostal: null, usoCfdi: "D01" })).toBe(false);
  });
});

describe("usos de CFDI", () => {
  it("sugiere D01 si se puede deducir, si no G03 o S01", () => {
    expect(usoSugerido("605", "FISICA")).toBe("D01");
    expect(usoSugerido("626", "FISICA")).toBe("G03");
    expect(usoSugerido("601", "MORAL")).toBe("G03");
    expect(usoSugerido("616", "FISICA")).toBe("S01");
  });

  it("filtra por régimen y quita nómina y pagos", () => {
    const claves = usosPara("605", "FISICA").map((u) => u.clave);
    expect(claves).toContain("D01");
    expect(claves).not.toContain("G03");
    expect(claves).not.toContain("CN01");
  });

  it("distingue persona física y moral por la forma del RFC", () => {
    expect(personaPorForma("cacx7605101p8")).toBe("FISICA");
    expect(personaPorForma("EKU9003173C9")).toBe("MORAL");
    expect(personaPorForma("XAXX010101000")).toBeNull();
    expect(personaPorForma("CACX76")).toBeNull();
  });
});

describe("constancia de situación fiscal", () => {
  it("lee una persona física del PDF y descarta el régimen dado de baja", async () => {
    const r = await leerConstancia(fixture("fisica.pdf"));
    expect(r).toEqual({
      ok: true,
      faltantes: [],
      datos: {
        rfc: "CACX7605101P8",
        tipo: "FISICA",
        nombre: "XOCHILT CASAS CHAVEZ",
        codigoPostal: "06300",
        regimenes: ["605"],
        estatus: "ACTIVO",
      },
    });
  });

  it("lee una empresa sin su régimen de capital", async () => {
    const r = await leerConstancia(fixture("moral.pdf"));
    expect(r.ok && r.datos).toMatchObject({ rfc: "EKU9003173C9", tipo: "MORAL", nombre: "ESCUELA KEMPER URGATE", regimenes: ["601"] });
  });

  it("rechaza un PDF que no es constancia y un archivo que no es PDF", async () => {
    expect(await leerConstancia(fixture("otro.pdf"))).toEqual({ ok: false, error: "no-constancia" });
    expect(await leerConstancia(new TextEncoder().encode("hola, no soy un PDF"))).toEqual({ ok: false, error: "no-pdf" });
    expect(await leerConstancia(new Uint8Array(4 * 1024 * 1024))).toEqual({ ok: false, error: "muy-grande" });
  });

  it("tolera el texto partido en renglones y avisa lo que falta", () => {
    const texto = `CONSTANCIA DE SITUACIÓN FISCAL
      RFC:
      CACX7605101P8
      Nombre (s): XOCHILT Primer Apellido: CASAS Segundo Apellido:
      Fecha inicio de operaciones: 01 DE ENERO DE 2010
      Estatus en el padrón: SUSPENDIDO
      Regímenes: Régimen Fecha Inicio Fecha Fin
      Régimen Simplificado de Confianza 01/01/2022
      Régimen de Sueldos y Salarios e Ingresos Asimilados a Salarios 01/01/2010
      Obligaciones:`;
    const r = interpretarConstancia(texto);
    expect(r).toEqual({
      ok: true,
      faltantes: ["codigoPostal"],
      datos: {
        rfc: "CACX7605101P8",
        tipo: "FISICA",
        nombre: "XOCHILT CASAS",
        codigoPostal: null,
        regimenes: ["626", "605"],
        estatus: "SUSPENDIDO",
      },
    });
  });

  it("un PDF con el título pero sin datos se considera ilegible", () => {
    expect(interpretarConstancia("CONSTANCIA DE SITUACIÓN FISCAL")).toEqual({ ok: false, error: "ilegible" });
  });
});
