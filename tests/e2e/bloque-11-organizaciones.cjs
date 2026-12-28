/* eslint-disable @typescript-eslint/no-require-imports */
// Bloque 11, fase 2: cada profesional con su propia organización de FacturAPI.
// Requiere el FacturAPI falso (tests/e2e/facturapi-falso.cjs) en FACTURAPI_FALSO y la app con
//   FACTURACION_PROVEEDOR=facturapi FACTURAPI_URL=$FACTURAPI_FALSO/v2 FACTURAPI_LLAVE_USUARIO=sk_user_falsa_para_pruebas
// y los datos de npm run db:sembrar. El timbrado mismo va (a través del falso) al FacturAPI de pruebas real.
const { chromium } = require('playwright');
const { Client } = require('pg');
const path = require('path');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const FALSO = process.env.FACTURAPI_FALSO ?? 'http://localhost:3999';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const sellos = (n) => path.join(__dirname, '../fixtures/sellos', n);
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const registro = async () => (await fetch(FALSO + '/__registro')).json();

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${p.url()}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errores.push(`${p.url()}: ${m.text()}`));
  p.on('dialog', (d) => d.accept());
  const vista = () => p.getByRole('complementary', { name: 'Vista previa' });
  const sql = new Client({ connectionString: process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa' });
  await sql.connect();
  const demo = (await sql.query(`SELECT p.* FROM "Profesional" p JOIN "Usuario" u ON u."profesionalId" = p.id WHERE u.email = 'demo@fissa.local'`)).rows[0];

  const facturarACecilia = async () => {
    await p.goto(B + '/app/facturar');
    await p.getByLabel('Buscar paciente').fill('Cecilia');
    await p.getByRole('button', { name: /Cecilia/i }).first().click();
    await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
    await vista().locator('button[type=submit]').click();
  };

  try {
    await p.goto(B + '/entrar');
    await p.fill('input[name=email]', 'demo@fissa.local');
    await p.fill('input[name=contrasena]', 'fissa1234');
    await p.click('button[type=submit]');
    await p.waitForURL(B + '/app');
    ok(demo.facturapiOrgId.startsWith('sim_'), 'la cuenta de demostración viene del simulador');

    // ── 1. Una cuenta sin su organización no timbra y dice qué hacer ──
    await facturarACecilia();
    await p.getByText('Tu cuenta aún no está conectada al servicio de timbrado con tu RFC').waitFor({ timeout: 30_000 });
    ok(true, 'con organizaciones por profesional, una cuenta del simulador no timbra: pide volver a subir los sellos');
    ok((await registro()).every((r) => !r.ruta.startsWith('/v2/invoices')), 'y no se mandó nada a timbrar');
    ok(!(await p.getByText('la rechazó').isVisible()), 'no lo presenta como un rechazo');
    ok((await p.getByRole('link', { name: 'Subir mis sellos' }).getAttribute('href')) === '/app/alta/datos-fiscales', 'con un enlace para subir los sellos');
    await p.screenshot({ path: out + 'b11o-sin-organizacion.png', fullPage: true });
    const pendiente = p.url().split('?')[0];

    // ── 2. Datos fiscales sin sellos: hay que subirlos de nuevo ──
    await p.goto(B + '/app/alta/datos-fiscales');
    await p.click('text=Guardar y terminar');
    await p.getByText('Sube de nuevo tu certificado (.cer) y tu llave (.key) para conectar tu cuenta').waitFor();
    ok(true, 'sin sellos no se puede crear su organización: lo pide en el campo del certificado');
    ok((await registro()).length === 0 || (await registro()).every((r) => r.ruta !== '/v2/organizations'), 'y no se creó ninguna organización');

    // ── 3. El servicio de timbrado rechaza los sellos ──
    await fetch(FALSO + '/__rechazar-sello?mensaje=' + encodeURIComponent('El certificado no es un CSD válido emitido por el SAT.'));
    await p.setInputFiles('input[name=cer]', sellos('csd.cer'));
    await p.setInputFiles('input[name=key]', sellos('csd.key'));
    await p.fill('input[name=contrasena]', '12345678a');
    await p.click('text=Guardar y terminar');
    await p.getByText('El servicio de timbrado no aceptó tus sellos: El certificado no es un CSD válido emitido por el SAT.').waitFor();
    ok(true, 'si FacturAPI no acepta los sellos, lo dice en el campo con sus palabras');
    await p.screenshot({ path: out + 'b11o-sello-rechazado.png' });
    const tras = (await sql.query(`SELECT "facturapiOrgId", "noCertificado" FROM "Profesional" WHERE id = $1`, [demo.id])).rows[0];
    ok(tras.noCertificado === demo.noCertificado, 'y sus sellos se quedan como estaban');

    // ── 4. Sellos aceptados: su propia organización ──
    await p.setInputFiles('input[name=cer]', sellos('csd.cer'));
    await p.setInputFiles('input[name=key]', sellos('csd.key'));
    await p.fill('input[name=contrasena]', '12345678a');
    await p.click('text=Guardar y terminar');
    await p.waitForURL((u) => !u.pathname.endsWith('/datos-fiscales'), { timeout: 30_000 });
    const ya = (await sql.query(`SELECT * FROM "Profesional" WHERE id = $1`, [demo.id])).rows[0];
    const [org] = await (await fetch(FALSO + '/__orgs')).json();
    ok(ya.facturapiOrgId === org.id, 'se creó su organización en FacturAPI');
    ok(org.legal.tax_id === 'CACX7605101P8', 'FacturAPI tomó el RFC de su sello: CACX7605101P8');
    ok(org.legal.legal_name === ya.razonSocial && org.legal.tax_system === ya.regimenFiscal && org.legal.address.zip === ya.cpFiscal, 'con su nombre, régimen y código postal');
    ok(ya.facturapiLlave.startsWith('v1:') && !ya.facturapiLlave.includes('sk_test'), 'la llave de su organización se guardó cifrada');
    ok(ya.facturapiLlaveProduccion === null, 'y no se creó ninguna llave de producción');
    const llamadas = await registro();
    const orgLlamadas = llamadas.filter((r) => r.ruta.startsWith('/v2/organizations'));
    ok(orgLlamadas.every((r) => r.con === 'usuario'), 'crear y configurar la organización usa la llave de usuario');
    ok(['POST /v2/organizations', `GET /v2/organizations/${org.id}/apikeys/test`, `PUT /v2/organizations/${org.id}/legal`, `PUT /v2/organizations/${org.id}/certificate`]
      .every((x) => orgLlamadas.some((r) => `${r.metodo} ${r.ruta}` === x)), 'crear, traer su llave, datos fiscales y sellos');
    ok(!llamadas.some((r) => r.ruta.includes('apikeys/live')), 'nunca se pidió una llave Live');
    ok(llamadas.filter((r) => r.metodo === 'POST' && r.ruta === '/v2/organizations').length === 1, 'al reintentar no se creó otra organización');
    const enBase = JSON.stringify((await sql.query(`SELECT * FROM "Profesional" WHERE id = $1`, [demo.id])).rows[0]);
    ok(!/BEGIN|MII/.test(enBase), 'Fissa no guardó el sello ni la llave privada');

    // ── 5. Configuración: qué le falta para producción ──
    await p.goto(B + '/app/configuracion');
    await p.getByRole('heading', { name: 'Conexión para timbrar' }).waitFor();
    ok(await p.getByText('Modo de prueba').isVisible(), 'dice que está en modo de prueba');
    ok(await p.getByText('Firmar la carta manifiesto').isVisible(), 'le falta firmar la carta manifiesto');
    ok(!(await p.getByText('Tus sellos para facturar', { exact: true }).isVisible()), 'y ya no le faltan los sellos ni los datos fiscales');
    ok((await p.getByRole('link', { name: /Firmar la carta manifiesto/ }).getAttribute('href')) === 'https://www.facturapi.io/manifiesto', 'con el enlace al sitio de FacturAPI para firmarla');
    await p.getByRole('heading', { name: 'Conexión para timbrar' }).scrollIntoViewIfNeeded();
    await p.screenshot({ path: out + 'b11o-configuracion.png', fullPage: true });
    await fetch(`${FALSO}/__manifiesto?org=${org.id}`);
    await p.click('text=Revisar de nuevo');
    await p.getByText('Tu cuenta tiene todo lo necesario para timbrar con el RFC CACX7605101P8').waitFor();
    ok(true, 'al firmarla y revisar de nuevo: tiene todo lo necesario');

    // ── 6. Timbrar con su organización ──
    await p.goto(pendiente);
    await p.getByRole('button', { name: 'Timbrar ahora' }).click();
    await p.getByText(/Folio fiscal:/).waitFor({ timeout: 60_000 });
    const f = (await sql.query(`SELECT * FROM "Factura" WHERE id = $1`, [pendiente.split('/').pop()])).rows[0];
    ok(f.facturapiId.startsWith('test_p_'), 'se timbró con su organización (el id lo recuerda)');
    ok((await registro()).some((r) => r.ruta === '/v2/invoices' && r.metodo === 'POST' && r.con === `org:${org.id}`), 'con la llave de su organización');
    const xml = await (await p.request.get(`${B}/app/facturas/${f.id}/xml`)).text();
    ok(xml.toUpperCase().includes(`UUID="${f.uuid.toUpperCase()}"`) && xml.includes('RfcProvCertif="SPR190613I52"'), 'el XML viene del timbrado de FacturAPI de pruebas');
    await p.screenshot({ path: out + 'b11o-timbrada.png', fullPage: true });

    // ── 7. Cancelar con su organización ──
    await p.goto(B + `/app/facturas/${f.id}`);
    await p.getByText('Cancelar esta factura').click();
    await p.getByRole('radio', { name: /Tiene un error y no la voy a rehacer/ }).check();
    await p.getByRole('button', { name: 'Cancelar factura' }).click();
    await p.getByText(/Cancelada ante el SAT|esperando que tu paciente/i).first().waitFor({ timeout: 60_000 });
    ok((await registro()).some((r) => r.metodo === 'DELETE' && r.ruta.startsWith('/v2/invoices/') && r.con === `org:${org.id}`), 'la cancelación va con la llave de su organización');

    ok(errores.length === 0, 'sin errores en la consola: ' + errores.join(' | '));
  } finally {
    // Regresa la cuenta de demostración al simulador.
    await sql.query(
      `UPDATE "Profesional" SET "facturapiOrgId" = $2, "facturapiLlave" = $3, "facturapiLlaveProduccion" = NULL, "facturapiEstado" = NULL, "facturapiRevisado" = NULL, "noCertificado" = $4, "sellosVencen" = $5 WHERE id = $1`,
      [demo.id, demo.facturapiOrgId, demo.facturapiLlave, demo.noCertificado, demo.sellosVencen],
    );
    await sql.end();
    await browser.close();
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
