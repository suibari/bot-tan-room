const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { secp256k1 } = require('@noble/curves/secp256k1.js');
const { base58 } = require('@scure/base');

const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const otherDid = 'did:plc:zyxwvutsrqponmlkjihgfedc';

function load(path, bindings = {}) {
  const source = ts.transpileModule(fs.readFileSync(require.resolve(path), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const context = {
    exports: {},
    Response, URLSearchParams, TextEncoder, TextDecoder, atob, btoa, crypto, AbortSignal,
    console: { warn() {}, error() {} },
    require: name => bindings[name] ?? require(name),
    ...bindings,
  };
  vm.runInNewContext(source, context);
  return context.exports;
}

const identity = load('../src/lib/roomIdentity.ts');

test('session cookie uses the verified DID and requires an exact OAuth match', async () => {
  const created = [];
  const handler = load('../src/pages/api/session.ts', {
    '@/lib/roomIdentity': identity,
    '@/lib/serviceAuthVerifier': { verifyServiceAuth: async () => did },
    '@/lib/session': { createSessionCookie: async value => {
      created.push(value);
      return 'test-cookie';
    } },
  }).default;
  const request = expectedDid => new Request('https://room.example/api/session', {
    method: 'POST',
    headers: { Authorization: 'Bearer verified-fixture', ...(expectedDid && { 'X-Room-OAuth-DID': expectedDid }) },
  });
  for (const expectedDid of [undefined, otherDid]) {
    const response = await handler(request(expectedDid));
    assert.equal(response.status, 401);
    assert.equal(response.headers.has('set-cookie'), false);
  }
  assert.deepEqual(created, []);
  const response = await handler(request(did));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('set-cookie'), 'test-cookie');
  assert.deepEqual(await response.json(), { did });
  assert.deepEqual(created, [did]);
});

test('OAuth establishment sends its account DID and checks the confirmed DID', async () => {
  const find = confirmed => load('../src/features/auth/roomSession.ts', {
    '@/lib/roomIdentity': identity,
    fetch: async (url, { headers }) => {
      assert.equal(url, '/api/session');
      assert.equal(headers['X-Room-OAuth-DID'], did);
      return Response.json({ did: confirmed });
    },
  }).establishRoomSession;
  const session = {
    did,
    fetchHandler: async () => Response.json({ token: 'oauth-fixture' }),
    getTokenInfo: () => ({ scope: `rpc:${identity.ROOM_SESSION_LXM}` }),
  };
  assert.equal((await find(did)(session)).ok, true);
  assert.equal((await find(otherDid)(session)).ok, false);
});

test('OAuth callbacks revoke a different account when an explicit DID was requested', async () => {
  const { checkRoomOAuthCallback } = load('../src/features/auth/roomSession.ts', {
    '@/lib/roomIdentity': identity,
  });
  const revoked = [];
  const revoke = async value => { revoked.push(value); };
  await checkRoomOAuthCallback({ state: did, session: { did } }, revoke);
  await checkRoomOAuthCallback({ state: 'handle.example', session: { did } }, revoke);
  await checkRoomOAuthCallback({ session: { did } }, revoke);
  assert.deepEqual(revoked, []);
  await assert.rejects(checkRoomOAuthCallback({ state: did, session: { did: otherDid } }, revoke), /requested account/);
  assert.deepEqual(revoked, [otherDid]);
});

test('service auth accepts the account signing key from matching DID metadata', async () => {
  const { secretKey, publicKey } = secp256k1.keygen();
  const publicKeyMultibase = 'z' + base58.encode(Uint8Array.from([0xe7, 0x01, ...publicKey]));
  const claims = {
    iss: did, aud: identity.ROOM_SERVICE_DID, lxm: identity.ROOM_SESSION_LXM,
    exp: Math.floor(Date.now() / 1000) + 30,
  };
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const message = `${encode({ alg: 'ES256K' })}.${encode(claims)}`;
  const signature = secp256k1.sign(Buffer.from(message), secretKey);
  const token = `${message}.${Buffer.from(signature).toString('base64url')}`;
  const options = { audiences: [claims.aud], lxm: claims.lxm };
  const method = { id: '#atproto', controller: did, type: 'Multikey', publicKeyMultibase };
  const verify = doc => load('../src/lib/serviceAuthVerifier.ts', {
    fetch: async (url, fetchOptions) => {
      assert.equal(url, `https://plc.directory/${encodeURIComponent(did)}`);
      assert.equal(fetchOptions.redirect, 'manual');
      return Response.json(doc);
    },
  }).verifyServiceAuth;

  for (const id of ['#atproto', `${did}#atproto`]) {
    assert.equal(await verify({ id: did, verificationMethod: [{ ...method, id }] })(token, options), did);
  }
  const diagnosticToken = `${message}.invalid-signature-fixture`;
  await assert.rejects(verify({ id: otherDid, verificationMethod: [] })(diagnosticToken, options), /document id/);
  await assert.rejects(verify({ id: did, verificationMethod: [{ ...method, controller: otherDid }] })(diagnosticToken, options), /no #atproto Multikey/);
});
