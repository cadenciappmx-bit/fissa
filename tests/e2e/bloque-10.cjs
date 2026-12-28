/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta del bloque 10: los errores que más pasan, tal como los ve el profesional.
// RFC mal escrito, sellos vencidos (al subirlos y después del alta) y un timbre rechazado que se corrige.
// Requiere la app corriendo, los datos de npm run db:sembrar y la base local (para simular sellos vencidos).
//   node tests/e2e/bloque-10.cjs
const path = require('path');
const { chromium } = require('playwright');
const { Client } = require('pg');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const sellos = (f) => path.join(__dirname, '..', 'fixtures', 'sellos', f);

(async () => {
  const sql = new Client({ connectionString: process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa' });
  await sql.connect();
  const demo = (await sql.query(`SELECT p.id, p."sellosVencen" FROM "Usuario" u JOIN "Profesional" p ON p.id = u."profesionalId" WHERE u.email = 'demo@fissa.local'`)).rows[0];
  const cecilia = (await sql.query(`SELECT id, nombre FROM "Paciente" WHERE "profesionalId" = $1 AND rfc = 'MISC491214B86'`, [demo.id])).rows[0];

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

    // ── 1. RFC mal escrito al dar de alta a un paciente ──
    await p.goto(B + '/app/pacientes/nuevo');
    await p.check('input[name=modo] >> nth=1');
    await p.fill('input[name=rfc]', 'GODE561231GR9'); // el último carácter está mal
    await p.fill('input[name=nombre]', 'Emilio Gómez Díaz');
    await p.fill('input[name=codigoPostal]', '06300');
    await p.selectOption('select[name=regimenFiscal]', '605');
    await p.click('text=Guardar paciente');
    await p.getByText('el último carácter no coincide').waitFor();
    ok(p.url().endsWith('/app/pacientes/nuevo'), 'RFC con la homoclave equivocada: no se guarda y dice qué revisar');
    await p.screenshot({ path: out + 'b10-rfc-mal.png' });
    await p.fill('input[name=rfc]', 'GODE561331GR8'); // mes 13
    await p.click('text=Guardar paciente');
    await p.getByText('La fecha dentro del RFC no existe').waitFor();
    ok(true, 'RFC con una fecha que no existe: lo explica en palabras');
    await p.fill('input[name=rfc]', 'GODE56123');
    await p.click('text=Guardar paciente');
    await p.getByText('debe tener 13 caracteres').waitFor();
    ok(true, 'RFC incompleto: dice cuántos caracteres lleva');

    // ── 2. Sellos vencidos al subirlos ──
    await p.goto(B + '/app/alta/datos-fiscales');
    await p.setInputFiles('input[name=cer]', sellos('vencido.cer'));
    await p.setInputFiles('input[name=key]', sellos('csd.key'));
    await p.fill('input[name=contrasena]', '12345678a');
    await p.click('text=Guardar y terminar');
    await p.getByText(/Este sello digital venció el .*Tramita uno nuevo/).waitFor();
    ok(true, 'un sello que ya venció no se acepta y dice qué hacer');
    await p.screenshot({ path: out + 'b10-sello-vencido.png' });
    const sigue = (await sql.query(`SELECT "sellosVencen" FROM "Profesional" WHERE id = $1`, [demo.id])).rows[0].sellosVencen;
    ok(sigue.getTime() === demo.sellosVencen.getTime(), 'los sellos vigentes que ya tenía no se tocan');

    // ── 3. Sellos que vencieron después del alta ──
    await sql.query(`UPDATE "Profesional" SET "sellosVencen" = now() - interval '1 day' WHERE id = $1`, [demo.id]);
    await p.goto(B + '/app/facturar');
    await p.getByLabel('Buscar paciente').fill('Cecilia');
    await p.getByRole('button', { name: /Cecilia/i }).first().click();
    await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
    await vista().getByText('Tus sellos digitales vencieron').waitFor();
    ok(true, 'con los sellos vencidos, la vista previa lo dice antes de timbrar');
    ok(await vista().locator('button[type=submit]').isDisabled(), 'y no deja timbrar');
    await p.screenshot({ path: out + 'b10-sellos-vencieron.png' });
    await sql.query(`UPDATE "Profesional" SET "sellosVencen" = $2 WHERE id = $1`, [demo.id, demo.sellosVencen]);

    // ── 4. Timbre rechazado: el nombre no es el que tiene el SAT ──
    await p.goto(B + `/app/pacientes/${cecilia.id}`);
    await p.fill('input[name=nombre]', 'CECILIA MIRANDA');
    await p.click('text=Guardar cambios');
    await p.getByRole('heading', { name: 'CECILIA MIRANDA', exact: true }).waitFor();
    const folioAntes = (await sql.query(`SELECT "folioSiguiente" FROM "Consultorio" WHERE "profesionalId" = $1 AND serie = 'A'`, [demo.id])).rows[0].folioSiguiente;
    await p.goto(B + '/app/facturar');
    await p.getByLabel('Buscar paciente').fill('Cecilia');
    await p.getByRole('button', { name: /Cecilia/i }).first().click();
    await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
    const casilla = vista().getByRole('checkbox', { name: /Mandársela por correo/ });
    if (await casilla.isChecked()) await casilla.uncheck();
    await vista().locator('button[type=submit]').click();
    await p.waitForURL(/\/app\/facturas\/[^/?]+\?nueva=1$/);
    const detalle = p.url().split('?')[0];
    const error = p.getByRole('alert').filter({ hasText: 'No se pudo timbrar' });
    await error.waitFor();
    ok((await error.innerText()).includes('El nombre del receptor no coincide con el que tiene el SAT para el RFC MISC491214B86'), 'el rechazo del servicio de timbrado se ve en palabras');
    ok(await p.getByText('Por timbrar').first().isVisible() && await p.getByText('Sin folio aún').first().isVisible(), 'la factura queda por timbrar, sin folio, no se pierde');
    const folioDespues = (await sql.query(`SELECT "folioSiguiente" FROM "Consultorio" WHERE "profesionalId" = $1 AND serie = 'A'`, [demo.id])).rows[0].folioSiguiente;
    ok(folioDespues === folioAntes, 'el folio que se apartó se devuelve: no quedan huecos');
    ok(await p.getByRole('button', { name: 'Timbrar ahora' }).isVisible(), 'se puede volver a intentar');
    await p.screenshot({ path: out + 'b10-timbre-rechazado.png', fullPage: true });

    await error.getByRole('link', { name: /Corregir los datos de CECILIA MIRANDA/ }).click();
    await p.waitForURL(B + `/app/pacientes/${cecilia.id}`);
    await p.fill('input[name=nombre]', 'Cecilia Miranda Sánchez');
    await p.click('text=Guardar cambios');
    await p.getByRole('heading', { name: 'CECILIA MIRANDA SÁNCHEZ', exact: true }).waitFor(); // se guarda en mayúsculas, como lo pide el SAT
    ok(true, 'el error lleva a los datos del paciente para corregirlos');
    await p.goto(detalle);
    await p.getByRole('button', { name: 'Timbrar ahora' }).click();
    await p.getByText(/Folio fiscal:/).waitFor();
    ok(await p.getByText(`A-${folioAntes}`).first().isVisible(), `al reintentar se timbra con el folio que tocaba (A-${folioAntes})`);
    ok(!(await p.getByText('No se pudo timbrar').isVisible()), 'el error ya no aparece');
    await p.screenshot({ path: out + 'b10-timbrada-al-reintentar.png' });

    ok(errores.length === 0, 'sin errores en la consola: ' + errores.join(' | '));
    console.log('\nBloque 10 en el navegador: todo bien.');
  } finally {
    await sql.query(`UPDATE "Profesional" SET "sellosVencen" = $2 WHERE id = $1`, [demo.id, demo.sellosVencen]);
    await sql.query(`UPDATE "Paciente" SET nombre = $2 WHERE id = $1`, [cecilia.id, cecilia.nombre]);
    await sql.end();
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
