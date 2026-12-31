// Identificación de artículos: de una línea de compra, un código de barras o un nombre, a una propuesta
// con su ruta de resolución. Orden de coincidencia (Claude_Fissa.txt §4):
//   1. artículo y presentación ya resueltos en esta cuenta (por proveedor + SKU, o por código de barras)
//   2. GTIN vinculado a la presentación
//   3. proveedor + SKU + presentación aún sin resolver (se agrupa con el mismo artículo)
//   4. evidencia del XML (clave del proveedor: válida para reventa sin transformación)
//   5. sugerencias del catálogo (términos de Flujos_Fissa.json)
// Ninguna similitud habilita el timbrado: lo que no sale de 1–4 termina en una pregunta concreta, y si
// ninguna familia lo describe, el profesional elige su clave en el catálogo del SAT (nunca en un expediente).
// Resolver la clave no resuelve el IVA: eso lo hace el motor al facturar, con las reglas del catálogo; la
// clave solo elige el concepto (conceptoDeClave) según lo que dice la ley para ese tipo de bien.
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
  /** Claves del SAT parecidas a un texto (ordenadas); `ambito` limita a un segmento, p. ej. «51». */
  sugerirClaves?(texto: string, ambito?: string): { clave: string; descripcion: string; completa?: boolean; fuerte?: boolean }[];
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
  tipo: "FAMILIA" | "RESPUESTA" | "CONFIRMACION" | "UNIDAD" | "NOMBRE" | "CONFLICTO" | "REVENTA" | "BUSCAR";
  conceptoId?: string;
  texto: string;
  ayuda?: string; // qué revisar en el empaque
  opciones: Opcion[];
  sugerida?: string; // valor preseleccionado cuando la descripción lo dice textual
  ambito?: string; // BUSCAR: segmento del SAT al que se limita la búsqueda («51» = medicamentos)
  consulta?: string; // BUSCAR: el texto con el que se hicieron las sugerencias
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

/** Producto sin tasa 0% en el art. 2-A de la LIVA: va a la tasa general (16%) con la clave que elija el profesional. */
export const CONCEPTO_GENERAL = "C043";
const MEDICINA = "C007";
const SUPLEMENTO = "C015";
const ALIMENTO = "C016";
const BEBIDA = "C054";
/** Familias cuya clave se busca en un segmento del catálogo del SAT en lugar de una lista fija. */
const AMBITOS: Record<string, string> = { [MEDICINA]: "51" };
/** Clases de medicamentos veterinarios: no son medicina de patente para personas. */
const VETERINARIOS = ["511025", "511026", "511427", "512119"];
/** Café y té sin preparar (grano, molido, soluble, hoja o bolsitas): son alimento, no bebida. */
const CAFE_TE_SIN_PREPARAR = new Set(["50201700", "50201706", "50201707", "50201709", "50201710", "50201711", "50201713", "50201714", "50201715"]);

/**
 * Confirmaciones de etiqueta que algunas familias necesitan además de la clave. Si la respuesta es «no»,
 * el artículo pasa a la tasa general (16%): nunca se aplica una tasa 0% sin el dato que la sostiene.
 * `porRespuesta`: elegir la respuesta de la familia ya es la confirmación (no se pregunta dos veces).
 */
export const CONFIRMACIONES: Record<string, { texto: string; ayuda: string; si: string; no: string; motivoNo: string; porRespuesta?: boolean }> = {
  C007: {
    texto: "¿El empaque trae número de registro sanitario (por ejemplo «Reg. No. … SSA»)?",
    ayuda: "Suele estar en un costado de la caja, cerca del lote y la caducidad.",
    si: "Sí lo trae",
    no: "No lo trae",
    motivoNo: "Sin registro sanitario no se trata como medicina de patente: va a la tasa general (16%).",
  },
  C016: {
    texto: "¿Es un alimento de despensa (fresco o empacado) y no comida preparada para comerse ya?",
    ayuda: "Fruta, verdura, semillas, cereales, lácteos o barras empacadas van al 0%. Platillos, ensaladas o sándwiches que preparas, aunque sean para llevar, van al 16%.",
    si: "Sí, es de despensa",
    no: "Es comida preparada",
    motivoNo: "La comida preparada para consumirse ya va a la tasa general (16%).",
  },
  C035: {
    texto: "¿Los lentes llevan graduación con receta?",
    ayuda: "Lentes de sol o de lectura sin receta son otro producto.",
    si: "Sí, graduados",
    no: "No llevan graduación",
    motivoNo: "Sin graduación no son lentes graduados: van como producto con tasa general (16%).",
  },
  C053: {
    texto: "¿Es toalla sanitaria, tampón o copa para la gestión menstrual?",
    ayuda: "Solo esos tres van al 0%. Pantiprotectores, jabón íntimo o toallitas van al 16%.",
    si: "Sí, es uno de esos",
    no: "Es otro producto íntimo",
    motivoNo: "Solo toallas sanitarias, tampones y copas menstruales van al 0%: este va a la tasa general (16%).",
    porRespuesta: true,
  },
};

function nombreFamilia(ctx: Contexto, conceptoId: string): string {
  return ctx.indice.concepto(conceptoId)?.nombre ?? conceptoId;
}

/** Clave a nivel clase (termina en 00): la familia tiene claves más específicas que elegir. */
function esClase(clave: string): boolean {
  return clave.endsWith("00");
}

/**
 * Concepto del catálogo para una clave del SAT elegida por el profesional o recibida de un proveedor.
 * Primero, la familia que el catálogo liga a esa clave. Si no hay, lo que dice la ley para ese tipo de
 * bien (LIVA art. 2-A): medicamentos (segmento 51) al 0% con registro sanitario, alimentos (segmento 50)
 * al 0% si no son comida preparada, bebidas distintas de la leche al 16% y todo lo demás a la tasa
 * general (art. 1). Nunca abre un expediente.
 */
export function conceptoDeClave(ctx: Contexto, clave: string): { conceptoId: string; porque: string } {
  const ligadas = ctx.indice.familiasDeClave(clave).filter((f) => f.uso !== "RECLASIFICAR");
  const propia = ligadas.find((f) => f.uso !== "CLASE") ?? ligadas[0];
  if (propia) return { conceptoId: propia.conceptoId, porque: `La clave ${clave} es de «${nombreFamilia(ctx, propia.conceptoId)}».` };
  const general = (porque: string) => ({ conceptoId: CONCEPTO_GENERAL, porque });
  if (clave.startsWith("51")) {
    if (clave.startsWith("511919")) return { conceptoId: SUPLEMENTO, porque: "La clave es de suplementos alimenticios: van al 16%." };
    if (VETERINARIOS.some((v) => clave.startsWith(v))) return general("Es un medicamento veterinario: va a la tasa general (16%).");
    return { conceptoId: MEDICINA, porque: "La clave es de medicamentos (segmento 51 del SAT)." };
  }
  if (clave.startsWith("50")) {
    if (clave.startsWith("502022") || clave.startsWith("5021") || clave === "50161815") return general("Bebidas alcohólicas, tabaco y chicles van a la tasa general (16%).");
    if (clave.startsWith("5020") && !CAFE_TE_SIN_PREPARAR.has(clave) && clave !== "50202302") return { conceptoId: BEBIDA, porque: "Las bebidas distintas de la leche van al 16%." };
    return { conceptoId: ALIMENTO, porque: "La clave es de alimentos (segmento 50 del SAT)." };
  }
  return general("El art. 2-A de la LIVA no da tasa 0% a este bien: va a la tasa general (16%).");
}

/** El nombre coincide con un principio activo del catálogo del SAT (p. ej. «Sertralina 50 mg»). */
function pareceMedicina(ctx: Contexto, texto: string): boolean {
  const s = ctx.sugerirClaves?.(texto, "51")[0];
  return Boolean(s?.fuerte && !s.clave.startsWith("511919") && !VETERINARIOS.some((v) => s.clave.startsWith(v)));
}

/**
 * Elegir la clave en el catálogo del SAT: sugerencias a partir del nombre y una búsqueda libre en la
 * pantalla. Es la salida cuando ninguna familia describe el artículo (en lugar de un expediente).
 */
export function preguntaBuscar(
  ctx: Contexto,
  texto: string,
  o: { ambito?: string; conceptoId?: string; respaldo?: { nombre: string; clave_candidata: string | null }[]; texto?: string; ayuda?: string } = {},
): Pregunta {
  const sugerencias = texto.trim() ? (ctx.sugerirClaves?.(texto, o.ambito) ?? []).slice(0, 6) : [];
  const opciones: Opcion[] = sugerencias.map((s) => ({ etiqueta: s.descripcion, valor: `clave:${s.clave}`, clave: s.clave }));
  if (!opciones.length && o.respaldo) {
    for (const r of o.respaldo) if (r.clave_candidata) opciones.push({ etiqueta: r.nombre, valor: `clave:${r.clave_candidata}`, clave: r.clave_candidata });
  }
  const medicina = o.ambito === "51";
  const primera = sugerencias[0];
  return {
    tipo: "BUSCAR",
    conceptoId: o.conceptoId,
    ambito: o.ambito,
    consulta: texto.trim().slice(0, 120),
    texto: o.texto ?? (medicina ? "¿Cuál es el principio activo?" : "¿Cómo lo llama el catálogo del SAT?"),
    ayuda:
      o.ayuda ??
      (medicina
        ? "Busca la sustancia que dice el empaque (por ejemplo «mupirocina» o «ibuprofeno») y elige la que coincide."
        : "Elige la descripción que corresponde a lo que vendes, o búscala con otras palabras. Fissa aplica el IVA que marca la ley para esa clave."),
    opciones: [
      ...opciones,
      ...(medicina ? [{ etiqueta: "No es un medicamento", valor: "buscar-todo" }] : []),
      { etiqueta: "Solo lo uso en consulta", valor: "uso-interno" },
      { etiqueta: "Ignorarlo: no es para vender", valor: "descartar" },
    ],
    sugerida: primera?.completa && primera.fuerte ? `clave:${primera.clave}` : undefined, // la descripción lo dice textual
  };
}

export function preguntaDeFamilia(ctx: Contexto, f: Familia, texto?: string): Pregunta {
  const ambito = AMBITOS[f.concepto_id];
  if (ambito) return preguntaBuscar(ctx, texto ?? "", { ambito, conceptoId: f.concepto_id, respaldo: f.respuestas });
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
 * el tipo de producto más parecido. «Otra cosa» lleva a buscarlo en el catálogo del SAT.
 */
export function preguntaTipoProducto(ctx: Contexto, nombre: string): Pregunta {
  const flujos = ctx.flujos ?? FLUJOS;
  const familias = [...flujos.familias].sort((a, b) =>
    a.concepto_id === MEDICINA ? -1 : b.concepto_id === MEDICINA ? 1 : nombreFamilia(ctx, a.concepto_id).localeCompare(nombreFamilia(ctx, b.concepto_id), "es"),
  );
  return {
    tipo: "FAMILIA",
    texto: `¿Qué tipo de producto es «${nombre}»?`,
    ayuda: "Elige el más parecido. Si no está en la lista, búscalo por su nombre en el catálogo del SAT.",
    opciones: [
      ...familias.map((f) => ({ etiqueta: nombreFamilia(ctx, f.concepto_id), valor: `familia:${f.concepto_id}`, conceptoId: f.concepto_id })),
      { etiqueta: "Otra cosa: buscarlo en el catálogo del SAT", valor: "otro" },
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
        // Una parte suelta (micas o montura solas…) no es la familia completa: va con su propia clave
        const destino = conceptoDeClave(ctx, clave);
        porque.push(`«${desc}» es una parte de «${nombreFamilia(ctx, reclasificar.conceptoId)}», no el producto completo. ${destino.porque}`);
        return { ruta: "CONFIRMAR_REVENTA", fuente: "XML", conceptoId: destino.conceptoId, claveSat: clave, unidadVenta: unidadDirecta(e.unidadCompra), motivo: `Va como «${nombreFamilia(ctx, destino.conceptoId)}». Falta que confirmes que lo vendes tal como lo compras.`, porque };
      }
      let ids = familias.map((f) => f.conceptoId);
      if (!ids.length) {
        ids = ctx.indice.familiasDeClase(clave);
        if (ids.length) porque.push(`La clave es de la misma clase que «${ids.map((i) => nombreFamilia(ctx, i)).join("», «")}».`);
      }
      if (!ids.length) {
        // Sin familia ligada: la ley por tipo de bien (medicamentos, alimentos, bebidas) da el concepto
        const destino = conceptoDeClave(ctx, clave);
        if (destino.conceptoId !== CONCEPTO_GENERAL) {
          ids = [destino.conceptoId];
          porque.push(destino.porque);
        }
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
      if (!delTexto.length) {
        // Ninguna familia del catálogo: decide la ley para ese tipo de bien, con la clave del proveedor
        const destino = conceptoDeClave(ctx, clave);
        porque.push(destino.porque, "Si lo revendes sin transformarlo, el SAT permite usar la clave con la que te lo vendieron.");
        return { ruta: "CONFIRMAR_REVENTA", fuente: "XML", conceptoId: destino.conceptoId, claveSat: clave, unidadVenta: unidadDirecta(e.unidadCompra), motivo: `Va como «${nombreFamilia(ctx, destino.conceptoId)}». Falta que confirmes que lo vendes tal como lo compras.`, porque };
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
  if (pareceMedicina(ctx, texto)) {
    const f = familia(MEDICINA, flujos)!;
    porque.push("El nombre coincide con un principio activo del catálogo del SAT.");
    return { ruta: "PREGUNTA", fuente: "CATALOGO", conceptoId: MEDICINA, claveSat: null, unidadVenta: null, pregunta: preguntaDeFamilia(ctx, f, texto), motivo: `Parece «${nombreFamilia(ctx, MEDICINA)}». Falta el principio activo.`, porque };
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
 * venta) o, si ya no falta nada, IDENTIFICADO. Si la clave de la respuesta y la del proveedor no
 * coinciden, el profesional elige cuál describe lo que vende: dos fuentes distintas no se resuelven solas.
 */
export function siguientePaso(ctx: Contexto, a: Omit<EstadoActual, "pregunta">): Avance {
  const flujos = ctx.flujos ?? FLUJOS;
  const base = { conceptoId: a.conceptoId, claveSat: a.claveSat, fuenteClave: a.fuenteClave, unidadVenta: a.unidadVenta, respuestas: a.respuestas };
  if (!a.conceptoId) {
    const f = familiasDeTexto(a.nombre, flujos).map((h) => h.familia.concepto_id);
    if (f.length === 1) return { ...base, estado: "PREGUNTA", pregunta: preguntaDeFamilia(ctx, familia(f[0], flujos)!, a.nombre), motivo: "Falta un dato del empaque." };
    if (f.length > 1) return { ...base, estado: "PREGUNTA", pregunta: preguntaFamilias(ctx, f, a.nombre), motivo: "Falta saber qué es." };
    if (a.nombre && pareceMedicina(ctx, a.nombre)) {
      return { ...base, conceptoId: MEDICINA, estado: "PREGUNTA", pregunta: preguntaDeFamilia(ctx, familia(MEDICINA, flujos)!, a.nombre), motivo: "Falta el principio activo." };
    }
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
    return { ...base, estado: "PREGUNTA", pregunta: preguntaBuscar(ctx, a.nombre, { conceptoId: a.conceptoId }), motivo: "Falta la clave del SAT." };
  }
  const conf = CONFIRMACIONES[a.conceptoId];
  if (conf && !a.respuestas[`confirmacion:${a.conceptoId}`] && !(conf.porRespuesta && a.respuestas[`respuesta:${a.conceptoId}`])) {
    return {
      ...base,
      estado: "PREGUNTA",
      pregunta: { tipo: "CONFIRMACION", conceptoId: a.conceptoId, texto: conf.texto, ayuda: conf.ayuda, opciones: [{ etiqueta: conf.si, valor: "si" }, { etiqueta: conf.no, valor: "no" }] },
      motivo: "Falta un dato de la etiqueta.",
    };
  }
  if (!a.unidadVenta) return { ...base, estado: "PREGUNTA", pregunta: preguntaUnidad(a.unidadCompra), motivo: "Falta cómo lo vendes." };
  if (a.claveProveedor && ctx.claveVigente(a.claveProveedor) && a.fuenteClave === "RESPUESTA" && a.claveProveedor !== a.claveSat && !esClase(a.claveProveedor) && a.respuestas.clave !== a.claveSat) {
    const opcion = (clave: string, quien: string): Opcion => ({ etiqueta: `${ctx.descripcionClave(clave) ?? clave} (${quien})`, valor: `clave:${clave}`, clave });
    return {
      ...base,
      estado: "PREGUNTA",
      pregunta: {
        tipo: "BUSCAR",
        texto: "Tu respuesta y la clave de tu proveedor no dicen lo mismo. ¿Cuál describe lo que vendes?",
        ayuda: "Elige la que corresponde al producto tal como se lo entregas a tu paciente.",
        consulta: a.nombre,
        opciones: [opcion(a.claveSat, "tu respuesta"), opcion(a.claveProveedor, "tu proveedor"), { etiqueta: "Solo lo uso en consulta", valor: "uso-interno" }],
      },
      motivo: "Falta elegir la clave.",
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
    if (valor !== "si") {
      // Sin el dato que sostiene la tasa 0%, el producto va a la tasa general con la misma clave
      const av = siguientePaso(ctx, { ...a, conceptoId: CONCEPTO_GENERAL, respuestas });
      return { ...av, motivo: av.estado === "IDENTIFICADO" ? `${conf.motivoNo} Listo para facturar.` : av.motivo };
    }
    return siguientePaso(ctx, { ...a, respuestas });
  }
  if (p.tipo === "BUSCAR") {
    if (valor === "buscar-todo") return { ...salida("PREGUNTA", "Falta la clave del SAT."), conceptoId: null, claveSat: null, pregunta: preguntaBuscar(ctx, p.consulta ?? a.nombre) };
    const m = /^clave:(\d{8})$/.exec(valor);
    if (!m) throw new Error("Elige una opción de la lista.");
    const clave = m[1];
    if (!ctx.claveVigente(clave) || esServicio(clave, null)) throw new Error("Esa clave no es de un producto del catálogo del SAT vigente.");
    if (p.ambito && !clave.startsWith(p.ambito)) throw new Error("Opción no válida.");
    respuestas.clave = clave;
    const { conceptoId } = conceptoDeClave(ctx, clave);
    return siguientePaso(ctx, { ...a, conceptoId, claveSat: clave, fuenteClave: "RESPUESTA", respuestas });
  }
  if (p.tipo === "FAMILIA" || p.tipo === "CONFLICTO") {
    if (valor === "otro" || valor === "ninguna") {
      // Ninguna familia lo describe: se elige su clave en el catálogo del SAT
      respuestas.familia = "otro";
      return { ...salida("PREGUNTA", "Falta la clave del SAT."), conceptoId: null, claveSat: null, pregunta: preguntaBuscar(ctx, respuestas.nombre || a.nombre) };
    }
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
      return { ...salida("PREGUNTA", "Falta la clave del SAT."), conceptoId: null, claveSat: null, pregunta: preguntaBuscar(ctx, respuestas.nombre || a.nombre) };
    }
    if (valor.startsWith("otra:")) {
      // «Es un medicamento»: la familia cambia y se hace la pregunta de la nueva familia
      respuestas[`respuesta:${p.conceptoId}`] = valor;
      if (/medicamento/i.test(valor)) {
        respuestas.familia = MEDICINA;
        return siguientePaso(ctx, { ...a, conceptoId: MEDICINA, claveSat: null, fuenteClave: null, respuestas });
      }
      return { ...salida("PREGUNTA", "Falta la clave del SAT."), conceptoId: null, claveSat: null, pregunta: preguntaBuscar(ctx, respuestas.nombre || a.nombre) };
    }
    const opcion = f?.respuestas.find((r) => r.clave_candidata === valor);
    if (!opcion) throw new Error("Opción no válida.");
    respuestas[`respuesta:${p.conceptoId}`] = opcion.nombre;
    // La clave candidata puede pertenecer a otra familia del catálogo (micas solas, órtesis de pie…)
    const familias = ctx.indice.familiasDeClave(valor);
    const enFamilia = familias.find((x) => x.conceptoId === p.conceptoId);
    if (familias.some((x) => x.uso === "RECLASIFICAR") || (!enFamilia && !familias.length)) {
      // La respuesta es de otra familia o de ninguna (micas solas, procesador de implante…): decide su clave
      const { conceptoId } = conceptoDeClave(ctx, valor);
      return siguientePaso(ctx, { ...a, conceptoId, claveSat: valor, fuenteClave: "RESPUESTA", respuestas });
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
