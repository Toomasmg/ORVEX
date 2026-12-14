import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { verifyLicense } from '../app/license/verify.js';
import { LICENSE_PUBLIC_KEY } from '../app/license/public-key.js';
import { toPdf, toPdfDocument } from '../app/export/pdf.js';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pub = publicKey.export({ format: 'jwk' });
const issue = (data, key = privateKey) => {
  const body = Buffer.from(JSON.stringify(data)).toString('base64url');
  return `ORVEX1.${body}.${sign('sha256', Buffer.from(`ORVEX1.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
};
const ok = { v: 1, name: 'Ana', plan: 'personal', id: 'abc', exp: null };

test('una licencia bien firmada se acepta y devuelve sus datos', async () => {
  const r = await verifyLicense(issue(ok), pub);
  assert.equal(r.ok, true);
  assert.deepEqual(r.info, { name: 'Ana', plan: 'personal', id: 'abc', expires: null });
});

test('tolera espacios y saltos de línea al pegar', async () => {
  const k = issue(ok);
  assert.equal((await verifyLicense(`  ${k.slice(0, 40)}\n${k.slice(40)}  `, pub)).ok, true);
});

test('una licencia vencida o con fecha inválida se rechaza', async () => {
  assert.match((await verifyLicense(issue({ ...ok, exp: '2020-01-01' }), pub)).reason, /venci/);
  assert.equal((await verifyLicense(issue({ ...ok, exp: '2099-01-01' }), pub)).ok, true);
  assert.equal((await verifyLicense(issue({ ...ok, exp: 'mañana' }), pub)).ok, false);
});

test('una licencia alterada, de otra clave o mal formada se rechaza', async () => {
  const other = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  assert.equal((await verifyLicense(issue(ok, other.privateKey), pub)).ok, false, 'firmada por otro');
  const k = issue(ok).split('.');
  const forged = `${k[0]}.${Buffer.from(JSON.stringify({ ...ok, plan: 'estudio' })).toString('base64url')}.${k[2]}`;
  assert.equal((await verifyLicense(forged, pub)).ok, false, 'datos cambiados');
  for (const bad of ['', 'hola', 'ORVEX1.a', 'ORVEX2.a.b', 'ORVEX1.a.b.c', 'x'.repeat(5000)]) assert.equal((await verifyLicense(bad, pub)).ok, false, bad.slice(0, 10));
  assert.equal((await verifyLicense(issue({ ...ok, plan: 'gratis' }), pub)).ok, false, 'plan desconocido');
});

test('la clave pública que trae la app es una clave P-256 válida', async () => {
  assert.equal(LICENSE_PUBLIC_KEY.crv, 'P-256');
  assert.equal((await verifyLicense('ORVEX1.e30.AAAA', LICENSE_PUBLIC_KEY)).ok, false);
});

test('los PDF sin licencia llevan la marca de prueba y con licencia no', () => {
  const d = { entities: [], bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100 }, lines: ['a', 'b'] };
  assert.match(toPdf(d, { unlicensed: true }), /VERSION DE PRUEBA/);
  assert.ok(!/VERSION DE PRUEBA/.test(toPdf(d)));
  assert.match(toPdfDocument([{ kind: 'cover', title: 'c', index: [] }], { unlicensed: true }), /VERSION DE PRUEBA/);
});
