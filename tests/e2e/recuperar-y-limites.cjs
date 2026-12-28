/* eslint-disable @typescript-eslint/no-require-imports */
// Recuperar la contraseña por correo, cerrar sesiones al cambiarla y límite de intentos al entrar.
// Requiere la app corriendo, Mailpit y los datos de npm run db:sembrar.
//   node tests/e2e/recuperar-y-limites.cjs
const { chromium } = require('playwright');
const { Client } = require('pg');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };

const correosPara = async (para) => {
  const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + para)}`);
  return (await r.json()).messages ?? [];
};
const esperarCorreo = async (para, cuantos) => {
  for (let i = 0; i < 60; i++) {
    const m = await correosPara(para);
    if (m.length >= cuantos) return m[0];
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
};
const linkDelCorreo = async (id) => {
  const m = await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json();
  return m.Text.match(/https?:\/\/\S+\/recuperar\/[A-Za-z0-9_-]{43}/)[0];
};

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const vigilar = (p) => {
    p.on('pageerror', (e) => errores.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errores.push(`${p.url()}: ${m.text()}`));
  };
  const nuevo = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    vigilar(p);
    return p;
  };
  const entrar = async (p, email, contrasena) => {
    await p.goto(B + '/entrar');
    await p.fill('input[name=email]', email);
    await p.fill('input[name=contrasena]', contrasena);
    await p.click('button[type=submit]');
  };
  const sql = new Client({ connectionString: process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa' });
  await sql.connect();
  const email = `rita${Date.now()}@ejemplo.mx`;

  try {
    // Una cuenta nueva para no tocar las de ejemplo
    const a = await nuevo();
    await a.goto(B + '/registro?profesion=nutricion');
    await a.fill('input[name=nombre]', 'Rita Recupera');
    await a.fill('input[name=email]', email);
    await a.fill('input[name=contrasena]', 'contrasena-vieja');
    await a.check('input[name=acepto]');
    await a.click('button[type=submit]');
    await a.waitForURL(B + '/app/alta/profesion');

    // ── 1. Pedir el link ──
    const b = await nuevo();
    await b.goto(B + '/entrar');
    await b.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click();
    await b.waitForURL(B + '/recuperar');
    ok(true, 'al entrar hay «¿Olvidaste tu contraseña?»');
    await b.fill('input[name=email]', 'nadie-con-esta-cuenta@ejemplo.mx');
    await b.click('button[type=submit]');
    await b.getByText('Revisa tu correo').waitFor();
    ok(true, 'con un correo sin cuenta responde igual: no revela qué correos están registrados');
    await new Promise((r) => setTimeout(r, 1500));
    ok((await correosPara('nadie-con-esta-cuenta@ejemplo.mx')).length === 0, 'y no manda nada');

    await b.goto(B + '/recuperar');
    await b.fill('input[name=email]', email.toUpperCase());
    await b.click('button[type=submit]');
    await b.getByText('Revisa tu correo').waitFor();
    await b.screenshot({ path: out + 'recuperar-enviado.png' });
    const correo = await esperarCorreo(email, 1);
    ok(correo && correo.Subject === 'Cambia tu contraseña de fissa', 'llega el correo con el link (aunque escriba el correo en mayúsculas)');
    const link = await linkDelCorreo(correo.ID);
    const guardado = (await sql.query(`SELECT r."tokenHash" FROM "RecuperacionContrasena" r JOIN "Usuario" u ON u.id = r."usuarioId" WHERE u.email = $1`, [email])).rows[0];
    ok(!link.includes(guardado.tokenHash), 'en la base solo queda la huella del link');

    // ── 2. Escribir la nueva ──
    await b.goto(link);
    ok(await b.getByText(`Para ${email}.`).isVisible(), 'el link abre la pantalla para escribir la nueva, con su correo');
    await b.fill('input[name=contrasena]', 'contrasena-nueva');
    await b.fill('input[name=confirmar]', 'otra-distinta');
    await b.click('button[type=submit]');
    await b.getByText('Las dos contraseñas no coinciden.').waitFor();
    ok(true, 'si no coinciden, lo dice');
    await b.screenshot({ path: out + 'recuperar-nueva.png' });
    await b.fill('input[name=contrasena]', 'contrasena-nueva');
    await b.fill('input[name=confirmar]', 'contrasena-nueva');
    await b.click('button[type=submit]');
    await b.waitForURL(B + '/entrar?contrasena=nueva');
    ok(await b.getByText('Tu contraseña cambió').isVisible(), 'al guardar, lleva a entrar y lo confirma');

    // La sesión que estaba abierta en otro aparato se cierra
    await a.goto(B + '/app');
    ok(a.url().startsWith(B + '/entrar'), 'la sesión abierta en otro aparato se cerró');

    await entrar(b, email, 'contrasena-vieja');
    await b.getByText('El correo o la contraseña no coinciden.').waitFor();
    ok(true, 'la contraseña vieja ya no sirve');
    await entrar(b, email, 'contrasena-nueva');
    await b.waitForURL((u) => u.pathname.startsWith('/app'));
    ok(true, 'con la nueva entra');

    await a.goto(link);
    ok(await a.getByText('Este link ya se usó').isVisible(), 'el link sirve una sola vez');
    await a.goto(B + '/recuperar/esto-no-es-un-token-valido-para-nada-123456');
    ok(await a.getByText('Este link no sirve').isVisible(), 'un link inventado no sirve');

    // ── 3. Cambiar la contraseña en Configuración cierra las demás sesiones ──
    await entrar(a, email, 'contrasena-nueva');
    await a.waitForURL((u) => u.pathname.startsWith('/app'));
    await b.goto(B + '/app/configuracion');
    await b.fill('input[name=actual]', 'contrasena-nueva');
    await b.fill('input[name=nueva]', 'contrasena-tercera');
    await b.fill('input[name=confirmar]', 'contrasena-tercera');
    await b.click('text=Cambiar contraseña');
    await b.getByText(/cerramos tu sesión en otros aparatos/).waitFor();
    await b.goto(B + '/app/configuracion');
    ok(b.url() === B + '/app/configuracion', 'quien cambió la contraseña sigue dentro');
    await a.goto(B + '/app');
    ok(a.url().startsWith(B + '/entrar'), 'y en el otro aparato se cerró la sesión');

    // ── 4. Límite de intentos al entrar ──
    for (let i = 0; i < 5; i++) {
      await entrar(a, email, `equivocada-${i}`);
      await a.getByText('El correo o la contraseña no coinciden.').waitFor();
    }
    await entrar(a, email, 'contrasena-tercera'); // ¡la correcta!
    await a.getByText(/Por seguridad pausamos la entrada con este correo \d+ minutos/).waitFor();
    ok(a.url().startsWith(B + '/entrar'), 'tras 5 intentos equivocados, ni con la contraseña correcta entra: pausa unos minutos');
    await a.screenshot({ path: out + 'limite-entrar.png' });
    const guardados = (await sql.query(`SELECT clave FROM "IntentoAcceso"`)).rows.map((r) => r.clave).join(' ');
    ok(!guardados.includes('rita') && !guardados.includes('127.0.0.1'), 'los intentos se guardan como huellas, sin el correo ni la IP');
    await entrar(a, 'demo@fissa.local', 'fissa1234');
    await a.waitForURL(B + '/app');
    ok(true, 'otro correo desde la misma conexión sí entra');

    // ── 5. Límite de links ──
    const c = await nuevo();
    for (let i = 0; i < 2; i++) {
      await c.goto(B + '/recuperar');
      await c.fill('input[name=email]', email);
      await c.click('button[type=submit]');
      await c.getByText('Revisa tu correo').waitFor();
    }
    await c.goto(B + '/recuperar');
    await c.fill('input[name=email]', email);
    await c.click('button[type=submit]');
    await c.getByText(/Ya se pidieron varios links para este correo/).waitFor();
    ok(true, 'después de 3 links en una hora para el mismo correo, pide esperar');

    ok(errores.length === 0, 'sin errores en la consola: ' + errores.join(' | '));
  } finally {
    await sql.query(`DELETE FROM "IntentoAcceso"`);
    await sql.end();
    await browser.close();
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
