/* eslint-disable @typescript-eslint/no-require-imports */
// FacturAPI «falso» para probar las organizaciones por profesional sin la User Secret Key real.
// Imita las formas de la especificación oficial (https://docs.facturapi.io/redocusaurus/api-es.yaml):
//   POST /v2/organizations, GET|PUT /v2/organizations/:id/apikeys/test|live, PUT …/legal, PUT …/certificate (multipart),
//   GET /v2/organizations/:id y /v2/organizations/me.
// Lo que sea timbrar (/v2/invoices…) con la llave de una de sus organizaciones lo reenvía al FacturAPI de pruebas real
// (llave inyectada por el proxy del entorno: «Bearer proxy-injected»). No guarda sellos ni contraseñas.
//   NODE_USE_ENV_PROXY=1 PUERTO=3999 node tests/e2e/facturapi-falso.cjs
const http = require('node:http');
const crypto = require('node:crypto');

const PUERTO = Number(process.env.PUERTO ?? 3999);
const REAL = 'https://www.facturapi.io/v2';
const LLAVE_USUARIO = process.env.LLAVE_USUARIO ?? 'sk_user_falsa_para_pruebas';
const orgs = new Map();
const registro = [];
let rechazarSello = null;

const json = (res, status, cuerpo) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(cuerpo));
};
const error = (res, status, message) => json(res, status, { message, status, ok: false, code: 'falso' });
const leer = (req) => new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(Buffer.concat(c))); });

function vista(o) {
  const pasos = [];
  if (!o.legal) pasos.push({ type: 'legal', description: 'Introduce tus datos fiscales' });
  if (!o.certificate) pasos.push({ type: 'certificate', description: 'Sube tu Certificado de Sello Digital (CSD)' });
  pasos.push({ type: 'logo', description: 'Sube tu logotipo' });
  if (!o.manifiesto) pasos.push({ type: 'manifiesto', description: 'Firma Carta Manifiesto' });
  return {
    id: o.id,
    created_at: o.creado,
    is_production_ready: pasos.every((p) => p.type === 'logo'),
    pending_steps: pasos,
    legal: { name: o.nombre, ...(o.legal ?? {}), tax_id: o.certificate?.rfc },
    certificate: o.certificate ? { has_certificate: true, expires_at: o.certificate.vence, serial_number: o.certificate.serie, updated_at: o.creado } : { has_certificate: false },
    fiel: { has_fiel: false },
  };
}

const orgPorLlave = (auth) => [...orgs.values()].find((o) => auth === `Bearer ${o.llaveTest}`);

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const auth = req.headers.authorization ?? '';
    const cuerpo = await leer(req);
    const ruta = url.pathname;
    const deUsuario = auth === `Bearer ${LLAVE_USUARIO}`;
    const org = orgPorLlave(auth);
    // Sin cuerpos: el de /certificate trae la contraseña.
    if (!ruta.startsWith('/__')) registro.push({ metodo: req.method, ruta, con: deUsuario ? 'usuario' : org ? `org:${org.id}` : 'otra' });

    // ── Control de la prueba ──
    if (ruta === '/__registro') return json(res, 200, registro);
    if (ruta === '/__rechazar-sello') { rechazarSello = url.searchParams.get('mensaje'); return json(res, 200, { ok: true }); }
    if (ruta === '/__manifiesto') { const o = orgs.get(url.searchParams.get('org')); if (o) o.manifiesto = true; return json(res, 200, { ok: !!o }); }
    if (ruta === '/__orgs') return json(res, 200, [...orgs.values()].map(vista));

    // ── Timbrado: se reenvía a FacturAPI de pruebas ──
    if (ruta.startsWith('/v2/invoices')) {
      if (!org) return error(res, 401, 'La API key proporcionada no es válida (falso).');
      const r = await fetch(REAL + ruta.slice(3) + url.search, {
        method: req.method,
        headers: { Authorization: 'Bearer proxy-injected', ...(req.headers['content-type'] ? { 'Content-Type': req.headers['content-type'] } : {}) },
        body: cuerpo.length ? cuerpo : undefined,
      });
      res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') ?? 'application/json' });
      return res.end(Buffer.from(await r.arrayBuffer()));
    }

    // ── Organizaciones ──
    if (ruta === '/v2/organizations/me' && req.method === 'GET') return org ? json(res, 200, vista(org)) : error(res, 401, 'Llave no válida.');
    if (!deUsuario) return error(res, 401, 'Esta operación requiere la User Secret Key.');
    if (ruta === '/v2/organizations' && req.method === 'POST') {
      const { name } = JSON.parse(cuerpo.toString() || '{}');
      if (!name) return error(res, 400, 'El campo "name" es requerido.');
      const id = crypto.randomBytes(12).toString('hex');
      const o = { id, nombre: name, creado: new Date().toISOString(), llaveTest: `sk_test_falsa_${crypto.randomBytes(8).toString('hex')}`, vivas: [] };
      orgs.set(id, o);
      return json(res, 200, vista(o));
    }
    const m = ruta.match(/^\/v2\/organizations\/([^/]+)(\/.*)?$/);
    const o = m && orgs.get(m[1]);
    if (!o) return error(res, 404, 'No se encontró la organización.');
    const sub = m[2] ?? '';
    if (sub === '' && req.method === 'GET') return json(res, 200, vista(o));
    if (sub === '/apikeys/test' && req.method === 'GET') return json(res, 200, o.llaveTest);
    if (sub === '/apikeys/live' && req.method === 'PUT') { const k = `sk_live_falsa_${crypto.randomBytes(8).toString('hex')}`; o.vivas.push(k); return json(res, 200, k); }
    if (sub === '/legal' && req.method === 'PUT') {
      const d = JSON.parse(cuerpo.toString() || '{}');
      for (const c of ['name', 'legal_name', 'tax_system']) if (!d[c]) return error(res, 400, `El campo "${c}" es requerido.`);
      if (!d.address?.zip) return error(res, 400, 'El campo "address.zip" es requerido.');
      o.legal = { name: d.name, legal_name: d.legal_name, tax_system: d.tax_system, address: { zip: d.address.zip } };
      return json(res, 200, vista(o));
    }
    if (sub === '/certificate' && req.method === 'PUT') {
      if (!String(req.headers['content-type']).startsWith('multipart/form-data')) return error(res, 400, 'Se esperaba multipart/form-data.');
      const f = await new Request('http://x', { method: 'POST', headers: { 'content-type': req.headers['content-type'] }, body: cuerpo }).formData();
      const cer = f.get('cer'), key = f.get('key'), password = f.get('password');
      if (!(cer instanceof Blob) || !(key instanceof Blob) || typeof password !== 'string') return error(res, 400, 'Faltan los campos cer, key o password.');
      if (rechazarSello) { const msg = rechazarSello; rechazarSello = null; return error(res, 400, msg); }
      try {
        crypto.createPrivateKey({ key: Buffer.from(await key.arrayBuffer()), format: 'der', type: 'pkcs8', passphrase: password });
      } catch {
        return error(res, 400, 'La contraseña de la llave privada es incorrecta.');
      }
      const x = new crypto.X509Certificate(Buffer.from(await cer.arrayBuffer()));
      const rfc = (x.subject.match(/x500UniqueIdentifier=([A-Z&Ñ]{3,4}\d{6}[A-Z\d]{3})/) ?? x.subject.match(/2\.5\.4\.45=([A-Z&Ñ]{3,4}\d{6}[A-Z\d]{3})/) ?? [])[1];
      o.certificate = { rfc, vence: new Date(x.validTo).toISOString(), serie: x.serialNumber };
      return json(res, 200, vista(o));
    }
    return error(res, 404, `Ruta no imitada: ${req.method} ${ruta}`);
  })
  .listen(PUERTO, () => console.log(`FacturAPI falso en http://localhost:${PUERTO}/v2`));
