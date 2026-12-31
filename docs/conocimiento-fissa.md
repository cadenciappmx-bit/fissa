# Fissa: todo lo que hace y por qué

Este documento explica cada parte de Fissa en palabras, como se lo explicaría un colega que sabe de impuestos:
qué hace cada pantalla y cada botón, por qué funciona así y las dudas más comunes. Es la fuente del asistente
de ayuda dentro de la app, que contesta buscando aquí: no usa un modelo de inteligencia artificial ni manda
tus preguntas a nadie.

Lo que dice aquí es informativo y no sustituye a un contador.

<!--
Cómo está escrito (el asistente y la prueba tests/conocimiento.test.ts dependen de esto):

- Cada sección empieza con «## Tema: …» (conceptos que sirven en toda la app) o «## Pantalla: …».
- Una pantalla lleva, justo debajo, estas tres líneas:
    Ruta: /app/…           (la dirección dentro de la app; varias separadas por comas)
    Quién la ve: …         (titular, profesional adicional, recepción, paciente o cualquiera)
    Para qué sirve: …      (una frase)
- Después, en este orden y solo si aplican: «### Qué hay en la pantalla», «### Por qué funciona así» y «### Preguntas».
- Cada pregunta es un «#### ¿…?», seguida de una línea «Otras formas: …; …; …» con otras maneras de preguntar lo
  mismo (como lo diría alguien que no sabe de impuestos), luego la respuesta en uno o varios párrafos y, si hay
  a dónde llevar a la persona, una línea final «Ir a: /app/…».
- Frases cortas, sin claves del SAT sin explicar y sin datos de personas reales.
- Si cambias una pantalla, cambia aquí lo que explica. La prueba revisa que cada sección del menú tenga su pantalla.
-->

---

## Tema: Lo básico de facturar en México

### Preguntas

#### ¿Qué es una factura electrónica?
Otras formas: qué es un CFDI; qué es timbrar; qué significa factura timbrada; para qué sirve el XML
Es el comprobante oficial de que alguien te pagó. Su nombre técnico es CFDI. Se arma con tus datos, los de tu
paciente y lo que cobraste, se firma con tus sellos y se manda a un proveedor autorizado por el SAT, que le pone
un folio fiscal único (un código largo llamado UUID). A eso se le llama **timbrar**. Desde ese momento la
factura existe ante el SAT.

Cada factura tiene dos archivos: el **XML**, que es el que vale ante el SAT, y el **PDF**, que es para leerla e
imprimirla. Cuando tu contador te pida tus facturas, lo que necesita son los XML.

#### ¿Por qué tengo que facturar aunque el paciente no me la pida?
Otras formas: tengo que facturar todo; si no me piden factura qué hago; ingresos sin factura; es obligatorio facturar
Porque todo lo que cobras es ingreso y el SAT pide que todo ingreso quede facturado. Si el paciente no quiere
factura a su nombre, esa venta va a una **factura global** a «Público en general», que Fissa hace sola. Así
cumples sin pedirle datos a nadie.
Ir a: /app/facturas/globales

#### ¿Qué son el RFC, el régimen fiscal y el código postal fiscal?
Otras formas: qué es el régimen; qué régimen tengo; qué es el domicilio fiscal; qué datos necesito para facturar
- **RFC:** tu clave de contribuyente. La de una persona tiene 13 caracteres; la de una empresa, 12.
- **Régimen fiscal:** la forma en que pagas impuestos. Para honorarios lo común es *Actividades empresariales y
  profesionales* (612) o *RESICO* (626).
- **Código postal fiscal:** el de tu domicilio registrado ante el SAT.

Los tres vienen en tu **constancia de situación fiscal**, el PDF que descargas del portal del SAT. Al facturar,
el SAT revisa que los datos de tu paciente coincidan exactamente con su constancia; por eso Fissa los lee de ahí.

#### ¿Qué diferencia hay entre el régimen 612 y RESICO?
Otras formas: me conviene resico; qué es resico; régimen de actividades profesionales; 626 o 612
- **612, actividades empresariales y profesionales:** pagas ISR sobre lo que cobras **menos tus gastos** del
  consultorio. Te conviene si tienes gastos fuertes (renta, equipo, material).
- **626, RESICO:** pagas un porcentaje bajo (de 1% a 2.5%) sobre **todo lo que cobras**, sin restar gastos.
  Tiene un tope de $3.5 millones de ingresos al año.

En los dos cobras y declaras IVA igual. Cuál te conviene depende de tus números: decídelo con tu contador.

#### ¿Qué son el IVA exento, el IVA 0% y el IVA 16%?
Otras formas: por qué mi consulta no lleva iva; cuándo se cobra iva; iva exento; tasa cero; mi servicio lleva iva
- **16%:** la tasa general. La mayoría de los servicios y productos la llevan.
- **Exento:** no se cobra IVA. Aplica, por ejemplo, a los servicios médicos que da alguien con título de médico
  (o de cirujano dentista, en lo dental) registrado. Lo que gastas con IVA para ese servicio no se recupera.
- **0%:** sí se considera gravado, pero a tasa cero. Aplica a medicinas de patente y alimentos sin preparar que
  vendes aparte. A diferencia del exento, el IVA de tus compras para eso sí se puede recuperar.
- **8%:** solo en la región fronteriza, con aviso al SAT (ver el tema de la frontera).

En Fissa no eliges el IVA: viene puesto en tu catálogo según tu profesión, tu título y lo que vendes. Si un
servicio depende de algo (por ejemplo, de que tengas título de médico), Fissa te lo pregunta una sola vez.
Ir a: /app/catalogo

#### ¿Qué es el ISR y cuándo lo pago?
Otras formas: qué es isr; cuánto isr pago; pago provisional; cuándo declaro
El ISR es el impuesto sobre lo que ganas. Como persona física con honorarios pagas cada mes un **pago
provisional**: lo de un mes se declara a más tardar el **día 17 del mes siguiente**. En abril del año siguiente
presentas la **declaración anual**, donde se ajusta todo el año. El IVA se declara solo cada mes; no va en la
anual.

Fissa te dice cuánto apartar cada mes en el Resumen mensual. La declaración la presentas tú o tu contador.
Ir a: /app/resumen

#### ¿Qué son las retenciones?
Otras formas: por qué me quitan isr; me descuentan impuestos; factura a empresa; retención de iva; por qué el total es menor
Cuando le facturas a una **empresa** (persona moral), la ley la obliga a quedarse con una parte de tus impuestos
y pagarla al SAT por ti:
- En el régimen 612: **10% de ISR** de tus honorarios y, si el servicio lleva IVA, **dos terceras partes del IVA**.
- En RESICO: **1.25% de ISR** y, si el servicio lleva IVA, dos terceras partes del IVA.
- Si tu servicio va exento de IVA, solo se retiene el ISR.

Por eso el total de esa factura es menor: no es dinero perdido, lo restas de lo que pagas en tu declaración. A
una persona física no se le retiene nada. Fissa las calcula sola cuando el RFC del paciente es de empresa.

#### ¿Qué significa «pago en una sola exhibición» y «pago en parcialidades»?
Otras formas: pue; ppd; pago diferido; me pagan después; pago a plazos; complemento de pago
- **Una sola exhibición (PUE):** ya te pagaron completo al hacer la factura. Es lo normal en consulta.
- **En parcialidades o diferido (PPD):** te van a pagar después o en partes (aseguradoras, convenios). La factura
  queda por cobrar y, por cada pago que recibas, se hace un **comprobante de pago** (complemento de pago) a más
  tardar el día 5 del mes siguiente al pago.

En Fissa no eliges claves: en «Forma de pago» eliges cómo te pagó o «Todavía no me paga», y Fissa pone lo demás.

#### ¿Qué es el uso de la factura?
Otras formas: qué uso de factura elijo; uso cfdi; d01; g03; gastos médicos; para qué la quiere el paciente
Es para qué usará tu paciente la factura. Si la va a deducir en su declaración anual, va como **gastos médicos**
(D01); si es para su negocio, como **gastos en general** (G03). Una empresa no puede usar gastos médicos, y quien
está en RESICO tampoco puede aplicar deducciones personales. Fissa solo te ofrece los usos que el SAT acepta para
cada paciente y le pregunta en palabras, no con claves.

#### ¿Qué son los sellos digitales?
Otras formas: csd; certificado de sello digital; sello digital; cer y key; es lo mismo que la efirma
Son dos archivos (.cer y .key) con su contraseña, con los que se firman tus facturas. Se tramitan gratis en el
portal del SAT con tu e.firma (con el programa Certifica) y duran cuatro años. **No son tu e.firma**: la e.firma
sirve para trámites, no para facturar.

Fissa revisa que la contraseña abra la llave, que sean sellos y no e.firma, que estén vigentes y que sean de tu
RFC. Después los manda directo al proveedor que timbra: Fissa no guarda tu llave ni tu contraseña.
Ir a: /app/alta/datos-fiscales

#### ¿Qué es la constancia de situación fiscal?
Otras formas: csf; cédula fiscal; dónde saco mis datos fiscales; documento del sat con mis datos
Es el PDF del SAT con tu RFC, tu nombre exacto, tu código postal fiscal y tus regímenes. Se descarga del portal
del SAT o se pide en la app del SAT. Tu paciente la necesita para que su factura salga bien: Fissa lee sus datos
de ese PDF para que nadie los escriba a mano, y no lo guarda.

#### ¿Quién hace mi declaración?
Otras formas: fissa declara por mí; fissa paga mis impuestos; necesito contador; fissa presenta la declaración
Fissa no presenta declaraciones ni paga impuestos. Te deja todo listo: tus facturas, cuánto te pagaron, tus
gastos y un estimado de cuánto apartar. La declaración la presentas tú en el portal del SAT o tu contador, que
siempre tiene la última palabra.

---

## Tema: El IVA del 8% en la frontera

### Preguntas

#### ¿Puedo facturar con 8% de IVA en la frontera?
Otras formas: iva frontera; estímulo fronterizo; 8 por ciento; tijuana; región fronteriza norte; frontera sur
Sí, si se cumplen dos cosas: tu consultorio está dentro de la región fronteriza (norte o sur) y ya presentaste
ante el SAT el aviso para aplicar el estímulo. Con eso, lo que iría al 16% se factura al 8%. Lo exento y lo de
tasa 0% no cambian.

Al dar de alta tu consultorio, Fissa detecta por el código postal si está en la región. Te pregunta si ya
presentaste el aviso y te pide el **folio del acuse**, que es tu evidencia. Sin acuse, se factura al 16%. Hay
productos que el SAT excluye del estímulo: en esos Fissa pone el 16% aunque estés en la frontera, y te avisa en la
factura. El estímulo se revisa cada año: el decreto de 2026 fue una prórroga.
Ir a: /app/alta/consultorios

---

## Tema: Quién puede hacer qué (usuarios y permisos)

### Preguntas

#### ¿Qué puede hacer cada persona de mi equipo?
Otras formas: permisos; roles; qué ve recepción; qué puede hacer mi asistente; profesional adicional
- **Titular (dueña o dueño de la cuenta):** todo. Es la única persona que cambia la configuración, los datos
  fiscales, los sellos, los precios del alta, el plan y quién usa la cuenta.
- **Profesional adicional:** factura en tu misma cuenta, cancela, maneja el catálogo y los productos, y ve el
  Resumen, Mis gastos y los deducibles. No cambia la configuración. Cuesta $99 al mes.
- **Recepción:** registra pacientes, les manda su link, hace facturas y ventas al público, y ve los deducibles.
  **No** ve tus impuestos ni montos del Resumen, no cancela y no cambia configuración ni precios. Va incluida.

Si alguien entra a una sección que no le toca, Fissa lo regresa a Inicio con el aviso «Tu usuario no tiene
permiso para entrar a esa sección».
Ir a: /app/configuracion

#### ¿Por qué recepción no ve el Resumen ni Mis gastos?
Otras formas: mi recepcionista no ve el dinero; mi recepción puede ver cuánto gano; ocultar ingresos; recepción no ve impuestos
Porque ahí están tus ingresos, tus gastos y tus impuestos: es información tuya. Recepción solo necesita lo que
usa en el día a día (pacientes y facturas). Tampoco puede descargar el Excel de tus facturas.

---

## Tema: Seguridad y privacidad

### Preguntas

#### ¿Qué hace Fissa con mis datos y los de mis pacientes?
Otras formas: es seguro; guardan mis sellos; privacidad; dónde quedan mis datos; venden mis datos
- Tus sellos (.key y su contraseña) van directo al proveedor que timbra: Fissa no los guarda.
- Las contraseñas se guardan cifradas: nadie en Fissa puede verlas.
- Las llaves para timbrar se guardan cifradas.
- Los links para pacientes son largos, únicos, vencen y sirven una vez.
- La constancia que sube un paciente se lee y no se guarda. Los XML de tus compras y gastos tampoco: solo los
  datos necesarios.
- Fissa no manda documentos ni fotos a terceros sin tu autorización. La foto de una etiqueta en Mis productos
  solo se ve en tu pantalla.

Los detalles están en el aviso de privacidad (para profesionales y para pacientes) y en los términos de uso.
Ir a: /privacidad

#### ¿Por qué me bloqueó la entrada?
Otras formas: no puedo entrar; demasiados intentos; me sacó; cuenta bloqueada
Después de 5 intentos con la contraseña equivocada se pausa la entrada con ese correo unos minutos. Es para que
nadie adivine tu contraseña. Espera un poco o usa «¿Olvidaste tu contraseña?».
Ir a: /recuperar

---

## Tema: Tu plan

### Preguntas

#### ¿Cuánto cuesta Fissa?
Otras formas: precio; costo; cuánto pago; mensualidad; plan; prueba gratis
$199 al mes, con facturas ilimitadas (uso justo de 300 al mes). Cada profesional adicional que factura en tu
cuenta suma $99 al mes; recepción va incluida. Empiezas con 30 días de prueba gratis con hasta 30 facturas: te
registras tú solo, sin tarjeta y sin pagar nada.
Ir a: /app/configuracion#plan

#### ¿Cuánto dura la prueba gratis y qué pasa cuando termina?
Otras formas: prueba gratis; cuántos días me quedan; se acabó mi prueba; terminó la prueba; se borra mi cuenta; días de prueba; cuántas facturas puedo hacer gratis; ya usé mis facturas de prueba; límite de facturas; otra cuenta; mi RFC ya usó la prueba; registrarme otra vez
Dura 30 días contando el día en que te registras (hasta las 11:59 de la noche del día 30, hora del centro de México)
e incluye hasta 30 facturas; cuentan las timbradas, aunque después las canceles. Arriba de cada pantalla ves cuántos
días te quedan, hasta qué fecha y cuántas facturas llevas; la última semana, o cuando te quedan 5 facturas o menos,
el aviso se pone en amarillo. También te llega un correo al registrarte, cuando te quedan 7 días, el último día y
cuando termina.

Si usas las 30 facturas antes de que acabe la prueba, ya no puedes hacer facturas nuevas hasta pagar tu primer mes,
pero todo lo demás sigue abierto. En cuanto Fissa confirma tu pago, se quita el límite.

La prueba es una por persona. Un correo solo abre una cuenta (en Gmail, «juan.perez@gmail.com» y
«juanperez+algo@gmail.com» son el mismo correo), y si das de alta un RFC que ya tuvo su prueba en otra cuenta, para
facturar en la nueva tienes que pagar tu plan. Si crees que es un error, escríbenos a ayuda@fissa.mx.

Al terminar no se borra nada: puedes entrar, ver y descargar tus facturas, registrar pagos de tus pacientes y
cancelar. Lo único que ya no puedes es hacer facturas nuevas hasta que pagues tu primer mes; en cuanto Fissa
confirma tu pago, sigues donde te quedaste. La prueba no tiene días extra.
Ir a: /app/configuracion#plan

#### ¿Desde qué día cuenta mi mes pagado?
Otras formas: cuándo empieza mi mes; fecha de corte; día de pago; periodo pagado; mes de servicio
Tu primer mes empieza el día en que terminó tu prueba y cada mes va hasta el día anterior del mes siguiente. Por
ejemplo, si tu prueba terminó el 16 de enero, tu mes va del 16 de enero al 15 de febrero. En Configuración → Plan
ves hasta qué día está pagado y tus pagos con sus fechas.
Ir a: /app/configuracion#plan

#### ¿Cómo pago mi plan y qué pasa si no pago?
Otras formas: cómo pago; transferencia; se venció mi plan; no puedo facturar; días de gracia
Se paga por transferencia: en Configuración ves los datos (banco, CLABE y a nombre de quién) y registras tu pago
con el mes, el monto y la referencia o rastreo. Fissa lo confirma en un día hábil.

Si ya pagaste algún mes y se te pasa la fecha, tienes 10 días de gracia para seguir facturando. Después (o al
terminar la prueba gratis sin pagar) ya no se pueden hacer facturas nuevas hasta pagar, pero tu cuenta y tus datos
se quedan: siempre puedes entrar, descargar tus facturas, registrar pagos de tus pacientes y cancelar.
Ir a: /app/configuracion#plan

---

## Pantalla: Crear cuenta, entrar y recuperar la contraseña
Ruta: /registro, /entrar, /recuperar, /invitacion/[token]
Quién la ve: cualquiera
Para qué sirve: Abrir tu cuenta, entrar a ella o recuperar el acceso.

### Qué hay en la pantalla
- **Crea tu cuenta:** eliges a qué te dedicas, tu nombre, tu correo y una contraseña de al menos 8 caracteres, y
  aceptas el aviso de privacidad y los términos de uso. Con tu profesión te proponemos tus servicios. No pide
  tarjeta: empiezas tu prueba gratis de 30 días y te llega un correo de bienvenida con la fecha en que termina.
- **Entra a tu cuenta:** correo y contraseña. Abajo están «¿Olvidaste tu contraseña?» y «Crea una».
- **Recuperar:** escribes tu correo y te llega un link para poner una contraseña nueva.
- **Invitación:** si alguien te invitó a su cuenta, el link del correo te deja crear tu contraseña.

### Por qué funciona así
Al entrar ves una bienvenida breve y llegas a Inicio. El link para recuperar la contraseña vence en una hora y
sirve una vez; el de una invitación vence en 7 días. Al cambiar tu contraseña se cierran tus sesiones en los
demás aparatos, por si alguien más la tenía.

### Preguntas

#### Olvidé mi contraseña, ¿qué hago?
Otras formas: no recuerdo mi contraseña; recuperar contraseña; cambiar contraseña sin entrar; no me llega el correo
En la pantalla de entrar toca «¿Olvidaste tu contraseña?» y escribe tu correo. Te llega un link para escribir
una nueva; vence en una hora y sirve una vez. Si no llega, revisa la carpeta de spam. Si estás dentro y la
quieres cambiar, hazlo en Configuración → Tu contraseña.
Ir a: /recuperar

#### ¿Mi recepción puede entrar con mi usuario?
Otras formas: compartir contraseña; mi asistente usa mi cuenta; varias personas en una cuenta
Mejor no: cada persona debe tener su propio usuario. Invítala desde Configuración → Quién usa tu cuenta y entra
con su correo y su contraseña. Así ve solo lo que le toca y sabes quién hizo cada cosa.
Ir a: /app/configuracion

---

## Pantalla: El panel (menú y cuenta)
Ruta: /app
Quién la ve: titular, profesional adicional, recepción
Para qué sirve: Moverte entre las secciones de Fissa.

### Qué hay en la pantalla
- **Menú lateral** (en computadora), por grupos:
  - *General:* Inicio, Nueva factura y Mis facturas.
  - *Mi consultorio:* Pacientes, Catálogo y Productos.
  - *Finanzas:* Resumen mensual, Mis gastos y Deducibles.
  - Abajo: Configuración y Ayuda.
  Cada persona ve solo lo que su usuario puede usar.
- **Botón para encoger el menú:** lo deja solo con íconos para tener más espacio.
- **Ruta de arriba** (por ejemplo «Finanzas › Mis gastos»): te dice dónde estás.
- **Tu nombre y foto, arriba a la derecha:** abre el menú de cuenta con Mi perfil, Consultorios, Plan y
  suscripción (solo la titular) y Cerrar sesión. Si tienes una captura sin terminar, te avisa antes de salir.
- **En el celular:** una barra abajo con Inicio, Facturar, Facturas, Issa y Más. «Más» abre el resto del menú.
- **Issa:** tu asistente. En computadora es la burbuja de abajo a la derecha; en el celular, el botón «Issa» de la
  barra. Contesta dudas de Fissa y te dice cuánto llevas facturado, sin salir de la pantalla en la que estás.
- **Aviso de tu plan, arriba de cada pantalla:** en la prueba gratis, cuántos días te quedan, hasta qué fecha y
  cuántas de tus 30 facturas llevas («Ver mi plan»); la última semana o con 5 facturas o menos, en amarillo con «Ver
  cómo pagar». Si usaste las 30 facturas, la prueba terminó o tu mes venció, te dice que ya no puedes hacer facturas
  nuevas y que tu cuenta y tus datos se quedan.

### Preguntas

#### No veo una sección del menú, ¿por qué?
Otras formas: no me aparece resumen; falta una opción; desapareció el menú; no veo configuración
Cada usuario ve solo lo que puede usar. Recepción no ve Catálogo, Productos, Resumen ni Mis gastos; un profesional
adicional no cambia la configuración. Si necesitas algo que no ves, pídeselo a la titular de la cuenta.

#### ¿Quién es Issa?
Otras formas: qué es issa; el asistente; la burbuja verde; con quién hablo; issa es inteligencia artificial
Issa es la asistente de Fissa. Busca tu duda en esta guía de Fissa y te contesta con el texto de aquí, con un botón
para ir a la pantalla que sirve. Si le preguntas cuánto facturaste o cuánto te deben, lo saca de tus facturas en
Fissa, con los permisos de tu usuario: recepción no ve importes. No usa un modelo de inteligencia artificial, no
manda tus preguntas a nadie y no las guarda. Tampoco hace facturas, ni cancela, ni cambia datos: para eso te lleva a
la pantalla, donde tú revisas y confirmas. Si algo no está en la guía, te lo dice; en dudas de impuestos te manda
con tu contador. Al cerrar sesión, la conversación se borra.
Ir a: /app/ayuda

---

## Pantalla: Tu alta (preparar la cuenta)
Ruta: /app/alta, /app/alta/profesion, /app/alta/consultorios, /app/alta/datos-fiscales
Quién la ve: titular
Para qué sirve: Dejar lista tu cuenta para facturar en tres pasos.

### Qué hay en la pantalla
- **Paso 1, profesión y precios:**
  - *Tu profesión:* con ella te proponemos tus servicios. Si la tuya no está en la lista, elige «Otra profesión de
    la salud» y agrega tus servicios con su nombre. Tu título y tu cédula deciden si un servicio puede ir
    exento de IVA. Puedes elegir título (médico, cirujano dentista, otra licenciatura o sin título) y escribir tu
    cédula, que sirve para que tus pacientes deduzcan.
  - *Tus servicios:* pones tus precios y quitas lo que no ofreces. «Mis precios ya incluyen IVA» indica si el
    precio es lo que paga el paciente. Cada servicio tiene «Nombre en tu factura», «Precio», «Favorito» y «Lo
    ofrezco».
  - *Una pregunta por servicio:* si un servicio depende de algo (por ejemplo, si una medición va dentro de la
    consulta), se pregunta aquí una sola vez. Si tu respuesta es que no lo cobras aparte o que lo factura otra
    persona, se quita de tu lista para no cobrarlo dos veces.
  - *¿Vendes productos?:* si dices que sí, después los traes en Mis productos. Si solo vendes productos (una
    óptica, una ortopedia), marca «Sí» y puedes seguir sin poner precio a ningún servicio.
- **Paso 2, consultorios:** nombre, código postal, municipio (opcional), serie (una letra por consultorio) y
  siguiente folio. Si estás en la frontera, la pregunta del aviso y el folio del acuse.
- **Paso 3, datos fiscales y sellos:** régimen fiscal, código postal de tu domicilio fiscal, tu nombre como
  aparece en tu constancia, y tus sellos: certificado (.cer), llave privada (.key) y su contraseña.

### Por qué funciona así
Lo que guardas se queda aunque salgas a la mitad. El código postal del consultorio va en cada factura como
«lugar de expedición» y decide si te toca el 8% de la frontera. La serie y el folio distinguen las facturas de
cada consultorio; si ya facturabas con otra herramienta, sigue tu numeración. Tus datos fiscales deben
coincidir con tu constancia porque el SAT los compara. Por seguridad, si algo falla en el paso 3 tienes que
volver a elegir tus archivos y tu contraseña.

### Preguntas

#### ¿Qué necesito para empezar a facturar?
Otras formas: primeros pasos; cómo empiezo; configurar mi cuenta; qué me falta para facturar
Tres cosas: tu profesión con tus precios, al menos un consultorio con su código postal y tus datos fiscales con
tus sellos digitales. En Inicio ves los pasos que te faltan; mientras no termines, Nueva factura te manda a
«Terminar mi alta». Si eres recepción o profesional adicional, la titular tiene que terminar estos pasos.
Ir a: /app/alta

#### ¿Mis precios llevan IVA incluido?
Otras formas: precio con iva; precio antes de iva; el iva se suma; cuánto paga el paciente
Tú decides. Si marcas «Mis precios ya incluyen IVA», el precio es lo que paga el paciente y Fissa separa el IVA
dentro de él. Si lo desmarcas, el precio es antes de IVA y el IVA se suma encima. En un servicio exento da igual:
no lleva IVA.
Ir a: /app/alta/profesion

#### ¿Para qué sirve la cédula profesional?
Otras formas: cédula; título profesional; mi servicio exento; mis pacientes no pueden deducir
Para dos cosas. Algunos servicios van exentos de IVA solo si los da alguien con título de médico (o cirujano
dentista) y cédula. Y para que tus pacientes deduzcan tus consultas en su declaración, quien las da debe tener
título registrado: si falta tu cédula, Fissa te avisa al facturar.
Ir a: /app/alta/profesion

#### Tengo varios consultorios, ¿cómo lo manejo?
Otras formas: dos consultorios; atiendo en varios lugares; serie por consultorio; cambiar de consultorio
Da de alta cada lugar con su código postal y su serie (una letra distinta). Al facturar eliges arriba en qué
consultorio estás: de eso dependen la serie, el folio y el IVA (por ejemplo, si uno está en la frontera). Los
editas o agregas en Consultorios, desde el menú de tu cuenta.
Ir a: /app/alta/consultorios

#### Me dice que mis sellos son una e.firma, ¿qué hago?
Otras formas: error en sellos; contraseña incorrecta; sellos vencidos; no acepta mi key
Subiste los archivos de tu e.firma, que no sirven para facturar. Tramita tus sellos digitales (CSD) en el portal
del SAT con el programa Certifica: te da un .cer, un .key y la contraseña que tú elijas. Si dice que la
contraseña no abre la llave, revisa que sea la de los sellos y no la de tu e.firma. Si vencieron, tramita unos
nuevos y súbelos aquí.
Ir a: /app/alta/datos-fiscales

---

## Pantalla: Inicio
Ruta: /app
Quién la ve: titular, profesional adicional, recepción
Para qué sirve: Ver de un vistazo cómo va tu mes y qué tienes pendiente.

### Qué hay en la pantalla
- **Saludo y «Nueva factura»:** el botón principal para facturar.
- **Antes de tu primera factura:** mientras no termines tu alta, una lista con lo que falta (precios,
  consultorios, datos fiscales y sellos).
- **Tarjetas del mes:** Para apartar (impuestos estimados, con «Ver desglose»), IVA que cobraste, Por cobrar y
  Ventas al público que esperan la factura global.
- **Gráfica de tus ingresos:** de los últimos 3, 6 o 12 meses.
- **Accesos rápidos:** Agregar paciente, Pedir datos fiscales, Registrar ventas al público y Descargar mes.
- **Pendientes:** lo que espera por ti (facturas por timbrar, pagos por registrar…). Si no hay nada: «Todo al día».
- **Últimas facturas:** con «Ver todas».

### Preguntas

#### ¿Qué significa «Para apartar» en Inicio?
Otras formas: cuánto debo guardar; para apartar; cuánto voy a pagar de impuestos
Es un estimado de cuánto guardar este mes para tu ISR y tu IVA, con lo que te pagaron y tus gastos. El detalle
está en el Resumen mensual («Ver desglose»). No sustituye a tu contador.
Ir a: /app/resumen

#### ¿Por qué no coincide lo que facturé con lo que me pagaron?
Otras formas: facturado contra cobrado; mis ingresos no cuadran; por cobrar
Porque como persona física pagas impuestos sobre lo que **te pagaron** en el mes, no sobre lo facturado. Una
factura «Todavía no me paga» cuenta hasta que registras el pago. Lo que te deben lo ves en «Por cobrar».
Ir a: /app/facturas?ver=cobrar

---

## Pantalla: Nueva factura
Ruta: /app/facturar
Quién la ve: titular, profesional adicional, recepción
Para qué sirve: Hacer una factura en dos clics con el IVA, el uso y las retenciones puestos solos.

### Qué hay en la pantalla
- **Consultorio:** arriba eliges en qué consultorio estás (si tienes varios). Si tiene el estímulo fronterizo,
  aparece «IVA 8%».
- **Paso 1, Paciente:** búscalo por nombre o RFC. Cada paciente dice «Datos fiscales completos» o «Faltan datos».
  También están «Paciente nuevo» y «No quiere factura» (venta al público).
- **Paso 2, Conceptos:** tu servicio favorito ya aparece. Toca un concepto para agregarlo, cambia la cantidad o el
  precio, o usa «Otro producto» para uno que no está en tu catálogo. Si un concepto necesita una respuesta, se
  pregunta ahí mismo.
- **Paso 3, Forma de pago:** Efectivo, Tarjeta de débito, Tarjeta de crédito, Transferencia, Cheque o «Todavía no
  me paga».
- **Paso 4, Uso de la factura:** viene de los datos del paciente; cámbialo solo si te lo pidió.
- **Vista previa (a la derecha):** subtotal, IVA, retenciones si paga una empresa y total, con los avisos.
- **Mandársela por correo a…:** palomita para enviarla al correo del paciente al timbrar.
- **Botón principal:** «Revisar factura», o «Guardar y pedirle sus datos» si al paciente le faltan datos, o
  «Registrar venta» si es venta al público.
- **Revisa antes de timbrar:** un resumen final con «Seguir editando» y «Timbrar factura».

### Por qué funciona así
Una factura timbrada solo se corrige cancelándola, por eso siempre hay una revisión antes de timbrar. Al timbrar
ves «Timbrando factura… El SAT la está sellando» y solo cuando el proveedor confirma el folio fiscal aparece
«Factura timbrada»: nunca antes. Si se pierde la conexión, Fissa verifica si la factura ya existía en lugar de
timbrar otra; un doble clic no crea dos facturas.

Los avisos de la vista previa son de dos tipos: los que **impiden** timbrar (falta el precio, faltan tus sellos,
falta resolver un concepto) y los **informativos**, que te explican algo (por ejemplo, que pagado en efectivo tu
paciente no lo podrá deducir).

### Preguntas

#### ¿Cómo hago una factura?
Otras formas: cómo facturo una consulta; facturar; hacer factura; timbrar; emitir factura; crear factura
En Nueva factura: eliges el consultorio, al paciente y lo que le cobras (tu servicio más común ya está puesto),
dices cómo te pagó y tocas «Revisar factura». Revisas el resumen y tocas «Timbrar factura». Si el paciente tiene
correo, le llega sola; si no, la compartes por WhatsApp o con un link desde el detalle.
Ir a: /app/facturar

#### El paciente quiere factura pero no trae sus datos
Otras formas: no tiene su rfc; le falta el rfc; me faltan sus datos; no trae su constancia; facturar sin datos; mandar link al paciente
Elige al paciente (o créalo solo con su nombre) y factura como siempre. El botón dice «Guardar y pedirle sus
datos»: Fissa guarda la factura y te da un link para él. Cuando llene sus datos en su celular, la factura se
timbra sola y, si deja su correo, le llega ahí.
Ir a: /app/facturar

#### El paciente no quiere factura, ¿qué hago?
Otras formas: venta sin factura; no pide factura; público en general; ticket
Elige «No quiere factura». Queda como venta al público y entra sola en tu factura global al cierre del periodo.
Se registra cuando te pagan, así que no puede ser «Todavía no me paga». ¿Tienes varias? Usa «Registrar varias
ventas».
Ir a: /app/facturas/globales/capturar

#### ¿Por qué me aparece retención de ISR?
Otras formas: me quita isr; retención; el total sale menos; factura a empresa
Porque el RFC de tu paciente es de una empresa, y la ley la obliga a retenerte parte de tus impuestos (10% de ISR
en el régimen 612 o 1.25% en RESICO, más dos terceras partes del IVA si el servicio lo lleva). A una persona
física no se le retiene nada. Ver «¿Qué son las retenciones?».

#### ¿Por qué mi consulta sale sin IVA?
Otras formas: no me cobra iva; iva exento; consulta exenta; por qué no lleva iva
Porque en tu catálogo ese servicio va exento: por ejemplo, la consulta de alguien con título de médico. Lo decide
el catálogo con tu profesión, tu título y tus respuestas; tú no eliges el IVA. Si crees que no es correcto, en
Catálogo toca «Por qué se clasificó así».
Ir a: /app/catalogo

#### Vendo un producto y no sé su clave del SAT
Otras formas: clave del sat; código del producto; crema; plantillas; producto nuevo; otro producto
No necesitas saberla. En la factura usa «Otro producto» y escribe el nombre como lo dices tú. Fissa propone
cómo lo registra el SAT y con qué IVA. Mejor aún: trae tus productos desde las facturas de tus proveedores en
Mis productos, y la siguiente vez no te pregunta nada.
Ir a: /app/productos

#### ¿Por qué la consulta y el producto van en renglones separados?
Otras formas: servicio y producto juntos; dos renglones; mezclar consulta y medicina
Porque cada uno lleva su propio IVA: la consulta puede ir exenta y la medicina al 0% o al 16%. Lo que usas
dentro de la consulta (gasas, guantes) no se cobra aparte: va en el precio del servicio.

#### ¿Por qué me avisa que pagado en efectivo no es deducible?
Otras formas: pago en efectivo; el paciente no puede deducir; efectivo deducible
Porque las deducciones personales de tus pacientes (sus gastos médicos) solo cuentan si pagaron con tarjeta,
transferencia o cheque. Puedes facturar en efectivo igual; el aviso es para que se lo digas a tu paciente.

#### Dice «Estamos verificando el estado de tu factura», ¿qué pasa?
Otras formas: se quedó cargando; no sé si se timbró; perdí la conexión al timbrar; no pudimos confirmar tu factura
Se perdió la respuesta del timbrado y Fissa está revisando si la factura se alcanzó a crear. Si se creó, te
lleva a ella sin timbrar otra. Si dice «No pudimos confirmar tu factura», revisa tu conexión y vuelve a
intentarlo: nunca se timbra dos veces la misma operación.

#### ¿Qué hago si la factura dice que falta resolver un concepto?
Otras formas: falta algo en el concepto; bloqueo; no me deja timbrar; falta un dato
Algunos servicios o productos necesitan una respuesta tuya (por ejemplo, si tienes título de médico o qué dice
el empaque) o que Fissa los revise. El aviso dice qué falta y te lleva a resolverlo. Mientras Fissa revisa algo,
puedes seguir facturando lo demás.

---

## Pantalla: Mis facturas
Ruta: /app/facturas
Quién la ve: titular, profesional adicional, recepción
Para qué sirve: Consultar, compartir y descargar tus facturas.

### Qué hay en la pantalla
- **Pestañas:** Todas, Timbradas, Por timbrar, Por cobrar, Ventas al público y Canceladas.
- **Buscar:** por paciente, RFC o folio.
- **Mes:** «Todos los meses» o un mes en particular.
- **Descargar ZIP:** todas las facturas de lo que estás viendo, en XML y PDF.
- **Descargar en Excel:** una hoja con una fila por factura (solo titular y profesional adicional).
- **Facturas globales** y **Nueva factura**, arriba.
- **Lista:** paciente, folio, fecha, estado y total. El menú «…» de cada factura tiene ver, PDF y XML.
- **Total vigente:** la suma de lo que estás viendo, sin las canceladas.

### Preguntas

#### ¿Cómo le mando mis facturas a mi contador?
Otras formas: zip del mes; descargar xml; contabilidad; facturas del mes; contador
En Mis facturas elige el mes y toca «ZIP»: lleva todas tus facturas timbradas, las globales y los comprobantes de
pago, en XML y PDF. También puedes descargarlo desde el Resumen mensual o desde Inicio («Descargar mes»).
Ir a: /app/facturas

#### ¿Qué trae el Excel de facturas?
Otras formas: exportar; excel; hoja de cálculo; reporte de facturas
Exactamente lo que estás viendo (misma pestaña, búsqueda y mes), con una fila por factura: fecha, folio, estado,
paciente o receptor, RFC, consultorio, forma de pago, si es de contado o en parcialidades, subtotal, IVA, ISR e IVA
retenidos, total, lo que falta por cobrar, folio fiscal y fecha de cancelación. Los montos se pueden sumar.
Recepción no lo ve.
Ir a: /app/facturas

#### ¿Qué significan los estados de las facturas?
Otras formas: por timbrar; timbrada; cancelada; venta al público; estado de la factura
- **Timbrada:** ya existe ante el SAT.
- **Por timbrar:** guardada, esperando algo (por ejemplo, que el paciente llene sus datos con su link).
- **Venta al público:** irá en tu factura global.
- **Cancelada:** se canceló ante el SAT.
- **Falta $…:** una factura a plazos con saldo por cobrar.
- **Cancelación pendiente:** esperando que el paciente acepte la cancelación.

---

## Pantalla: Detalle de una factura
Ruta: /app/facturas/[id]
Quién la ve: titular, profesional adicional, recepción
Para qué sirve: Ver una factura, entregarla, registrar pagos o cancelarla.

### Qué hay en la pantalla
- **Ver PDF y Descargar XML.**
- **Entregar la factura:** Descargar PDF, Por WhatsApp o con un link, y Por correo.
- **Para / Pago y uso / Conceptos:** a quién, cómo se pagó, para qué, y cada renglón con su precio sin IVA.
- **Totales:** subtotal, IVA, retenciones y total.
- **Pagos:** si es a plazos, los pagos registrados con su comprobante (PDF, XML, mandar por correo) y
  «Registrar un pago» (cuánto, cuándo, cómo).
- **Avisos** de la factura.
- **Cancelar esta factura** (no para recepción).
- Si era una venta al público: **«¿Al final sí quiere factura?»** para facturarla a nombre de un paciente.
- Si le faltan datos al paciente: «Crear link» y «Compartir por WhatsApp».

### Por qué funciona así
El link de descarga que le llega al paciente funciona 90 días. Cada pago que registras timbra el comprobante de
pago que pide el SAT; debe hacerse a más tardar el día 5 del mes siguiente al pago, y si se pasa, Fissa te avisa
para la próxima vez.

### Preguntas

#### ¿Cómo le comparto la factura al paciente?
Otras formas: mandar factura; whatsapp; reenviar; correo; link de la factura; no le llegó
En el detalle, en «Entregar la factura»: por correo (si tiene uno guardado le llegó sola al timbrar), por
WhatsApp o con un link donde descarga el PDF y el XML durante 90 días. Si el correo no salió, puedes reenviarlo
sin volver a timbrar.

#### Me pagaron una factura que estaba pendiente, ¿qué hago?
Otras formas: registrar pago; me pagaron después; abono; complemento de pago; pago parcial
Abre la factura y usa «Registrar un pago»: dices cuánto, cuándo y cómo te pagaron. Fissa timbra el comprobante de
pago y se lo puede mandar al paciente. Hazlo a más tardar el día 5 del mes siguiente al pago. Si te pagan en
partes, registra cada una.
Ir a: /app/facturas?ver=cobrar

#### ¿Cómo cancelo o corrijo una factura?
Otras formas: cancelar factura; me equivoqué; corregir factura; rehacer; factura con error; sustituir
Abre la factura y elige «Cancelar esta factura». Te preguntamos por qué:
- **Tiene un error y la voy a rehacer:** Nueva factura se abre con sus datos, corriges y timbras; la original se
  cancela sola en cuanto se timbra la nueva.
- **Tiene un error y no la voy a rehacer:** por ejemplo, si se hizo dos veces o al paciente equivocado.
- **La consulta o la venta no se hizo:** se facturó por adelantado y no se llevó a cabo.

Recepción no puede cancelar.

#### ¿Por qué dice «Cancelación pendiente»?
Otras formas: no se cancela; el paciente tiene que aceptar; cancelación en proceso
Algunas cancelaciones necesitan que tu paciente las acepte en el buzón tributario del SAT (por ejemplo, las de más
de $1,000 que no son del mismo día o el siguiente). Mientras tanto la factura sigue vigente. Si la rechaza, sigue
vigente.

#### ¿Por qué no puedo cancelar una factura con pagos?
Otras formas: no me deja cancelar; tiene pagos registrados
Porque sus comprobantes de pago dependen de ella. Primero cancela los pagos registrados y luego la factura.

#### Hice una venta al público y luego me pidió factura
Otras formas: al final sí quiere factura; sacar de la global; facturar una venta
Abre la venta y en «¿Al final sí quiere factura?» elige al paciente. Fissa le hace su factura y la saca de la
global. Si la global ya se había timbrado, se vuelve a hacer con las demás ventas.

---

## Pantalla: Facturas globales y ventas al público
Ruta: /app/facturas/globales, /app/facturas/globales/capturar
Quién la ve: titular, profesional adicional, recepción
Para qué sirve: Juntar lo que cobraste sin factura en una factura a «Público en general».

### Qué hay en la pantalla
- **En curso:** las ventas al público que esperan su factura global.
- **Registrar varias ventas:** una tabla para meter muchas ventas de una vez, cada una con su consultorio, fecha,
  concepto, cantidad, precio y cómo te pagaron. «+ Agregar otra venta» suma una fila.
- **¿Cada cuánto se hace?:** Diaria, Semanal (lunes a domingo), Quincenal (1 al 15 y 16 a fin de mes) o Mensual.
- **Hechas:** las facturas globales timbradas, con su PDF y XML.
- Si una no se pudo timbrar, **«Volver a intentar»**.

### Por qué funciona así
Fissa hace la factura global y la timbra sola al cierre de cada periodo, a nombre de «Público en general»
(RFC genérico XAXX010101000), con cada venta como un ticket dentro, como pide el SAT. Puedes registrar ventas con
fecha del periodo en curso hasta hoy. Regístralas antes de que cierre: lo que capturas después cae en la global
siguiente y en otro mes de tus impuestos.

### Preguntas

#### ¿Qué es la factura global?
Otras formas: factura global; público en general; ventas sin factura; xaxx
Es una sola factura que junta las ventas de quienes no pidieron factura, a nombre de «Público en general». Con
ella esos ingresos quedan facturados sin pedirle datos a nadie. Fissa la hace sola al cierre del periodo que
elijas.
Ir a: /app/facturas/globales

#### ¿Tengo que registrar cada venta el mismo día?
Otras formas: registrar ventas al final; capturar al final del mes; captura rápida; varias ventas juntas
No. Puedes registrarlas juntas cuando te acomode con «Registrar varias ventas», siempre antes de que cierre el
periodo. Lo que registras después del cierre cae en la siguiente global y en otro mes de tus impuestos.
Ir a: /app/facturas/globales/capturar

#### ¿Tengo que facturar lo que me pagan en efectivo?
Otras formas: efectivo sin factura; ventas en efectivo; tengo que declarar el efectivo
Sí: todo lo que cobras es ingreso, sin importar cómo te paguen. Si el paciente no pide factura, regístralo como
venta al público y entra en la global.

---

## Pantalla: Pacientes
Ruta: /app/pacientes, /app/pacientes/nuevo, /app/pacientes/[id]
Quién la ve: titular, profesional adicional, recepción
Para qué sirve: Guardar los datos fiscales de tus pacientes para la siguiente factura.

### Qué hay en la pantalla
- **Lista:** cada paciente con «Listo para facturar» o «Faltan datos», y la búsqueda por nombre o RFC.
- **Nuevo paciente:** dos caminos:
  - *Mandarle un link:* el paciente sube su constancia o escribe sus datos desde su celular.
  - *Capturar yo sus datos:* si te mandó su constancia o ya tienes su RFC, régimen y código postal. Aquí puedes
    **subir su constancia (PDF)** y los datos se llenan solos.
- **Ficha del paciente:** sus datos, «Facturarle», «Deducibles», el link para el paciente (con WhatsApp y código
  QR), «Cancelar link» y «Borrar paciente».

### Por qué funciona así
El SAT compara el RFC, el nombre, el código postal y el régimen de tu paciente con su constancia; si uno no
coincide, la factura no se timbra. Por eso lo mejor es leerlos de su constancia. Un RFC solo puede estar en un
paciente: si ya existe, Fissa te lo dice en lugar de duplicarlo. El RFC genérico de público en general no se usa
para pacientes.

### Preguntas

#### ¿Cómo agrego a un paciente?
Otras formas: nuevo paciente; registrar paciente; dar de alta paciente; capturar paciente
En Pacientes → Nuevo paciente. Si tienes su constancia en PDF, elige «Capturar yo sus datos» y súbela: sus datos
se llenan solos para que los revises. Si no la tienes, «Mandarle un link» para que él los llene desde su
celular.
Ir a: /app/pacientes/nuevo

#### ¿Cómo funciona el link para el paciente?
Otras formas: cómo pido los datos del paciente; pedir datos fiscales; link; enlace; qr; whatsapp; mandarle el link; el link no abre; venció el link
Desde la ficha del paciente creas su link y eliges cuánto dura: 1, 3, 7 o 30 días. Sirve una sola vez y solo
hay uno vigente por paciente. Se lo mandas por WhatsApp, lo copias o le enseñas el código QR en el consultorio.
El paciente sube su constancia (o escribe sus datos), los revisa y confirma. Si había una factura esperando, se
timbra sola en ese momento. Si el link venció, crea uno nuevo: el anterior deja de funcionar.
Ir a: /app/pacientes/nuevo?modo=link

#### El paciente me mandó su constancia por WhatsApp, ¿la subo yo?
Otras formas: subir constancia; tengo su pdf; leer constancia; me mandó su cédula fiscal
Sí. En Nuevo paciente → «Capturar yo sus datos», o en la ficha de un paciente que ya existe, toca «Subir
constancia» y elige el PDF. Fissa lee su RFC, nombre, código postal y régimen; revísalos y guarda. El PDF no se
guarda. Si es una foto o un escaneo, escribe los datos a mano.
Ir a: /app/pacientes/nuevo

#### ¿Por qué dice «RFC repetido»?
Otras formas: rfc duplicado; ya existe el paciente; dos pacientes con el mismo rfc
Porque ese RFC ya está en otro paciente. Usa el que ya existe (puedes actualizar sus datos) en lugar de crear otro.

#### ¿Puedo facturarle a la empresa o aseguradora del paciente?
Otras formas: factura a empresa; aseguradora; persona moral; facturar a nombre de la empresa
Sí: regístrala como paciente con el RFC y los datos de su constancia. Fissa reconoce que es empresa (RFC de 12
caracteres), calcula las retenciones y solo ofrece los usos que le corresponden. Si te paga después, usa «Todavía
no me paga» y registra el pago cuando llegue.

---

## Pantalla: Catálogo
Ruta: /app/catalogo
Quién la ve: titular, profesional adicional
Para qué sirve: Tus servicios y productos con su precio, listos para facturar.

### Qué hay en la pantalla
- **Tus servicios y productos:** cada uno con precio, «Favorito» (aparece primero al facturar) y «Lo ofrezco».
- **Falta algo:** los que necesitan una respuesta tuya, con la pregunta en palabras.
- **Falta el precio:** ya se sabe su clave y su IVA, pero no tiene precio. Ponlo aquí o escríbelo en cada factura.
- **No lo ofreces:** los que quitaste de tu lista, o que se quitaron por tu respuesta (por ejemplo, una medición
  que va dentro de la consulta). No aparecen al facturar.
- **Variantes:** un mismo servicio con otro nombre y precio (por ejemplo, «Consulta de seguimiento»).
- **Agregar un servicio del catálogo:** primero los de tu profesión y luego los demás de salud.
- **¿Cobras un servicio que no está en la lista?:** escribe cómo se llama y toca «Agregar». Entra al momento como
  «Otro servicio de salud», va al 16% y solo eliges qué lo describe mejor (por ejemplo, acupuntura).
- **Por qué se clasificó así:** la explicación del IVA y la clave de cada concepto.
- **Me equivoqué: cambiar mi respuesta.**
- **Tus solicitudes a Fissa:** solo si pediste algo antes de que el catálogo lo resolviera solo; ahí ves su estado.
- Enlace a **Mis productos** para traerlos de tus compras, escanearlos o escribirlos.

### Por qué funciona así
Nunca buscas una clave del SAT ni decides un impuesto: el catálogo de Fissa los trae según tu profesión. Si un
servicio depende de algo, se pregunta una sola vez y la respuesta decide al momento: ningún servicio se queda
esperando a que alguien lo revise. Una respuesta tuya nunca concede una exención por sí sola: la exención de IVA
es solo para lo que la ley pide hacer con título de médico (o de cirujano dentista) y cédula, y Fissa lo revisa
con los datos de tu alta. Por eso la atención de podología, optometría, nutrición o psicología va al 16%, y en un
estudio de imagen la toma técnica va al 16% y el diagnóstico de un médico va exento. Un servicio sin precio no se
puede facturar (nunca va en $0).

### Preguntas

#### ¿Cómo agrego un servicio que no tengo?
Otras formas: nuevo servicio; agregar servicio; no está mi servicio; cobrar algo nuevo
En Catálogo usa «Agregar un servicio del catálogo». Si no está en la lista, escribe su nombre en «¿Cobras un
servicio que no está en la lista?» y toca «Agregar»: entra al momento al 16% y solo eliges qué lo describe
mejor. Si es otra forma de un servicio que ya tienes (otra duración, a domicilio), usa «Agregar variante con otro
precio» en ese servicio. Los productos se agregan en Mis productos.
Ir a: /app/catalogo

#### ¿Por qué un servicio dice «No lo ofreces»?
Otras formas: se quitó mi servicio; desapareció un servicio; no lo ofreces; por qué se quitó
Porque lo quitaste de tu lista o porque tu respuesta dijo que no se cobra aparte (por ejemplo, la medición va
dentro de la consulta) o que lo factura otra persona o una clínica. Así no se cobra dos veces. Si te equivocaste,
toca «Me equivoqué: cambiar mi respuesta» y vuelve a tu lista.
Ir a: /app/catalogo

#### ¿Cómo cambio mis precios?
Otras formas: cambiar precio; subir precios; actualizar precio; precio de la consulta
En Catálogo, cambia el precio del servicio y guarda. El cambio aplica a las facturas nuevas; las ya timbradas no
cambian. En una factura también puedes cambiar el precio solo para esa vez.
Ir a: /app/catalogo

#### Contesté mal una pregunta del catálogo
Otras formas: me equivoqué; cambiar respuesta; corregir catálogo
Toca «Me equivoqué: cambiar mi respuesta» en ese concepto. Las facturas ya timbradas conservan cómo se
decidieron; las nuevas usan tu respuesta nueva.
Ir a: /app/catalogo

---

## Pantalla: Mis productos
Ruta: /app/productos, /app/productos/[id]
Quién la ve: titular, profesional adicional
Para qué sirve: Registrar los productos que vendes sin buscar claves del SAT.

### Qué hay en la pantalla
- **Traer de mis compras:** sube hasta 30 XML de las facturas de tus proveedores y Fissa reconoce cada producto.
- **Escanear o escribir:** el nombre o el código de barras. Funciona con un lector de códigos conectado, con
  «Escanear con la cámara» (si tu navegador lo permite) o «Fotografiar la etiqueta» para copiar el nombre.
- **¿Los vendes tal como los compras?:** confirmas un grupo de productos de una vez. En cada renglón puedes cambiar
  a «Solo lo uso en consulta», otra presentación, transformación o «Ignorarlo: no es para vender» (algo de la
  compra que no es producto, como papelería).
- **Si escribes un nombre que el catálogo no reconoce:** no te lo vuelve a pedir; eliges qué tipo de producto es
  (medicina, higiene bucal, material desechable, equipo para medir, ortopedia, insumos de terapia, accesorios
  ópticos o auditivos, bebidas…). Si no está en la lista, «Otra cosa: buscarlo en el catálogo del SAT».
- **¿Cómo lo llama el catálogo del SAT?:** sugerencias que salen del nombre del producto y un buscador por
  palabras («Buscar»). Toca la descripción que corresponde a lo que vendes; «Coincide con el nombre» marca la que
  dice lo mismo que tu producto. Si ninguna, busca con el nombre genérico, sin marca ni medida.
- **¿Cuál es el principio activo?:** para medicinas, busca la sustancia que dice el empaque (mupirocina,
  ibuprofeno, sertralina…). «No es un medicamento» busca en todo el catálogo.
- **Precio de venta (opcional).**
- **Por contestar:** preguntas concretas del empaque (presentación, principio activo, unidad de venta…).
- **Listos para facturar.**
- En cada producto: «Por qué se clasificó así», «Cómo te lo vende tu proveedor», la evidencia y «Vincular» un
  código de barras.

### Por qué funciona así
De tus compras se guarda solo lo necesario, no el archivo. El precio de compra **nunca** se usa como precio de
venta, y el IVA tampoco se copia del proveedor: se decide con el catálogo. Lo que usas dentro de la consulta no se
vende aparte, va en el precio del servicio. La foto de la etiqueta solo se ve en tu pantalla: no se sube ni se
guarda. Si la compra no se pudo verificar con el SAT, el producto sirve para borradores hasta que lo confirmes con
el empaque. Un producto ya resuelto no vuelve a preguntar nada.

Ningún producto se queda esperando a que alguien lo revise: el catálogo cubre los productos de las 18 profesiones y,
si algo no está, lo eliges en el catálogo del SAT. La clave que elijas decide el IVA según la ley: las medicinas de
patente (con registro sanitario) y los alimentos de despensa van al 0%, y también las toallas sanitarias, tampones y
copas menstruales; bebidas distintas de la leche, suplementos, cosméticos, material, equipo y todo lo demás van al
16%. Si un dato de la etiqueta no sostiene el 0% (no trae registro sanitario, es comida preparada), el producto va al
16% con la misma clave: así nunca se cobra de menos.

### Preguntas

#### ¿Cómo agrego los productos que vendo?
Otras formas: agregar producto; mis productos; vender productos; registrar medicamento; inventario
Lo más rápido es subir los XML de las facturas de tus proveedores en «Traer de mis compras»: Fissa reconoce cada
producto y solo te pregunta lo que dice el empaque. También puedes escanear el código de barras o escribir el
nombre.
Ir a: /app/productos

#### No encuentro mi producto en la lista
Otras formas: producto en revisión; no reconoce mi producto; cinta coban; producto no está en el catálogo; los revisa Fissa
Elige «Otra cosa: buscarlo en el catálogo del SAT» y escribe el nombre genérico en «Buscar» (por ejemplo «venda
elástica» en lugar de la marca). Toca la descripción que corresponde a lo que vendes y queda listo; Fissa aplica el
IVA que marca la ley para esa clave. Si antes un producto se quedó en «Los revisa Fissa», ahora aparece en «Por
contestar» para que elijas su clave.
Ir a: /app/productos

#### ¿Cómo registro una medicina?
Otras formas: medicamento; pomada; antibiótico; principio activo; sertralina; mupirocina; registro sanitario
Escribe el nombre como viene en la caja. Fissa reconoce el principio activo y te pide elegirlo en el catálogo del
SAT (por ejemplo «Mupirocina»). Después pregunta si el empaque trae número de registro sanitario: con registro va
al 0%; sin registro, al 16%. Los suplementos y vitaminas van al 16% aunque parezcan medicina.
Ir a: /app/productos

#### ¿Mis productos llevan IVA?
Otras formas: iva de productos; medicina iva 0; producto 16; tasa cero
Depende de qué es. Las medicinas de patente con registro sanitario, los alimentos de despensa (no comida preparada)
y las toallas sanitarias, tampones y copas menstruales van al 0%; lo demás va al 16% (u 8% en la frontera con
aviso): suplementos, jugos y otras bebidas, cosméticos, protector solar, material de curación, equipo y libros. Fissa
lo decide con su catálogo y la clave del producto, no con lo que puso tu proveedor. Si tienes dudas sobre un caso,
consúltalo con tu contador.

#### ¿Diferencia entre Mis productos y Mis gastos?
Otras formas: dónde subo mis compras; productos o gastos; subir xml de compra
Las dos leen los XML de lo que compras. **Mis productos** es para lo que **revendes**: además identifica cada
artículo para tu catálogo. **Mis gastos** es para todo lo demás (renta, luz, material, contador): solo lo suma
para tus impuestos. Una misma factura no se cuenta dos veces aunque la subas en las dos.
Ir a: /app/gastos

#### La cámara no lee el código de barras
Otras formas: no escanea; cámara no funciona; escanear con el celular; safari
No todos los navegadores leen códigos con la cámara (Safari, por ejemplo, no). Escribe el código o el nombre del
producto, o usa un lector de códigos USB o Bluetooth, que funciona como teclado. Si no diste permiso para la
cámara, actívalo en tu navegador.

---

## Pantalla: Resumen mensual
Ruta: /app/resumen
Quién la ve: titular, profesional adicional
Para qué sirve: Ver lo que facturaste, lo que te pagaron y cuánto apartar para tus impuestos.

### Qué hay en la pantalla
- **Cambiar de mes:** botones para ir al mes anterior o al siguiente.
- **Encabezado:** cuándo se declara ese mes («Lo de diciembre se declara en enero: a más tardar el 17…»).
- **Facturaste, Te pagaron, IVA que cobraste y Por cobrar.** «Te pagaron» es lo que cuenta para tus impuestos.
- **Cuánto apartar:** ISR estimado e IVA a pagar, con el detalle del cálculo.
- **Gastos del mes:** los gastos con XML que cuentan (de Mis gastos) y «Otros gastos con factura» que anotas a mano,
  sin IVA, con el IVA de esos gastos.
- **Pagos en efectivo:** quién te pagó en efectivo.
- **Facturas por cobrar.**
- **Para tu contador:** «Descargar el mes (ZIP)».
- **Y la declaración anual, en abril:** una nota de cómo se relacionan los pagos del mes con la anual.

### Por qué funciona así
Como persona física pagas sobre lo que te pagaron, no sobre lo facturado. En el régimen 612 el ISR se calcula con
lo acumulado de enero a la fecha: ingresos menos gastos, con la tarifa del SAT, menos lo que ya pagaste en meses
anteriores y las retenciones. En RESICO es un porcentaje de lo cobrado en el mes. El IVA es lo que cobraste menos
el IVA de tus gastos. Si todo lo que te pagaron está exento, no pagas IVA (y el de tus gastos no se recupera).

Si tus ingresos del año pasan de $3.5 millones, el Resumen te avisa que ya no puedes seguir en RESICO. Todo es un
estimado con lo que está en Fissa.

### Preguntas

#### ¿Por qué el resumen de un mes dice que se paga el mes siguiente?
Otras formas: fechas del resumen; día 17; cuándo pago; por qué dice enero si estamos en diciembre
Porque los impuestos de un mes se declaran y pagan en el mes siguiente, a más tardar el día 17. Por ejemplo, lo
que te pagaron en diciembre se declara en enero. El ISR se calcula con lo acumulado del año, por eso el resumen
también habla de enero a la fecha.
Ir a: /app/resumen

#### ¿Cómo agrego gastos que no tienen XML?
Otras formas: anotar gastos; gasto sin xml; renta; otros gastos; gastos manuales
Si tienes la factura pero no el XML, anota el total sin IVA y el IVA en «Otros gastos con factura» del Resumen
de ese mes. Si tienes el XML, súbelo en Mis gastos: se suma solo y Fissa revisa si se puede deducir. Un gasto sin
factura a tu nombre no cuenta.
Ir a: /app/gastos

#### ¿Por qué dice que falta mi régimen fiscal?
Otras formas: falta régimen; no calcula el isr; captura tu régimen
Sin tu régimen no se puede estimar el ISR (612 y RESICO se calculan distinto). Captúralo en tus datos fiscales.
Ir a: /app/alta/datos-fiscales

---

## Pantalla: Mis gastos
Ruta: /app/gastos
Quién la ve: titular, profesional adicional
Para qué sirve: Subir los XML de lo que pagas para tu consultorio y que se sumen solos a tu Resumen.

### Qué hay en la pantalla
- **¿Para qué sirve subir tus gastos?:** una explicación corta. Se abre sola cuando el mes no tiene gastos.
- **Cambiar de mes.**
- **Totales del mes:** Gastos que cuentan (sin IVA), IVA que se resta, Por pagar (compras a crédito) y No cuentan.
- **Sube tus facturas de gastos:** eliges XML sueltos o el ZIP de «facturas recibidas» del portal del SAT (hasta
  300 facturas o 9 MB a la vez) y tocas «Sumar mis gastos». Te dice cuántas sumó, cuáles ya estaban y por qué
  rechazó alguna.
- **¿Qué gastos no cuentan?:** la lista de reglas.
- **Facturas del mes:** cada una con proveedor, fecha, de qué es (renta, luz, material…), cómo se pagó, subtotal e
  IVA, y una etiqueta: Deducible, No deducible, Deducción personal, Sin efectos fiscales, A crédito, Inversión o No
  es del consultorio, con el motivo.
- **Menú «…» de cada factura:** «Ya la pagué» / «Todavía no la pago» (compras a crédito), «No es del consultorio» /
  «Sí es del consultorio» y «Quitar».

### Por qué funciona así
Aquí no facturas nada: solo lees las facturas que otros te dan cuando pagas algo. No se timbra ni se manda nada
al SAT, y el archivo no se guarda. Tus gastos bajan tus impuestos: en el régimen 612 pagas ISR sobre lo que cobras
menos tus gastos, y en los dos regímenes pagas el IVA que cobraste menos el que pagaste. En RESICO los gastos no
bajan el ISR, solo el IVA.

Una misma factura (por su folio fiscal) nunca se cuenta dos veces, aunque venga repetida en el ZIP o ya la hayas
subido en Mis productos.

### Preguntas

#### ¿Mis gastos factura algo o manda algo al SAT?
Otras formas: aquí se factura; se timbra; es para facturar; qué hace mis gastos
No. Solo lee las facturas que te dan tus proveedores y las suma para estimar tus impuestos. Las facturas que tú
haces a tus pacientes están en Mis facturas.
Ir a: /app/gastos

#### ¿Por qué me conviene subir mis gastos?
Otras formas: para qué subo mis gastos; bajan mis impuestos; deducir gastos; gastos deducibles
Porque bajan lo que pagas. Ejemplo de ISR (régimen 612): si cobraste $30,000 y gastaste $10,000, pagas sobre
$20,000. Ejemplo de IVA: si cobraste $4,800 de IVA y pagaste $1,600 en tus gastos, pagas $3,200. Con ese total, el
Resumen te dice cuánto apartar.
Ir a: /app/gastos

#### ¿Cómo bajo el ZIP de mis facturas del SAT?
Otras formas: facturas recibidas; descargar xml del sat; zip del sat; mis facturas de proveedores
En el portal del SAT, en la sección de factura electrónica, entra a «Consultar facturas recibidas», busca el mes y
descarga los XML (cuando bajas varios a la vez, llegan en un ZIP). Súbelo tal cual en Mis gastos: Fissa abre solo
los XML y no cuenta dos veces los que ya tenías.
Ir a: /app/gastos

#### ¿Qué gastos no cuentan?
Otras formas: no deducible; por qué no cuenta mi gasto; gastos que no se deducen; efectivo más de 2000
- Los pagados en **efectivo de más de $2,000**: no se deducen ni se resta su IVA.
- La **gasolina pagada en efectivo**, por cualquier monto.
- Las pedidas para tus **deducciones personales** (uso D01 a D10) o «sin efectos fiscales»: no son del consultorio.
- Las de **compras a crédito**, hasta que las marques como pagadas (cuentan en el mes del pago).
- Las **inversiones** (equipo, cómputo, mobiliario) restan su IVA completo, pero su ISR se deduce en partes cada
  año: eso lo calcula tu contador.
- Las facturas a nombre de otro RFC, las notas de crédito, los comprobantes de pago y la nómina no se suman.

Es un estimado para apartar: no sustituye a tu contador.

#### ¿Cómo pido una factura para que sí cuente?
Otras formas: qué uso pido; g03; cómo pido factura de mis gastos; uso de cfdi para gastos
Pide la factura con uso **«G03 Gastos en general»** a tu RFC y paga con **tarjeta o transferencia**. Si la pides
como gasto médico personal (D01) cuenta en tu declaración anual, no como gasto del consultorio.

#### Una factura es a crédito, ¿cuándo cuenta?
Otras formas: ppd; a crédito; pago después; ya la pagué; por pagar
Cuando la pagues. En su menú «…» toca «Ya la pagué» y cuenta en el mes en que lo marcas. Mientras tanto aparece
en «Por pagar».

#### Subí una factura que no es del consultorio
Otras formas: gasto personal; quitar gasto; no es del consultorio; me equivoqué de factura
En su menú «…» toca «No es del consultorio»: se queda en la lista pero ya no se suma. Si la subiste aquí también
puedes «Quitar»la; si vino de Mis productos, solo se puede marcar como «No es del consultorio».

#### Me dice que la factura la emití yo
Otras formas: factura propia; la emití yo; subí una factura mía
Subiste una factura que tú le hiciste a un paciente. Esas son ingresos y ya están en Mis facturas; aquí solo van
las que te hacen a ti.

---

## Pantalla: Deducibles de tus pacientes
Ruta: /app/deducibles, /app/deducibles/[pacienteId]
Quién la ve: titular, profesional adicional, recepción
Para qué sirve: Mandarle a cada paciente la lista de sus facturas que puede deducir en su declaración anual.

### Qué hay en la pantalla
- **Año:** eliges de qué año.
- **Lista de pacientes:** cada uno con su total deducible, «Por mandar» o «Sin correo».
- **Detalle del paciente:** sus facturas separadas en Deducible, Por revisar y No deducible, con «Mandársela» por
  correo, «Compartir por WhatsApp», «Descargar resumen (PDF)» y «Descargar todo (ZIP)».

### Por qué funciona así
Tus pacientes pueden deducir tus consultas en su declaración anual (en abril) si la factura se pidió como gastos
médicos, pagaron con tarjeta, transferencia o cheque, y quien da el servicio tiene título registrado. Fissa revisa
el uso de la factura, el régimen del paciente y cómo te pagó. El paciente aplica el tope de deducciones en su
declaración. El link que le mandas dura 120 días y ahí descarga el PDF y el XML de cada factura.

### Preguntas

#### ¿Cómo le mando sus deducibles a un paciente?
Otras formas: lista de deducibles; declaración anual del paciente; facturas para su declaración; abril
En Deducibles elige el año y al paciente. Mándasela por correo (con un PDF), por WhatsApp o con un link donde
descarga todo. Lo más útil es hacerlo en marzo o abril, antes de su declaración anual.
Ir a: /app/deducibles

#### ¿Por qué una factura de mi paciente no es deducible?
Otras formas: no deducible; no le sirve para su declaración; por revisar
Las razones más comunes: la pagó en efectivo, se pidió con otro uso (no gastos médicos), el paciente está en
RESICO, o falta tu cédula profesional. Las que no se pidieron para deducir no aparecen en su lista.

#### ¿Hay un tope para los lentes?
Otras formas: lentes graduados; tope lentes; óptica deducible
Sí: los lentes graduados se deducen hasta $2,500 por persona al año, y en la factura deben ir sus características.
Fissa te lo recuerda al facturarlos.

---

## Pantalla: Configuración
Ruta: /app/configuracion
Quién la ve: titular, profesional adicional, recepción (las dos últimas solo ven su perfil y su contraseña)
Para qué sirve: Tu perfil, tu plan, tu equipo, tu logo y la conexión para timbrar.

### Qué hay en la pantalla
- **Mi perfil:** tu nombre, tu correo y tu tipo de usuario, y tu foto (PNG o JPG de hasta 300 KB; sin foto se ven
  tus iniciales).
- **Tus datos para facturar:** enlaces a Profesión y cédula, Datos fiscales y sellos, y Consultorios.
- **Tu contraseña:** la actual, la nueva (al menos 8 caracteres) y repetirla.
- **Plan:** hasta qué día va tu prueba gratis o tu mes pagado, cuánto pagas al mes, cuántas facturas llevas este
  mes, cómo pagar («Ya transferí» con el mes, el monto y la referencia) y tus pagos registrados (por confirmar o
  confirmados). Si tu prueba terminó el 16, cada mes se nombra con sus fechas (por ejemplo «16 ene – 15 feb 2027»).
- **Quién usa tu cuenta:** las personas de tu equipo (activar o desactivar), las invitaciones pendientes e
  «Invitar a alguien» con nombre, correo y qué va a hacer.
- **Conexión para timbrar:** el estado de tu conexión con el proveedor autorizado por el SAT, lo que
  falta para timbrar con tu RFC y «Revisar de nuevo».
- **Tu logo:** sale arriba a la izquierda en el PDF de tus facturas (PNG o JPG de hasta 300 KB; mejor horizontal y
  con fondo transparente o blanco).

### Preguntas

#### ¿Cómo invito a mi recepción u otro profesional?
Otras formas: invitar usuario; agregar recepcionista; dar acceso; nuevo usuario; socio
En Configuración → Quién usa tu cuenta → «Invitar a alguien»: escribe su nombre y correo y elige qué va a hacer.
Le llega un correo con un link para crear su contraseña; vence en 7 días y sirve una vez. También puedes copiarle
el link. Si alguien deja de trabajar contigo, desactívalo: ya no puede entrar y sus facturas se quedan.
Ir a: /app/configuracion

#### ¿Cómo pongo mi logo en las facturas?
Otras formas: logo; logotipo; mi marca en el pdf; personalizar factura
En Configuración → Tu logo, sube un PNG o JPG de hasta 300 KB. Sale arriba a la izquierda en el PDF, arriba de tu
nombre. El XML no cambia.
Ir a: /app/configuracion

#### ¿Qué es la conexión para timbrar?
Otras formas: proveedor de timbrado; pac; no puedo timbrar; conexión
Tus facturas se timbran con un proveedor autorizado por el SAT. Aquí ves si tu cuenta ya puede timbrar
con tu RFC y, si no, qué falta (por ejemplo, tus sellos). «Revisar de nuevo» vuelve a consultar el estado.
Ir a: /app/configuracion

---

## Pantalla: Ayuda
Ruta: /app/ayuda, /app/ayuda/[slug]
Quién la ve: titular, profesional adicional, recepción
Para qué sirve: Respuestas cortas a lo que más se pregunta y un formulario para escribirnos.

### Qué hay en la pantalla
- **Buscar en la ayuda:** escribe tu duda (por ejemplo: cancelar, recepción, deducible).
- **Artículos por tema:** Empezar, Facturar, Pacientes, Cobros y cancelaciones, Impuestos y deducibles y Tu cuenta.
- **Escríbenos:** asunto y mensaje. No incluyas contraseñas ni la contraseña de tus sellos.
- **Tus mensajes:** lo que nos escribiste y la respuesta de Fissa.

### Preguntas

#### ¿Cómo contacto a soporte?
Otras formas: soporte; ayuda; hablar con alguien; tengo un problema; escribir a fissa
En Ayuda → Escríbenos: cuéntanos qué intentabas hacer y qué pasó. La respuesta aparece en «Tus mensajes». No
incluyas contraseñas ni la contraseña de tus sellos.
Ir a: /app/ayuda

---

## Pantalla: Páginas para tu paciente
Ruta: /datos/[token], /f/[token], /d/[token]
Quién la ve: paciente
Para qué sirve: Que tu paciente llene sus datos o descargue sus facturas sin crear una cuenta.

### Qué hay en la pantalla
- **Tus datos para tu factura** (link de datos): «Sube tu constancia de situación fiscal» (PDF) o «No la tengo:
  prefiero escribir mis datos»; el paciente revisa, confirma y, si había una factura esperando, la descarga ahí.
  Abajo está el aviso de privacidad para pacientes.
- **Tu factura** (link de descarga): total, a nombre de quién, fecha, «Descargar PDF» y «Descargar XML». Si se
  canceló, lo dice.
- **Puedes deducir** (link de deducibles): sus facturas deducibles del año con «Descargar resumen (PDF)» y
  «Descargar todo (ZIP)».

### Por qué funciona así
El paciente no necesita cuenta: cada link es largo, único, vence y no aparece en buscadores. El link de datos sirve
una sola vez. Su constancia se lee y no se guarda.

### Preguntas

#### Mi paciente dice que el link no funciona
Otras formas: link vencido; no abre el link; ya usó el link; enlace caducado
El link de datos sirve una sola vez y vence en el plazo que elegiste (1, 3, 7 o 30 días). Si ya lo usó o venció,
crea uno nuevo desde su ficha: el anterior deja de funcionar. El link de descarga de una factura dura 90 días; si
venció, vuelve a compartir la factura desde su detalle.
Ir a: /app/pacientes
