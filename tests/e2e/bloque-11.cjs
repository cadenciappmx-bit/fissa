/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta del bloque 11: la app timbrando con FacturAPI en modo de pruebas (sin validez fiscal).
// Requiere la app corriendo con FACTURACION_PROVEEDOR=facturapi y la llave Test, los datos de npm run db:sembrar y Mailpit.
//   node tests/e2e/bloque-11.cjs
const { chromium } = require('playwright');
const { boton, elegirConsultorio } = require('./facturar-ui.cjs');
const { Client } = require('pg');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };

const esperarCorreo = async (para, asunto) => {
  for (let i = 0; i < 60; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + para)}`);
    const m = ((await r.json()).messages ?? []).find((x) => x.Subject.includes(asunto));
    if (m) return m;
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
};

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${p.url()}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errores.push(`${p.url()}: ${m.text()}`));
  p.on('dialog', (d) => d.accept());
  const vista = () => p.getByRole('complementary', { name: 'Vista previa' });

  try {
    await p.goto(B + '/entrar');
    await p.fill('input[name=email]', 'demo@fissa.local');
    await p.fill('input[name=contrasena]', 'fissa1234');
    await p.click('button[type=submit]');
    await p.waitForURL(B + '/app');

    // ── Timbrar con FacturAPI y mandarla por correo ──
    await p.goto(B + '/app/facturar');
    await p.getByLabel('Buscar paciente').fill('Cecilia');
    await p.getByRole('button', { name: /Cecilia/i }).first().click();
    await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
    await elegirConsultorio(p);
    const folio = (await vista().innerText()).match(/Serie A, folio (\d+)/)[1];
    await boton(p).click();
    await p.waitForURL(/\?nueva=1$/, { timeout: 60_000 });
    const detalle = p.url().split('?')[0];
    const id = detalle.split('/').pop();
    await p.getByText(/Folio fiscal:/).waitFor();
    const uuid = (await p.getByText(/Folio fiscal:/).innerText()).replace('Folio fiscal:', '').trim();
    ok(/^[0-9A-F-]{36}$/.test(uuid), `FacturAPI la timbró: folio fiscal ${uuid}`);
    ok(await p.getByText('Es de prueba: el PDF lo dice y no tiene validez fiscal.').isVisible(), 'dice que es de prueba y no tiene validez fiscal');
    ok(!(await p.getByText('haz tú las veces del paciente').isVisible()), 'no ofrece los botones del simulador');
    await p.screenshot({ path: out + 'b11-timbrada-facturapi.png', fullPage: true });

    const xml = await (await p.request.get(`${B}/app/facturas/${id}/xml`)).text();
    ok(xml.toUpperCase().includes(`UUID="${uuid}"`), 'el XML viene de FacturAPI con ese folio fiscal');
    ok(xml.includes('RfcProvCertif="SPR190613I52"'), 'timbrado por el proveedor de certificación de FacturAPI');
    ok(xml.includes(`Serie="A"`) && xml.includes(`Folio="${folio}"`), `con la serie y el folio de Fissa (A-${folio})`);
    ok(xml.includes('LugarExpedicion="06700"'), 'lugar de expedición: el código postal del consultorio');
    const emisor = xml.match(/<cfdi:Emisor Rfc="([^"]+)"/)[1];
    const sql = new Client({ connectionString: process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa' });
    await sql.connect();
    const guardada = (await sql.query(`SELECT "emisorRfc", "facturapiId", uuid FROM "Factura" WHERE id = $1`, [id])).rows[0];
    await sql.end();
    ok(guardada.emisorRfc === emisor, `Fissa guarda el emisor que dice el XML (${emisor}), así el PDF coincide`);
    ok(guardada.facturapiId.startsWith('test_') && guardada.uuid === uuid, 'queda marcada como timbrada en el modo de pruebas de FacturAPI');

    const pdf = await p.request.get(`${B}/app/facturas/${id}/pdf`);
    const cuerpo = await pdf.body();
    ok(pdf.ok() && cuerpo.subarray(0, 5).toString() === '%PDF-', 'el PDF se arma con el timbre de FacturAPI');

    await p.getByLabel('Correo del paciente').fill('cecilia@paciente.test');
    {
      await p.getByRole('button', { name: 'Mandar por correo' }).click();
      const correo = await esperarCorreo('cecilia@paciente.test', `Tu factura A-${folio}`);
      ok(correo, 'el correo con la factura llega');
      const m = await (await fetch(`${MAILPIT}/api/v1/message/${correo.ID}`)).json();
      const parte = m.Attachments.find((a) => a.FileName.endsWith('.xml')).PartID;
      const adjunto = await (await fetch(`${MAILPIT}/api/v1/message/${correo.ID}/part/${parte}`)).text();
      ok(adjunto === xml, 'el XML adjunto es idéntico al de FacturAPI');
    }

    // ── Cancelarla ante FacturAPI (motivo 02) ──
    await p.goto(detalle);
    await p.getByText('Cancelar esta factura').click();
    await p.getByRole('radio', { name: /Tiene un error y no la voy a rehacer/ }).check();
    await p.getByRole('button', { name: 'Cancelar factura' }).click();
    await p.getByText(/Cancelada ante el SAT|esperando que tu paciente/i).first().waitFor({ timeout: 60_000 });
    const cancelada = await p.getByText('Cancelada ante el SAT', { exact: false }).first().isVisible();
    ok(true, cancelada ? 'FacturAPI la canceló' : 'la cancelación quedó pendiente de la respuesta del paciente');
    await p.screenshot({ path: out + 'b11-cancelada-facturapi.png', fullPage: true });

    ok(errores.length === 0, 'sin errores en la consola: ' + errores.join(' | '));
    console.log('\nBloque 11 con FacturAPI de pruebas: todo bien.');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
