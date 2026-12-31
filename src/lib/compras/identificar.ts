// Identificación de artículos: de una línea de compra, un código de barras o un nombre, a una propuesta
// con su ruta de resolución. Orden de coincidencia (Claude_Fissa.txt §4):
//   1. artículo y presentación ya resueltos en esta cuenta (por proveedor + SKU, o por código de barras)
//   2. GTIN vinculado a la presentación
//   3. proveedor + SKU + presentación aún sin resolver (se agrupa con el mismo artículo)
//   4. evidencia del XML (clave del proveedor: válida para reventa sin transformación)
//   5. sugerencias del catálogo (términos de Flujos_Fissa.json)
// Ninguna similitud habilita el timbrado: lo que no sale de 1–4 termina en una pregunta concreta.
// Resolver la clave no resuelve el IVA: eso lo hace el motor al facturar, con las reglas del catálogo.
import type { IndiceCatalogo } from "../catalogo/indice";
import { UNIDADES_PRODUCTO } from "../catalogo/esquema";
import { FLUJOS, familia, familiasDeTexto, plano, respuestaDeTexto, type Familia, type Flujos } from "./flujos";

export type EstadoArticulo = "PREGUNTA" | "BORRADOR" | "IDENTIFICADO" | "REVISION" | "USO_INTERNO" | "DESCARTADO";
export type FuenteClave = "XML_PROVEEDOR" | "RESPUESTA" | "GTIN" | "REVISION" | "PERFIL";

/** Lo que la cuenta ya sabe de un artículo. */
export type Conocido = {
  articuloId: string;
  nombre: string;
  conceptoId: string | null;
  claveSat: string | null;
  unidadVenta: string | null;
  presentacion: string | null;
  estado: EstadoArticulo;
  gtin: string | null;
  claveProveedor?: string | null; // la clave con la que llegó de ese proveedor la última vez
  unidadCompra?: string | null;
};

export type Contexto = {
  indice: IndiceCatalogo;
  flujos?: Flujos;
  claveVigente(clave: string): boolean;
  descripcionClave(clave: string): string | null;
  porProveedor(llave: string): Conocido | undefined;
  porGtin(gtin: string): Conocido | undefined;
};

export type Entrada = {
  descripcion: string;
  claveProveedor?: string | null;
  unidadCompra?: string | null;
  rfcProveedor?: string | null;
  sku?: string | null; // NoIdentificacion: SKU interno del proveedor, nunca se toma como GTIN
  gtin?: string | null;
};

export type Opcion = {
  etiqueta: string;
  valor: string; // lo que se manda al responder
  conceptoId?: string;
  clave?: string | null;
};
export type Pregunta = {
  tipo: "FAMILIA" | "RESPUESTA" | "CONFIRMACION" | "UNIDAD" | "NOMBRE" | "CONFLICTO" | "REVENTA";
  conceptoId?: string;
  texto: string;
  ayuda?: string; // qué revisar en el empaque
  opciones: Opcion[];
  sugerida?: string; // valor preseleccionado cuando la descripción lo dice textual
};

export type Ruta =
  | "LISTO" // ya resuelto en la cuenta: no se pregunta nada
  | "CONFIRMAR_REVENTA" // clave del proveedor coherente: falta «¿lo vendes tal como lo compras?»
  | "PREGUNTA" // falta un dato observable
  | "REVISION" // expediente interno
  | "SERVICIO_GASTO" // servicio o gasto en la compra: no es mercancía
  | "USO_INTERNO"
  | "DESCARTADO";

export type Propuesta = {
  ruta: Ruta;
  fuente: "CUENTA" | "GTIN" | "PROVEEDOR" | "XML" | "CATALOGO" | "NINGUNA";
  articuloId?: string;
  conceptoId: string | null;
  claveSat: string | null;
  unidadVenta: string | null;
  pregunta?: Pregunta;
  revision?: { tipo: "ARTICULO" | "RECLASIFICAR" | "CONCEPTO_NUEVO"; motivo: string };
  motivo: string; // en palabras, para el profesional
  porque: string[]; // «Por qué se clasificó así»
};

export const UNIDADES_VENTA: Record<string, string> = {
  H87: "Pieza",
  PR: "Par",
  XBX: "Caja",
  XPK: "Paquete",
  KGM: "Kilogramo",
  XTU: "Tubo",
};
const CONTENEDORES = new Set(["XBX", "XPK", "XTU"]);

/** Llave con la que se reconoce un artículo de un proveedor en la siguiente compra. */
export function llaveProveedor(e: Pick<Entrada, "rfcProveedor" | "sku" | "descripcion" | "unidadCompra">): string {
  const id = e.sku?.trim() ? `sku:${e.sku.trim().toUpperCase()}` : `d:${plano(e.descripcion)}`;
  return `${(e.rfcProveedor ?? "").toUpperCase()}|${id}|${e.unidadCompra ?? ""}`;
}

/** Claves de servicios (segmentos 70–95) o la unidad «unidad de servicio»: no son mercancía. */
export function esServicio(clave: string | null | undefined, unidad: string | null | undefined): boolean {
  return unidad === "E48" || unidad === "ACT" || Boolean(clave && /^(7|8|9)\d{7}$/.test(clave));
}

/** Confirmaciones de etiqueta que algunas familias necesitan además de la clave. */
export const CONFIRMACIONES: Record<string, { texto: string; ayuda: string; si: string; no: string; motivoNo: string }> = {
  C007: {
    texto: "¿El empaque trae número de registro sanitario (por ejemplo «Reg. No. … SSA»)?",
    ayuda: "Suele estar en un costado de la caja, cerca del lote y la caducidad.",
    si: "Sí lo trae",
    no: "No lo trae",
    motivoNo: "Sin registro sanitario puede no ser medicina de patente: lo revisa Fissa.",
  },
  C016: {
    texto: "¿Lo vendes sin preparar (entero, sin cocinar ni procesar)?",
    ayuda: "Picado, cocinado o listo para comer cambia el trato.",
    si: "Sí, sin preparar",
    no: "Está preparado o procesado",
    motivoNo: "Un alimento preparado o procesado no entra en esta familia: lo revisa Fissa.",
  },
  C035: {
    texto: "¿Los lentes llevan graduación con receta?",
    ayuda: "Lentes de sol o de lectura sin receta son otro producto.",
    si: "Sí, graduados",
    no: "No llevan graduación",
    motivoNo: "Lentes sin graduación no son lentes graduados: lo revisa Fissa.",
  },
};

function nombreFamilia(ctx: Contexto, conceptoId: string): string {
  return ctx.indice.concepto(conceptoId)?.nombre ?? conceptoId;
}

/** Clave a nivel clase (termina en 00): la familia tiene claves más específicas que elegir. */
function esClase(clave: string): boolean {
  return clave.endsWith("00");
}

export function preguntaDeFamilia(ctx: Contexto, f: Familia, texto?: string): Pregunta {
  const sugerida = texto ? respuestaDeTexto(texto, f) : undefined;
  return {
    tipo: "RESPUESTA",
    conceptoId: f.concepto_id,
    texto: f.pregunta,
    ayuda: `Revisa el empaque: ${f.datos_requeridos}`,
    opciones: [
      ...f.respuestas.map((r) => ({ etiqueta: r.nombre, valor: r.clave_candidata ?? `otra:${r.nombre}`, conceptoId: f.concepto_id, clave: r.clave_candidata })),
      { etiqueta: "Ninguna de estas", valor: "ninguna" },
    ],
    sugerida: sugerida?.clave_candidata ?? undefined,
  };
}

function preguntaFamilias(ctx: Contexto, ids: string[], texto: string): Pregunta {
  return {
    tipo: "FAMILIA",
    texto: "¿Qué es este artículo?",
    ayuda: `La descripción «${texto}» puede ser más de una cosa.`,
    opciones: [...ids.map((id) => ({ etiqueta: nombreFamilia(ctx, id), valor: `familia:${id}`, conceptoId: id })), { etiqueta: "Otra cosa", valor: "ninguna" }],
  };
}

/**
 * Ya se sabe cómo se llama pero el catálogo no lo reconoce: en lugar de volver a pedir el nombre, se elige
 * el tipo de producto más parecido. «Otra cosa» abre un expediente y Fissa lo clasifica.
 */
export function preguntaTipoProducto(ctx: Contexto, nombre: string): Pregunta {
  const flujos = ctx.flujos ?? FLUJOS;
  return {
    tipo: "FAMILIA",
    texto: `¿Qué tipo de producto es «${nombre}»?`,
    ayuda: "Elige el más parecido. Si no está en la lista, Fissa lo clasifica y te avisa.",
    opciones: [
      ...flujos.familias.map((f) => ({ etiqueta: nombreFamilia(ctx, f.concepto_id), valor: `familia:${f.concepto_id}`, conceptoId: f.concepto_id })),
      { etiqueta: "Otra cosa: que lo clasifique Fissa", valor: "otro" },
    ],
  };
}

export function preguntaNombre(): Pregunta {
  return {
    tipo: "NOMBRE",
    texto: "¿Qué es? Escribe el nombre genérico que trae el empaque.",
    ayuda: "Por ejemplo «venda elástica 10 cm» o «crema hidratante para pies». Si es algo que usas en consulta, márcalo así.",
    opciones: [
      { etiqueta: "Solo lo uso en consulta", valor: "uso-interno" },
      { etiqueta: "Ignorarlo: no es para vender", valor: "descartar" },
    ],
  };
}

export function preguntaUnidad(unidadCompra: string | null | undefined): Pregunta {
  const compra = unidadCompra && UNIDADES_VENTA[unidadCompra] ? ` Lo compras por ${UNIDADES_VENTA[unidadCompra].toLowerCase()}.` : "";
  return {
    tipo: "UNIDAD",
    texto: "¿Cómo lo vendes a tus pacientes?",
    ayuda: `La unidad de venta puede ser distinta a la de compra.${compra}`,
    opciones: UNIDADES_PRODUCTO.map((u) => ({ etiqueta: UNIDADES_VENTA[u], valor: u })),
  };
}

/** Unidad de venta que se puede tomar de la compra sin preguntar (una pieza, un par…). */
export function unidadDirecta(unidadCompra: string | null | undefined): string | null {
  return unidadCompra && unidadCompra in UNIDADES_VENTA && !CONTENEDORES.has(unidadCompra) ? unidadCompra : null;
}

function conocida(c: Conocido, fuente: Propuesta["fuente"], motivo: string, porque: string[]): Propuesta {
  const ruta: Ruta = c.estado === "IDENTIFICADO" ? "LISTO" : c.estado === "USO_INTERNO" ? "USO_INTERNO" : c.estado === "DESCARTADO" ? "DESCARTADO" : c.estado === "REVISION" ? "REVISION" : "PREGUNTA";
  return { ruta, fuente, articuloId: c.articuloId, conceptoId: c.conceptoId, claveSat: c.claveSat, unidadVenta: c.unidadVenta, motivo, porque };
}

export function identificar(ctx: Contexto, e: Entrada): Propuesta {
  const flujos = ctx.flujos ?? FLUJOS;
  const texto = e.descripcion.trim();
  const clave = e.claveProveedor?.trim() || null;
  const porque: string[] = [];

  // 1 y 3. Proveedor + SKU (o descripción) + unidad de compra ya vistos en esta cuenta
  if (e.rfcProveedor) {
    const c = ctx.porProveedor(llaveProveedor(e));
    if (c) {
      const cambio = c.claveProveedor && clave && c.claveProveedor !== clave;
      if (!cambio) {
        const ya = c.estado === "IDENTIFICADO";
        return conocida(
          c,
          ya ? "CUENTA" : "PROVEEDOR",
          ya ? `Es «${c.nombre}», que ya tienes resuelto.` : `Es el mismo artículo que «${c.nombre}» de una compra anterior.`,
          [`Mismo proveedor, mismo código del proveedor (${e.sku || "sin código"}) y misma unidad de compra.`],
        );
      }
      porque.push(`El proveedor cambió la clave de este artículo (antes ${c.claveProveedor}, ahora ${clave}): se vuelve a resolver.`);
      const nueva = identificar(ctx, { ...e, rfcProveedor: null });
      return { ...nueva, articuloId: c.articuloId, porque: [...porque, ...nueva.porque], ruta: nueva.ruta === "LISTO" ? "CONFIRMAR_REVENTA" : nueva.ruta };
    }
  }

  // 2. Código de barras vinculado a una presentación de la cuenta
  if (e.gtin) {
    const c = ctx.porGtin(e.gtin);
    if (c) return conocida(c, "GTIN", `El código ${e.gtin} es «${c.nombre}».`, ["Código de barras vinculado antes a esta presentación."]);
    porque.push(`El código ${e.gtin} aún no está vinculado a ningún artículo de tu cuenta.`);
  }

  const delTexto = familiasDeTexto(texto, flujos).map((h) => h.familia.concepto_id);

  // 4. Evidencia del XML: la clave del proveedor
  if (clave) {
    if (esServicio(clave, e.unidadCompra)) {
      return {
        ruta: "SERVICIO_GASTO",
        fuente: "XML",
        conceptoId: null,
        claveSat: null,
        unidadVenta: null,
        motivo: "Es un servicio o un gasto de la compra (envío, mantenimiento…), no mercancía.",
        porque: [...porque, `La clave ${clave} o la unidad de compra son de servicio.`],
      };
    }
    if (!ctx.claveVigente(clave)) {
      porque.push(clave === "01010101" ? "El proveedor usó la clave genérica «No existe en el catálogo»: no sirve como evidencia." : `La clave ${clave} no existe en el catálogo del SAT vigente.`);
    } else {
      const desc = ctx.descripcionClave(clave);
      porque.push(`El proveedor la facturó con la clave ${clave} (${desc}).`);
      const familias = ctx.indice.familiasDeClave(clave);
      const reclasificar = familias.find((f) => f.uso === "RECLASIFICAR");
      if (reclasificar) {
        return {
          ruta: "REVISION",
          fuente: "XML",
          conceptoId: reclasificar.conceptoId,
          claveSat: clave,
          unidadVenta: null,
          revision: { tipo: "RECLASIFICAR", motivo: `«${desc}» es una parte de «${nombreFamilia(ctx, reclasificar.conceptoId)}»: cambia el concepto.` },
          motivo: "Es una parte de un producto (por ejemplo micas o montura solas): Fissa lo clasifica y te avisa.",
          porque,
        };
      }
      let ids = familias.map((f) => f.conceptoId);
      if (!ids.length) {
        ids = ctx.indice.familiasDeClase(clave);
        if (ids.length) porque.push(`La clave es de la misma clase que «${ids.map((i) => nombreFamilia(ctx, i)).join("», «")}».`);
      }
      const coinciden = ids.filter((id) => delTexto.includes(id));
      const otras = delTexto.filter((id) => !ids.includes(id));
      // La descripción dice otra cosa que la clave (p. ej. crema con clotrimazol facturada como cosmético)
      if (otras.length) {
        porque.push(`Pero la descripción habla de «${otras.map((i) => nombreFamilia(ctx, i)).join("», «")}».`);
        const f = ids.length === 1 ? familia(ids[0], flujos) : undefined;
        const pregunta = f && f.respuestas.some((r) => !r.clave_candidata) ? preguntaDeFamilia(ctx, f, texto) : preguntaFamilias(ctx, [...new Set([...ids, ...otras])], texto);
        return { ruta: "PREGUNTA", fuente: "XML", conceptoId: null, claveSat: null, unidadVenta: null, pregunta: { ...pregunta, tipo: pregunta.tipo === "FAMILIA" ? "CONFLICTO" : pregunta.tipo }, motivo: "La clave de la compra y la descripción no dicen lo mismo.", porque };
      }
      const elegidas = coinciden.length ? coinciden : ids;
      if (elegidas.length === 1) {
        const conceptoId = elegidas[0];
        const f = familia(conceptoId, flujos);
        if (esClase(clave) && f) {
          porque.push("La clave del proveedor es general: falta el tipo exacto.");
          return { ruta: "PREGUNTA", fuente: "XML", conceptoId, claveSat: null, unidadVenta: null, pregunta: preguntaDeFamilia(ctx, f, texto), motivo: "Falta saber el tipo exacto.", porque };
        }
        porque.push("Si lo revendes sin transformarlo, el SAT permite usar la clave con la que te lo vendieron.");
        return { ruta: "CONFIRMAR_REVENTA", fuente: "XML", conceptoId, claveSat: clave, unidadVenta: unidadDirecta(e.unidadCompra), motivo: `Parece «${nombreFamilia(ctx, conceptoId)}». Falta que confirmes que lo vendes tal como lo compras.`, porque };
      }
      if (elegidas.length > 1) {
        return { ruta: "PREGUNTA", fuente: "XML", conceptoId: null, claveSat: null, unidadVenta: null, pregunta: preguntaFamilias(ctx, elegidas, texto), motivo: "La clave puede ser de más de una familia.", porque };
      }
      porque.push("Esa clave no corresponde a ningún producto del catálogo de Fissa.");
    }
  }

  // 5. Sugerencias del catálogo a partir del nombre
  if (delTexto.length === 1) {
    const f = familia(delTexto[0], flujos)!;
    porque.push(`La descripción menciona «${familiasDeTexto(texto, flujos)[0].termino}».`);
    return { ruta: "PREGUNTA", fuente: "CATALOGO", conceptoId: f.concepto_id, claveSat: null, unidadVenta: null, pregunta: preguntaDeFamilia(ctx, f, texto), motivo: `Parece «${nombreFamilia(ctx, f.concepto_id)}». Falta un dato del empaque.`, porque };
  }
  if (delTexto.length > 1) {
    return { ruta: "PREGUNTA", fuente: "CATALOGO", conceptoId: null, claveSat: null, unidadVenta: null, pregunta: preguntaFamilias(ctx, delTexto, texto), motivo: "La descripción puede ser más de una cosa.", porque };
  }
  porque.push("La descripción no permite reconocer el artículo.");
  return { ruta: "PREGUNTA", fuente: "NINGUNA", conceptoId: null, claveSat: null, unidadVenta: null, pregunta: preguntaNombre(), motivo: "Falta saber qué es.", porque };
}

// ───────── Respuestas ─────────

/** Estado al que llega un artículo después de una respuesta. */
export type Avance = {
  estado: EstadoArticulo;
  conceptoId: string | null;
  claveSat: string | null;
  fuenteClave: FuenteClave | null;
  unidadVenta: string | null;
  pregunta: Pregunta | null;
  motivo: string;
  revision?: { tipo: "ARTICULO" | "RECLASIFICAR" | "CONCEPTO_NUEVO"; motivo: string };
  respuestas: Record<string, string>;
};

export type EstadoActual = {
  conceptoId: string | null;
  claveSat: string | null;
  fuenteClave: FuenteClave | null;
  unidadVenta: string | null;
  unidadCompra?: string | null;
  claveProveedor?: string | null;
  pregunta: Pregunta | null;
  respuestas: Record<string, string>;
  nombre: string;
};

/**
 * Siguiente paso de un artículo: qué falta (familia, tipo exacto, confirmación de etiqueta, unidad de
 * venta) o, si ya no falta nada, IDENTIFICADO. Una clave de respuesta distinta a la del proveedor
 * abre un expediente: dos fuentes que no coinciden no se resuelven solas.
 */
export function siguientePaso(ctx: Contexto, a: Omit<EstadoActual, "pregunta">): Avance {
  const flujos = ctx.flujos ?? FLUJOS;
  const base = { conceptoId: a.conceptoId, claveSat: a.claveSat, fuenteClave: a.fuenteClave, unidadVenta: a.unidadVenta, respuestas: a.respuestas };
  if (!a.conceptoId) {
    const f = familiasDeTexto(a.nombre, flujos).map((h) => h.familia.concepto_id);
    if (f.length === 1) return { ...base, estado: "PREGUNTA", pregunta: preguntaDeFamilia(ctx, familia(f[0], flujos)!, a.nombre), motivo: "Falta un dato del empaque." };
    if (f.length > 1) return { ...base, estado: "PREGUNTA", pregunta: preguntaFamilias(ctx, f, a.nombre), motivo: "Falta saber qué es." };
    if (a.respuestas.nombre) {
      // Ya dijo cómo se llama y el catálogo no lo reconoce: no se le vuelve a pedir el nombre, elige el tipo
      return { ...base, estado: "PREGUNTA", pregunta: preguntaTipoProducto(ctx, a.respuestas.nombre), motivo: "Falta saber qué tipo de producto es." };
    }
    return { ...base, estado: "PREGUNTA", pregunta: preguntaNombre(), motivo: "Falta saber qué es." };
  }
  if (!a.claveSat) {
    const f = familia(a.conceptoId, flujos);
    const perfil = ctx.indice.perfilDe(a.conceptoId);
    if (f) return { ...base, estado: "PREGUNTA", pregunta: preguntaDeFamilia(ctx, f, a.nombre), motivo: "Falta el tipo exacto." };
    if (perfil?.clave_sat) return siguientePaso(ctx, { ...a, claveSat: perfil.clave_sat, fuenteClave: "PERFIL" });
    return { ...base, estado: "REVISION", pregunta: null, motivo: "El catálogo no tiene una clave para esta familia: lo revisa Fissa.", revision: { tipo: "ARTICULO", motivo: "Familia sin clave ni preguntas en el catálogo." } };
  }
  const conf = CONFIRMACIONES[a.conceptoId];
  if (conf && !a.respuestas[`confirmacion:${a.conceptoId}`]) {
    return {
      ...base,
      estado: "PREGUNTA",
      pregunta: { tipo: "CONFIRMACION", conceptoId: a.conceptoId, texto: conf.texto, ayuda: conf.ayuda, opciones: [{ etiqueta: conf.si, valor: "si" }, { etiqueta: conf.no, valor: "no" }] },
      motivo: "Falta un dato de la etiqueta.",
    };
  }
  if (!a.unidadVenta) return { ...base, estado: "PREGUNTA", pregunta: preguntaUnidad(a.unidadCompra), motivo: "Falta cómo lo vendes." };
  if (a.claveProveedor && ctx.claveVigente(a.claveProveedor) && a.fuenteClave === "RESPUESTA" && a.claveProveedor !== a.claveSat && !esClase(a.claveProveedor)) {
    return {
      ...base,
      estado: "REVISION",
      pregunta: null,
      motivo: "Tu respuesta y la clave de tu proveedor no coinciden: Fissa lo revisa y te avisa. Mientras, puedes preparar borradores.",
      revision: { tipo: "ARTICULO", motivo: `El proveedor usó ${a.claveProveedor} y la respuesta lleva a ${a.claveSat}.` },
    };
  }
  return { ...base, estado: "IDENTIFICADO", pregunta: null, motivo: "Listo para facturar." };
}

export function responder(ctx: Contexto, a: EstadoActual, valor: string): Avance {
  const flujos = ctx.flujos ?? FLUJOS;
  const p = a.pregunta;
  const respuestas = { ...a.respuestas };
  if (!p) return siguientePaso(ctx, a);
  const salida = (estado: EstadoArticulo, motivo: string): Avance => ({ estado, conceptoId: a.conceptoId, claveSat: a.claveSat, fuenteClave: a.fuenteClave, unidadVenta: a.unidadVenta, pregunta: null, motivo, respuestas });

  if (valor === "uso-interno") return salida("USO_INTERNO", "Se usa en la consulta: no se vende aparte.");
  if (valor === "descartar") return salida("DESCARTADO", "No lo vendes.");

  if (p.tipo === "UNIDAD") {
    if (!(UNIDADES_PRODUCTO as readonly string[]).includes(valor)) throw new Error("Unidad no válida.");
    respuestas.unidad = valor;
    return siguientePaso(ctx, { ...a, unidadVenta: valor, respuestas });
  }
  if (p.tipo === "CONFIRMACION") {
    const conf = CONFIRMACIONES[p.conceptoId!];
    respuestas[`confirmacion:${p.conceptoId}`] = valor;
    if (valor !== "si") return { ...salida("REVISION", conf.motivoNo), revision: { tipo: "ARTICULO", motivo: conf.motivoNo } };
    return siguientePaso(ctx, { ...a, respuestas });
  }
  if (p.tipo === "FAMILIA" || p.tipo === "CONFLICTO") {
    if (valor === "otro") {
      const nombre = respuestas.nombre || a.nombre;
      respuestas.familia = "otro";
      return {
        ...salida("REVISION", "Fissa lo clasifica y te avisa. Mientras, puedes preparar borradores."),
        conceptoId: null,
        claveSat: null,
        revision: { tipo: "CONCEPTO_NUEVO", motivo: `«${nombre}» no está en el catálogo.` },
      };
    }
    if (valor === "ninguna") return { ...siguientePaso(ctx, { ...a, conceptoId: null, claveSat: null, nombre: "" }), respuestas };
    const id = valor.replace(/^familia:/, "");
    if (!ctx.indice.concepto(id)) throw new Error("Opción no válida.");
    respuestas.familia = id;
    // Si la clave del proveedor es de esa familia, se conserva como evidencia
    const deProveedor = a.claveProveedor && ctx.indice.familiasDeClave(a.claveProveedor).some((f) => f.conceptoId === id && f.uso !== "RECLASIFICAR") && !esClase(a.claveProveedor);
    return siguientePaso(ctx, { ...a, conceptoId: id, claveSat: deProveedor ? a.claveProveedor! : null, fuenteClave: deProveedor ? "XML_PROVEEDOR" : null, respuestas });
  }
  if (p.tipo === "RESPUESTA") {
    const f = familia(p.conceptoId!, flujos);
    if (valor === "ninguna") {
      respuestas[`respuesta:${p.conceptoId}`] = "ninguna";
      return { ...salida("REVISION", "No coincide con lo que conoce el catálogo: Fissa lo clasifica y te avisa."), conceptoId: p.conceptoId ?? null, revision: { tipo: "ARTICULO", motivo: `Ninguna respuesta de «${f?.nombre}» describe el artículo.` } };
    }
    if (valor.startsWith("otra:")) {
      // «Es un medicamento»: la familia cambia y se hace la pregunta de la nueva familia
      respuestas[`respuesta:${p.conceptoId}`] = valor;
      if (/medicamento/i.test(valor)) {
        respuestas.familia = "C007";
        return siguientePaso(ctx, { ...a, conceptoId: "C007", claveSat: null, fuenteClave: null, respuestas });
      }
      return { ...salida("REVISION", "Fissa lo clasifica y te avisa."), revision: { tipo: "ARTICULO", motivo: valor.slice(5) } };
    }
    const opcion = f?.respuestas.find((r) => r.clave_candidata === valor);
    if (!opcion) throw new Error("Opción no válida.");
    respuestas[`respuesta:${p.conceptoId}`] = opcion.nombre;
    // La clave candidata puede pertenecer a otra familia del catálogo (micas solas, órtesis de pie…)
    const familias = ctx.indice.familiasDeClave(valor);
    const enFamilia = familias.find((x) => x.conceptoId === p.conceptoId);
    if (familias.some((x) => x.uso === "RECLASIFICAR") || (!enFamilia && !familias.length)) {
      const destino = familias.find((x) => x.uso !== "RECLASIFICAR");
      if (destino) return siguientePaso(ctx, { ...a, conceptoId: destino.conceptoId, claveSat: valor, fuenteClave: "RESPUESTA", respuestas });
      return {
        ...salida("REVISION", `«${opcion.nombre}» cambia el concepto: Fissa lo clasifica y te avisa.`),
        conceptoId: p.conceptoId ?? null,
        claveSat: valor,
        revision: { tipo: "RECLASIFICAR", motivo: `«${opcion.nombre}» (${valor}) no es «${f?.nombre}».` },
      };
    }
    const conceptoId = enFamilia ? p.conceptoId! : familias[0].conceptoId;
    return siguientePaso(ctx, { ...a, conceptoId, claveSat: valor, fuenteClave: "RESPUESTA", respuestas });
  }
  if (p.tipo === "NOMBRE") {
    // El nombre nuevo se procesa como una entrada nueva
    respuestas.nombre = valor;
    return siguientePaso(ctx, { ...a, nombre: valor, conceptoId: null, claveSat: null, respuestas });
  }
  throw new Error("Pregunta desconocida.");
}

/** El lote se confirma como reventa sin transformación: la clave del proveedor queda como clave final. */
export function confirmarReventa(ctx: Contexto, a: Omit<EstadoActual, "pregunta">): Avance {
  return siguientePaso(ctx, { ...a, fuenteClave: "XML_PROVEEDOR", respuestas: { ...a.respuestas, reventa: "sin-transformar" } });
}
