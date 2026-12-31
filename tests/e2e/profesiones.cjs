/* eslint-disable @typescript-eslint/no-require-imports */
// Recorrido de lanzamiento: una cuenta nueva por cada profesión del catálogo (18, con «Otra profesión de la salud»), de punta a punta.
// Registro → alta en tres pasos → catálogo sin pendientes → cada producto de su plantilla identificado
// desde Mis productos → una factura timbrada (simulador) con su servicio y un producto. Junta los errores
// de la página y del servidor de todas las profesiones y al final dice cuáles fallaron.
// Requiere la app corriendo con la base sembrada (npm run db:sembrar).
//   BASE_URL=http://localhost:3100 node tests/e2e/profesiones.cjs [POD NUT …]
const { chromium } = require('playwright');
const path = require('path');
const { boton, elegirConsultorio } = require('./facturar-ui.cjs');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const sellos = (n) => path.join(__dirname, '..', 'fixtures', 'sellos', n);
const catalogo = require('../../data/catalogo-fiscal/Fissa_catalogo_v1.json').datos;

// Cómo escribiría cada producto alguien de esa profesión (nombre del empaque)
const MUESTRA = {
  C007: 'Paracetamol 500 mg', C008: 'Crema humectante para pies', C009: 'Plantillas ortopédicas', C010: 'Venda elástica',
  C015: 'Vitamina D', C016: 'Avena', C035: 'Lentes graduados', C036: 'Lentes de contacto mensuales', C041: 'Bastón',
  C042: 'Aparato auditivo', C044: 'Cepillo dental', C045: 'Guantes de nitrilo', C046: 'Baumanómetro digital',
  C047: 'Faja lumbar', C048: 'Gel para ultrasonido', C049: 'Rompecabezas', C050: 'Solución para lentes de contacto',
  C051: 'Pilas para aparato auditivo', C052: 'Protector solar', C053: 'Toallas sanitarias', C054: 'Jugo verde',
};
const TITULO = { MGE: 'MEDICO', MES: 'MEDICO', OFT: 'MEDICO', PSQ: 'MEDICO', IMG: 'MEDICO', ODO: 'CIRUJANO_DENTISTA' };
const NO_ELEGIR = /Solo lo uso en consulta|Ignorarlo|No es un medicamento|Ninguna de estas|Otra cosa|Es un medicamento|No lo trae|Es comida preparada|No llevan|Es otro producto/;

let fallas = 0;
const resumen = [];
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fallas++; return c; };

(async () => {
  const pedidas = process.argv.slice(2);
  const profesiones = catalogo.Profesiones.filter((p) => !pedidas.length || pedidas.includes(p.profesion_id));
  const browser = await chromium.launch();
  for (const prof of profesiones) {
    const clave = prof.profesion_id;
    const errores = [];
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push('página: ' + e.message));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errores.push('consola: ' + m.text()));
    p.on('response', (r) => r.status() >= 500 && errores.push(`servidor ${r.status()}: ${r.url()}`));
    p.on('dialog', (d) => d.accept());
    const plantilla = catalogo.Plantillas.filter((t) => t.profesion_id === clave).sort((a, b) => a.orden - b.orden);
    const productos = plantilla.filter((t) => catalogo.Maestro.find((m) => m.concepto_id === t.concepto_id).tipo === 'PRODUCTO').map((t) => t.concepto_id);
    const notas = [];
    console.log(`\n── ${clave} · ${prof.nombre} ──`);
    try {
      // Registro
      await p.goto(B + '/registro?profesion=' + clave);
      await p.fill('input[name=nombre]', `Prueba ${prof.nombre}`);
      await p.fill('input[name=email]', `${clave.toLowerCase()}${Date.now()}@ejemplo.mx`);
      await p.fill('input[name=contrasena]', 'contrasena-segura');
      await p.check('input[name=acepto]');
      await p.click('button[type=submit]');
      await p.waitForURL(B + '/app/alta/profesion');

      // Paso 1: título, preguntas de una vez, precios y productos
      await p.selectOption('select[name=titulo]', TITULO[clave] ?? 'OTRO');
      await p.fill('input[name=cedula]', '12345678');
      await p.getByRole('button', { name: 'Guardar profesión' }).click();
      await p.getByText(/no se borró nada/).waitFor();
      // Cada pregunta se contesta con la primera opción; puede seguir otra del mismo servicio
      const preguntas = p.locator('section', { has: p.getByRole('heading', { name: 'Una pregunta por servicio' }) });
      for (let i = 0; i < 20 && (await preguntas.count()) && (await preguntas.locator('button').count()); i++) {
        const b = preguntas.locator('button').first();
        const texto = (await b.innerText()).trim();
        const antes = await preguntas.innerText();
        await b.click();
        await p.waitForFunction((a) => {
          const s = [...document.querySelectorAll('section')].find((x) => x.querySelector('h2')?.textContent === 'Una pregunta por servicio');
          return !s || s.innerText !== a;
        }, antes, { timeout: 15000 });
        await p.waitForTimeout(200);
        notas.push(`alta: «${texto}»`);
      }
      const precios = p.locator('input[aria-label^="Precio de "]');
      const servicios = await precios.count();
      for (let i = 0; i < servicios; i++) await precios.nth(i).fill('500');
      if (productos.length) await p.check('input[name=vendeProductos][value=si]');
      else await p.check('input[name=vendeProductos][value=no]');
      await p.click('text=Guardar y seguir');
      await p.waitForURL(B + '/app/alta/consultorios', { timeout: 15000 });
      ok(true, `${clave}: paso 1 (${servicios} servicios, ${productos.length} productos sugeridos)`);

      // Paso 2: consultorio
      await p.fill('input[name=nombre]', 'Consultorio Centro');
      await p.fill('input[name=codigoPostal]', '06700');
      await p.getByText('Ciudad de México').first().waitFor();
      await p.click('text=Guardar consultorio');
      await p.getByText(/Serie A/).first().waitFor();
      await p.click('button:has-text("Seguir")');
      await p.waitForURL(B + '/app/alta/datos-fiscales');

      // Paso 3: datos fiscales y sellos de prueba
      await p.fill('input[name=rfc]', 'CACX7605101P8');
      await p.fill('input[name=cpFiscal]', '06700');
      await p.fill('input[name=razonSocial]', `Prueba ${prof.nombre}`);
      await p.check('input[name=regimenFiscal][value="612"]');
      await p.setInputFiles('input[name=cer]', sellos('csd.cer'));
      await p.setInputFiles('input[name=key]', sellos('csd.key'));
      await p.fill('input[name=contrasena]', '12345678a');
      await p.click('text=Guardar y terminar');
      await p.waitForURL(B + '/app?alta=lista', { timeout: 30000 });
      ok(true, `${clave}: alta terminada`);

      // Catálogo: sus servicios listos, sin preguntas pendientes
      await p.goto(B + '/app/catalogo');
      const pendientes = await p.getByText(/necesitan? una respuesta antes de facturarse/).count();
      ok(!pendientes, `${clave}: catálogo sin pendientes después del alta`);
      ok(!(await p.getByText(/Fissa lo (revisa|resuelve|reclasifica)|Expediente abierto/).count()), `${clave}: ningún servicio espera una revisión de Fissa`);
      if (clave === 'NUT') {
        const medicion = p.locator('li', { has: p.locator('input[value="Medición de composición corporal"]') });
        ok(await medicion.getByText('No lo ofreces').isVisible(), 'NUT: «va dentro de la consulta» la quita de la lista, sin «Falta algo»');
      }
      if (clave === 'OTR') {
        await p.fill('input[name=nombre][placeholder^="Ej. Acupuntura"]', 'Sesión de acupuntura');
        await p.getByRole('button', { name: 'Agregar', exact: true }).last().click();
        const fila = p.locator('li', { has: p.locator('input[value="Sesión de acupuntura"]') });
        await fila.waitFor();
        await fila.getByRole('button', { name: 'Servicios de acupuntura' }).click();
        await fila.getByText(/Falta el precio · IVA 16%/).waitFor();
        await fila.getByLabel('Precio de Sesión de acupuntura').fill('650');
        await fila.getByRole('button', { name: 'Guardar' }).click();
        await fila.getByText(/Listo para facturar · IVA 16%/).waitFor();
        ok(true, 'OTR: un servicio que no estaba en la lista queda listo al 16% sin pedirlo a Fissa');
      }
      await p.screenshot({ path: `${out}prof-${clave}-catalogo.png`, fullPage: true });

      // Productos de su plantilla, como los escribiría en Mis productos
      const listos = [];
      for (const c of productos) {
        const nombre = MUESTRA[c];
        await p.goto(B + '/app/productos');
        await p.fill('input[name=texto]', nombre);
        await p.keyboard.press('Enter');
        await p.waitForURL(/\/app\/productos\/[^/]+$/, { timeout: 15000 });
        const pasos = [];
        for (let i = 0; i < 10; i++) {
          await p.waitForTimeout(300);
          if (await p.locator('header').getByText('Listo para facturar').count()) break;
          const lista = p.locator('ul[aria-label="Claves del catálogo del SAT"] button');
          let b;
          if (await lista.count()) {
            const coincide = lista.filter({ hasText: 'Coincide con el nombre' });
            b = (await coincide.count()) ? coincide.first() : lista.first();
          } else {
            const form = p.locator('main form').filter({ has: p.locator('input[name=articuloId]') }).first();
            const opciones = form.locator('button[name=valor]');
            const sugerida = opciones.filter({ hasText: 'lo dice la descripción' });
            const pieza = opciones.filter({ hasText: /^Pieza$/ });
            if (await sugerida.count()) b = sugerida.first();
            else if (await pieza.count()) b = pieza.first();
            else {
              const n = await opciones.count();
              for (let k = 0; k < n; k++) if (!NO_ELEGIR.test(await opciones.nth(k).innerText())) { b = opciones.nth(k); break; }
            }
          }
          if (!b) break;
          const texto = (await b.innerText()).split('\n')[0].trim();
          pasos.push(texto);
          const antes = await p.locator('main').innerText();
          await b.click();
          await p.waitForFunction((a) => document.querySelector('main')?.innerText !== a, antes, { timeout: 15000 }).catch(() => {});
        }
        const listo = (await p.locator('header').getByText('Listo para facturar').count()) > 0;
        const url = p.url();
        if (listo) listos.push(nombre);
        ok(listo, `${clave}: «${nombre}» listo (${pasos.join(' → ') || 'sin preguntas'})`);
        if (!listo) {
          notas.push(`producto atorado: ${nombre} en ${url}`);
          await p.screenshot({ path: `${out}prof-${clave}-atorado-${c}.png`, fullPage: true });
        }
      }

      // Paciente y factura timbrada con el servicio principal y un producto
      await p.goto(B + '/app/pacientes/nuevo');
      await p.check('input[name=modo] >> nth=1');
      await p.fill('input[name=rfc]', 'GODE561231GR8');
      await p.fill('input[name=nombre]', 'Emilio Gómez Díaz');
      await p.fill('input[name=codigoPostal]', '06300');
      await p.selectOption('select[name=regimenFiscal]', '605');
      await p.click('text=Guardar paciente');
      await p.waitForURL((u) => !u.pathname.endsWith('/nuevo'), { timeout: 15000 });
      await p.goto(B + '/app/facturar');
      await elegirConsultorio(p);
      if (listos.length) {
        const agregar = p.getByRole('button', { name: new RegExp('Agregar ' + listos[0], 'i') });
        if (await agregar.count()) {
          await agregar.first().click();
          await p.getByLabel('Precio de ' + listos[0]).fill('250');
        } else notas.push(`en Facturar no aparece «Agregar ${listos[0]}»`);
      }
      await p.getByLabel('Buscar paciente').fill('Emilio');
      await p.getByRole('button', { name: /Emilio/i }).first().click();
      await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
      await p.waitForTimeout(500);
      const vista = await p.getByRole('complementary', { name: 'Vista previa' }).innerText();
      if (await boton(p).isDisabled()) {
        notas.push('no se puede timbrar: ' + vista.replace(/\s+/g, ' ').slice(0, 300));
        ok(false, `${clave}: factura lista para timbrar`);
        await p.screenshot({ path: `${out}prof-${clave}-facturar.png`, fullPage: true });
      } else {
        await boton(p).click();
        await p.waitForURL(/\/app\/facturas\/[^/]+\?nueva=1$/, { timeout: 30000 });
        const timbrada = await p.getByRole('heading', { name: 'Factura timbrada' }).isVisible();
        const texto = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
        ok(timbrada && /Folio fiscal: [0-9A-F-]{36}/.test(texto), `${clave}: factura timbrada (${(texto.match(/Total \$[\d,.]+/) ?? [''])[0]})`);
        await p.screenshot({ path: `${out}prof-${clave}-factura.png`, fullPage: true });
      }
    } catch (e) {
      ok(false, `${clave}: se detuvo en ${p.url()} · ${e.message.split('\n')[0]}`);
      await p.screenshot({ path: `${out}prof-${clave}-error.png`, fullPage: true }).catch(() => {});
    }
    ok(!errores.length, `${clave}: sin errores de página ni de servidor${errores.length ? ' · ' + [...new Set(errores)].slice(0, 3).join(' | ') : ''}`);
    resumen.push({ clave, notas });
    await ctx.close();
  }
  await browser.close();
  console.log('\nPreguntas contestadas y notas:');
  for (const r of resumen) console.log(`  ${r.clave}: ${r.notas.join(' · ') || '—'}`);
  console.log(fallas ? `\n${fallas} fallas` : '\nTodo bien');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
