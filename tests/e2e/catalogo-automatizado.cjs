/* eslint-disable @typescript-eslint/no-require-imports */
// Catálogo automatizado: compras XML → lote → preguntas → listo para facturar → sin expedientes → reutilización.
// Requiere el servidor en BASE_URL con la base recién sembrada (npm run db:sembrar) y VERIFICACION_CFDI=simulador.
const { chromium } = require('playwright');
const { execSync } = require('node:child_process');
const B = process.env.BASE_URL || 'http://localhost:3100';
const out = (process.env.CAPTURAS || '/tmp/') + 'cat/';
const sql = (q) => execSync(`psql -h localhost -U fissa -d fissa -tAc ${JSON.stringify(q)}`, { env: { ...process.env, PGPASSWORD: 'fissa' } }).toString().trim();
let fallas = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fallas++; };

(async () => {
  require('node:fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await p.goto(B + '/entrar');
  await p.fill('input[name=email]', 'demo@fissa.local');
  await p.fill('input[name=contrasena]', 'fissa1234');
  await p.click('button[type=submit]');
  await p.waitForURL(B + '/app');

  // ── 1. Productos vacío ──
  await p.goto(B + '/app/productos');
  ok(await p.getByRole('heading', { name: 'Traer de mis compras' }).isVisible(), 'Productos ofrece traer de mis compras');
  ok(await p.getByRole('heading', { name: 'Escanear o escribir' }).isVisible(), 'y escanear o escribir');
  await p.screenshot({ path: out + '1-productos-vacio.png', fullPage: true });

  // ── 2. Importar dos XML ficticios ──
  const articulosAntes = Number(sql(`SELECT count(*) FROM "Articulo"`));
  await p.setInputFiles('input[type=file]', ['data/ejemplos/compras/compra-farmacia-ficticia.xml', 'data/ejemplos/compras/compra-ortopedia-ficticia.xml']);
  await p.getByRole('button', { name: 'Traer de mis compras' }).click();
  await p.getByRole('status').first().waitFor();
  await p.waitForTimeout(800);
  ok(sql(`SELECT count(*) FROM "CompraXml"`) === '2', 'se guardan las dos compras (sin el XML: solo su huella)');
  ok(Number(sql(`SELECT count(*) FROM "Articulo"`)) - articulosAntes === 6, 'seis artículos: la crema repetida se agrupa en uno');
  await p.screenshot({ path: out + '2-importadas.png', fullPage: true });

  // ── 3. Lote: «¿Los vendes tal como los compras?» ──
  const lotes = p.getByRole('button', { name: /^Sí, (lo vendo|vendo los)/ });
  ok((await lotes.count()) === 2, 'pregunta una vez por familia si se venden tal como se compran');
  ok(await p.getByText('compra por caja').isVisible(), 'muestra la unidad de compra, aparte de la de venta');
  for (let i = 0; i < 2; i++) {
    await lotes.first().click();
    await p.waitForTimeout(1200);
  }
  await p.screenshot({ path: out + '3-despues-del-lote.png', fullPage: true });

  // ── 4. Contestar las preguntas que quedan hasta que no haya ──
  for (let i = 0; i < 25; i++) {
    const preguntas = p.locator('form:has(input[name=articuloId]):has(button[name=valor])');
    const n = await preguntas.count();
    if (!n) break;
    const f = preguntas.first();
    const texto = await f.innerText();
    const caja = f.getByLabel('Nombre genérico');
    if (await caja.count()) {
      console.log(`  pregunta: ${texto.split('\n')[0]} → «Rodillera articulada»`);
      await caja.fill('Rodillera articulada');
      await f.getByRole('button', { name: 'Guardar' }).click();
    } else {
      const botones = f.locator('button[name=valor]');
      const etiquetas = await botones.allInnerTexts();
      let k = etiquetas.findIndex((t) => !/ninguna|otra|no coincide|uso en consulta|no lo vendo/i.test(t));
      if (k < 0) k = 0;
      console.log(`  pregunta: ${texto.split('\n')[0]} → ${etiquetas[k].split('\n')[0]}`);
      await botones.nth(k).click();
    }
    await p.waitForTimeout(1000);
  }
  await p.screenshot({ path: out + '4-contestado.png', fullPage: true });
  const identificados = Number(sql(`SELECT count(DISTINCT a.id) FROM "Articulo" a JOIN "RenglonCompra" r ON r."articuloId" = a.id WHERE a.estado = 'IDENTIFICADO'`));
  ok(identificados >= 5, `artículos listos para facturar: ${identificados}`);
  console.log('  estados:', sql(`SELECT string_agg(estado::text || ':' || nombre, ' | ') FROM "Articulo"`));

  // ── 5. Detalle con «Por qué se clasificó así» y precio ──
  const id = sql(`SELECT id FROM "Articulo" WHERE estado = 'IDENTIFICADO' AND nombre ILIKE '%crema%' LIMIT 1`) || sql(`SELECT id FROM "Articulo" WHERE estado = 'IDENTIFICADO' LIMIT 1`);
  await p.goto(B + '/app/productos/' + id);
  await p.getByText('Por qué se clasificó así').click();
  ok(await p.getByText(/no se hereda|IVA/).first().isVisible(), 'explica por qué y que el IVA no se hereda de la compra');
  const precio = p.locator('input[name=precio]');
  ok((await precio.inputValue()) === '', 'el costo de compra nunca se usa como precio');
  await precio.fill('180');
  await p.locator('form:has(input[name=presentacion])').getByRole('button', { name: 'Guardar' }).click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: out + '5-detalle.png', fullPage: true });

  // ── 6. Facturar con servicio + producto ──
  await p.goto(B + '/app/facturar');
  const nombre = sql(`SELECT nombre FROM "ConceptoPersonal" WHERE "articuloId" = '${id}' LIMIT 1`);
  await p.getByRole('button', { name: new RegExp('Agregar ' + nombre.slice(0, 12).replace(/[()]/g, '.')) }).first().click();
  await p.getByPlaceholder(/Busca/).fill('Cecilia');
  await p.getByText('CECILIA MIRANDA SANCHEZ').first().click();
  await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
  await p.waitForTimeout(400);
  ok(await p.getByText('R008').count() === 0, 'los avisos no muestran claves internas');
  ok(await p.getByText(/renglones separados/).first().isVisible(), 'servicio y producto van en renglones separados (R008)');
  await p.screenshot({ path: out + '6-facturar-mixta.png', fullPage: true });

  // ── 7. Un servicio con pregunta pendiente se resuelve en el renglón ──
  await p.goto(B + '/app/catalogo');
  await p.selectOption('select[name=conceptoId]', 'C013');
  await p.getByRole('button', { name: 'Agregar', exact: true }).first().click();
  const medicion = p.locator('li', { has: p.locator('input[value="Medición de composición corporal"]') });
  await medicion.waitFor();
  await medicion.getByLabel('Precio de Medición de composición corporal').fill('300');
  await medicion.getByRole('button', { name: 'Guardar' }).click();
  await p.waitForTimeout(800);
  await p.goto(B + '/app/facturar');
  await p.getByRole('button', { name: /Agregar Medición de composición/ }).click();
  ok(await p.getByText(/Di si la medición va dentro de la consulta/).first().isVisible(), 'el renglón bloqueado dice qué falta');
  await p.screenshot({ path: out + '7-pregunta-en-facturar.png', fullPage: true });
  await p.getByRole('button', { name: 'No, la cobro aparte' }).first().click();
  await p.waitForTimeout(1200);
  ok(sql(`SELECT confirmacion->>'incluida' FROM "ConceptoPersonal" WHERE "conceptoId" = 'C013'`) === 'no', 'la respuesta se guarda una vez');
  ok(sql(`SELECT count(*) FROM "SolicitudRevision" WHERE "conceptoId" = 'C013'`) === '0', 'cobrarla aparte no abre expediente: va al 16%');

  // ── 8. Admin: expediente abierto con su ruta ──
  const abiertos = sql(`SELECT count(*) FROM "SolicitudRevision" WHERE estado = 'ABIERTA'`);
  var a = await b.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await a.goto(B + '/entrar');
  await a.fill('input[name=email]', 'admin@fissa.local');
  await a.fill('input[name=contrasena]', process.env.ADMIN_PASS);
  await a.click('button[type=submit]');
  await a.waitForURL(B + '/admin');
  await a.screenshot({ path: out + '8-admin-inicio.png', fullPage: true });
  await a.goto(B + '/admin/revisiones');
  await a.screenshot({ path: out + '9-revisiones.png', fullPage: true });
  ok(abiertos === '0' || (await a.getByRole('button', { name: /Resolver|Cerrar expediente/ }).count()) > 0, `cada expediente abierto (${abiertos}) tiene cómo cerrarse`);
  await a.goto(B + '/admin/catalogo');
  await a.screenshot({ path: out + '10-admin-catalogo.png' });
  await a.goto(B + '/admin/reglas');
  ok((await a.getByText(/Aplicada al facturar/).count()) >= 14, 'reglas con su cobertura');
  await a.screenshot({ path: out + '11-reglas.png' });

  // ── 9. Reimportar: nada se cuenta dos veces; tercera compra del mismo proveedor sin preguntas ──
  await p.goto(B + '/app/productos');
  await p.setInputFiles('input[type=file]', ['data/ejemplos/compras/compra-farmacia-ficticia.xml']);
  await p.getByRole('button', { name: 'Traer de mis compras' }).click();
  await p.getByText(/ya estaba/i).first().waitFor({ timeout: 8000 }).catch(() => {});
  ok(sql(`SELECT count(*) FROM "CompraXml"`) === '2', 'reimportar la misma factura no la duplica');
  await p.screenshot({ path: out + '12-reimportar.png', fullPage: true });

  // ── 10. Tercera compra: lo ya resuelto no pregunta nada; unas micas van con su clave, sin expediente ──
  const tmp = require('node:os').tmpdir() + '/compra-micas-ficticia.xml';
  const xml = require('node:fs').readFileSync('data/ejemplos/compras/compra-farmacia-ficticia.xml', 'utf8')
    .replace('D300C000-0000-4000-8000-000000000001', 'D300C000-0000-4000-8000-000000000003')
    .replace(/<cfdi:Conceptos>[\s\S]*<\/cfdi:Conceptos>/, '<cfdi:Conceptos><cfdi:Concepto ClaveProdServ="53131614" NoIdentificacion="CRM-120" Cantidad="6" ClaveUnidad="H87" Descripcion="CREMA HIDRATANTE PARA PIES 120 ML" ValorUnitario="85" Importe="510" ObjetoImp="02"/><cfdi:Concepto ClaveProdServ="42142902" NoIdentificacion="MI-1" Cantidad="2" ClaveUnidad="PR" Descripcion="Micas CR39 graduadas" ValorUnitario="300" Importe="600" ObjetoImp="02"/></cfdi:Conceptos>');
  require('node:fs').writeFileSync(tmp, xml);
  await p.goto(B + '/app/productos');
  await p.setInputFiles('input[type=file]', [tmp]);
  await p.getByRole('button', { name: 'Traer de mis compras' }).click();
  await p.getByRole('status').first().waitFor();
  ok(await p.getByText(/1 ya lo tenías resuelto/).isVisible(), 'la segunda compra de un artículo resuelto no pregunta nada');
  ok(sql(`SELECT count(*) FROM "SolicitudRevision" WHERE estado = 'ABIERTA'`) === '0', 'las micas no abren expediente');
  ok(sql(`SELECT "conceptoId" || ' ' || "claveSat" FROM "Articulo" WHERE nombre ILIKE 'micas%'`) === 'C043 42142902', 'las micas van con su clave a la tasa general');
  await p.waitForTimeout(600);
  await p.screenshot({ path: out + '13-tercera-compra.png', fullPage: true });

  // ── 11. Lo que quedó «en revisión» con la edición anterior vuelve a tener su pregunta ──
  const pro = sql(`SELECT "profesionalId" FROM "Usuario" WHERE email = 'demo@fissa.local'`);
  const art = sql(`INSERT INTO "Articulo" (id, "profesionalId", nombre, estado, "conceptoId", respuestas, motivo, actualizado) VALUES ('art-revision-e2e', '${pro}', 'Mupirocina', 'REVISION', 'C007', '{"nombre":"Mupirocina","respuesta:C007":"ninguna"}', 'Lo revisa Fissa', now())`) && 'art-revision-e2e';
  sql(`INSERT INTO "SolicitudRevision" (id, "profesionalId", "articuloId", "conceptoId", tipo, descripcion, motivo, responsable) VALUES ('sol-revision-e2e', '${pro}', '${art}', 'C007', 'ARTICULO', 'Mupirocina', 'Ninguna respuesta lo describe', 'Revisión fiscal de Fissa')`);
  await p.goto(B + '/app/productos');
  ok(!(await p.getByText(/Los revisa Fissa/).count()), 'ya no hay sección «Los revisa Fissa»');
  ok(await p.getByText(/Fissa resolvió tus revisiones/).isVisible(), 'al profesional se le avisa que ya puede contestarlo');
  ok(sql(`SELECT estado FROM "SolicitudRevision" WHERE id = 'sol-revision-e2e'`) === 'RESUELTA', 'el expediente anterior se cierra');
  await p.goto(B + '/app/productos/' + art);
  ok(await p.getByText(/Cómo lo llama el catálogo del SAT/).isVisible(), 'el artículo pide elegir su clave');
  await p.getByRole('button', { name: /Mupirocina/ }).first().click();
  await p.getByText(/registro sanitario/).first().waitFor();
  ok(sql(`SELECT "conceptoId" || ' ' || "claveSat" FROM "Articulo" WHERE id = '${art}'`) === 'C007 51101597', 'elegir la clave lo lleva a medicina con su clave');
  await p.screenshot({ path: out + '14-revision-retomada.png', fullPage: true });
  await a.goto(B + '/admin/revisiones');
  await a.getByText('No hay expedientes abiertos.').waitFor();
  await a.screenshot({ path: out + '15-sin-expedientes.png', fullPage: true });

  await b.close();
  console.log(fallas ? `\n${fallas} fallas` : '\nTodo bien');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
