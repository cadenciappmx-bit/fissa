/* eslint-disable @typescript-eslint/no-require-imports */
// La cuenta de administración puede cambiar su contraseña en /admin/cuenta (enlace en su menú de cuenta).
// Requiere la app corriendo, los datos de npm run db:sembrar y ADMIN_PASS con la contraseña de admin@fissa.local.
//   ADMIN_PASS=… node tests/e2e/admin-cuenta.cjs
const { chromium } = require('playwright');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
(async () => {
  const actual = process.env.ADMIN_PASS;
  if (!actual) throw new Error('Falta ADMIN_PASS');
  const nueva = 'Nueva-clave-de-prueba-2027';
  const b = await chromium.launch();
  const errores = [];
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', (e) => errores.push(e.message));
  const entrar = async (clave) => {
    await p.goto(B + '/entrar');
    await p.fill('input[name=email]', 'admin@fissa.local');
    await p.fill('input[name=contrasena]', clave);
    await p.click('button[type=submit]');
    await p.waitForURL(/\/admin/);
  };
  try {
    await entrar(actual);
    await p.getByRole('button', { name: /^Cuenta de / }).click();
    await p.getByRole('dialog', { name: 'Menú de cuenta' }).getByRole('link', { name: 'Cambiar contraseña' }).click();
    await p.waitForURL(B + '/admin/cuenta');
    ok(true, 'el menú de cuenta de admin lleva a cambiar la contraseña');
    const llenar = async (a, n, c) => {
      await p.fill('input[name=actual]', a);
      await p.fill('input[name=nueva]', n);
      await p.fill('input[name=confirmar]', c);
      await p.getByRole('button', { name: 'Cambiar contraseña' }).click();
    };
    await llenar('equivocada', nueva, nueva);
    await p.getByText('Tu contraseña actual no es esa.').waitFor();
    ok(true, 'rechaza una contraseña actual equivocada');
    await llenar(actual, nueva, 'otra-distinta-123');
    await p.getByText('Las dos contraseñas nuevas no coinciden.').waitFor();
    ok(true, 'pide que la nueva coincida');
    await llenar(actual, nueva, nueva);
    await p.getByText(/Listo: tu contraseña cambió/).waitFor();
    ok(true, 'cambia la contraseña');
    await p.screenshot({ path: out + 'admin-cuenta.png' });
    await p.context().clearCookies();
    await entrar(nueva);
    ok(true, 'entra con la contraseña nueva');
    // La deja como estaba para las demás pruebas
    await p.goto(B + '/admin/cuenta');
    await llenar(nueva, actual, actual);
    await p.getByText(/Listo: tu contraseña cambió/).waitFor();
    ok(errores.length === 0, 'sin errores en la página');
    console.log('\nCuenta de administración: todo bien.');
  } finally {
    await b.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
