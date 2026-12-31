# Catálogo fiscal automatizado

El profesional nunca busca una clave del SAT, nunca decide un impuesto y nunca vuelve a capturar un
producto ya resuelto. Fissa propone sus servicios por profesión, reconoce sus productos desde sus
facturas de compra (o el empaque), hace solo las preguntas que el empaque contesta y manda a revisión
lo que no puede decidir solo. Cada excepción tiene una ruta para resolverse.

## Cómo está armado

| Pieza | Dónde | Qué hace |
| --- | --- | --- |
| Ediciones del catálogo maestro | `EdicionCatalogo` + tablas `Cat*` · `src/lib/catalogo/base.ts` | Cada edición se importa sin publicar, con IDs estables y huella de contenido. Solo administración publica, con fecha de vigencia y quién aprueba. Nunca se borra nada. |
| Índice en memoria | `src/lib/catalogo/indice.ts` | Concepto, perfil, opciones, plantilla por profesión y familias por clave del SAT. |
| Decisión por renglón | `src/lib/catalogo/decision.ts` | Con el concepto de la cuenta, su artículo (si es producto), las respuestas de una vez y las resoluciones documentadas decide clave, unidad e IVA base, o bloquea con motivo y faltantes. Un control desconocido bloquea. Una tasa nula nunca se vuelve 0. |
| Motor de la factura | `src/lib/fiscal/motor.ts` | Aplica consultorio (R019), pago, uso, retenciones y avisos. Los avisos de deducibilidad van aparte de los errores de emisión. |
| Catálogo de la cuenta | `ConceptoPersonal` · `src/lib/catalogo/cuenta.ts` | Servicios de la plantilla (sin precio, nunca $0), alias, favoritos, desactivar, variantes y respuestas de una sola vez. |
| Artículos | `Articulo`, `ArticuloProveedor` · `src/lib/compras/` | El artículo concreto (GTIN, proveedor+SKU, presentación, unidad de venta, clave final, evidencia, versión y estado) separado de su familia del catálogo. |
| Compras | `CompraXml`, `RenglonCompra` | Se guarda la huella del XML, no el archivo. Una compra se cuenta una sola vez por cuenta+UUID+índice. |
| Expedientes | `SolicitudRevision`, `ResolucionFiscal`, `BitacoraCatalogo` | Motivo, evidencia, fuentes y responsable. Al cerrarse se avisa al profesional y la decisión se reutiliza. |
| Copia en la factura | `ConceptoFactura` (`conceptoRef`, `edicion`, `perfilId`, `control`, `reglas`, `decision`) | Lo timbrado conserva con qué edición y por qué se decidió. Los borradores se vuelven a decidir antes de timbrar. |

## Productos: de la compra a la factura

1. **Traer de mis compras** (`/app/productos`). Se suben hasta 30 XML. El lector (`src/lib/compras/xml-seguro.ts`)
   rechaza DTD y entidades, reconoce el espacio de nombres del CFDI 4.0 con cualquier prefijo y exige
   versión 4.0, tipo I, timbre, sello íntegro y que el receptor sea el RFC de la cuenta.
2. **Verificación**. Con `VERIFICACION_CFDI="simulador"` (solo desarrollo) la compra cuenta como vigente.
   Sin servicio conectado, la compra solo sirve para **borradores** hasta que el profesional confirma con el empaque.
3. **Identificación** (`src/lib/compras/identificar.ts`), en este orden:
   1. un artículo ya validado de la cuenta (por proveedor+SKU+unidad o por código de barras);
   2. código de barras (GTIN) con dígito verificador; `NoIdentificacion` nunca se toma como GTIN;
   3. proveedor + SKU + presentación;
   4. la clave del XML del proveedor (la genérica 01010101 no es evidencia);
   5. sugerencias del catálogo por la descripción (`Flujos_Fissa.json`).

   La unidad de compra se guarda aparte de la de venta, y el IVA nunca se hereda de la compra.
4. **Lote**: los artículos de la misma familia se confirman juntos: «¿Los vendes tal como los compras?».
   Cada renglón puede cambiarse a: uso en consulta, cambio de presentación, transformación o no lo vendo.
   El costo nunca se usa como precio: se sugiere el precio de venta anterior.
5. **Preguntas** concretas del empaque: familia, presentación, principio activo, registro sanitario,
   unidad de venta, o el nombre si la descripción no dice nada. Ninguna pregunta muestra claves del SAT.
6. **Revisión**: si la respuesta contradice la clave del proveedor, si es una parte (micas, montura) o si
   el catálogo no lo conoce, se abre un expediente. El resto de la factura se puede preparar.
7. **Reutilización**: la siguiente compra del mismo artículo no pregunta nada.

Escanear: un lector de códigos USB o Bluetooth funciona como teclado en el mismo campo. La cámara usa el
`BarcodeDetector` del navegador cuando existe. «Fotografiar la etiqueta» solo muestra la foto en la pantalla
para copiar el nombre: no se sube ni se guarda. No hay OCR ni consulta a GS1.

## Servicios

Al darse de alta se agregan los servicios de la plantilla de su profesión, sin precio. Cada servicio con
control pide una respuesta **una sola vez**, en palabras, y la respuesta decide al momento: desde la edición
2026.12-v3 ningún servicio abre un expediente. Por ejemplo, «¿La medición va dentro de la consulta?» (C013),
«¿Tú das la consulta y tú mismo la facturas?» (C024–C032) o el estudio y qué se cobra (C040).

- La atención ordinaria de podología y optometría (C002–C005, C034) ya no pregunta: si la ofrece, va al 16%.
  La exención (LIVA art. 15, fr. XIV) es solo para actos que piden título de médico, y la decide el título y la
  cédula del alta, nunca una respuesta del cuestionario.
- La consulta en línea (C014) va al 16% sin preguntar (LIVA art. 16: el servicio se presta desde México).
- Las respuestas que dicen que no se cobra aparte («va dentro de la consulta», «la factura otra persona o una
  clínica») quitan el servicio de la lista («No lo ofreces»): así no se cobra dos veces. «Me equivoqué» lo regresa.
- Estudios de imagen (C040): la toma técnica va al 16% (85121807/85121808); el diagnóstico de un médico con título
  y cédula va exento (R012); sin título, se pide completarlo en el perfil.
- Un servicio que no está en la lista entra al momento como C056 «Otro servicio de salud» (16%) con el nombre que
  le dé el profesional; solo elige qué clave lo describe mejor (acupuntura, quiropráctica, homeopatía…).

## Rutas de resolución

| Excepción | Qué ve el profesional | Cómo se cierra |
| --- | --- | --- |
| Falta una respuesta de servicio | La pregunta, en el catálogo, en el alta y en el mismo renglón de Facturar | Contestándola una vez |
| Falta título o cédula para exentar | Enlace a su perfil | Registrándolos |
| Producto sin identificar | La pregunta del empaque en Productos o en el renglón | Contestándola |
| Compra sin verificar | «Solo borradores» | «Lo confirmo con el empaque» |
| Producto que ninguna familia describe («Otra cosa», «Ninguna de estas», partes sueltas) | «¿Cómo lo llama el catálogo del SAT?»: sugerencias y buscador | Eligiendo la clave; `conceptoDeClave` decide el concepto y el IVA por la ley |
| Respuesta que contradice la clave del proveedor | Las dos claves para elegir | Eligiendo la que describe lo que vende |
| Dato de la etiqueta que no sostiene el 0% (sin registro sanitario, comida preparada) | Nada más que preguntar | Pasa a C043 (tasa general) con la misma clave |
| Servicio que da otra persona o cobra una clínica | «No lo ofreces» | Lo factura quien lo da; «Me equivoqué» lo regresa |
| Medición (C013) o limpieza (C033) incluida en la consulta | «No lo ofreces»: ya está en el precio | Se quita sola de la lista |
| Medición o estudio cobrado aparte | Listo al 16% | Nada: ya no abre expediente |
| Diagnóstico de imagen sin título de médico | Enlace a su perfil | Registrando título y cédula |
| Servicio que no está en el catálogo | «¿Cobras un servicio que no está en la lista?» | Entra como C056 al 16%; elige qué lo describe |
| Expediente de una versión anterior | «Tus solicitudes a Fissa» | Admin: respuesta o resolución documentada (sigue funcionando) |
| Precio vacío o cero | «Pon el precio» / «no puede ser cero» | Capturándolo |

## Actualizar el catálogo cuando cambie el Excel

```bash
npm run catalogo:validar -- Fissa_catalogo_v2.xlsx
```

```bash
npm run catalogo -- excel Fissa_catalogo_v2.xlsx --salida data/catalogo-fiscal/Fissa_catalogo_v2.json --edicion 2027.01-v2 --revision 2027-01-15
```

```bash
npm run catalogo -- diferencias data/catalogo-fiscal/Fissa_catalogo_v2.json
```

```bash
npm run catalogo:importar -- data/catalogo-fiscal/Fissa_catalogo_v2.json
```

```bash
npm run catalogo -- publicar 2027.01-v2 --vigente-desde 2027-02-01 --aprobador "Nombre del responsable fiscal"
```

Qué hace cada paso:

1. `validar` no escribe nada. Reporta cada error como hoja/ID/campo: claves huérfanas, duplicados, combinaciones inválidas o claves que no existen en el catálogo del SAT.
2. `excel` genera el JSON desde el Excel.
3. `diferencias` muestra qué cambia contra la edición vigente.
4. `importar` carga la edición en una transacción. Es idempotente: si ya está con el mismo contenido, no escribe nada. Si el contenido es otro, pide una edición nueva.
5. `publicar` la pone a regir. También se puede hacer en `/admin/catalogo`, donde se suben JSON o Excel, se ven las diferencias, se publica y se retira.

Las facturas ya timbradas conservan su copia de la decisión. Los borradores se vuelven a decidir con la
edición vigente al timbrar.

## Cobertura de las 19 reglas

La tabla vive en `src/lib/fiscal/cobertura.ts` (se ve en `/admin/reglas`) y la prueba `tests/cuenta-db.test.ts`
comprueba que cada regla del catálogo tiene su fila y que las aplicadas aparecen en el código indicado.

| Regla | Tema | Estado | Dónde |
| --- | --- | --- | --- |
| R002 | Uso D01 y deducción | Aplicada | motor: uso compatible; aviso de cédula para psicología y nutrición |
| R003 | Efectivo | Aplicada | motor: PUE 01 y aviso de deducibilidad |
| R004 | Transferencia, tarjeta o pendiente | Aplicada | motor: PUE con forma real o PPD 99 + complemento |
| R005 | Receptor RESICO | Aplicada | motor: bloqueo de D01/D02 y aviso |
| R006 | Retención 612 a empresa | Aplicada | motor: ISR 10% y 2/3 del IVA |
| R007 | Retención RESICO | Aplicada | motor: ISR 1.25% |
| R008 | Factura mixta | Aplicada | motor y decisión: renglones separados; insumos dentro del servicio |
| R009 | Unidad de servicio | Aplicada | motor: E48 o bloqueo |
| R010 | Unidad de producto | Aplicada | motor: H87, PR, XBX, XPK, KGM, XTU o bloqueo |
| R011 | Factura global | Aplicada | motor y bloque 7 |
| R012 | Acto médico exento | Aplicada | decisión: título, cédula y prestador |
| R013 | Exento contra tasa 0 en el XML | Aplicada | decisión y `src/lib/facturacion/cfdi.ts` |
| R014 | Retención médica | Aplicada | motor: ISR sin IVA retenido |
| R015 | Médico que vende medicina | Solo aviso | motor: renglones separados; el acreditamiento es contable |
| R016 | Clínica S.A. de C.V. | Fuera del alcance | Fissa da de alta personas físicas |
| R017 | Discapacidad D02 | Solo aviso | motor: aviso de la constancia |
| R018 | Lentes graduados | Aplicada | motor: aviso de descripción y tope (C035, C036) |
| R019 | Estímulo fronterizo 2026 | Aplicada | motor e `iva.ts`: franja, aviso, folio de acuse, vigencia y clave con estímulo |
| R020 | Cancelación | Aplicada | `src/lib/fiscal/cancelacion.ts` (bloque 7) |

## Qué funciona sin servicios externos y qué depende de ellos

| Funciona hoy, en tu computadora | Depende de un servicio externo (no conectado) |
| --- | --- |
| Lectura segura de XML, agrupación, lotes, preguntas, expedientes y reutilización | Verificar el estado de un CFDI de compra ante el SAT: sin él, las compras solo sirven para borradores (el simulador es solo para desarrollo) |
| Validación del dígito verificador del GTIN y vínculo código ↔ artículo | Consultar el producto de un GTIN en Verified by GS1 (requiere membresía de GS1 México): no se usa |
| Lector de códigos como teclado | Cámara: depende de que el navegador tenga `BarcodeDetector` (Chrome/Edge en Android y escritorio; Safari no) |
| Foto de la etiqueta solo en pantalla | OCR: no hay; el profesional escribe el nombre |
| Timbrado con el simulador | Timbrado real con FacturAPI: desactivado durante el desarrollo |
