/* eslint-disable @typescript-eslint/no-require-imports */
// Aviso de privacidad y términos de uso (páginas, aceptación al registrarse y al cambiar) y logo del profesional en el PDF.
// Requiere la app corriendo (con el simulador) y los datos de npm run db:sembrar.
//   node tests/e2e/legal-y-logo.cjs
const { chromium } = require('playwright');
const { boton } = require('./facturar-ui.cjs');
const { Client } = require('pg');
const path = require('path');
const { PDFDocument, PDFName, PDFRawStream } = require(path.resolve(__dirname, '../../node_modules/pdf-lib'));
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const logos = (n) => path.join(__dirname, '../fixtures/logos', n);
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };

const imagenesEnPdf = async (bytes) => {
  const doc = await PDFDocument.load(bytes);
  return doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')).length;
};

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${p.url()}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errores.push(`${p.url()}: ${m.text()}`));
  p.on('dialog', (d) => d.accept());
  const sql = new Client({ connectionString: process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa' });
  await sql.connect();
  const demo = (await sql.query(`SELECT u.id, u."profesionalId", u."versionLegal" FROM "Usuario" u WHERE u.email = 'demo@fissa.local'`)).rows[0];

  try {
    // ── 1. Páginas públicas ──
    await p.goto(B + '/');
    await p.getByRole('navigation', { name: 'Documentos legales' }).getByRole('link', { name: 'Aviso de privacidad' }).click();
    await p.waitForURL(B + '/privacidad');
    ok(await p.getByRole('heading', { name: 'Aviso de privacidad', level: 1 }).isVisible(), 'el pie de la página de inicio lleva al aviso de privacidad');
    ok((await p.getByText(/borrador/i).count()) === 0 && (await p.locator('mark').count()) === 0, 'versión final: sin leyenda de borrador ni nada por llenar');
    ok(!/facturapi|vercel|supabase|hostinger/i.test(await p.locator('main').innerText()), 'no nombra a los proveedores');
    for (const t of ['Quién es responsable de tus datos', 'Los datos de tus pacientes', 'Tus derechos (ARCO) y cómo retirar tu permiso', 'Cookies'])
      ok(await p.getByRole('heading', { name: t }).isVisible(), `sección «${t}»`);
    await p.screenshot({ path: out + 'legal-privacidad.png', fullPage: true });
    await p.goto(B + '/terminos');
    ok(await p.getByText('no sustituye a un contador').isVisible(), 'los términos dicen que los avisos no sustituyen a un contador');
    await p.goto(B + '/privacidad/pacientes');
    ok(await p.getByRole('heading', { name: 'Aviso de privacidad para pacientes' }).isVisible(), 'hay un aviso corto para pacientes');

    // ── 2. Registro: hay que aceptar ──
    await p.goto(B + '/registro?profesion=podologia');
    ok(await p.locator('input[name=acepto]').evaluate((e) => e.required), 'crear cuenta pide aceptar el aviso y los términos');
    ok((await p.getByRole('link', { name: 'aviso de privacidad', exact: true }).getAttribute('href')) === '/privacidad', 'con enlace al aviso');
    await p.screenshot({ path: out + 'legal-registro.png' });
    const email = `legal${Date.now()}@ejemplo.mx`;
    await p.fill('input[name=nombre]', 'Lucía Legal');
    await p.fill('input[name=email]', email);
    await p.fill('input[name=contrasena]', 'contrasena-segura');
    await p.check('input[name=acepto]');
    await p.click('button[type=submit]');
    await p.waitForURL(B + '/app/alta/profesion');
    const nuevo = (await sql.query(`SELECT "versionLegal", "aceptoLegal" FROM "Usuario" WHERE email = $1`, [email])).rows[0];
    ok(/^\d{4}-\d{2}-\d{2}$/.test(nuevo.versionLegal) && nuevo.aceptoLegal, `se guarda qué versión aceptó (${nuevo.versionLegal}) y cuándo`);
    await ctx.clearCookies();

    // ── 3. Si cambia el aviso, se pide aceptarlo al entrar ──
    await sql.query(`UPDATE "Usuario" SET "versionLegal" = '2020-01-01' WHERE id = $1`, [demo.id]);
    await p.goto(B + '/entrar');
    await p.fill('input[name=email]', 'demo@fissa.local');
    await p.fill('input[name=contrasena]', 'fissa1234');
    await p.click('button[type=submit]');
    await p.waitForURL(B + '/app');
    await p.getByText('Actualizamos el aviso de privacidad y los términos de uso').waitFor();
    ok(true, 'con una versión anterior, la app pide leer y aceptar la nueva');
    await p.screenshot({ path: out + 'legal-aviso-cambio.png' });
    await p.getByRole('button', { name: 'Los leí y acepto' }).click();
    await p.getByText('Actualizamos el aviso de privacidad').waitFor({ state: 'detached' });
    const acepto = (await sql.query(`SELECT "versionLegal" FROM "Usuario" WHERE id = $1`, [demo.id])).rows[0];
    ok(acepto.versionLegal === nuevo.versionLegal, 'al aceptar se guarda y el aviso desaparece');

    // ── 4. Logo: lo que no sirve se rechaza en palabras ──
    await p.goto(B + '/app/configuracion');
    const tarjeta = p.locator('section', { has: p.getByRole('heading', { name: 'Tu logo' }) });
    await tarjeta.locator('input[name=logo]').setInputFiles(logos('no-es-imagen.png'));
    await tarjeta.getByRole('button', { name: 'Subir logo' }).click();
    await tarjeta.getByText('El logo tiene que ser una imagen PNG o JPG.').waitFor();
    ok(true, 'un archivo que no es imagen (aunque diga .png) se rechaza');
    await tarjeta.locator('input[name=logo]').setInputFiles(logos('chico.png'));
    await tarjeta.getByRole('button', { name: 'Subir logo' }).click();
    await tarjeta.getByText(/muy chica \(30×30 px\)/).waitFor();
    ok(true, 'una imagen muy chica se rechaza y dice el tamaño mínimo');

    // ── 5. Logo bueno: se ve en Configuración y en el PDF ──
    await tarjeta.locator('input[name=logo]').setInputFiles(logos('logo.png'));
    await tarjeta.getByRole('button', { name: 'Subir logo' }).click();
    await tarjeta.getByText('Listo: tu logo ya sale en el PDF de tus facturas.').waitFor();
    const img = tarjeta.getByRole('img', { name: 'Tu logo actual' });
    await img.waitFor();
    ok(await img.evaluate((e) => e.complete && e.naturalWidth === 640), 'se ve el logo en Configuración');
    const guardado = (await sql.query(`SELECT tipo, ancho, alto, length(datos) AS bytes FROM "LogoProfesional" WHERE "profesionalId" = $1`, [demo.profesionalId])).rows[0];
    ok(guardado.tipo === 'image/png' && guardado.ancho === 640 && guardado.alto === 200, `se guardó en la base (${guardado.bytes} bytes, 640×200)`);
    await tarjeta.scrollIntoViewIfNeeded();
    await p.screenshot({ path: out + 'logo-configuracion.png' });
    const otra = await browser.newContext();
    const r404 = await otra.request.get(B + '/app/configuracion/logo', { maxRedirects: 0 });
    ok(r404.status() !== 200, 'sin sesión, el logo no se puede abrir');
    await otra.close();

    await p.goto(B + '/app/facturar');
    await p.getByLabel('Buscar paciente').fill('Cecilia');
    await p.getByRole('button', { name: /Cecilia/i }).first().click();
    await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
    await boton(p).click();
    await p.waitForURL(/\?nueva=1$/, { timeout: 60_000 });
    const id = p.url().split('?')[0].split('/').pop();
    const conLogo = await (await p.request.get(`${B}/app/facturas/${id}/pdf`)).body();
    require('fs').writeFileSync(out + 'factura-con-logo.pdf', conLogo);
    const nCon = await imagenesEnPdf(conLogo);

    // ── 6. Quitar el logo ──
    await p.goto(B + '/app/configuracion');
    await tarjeta.getByRole('button', { name: 'Quitar logo' }).click();
    await tarjeta.getByRole('img', { name: 'Tu logo actual' }).waitFor({ state: 'detached' });
    ok((await sql.query(`SELECT 1 FROM "LogoProfesional" WHERE "profesionalId" = $1`, [demo.profesionalId])).rowCount === 0, 'se puede quitar el logo');
    const sinLogo = await (await p.request.get(`${B}/app/facturas/${id}/pdf`)).body();
    ok(nCon > (await imagenesEnPdf(sinLogo)), 'el PDF lleva el logo cuando hay y no cuando se quita');

    ok(errores.length === 0, 'sin errores en la consola: ' + errores.join(' | '));
  } finally {
    await sql.query(`DELETE FROM "LogoProfesional" WHERE "profesionalId" = $1`, [demo.profesionalId]);
    await sql.query(`UPDATE "Usuario" SET "versionLegal" = $2 WHERE id = $1`, [demo.id, demo.versionLegal]);
    await sql.end();
    await browser.close();
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
