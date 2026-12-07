const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.transpileModule(fs.readFileSync(require.resolve('../src/pages/api/room-decor.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

const ENV = {
  CF_ACCESS_CLIENT_ID_DB: 'id', CF_ACCESS_CLIENT_SECRET_DB: 'secret', CF_ACCOUNT_ID: 'acc',
  CF_R2_ACCESS_KEY_ID: 'k', CF_R2_SECRET_ACCESS_KEY: 's', CF_R2_BUCKET_NAME: 'bucket',
};

const NOW = Date.parse('2026-12-07T00:00:00Z');
const FUTURE = new Date(NOW + 86400_000).toISOString();

function setup({ rows = [], env = ENV, dbStatus = 200 } = {}) {
  const fetches = [], signed = [];
  const context = {
    exports: {}, Response, URLSearchParams, Promise,
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [NOW])); }
      static now() { return NOW; }
    },
    console: { error() {} },
    process: { env },
    require: name => {
      if (name === '@aws-sdk/client-s3') return {
        S3Client: class {},
        GetObjectCommand: class { constructor(input) { this.input = input; } },
      };
      if (name === '@aws-sdk/s3-request-presigner') return {
        getSignedUrl: async (_client, command, opts) => {
          signed.push({ ...command.input, ...opts });
          return `https://signed.example/${command.input.Key}`;
        },
      };
      throw new Error(`unexpected import: ${name}`);
    },
    fetch: async (url, options) => {
      fetches.push({ url, ...options });
      return new Response(JSON.stringify(rows), { status: dbStatus });
    },
  };
  vm.runInNewContext(source, context);
  return { get: (method = 'GET') => context.exports.default({ method }), fetches, signed };
}

test('returns the newest five ready items with signed URLs and no giver', async () => {
  const state = setup({ rows: [
    { id: 3, content: 'めんだこのぬいぐるみ', decor_size: 'M', decor_image_key: 'decor/3.png', decor_display_until: FUTURE, did: 'did:leak' },
    { id: 2, content: 'ギター', decor_size: 'L', decor_image_key: 'decor/2.png', decor_display_until: FUTURE },
    { id: 1, content: '飴', decor_size: null, decor_image_key: 'decor/1.png', decor_display_until: FUTURE },
  ] });
  const res = await state.get();
  assert.equal(res.status, 200);
  assert.match(res.headers.get('Cache-Control'), /max-age=60/);
  const { items } = await res.json();
  assert.deepEqual(items, [
    { id: 3, url: 'https://signed.example/decor/3.png', content: 'めんだこのぬいぐるみ', size: 'M' },
    { id: 2, url: 'https://signed.example/decor/2.png', content: 'ギター', size: 'L' },
    { id: 1, url: 'https://signed.example/decor/1.png', content: '飴', size: 'M' },
  ]);
  assert.deepEqual(state.signed.map(s => [s.Bucket, s.expiresIn]), [['bucket', 3600], ['bucket', 3600], ['bucket', 3600]]);

  const url = new URL(state.fetches[0].url);
  assert.equal(url.pathname, '/gifts');
  assert.equal(url.searchParams.get('decor_status'), 'eq.ready');
  assert.match(url.searchParams.get('decor_display_until'), /^gt\.\d{4}-\d{2}-\d{2}T/);
  assert.equal(url.searchParams.get('order'), 'decor_display_until.desc');
  assert.equal(url.searchParams.get('limit'), '5');
  assert.ok(!url.searchParams.get('select').includes('did'));
  assert.equal(state.fetches[0].headers['cf-access-client-id'], 'id');
});

test('bounds signed URLs and cache freshness by the earliest live decoration deadline', async () => {
  const state = setup({ rows: [
    { id: 3, content: '花束', decor_image_key: 'decor/3.png', decor_display_until: FUTURE },
    { id: 2, content: 'ギター', decor_image_key: 'decor/2.png', decor_display_until: new Date(NOW + 27_500).toISOString() },
    { id: 1, content: '飴', decor_image_key: 'decor/1.png', decor_display_until: new Date(NOW).toISOString() },
    { id: 4, content: '紅茶', decor_image_key: 'decor/4.png', decor_display_until: null },
  ] });
  const res = await state.get();
  assert.equal(res.headers.get('Cache-Control'), 'public, max-age=27, s-maxage=27, must-revalidate');
  assert.deepEqual(state.signed.map(s => [s.Key, s.expiresIn, s.signingDate.getTime()]), [
    ['decor/3.png', 3600, NOW], ['decor/2.png', 27, NOW],
  ]);
  const { items } = await res.json();
  assert.deepEqual(items.map(item => Object.keys(item)), Array(2).fill(['id', 'url', 'content', 'size']));
});

test('routes signed R2 images around the PWA runtime cache', () => {
  const config = { module: { exports: {} }, process: { env: {} }, require: (name) => {
    if (name === './next-i18next.config') return { i18n: {} };
    assert.equal(name, '@ducanh2912/next-pwa');
    return { default: options => () => options };
  } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../next.config.js'), 'utf8'), config);
  const r2Image = 'https://bucket.account.r2.cloudflarestorage.com/decor/3.png';
  const route = config.module.exports.runtimeCaching.find(({ urlPattern }) => urlPattern.test(r2Image));
  assert.equal(route.handler, 'NetworkOnly');
  assert.equal(route.options.fetchOptions.cache, 'no-store');
});

test('empty room returns an empty list', async () => {
  const res = await setup().get();
  assert.deepEqual(await res.json(), { items: [] });
});

test('missing configuration, DB failure and other methods fail without signing', async () => {
  for (const [state, status] of [
    [setup({ env: { ...ENV, CF_R2_BUCKET_NAME: '' } }), 500],
    [setup({ dbStatus: 502 }), 500],
  ]) {
    assert.equal((await state.get()).status, status);
    assert.equal(state.signed.length, 0);
  }
  assert.equal((await setup().get('POST')).status, 405);
});
