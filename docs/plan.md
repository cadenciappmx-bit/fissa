# Plan de construcción

Once bloques, en orden; cada uno se termina antes de abrir el siguiente. Todo corre en local hasta el bloque 11.

| # | Bloque | Estado |
| --- | --- | --- |
| 1 | Base: Next.js, base de datos, marca, usuarios y roles | Hecho |
| 2 | Catálogo maestro: importar las dos pestañas de la hoja | Hecho |
| 3 | Alta: tres pasos, consultorios por código postal, zona fronteriza | Siguiente |
| 4 | Pacientes y link con vencimiento, lectura de la constancia | Hecho |
| 5 | Facturar: motor de reglas con simulador de timbrado | Siguiente |
| 6 | Entregar: PDF y XML de prueba, Mailpit, WhatsApp, descargas | Pendiente |
| 7 | Factura global, pagos pendientes con complemento, cancelaciones | Pendiente |
| 8 | Resumen del mes y deducibles del paciente | Pendiente |
| 9 | Ayuda, usuario de recepción, panel de administración, suscripciones | Pendiente |
| 10 | Pruebas: un caso por concepto y regla, más errores | Pendiente |
| 11 | FacturAPI: modo de pruebas y luego producción | Pendiente |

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

- Ligar el link a una factura (el paciente llena sus datos y descarga su factura): bloque 6.
- Regla 22 (impuesto cedular estatal): se mostrará como aviso al facturar, bloque 5.
- Recordatorio de vencimiento de sellos y revisión anual del aviso fronterizo (bloque 9).

- Límite de intentos al entrar y recuperación de contraseña (antes del lanzamiento).
- PWA instalable (manifiesto e íconos) junto con el bloque 6.
