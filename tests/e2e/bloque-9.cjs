/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta del bloque 9: plan y pagos, usuarios con invitación, centro de ayuda y panel de administración.
// Requiere la app corriendo, los datos de npm run db:sembrar, Mailpit y la base local (para simular un plan vencido).
//   ADMIN_PASS=... node tests/e2e/bloque-9.cjs
const { chromium, devices } = require('playwright');
const { Client } = require('pg');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const SELLO = Date.now().toString(36);
const ROSA = `rosa-${SELLO}@consultorio.test`;
const SOCIO = `socio-${SELLO}@consultorio.test`;

const esperarCorreo = async (para, asunto) => {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + para)}`);
    const m = ((await r.json()).messages ?? []).find((x) => x.Subject.includes(asunto));
    if (m) return m;
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
};

(async () => {
  const sql = new Client({ connectionString: process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa' });
  await sql.connect();
  const { rows } = await sql.query(`SELECT "profesionalId" AS id FROM "Usuario" WHERE email = 'demo@fissa.local'`);
  const demoId = rows[0].id;
  const original = (await sql.query(`SELECT "pruebaHasta" FROM "Profesional" WHERE id = $1`, [demoId])).rows[0].pruebaHasta;

  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errores.push(`${p.url()}: ${m.text()}`));
    p.on('dialog', (d) => d.accept());
    return p;
  };
  const entrar = async (p, email, contrasena = 'fissa1234', destino = '/app') => {
    await p.goto(B + '/entrar');
    await p.fill('input[name=email]', email);
    await p.fill('input[name=contrasena]', contrasena);
    await p.click('button[type=submit]');
    await p.waitForURL(B + destino);
  };
  const monto = async (p) => (await p.getByTestId('monto-plan').innerText()).trim();

  try {
    // ── 1. Plan del dueño ──
    const d = await nueva();
    await entrar(d, 'demo@fissa.local');
    ok(await d.getByRole('link', { name: 'Configuración' }).isVisible(), 'Configuración está en el menú');
    ok(await d.getByRole('link', { name: 'Ayuda' }).isVisible(), 'Ayuda está en el menú');
    await d.goto(B + '/app/configuracion');
    ok(await d.getByText('En prueba').isVisible(), 'el plan dice que está en prueba');
    ok((await monto(d)) === '$199.00', 'paga $199 al mes');
    ok(await d.getByText(/quedan \d+ días de prueba gratis, sin tarjeta/).isVisible(), 'cuántos días de prueba quedan');
    ok(await d.getByRole('note', { name: 'Tu prueba gratis' }).filter({ hasText: /^Te quedan \d+ días de prueba gratis/ }).isVisible(), 'y el aviso de arriba también lo dice');
    ok(await d.getByText(/Los datos para transferir aparecen aquí/).isVisible(), 'sin CLABE configurada no inventa datos de pago');

    // ── 2. Invitar a recepción y a un profesional adicional ──
    const invitar = d.locator('form', { has: d.getByRole('button', { name: 'Mandar invitación' }) });
    await invitar.getByLabel('Nombre', { exact: true }).fill('Rosa Recepción');
    await invitar.getByLabel('Correo').fill(ROSA);
    await invitar.getByRole('button', { name: 'Mandar invitación' }).click();
    await d.getByText(`Invitación enviada a ${ROSA}.`).waitFor();
    const link = await d.getByLabel('Link de la invitación', { exact: true }).inputValue();
    ok(/\/invitacion\/[A-Za-z0-9_-]{43}$/.test(link), 'la invitación da un link con token largo');
    const correo = await esperarCorreo(ROSA, 'te invitó a fissa');
    ok(!!correo, 'a Rosa le llega el correo de invitación');
    const cuerpo = await (await fetch(`${MAILPIT}/api/v1/message/${correo.ID}`)).json();
    ok(cuerpo.Text.includes(link), 'el correo trae el mismo link');
    await d.reload();
    ok(await d.getByRole('list', { name: 'Invitaciones pendientes' }).getByText(ROSA).isVisible(), 'queda en invitaciones pendientes');

    await invitar.getByLabel('Nombre', { exact: true }).fill('Socio');
    await invitar.getByLabel('Correo').fill(SOCIO);
    await invitar.getByLabel('Qué va a hacer').selectOption('PROFESIONAL_ADICIONAL');
    await invitar.getByRole('button', { name: 'Mandar invitación' }).click();
    await d.getByText(`Invitación enviada a ${SOCIO}.`).waitFor();
    await invitar.getByLabel('Correo').fill(SOCIO);
    await invitar.getByRole('button', { name: 'Mandar invitación' }).click();
    await d.getByText(/Ya invitaste a ese correo/).waitFor();
    ok(true, 'no invita dos veces al mismo correo');
    await d.reload();
    const linkSocio = await d.getByLabel(`Link de la invitación de ${SOCIO}`).inputValue();
    await d.getByRole('button', { name: `Cancelar invitación de ${SOCIO}` }).click();
    await d.getByLabel(`Link de la invitación de ${SOCIO}`).waitFor({ state: 'detached' });
    ok(true, 'la invitación cancelada sale de la lista');
    await d.screenshot({ path: out + 'configuracion.png', fullPage: true });

    // ── 3. Rosa acepta la invitación ──
    const r = await nueva();
    await r.goto(linkSocio);
    ok(await r.getByRole('heading', { name: 'Esta invitación se canceló' }).isVisible(), 'el link cancelado ya no sirve');
    await r.goto(link);
    ok(await r.getByText(/te invitó a su cuenta de fissa como recepción/).isVisible(), 'la invitación dice quién invita y para qué');
    await r.screenshot({ path: out + 'invitacion.png' });
    await r.getByLabel('Crea tu contraseña').fill('rosa-segura-1');
    await r.getByLabel('Repítela').fill('otra-cosa-99');
    await r.getByRole('button', { name: 'Crear mi usuario y entrar' }).click();
    await r.getByText('Las dos contraseñas no coinciden.').waitFor();
    ok(true, 'revisa que las contraseñas coincidan');
    await r.getByLabel('Crea tu contraseña').fill('rosa-segura-1');
    await r.getByLabel('Repítela').fill('rosa-segura-1');
    await r.getByRole('button', { name: 'Crear mi usuario y entrar' }).click();
    await r.waitForURL(/\/app\?bienvenida=1$/);
    ok(await r.getByText('Ya estás dentro').isVisible(), 'entra directo con la bienvenida');
    ok((await r.getByRole('link', { name: 'Resumen mensual' }).count()) === 0, 'recepción no ve el resumen de impuestos');
    await r.goto(link);
    ok(await r.getByRole('heading', { name: 'Esta invitación ya se usó' }).isVisible(), 'el link sirve una sola vez');

    await r.goto(B + '/app/configuracion');
    ok((await r.getByRole('heading', { name: 'Quién usa tu cuenta' }).count()) === 0 && (await r.getByTestId('monto-plan').count()) === 0, 'recepción no ve el plan ni los usuarios');
    await r.getByLabel('Contraseña actual').fill('rosa-segura-1');
    await r.getByLabel('Nueva contraseña').fill('rosa-segura-2');
    await r.getByLabel('Repite la nueva').fill('rosa-segura-2');
    await r.getByRole('button', { name: 'Cambiar contraseña' }).click();
    await r.getByText(/tu contraseña cambió/).waitFor();
    ok(true, 'recepción cambia su contraseña');

    // ── 4. Ayuda ──
    await r.goto(B + '/app/ayuda');
    await r.getByLabel('Buscar en la ayuda').fill('como cancelo una factura');
    ok((await r.getByRole('list', { name: 'Resultados' }).getByRole('link').first().innerText()).includes('Cancelar o corregir una factura'), 'el buscador encuentra sin acentos');
    await r.getByLabel('Buscar en la ayuda').fill('qwertyuiop');
    ok(await r.getByText(/No encontramos eso en la ayuda/).isVisible(), 'sin resultados invita a escribir');
    ok((await r.getByRole('link', { name: /Darle acceso a tu recepción/ }).count()) === 0, 'recepción no ve los artículos del dueño');
    const r404 = await r.goto(B + '/app/ayuda/usuario-de-recepcion');
    ok(r404.status() === 404, 'ni entrando directo');
    await r.goto(B + '/app/ayuda/cancelar-una-factura');
    ok(await r.getByRole('heading', { name: 'Cancelar o corregir una factura' }).isVisible(), 'el artículo abre');
    await r.getByLabel('Tu mensaje').fill('Un paciente me pide cambiar su factura de hace dos meses, ¿se puede?');
    await r.getByRole('button', { name: 'Mandar mensaje' }).click();
    await r.getByText(/Recibimos tu mensaje/).waitFor();
    ok(true, 'Escríbenos manda el mensaje');
    await r.goto(B + '/app/ayuda');
    ok(await r.getByRole('list', { name: 'Tus mensajes' }).getByText('Lo estamos viendo').isVisible(), 'el mensaje aparece en Ayuda');
    await r.screenshot({ path: out + 'ayuda.png', fullPage: true });

    // ── 5. El dueño cambia a Rosa: profesional ($298), recepción otra vez y desactivada ──
    await d.goto(B + '/app/configuracion');
    await d.getByRole('button', { name: 'Hacer profesional: Rosa Recepción' }).click();
    await d.getByRole('button', { name: 'Hacer recepción: Rosa Recepción' }).waitFor();
    await d.reload();
    ok((await monto(d)) === '$298.00', 'un profesional adicional suma $99');
    await d.getByRole('button', { name: 'Hacer recepción: Rosa Recepción' }).click();
    await d.getByRole('button', { name: 'Hacer profesional: Rosa Recepción' }).waitFor();
    await d.reload();
    ok((await monto(d)) === '$199.00', 'recepción va incluida');
    await d.getByRole('button', { name: 'Desactivar: Rosa Recepción' }).click();
    await d.getByRole('button', { name: 'Activar: Rosa Recepción' }).waitFor();
    await r.goto(B + '/app');
    ok(r.url() === B + '/entrar', 'la sesión de un usuario desactivado deja de servir');
    await r.goto(B + '/entrar');
    await r.fill('input[name=email]', ROSA);
    await r.fill('input[name=contrasena]', 'rosa-segura-2');
    await r.click('button[type=submit]');
    await r.getByText('El correo o la contraseña no coinciden.').waitFor();
    ok(true, 'y ya no puede entrar');
    await d.reload();
    await d.getByRole('button', { name: 'Activar: Rosa Recepción' }).click();
    await d.getByRole('button', { name: 'Desactivar: Rosa Recepción' }).waitFor();
    await entrar(r, ROSA, 'rosa-segura-2');
    ok(true, 'activada otra vez, entra con su contraseña nueva');

    // ── 6. Aviso de pago del dueño ──
    await d.reload();
    await d.getByLabel('Referencia o rastreo').fill('RASTREO123');
    await d.getByRole('button', { name: 'Ya transferí' }).click();
    await d.getByText(/confirmamos tu pago en un día hábil/).waitFor();
    ok(true, 'el dueño avisa que ya transfirió');
    await d.reload();
    ok(await d.getByText('Por confirmar').isVisible(), 'el aviso queda por confirmar');

    // ── 7. Administración ──
    const a = await nueva();
    await entrar(a, 'admin@fissa.local', process.env.ADMIN_PASS, '/admin');
    ok(await a.getByText(/2 mensajes sin responder/).isVisible(), 'el panel avisa de los mensajes');
    ok(await a.getByRole('row', { name: /Ana Demo/ }).getByText('En prueba').isVisible(), 'el cliente aparece en prueba con sus timbres');
    await a.screenshot({ path: out + 'admin-clientes.png', fullPage: true });
    await a.getByRole('link', { name: 'Por pagar' }).click();
    await a.waitForURL(/ver=POR_PAGAR/);
    await a.getByText('No hay clientes en este estado.').waitFor();
    ok((await a.getByRole('row', { name: /Ana Demo/ }).count()) === 0, 'el filtro por estado funciona');

    await a.goto(B + '/admin/mensajes');
    const tarjeta = a.locator('section', { hasText: 'Un paciente me pide cambiar su factura' });
    await tarjeta.getByLabel('Respuesta').fill('Sí: si es de este año, cancélala con «Tiene un error y la voy a rehacer».');
    await tarjeta.getByRole('button', { name: 'Responder' }).click();
    await tarjeta.waitFor({ state: 'detached' }); // respondido: sale de «Sin responder»
    ok(!!(await esperarCorreo(ROSA, 'Re: Duda: Cancelar o corregir una factura')), 'la respuesta le llega por correo a quien escribió');
    await a.goto(B + '/admin/mensajes?ver=respondidos');
    ok(await a.getByText(/Respuesta de admin@fissa.local/).isVisible(), 'queda en Respondidos con quién respondió');
    await a.goto(B + '/admin/mensajes');
    await a.screenshot({ path: out + 'admin-mensajes.png', fullPage: true });
    await r.goto(B + '/app/ayuda');
    ok(await r.getByText(/cancélala con «Tiene un error y la voy a rehacer»/).isVisible(), 'y la ve en Ayuda');

    await a.goto(B + '/admin');
    await a.getByRole('link', { name: 'Ana Demo' }).click();
    await a.waitForURL(/\/admin\/clientes\//);
    await a.getByRole('heading', { name: 'Pagos', exact: true }).waitFor();
    ok(await a.getByText(/Aviso del cliente/).isVisible(), 'la ficha muestra el aviso de pago');
    ok((await a.getByLabel('Referencia').inputValue()) === 'RASTREO123', 'con la referencia ya puesta');
    await a.getByRole('button', { name: 'Confirmar este pago' }).click();
    await a.getByText(/Aviso del cliente/).waitFor({ state: 'detached' }); // confirmado: el aviso se va
    ok(!!(await esperarCorreo('demo@fissa.local', 'quedó registrado')), 'al dueño le llega la confirmación del pago');
    await a.reload();
    ok((await a.getByRole('list', { name: 'Pagos registrados' }).getByText(/ref\. RASTREO123/).count()) === 1, 'el pago queda en la lista');
    await a.screenshot({ path: out + 'admin-cliente.png', fullPage: true });
    await d.reload();
    ok((await d.getByText('Por confirmar').count()) === 0, 'el aviso ya no está por confirmar');

    // ── 8. Plan vencido: no deja hacer facturas nuevas ──
    await sql.query(`UPDATE "Profesional" SET "pruebaHasta" = now() - interval '40 days' WHERE id = $1`, [demoId]);
    await sql.query(`DELETE FROM "Suscripcion" WHERE "profesionalId" = $1`, [demoId]);
    await d.goto(B + '/app');
    ok(await d.getByText('Tu prueba gratis terminó').isVisible(), 'Inicio avisa que la prueba terminó');
    await d.goto(B + '/app/facturar');
    ok(await d.getByText(/^Para hacer facturas nuevas necesitas un plan vigente/).isVisible() && (await d.getByRole('link', { name: 'Ver cómo pagar' }).count()) > 0 && (await d.getByRole('complementary', { name: 'Vista previa' }).count()) === 0, 'Facturar no deja hacer facturas nuevas y dice cómo pagar');
    await d.screenshot({ path: out + 'vencido.png' });
    await r.goto(B + '/app/facturar');
    ok(await r.getByText('Avísale al dueño de la cuenta.').isVisible(), 'recepción ve que le toca al dueño');
    await d.goto(B + '/app/facturas');
    ok(await d.getByRole('heading', { name: 'Mis facturas' }).isVisible(), 'sus facturas siguen a la mano');

    await a.reload();
    ok(await a.getByText('Prueba terminada').first().isVisible(), 'administración ve que la prueba terminó');
    await a.getByRole('button', { name: 'Registrar pago' }).click();
    await a.getByText(/registrado\.$/).waitFor();
    await d.goto(B + '/app/facturar');
    ok((await d.getByText(/necesitas un plan vigente/).count()) === 0 && (await d.getByRole('complementary', { name: 'Vista previa' }).count()) === 1, 'con el pago registrado vuelve a facturar');

    // ── 9. Celular ──
    const m = await nueva({ ...devices['iPhone 13'] });
    await entrar(m, 'demo@fissa.local');
    await m.goto(B + '/app/configuracion');
    const ancho = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(ancho <= 0, 'Configuración cabe en el celular sin moverse de lado');
    await m.screenshot({ path: out + 'configuracion-movil.png', fullPage: true });

    ok(errores.length === 0, 'sin errores en la consola' + (errores.length ? ': ' + errores.join(' | ') : ''));
  } finally {
    await sql.query(`UPDATE "Profesional" SET "pruebaHasta" = $2 WHERE id = $1`, [demoId, original]);
    await sql.query(`DELETE FROM "Suscripcion" WHERE "profesionalId" = $1`, [demoId]);
    await sql.end();
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
