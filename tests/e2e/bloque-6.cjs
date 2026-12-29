/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta del bloque 6 (entregar: PDF, XML, correo, WhatsApp, link de descarga, ZIP del mes, app instalable).
// Requiere la app corriendo, Mailpit (docker compose up -d) y los datos de npm run db:sembrar.
//   node tests/e2e/bloque-6.cjs
const { chromium, devices } = require('playwright');
const { boton, elegirConsultorio } = require('./facturar-ui.cjs');
const path = require('path');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };

const correos = async (para) => {
  const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + para)}`);
  return (await r.json()).messages ?? [];
};
const esperarCorreo = async (para, asunto) => {
  for (let i = 0; i < 40; i++) {
    const m = (await correos(para)).find((x) => x.Subject.includes(asunto));
    if (m) return m;
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
};

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = { viewport: { width: 1280, height: 900 } }) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(p.url() + ' → ' + e.message));
    p.on('console', (m) => m.type() === 'error' && errores.push(p.url() + ' → ' + m.text()));
    p.on('dialog', (d) => d.accept());
    return p;
  };
  const entrar = async (p, email) => {
    await p.goto(B + '/entrar');
    await p.fill('input[name=email]', email);
    await p.fill('input[name=contrasena]', 'fissa1234');
    await p.click('button[type=submit]');
    await p.waitForURL(B + '/app');
  };
  const elegirPaciente = async (p, texto) => {
    await elegirConsultorio(p);
    await p.getByLabel('Buscar paciente').fill(texto);
    await p.getByRole('button', { name: new RegExp(texto, 'i') }).first().click();
  };
  const vista = (p) => p.getByRole('complementary', { name: 'Vista previa' });

  const p = await nueva({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await entrar(p, 'demo@fissa.local');

  // ── Timbrar y mandar por correo en un paso ──
  const antes = (await correos('cecilia@paciente.test')).length;
  await p.goto(B + '/app/facturar');
  await elegirPaciente(p, 'Cecilia');
  await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
  const casilla = vista(p).getByRole('checkbox', { name: /Mandársela por correo a cecilia@paciente.test/ });
  ok(await casilla.isChecked(), 'si el paciente tiene correo, propone mandársela');
  const folio = (await vista(p).innerText()).match(/Serie A, folio (\d+)/)[1];
  await boton(p).click();
  await p.waitForURL(/\?nueva=1$/);
  const detalle = p.url().split('?')[0];
  const id = detalle.split('/').pop();
  ok(await p.getByText('Ya se la mandamos por correo a cecilia@paciente.test').isVisible(), 'al timbrar avisa que ya se mandó');
  const uuid = (await p.getByText(/Folio fiscal:/).innerText()).replace('Folio fiscal:', '').trim();

  const correo = await esperarCorreo('cecilia@paciente.test', `Tu factura A-${folio}`);
  ok(correo, 'el correo llega a la bandeja de prueba');
  const mensaje = await (await fetch(`${MAILPIT}/api/v1/message/${correo.ID}`)).json();
  const adjuntos = mensaje.Attachments.map((a) => a.FileName).sort();
  ok(
    JSON.stringify(adjuntos) === JSON.stringify([`Factura_A-${folio}_MISC491214B86.pdf`, `Factura_A-${folio}_MISC491214B86.xml`]),
    'lleva el PDF y el XML adjuntos',
  );
  const parteXml = mensaje.Attachments.find((a) => a.FileName.endsWith('.xml')).PartID;
  const xmlAdjunto = await (await fetch(`${MAILPIT}/api/v1/message/${correo.ID}/part/${parteXml}`)).text();
  ok(xmlAdjunto.includes(`UUID="${uuid}"`), 'el XML adjunto es el de esta factura');
  ok(mensaje.ReplyTo?.some((r) => r.Address === 'demo@fissa.local'), 'si el paciente responde, le llega al profesional');
  ok(mensaje.HTML.includes('Factura hecha con') && mensaje.HTML.includes('no tiene validez fiscal'), 'el correo dice que es de prueba y lleva la firma de fissa');
  ok((await correos('cecilia@paciente.test')).length === antes + 1, 'se manda una sola vez');

  // ── Descargas desde la app ──
  const tarjeta = p.getByRole('region', { name: 'Entregar la factura' });
  ok(await tarjeta.isVisible(), 'la factura timbrada tiene su sección para entregarla');
  const pdf = await p.request.get(`${B}/app/facturas/${id}/pdf`);
  ok(pdf.ok() && pdf.headers()['content-type'] === 'application/pdf' && (await pdf.body()).subarray(0, 5).toString() === '%PDF-', 'descarga el PDF');
  ok(pdf.headers()['content-disposition'].includes(`Factura_A-${folio}_MISC491214B86.pdf`), 'el PDF se llama con folio y RFC');
  const xml = await p.request.get(`${B}/app/facturas/${id}/xml`);
  ok(xml.ok() && (await xml.text()).includes(`UUID="${uuid}"`), 'descarga el XML con su folio fiscal');
  ok((await p.request.get(`${B}/app/facturas/${id}/pdf?ver=1`)).headers()['content-disposition'].startsWith('inline'), '«Ver PDF» lo abre en el navegador');

  // ── WhatsApp y link para el paciente ──
  const wa = await tarjeta.getByRole('link', { name: 'Compartir por WhatsApp' }).getAttribute('href');
  const textoWa = decodeURIComponent(wa.split('text=')[1]);
  ok(wa.startsWith('https://wa.me/525512345678?text='), 'WhatsApp abre el chat del paciente');
  ok(textoWa.startsWith(`Hola Cecilia, aquí está tu factura A-${folio} por $600.00.`) && textoWa.includes('/f/'), 'el mensaje lleva el link de descarga');
  const linkDescarga = await tarjeta.getByLabel('Link para el paciente').inputValue();
  ok(textoWa.endsWith(linkDescarga), 'WhatsApp y el link copiado son el mismo');
  await p.screenshot({ path: out + 'entregar.png', fullPage: true });

  const c = await nueva({ ...devices['iPhone 13'] });
  await c.goto(linkDescarga);
  ok(await c.getByRole('heading', { name: 'Tu factura' }).isVisible(), 'el paciente abre su factura sin cuenta');
  ok(await c.getByText(`A-${folio}`).isVisible() && (await c.getByText('$600.00').isVisible()), 've el folio y el total');
  ok(await c.getByText('Es una factura de prueba').isVisible(), 'sabe que es de prueba');
  const pdfPaciente = await c.request.get(linkDescarga + '/pdf');
  ok(pdfPaciente.ok() && (await pdfPaciente.body()).subarray(0, 5).toString() === '%PDF-', 'el paciente descarga el PDF');
  ok((await (await c.request.get(linkDescarga + '/xml')).text()).includes(uuid), 'el paciente descarga el XML');
  await c.screenshot({ path: out + 'descarga-paciente.png', fullPage: true });

  // Link nuevo: el anterior deja de servir
  await tarjeta.getByRole('button', { name: 'Crear link nuevo' }).click();
  await p.getByText('Link nuevo listo').waitFor();
  const linkNuevo = await p.getByLabel('Link para el paciente').inputValue();
  ok(linkNuevo !== linkDescarga, 'se puede crear un link nuevo');
  await c.goto(linkDescarga);
  ok(await c.getByText('Este link no existe').isVisible(), 'el link anterior ya no funciona');
  ok((await c.request.get(linkDescarga + '/pdf')).status() === 404, 'ni para descargar');
  await c.goto(linkNuevo);
  ok(await c.getByRole('heading', { name: 'Tu factura' }).isVisible(), 'el nuevo sí');
  await c.goto(B + '/f/no-existe');
  ok(await c.getByText('Este link no existe').isVisible(), 'un link inventado no muestra nada');

  // Mandar a otro correo desde el detalle
  await p.getByLabel('Correo del paciente').fill('contabilidad@ejemplo.test');
  await p.getByRole('button', { name: 'Mandar por correo' }).click();
  await p.getByText('Listo, se mandó a contabilidad@ejemplo.test.').waitFor();
  ok(await esperarCorreo('contabilidad@ejemplo.test', `Tu factura A-${folio}`), 'se puede mandar a otro correo');

  // ── Quitar la palomita: no se manda ──
  const antes2 = (await correos('cecilia@paciente.test')).length;
  await p.goto(B + '/app/facturar');
  await elegirPaciente(p, 'Cecilia');
  await p.getByRole('radio', { name: 'Transferencia' }).click();
  await vista(p).getByRole('checkbox').uncheck();
  await boton(p).click();
  await p.waitForURL(/\?nueva=1$/);
  ok(await p.getByText('Compártela con tu paciente aquí abajo.').isVisible(), 'sin palomita no se manda por correo');
  await new Promise((r) => setTimeout(r, 1000));
  ok((await correos('cecilia@paciente.test')).length === antes2, 'y no llega ningún correo');

  // ── Paciente sin datos: al confirmar, descarga su factura ahí mismo y le llega por correo ──
  const nombre = `Rosa ${String(Date.now()).slice(-5)}`;
  await p.goto(B + '/app/pacientes/nuevo');
  await p.fill('input[name=nombre]', nombre);
  await p.click('text=Crear link');
  await p.waitForURL(/\?link=nuevo$/);
  await p.getByRole('link', { name: 'Facturarle' }).click();
  await p.waitForURL(/\/app\/facturar\?paciente=/);
  await p.getByRole('radio', { name: 'Efectivo' }).click();
  await boton(p).click();
  await p.waitForURL(/\?link=nuevo$/);
  const linkDatos = await p.getByLabel('Link para el paciente').inputValue();
  const rosa = await nueva({ ...devices['iPhone 13'] });
  await rosa.goto(linkDatos);
  await rosa.setInputFiles('input[name=constancia]', path.join(__dirname, '..', 'fixtures', 'constancias', 'fisica.pdf'));
  await rosa.click('text=Leer mi constancia');
  await rosa.getByText('Revisa tus datos').waitFor();
  const correoRosa = `rosa${Date.now()}@paciente.test`;
  await rosa.getByLabel('Correo para mandarte la factura').fill(correoRosa);
  await rosa.click('text=Confirmar mis datos');
  await rosa.getByText('Tu factura ya está hecha').waitFor();
  const pdfRosa = await rosa.getByRole('link', { name: 'Descargar PDF' }).getAttribute('href');
  ok((await rosa.request.get(pdfRosa)).headers()['content-type'] === 'application/pdf', 'el paciente descarga su factura al terminar');
  ok(await rosa.getByRole('link', { name: 'Descargar XML' }).isVisible(), 'también el XML');
  ok(await esperarCorreo(correoRosa, 'Tu factura'), 'y le llega por correo');
  await rosa.screenshot({ path: out + 'paciente-terminado.png', fullPage: true });

  // ── ZIP del mes ──
  const mes = new Date(Date.now() - 6 * 3600_000).toISOString().slice(0, 7);
  await p.goto(B + '/app/facturas');
  ok(await p.getByRole('link', { name: 'Descargar ZIP' }).isVisible(), 'el listado ofrece descargar el mes');
  const zip = await p.request.get(`${B}/app/facturas/descargar?mes=${mes}`, { timeout: 120_000 }); // con muchas facturas de pruebas anteriores tarda
  const cuerpo = await zip.body();
  ok(zip.headers()['content-type'] === 'application/zip' && cuerpo.subarray(0, 2).toString() === 'PK', 'descarga el ZIP del mes');
  ok(cuerpo.includes(`xml/Factura_A-${folio}_MISC491214B86.xml`) && cuerpo.includes(`pdf/Factura_A-${folio}_MISC491214B86.pdf`), 'con el XML y el PDF de cada factura');
  ok((await p.request.get(`${B}/app/facturas/descargar?mes=1999-01`)).status() === 404, 'un mes sin facturas no descarga nada');

  // ── Permisos ──
  const r = await nueva();
  await entrar(r, 'recepcion@fissa.local');
  await r.goto(detalle);
  ok(await r.getByRole('region', { name: 'Entregar la factura' }).isVisible(), 'recepción puede entregar facturas');
  await r.goto(B + '/app/facturas');
  ok(!(await r.getByRole('link', { name: 'Descargar ZIP' }).isVisible()), 'recepción no descarga el mes completo');
  const zipRecepcion = await r.request.get(`${B}/app/facturas/descargar?mes=${mes}`);
  ok(!(zipRecepcion.headers()['content-type'] ?? '').includes('zip'), 'ni entrando directo a la dirección');
  const anonimo = await browser.newContext();
  const sinSesion = await anonimo.request.get(`${B}/app/facturas/${id}/pdf`, { maxRedirects: 0 });
  ok(sinSesion.status() >= 300 && sinSesion.status() < 400, 'sin sesión no se descarga nada de la app');

  // ── App instalable ──
  const manifiesto = await (await p.request.get(B + '/manifest.webmanifest')).json();
  ok(manifiesto.short_name === 'fissa' && manifiesto.display === 'standalone' && manifiesto.start_url === '/app', 'tiene manifiesto para instalarla');
  for (const icono of manifiesto.icons) ok((await p.request.get(B + icono.src)).ok(), `ícono ${icono.sizes} ${icono.purpose}`);
  await p.goto(B + '/app');
  ok((await p.locator('link[rel=manifest]').count()) === 1 && (await p.locator('link[rel=apple-touch-icon]').count()) >= 1, 'la página enlaza el manifiesto y el ícono para iPhone');

  console.log(errores.length ? 'ERRORES DE CONSOLA:\n' + errores.join('\n') : '✓ sin errores en la consola del navegador');
  await browser.close();
  if (errores.length) process.exit(1);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
