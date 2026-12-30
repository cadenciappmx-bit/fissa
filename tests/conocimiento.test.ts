// El documento de conocimiento (docs/conocimiento-fissa.md) es la fuente del asistente de ayuda, que contesta
// buscando en él sin modelo de IA. Esta prueba cuida que siga la estructura y que no se quede atrás de la app.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = join(__dirname, "..");
const texto = readFileSync(join(RAIZ, "docs/conocimiento-fissa.md"), "utf8").replace(/<!--[\s\S]*?-->/g, "");

type Pregunta = { titulo: string; otras: string[]; respuesta: string; ir: string | null };
type Seccion = { tipo: "Tema" | "Pantalla"; nombre: string; rutas: string[]; quien: string | null; para: string | null; preguntas: Pregunta[] };

function leer(md: string): Seccion[] {
  return md
    .split(/^## /m)
    .slice(1)
    .map((bloque) => {
      const [encabezado, ...resto] = bloque.split("\n");
      const m = /^(Tema|Pantalla): (.+)$/.exec(encabezado.trim());
      if (!m) throw new Error(`Encabezado sin «Tema:» ni «Pantalla:»: ${encabezado}`);
      const cuerpo = resto.join("\n");
      const linea = (campo: string) => new RegExp(`^${campo}: (.+)$`, "m").exec(cuerpo)?.[1].trim() ?? null;
      const preguntas = cuerpo
        .split(/^#### /m)
        .slice(1)
        .map((p) => {
          const lineas = p.split("\n");
          const otras = /^Otras formas: (.+)$/.exec(lineas[1] ?? "")?.[1].split(";").map((x) => x.trim()).filter(Boolean) ?? [];
          const ir = /^Ir a: (\S+)$/m.exec(p)?.[1] ?? null;
          const respuesta = lineas
            .slice(2)
            .filter((l) => !l.startsWith("Ir a:") && !l.startsWith("---") && !l.startsWith("### "))
            .join("\n")
            .trim();
          return { titulo: lineas[0].trim(), otras, respuesta, ir };
        });
      return {
        tipo: m[1] as Seccion["tipo"],
        nombre: m[2].trim(),
        rutas: (linea("Ruta") ?? "").split(",").map((r) => r.trim()).filter(Boolean),
        quien: linea("Quién la ve"),
        para: linea("Para qué sirve"),
        preguntas,
      };
    });
}

/** Las direcciones de la app según sus page.tsx, como expresiones: /app/facturas/[id] → /app/facturas/[^/]+ */
function rutasDeLaApp(): RegExp[] {
  const paginas: string[] = [];
  const recorrer = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const ruta = join(dir, f);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else if (f === "page.tsx") paginas.push(relative(join(RAIZ, "src/app"), dir).split(sep).join("/"));
    }
  };
  recorrer(join(RAIZ, "src/app"));
  return paginas.map((p) => {
    const limpia = "/" + p.split("/").filter((s) => !/^\(.+\)$/.test(s)).join("/");
    return new RegExp("^" + limpia.replace(/\/$/, "").replace(/\[[^\]]+\]/g, "(\\[[^\\]]+\\]|[^/]+)") + "/?$");
  });
}

const secciones = leer(texto);
const pantallas = secciones.filter((s) => s.tipo === "Pantalla");
const preguntas = secciones.flatMap((s) => s.preguntas);
const existe = (ruta: string, rutas = rutasDeLaApp()) => rutas.some((r) => r.test(ruta.replace(/[?#].*$/, "")));

describe("documento de conocimiento", () => {
  it("cada pantalla dice su ruta, quién la ve y para qué sirve", () => {
    expect(pantallas.length).toBeGreaterThan(10);
    for (const p of pantallas) {
      expect(p.rutas.length, p.nombre).toBeGreaterThan(0);
      expect(p.quien, p.nombre).toBeTruthy();
      expect(p.para, p.nombre).toBeTruthy();
    }
  });

  it("cada pregunta trae otras formas de decirlo y una respuesta", () => {
    expect(preguntas.length).toBeGreaterThan(60);
    for (const q of preguntas) {
      expect(q.titulo, q.titulo).toMatch(/^¿.+\?$|^[A-ZÁÉÍÓÚ]/);
      expect(q.otras.length, `«Otras formas» de ${q.titulo}`).toBeGreaterThanOrEqual(2);
      expect(q.respuesta.length, `respuesta de ${q.titulo}`).toBeGreaterThan(60);
    }
  });

  it("no repite preguntas", () => {
    const titulos = preguntas.map((q) => q.titulo.toLowerCase());
    expect(titulos.filter((t, i) => titulos.indexOf(t) !== i)).toEqual([]);
  });

  it("las rutas y los «Ir a» existen en la app", () => {
    const rutas = rutasDeLaApp();
    for (const p of pantallas) for (const r of p.rutas) expect(existe(r, rutas), `${p.nombre}: ${r}`).toBe(true);
    for (const q of preguntas) if (q.ir) expect(existe(q.ir, rutas), `${q.titulo}: ${q.ir}`).toBe(true);
  });

  it("cada sección del menú del panel tiene su pantalla explicada", () => {
    const menu = readFileSync(join(RAIZ, "src/app/app/layout.tsx"), "utf8");
    const enlaces = [...menu.matchAll(/href: "(\/app[^"#]*)"/g)].map((m) => m[1]);
    expect(enlaces.length).toBeGreaterThan(8);
    const explicadas = new Set(pantallas.flatMap((p) => p.rutas));
    for (const e of enlaces) expect(explicadas.has(e), `falta explicar ${e} en docs/conocimiento-fissa.md`).toBe(true);
  });

  it("recuerda que no sustituye a un contador", () => {
    expect(texto).toMatch(/no sustituye a (un|tu) contador/);
  });
});
