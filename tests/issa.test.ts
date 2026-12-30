// Issa contesta sin modelo de IA: busca en docs/conocimiento-fissa.md y consulta cifras con permisos.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACCIONES_ISSA, TODAS_LAS_SUGERENCIAS, accionPorClave, accionPorRuta, sugerenciasPara } from "@/lib/issa/catalogo";
import { leerConocimiento } from "@/lib/issa/conocimiento";
import { quitarDatosPersonales, responderIssa, type FuentesIssa } from "@/lib/issa/respuestas";
import { ultimosMeses } from "@/lib/meses";
import { PERMISOS, puede, type Permiso } from "@/lib/permisos";

const MD = readFileSync(join(__dirname, "..", "docs/conocimiento-fissa.md"), "utf8");
const permisosDe = (rol: "DUENO" | "RECEPCION") => (Object.keys(PERMISOS) as Permiso[]).filter((p) => puede(rol, p));
const AHORA = new Date("2026-12-15T18:00:00Z");

function fuentes(rol: "DUENO" | "RECEPCION" = "DUENO", consultorios = 1): FuentesIssa & { llamadas: number } {
  const f = {
    llamadas: 0,
    permisos: permisosDe(rol),
    ahora: AHORA,
    meses: ultimosMeses,
    facturadoDelMes: async (mes: { mes: number }) => {
      f.llamadas++;
      if (mes.mes === 10) return { total: 0, facturas: 0, porConsultorio: [] };
      const porConsultorio = consultorios > 1 ? [{ nombre: "Centro", total: 700, facturas: 1 }, { nombre: "Norte", total: 393.11, facturas: 1 }] : [{ nombre: "Centro", total: 1093.11, facturas: 2 }];
      return { total: 1093.11, facturas: 2, porConsultorio };
    },
    porCobrar: async () => ({ monto: 1500, facturas: 1 }),
  };
  return f;
}

const preguntar = (p: string, ruta = "/app", f = fuentes()) => responderIssa(p, ruta, f, MD);
const titulo = (texto: string) => /De la guía de Fissa: «(.+)»$/.exec(texto)?.[1];

describe("Issa: dudas desde el documento", () => {
  it.each([
    ["por que no me cobra iva la consulta", "¿Por qué mi consulta sale sin IVA?"],
    ["como le hago si me pagan despues", "¿Qué significa «pago en una sola exhibición» y «pago en parcialidades»?"],
    ["ya me pagaron la factura pendiente", "Me pagaron una factura que estaba pendiente, ¿qué hago?"],
    ["me equivoqué en una factura", "¿Cómo cancelo o corrijo una factura?"],
    ["mi recepcionista puede ver cuánto gano", "¿Por qué recepción no ve el Resumen ni Mis gastos?"],
    ["olvidé mi contraseña", "Olvidé mi contraseña, ¿qué hago?"],
    ["el paciente no trae su rfc", "El paciente quiere factura pero no trae sus datos"],
    ["Me falta el RFC", "El paciente quiere factura pero no trae sus datos"],
    ["cómo bajo el zip del sat", "¿Cómo bajo el ZIP de mis facturas del SAT?"],
    ["¿Cómo facturo una consulta?", "¿Cómo hago una factura?"],
    ["¿Cómo pido los datos del paciente?", "¿Cómo funciona el link para el paciente?"],
    ["quiero poner mi logo", "¿Cómo pongo mi logo en las facturas?"],
    ["cuánto cuesta fissa", "¿Cuánto cuesta Fissa?"],
    ["para qué sirve mis gastos", "¿Para qué sirve Mis gastos?"],
    ["le quiero facturar a la aseguradora", "¿Puedo facturarle a la empresa o aseguradora del paciente?"],
    ["¿quién es Issa?", "¿Quién es Issa?"],
    ["issa es inteligencia artificial?", "¿Quién es Issa?"],
    ["cuánto voy a pagar de impuestos", "¿Qué significa «Para apartar» en Inicio?"],
  ])("«%s» → %s", async (pregunta, esperado) => {
    const r = await preguntar(pregunta);
    expect(titulo(r.text)).toBe(esperado);
  });

  it("cada pregunta sugerida tiene respuesta", async () => {
    for (const s of TODAS_LAS_SUGERENCIAS) {
      const r = await preguntar(s);
      expect(r.text, s).toMatch(/De la guía de Fissa|MXN/);
    }
  });

  it("si no sabe, lo dice; en temas fiscales manda con el contador", async () => {
    const r = await preguntar("¿puedo deducir la colegiatura de mi hijo en la declaración anual?");
    expect(r.status).toBe("alert");
    expect(r.text).toMatch(/contador/);
    const otra = await preguntar("receta de pastel de chocolate");
    expect(otra.status).toBe("alert");
    expect(otra.text).toMatch(/No encontré/);
    expect(otra.action).toBe("ayuda");
  });

  it("las respuestas fiscales recuerdan que no sustituyen a un contador", async () => {
    const r = await preguntar("qué es el isr y cuándo lo pago");
    expect(r.text).toMatch(/contador/);
  });

  it("un problema se marca como aviso y ofrece la acción del documento", async () => {
    const r = await preguntar("Me falta el RFC");
    expect(r.status).toBe("alert");
    expect(r.action).toBe("facturar");
    expect((await preguntar("¿Cómo pido los datos del paciente?")).action).toBe("pedir-datos");
  });

  it("no ofrece acciones que el usuario no puede abrir", async () => {
    const r = await preguntar("¿Cómo cambio mis precios?", "/app", fuentes("RECEPCION"));
    expect(r.action).toBeUndefined();
    expect((await preguntar("¿Cómo cambio mis precios?")).action).toBe("catalogo");
  });
});

describe("Issa: consultas con cifras reales", () => {
  it("lo facturado del mes sale de la fuente, con la acción del mes", async () => {
    const r = await preguntar("¿Cuánto facturé este mes?");
    expect(r.status).toBe("success");
    expect(r.text).toContain("En diciembre de 2026 llevas $1,093.11 MXN en 2 facturas timbradas.");
    expect(r.text).toMatch(/No cuenta las canceladas/);
    expect(r.action).toBe("facturas-mes:2026-12");
  });

  it("entiende el mes pasado y los meses por nombre", async () => {
    expect((await preguntar("cuánto facturé el mes pasado")).text).toContain("En noviembre de 2026 no tienes facturas timbradas.");
    expect((await preguntar("cuánto vendí en marzo")).text).toContain("En marzo de 2026 facturaste");
    expect((await preguntar("cuánto facturé en enero de 2027")).status).toBe("alert");
  });

  it("separa por consultorio cuando hay varios", async () => {
    const r = await preguntar("¿Cuánto facturé este mes?", "/app", fuentes("DUENO", 2));
    expect(r.text).toContain("• Centro: $700.00 MXN (1 factura)");
    expect(r.text).toContain("• Norte: $393.11 MXN (1 factura)");
  });

  it("recepción no ve importes y no se consulta la base", async () => {
    const f = fuentes("RECEPCION");
    const r = await preguntar("¿Cuánto facturé este mes?", "/app", f);
    expect(r.status).toBe("alert");
    expect(r.text).not.toMatch(/\$/);
    expect(f.llamadas).toBe(0);
    expect((await preguntar("cuánto me deben", "/app", f)).text).not.toMatch(/\$/);
  });

  it("lo que le deben", async () => {
    const r = await preguntar("¿cuánto me deben?");
    expect(r.text).toContain("Te deben $1,500.00 MXN en 1 factura");
    expect(r.action).toBe("facturas-cobrar");
  });
});

describe("Issa: privacidad y catálogo", () => {
  it("quita RFC, CURP, correos y teléfonos antes de buscar", async () => {
    const q = quitarDatosPersonales("facturar a GOMA800101AB1 correo ana@ejemplo.mx tel 55 1234 5678");
    expect(q.limpia).not.toMatch(/GOMA|ana@|5678/);
    expect(q.quitados).toEqual(["un RFC", "un correo", "un teléfono"]);
    const r = await preguntar("el paciente GOMA800101AB1 no trae sus datos");
    expect(r.text).toMatch(/^No hace falta escribir datos personales/);
    expect(r.text).not.toContain("GOMA800101AB1");
  });

  it("cada «Ir a» del documento tiene su acción (menos las de fuera del panel)", () => {
    const fuera = new Set(["/recuperar"]);
    for (const e of leerConocimiento(MD)) if (e.ir && !fuera.has(e.ir)) expect(accionPorRuta(e.ir), e.ir).not.toBeNull();
  });

  it("las acciones solo abren vistas de Fissa", () => {
    for (const a of ACCIONES_ISSA) expect(a.href).toMatch(/^\/(app|privacidad)/);
    expect(accionPorClave("facturas-mes:2026-12")?.href).toBe("/app/facturas?ver=timbradas&mes=2026-12");
    expect(accionPorClave("facturas-mes:2026-13")).toBeNull();
    expect(accionPorClave("https://otro.sitio")).toBeNull();
  });

  it("las sugerencias cambian con la pantalla y respetan permisos", () => {
    expect(sugerenciasPara("/app", permisosDe("DUENO"))).toEqual(["¿Cuánto facturé este mes?", "¿Cómo facturo una consulta?", "¿Cómo pido los datos del paciente?"]);
    expect(sugerenciasPara("/app", permisosDe("RECEPCION"))).not.toContain("¿Cuánto facturé este mes?");
    expect(sugerenciasPara("/app/gastos", permisosDe("DUENO"))[0]).toBe("¿Por qué me conviene subir mis gastos?");
    expect(sugerenciasPara("/app/facturas/123", permisosDe("DUENO"))[1]).toBe("¿Cómo cancelo o corrijo una factura?");
    expect(sugerenciasPara("/app/facturas", permisosDe("RECEPCION"))).not.toContain("¿Cómo cancelo o corrijo una factura?");
    for (const ruta of ["/app", "/app/facturar", "/app/configuracion"]) expect(sugerenciasPara(ruta, permisosDe("RECEPCION")).length).toBe(3);
  });
});
