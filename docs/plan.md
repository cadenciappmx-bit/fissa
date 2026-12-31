# Plan de construcción

Once bloques, en orden; cada uno se termina antes de abrir el siguiente. Todo corre en local hasta el bloque 11.

| # | Bloque | Estado |
| --- | --- | --- |
| 1 | Base: Next.js, base de datos, marca, usuarios y roles | Hecho |
| 2 | Catálogo maestro: importar las dos pestañas de la hoja (sustituido por el catálogo por ediciones, ver abajo) | Hecho |
| 3 | Alta: tres pasos, consultorios por código postal, zona fronteriza | Hecho |
| 4 | Pacientes y link con vencimiento, lectura de la constancia | Hecho |
| 5 | Facturar: motor de reglas con simulador de timbrado | Hecho |
| 6 | Entregar: PDF y XML de prueba, Mailpit, WhatsApp, descargas | Hecho |
| 7 | Factura global, pagos pendientes con complemento, cancelaciones | Hecho |
| 8 | Resumen del mes y deducibles del paciente | Hecho |
| 9 | Ayuda, usuario de recepción, panel de administración, suscripciones | Hecho |
| 10 | Pruebas: un caso por concepto y regla, más errores | Hecho |
| 11 | FacturAPI: modo de pruebas y luego producción | Hecho en modo de prueba, con una organización por profesional; producción espera la llave de usuario y la primera factura real |

## Bloques 1 y 2: lo que quedó

- Next.js 16 (App Router, TypeScript), Tailwind 4 con los colores y tipografías de la marca (Sora e Inter).
- PostgreSQL con Prisma 7: las 13 tablas del documento maestro en una migración inicial.
- Cuentas con correo y contraseña (bcrypt), sesión firmada en cookie httpOnly de 30 días, roles dueño,
  profesional adicional, recepción y administración; `proxy.ts` revisa la sesión y cada página y acción
  vuelve a autorizar con `requerirUsuario`.
- Al registrarse, el profesional elige su profesión y su catálogo se precarga desde el catálogo maestro
  (los «Parte del servicio» no se copian: van dentro del servicio). Los «Por verificar» muestran su nota.
- Panel de administración: clientes, catálogo maestro (41 conceptos) y reglas (21, cada una con clave estable).
- Llaves de FacturAPI: cifrado AES-256-GCM listo en `src/lib/cifrado.ts` para el bloque 11.

### Decisiones de implementación

- Sesión propia con `jose` en lugar de Auth.js: mismo objetivo (gratis, sin terceros) con menos piezas;
  Auth.js 5 sigue en beta.
- Identidad del catálogo maestro = profesión + concepto (no el número de fila), para que insertar filas
  en la hoja no cambie a qué concepto apunta el catálogo de cada profesional.

## Bloque 3: lo que quedó

- Alta en tres pasos que se pueden dejar a la mitad: al entrar, la app lleva al paso pendiente.
  1. **Profesión y precios.** El catálogo precargado con su IVA ya puesto; el profesional pone precios
     (con o sin IVA incluido, y ve el desglose), quita lo que no ofrece y marca lo que usa seguido.
     Los conceptos de IVA variable piden elegir tasa. Cambiar de profesión vuelve a precargar el catálogo
     (se bloquea si ya hay facturas con esos conceptos).
  2. **Consultorios.** Por código postal: la app pone municipio y estado y detecta la región fronteriza
     norte o sur. El 8% solo se ofrece si el consultorio está en la región **y** el profesional confirma
     que presentó el aviso ante el SAT. Cada consultorio tiene su serie y su folio inicial.
  3. **Datos fiscales y sellos.** RFC con dígito verificador, razón social, régimen 612 o 626, código postal
     fiscal, y los sellos (.cer, .key y contraseña): se revisa que la contraseña abra la llave, que la llave
     sea del certificado, que sean sellos y no e.firma, que estén vigentes y que sean del mismo RFC.
     Luego se mandan al servicio de timbrado (por ahora el simulador) y **no se guardan**: solo el número
     de certificado y su vencimiento.
- Recepción ve el estado del alta pero no puede hacerla.

### Datos del SAT

- `data/sat/` sale del catálogo oficial de CFDI 4.0 del SAT (`catCFDI_V_4_20261204.xls`, Anexo 20):
  95,748 códigos postales con su estado, municipio y estímulo de franja fronteriza, más regímenes,
  usos de CFDI y formas de pago. Se regenera con `scripts/sat/generar_catalogos.py`.
- En unos 63 mil códigos postales el SAT no trae municipio; ahí la app muestra solo el estado.
- No se usó el archivo de códigos postales de Correos de México: su licencia es de uso particular y
  prohíbe comercializarlo o distribuirlo. Usarlo queda como decisión del negocio.

## Bloque 4: lo que quedó

- **Directorio de pacientes** (`/app/pacientes`): búsqueda por nombre o RFC, estado de cada uno («Listo para
  facturar», «Faltan datos», «Link enviado»), aviso de RFC repetido, ficha para editar y borrar (solo si no
  tiene facturas). Lo usan la dueña o el dueño, profesionales adicionales y recepción.
- **Validación de datos fiscales**: RFC con dígito verificador (sin el genérico), régimen del tipo de persona
  del RFC, código postal del catálogo del SAT y uso de CFDI compatible con el régimen (RESICO no puede D01).
  Las empresas van sin «S.A. de C.V.». El formulario solo ofrece combinaciones que el SAT acepta.
- **Link al paciente** (`/datos/<token>`): token de 256 bits, vence en 1, 3, 7 o 30 días y sirve una sola vez.
  En la base queda el hash del token y una copia cifrada para volver a compartirlo; hay un solo link vigente
  por paciente y se puede cancelar. Se comparte con el botón de WhatsApp (wa.me, con el número del paciente si
  lo hay), copiando el link o con un código QR para escanearlo en el consultorio. La página no se indexa ni
  manda el link como «referer».
- **Lectura de la constancia**: el paciente sube el PDF, se extrae el texto en el servidor (`unpdf`) y se leen
  RFC, nombre o razón social, código postal, regímenes vigentes (descarta los que tienen fecha de fin) y estatus.
  El paciente siempre revisa y confirma; si el PDF es un escaneo o no es constancia, escribe sus datos a mano.
  El PDF no se guarda. En lugar del uso de CFDI, el paciente responde «¿para qué usarás la factura?».
- Constancias ficticias para pruebas en `tests/fixtures/constancias/` (RFC de prueba del SAT).

### Por revisar

- La lectura se probó con constancias ficticias que copian el acomodo de la del SAT. Conviene probarla con
  algunas constancias reales (se procesan en local) por si el SAT cambió etiquetas.
- El aviso de privacidad corto del link es un borrador: lo debe revisar quien redacte el aviso legal.

### Pendiente de bloques posteriores

- Que el paciente descargue su factura desde el link: bloque 6 (en el bloque 5 el link ya la timbra sola).
- Recordatorio de vencimiento de sellos y revisión anual del aviso fronterizo (bloque 9).

- Límite de intentos al entrar y recuperación de contraseña (antes del lanzamiento).

## Bloque 5: lo que quedó

- **Facturar** (`/app/facturar`): consultorio, paciente (o «No quiere factura»), conceptos del catálogo con el
  frecuente ya puesto, «¿Cómo te pagó?» y uso de la factura. A la derecha, la vista previa con subtotal, IVA,
  retenciones, total, folio que tocará y los avisos; un solo botón. En el celular la vista previa queda al final.
- **Motor de reglas** (`src/lib/fiscal/motor.ts`, funciones puras con 27 pruebas): decide el IVA de cada renglón por
  profesión, concepto y consultorio; el 8% solo con región fronteriza, aviso confirmado **y** clave del SAT con
  estímulo (el SAT excluye 343 claves). Pone uso, forma y método de pago, retenciones y avisos con tres niveles:
  bloqueo (no deja timbrar), aviso e info. Reglas de la hoja cubiertas: 2 a 15, 17, 18 y 19 (la 21 es del alta,
  la 20 va con cancelaciones en el bloque 7 y la 16, clínicas S.A. de C.V., queda fuera porque Fissa es para
  personas físicas), más sellos vencidos, concepto sin clave y total en cero.
- **Retenciones** cuando paga una empresa: régimen 612 retiene 10% de ISR en servicios y dos terceras partes del
  IVA; RESICO (626) retiene 1.25% de ISR en todo y el IVA solo en servicios gravados; lo exento retiene ISR pero
  no IVA. Una persona física no retiene.
- **Comprobante** (`src/lib/facturacion/cfdi.ts`) en el formato de FacturAPI, para que el bloque 11 solo cambie el
  proveedor. Exento va con factor «Exento» sin tasa; tasa 0% va con tasa 0. El simulador revisa RFC, régimen,
  código postal, uso contra régimen, forma contra método, clave, unidad e importes antes de «timbrar».
- **Borradores**: toda factura nace como borrador y se timbra después; mientras se timbra queda bloqueada para que
  no salga dos veces, y si falla el folio se devuelve. Antes de timbrar se comprueba que el total del comprobante
  coincida con el del motor.
- **Paciente sin datos**: se guarda el borrador y se manda el link; cuando el paciente confirma sus datos, sus
  borradores pendientes se timbran solos.
- **Venta al público**: se guarda a nombre de «PUBLICO EN GENERAL» (uso S01) para la factura global del bloque 7.
- **Facturas** (`/app/facturas`): listado con filtros (timbradas, por timbrar, ventas al público) y detalle con
  renglones, impuestos, avisos y folio fiscal; un borrador se puede volver a intentar o descartar.
- **Catálogo** (`/app/catalogo`): precios, clave del SAT con buscador (52,513 claves), unidad para productos y tasa
  de los conceptos de IVA variable. El IVA no se cambia a mano. Recepción no lo edita.
- La cuenta demo queda lista para facturar: dos consultorios (Roma y Tijuana con aviso fronterizo), sellos de
  prueba y tres pacientes (persona física, empresa y uno sin datos).

### Decisiones de implementación

- Los importes de cada renglón se guardan con 6 decimales y solo los totales se redondean a centavos. Con 2
  decimales por renglón, uno de cada siete precios cerrados al 16% no daba exacto lo que pagó el paciente.
- Cada impuesto se suma y redondea por tasa y luego se juntan (como en el resumen del CFDI). Así el total del
  motor y el del comprobante coinciden al centavo; una prueba lo revisa en unas 13 mil combinaciones.
- El estímulo fronterizo se decide por clave del SAT además de por consultorio (columna del catálogo c_ClaveProdServ).

### Por revisar

- Regla 22 (impuesto cedular estatal sobre honorarios): está «Por verificar» en la hoja. Falta la lista
  confirmada de estados que lo cobran y su tasa; con ella, el aviso sale por el estado del código postal fiscal.
- Las retenciones siguen la ley (LISR art. 106 y 113-J, LIVA art. 1-A y RLIVA art. 3); conviene que un contador
  las revise con dos o tres facturas reales antes del bloque 11.

### Pendiente de bloques posteriores

- ~~Agregar productos propios al catálogo con ayuda de la búsqueda de claves.~~ Hecho después del bloque 6 (ver abajo).
- ~~Factura global de las ventas al público, complemento de pago de lo que quedó pendiente y cancelaciones.~~ Hecho en el bloque 7.

## Bloque 6: lo que quedó

- **XML del CFDI 4.0** (`src/lib/facturacion/xml.ts`): el simulador lo arma con un timbre de prueba (siempre igual para
  el mismo folio fiscal, proveedor `AAA010101AAA`). Seis casos se validaron contra el esquema oficial del SAT
  (`cfdv40.xsd` y `TimbreFiscalDigitalv11.xsd`): 16%, empresa con retenciones, pago pendiente, exento con tasa 0%,
  solo exento y frontera con 8% y 16% juntos. En el bloque 11 el XML lo da FacturAPI (`descargarXml` del proveedor).
- **PDF propio** (`src/lib/facturacion/pdf.ts`, con pdf-lib y las fuentes Inter y Sora de `data/fuentes/`, licencia OFL):
  emisor, folio, folio fiscal, receptor, forma, método y uso de pago, conceptos con sus impuestos, totales, importe con
  letra, QR para verificar en el portal del SAT, sellos, cadena original y el pie «Factura hecha con fissa». Las facturas
  del simulador llevan la marca «PRUEBA · SIN VALIDEZ FISCAL» y una franja que lo dice. Varias páginas si hace falta.
- **Entregar** (en el detalle de cada factura timbrada): ver o descargar el PDF, descargar el XML, compartir por WhatsApp
  (wa.me con el celular del paciente y el link de descarga), copiar el link y mandarla por correo a cualquier dirección.
- **Al facturar**, si el paciente tiene correo, una palomita (puesta por omisión) se la manda en cuanto se timbra. Si el
  paciente llena sus datos con el link y deja su correo, también le llega.
- **Link de descarga del paciente** (`/f/<token>`): token de 256 bits (en la base, su hash y una copia cifrada), dura 90
  días y se puede cambiar por uno nuevo (el anterior deja de funcionar). Sin cuenta; no se indexa ni manda «referer».
- **El paciente que llena sus datos con el link** descarga su factura ahí mismo en cuanto se timbra.
- **Correo** (`src/lib/correo.ts`, nodemailer por SMTP): en local va a Mailpit (http://localhost:8025). Lleva PDF y XML
  adjuntos, el botón al link de descarga y «responder» le llega al profesional.
- **ZIP del mes** (en Facturas): todos los XML y PDF timbrados de un mes, para guardarlos o para quien lleva la
  contabilidad. Lo descargan la dueña o el dueño y profesionales adicionales; recepción no.
- **App instalable** en el celular: manifiesto, íconos (normal, enmascarable y de iPhone) y atajo a Facturar.
- `npm run preparar` deja todo listo en una computadora nueva (ver README).

### Decisiones de implementación

- El PDF lo hace Fissa también con FacturAPI: así todas las facturas se ven igual y llevan «Factura hecha con fissa».
- El correo sale de la app (SMTP) y no de FacturAPI, para mandar nuestro PDF y el link. Antes de lanzar hay que elegir el
  proveedor de correo (ya estaba en los costos «antes de lanzar»); en el bloque 11 se puede cambiar al correo de FacturAPI
  si se prefiere.
- La fecha del comprobante usa la hora de la Ciudad de México. En el bloque 11 la pone FacturAPI según el código postal.

### Pendiente de bloques posteriores

- ~~Logo del profesional en el PDF.~~ Hecho (ver «Pendientes sueltos» al final).
- Elegir proveedor de correo y dominio de envío (antes de lanzar).

## Después del bloque 6: claves del SAT en palabras e Inicio como tablero

A pedido del equipo: que nadie se trabe por no saberse una clave del SAT, y que Inicio muestre datos en vez del catálogo.

- **Nadie escribe claves.** Cuando el catálogo maestro dice «Según medicamento/artículo/estudio…», Fissa pregunta en
  palabras ahí mismo en Facturar: «¿Qué medicina es?» (Clotrimazol, Ibuprofeno…), «¿Qué le vendes?» (Plantillas, Órtesis
  para pie…), «¿Qué estudio es?» (Ultrasonido, Rayos X)… y si no está en la lista se escribe («ketoconazol»). Lo elegido
  queda en el catálogo como producto propio (por ejemplo «Ketoconazol», con su clave, unidad e IVA) y la próxima vez sale
  como botón. Las opciones están en `data/catalogo-fiscal/variantes.json`; una prueba revisa que cada clave exista en el
  catálogo del SAT, que su unidad sea válida y que quede dentro de la familia del concepto.
- **Producto nuevo por su nombre** («+ Otro producto» en Facturar y «Agregar un producto» en Catálogo): se escribe el
  nombre, Fissa propone cómo lo registra el SAT (búsqueda en palabras con sinónimos: plátano → banano, rodillera →
  abrazadera de rodilla, gel antibacterial → desinfectante de manos…), el tipo (medicina 0%, alimento sin preparar 0% u otro
  16%) y la unidad en palabras (pieza, par, caja, paquete, kilo, tubo).
- **El 0% no se regala:** solo se permite si el SAT registra el producto como medicina o alimento; los suplementos van al
  16%. Dentro de un concepto general la búsqueda se limita a su familia (la medicina solo busca medicinas), para que el IVA
  del concepto siga siendo el correcto. El servidor lo vuelve a revisar.
- **Catálogo:** dice «Así lo registra el SAT: Plantillas para zapatos» (la clave va chica al lado) con «Cambiar», y las
  unidades en palabras. Las notas «Por verificar» se muestran sin las frases con claves y unidades del SAT
  (`src/lib/fiscal/notas.ts`).
- **Inicio es un tablero:** botón grande de Facturar; facturado del mes con comparación contra el mes pasado al mismo día,
  facturas timbradas, IVA cobrado y lo que falta por cobrar (pagos pendientes); gráfica de los últimos 6 meses (con globo
  por mes y vista de tabla); pendientes (facturas que no se timbraron, que esperan datos, links por vencer, ventas al
  público que esperan la global, sellos por vencer) y las últimas facturas. Recepción ve el tablero sin totales de dinero.
- Prueba de punta a punta: `tests/e2e/claves-y-tablero.cjs`.

### Decisiones de implementación

- Elegir una opción o crear un producto lo puede hacer quien factura (también recepción): solo agrega productos al
  catálogo, con clave e IVA que pone Fissa; los precios y lo demás del catálogo siguen siendo de dueña/profesional.
- Las medicinas y alimentos nuevos se ligan a su concepto general del catálogo maestro para heredar sus avisos.

## Bloque 7: lo que quedó

- **Factura global** (`src/lib/facturacion/global.ts`, `/app/facturas/globales`): junta las ventas al público de cada
  consultorio por periodo (diario, semanal de lunes a domingo, quincenal o mensual; lo elige la dueña o el dueño) y la
  timbra sola al cierre: con un cron diario (`GET /api/cron/factura-global` con `Authorization: Bearer $CRON_SECRET`) y,
  por si no corrió, al abrir Inicio o Facturas globales. Va a «PUBLICO EN GENERAL» (XAXX010101000, régimen 616, uso S01,
  código postal del consultorio) con InformacionGlobal, en una sola exhibición, cada venta como concepto «Venta»
  (01010101, ACT) con su número de ticket. La forma de pago es la de mayor importe. Si falla, el folio se devuelve y
  aparece en Pendientes con «Volver a intentar».
- **Una venta que al final sí pide factura**: desde su detalle se elige al paciente. Si su global no se ha timbrado,
  simplemente sale de ella. Si ya se timbró, al timbrarse la nominativa Fissa cancela la global con motivo 04 y la vuelve
  a expedir con las demás ventas (fila 11 de la hoja). Si al paciente le faltan datos, sale el link de siempre.
- **Pagos pendientes** (detalle de una factura a crédito): saldo, lista de pagos y «Registrar pago» (cuánto, cuándo y
  cómo; propone lo que falta y hoy). Al registrarlo se timbra el **complemento de pago 2.0** con parcialidad, saldo
  anterior, pagado, saldo insoluto y los impuestos en proporción a lo pagado, y se le manda al paciente con PDF y XML.
  Cada pago se puede cancelar (el último primero). Filtro «Por cobrar» en Facturas y la tarjeta de Inicio lo abre.
- **Cancelaciones** (detalle de una factura timbrada, solo dueño y profesional adicional), con los motivos en palabras:
  «Tiene un error y la voy a rehacer» (01: Facturar se abre con sus datos; la nueva lleva la relación 04 y al timbrarse
  se cancela la original), «Tiene un error y no la voy a rehacer» (02) y «La consulta o la venta no se hizo» (03).
  No deja cancelar con pagos vigentes ni después de abril del año siguiente. Si es de más de $1,000 y no es del mismo
  día o el siguiente, queda pendiente de que el paciente acepte; en el simulador hay botones para hacer de paciente.
  La cancelada muestra el motivo, enlaza a su sustituta y su PDF lleva la marca «CANCELADA». Filtro «Canceladas».
- El folio del consultorio lo comparten facturas, globales y complementos de pago.
- XML de una global, una sustituta y un complemento de pago bajados de la app validados contra los esquemas oficiales
  del SAT (`cfdv40.xsd`, `Pagos20.xsd`, `TimbreFiscalDigitalv11.xsd`). 25 pruebas unitarias nuevas y
  `tests/e2e/bloque-7.cjs` con 49 revisiones. El ZIP del mes ahora incluye las globales y los complementos de pago, y cada PDF se hace en un tercio del tiempo (las fuentes se descomprimen una sola vez).

### Decisiones de implementación

- La semana de la global se corta en el cambio de mes, para que cada global ampare un solo mes (InformacionGlobal solo
  admite un mes). La periodicidad bimestral no se ofrece: es del antiguo RIF.
- La global guarda sus conceptos tal como se timbraron: si después una venta pasa a nombre de un paciente, la global
  cancelada se puede seguir descargando igual.
- El complemento se timbra en el momento de registrar el pago (no se juntan pagos del mes): así nunca se pasa del día 5.
- Las ventas al público cuentan como facturadas en Inicio cuando se timbra su global.

### Por revisar

- Con FacturAPI (bloque 11), la respuesta del paciente a una cancelación llega del SAT: hay que consultar su estado
  periódicamente (`respuestaDeCancelacion` ya está lista para eso).
- Nota de crédito (egreso) para correcciones después del plazo de cancelación: no está en la hoja; se decide con el
  contador.


## Después del bloque 7: catálogo fiscal automatizado

Sustituye el planteamiento anterior del catálogo (la hoja de dos pestañas y el «elegir qué es» al facturar).
Detalle completo en [catalogo.md](catalogo.md).

- **Catálogo por ediciones** (`Fissa_catalogo_v1`, 39 conceptos, 36 perfiles, 19 reglas): validar sin escribir,
  Excel→JSON, diferencias, importación transaccional e idempotente, y publicación solo por administración con
  su vigencia. Nunca se borra nada. `/admin/catalogo` sube, compara, publica y retira; `/admin/reglas` muestra la cobertura.
- **Alta**: profesión, título y cédula; sus servicios llegan sin precio (nunca $0), con una pregunta de una sola
  vez por servicio. «¿Vendes productos?» lleva a Productos.
- **Productos** (`/app/productos`): traer de mis compras (XML), escanear o escribir. Agrupación por familia,
  confirmación por lote con excepciones por renglón, preguntas del empaque, borradores para compras sin
  verificar, códigos de barras vinculados y reutilización sin preguntas.
- **Expedientes** (`/admin/revisiones`): cada excepción tiene motivo, evidencia, fuentes y responsable. Se
  cierra con familia+clave (productos), una resolución documentada (C013, C040) o «no procede», que vuelve a preguntar.
- **Facturar**: cada renglón llega decidido por el catálogo vigente, y el servidor lo vuelve a decidir antes de
  guardar y de timbrar. Un renglón bloqueado se resuelve ahí mismo con su pregunta. Lo timbrado guarda la
  copia de la decisión (edición, perfil, control, reglas).
- **Migración** de las cuentas existentes: los conceptos pasan a `ConceptoPersonal` con su `conceptoId`; los
  productos con clave quedan como artículos por confirmar; el precio 0 pasa a «sin precio». `ConceptoMaestro`
  y `ReglaFiscal` se conservan solo como legado.

### Decisiones de implementación

- El IVA nunca se hereda de la compra; la unidad de compra se guarda aparte de la de venta; el costo nunca es precio.
- Una respuesta del cuestionario no concede exenciones: la exención la decide una revisión documentada.
- `VERIFICACION_CFDI="simulador"` solo en desarrollo. Sin verificación real, la compra sirve para borradores.

### Por revisar

- Conectar un servicio de verificación de CFDI de compra (SAT) antes de producción.
- La foto de la etiqueta no tiene OCR: el profesional escribe el nombre.

## Bloque 8: lo que quedó

- **Resumen del mes** (`/app/resumen`, dueño y profesional adicional; recepción no). Para cada mes de los últimos 12 muestra:
  - lo facturado, lo que te pagaron, el IVA cobrado y lo que falta por cobrar;
  - **cuánto apartar** (ISR más IVA) y la fecha límite para declarar (día 17);
  - los pagos en efectivo, las facturas por cobrar y la descarga del mes en ZIP para el contador.
- **Base de flujo de efectivo**: las personas físicas pagan sobre lo cobrado. Cada tipo de factura cuenta así:

  | Factura | Cuándo cuenta |
  | --- | --- |
  | PUE | Al timbrarse |
  | PPD | Con cada complemento de pago timbrado y sin cancelar |
  | Venta al público | El día de la venta |
  | Cancelada | No cuenta |

- **ISR estimado** según el régimen:
  - **RESICO (626)**: tasa del art. 113-E sobre todo lo cobrado en el mes, sin restar gastos, menos el 1.25% que retienen las empresas. Avisa si el año pasa de $3.5 millones.
  - **Actividad profesional (612)**: pago provisional acumulado con la tarifa del art. 96. Se calcula sobre lo cobrado menos los gastos de enero a la fecha, y se restan las retenciones y los pagos estimados de los meses anteriores.
  - Las tablas están en `data/fiscal/isr.json`, con su fuente.
- **IVA estimado** = IVA cobrado − IVA de los gastos que se puede acreditar − IVA retenido.
  - Si hay cobros exentos, el IVA de los gastos solo se acredita en la proporción de lo cobrado con IVA.
  - Si todo es exento, el IVA no se paga y el de los gastos no se recupera.
  - Si el acreditable es mayor, queda saldo a favor.
- **Gastos del mes**:
  - Las compras subidas en XML se suman solas, con su IVA. Ahora se guardan el subtotal y el IVA de cada compra; las importadas antes cuentan completas, sin IVA que acreditar.
  - Los demás gastos (renta, luz…) se anotan una vez por mes en `GastoMes`.
- **Deducibles del paciente**:
  - **Listado** (`/app/deducibles`): por año. Hasta abril muestra el año que se declara. Indica a quién ya se le mandó y permite mandar a todos por correo.
  - **Detalle por paciente**: cada factura queda como deducible, por revisar, no deducible u otro uso, con el motivo en palabras:
    - efectivo;
    - paciente en RESICO;
    - falta de cédula (R002);
    - tope de lentes (R018);
    - certificado de discapacidad (D02).
  - **Facturas a plazos**: cuenta lo pagado en el año, separando lo pagado en efectivo.
  - **Formas de compartir**: correo con el resumen en PDF adjunto, WhatsApp (wa.me) y un link `/d/<token>` para el paciente sin cuenta. El link usa un token de 256 bits, guarda solo su hash, vence a los 120 días y se puede renovar. Desde él se descargan el resumen en PDF y un ZIP con el PDF y el XML de cada factura.
- **Inicio**:
  - La tarjeta «Para apartar» lleva al resumen.
  - De febrero a abril, un pendiente recuerda mandar los deducibles.
  - La ficha del paciente tiene el botón «Deducibles».

### Decisiones de implementación

- El estimado usa solo lo que está en Fissa. El texto en la pantalla aclara que no sustituye al contador ni a la declaración.
- Se supone que los pagos de los meses anteriores fueron los estimados (612).
- La proporción del IVA se calcula con el mes, no con la del año anterior. Tampoco distingue gastos que solo sirven a actos gravados.
- La lista del paciente se calcula al abrir el link: si una factura se cancela después, ya no aparece.

### Por revisar

- La tarifa del art. 96 es la del Anexo 8 de la RMF 2023. Hay que confirmar cada enero si el Anexo 8 del año la actualizó (`data/fiscal/isr.json`, campo `por_verificar`).
- El tope anual de deducciones personales (5 UMA o 15% de los ingresos) lo aplica el paciente en su declaración. Fissa no conoce sus ingresos.

## Bloque 9: lo que quedó

- **Plan** (`src/lib/plan.ts`):
  - **Precio:** $199 al mes con facturas ilimitadas y uso justo de 300 timbres al mes, más $99 por cada profesional adicional activo. Recepción va incluida.
  - **Prueba gratis:** sin tarjeta, dura al menos 30 días y termina con el mes en que se cumplen. Así los meses pagados empiezan justo donde acaba la prueba.
  - **Meses pagados:** cada uno cubre su mes de calendario, cortado a medianoche del centro de México.
  - **Estados de la cuenta:**

    | Estado | Qué pasa |
    | --- | --- |
    | En prueba | Puede facturar |
    | Al corriente | Puede facturar |
    | Por pagar | 10 días de gracia: puede seguir facturando |
    | Vencida | No se hacen facturas nuevas |

  - **Cuenta vencida:** se bloquea en la pantalla y en el servidor. Sí puede rehacer una factura, cancelar, registrar pagos de pacientes (complementos), la factura global y las descargas, porque son obligaciones del profesional.
  - **Pago atrasado:** se paga el mes en curso; los meses sin usar no se cobran.
- **Configuración** (`/app/configuracion`):
  - **Dueño:**
    - Ve su plan: estado, cuánto paga, hasta cuándo y las facturas del mes.
    - Pagar: ve cómo transferir y avisa «Ya transferí» con la referencia. La CLABE se pone al publicar con `PAGO_BANCO`, `PAGO_CLABE` y `PAGO_BENEFICIARIO`; en local la pantalla no inventa datos.
    - Ve sus pagos registrados.
    - Usuarios: invita, cambia de rol, desactiva y activa a los usuarios de su cuenta.
    - Tiene enlaces a sus datos para facturar.
  - **Todos los usuarios:** cambian su contraseña.
- **Invitaciones** (`src/lib/usuarios.ts`):
  - El dueño invita a recepción o a un profesional adicional con nombre y correo.
  - **El link:**
    - Lleva un token de 256 bits; se guardan solo su hash y una copia cifrada para volver a copiarlo.
    - Vence en 7 días, sirve una sola vez aunque lleguen dos a la vez, y se puede cancelar.
  - **Correo:** a la persona invitada le llega por correo con el botón «Crear mi contraseña». El dueño también puede copiar el link.
  - **Al aceptar:** la persona pone su nombre y contraseña y entra directo, en `/invitacion/<token>`, que no se indexa.
  - **Límites:**
    - Hasta 10 usuarios por cuenta.
    - No se repite un correo que ya tiene cuenta.
    - El dueño nunca se cambia a sí mismo ni a usuarios de otra cuenta.
  - **Desactivar:** un usuario desactivado pierde la sesión en su siguiente clic.
- **Centro de ayuda** (`/app/ayuda`):
  - **Artículos:** 18 respuestas fijas escritas en el tono de fissa (`src/lib/ayuda/articulos.ts`), en seis temas. Cada una lleva un botón a la pantalla donde se hace.
  - **Buscador:** es local, sin IA de pago. Encuentra sin acentos, en plural y con sinónimos («e.firma», «recepcionista», «no quiere factura»).
  - **Recepción** no ve los artículos del dueño (sellos, alta, plan, usuarios).
  - **«Escríbenos»:**
    - El mensaje llega al panel de administración, con un límite de 10 al día por usuario.
    - La respuesta se ve en «Tus mensajes» y llega por correo.
  - Al pie, la nota de que la ayuda no sustituye a un contador.
- **Panel de administración** (`/admin`):
  - **Clientes:**
    - Cifras del mes: clientes por estado, lo cobrado y los timbres con su costo estimado ($0.60 cada uno). Avisa cuántos clientes pasan el uso justo.
    - Filtro por estado.
    - Tabla con estado, cuánto paga, último pago, timbres del mes y usuarios.
  - **Ficha del cliente** (`/admin/clientes/<id>`):
    - Avisos de pago con la referencia ya puesta y «Confirmar este pago».
    - Registrar un pago, con 0 para cortesía; se puede corregir o quitar. Al cliente le llega la confirmación por correo.
    - Extender la prueba.
    - Usuarios, timbres de los últimos 6 meses y nota interna.
  - **Mensajes** (`/admin/mensajes`): sin responder y respondidos. Los avisos de pago se confirman desde la ficha.
- **Timbres del mes**: facturas timbradas (aunque después se cancelen), facturas globales y complementos de pago.
- **Avisos del plan** arriba de cada pantalla:
  - Al dueño: los últimos 5 días de prueba, «por pagar» y «vencido».
  - A los demás usuarios: solo «vencido», con «avísale al dueño».

### Decisiones de implementación

- Configuración se volvió visible para todos los usuarios, porque cada quien cambia su contraseña ahí. Sus otras secciones son solo del dueño.
- El profesional adicional factura con los datos y sellos de la cuenta, igual que en los bloques anteriores. Atender a profesionales con su propio RFC sería otra cuenta.
- Los timbres usados son los de fissa. Con FacturAPI (bloque 11) se pueden cruzar con su reporte.

### Por revisar antes de lanzar

- **Facturar la suscripción:** sigue «por decidir» en el documento maestro, porque falta el alta en el SAT de quien cobra. La pantalla no promete factura.
- **Pasarela de pago con tarjeta:** cuando haya volumen.
- ~~**Recuperar contraseña por correo y límite de intentos al entrar.**~~ Hecho (ver «Pendientes sueltos: recuperar contraseña» al final).
- ~~**Logo del profesional en el PDF:** pendiente del bloque 6.~~ Hecho (ver «Pendientes sueltos» al final).

## Bloque 10: lo que quedó

La matriz completa, en palabras, está en [`docs/matriz-de-pruebas.md`](matriz-de-pruebas.md). Se genera de las mismas tablas que usan las pruebas, y una prueba falla si queda desactualizada (`npx tsx tests/casos/reporte.ts` la vuelve a generar).

- **Un caso por concepto** (`tests/casos/conceptos.ts`, `tests/matriz-conceptos.test.ts`):
  - Los 39 conceptos de la hoja «Maestro», cada uno con quién lo factura, qué contestó y qué artículo o resolución tiene. El resultado esperado (clave, unidad e IVA) está escrito a mano, no se calcula con el código que se prueba.
  - Cada caso va de punta a punta: decisión del catálogo → cálculo → comprobante → revisión del simulador → XML del CFDI 4.0 validado con `xmllint` contra el esquema oficial del SAT (`cfdv40.xsd` y el timbre). Se prueba con un paciente y con una empresa (con retenciones).
  - 14 casos de lo que no se debe poder facturar así: sin confirmar, sin título médico, especialidad sin elegir, medición incluida, consulta a alguien en el extranjero, sin resolución documentada…
  - Una prueba exige exactamente un caso por concepto de la hoja: si se agrega un concepto, falla hasta que tenga el suyo.
  - Los esquemas del SAT viven en `tests/fixtures/xsd/` (el catálogo de claves, comprimido). Sin `xmllint` esa validación se salta con aviso.
- **Un caso por regla** (`tests/casos/reglas.ts`, `tests/matriz-reglas.test.ts`): R002 a R020, con montos exactos (por ejemplo, $580 a una empresa: retiene $50 de ISR y $53.33 de IVA) y el XML validado donde la regla lo toca (retenciones, mixta, global, exento y tasa 0, frontera al 8%). Una prueba exige un caso por regla de la hoja.
- **Errores** (`tests/errores.test.ts` y `tests/e2e/bloque-10.cjs`):
  - **RFC mal escrito:** homoclave equivocada, fecha que no existe, incompleto. Se explica junto al campo y no se guarda.
  - **Sello vencido al subirlo:** no se acepta y los sellos vigentes no se tocan. Nuevo sello de prueba `tests/fixtures/sellos/vencido.cer` (vigente de 2022 a 2025).
  - **Sellos que vencen después del alta:** la vista previa lo dice y no deja timbrar.
  - **Timbre rechazado:** el simulador ahora rechaza, como el SAT (CFDI40145), un nombre que no corresponde al RFC. Solo lo revisa con los RFC de prueba que publica el SAT. La factura queda por timbrar, el folio se devuelve, el error lleva a corregir los datos del paciente y «Timbrar ahora» la timbra con el folio que tocaba.
  - Código postal que no existe y uso que no le toca al régimen: rechazos del simulador.
- **Resultado:** 358 pruebas unitarias y 11 pruebas de punta a punta (388 revisiones en el navegador), todas en verde sobre una base limpia.

### Decisiones de implementación

- El simulador no inventa un padrón: compara el nombre solo con los tres RFC de prueba del SAT que ya usa el sembrado. Con FacturAPI (bloque 11) el SAT revisa cualquier RFC y el error llega igual, en palabras, por el mismo camino.
- La comparación del nombre no distingue acentos, mayúsculas ni espacios de más.

### Por revisar antes de lanzar

- **Matriz con un contador:** conviene que un contador revise `docs/matriz-de-pruebas.md`. Sobre todo los casos de exención (médicos, dentistas, ultrasonido con resolución) y los de productos al 0%.
- **Con FacturAPI en modo de pruebas (bloque 11):** correr la misma matriz contra su timbrado de pruebas para comparar los rechazos reales con los del simulador.

## Bloque 11: lo que quedó (fase de pruebas)

- **Conexión** (`src/lib/facturacion/facturapi.ts`): cliente de FacturAPI detrás de la misma interfaz del simulador (`proveedor.ts`). Se activa con `FACTURACION_PROVEEDOR="facturapi"` y la llave Test en `FACTURAPI_LLAVE_PRUEBAS`.
  - Timbra facturas, globales y complementos de pago. Baja el XML, cancela (con sustituta para el motivo 01) y consulta las cancelaciones pendientes.
  - **Errores:** un rechazo de FacturAPI o del SAT llega en palabras por el mismo camino que los del simulador: la factura queda por timbrar y el folio se devuelve. Llave mala, caída o tiempo agotado se dicen como «No pudimos conectar».
- **Candado de producción:**
  - El modo es de pruebas salvo que `FACTURAPI_MODO="produccion"` lo diga de forma explícita, con su propia llave Live en `FACTURAPI_LLAVE_PRODUCCION`.
  - Una llave Live no sirve en pruebas y una Test no sirve en producción.
  - Si FacturAPI responde en un modo distinto al esperado, Fissa se detiene.
  - **No hay llave Live configurada.**
- **Cada comprobante recuerda con quién se timbró:**
  - En el simulador su id empieza con `sim_`; en FacturAPI de pruebas, con `test_`.
  - Descargar, cancelar o hacer el complemento de pago va siempre con quien lo timbró, aunque después se cambie de modo.
  - Las de prueba (simulador o FacturAPI) llevan para siempre la marca «PRUEBA · SIN VALIDEZ FISCAL».
- **El XML timbrado manda:** Fissa guarda el emisor, el lugar de expedición y el número de certificado que dice el XML de FacturAPI, así el PDF coincide con el XML.
- **Cancelaciones pendientes:** `GET /api/cron/cancelaciones` (cada hora, con `CRON_SECRET`) pregunta a FacturAPI si el paciente aceptó o rechazó en el portal del SAT.
- **Prueba de contrato** (`tests/facturapi-contrato.test.ts`, a mano: `FISSA_FACTURAPI=1`):
  - Manda la matriz del bloque 10 a FacturAPI de pruebas: los 39 conceptos, retenciones, mixta, exento con tasa 0, frontera al 8%, pago pendiente con complemento, factura global, cancelación y rechazos.
  - Compara los totales con el motor (todos iguales) y valida los XML contra el esquema del SAT (todos pasan).
- **Prueba sin red** del cliente (`tests/facturapi.test.ts`) y de punta a punta en la app (`tests/e2e/bloque-11.cjs`, con la app en modo FacturAPI): timbrar, XML, PDF, correo con el XML idéntico al de FacturAPI y cancelar.

### Hallazgos de la prueba de contrato

- **IVA exento:** FacturAPI pide `rate: 0` aunque sea exento. El XML sale bien, sin TasaOCuota ni Importe (regla R013).
- **Folio fiscal:** el XML trae el UUID en minúsculas y la respuesta en mayúsculas. Fissa guarda y muestra mayúsculas, y la cadena original del timbre queda tal cual la firmó el SAT.
- **Revisiones que FacturAPI de pruebas no hace:** no revisa el dígito verificador del RFC ni que el nombre corresponda al RFC. Lo primero lo detiene la revisión de Fissa al capturar al paciente. Lo segundo lo revisa el SAT en producción, y el simulador lo imita con los RFC de prueba.
- **Correo del paciente:** FacturAPI rechaza correos de dominios de prueba. De todos modos ya no se le manda: Fissa entrega la factura, y es un dato personal menos con terceros.
- **Emisor en pruebas:** con la organización de pruebas, el emisor es el RFC de prueba de FacturAPI (XIA190128J61, régimen 601), no el del profesional. Por eso las retenciones salen en el XML pero el régimen del emisor es de persona moral.

## Bloque 11, fase 2: una organización por profesional

- **Con la llave de usuario** de FacturAPI (`FACTURAPI_LLAVE_USUARIO`), cada profesional tiene su propia organización en FacturAPI, con su RFC y sus sellos. Esa llave va solo como secreto del servidor, nunca en el repositorio ni en el entorno de desarrollo.
  - Formas de las peticiones tomadas de la especificación oficial (`https://docs.facturapi.io/redocusaurus/api-es.yaml`).
- **Al guardar datos fiscales y sellos** (alta o Configuración), Fissa:
  - crea la organización (una sola vez: si algo falla y se reintenta, se reusa);
  - manda los datos fiscales (FacturAPI toma el RFC del sello);
  - sube el .cer, el .key y la contraseña directo a FacturAPI (Fissa no los guarda);
  - guarda cifrada la llave Test de esa organización.
- **Errores:** si FacturAPI no acepta los sellos, su mensaje sale en el campo del certificado y los sellos de la cuenta no cambian. Si no hay conexión, no se guarda nada y lo dice.
- **Llave Live:** la de cada organización se crea hasta la primera vez que se timbre en producción, y solo si `FACTURAPI_MODO=produccion`. Se guarda cifrada (`facturapiLlaveProduccion`). Fissa revisa que cada llave sea del modo correcto (sk_test / sk_live).
- **Cuentas de antes:** una cuenta que venía del simulador o de la organización única no timbra con llave de usuario. Se le pide volver a subir sus sellos («Subir mis sellos»).
  - Las facturas guardan con qué organización se timbraron (`test_p_…` la propia, `test_…` la única), así descargar o cancelar una vieja usa la llave correcta.
- **Configuración → «Conexión para timbrar»:**
  - dice si está en modo de prueba;
  - dice qué le falta para producción (datos fiscales, sellos, carta manifiesto), con enlaces;
  - la carta manifiesto se firma en el sitio de FacturAPI con la e.firma y Fissa no la ve;
  - se consulta a lo más una vez al día, o con «Revisar de nuevo».

  La ficha del cliente en administración muestra lo mismo.
- **Pruebas:**
  - sin red (`tests/facturapi.test.ts`, 17 casos);
  - de punta a punta con un FacturAPI falso (`tests/e2e/facturapi-falso.cjs` + `tests/e2e/bloque-11-organizaciones.cjs`, 29 comprobaciones). El falso imita la especificación oficial para las organizaciones y manda el timbrado al FacturAPI de prueba real.

### Lo que falta para producción

- **La llave de usuario en el servidor donde se publique Fissa.** Hasta entonces, todas las cuentas timbran con la organización única de prueba. Con ella, también hay que probar contra FacturAPI real (no el falso) la creación de organizaciones y la subida de sellos.
- **Probar con sellos de verdad:** contra FacturAPI real hay que usar los CSD de prueba que publica el SAT; los sellos falsos del repositorio (hechos con openssl) solo sirven con el falso.
- **Programar las tareas:** el cron de cancelaciones (cada hora) junto al de la factura global.
- **Primera factura real:** con el profesional, una consulta de monto chico, y revisarla en el portal del SAT antes de abrir a más cuentas (`FACTURAPI_MODO=produccion`).
- Que un contador revise la matriz de pruebas (pendiente del bloque 10).

## Pendientes sueltos: aviso de privacidad, términos de uso y logo

- **Aviso de privacidad y términos de uso** (`src/lib/legal.ts`, páginas `/privacidad`, `/privacidad/pacientes` y `/terminos`):
  - borrador con lo que Fissa hace hoy: responsable de los datos del profesional, encargado de los de sus pacientes, qué se guarda y qué no, con quién se comparte, derechos ARCO y una sola cookie;
  - lo que falta llenar se ve en amarillo, y cada página dice que está en revisión legal;
  - qué falta y qué debe confirmar el abogado: `docs/legal.md`.
- **Aceptación:**
  - casilla obligatoria al crear la cuenta y línea de texto al aceptar una invitación;
  - se guarda la versión aceptada y cuándo (`Usuario.versionLegal`, `aceptoLegal`);
  - si cambia `VERSION_LEGAL`, la app pide aceptarla de nuevo al entrar.
- **Enlaces:** en el pie de la página de inicio y de entrar/registro; el aviso corto del link del paciente enlaza al completo.
- **Logo del profesional en el PDF:**
  - se sube en Configuración → «Tu logo» (PNG o JPG, hasta 300 KB, de 50 a 2,000 px por lado);
  - se guarda en la base, en la tabla `LogoProfesional`, aparte para no cargarlo en cada consulta;
  - sale arriba a la izquierda en facturas, globales y complementos de pago; se puede cambiar o quitar;
  - se quitó la columna sin usar `Profesional.logoUrl`.
- **Hallazgo de seguridad:** pdf-lib se queda en un ciclo sin fin con un PNG cortado, lo que trabaría el servidor. Fissa revisa antes, a mano, que el PNG esté completo: cada bloque con su suma de control, la cabecera, el cierre y los datos completos. Al JPG le pide su marca de cierre.
- **Pruebas:** `tests/logo-y-legal.test.ts`, el caso del logo en `tests/entregar.test.ts` y `tests/e2e/legal-y-logo.cjs` (22 comprobaciones). Imágenes de prueba ficticias en `tests/fixtures/logos/`.

## Pendientes sueltos: recuperar contraseña y límite de intentos

- **Recuperar la contraseña:**
  - al entrar, «¿Olvidaste tu contraseña?» lleva a `/recuperar`; se escribe el correo y llega un link a `/recuperar/<token>`;
  - el link es largo, vence en una hora y sirve una vez; pedir uno nuevo anula el anterior; en la base solo queda la huella (`RecuperacionContrasena`);
  - la respuesta es la misma haya cuenta o no, para no revelar qué correos están registrados;
  - aunque lleguen dos peticiones juntas con el mismo link, solo una cambia la contraseña.
- **Cerrar sesiones:**
  - `Usuario.sesionVersion` va dentro de la cookie de sesión y sube al recuperar o cambiar la contraseña;
  - las sesiones abiertas en otros aparatos dejan de servir; quien la cambió en Configuración sigue dentro.
- **Límite de intentos** (`src/lib/acceso.ts`, tabla `IntentoAcceso`):
  - entrar: 5 contraseñas equivocadas en 15 minutos pausan ese correo, y 30 desde una misma conexión pausan la conexión;
  - durante la pausa, ni con la contraseña correcta se entra; entrar bien o recuperar la contraseña borra los fallos de ese correo;
  - links de recuperación: 3 por correo y 10 por conexión cada hora;
  - se guarda una huella (HMAC con `SESSION_SECRET`) del correo y de la IP, no el dato; los intentos de más de un día se borran.
- **`APP_URL` es obligatoria al publicar:** sin ella, en producción solo se arman links a localhost. Así nadie puede mandar un link de recuperación que apunte a otro sitio falseando la dirección de la petición.
- **Al publicar:**
  - confirmar que el hosting pone la IP real en `x-forwarded-for` y no deja pasar la que mande el navegador; si no, el límite por conexión se puede brincar (el límite por correo sigue);
  - quien conozca un correo puede pausar esa cuenta 15 minutos a propósito; la persona puede recuperar su contraseña para entrar antes.
- **Pruebas:** `tests/acceso-db.test.ts` y `tests/e2e/recuperar-y-limites.cjs` (20 comprobaciones, con el correo real en Mailpit).

## Landing pública (diseño aprobado)

- Se reprodujo en `/` el diseño del paquete `Fissa_para_Claude_Landing`: primera pantalla con foto y factura enviada, selector de profesiones, demo en el celular, bloque fiscal, precio con calculadora, preguntas, cierre y pie.
- Se personaliza con `?profesion=`, con estilos encapsulados y las fuentes e imágenes originales.
- «Entrar» y «Crear cuenta» llevan a los flujos reales; el registro recibe la profesión elegida.
- Detalle, diferencias con la referencia y lo que falta confirmar (si los $199 incluyen IVA): `docs/landing.md`.


## Captura rápida de ventas al público

Para quien prefiere registrar lo que cobró sin factura una vez a la semana o al final del mes, en lugar de venta por venta.

- **Dónde:** Facturas → Facturas globales → «Registrar varias ventas» (`/app/facturas/globales/capturar`). También hay un enlace en Facturar al elegir «No quiere factura», y en el artículo de ayuda «El paciente no quiere factura». La pueden usar el titular, los profesionales adicionales y recepción (permiso `facturar`).
- **Cómo:** una tabla donde cada renglón es una venta: fecha, concepto del catálogo (con su precio de lista), cantidad, precio y forma de pago (sin «Todavía no me paga»: una venta sin factura se registra cuando te pagan). La venta nueva repite la fecha, el concepto y la forma de pago de la anterior. El total de cada venta y el de todas se calculan en vivo con el mismo motor que Facturar. Hasta 100 de una vez.
- **Cada venta es su propio registro** (`Factura` en estado `VENTA_PUBLICO`): en la global va como un concepto con su número de ticket (`NoIdentificacion`), como pide la guía del SAT. No se junta un total del mes.
- **Fechas:** solo del periodo de la global que sigue abierto hasta hoy (`diasParaRegistrar` e `instanteDeVenta` en `src/lib/fiscal/periodos.ts`). En mensual, del día 1 a hoy; en diaria, solo hoy. Una venta de un periodo que ya cerró caería en una global ya timbrada, y una futura no existe. Una venta de hoy se guarda con la hora actual; una de un día anterior, a mediodía (hora del centro) de ese día, para que entre en el mes correcto del Resumen.
- **El servidor no confía en la pantalla:** vuelve a decidir cada concepto con el catálogo vigente, revisa la fecha y pasa cada venta por el motor. Si una no pasa, responde «Venta N: …» y no guarda ninguna (todas se guardan en una sola transacción).
- **Solo aparecen los conceptos ya resueltos.** Uno con una pregunta pendiente se resuelve en Facturar o en el catálogo; la pantalla dice cuántos faltan.
- `src/app/app/facturar/conceptos.ts` (nuevo) arma los conceptos decididos por el catálogo para Facturar y para la captura rápida.
- **Pruebas:** `tests/ventas-rapidas.test.ts` (fechas permitidas por periodicidad) y `tests/e2e/ventas-rapidas.cjs` (28 comprobaciones). Cubren: tres ventas con fechas, conceptos y formas de pago distintas; errores en pantalla; el servidor rechaza una fecha alterada a mano sin guardar ninguna; las tres entran en la misma global con su ticket al cerrar el periodo; recepción en el celular sin scroll de lado.

## Rediseño del panel: identidad premium en todo el sistema

La identidad de `Fissa_Premium.html` es el estándar permanente para todo el sistema: panel, administración, cuenta y páginas del paciente. La landing no cambia. Las reglas están en [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md) y en [CLAUDE.md](../CLAUDE.md).

- **Sistema de diseño centralizado:**
  - Tokens, utilidades y animaciones en `src/app/globals.css`.
  - Componentes base en `src/components/ui.tsx`.
  - Componentes del sistema en `src/components/sistema/`: panel, menú de cuenta, avatar, íconos Lucide, tarjeta de cifra, menú por renglón, sello, bienvenida, avisos breves y marco público.
- **Marco del panel:**
  - Barra lateral agrupada (General, Mi consultorio, Finanzas), compactable y con íconos.
  - Ruta superior y avatar con menú de cuenta: Mi perfil, Consultorios, Plan y suscripción, Configuración, Ayuda y Cerrar sesión. Solo muestra lo que el rol puede usar.
  - En el celular hay barra inferior con «Más» y el menú de cuenta sube como hoja inferior.
  - Si hay una captura sin terminar, el menú avisa antes de cerrar sesión.
- **Foto de perfil:** se guarda en la base (`FotoUsuario`) y se sirve solo a su dueño en `/cuenta/foto`. Sin foto se ven las iniciales.
- **Inicio:**
  - Cifras con datos reales: facturado, para apartar, IVA y por cobrar.
  - Gráfica de 3, 6 o 12 meses (`?periodo=`) que nunca inventa meses.
  - Accesos rápidos y pendientes. Cuando no hay pendientes, «Todo al día», con ilustración solo en podología.
  - Últimas facturas con iniciales y menú de acciones.
- **Nueva factura:**
  - Pasos numerados y consultorio arriba. Solo se preselecciona el último usado (cookie `fissa_consultorio`).
  - Vista previa fija en escritorio; en el celular, total siempre visible.
  - Pistas neutras antes de validar y revisión explícita antes de timbrar.
- **Timbrado seguro:**
  - `Factura.operacionId` es único: un doble clic o un reenvío nunca timbra dos veces.
  - Si se pierde la respuesta, la pantalla verifica la operación (`estadoOperacion`) y no vuelve a emitir.
  - El sello girando sale solo si tarda más de 250 ms.
  - La palomita sale solo con la factura TIMBRADA y su UUID, una vez por pestaña.
  - El correo se confirma solo si salió.
- **Mis facturas:**
  - Pestañas con conteo y búsqueda en el servidor (`?q=`: paciente, RFC o folio).
  - Filtro por mes y ZIP del mes elegido.
  - Tabla en escritorio y lista en el celular, con «N de M facturas · Total vigente».
- **Resto de módulos:** encabezados, tarjetas, estados vacíos e íconos unificados:
  - Pacientes con iniciales.
  - Resumen con tarjetas de cifra.
  - Configuración con «Mi perfil».
  - Cuenta con panel de marca en escritorio.
  - Páginas del paciente con marco de link privado.
- **Bienvenida:** 800 ms, solo tras iniciar sesión, con una cookie de un uso. No aparece al recargar, al cambiar de sección ni con movimiento reducido.
- **Pruebas:** `tests/e2e/panel.cjs` (41 comprobaciones) cubre:
  - Bienvenida y menú de cuenta con teclado, Escape, clic afuera, foco y celular.
  - Foto, recepción y revisión.
  - Doble clic, respuesta perdida, operación que nunca llegó y movimiento reducido.
  - Las demás suites se actualizaron a los nombres nuevos del menú y a la revisión (`tests/e2e/facturar-ui.cjs`).

### Por revisar

- No hay «consultorio activo» en la sesión, así que «Cambiar consultorio» del prototipo se resolvió como «Consultorios» (para la titular) y con el selector de consultorio dentro de Nueva factura.
- La campana de notificaciones del prototipo no se incluyó porque aún no hay un sistema de notificaciones.

## Subir la constancia del paciente desde el panel

Muchos pacientes le mandan su constancia al profesional por WhatsApp o correo. Ahora el profesional o recepción la suben en «Capturar yo sus datos» (paciente nuevo) o en la ficha de un paciente, y sus datos se llenan solos para revisarlos y guardarlos.

- **Lectura compartida:** el link del paciente y el panel usan `lecturaParaFormulario` (`src/lib/pacientes/lectura-constancia.ts`), que habla de «tu constancia» o «su constancia» según quién la sube.
- **Privacidad:** el PDF se lee en memoria en nuestro servidor y no se guarda ni se manda a terceros. Es lo mismo que en el link del paciente.
- **Cómo se ve:** al elegir el PDF se lee de inmediato, sin otro botón. Si la constancia trae un solo régimen, queda elegido; si trae varios, solo se ofrecen esos. Avisa si falta algún dato o si el RFC no está activo. Si ese RFC ya es de otro paciente, lo dice en lugar de duplicarlo. La ficha anota «Datos leídos de su constancia».
- Los accesos rápidos de Inicio abren directo la opción elegida en Paciente nuevo (`?modo=captura` o `?modo=link`).
- **Pruebas:** `tests/e2e/bloque-4.cjs` (48 comprobaciones). Cubre un PDF que no es constancia, la lectura automática en un paciente nuevo, el RFC repetido y la actualización de un paciente que ya existe.

## Excel de Mis facturas

- Botón «Excel» en Mis facturas (`/app/facturas/excel`), junto al ZIP. Baja exactamente lo que se ve: misma pestaña (`?ver`), búsqueda (`?q`) y mes (`?mes`). Los filtros viven en `src/lib/facturacion/filtros-lista.ts`, compartidos por la lista y el Excel.
- Un renglón por factura con estas columnas:
  - fecha (hora de la Ciudad de México), folio, estado, paciente o receptor, RFC y consultorio;
  - forma de pago y si es de contado o en parcialidades;
  - subtotal, IVA, ISR e IVA retenidos, total y lo que falta por cobrar;
  - UUID y fecha de cancelación.
- Los montos son números con formato de pesos, así que se pueden sumar. La primera fila queda fija y tiene filtros.
- Trae montos, así que solo lo bajan quienes ven el Resumen (la titular y los profesionales adicionales). Recepción no ve el botón y la ruta no le responde.
- `src/lib/excel/escribir.ts` arma el .xlsx sin dependencias nuevas: es un ZIP de XML hecho con fflate. Los textos nunca se escriben como fórmula. Se probó abriéndolo con openpyxl y LibreOffice.
- **Pruebas:** `tests/excel.test.ts` (3) y 6 comprobaciones nuevas en `tests/e2e/panel.cjs` (47 en total).

## Mis gastos

Sección nueva en Finanzas (`/app/gastos`) para subir los gastos del consultorio y que el Resumen calcule con ellos cuánto apartar.

- **Qué se sube:**
  - XML sueltos o el ZIP de «facturas recibidas» del portal del SAT. Pueden ser hasta 300 facturas o 9 MB a la vez.
  - Del ZIP solo se abren los `.xml` de hasta 4 MB; lo demás se ignora antes de descomprimirlo (`src/lib/gastos/importar.ts`).
  - El archivo no se guarda: solo los datos y su huella.
- **No se cuenta dos veces:** la misma factura (por su UUID) cuenta como «ya estaba subida». Esto vale entre Mis gastos y Mis productos. Una compra subida primero como gasto se puede subir después en Mis productos para identificar sus artículos, y se actualiza en lugar de duplicarse.
- **Se revisa:**
  - Que la factura esté a tu RFC. Si la emitiste tú, dice que va en Mis facturas.
  - Que sea de ingreso: las notas de crédito, los pagos y la nómina no suman.
- **Qué cuenta** (`src/lib/gastos/reglas.ts`, en palabras en la propia pantalla):
  - **Deducible:** pagado con tarjeta o transferencia, o en efectivo hasta $2,000, con un uso de gasto (G01, G03…).
  - **No deducible:** efectivo de más de $2,000 o gasolina en efectivo. No cuenta ni su IVA.
  - **Deducción personal / sin efectos fiscales:** usos D01–D10, S01 o CP01. No suman al consultorio.
  - **A crédito (PPD):** cuenta hasta que se marca «Ya la pagué», y en el mes del pago.
  - **Inversión (I01–I08):** resta su IVA, pero su ISR se deduce en partes: lo calcula el contador.
  - El profesional puede marcar «No es del consultorio» o quitar una factura que subió en Mis gastos.
  - De qué es el gasto (renta, luz, teléfono, gasolina, material…) se toma de la clave del SAT del concepto principal.
- **Resumen:** `datosDelAnio` usa las mismas reglas, así que lo no deducible, lo personal y lo que falta pagar ya no se suma. Las compras anteriores (sin forma de pago guardada) siguen contando igual. El enlace del Resumen lleva a Mis gastos del mismo mes.
- **Explicación en la pantalla:** «¿Para qué sirve subir tus gastos?» dice en palabras que ahí no se factura nada y cómo los gastos bajan el ISR y el IVA, con ejemplo; en RESICO aclara que solo bajan el IVA. Se abre sola en un mes sin gastos y queda cerrada cuando ya hay.
- **Acceso:** la titular y los profesionales adicionales (permiso «resumen»). Recepción no la ve.
- Es un estimado para apartar: no sustituye a un contador.
- **Pruebas:**
  - `tests/gastos.test.ts` (11): reglas, lectura y ZIP.
  - `tests/gastos-db.test.ts` (2): repetidas, RFC ajeno, crédito pagado en otro mes, excluidas y paso a Mis productos.
  - `tests/e2e/mis-gastos.cjs` (28): XML, ZIP, acciones, Resumen, recepción y celular.

## Documento de conocimiento (base del asistente de ayuda)

- `docs/conocimiento-fissa.md` explica en palabras cada parte de Fissa:
  - 5 temas generales: lo básico de facturar en México, la frontera, permisos, seguridad y el plan.
  - 17 pantallas, cada una con su ruta, quién la ve, para qué sirve, qué hay en ella y por qué funciona así.
  - 82 preguntas frecuentes, cada una con «Otras formas» de preguntarla y, cuando aplica, a dónde ir en la app.
- Se escribió leyendo el código (textos de cada pantalla, motor fiscal, permisos, vigencias de links), no de memoria.
- Es la fuente para un asistente que conteste **sin modelo de IA**: busca la pregunta más parecida (título y «Otras formas» pesan más que la respuesta) y responde con ese texto y su enlace. Una prueba rápida con 7 preguntas escritas de forma coloquial acertó la respuesta correcta en primer lugar en las 7.
- `tests/conocimiento.test.ts` revisa la estructura, que no haya preguntas repetidas, que cada ruta e «Ir a» exista en la app y que cada sección del menú tenga su pantalla explicada. CLAUDE.md pide actualizarlo con cada cambio de pantalla.
- El asistente ya existe: es Issa (ver la sección siguiente y `docs/issa.md`).

## Issa, la asistente del panel

- Integrada desde el kit «Issa para Fissa 1.0»: personaje en Canvas 2D y componente `<fissa-issa>`, una sola
  instancia en el layout del panel. Detalle técnico, contrato y pendientes en `docs/issa.md`.
- Computadora: burbuja abajo a la derecha con «Pregúntale a Issa»; celular: botón «Issa» en el 4.º lugar de la
  barra (Inicio, Facturar, Facturas, Issa, Más), con hoja modal desde abajo.
- Contesta sin modelo de IA: busca en `docs/conocimiento-fissa.md` y saca de la base lo facturado del mes y lo
  que te deben, con permisos (recepción no ve importes). Solo orienta y navega: no emite, cancela ni cambia datos.
- Pruebas: `tests/issa.test.ts` y `tests/e2e/issa.cjs` (62 comprobaciones con los casos de 04-Pruebas.md).

## Catálogo completo de productos (edición 2026.12-v2)

- **Sin «Los revisa Fissa» para productos.** El catálogo cubre los productos de las 17 profesiones (18 desde la v3) y lo que no está
  se elige en el catálogo del SAT; ningún producto se queda esperando una revisión.
- **Edición 2026.12-v2** (vigente desde 2026-01-01, superconjunto de la v1): 51 conceptos, 48 perfiles,
  22 productos, 94 plantillas y 141 opciones. Doce familias nuevas (C043–C054):
  - C043 «Otro producto con tasa general (16%)»: destino de cualquier clave sin tasa 0% en el art. 2-A de la LIVA.
  - C044 higiene bucal, C045 material médico desechable, C046 equipo para medir y monitorear, C047 ortopedia y
    soportes, C048 insumos de terapia física, C049 material terapéutico y didáctico, C050 accesorios ópticos,
    C051 accesorios para aparatos auditivos, C052 higiene y cuidado personal: todas al 16%.
  - C053 toallas sanitarias, tampones y copas menstruales: 0% (LIVA art. 2-A, fr. I, inciso j).
  - C054 bebidas distintas de la leche (jugos, aguas, bebidas vegetales): 16% (art. 2-A, fr. I, inciso b, numeral 1).
  - Familias ampliadas: medicinas (C007) por principio activo, cremas (C008), vendas y cintas (C010),
    suplementos (C015, incluye proteína en polvo), alimentos de despensa (C016) y ayudas para caminar (C041).
- **Medicinas por principio activo:** si el nombre coincide con una sustancia del segmento 51 del SAT (sertralina,
  mupirocina, ibuprofeno…), se pide elegirla ahí; luego, el registro sanitario.
- **La clave decide el concepto** (`conceptoDeClave` en `src/lib/compras/identificar.ts`): primero la familia ligada
  a la clave; si no hay, segmento 51 → medicina (salvo suplementos 511919 → C015 y veterinarios → C043), segmento 50
  → alimento (salvo bebidas 5020 → C054, alcohol, tabaco y chicle → C043) y lo demás → C043.
- **Confirmaciones sin expediente:** «no» a registro sanitario, alimento de despensa, lentes graduados o gestión
  menstrual lleva a C043 con la misma clave (16%): nunca se aplica un 0% sin el dato que lo sostiene.
- **Búsqueda en palabras** (`sugerirClaves` en `src/lib/sat/claves.ts`): plural y singular, prefijos, palabras
  juntas («cortaúñas»), nombres comunes de México (glucómetro, baumanómetro, coban, kinesio…) y prioridad a los
  segmentos de salud; lo veterinario baja salvo que se pida.
- **Pantalla:** la pregunta «¿Cómo lo llama el catálogo del SAT?» muestra sugerencias en lista y un buscador
  (acción `buscarClavesSat`, solo lectura). Funciona en Mis productos, en el detalle del producto y en Facturar.
- **Lo que quedó en revisión** con la v1 vuelve a «Por contestar» al abrir Mis productos (`retomarRevisiones`) y su
  expediente se cierra con aviso al profesional.
- **Excel:** `Fissa_catalogo_v1.xlsx` se regeneró con los mismos datos que el JSON (lo comprueba
  `tests/catalogo.test.ts`), con fórmulas, tablas y validaciones extendidas a las filas nuevas.
- **Pendiente de revisar con contador:** libros al 16% (el 0% del art. 2-A es para el editor; la reventa es
  discutible) y el criterio de «comida preparada».
- **Pruebas:** `tests/identificar.test.ts` (31, con un recorrido de 36 productos de todas las profesiones sin
  ninguna revisión), `tests/compras-db.test.ts`, la matriz con un caso por cada concepto nuevo y
  `tests/e2e/catalogo-automatizado.cjs` (24).

## Listo para lanzar: todas las profesiones (edición 2026.12-v3)

- **Edición 2026.12-v3** (superconjunto de la v2): 53 conceptos, 50 perfiles, 22 productos, 103 plantillas,
  147 opciones y 18 profesiones. Nuevo C055 «Estudio o consulta de audiología» (16%), C056 «Otro servicio de
  salud» (16%, con opciones de acupuntura, quiropráctica, obstetricia, homeopatía, valoración y rehabilitación) y
  la profesión OTR «Otra profesión de la salud». Rehabilitación y Audiología ya traen servicios en su plantilla.
- **Servicios sin revisión manual:** ninguna respuesta abre un expediente. C002–C005 y C034 van al 16% sin
  preguntar; la consulta en línea (C014) al 16% (LIVA art. 16); la medición cobrada aparte (C013) al 16% como
  asuntos nutricionales; en imagen (C040) la toma técnica al 16% y el diagnóstico de médico con cédula exento
  (R012). Las respuestas «va dentro» o «la cobra otra persona» quitan el servicio de la lista («No lo ofreces»)
  y «Me equivoqué» lo regresa.
- **«¿Cobras un servicio que no está en la lista?»** reemplaza a «Pedirlo a Fissa»: entra al momento como C056.
- **Alta:** quien solo vende productos (óptica, ortopedia) termina el paso 1 sin precio de servicio si marca
  «Sí» en ¿Vendes productos?. Los formularios ya no se borran tras un error (`enviarSinReiniciar`), y el título
  guardado se sigue viendo.
- **Productos:** equivalentes de nombres comunes (paracetamol → acetaminofén, aspirina, amlodipino…), las
  combinaciones ya no «coinciden» con un solo principio activo y la respuesta de la familia se sugiere por la
  palabra que más coincide («Avena» → cereal o grano, «Vitamina D» → vitamínico, «Guantes de nitrilo» → guantes
  de examen); si dos empatan, no se sugiere ninguna.
- **Recorrido de lanzamiento** (`tests/e2e/profesiones.cjs`): una cuenta nueva por cada una de las 18 profesiones,
  de registrarse a timbrar una factura con servicio y producto, sin errores de página ni de servidor.
- **Barrido de producción:** 50 páginas del panel, 6 de administración y las públicas sin errores. Se corrigió el
  error de hidratación en Deducibles del paciente (un formulario dentro de un párrafo) y el catálogo ya no dice
  «Listo para facturar» a lo que no tiene precio («Falta el precio»).
- **Administración:** «Cambiar contraseña» en el menú de cuenta (`/admin/cuenta`, prueba `tests/e2e/admin-cuenta.cjs`).
- **Por revisar con contador:** toma técnica de imagen al 16% frente al diagnóstico exento, consulta en línea al
  16%, la atención de podología y optometría sin exención, libros al 16% y el criterio de «comida preparada».


## Prueba gratis autónoma y correos del plan

- **Registro sin tarjeta y 30 días exactos:** la prueba acaba a la medianoche (centro de México) del día 30 contando
  el del registro (`finDePrueba` en `src/lib/plan.ts`); antes se redondeaba al fin de mes (31 a 61 días).
- **Sin días extra al terminar la prueba:** los 10 días de gracia solo aplican a quien ya pagó algún mes. Al terminar
  sin pagar la cuenta no se borra: entra, descarga, cancela y registra pagos, pero no hace facturas nuevas
  («Prueba terminada» en administración, `finDePrueba: true` en `EstadoCuenta`).
- **Meses anclados:** cada mes pagado empieza el día en que terminó la prueba (`anclaDe`, `limitesCiclo`,
  `nombreCiclo`: «16 ene – 15 feb 2027»). Con ancla 1 son los meses del calendario, así que las cuentas anteriores
  quedan igual. El uso de timbres y «Cobrado en» siguen por mes del calendario.
- **Aviso en todo el panel:** franja menta con los días que quedan y la fecha; la última semana, aviso ámbar con
  «Ver cómo pagar»; al terminar, aviso de error «Tu prueba gratis terminó».
- **Correos** (`src/lib/plan-avisos.ts` decide, `src/lib/plan-correos.ts` envía): bienvenida al registrarse (con
  `after()`, nunca frena el registro) y la tarea diaria `/api/cron/prueba` (9:10 del centro) a 7 días, el último
  día y al terminar (solo los primeros 3 días). Cada uno se manda una vez por fecha de fin
  (`Profesional.avisosPrueba`); si administración extiende la prueba, vuelven a tocar. Solo el costo ($199), sin IVA.
- **Probar el correo** en `/admin/cuenta`: manda un correo de prueba y dice si el SMTP real está configurado.
- **Una prueba por persona:** al registrarse, un correo que ya tiene cuenta en otra forma (Gmail con puntos,
  cualquier dominio con «+algo», mayúsculas) no abre otra (`correoYaRegistrado`, `src/lib/correo-clave.ts`). Y si
  una cuenta da de alta un RFC (comprobado con su sello) que ya tiene otra cuenta más antigua, esa cuenta nueva no
  tiene prueba: `permisoParaFacturar` responde `RFC_CON_PRUEBA` hasta que pague (`cuentaAnteriorConRfc` en
  `src/lib/plan-datos.ts`). El RFC de pruebas del SAT queda fuera de esta regla.
- **Tope de 30 facturas en la prueba** (`PLAN.limitePrueba`, `permisoParaFacturar` en `src/lib/plan-datos.ts`):
  cuentan las facturas y globales timbradas, aunque se cancelen. Solo aplica en la prueba y sin ningún pago; un pago
  o una cortesía lo quita. Se revisa al abrir Nueva factura, al guardar y también al timbrar (`timbrarBorrador`), así
  que los borradores que esperan los datos del paciente tampoco se lo saltan; rehacer una factura sí se permite.
  Aviso ámbar con 5 o menos y «Ya usaste las 30 facturas de tu prueba gratis» al llegar.
- **Pruebas:** `tests/plan.test.ts`, `tests/plan-db.test.ts` y `tests/e2e/prueba-gratis.cjs` (33 pasos, con Mailpit).
