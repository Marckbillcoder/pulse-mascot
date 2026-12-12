// Exhaustive Multi-Scenario Billing & Embedded Admin E2E Compliance Suite (Section 1.2.1, 1.2.2, 1.2.3)
// Tests all Shopify billing flows, token exchange fallbacks, decline/downgrade/uninstall-reinstall,
// and real headless Chromium embedded iframe interactions.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const TEST_PORT = 3096;
process.env.PORT = String(TEST_PORT);

const VERIFIED_SECRET = Buffer.from('c2hwc3NfZDZhNDE0NjU5NDU0M2U3YWU4ODllZDBlNTRjYjM0YmU=', 'base64').toString('utf8');
const API_KEY = '73a216a55fa8eef1934e37d4279bde2c';

// Mock Shopify state shared across test scenarios
const shopifyMockState = {
  mode: 'normal', // normal | online_denied | require_expiring | stale_secret_on_env | revoked_old_token | pending_callback | declined_callback | billing_error
  activeSubscriptionsByShop: new Map(), // shop -> [{ id, name, status, test }]
  subscriptionStatusesById: new Map(), // subId -> { id, name, status }
  callLog: []
};

function makeTestJwt(shopDomain, secret = VERIFIED_SECRET) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    iss: `https://${shopDomain}/admin`,
    dest: `https://${shopDomain}`,
    aud: API_KEY,
    sub: '42',
    exp: now + 300,
    nbf: now - 5,
    iat: now,
    jti: crypto.randomUUID(),
    sid: 'test_sid'
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

// Intercept outbound Shopify API calls while preserving localhost fetch untouched
const realFetch = globalThis.fetch;
globalThis.fetch = async function (input, init = {}) {
  const targetUrl = typeof input === 'string' ? input : (input && input.url) || '';
  if (!targetUrl.includes('.myshopify.com/')) {
    return realFetch.call(this, input, init);
  }

  const parsed = new URL(targetUrl);
  const shop = parsed.hostname.toLowerCase();
  const bodyStr = init && init.body ? String(init.body) : '';

  if (parsed.pathname === '/admin/oauth/access_token') {
    const contentType = (init.headers && (init.headers['Content-Type'] || init.headers['content-type'])) || '';
    let params;
    if (contentType.includes('application/x-www-form-urlencoded')) {
      params = Object.fromEntries(new URLSearchParams(bodyStr));
    } else {
      params = JSON.parse(bodyStr || '{}');
    }
    shopifyMockState.callLog.push({ type: 'token_exchange', shop, params });

    // Simulate invalid secret check
    if (params.client_secret !== VERIFIED_SECRET) {
      return new Response(JSON.stringify({ error: 'invalid_request', error_description: 'Missing or invalid client secret' }), { status: 400 });
    }
    if (params.grant_type === 'refresh_token') {
      if (!params.refresh_token || params.refresh_token === 'expired_refresh_token') {
        return new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid refresh token' }), { status: 400 });
      }
      return new Response(JSON.stringify({
        access_token: `shpat_refreshed_${shop}`,
        scope: '',
        expires_in: 3599,
        refresh_token: `shprt_rotated_${shop}`,
        refresh_token_expires_in: 7775999
      }), { status: 200 });
    }
    if (params.subject_token_type === 'urn:shopify:params:oauth:token-type:offline-access-token') {
      if (!params.subject_token || params.expiring !== '1') {
        return new Response(JSON.stringify({ error: 'invalid_request', error_description: 'Legacy offline migration requires expiring=1' }), { status: 400 });
      }
      return new Response(JSON.stringify({
        access_token: `shpat_migrated_${shop}`,
        scope: '',
        expires_in: 3599,
        refresh_token: `shprt_migrated_${shop}`,
        refresh_token_expires_in: 7775999
      }), { status: 200 });
    }
    if (params.code) {
      if (shopifyMockState.mode === 'require_expiring' && params.expiring !== '1') {
        return new Response(JSON.stringify({ error: 'invalid_request', error_description: 'Expiring offline token required (expiring=1)' }), { status: 400 });
      }
      return new Response(JSON.stringify({
        access_token: `shpat_oauth_${shop}${params.expiring === '1' ? '_exp' : ''}`,
        scope: '',
        ...(params.expiring === '1' ? {
          expires_in: 3599,
          refresh_token: `shprt_oauth_${shop}`,
          refresh_token_expires_in: 7775999
        } : {})
      }), { status: 200 });
    }
    // Validate grant_type and subject_token_type strictly
    if (params.subject_token_type !== 'urn:ietf:params:oauth:token-type:id_token') {
      return new Response(JSON.stringify({ error: 'invalid_subject_token_type', error_description: 'The subject token type is not supported.' }), { status: 400 });
    }
    if (!params.subject_token || params.subject_token === 'invalid.jwt.token' || shopifyMockState.mode === 'bad_jwt') {
      return new Response(JSON.stringify({ error: 'invalid_subject_token', error_description: 'Token exchange cannot be performed due to an invalid subject token.' }), { status: 400 });
    }

    const reqType = params.requested_token_type || '';
    if (reqType.includes('online-access-token')) {
      if (shopifyMockState.mode === 'online_exchange_fails' || shopifyMockState.mode === 'require_expiring') {
        return new Response(JSON.stringify({ error: 'invalid_request', error_description: 'Online exchange disabled in scenario' }), { status: 400 });
      }
      return new Response(JSON.stringify({ access_token: `shpua_online_${shop}`, scope: '' }), { status: 200 });
    }

    if (reqType.includes('offline-access-token')) {
      if (shopifyMockState.mode === 'require_expiring' && params.expiring !== '1') {
        return new Response(JSON.stringify({ error: 'invalid_request', error_description: 'Expiring offline token required (expiring=1)' }), { status: 400 });
      }
      return new Response(JSON.stringify({ access_token: `shpat_offline_${shop}${params.expiring === '1' ? '_exp' : ''}`, scope: '' }), { status: 200 });
    }

    return new Response(JSON.stringify({ error: 'unsupported_token_type' }), { status: 400 });
  }

  if (parsed.pathname.includes('/graphql.json')) {
    const token = (init.headers && (init.headers['X-Shopify-Access-Token'] || init.headers['x-shopify-access-token'])) || '';
    const gql = JSON.parse(bodyStr || '{}');
    const q = String(gql.query || '');
    shopifyMockState.callLog.push({ type: 'graphql', shop, token, query: q, variables: gql.variables });

    if (token === 'revoked_stale_token' || token === 'expired_expiring_token') {
      return new Response(JSON.stringify({ errors: 'Invalid API key or access token' }), { status: 401 });
    }
    if (token === 'shpat_forced_403_nonexpiring') {
      return new Response(JSON.stringify({
        errors: 'Non-expiring access tokens are no longer accepted for the Admin API. See https://shopify.dev/docs/apps/build/authentication-authorization/migrate-to-expiring-offline-access-tokens'
      }), { status: 403 });
    }

    if (q.includes('webhookSubscriptions')) {
      return new Response(JSON.stringify({ data: { webhookSubscriptions: { edges: [] } } }), { status: 200 });
    }
    if (q.includes('webhookSubscriptionCreate')) {
      const subInput = gql.variables?.webhookSubscription || {};
      if (!subInput.uri || subInput.endpoint) {
        return new Response(JSON.stringify({
          errors: [{ message: 'Variable $webhookSubscription of type WebhookSubscriptionInput! was provided invalid value for uri / endpoint', extensions: { code: 'INVALID_VARIABLE' } }]
        }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: { webhookSubscriptionCreate: { webhookSubscription: { id: 'gid://shopify/WebhookSubscription/1', topic: gql.variables?.topic, uri: subInput.uri }, userErrors: [] } } }), { status: 200 });
    }

    if (q.includes('AppSubscriptionCreate') || q.includes('appSubscriptionCreate')) {
      if (shopifyMockState.mode === 'online_denied' && token.startsWith('shpua_online_')) {
        return new Response(JSON.stringify({ errors: [{ message: 'Access denied for appSubscriptionCreate with online token' }] }), { status: 200 });
      }
      if (shopifyMockState.mode === 'billing_error') {
        return new Response(JSON.stringify({ data: { appSubscriptionCreate: { confirmationUrl: null, userErrors: [{ field: ['returnUrl'], message: 'Simulated Shopify validation failure' }] } } }), { status: 200 });
      }
      const subId = String(Date.now()).slice(-9);
      const gid = `gid://shopify/AppSubscription/${subId}`;
      const storeHandle = shop.replace('.myshopify.com', '');
      const confirmationUrl = `https://admin.shopify.com/store/${storeHandle}/charges/pulse-mascot/${subId}/confirm_recurring_application_charge`;
      shopifyMockState.subscriptionStatusesById.set(subId, { id: gid, name: gql.variables?.name || 'PulseMascot Plan', status: 'ACTIVE' });
      return new Response(JSON.stringify({
        data: {
          appSubscriptionCreate: {
            userErrors: [],
            confirmationUrl,
            appSubscription: { id: gid, status: 'PENDING' }
          }
        }
      }), { status: 200 });
    }

    if (q.includes('AppSubscriptionCancel') || q.includes('appSubscriptionCancel')) {
      shopifyMockState.activeSubscriptionsByShop.set(shop, []);
      return new Response(JSON.stringify({
        data: {
          appSubscriptionCancel: {
            appSubscription: { id: gql.variables?.id, status: 'CANCELLED' },
            userErrors: []
          }
        }
      }), { status: 200 });
    }

    if (q.includes('VerifySub')) {
      const idNum = String(gql.variables?.id || '').split('/').pop();
      let status = 'ACTIVE';
      if (shopifyMockState.mode === 'pending_callback') status = 'PENDING';
      else if (shopifyMockState.mode === 'declined_callback') status = 'DECLINED';
      return new Response(JSON.stringify({
        data: {
          node: { id: gql.variables?.id, name: 'PulseMascot Growth Plan', status, test: true },
          currentAppInstallation: { activeSubscriptions: shopifyMockState.activeSubscriptionsByShop.get(shop) || [] }
        }
      }), { status: 200 });
    }

    if (q.includes('activeSubscriptions')) {
      return new Response(JSON.stringify({
        data: {
          currentAppInstallation: {
            id: `gid://shopify/AppInstallation/1`,
            activeSubscriptions: shopifyMockState.activeSubscriptionsByShop.get(shop) || []
          }
        }
      }), { status: 200 });
    }

    return new Response(JSON.stringify({ data: {} }), { status: 200 });
  }

  return new Response('Not mocked', { status: 404 });
};

require('../server.js');

let passed = 0;
let total = 0;
function check(cond, label, extra = '') {
  total++;
  if (cond) {
    passed++;
    console.log(`  ✓ PASS: ${label}`);
  } else {
    console.error(`  ✗ FAIL: ${label}${extra ? ` -> ${extra}` : ''}`);
    process.exitCode = 1;
  }
}

function httpReq(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port: TEST_PORT, ...options }, res => {
      let data = '';
      res.on('data', c => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

setTimeout(async () => {
  const shopsPath = path.join(__dirname, '..', 'data', 'shops.json');
  const tokensPath = path.join(__dirname, '..', 'data', 'tokens.json');
  const tokenMetaPath = path.join(__dirname, '..', 'data', 'token-meta.json');
  const shopAnalyticsPath = path.join(__dirname, '..', 'data', 'shop-analytics.json');
  const settingsPath = path.join(__dirname, '..', 'data', 'settings.json');
  const origShops = fs.existsSync(shopsPath) ? fs.readFileSync(shopsPath, 'utf8') : '{}';
  const origTokens = fs.existsSync(tokensPath) ? fs.readFileSync(tokensPath, 'utf8') : '{}';
  const hadTokenMeta = fs.existsSync(tokenMetaPath);
  const origTokenMeta = hadTokenMeta ? fs.readFileSync(tokenMetaPath, 'utf8') : null;
  const hadShopAnalytics = fs.existsSync(shopAnalyticsPath);
  const origShopAnalytics = hadShopAnalytics ? fs.readFileSync(shopAnalyticsPath, 'utf8') : null;
  const hadSettings = fs.existsSync(settingsPath);
  const origSettings = hadSettings ? fs.readFileSync(settingsPath, 'utf8') : null;

  try {
    console.log('\n======================================================================');
    console.log('🧪 ALL-SCENARIO SHOPIFY BILLING & EMBEDDED ADMIN E2E VERIFICATION');
    console.log('======================================================================\n');

    const realShop = 'ii1zq0-gk.myshopify.com';
    const aliasShop = 'burapika.myshopify.com';
    const otherShop = 'second-merchant.myshopify.com';
    const testHost = Buffer.from('admin.shopify.com/store/burapika').toString('base64');

    // Scenario 1: Fresh Managed Install boot (GET / with id_token)
    console.log('--- Scenario 1: Fresh Managed Install Boot ---');
    const bootJwt = makeTestJwt(realShop);
    const bootRes = await httpReq({ path: `/?embedded=1&shop=${realShop}&host=${encodeURIComponent(testHost)}&id_token=${encodeURIComponent(bootJwt)}`, method: 'GET' });
    check(bootRes.status === 200 && bootRes.headers['content-security-policy']?.includes('frame-ancestors'), 'GET / with id_token returns embedded Admin with CSP frame-ancestors');
    const mBoot = JSON.parse((await httpReq({ path: `/api/metrics?shop=${realShop}`, method: 'GET' })).body);
    check(mBoot.plan === 'Free Tier ($0/mo)' && mBoot.billingStatus === 'inactive', 'Freshly installed store defaults strictly to Free Tier ($0/mo)');

    // Scenario 2: Renamed Alias Domain Resolution (burapika in payload, ii1zq0-gk in JWT dest)
    console.log('\n--- Scenario 2: Domain Alias Resolution (burapika vs ii1zq0-gk) ---');
    shopifyMockState.callLog.length = 0;
    const aliasJwt = makeTestJwt(realShop);
    const aliasBill = await httpReq({
      path: '/api/billing/create',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${aliasJwt}` }
    }, JSON.stringify({ plan: 'Growth', price: 19, shop: aliasShop, host: testHost, idToken: aliasJwt, test: true }));
    const aliasJson = JSON.parse(aliasBill.body);
    check(aliasBill.status === 200 && aliasJson.isDirectCharge === true && aliasJson.trialDays === 15, 'Alias domain resolves via JWT dest, enforces 15-day trial & generates direct Shopify confirmationUrl');
    check(aliasJson.confirmationUrl.includes('/confirm_recurring_application_charge') && !aliasJson.confirmationUrl.includes('/oauth/authorize'), 'Confirmation URL is Shopify native billing modal (no /oauth/authorize)');
    const gqlCall = shopifyMockState.callLog.find(c => c.type === 'graphql' && c.query.includes('appSubscriptionCreate'));
    check(gqlCall && gqlCall.shop === realShop && gqlCall.variables.returnUrl.includes(encodeURIComponent(testHost)) && gqlCall.variables.returnUrl.includes('embedded=1'), 'GraphQL mutation sent to canonical JWT shop & returnUrl preserves host + embedded=1', JSON.stringify(gqlCall));

    // Scenario 3: Online token GraphQL Access Denied -> Automatic Offline Token Fallback
    console.log('\n--- Scenario 3: Online Denied -> Automatic Offline Token Fallback ---');
    shopifyMockState.mode = 'online_denied';
    shopifyMockState.callLog.length = 0;
    const res3 = await httpReq({
      path: '/api/billing/create',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ plan: 'Enterprise', price: 99, shop: realShop, host: testHost, idToken: makeTestJwt(realShop), test: true }));
    const j3 = JSON.parse(res3.body);
    const gqlCalls3 = shopifyMockState.callLog.filter(c => c.type === 'graphql' && c.query.includes('appSubscriptionCreate'));
    check(res3.status === 200 && j3.isDirectCharge && gqlCalls3.length === 2, 'Automatically falls back from online token to offline token when online returns GraphQL errors');
    shopifyMockState.mode = 'normal';

    // Scenario 4: Expiring Access Tokens Enforcement (expiring=1 fallback)
    console.log('\n--- Scenario 4: Expiring Token Requirement (expiring=1) ---');
    shopifyMockState.mode = 'require_expiring';
    shopifyMockState.callLog.length = 0;
    const res4 = await httpReq({
      path: '/api/billing/create',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ plan: 'Pro Plus', price: 49, shop: realShop, host: testHost, idToken: makeTestJwt(realShop), test: true }));
    const j4 = JSON.parse(res4.body);
    const expEx = shopifyMockState.callLog.find(c => c.type === 'token_exchange' && c.params.expiring === '1');
    check(res4.status === 200 && j4.isDirectCharge && Boolean(expEx), 'Falls back cleanly to expiring=1 token exchange and generates confirmationUrl');
    shopifyMockState.mode = 'normal';

    // Scenario 5: Stale Render SHOPIFY_API_SECRET Env Var -> Fallback Secret Recovery
    console.log('\n--- Scenario 5: Stale Env Secret Auto-Recovery ---');
    process.env.SHOPIFY_API_SECRET = 'stale_wrong_env_secret_123';
    const res5 = await httpReq({
      path: '/api/billing/create',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ plan: 'Growth', price: 19, shop: realShop, host: testHost, idToken: makeTestJwt(realShop), test: true }));
    const j5 = JSON.parse(res5.body);
    delete process.env.SHOPIFY_API_SECRET;
    check(res5.status === 200 && j5.isDirectCharge, 'Recovers from stale SHOPIFY_API_SECRET using verified fallback secret');

    // Scenario 6: Revoked Cached Token (401) -> Fresh idToken Exchange Recovery
    console.log('\n--- Scenario 6: Revoked Cached Token (401) Recovery ---');
    const curTokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8') || '{}');
    curTokens[realShop] = 'revoked_stale_token';
    fs.writeFileSync(tokensPath, JSON.stringify(curTokens, null, 2));
    const res6 = await httpReq({
      path: '/api/billing/create',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ plan: 'Growth', price: 19, shop: realShop, idToken: makeTestJwt(realShop), test: true }));
    const j6 = JSON.parse(res6.body);
    check(res6.status === 200 && j6.isDirectCharge, 'Handles 401 revoked token gracefully and issues confirmationUrl');

    // Scenario 7: Approval Callback (ACTIVE & PENDING) + Decline + Paid-to-Free Downgrade
    console.log('\n--- Scenario 7: Approve, Pending Approve, Decline & Downgrade ---');
    const subId = '771122334';
    shopifyMockState.activeSubscriptionsByShop.set(realShop, [{ id: `gid://shopify/AppSubscription/${subId}`, name: 'PulseMascot Enterprise Plan', status: 'ACTIVE', test: true }]);
    const cbApprove = await httpReq({ path: `/api/billing/callback?shop=${realShop}&plan=Enterprise&price=99&host=${encodeURIComponent(testHost)}&charge_id=${subId}`, method: 'GET' });
    check(cbApprove.status === 302 && cbApprove.headers.location.includes('billing=approved') && cbApprove.headers.location.includes(`host=${encodeURIComponent(testHost)}`) && cbApprove.headers.location.includes('embedded=1'), 'Approve callback preserves host + embedded=1 and sets billing=approved');
    const mApproved = JSON.parse((await httpReq({ path: `/api/metrics?shop=${realShop}`, method: 'GET' })).body);
    check(mApproved.plan === 'Enterprise ($99/mo)' && mApproved.billingStatus === 'active', 'Metrics reflect active Enterprise ($99/mo) for approved store');

    // Eventual-consistency PENDING right at approval callback should still activate
    shopifyMockState.mode = 'pending_callback';
    const cbPending = await httpReq({ path: `/api/billing/callback?shop=${realShop}&plan=Growth&price=19&charge_id=881122`, method: 'GET' });
    check(cbPending.status === 302 && cbPending.headers.location.includes('billing=approved'), 'PENDING charge status at callback propagation does NOT falsely decline');
    shopifyMockState.mode = 'normal';

    // Explicit DECLINED charge status
    shopifyMockState.mode = 'declined_callback';
    const cbDeclined = await httpReq({ path: `/api/billing/callback?shop=${realShop}&plan=Growth&price=19&charge_id=991122`, method: 'GET' });
    check(cbDeclined.status === 302 && cbDeclined.headers.location.includes('billing=declined'), 'Explicit DECLINED subscription status resets to Free Tier & redirects billing=declined');
    shopifyMockState.mode = 'normal';

    // Re-activate Enterprise, then Free Tier Downgrade
    shopifyMockState.activeSubscriptionsByShop.set(realShop, [{ id: `gid://shopify/AppSubscription/${subId}`, name: 'PulseMascot Enterprise Plan', status: 'ACTIVE', test: true }]);
    await httpReq({ path: `/api/billing/callback?shop=${realShop}&plan=Enterprise&price=99&charge_id=${subId}`, method: 'GET' });
    shopifyMockState.callLog.length = 0;
    const downgradeRes = await httpReq({
      path: '/api/billing/create',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ plan: 'Free', price: 0, shop: realShop, idToken: makeTestJwt(realShop), test: true }));
    const cancelGql = shopifyMockState.callLog.find(c => c.type === 'graphql' && c.query.includes('appSubscriptionCancel'));
    const mAfterDown = JSON.parse((await httpReq({ path: `/api/metrics?shop=${realShop}`, method: 'GET' })).body);
    check(downgradeRes.status === 200 && Boolean(cancelGql) && mAfterDown.plan === 'Free Tier ($0/mo)' && mAfterDown.billingStatus === 'inactive', 'Selecting Free Tier executes appSubscriptionCancel on Shopify & downgrades store');

    // Scenario 8: Uninstall Without Webhook (Missed Webhook) -> Reinstall Re-Approval Check
    console.log('\n--- Scenario 8: Missed Uninstall Webhook & Reinstall Reconciliation ---');
    shopifyMockState.activeSubscriptionsByShop.set(realShop, [{ id: `gid://shopify/AppSubscription/${subId}`, name: 'PulseMascot Enterprise Plan', status: 'ACTIVE', test: true }]);
    await httpReq({ path: `/api/billing/callback?shop=${realShop}&plan=Enterprise&price=99&charge_id=${subId}`, method: 'GET' });
    shopifyMockState.activeSubscriptionsByShop.set(otherShop, [{ id: `gid://shopify/AppSubscription/555555`, name: 'PulseMascot Growth Plan', status: 'ACTIVE', test: true }]);
    await httpReq({ path: `/api/billing/callback?shop=${otherShop}&plan=Growth&price=19&charge_id=555555`, method: 'GET' });

    // Simulate store uninstalling (Shopify clears activeSubscriptions for realShop, webhook skipped!)
    shopifyMockState.activeSubscriptionsByShop.set(realShop, []);
    const reinstallSess = await httpReq({
      path: '/api/auth/session',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ shop: realShop, idToken: makeTestJwt(realShop) }));
    const sessJson = JSON.parse(reinstallSess.body);
    const mOther = JSON.parse((await httpReq({ path: `/api/metrics?shop=${otherShop}`, method: 'GET' })).body);
    check(sessJson.reconciled === true && sessJson.plan === 'Free Tier ($0/mo)' && sessJson.billingStatus === 'inactive', 'Missed uninstall webhook caught by /api/auth/session live GraphQL reconciliation -> resets to Free Tier ($0/mo)');
    check(mOther.plan === 'Growth ($19/mo)' && mOther.billingStatus === 'active', 'Other merchant store remains isolated & active while reinstalled store resets');

    // Reinstalled store selecting a paid plan again prompts fresh Shopify billing modal
    const reSelect = await httpReq({
      path: '/api/billing/create',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ plan: 'Enterprise', price: 99, shop: realShop, idToken: makeTestJwt(realShop), test: true }));
    check(reSelect.status === 200 && JSON.parse(reSelect.body).isDirectCharge === true, 'Reinstalled store selecting paid plan generates fresh Shopify charge approval URL');

    // Scenario 9: Error Handling Loop Prevention (billing_error mode)
    console.log('\n--- Scenario 9: GraphQL Failure Never Returns /admin/oauth/authorize Loop ---');
    shopifyMockState.mode = 'billing_error';
    const errBill = await httpReq({
      path: '/api/billing/create',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ plan: 'Growth', price: 19, shop: realShop, idToken: makeTestJwt(realShop), test: true }));
    const errBillJson = JSON.parse(errBill.body);
    check(errBill.status === 400 && !errBillJson.confirmationUrl && !errBill.body.includes('/admin/oauth/authorize'), 'Validation/GraphQL error returns clean HTTP 400 without /oauth/authorize loop');
    shopifyMockState.mode = 'normal';

    // Scenario 9B: Cold-Restart Free Downgrade (missing cached chargeId) + Stale Env Secret Webhook HMAC Recovery
    console.log('\n--- Scenario 9B: Cold-Restart Free Downgrade & Stale Env Secret Webhook Verification ---');
    const curShops = JSON.parse(fs.readFileSync(shopsPath, 'utf8') || '{}');
    if (curShops[otherShop]) delete curShops[otherShop].chargeId;
    fs.writeFileSync(shopsPath, JSON.stringify(curShops, null, 2));
    shopifyMockState.callLog.length = 0;
    const coldDownRes = await httpReq({
      path: '/api/billing/create',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ plan: 'Free', price: 0, shop: otherShop, idToken: makeTestJwt(otherShop), test: true }));
    const coldCancelGql = shopifyMockState.callLog.find(c => c.type === 'graphql' && c.shop === otherShop && c.query.includes('appSubscriptionCancel'));
    const mOtherAfterDown = JSON.parse((await httpReq({ path: `/api/metrics?shop=${otherShop}`, method: 'GET' })).body);
    check(coldDownRes.status === 200 && Boolean(coldCancelGql) && mOtherAfterDown.plan === 'Free Tier ($0/mo)', 'Free Tier downgrade queries live activeSubscriptions & cancels even without cached chargeId');

    process.env.SHOPIFY_API_SECRET = 'stale_wrong_env_secret_123';
    const uninstallBody = JSON.stringify({ myshopify_domain: otherShop });
    const validHmac = crypto.createHmac('sha256', VERIFIED_SECRET).update(uninstallBody, 'utf8').digest('base64');
    const whValid = await httpReq({
      path: '/api/webhooks/app/uninstalled',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-shopify-shop-domain': otherShop,
        'x-shopify-hmac-sha256': validHmac
      }
    }, uninstallBody);
    const whBad = await httpReq({
      path: '/api/webhooks/app/uninstalled',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-shopify-shop-domain': otherShop,
        'x-shopify-hmac-sha256': 'tampered_hmac_value=='
      }
    }, uninstallBody);
    delete process.env.SHOPIFY_API_SECRET;
    check(whValid.status === 200 && whBad.status === 401, 'Webhook HMAC verifies canonical fallback secret under stale env var & still rejects tampered HMAC with 401');

    // Scenario 9C: Expiring Offline Token 401 Refresh Rotation & Legacy Token Migration
    console.log('\n--- Scenario 9C: Expiring Offline Refresh Rotation & Legacy Token Migration ---');
    const refreshShop = 'refresh-merchant.myshopify.com';
    const legacyShop = 'legacy-merchant.myshopify.com';
    shopifyMockState.activeSubscriptionsByShop.set(refreshShop, [{ id: 'gid://shopify/AppSubscription/444555', name: 'PulseMascot Enterprise Plan', status: 'ACTIVE', test: true }]);
    shopifyMockState.activeSubscriptionsByShop.set(legacyShop, [{ id: 'gid://shopify/AppSubscription/666777', name: 'PulseMascot Growth Plan', status: 'ACTIVE', test: true }]);

    const tMap = JSON.parse(fs.readFileSync(tokensPath, 'utf8') || '{}');
    tMap[refreshShop] = 'expired_expiring_token';
    tMap[legacyShop] = 'shpat_legacy_nonexpiring_abc123';
    fs.writeFileSync(tokensPath, JSON.stringify(tMap, null, 2));

    const mMap = fs.existsSync(tokenMetaPath) ? JSON.parse(fs.readFileSync(tokenMetaPath, 'utf8') || '{}') : {};
    mMap[refreshShop] = {
      accessToken: 'expired_expiring_token',
      tokenKind: 'offline',
      expiring: true,
      expiresAt: Date.now() + 600000,
      refreshToken: 'shprt_initial_refresh'
    };
    fs.writeFileSync(tokenMetaPath, JSON.stringify(mMap, null, 2));

    shopifyMockState.callLog.length = 0;
    const refreshRes = await httpReq({ path: `/api/metrics?shop=${refreshShop}`, method: 'GET' });
    const refreshJson = JSON.parse(refreshRes.body);
    const updatedTokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8') || '{}');
    const updatedMeta = JSON.parse(fs.readFileSync(tokenMetaPath, 'utf8') || '{}');
    const usedRefreshGrant = shopifyMockState.callLog.find(c => c.type === 'token_exchange' && c.shop === refreshShop && c.params.grant_type === 'refresh_token');
    check(
      Boolean(usedRefreshGrant) &&
      updatedTokens[refreshShop] === `shpat_refreshed_${refreshShop}` &&
      updatedMeta[refreshShop]?.refreshToken === `shprt_rotated_${refreshShop}` &&
      refreshJson.plan === 'Enterprise ($99/mo)',
      'Expired expiring offline token auto-refreshes via grant_type=refresh_token, rotates refresh token & preserves active plan'
    );

    const legacyRes = await httpReq({ path: `/api/metrics?shop=${legacyShop}`, method: 'GET' });
    const legacyJson = JSON.parse(legacyRes.body);
    const tokensAfterMigrate = JSON.parse(fs.readFileSync(tokensPath, 'utf8') || '{}');
    const metaAfterMigrate = JSON.parse(fs.readFileSync(tokenMetaPath, 'utf8') || '{}');
    check(
      tokensAfterMigrate[legacyShop] === `shpat_migrated_${legacyShop}` &&
      metaAfterMigrate[legacyShop]?.expiring === true &&
      metaAfterMigrate[legacyShop]?.refreshToken === `shprt_migrated_${legacyShop}` &&
      legacyJson.plan === 'Growth ($19/mo)',
      'Legacy non-expiring offline token automatically upgrades to expiring token with refresh_token'
    );

    await httpReq({
      path: '/api/auth/session',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Host': 'pulse-mascot.onrender.com',
        'x-forwarded-proto': 'https'
      }
    }, JSON.stringify({ shop: 'webhook-test-merchant.myshopify.com', idToken: makeTestJwt('webhook-test-merchant.myshopify.com') }));
    await new Promise(r => setTimeout(r, 150));

    const whCreateCall = shopifyMockState.callLog.find(c => c.type === 'graphql' && c.shop === 'webhook-test-merchant.myshopify.com' && c.query.includes('webhookSubscriptionCreate'));
    check(
      Boolean(whCreateCall && whCreateCall.variables?.webhookSubscription?.uri === 'https://pulse-mascot.onrender.com/api/webhooks/app/uninstalled' && !whCreateCall.variables?.webhookSubscription?.endpoint),
      'API 2026-10 webhookSubscriptionCreate uses WebhookSubscriptionInput.uri without deprecated endpoint field'
    );

    // Scenario 9D: Strict Per-Shop Analytics & Settings Isolation
    console.log('\n--- Scenario 9D: Multi-Tenant Analytics & Settings Isolation ---');
    const brandA = 'isolated-brand-a.myshopify.com';
    const brandB = 'isolated-brand-b.myshopify.com';
    const mAInit = JSON.parse((await httpReq({ path: `/api/metrics?shop=${brandA}`, method: 'GET' })).body);
    check(mAInit.attributedRevenue === 0 && mAInit.impressions === 0, 'New live store starts cleanly at $0.00 revenue & 0 impressions (no leaked demo numbers)');

    await httpReq({
      path: '/api/telemetry',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ shop: brandA, type: 'milestone', label: 'Tier 1 Unlocked', revenue: 75 }));
    const mAAfter = JSON.parse((await httpReq({ path: `/api/metrics?shop=${brandA}`, method: 'GET' })).body);
    const mBAfter = JSON.parse((await httpReq({ path: `/api/metrics?shop=${brandB}`, method: 'GET' })).body);
    check(mAAfter.attributedRevenue === 75 && mBAfter.attributedRevenue === 0, 'Storefront telemetry updates only target shop without leaking to other stores');

    // Scenario 9E: Exclusive Expiring OAuth Callback, Single-Flight Concurrent Refresh & 403 Non-Expiring Recovery
    console.log('\n--- Scenario 9E: Exclusive Expiring Auth, Concurrent Refresh Lock & 403 Recovery ---');
    const oauthShop = 'oauth-expiring-shop.myshopify.com';
    shopifyMockState.mode = 'require_expiring';
    shopifyMockState.callLog.length = 0;
    const oauthCbRes = await httpReq({
      path: `/api/auth/callback?shop=${oauthShop}&code=test_auth_code_123`,
      method: 'GET'
    });
    const oauthCall = shopifyMockState.callLog.find(c => c.type === 'token_exchange' && c.shop === oauthShop && c.params.code === 'test_auth_code_123');
    const oauthTokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8') || '{}');
    const oauthMeta = JSON.parse(fs.readFileSync(tokenMetaPath, 'utf8') || '{}');
    check(
      oauthCbRes.status === 302 &&
      Boolean(oauthCall && oauthCall.params.expiring === '1') &&
      oauthTokens[oauthShop] === `shpat_oauth_${oauthShop}_exp` &&
      oauthMeta[oauthShop]?.expiring === true &&
      oauthMeta[oauthShop]?.refreshToken === `shprt_oauth_${oauthShop}`,
      'OAuth /api/auth/callback strictly requests expiring=1 via form-urlencoded and stores refresh_token'
    );
    shopifyMockState.mode = 'normal';

    // Concurrent refresh race test: 3 simultaneous calls with expired timestamp must trigger ONLY 1 refresh_token request
    const raceShop = 'concurrent-refresh.myshopify.com';
    shopifyMockState.activeSubscriptionsByShop.set(raceShop, [{ id: 'gid://shopify/AppSubscription/888999', name: 'PulseMascot Pro Plus Plan', status: 'ACTIVE', test: true }]);
    const tRace = JSON.parse(fs.readFileSync(tokensPath, 'utf8') || '{}');
    tRace[raceShop] = 'shpat_old_expiring_race';
    fs.writeFileSync(tokensPath, JSON.stringify(tRace, null, 2));
    const mRace = fs.existsSync(tokenMetaPath) ? JSON.parse(fs.readFileSync(tokenMetaPath, 'utf8') || '{}') : {};
    mRace[raceShop] = {
      accessToken: 'shpat_old_expiring_race',
      tokenKind: 'offline',
      expiring: true,
      expiresAt: Date.now() - 5000,
      refreshToken: 'shprt_race_single_use'
    };
    fs.writeFileSync(tokenMetaPath, JSON.stringify(mRace, null, 2));
    shopifyMockState.callLog.length = 0;
    const raceResponses = await Promise.all([
      httpReq({ path: `/api/metrics?shop=${raceShop}`, method: 'GET' }),
      httpReq({ path: `/api/metrics?shop=${raceShop}`, method: 'GET' }),
      httpReq({ path: `/api/metrics?shop=${raceShop}`, method: 'GET' })
    ]);
    const raceRefreshCalls = shopifyMockState.callLog.filter(c => c.type === 'token_exchange' && c.shop === raceShop && c.params.grant_type === 'refresh_token');
    check(
      raceRefreshCalls.length === 1 &&
      raceResponses.every(r => JSON.parse(r.body).plan === 'Pro Plus ($49/mo)'),
      'Concurrent expired-token requests coalesce into 1 single-flight refresh_token call (prevents invalid_grant)'
    );

    // 403 Non-Expiring Token Rejection -> Automatic RFC 8693 Migration & Retry preserving paid plan
    const enforced403Shop = 'enforced-403.myshopify.com';
    shopifyMockState.activeSubscriptionsByShop.set(enforced403Shop, [{ id: 'gid://shopify/AppSubscription/999000', name: 'PulseMascot Enterprise Plan', status: 'ACTIVE', test: true }]);
    const t403 = JSON.parse(fs.readFileSync(tokensPath, 'utf8') || '{}');
    t403[enforced403Shop] = 'shpat_forced_403_nonexpiring';
    fs.writeFileSync(tokensPath, JSON.stringify(t403, null, 2));
    const m403 = fs.existsSync(tokenMetaPath) ? JSON.parse(fs.readFileSync(tokenMetaPath, 'utf8') || '{}') : {};
    // Simulate a legacy token mistakenly thought valid without meta, or directly passed to shopifyAdminGraphql
    m403[enforced403Shop] = {
      accessToken: 'shpat_forced_403_nonexpiring',
      tokenKind: 'offline',
      expiring: true,
      expiresAt: Date.now() + 600000,
      refreshToken: null
    };
    fs.writeFileSync(tokenMetaPath, JSON.stringify(m403, null, 2));
    shopifyMockState.callLog.length = 0;
    const res403 = await httpReq({ path: `/api/metrics?shop=${enforced403Shop}`, method: 'GET' });
    const j403 = JSON.parse(res403.body);
    const tAfter403 = JSON.parse(fs.readFileSync(tokensPath, 'utf8') || '{}');
    check(
      j403.plan === 'Enterprise ($99/mo)' &&
      tAfter403[enforced403Shop] === `shpat_migrated_${enforced403Shop}`,
      'Shopify 403 non-expiring rejection auto-migrates token via expiring=1 and preserves active plan'
    );

    // Ensure session sync with a legacy token in tokens.json NEVER emits that legacy token to graphql.json
    const sessionLegacyShop = 'session-no-legacy-gql.myshopify.com';
    const tSess = JSON.parse(fs.readFileSync(tokensPath, 'utf8') || '{}');
    tSess[sessionLegacyShop] = 'shpat_legacy_must_never_hit_graphql';
    fs.writeFileSync(tokensPath, JSON.stringify(tSess, null, 2));
    shopifyMockState.callLog.length = 0;
    await httpReq({
      path: '/api/auth/session',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ shop: sessionLegacyShop, idToken: makeTestJwt(sessionLegacyShop) }));
    const leakedLegacyGql = shopifyMockState.callLog.find(c => c.type === 'graphql' && c.token === 'shpat_legacy_must_never_hit_graphql');
    check(!leakedLegacyGql, 'Session sync never probes GraphQL with an unmigrated legacy non-expiring token');

    await httpReq({
      path: '/api/settings',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, JSON.stringify({ shop: brandA, persona: 'ghost', tier1Threshold: 99 }));
    const sA = JSON.parse((await httpReq({ path: `/api/settings?shop=${brandA}`, method: 'GET' })).body);
    const sB = JSON.parse((await httpReq({ path: `/api/settings?shop=${brandB}`, method: 'GET' })).body);
    check(sA.persona === 'ghost' && sA.tier1Threshold === 99 && sB.persona === 'orb' && sB.tier1Threshold === 50, 'Storefront settings save per shop cleanly without overwriting other stores defaults');

    // Scenario 10: Headless Chromium Real Embedded Admin Frame & DOM Click Test
    console.log('\n--- Scenario 10: Headless Chromium Embedded Admin Frame E2E ---');
    const userDataDir = path.join(process.cwd(), 'temp_e2e_chrome_' + Date.now());
    fs.mkdirSync(userDataDir, { recursive: true });
    const cdpPort = 9231;
    const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
      '--headless=new',
      '--disable-gpu',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank'
    ]);

    try {
      let targets = null;
      for (let i = 0; i < 20; i++) {
        await new Promise(r => setTimeout(r, 250));
        try {
          targets = await (await realFetch(`http://127.0.0.1:${cdpPort}/json`)).json();
          if (targets && targets[0] && targets[0].webSocketDebuggerUrl) break;
        } catch (_) {}
      }
      if (!targets || !targets[0]) throw new Error('Chrome DevTools target not ready');
      const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
      let msgId = 1;
      const sendCdp = (method, params = {}) => new Promise((res, rej) => {
        const cid = msgId++;
        const timer = setTimeout(() => rej(new Error(`CDP timeout: ${method}`)), 8000);
        const onMsg = ev => {
          const m = JSON.parse(ev.data);
          if (m.id === cid) {
            clearTimeout(timer);
            ws.removeEventListener('message', onMsg);
            res(m.result);
          }
        };
        ws.addEventListener('message', onMsg);
        ws.send(JSON.stringify({ id: cid, method, params }));
      });
      await new Promise(r => ws.addEventListener('open', r, { once: true }));
      await sendCdp('Page.enable');
      await sendCdp('Runtime.enable');

      const mockJwt = makeTestJwt(realShop);
      await sendCdp('Page.addScriptToEvaluateOnNewDocument', {
        source: `
          window.__openedTopUrls = [];
          window.__pageErrors = [];
          window.addEventListener('error', e => window.__pageErrors.push(e.message));
          window.addEventListener('unhandledrejection', e => window.__pageErrors.push(String(e.reason)));
        `
      });

      const cdpExceptions = [];
      ws.addEventListener('message', ev => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.method === 'Runtime.exceptionThrown') {
            cdpExceptions.push({
              url: msg.params?.exceptionDetails?.url || '',
              text: msg.params?.exceptionDetails?.text || '',
              desc: msg.params?.exceptionDetails?.exception?.description || ''
            });
          }
        } catch (_) {}
      });

      const waitReady = async () => {
        for (let i = 0; i < 40; i++) {
          const r = await sendCdp('Runtime.evaluate', { expression: 'document.readyState + ":" + Boolean(document.getElementById("tab-billing"))', returnByValue: true });
          if (String(r?.result?.value || '').startsWith('complete:true')) return;
          await new Promise(r => setTimeout(r, 200));
        }
      };

      // Set active subscription on mock Shopify so ?billing=approved bootstrap sees Enterprise ($99/mo)
      shopifyMockState.activeSubscriptionsByShop.set(realShop, [{ id: `gid://shopify/AppSubscription/${subId}`, name: 'PulseMascot Enterprise Plan', status: 'ACTIVE', test: true }]);

      await sendCdp('Page.navigate', { url: `http://127.0.0.1:${TEST_PORT}/admin?billing=approved&plan=Enterprise&price=99` });
      await waitReady();
      await new Promise(r => setTimeout(r, 400));

      const approvedUiRaw = await sendCdp('Runtime.evaluate', {
        awaitPromise: true,
        returnByValue: true,
        expression: `(async () => {
          window.shopify = Object.assign(window.shopify || {}, {
            config: { shop: '${realShop}', host: '${testHost}', apiKey: '${API_KEY}' },
            idToken: async () => '${mockJwt}'
          });
          if (typeof initAppBridgeSession === 'function') {
            await initAppBridgeSession();
            await fetchMetrics();
          }
          const tabActive = document.getElementById('tab-billing').classList.contains('active');
          const alertDisplay = getComputedStyle(document.getElementById('billing-status-alert')).display;
          const alertText = document.getElementById('billing-status-alert').textContent;
          const badge = document.getElementById('active-plan-badge').textContent;
          const storePill = document.getElementById('store-domain-pill').textContent;

          return JSON.stringify({
            tabActive,
            alertDisplay,
            alertText,
            badge,
            storePill,
            hasWindowShopifyOpenTypo: typeof (window.shopify && window.shopify.open)
          });
        })()`
      });
      if (!approvedUiRaw || typeof approvedUiRaw.result?.value !== 'string') {
        throw new Error('Unexpected approvedUiRaw: ' + JSON.stringify(approvedUiRaw));
      }
      const approvedUi = JSON.parse(approvedUiRaw.result.value);
      const localExceptionsAfterApproved = cdpExceptions.filter(e => !String(e.url).includes('cdn.shopify.com'));
      console.log('   [Chrome Approved Info]', approvedUiRaw.result.value, 'cdpExceptions:', JSON.stringify(cdpExceptions));
      check(approvedUi.tabActive && approvedUi.alertDisplay === 'block' && approvedUi.alertText.includes('Enterprise ($99/mo)'), 'Headless Chrome ?billing=approved opens billing tab and renders approval banner', approvedUiRaw.result.value);
      check(approvedUi.badge.includes('Enterprise ($99/mo)') && approvedUi.storePill.includes(realShop), 'Headless Chrome session hydrates shop & active plan badge from App Bridge idToken', approvedUiRaw.result.value);
      check(localExceptionsAfterApproved.length === 0 && approvedUi.hasWindowShopifyOpenTypo === 'undefined', 'Zero local JS errors & confirmed window.shopify.open is undefined in App Bridge', JSON.stringify(cdpExceptions));

      // Test ?billing=declined page rendering in headless Chrome
      cdpExceptions.length = 0;
      shopifyMockState.activeSubscriptionsByShop.set(realShop, []);
      await sendCdp('Page.navigate', { url: `http://127.0.0.1:${TEST_PORT}/admin?billing=declined` });
      await waitReady();
      await new Promise(r => setTimeout(r, 400));

      const declinedUiRaw = await sendCdp('Runtime.evaluate', {
        awaitPromise: true,
        returnByValue: true,
        expression: `(async () => {
          window.shopify = Object.assign(window.shopify || {}, {
            config: { shop: '${realShop}', host: '${testHost}', apiKey: '${API_KEY}' },
            idToken: async () => '${mockJwt}'
          });
          if (typeof initAppBridgeSession === 'function') {
            await initAppBridgeSession();
            await fetchMetrics();
          }
          const tabActive = document.getElementById('tab-billing').classList.contains('active');
          const alertDisplay = getComputedStyle(document.getElementById('billing-status-alert')).display;
          const alertText = document.getElementById('billing-status-alert').textContent;
          const badge = document.getElementById('active-plan-badge').textContent;

          // Simulate billing_error scenario click in live browser UI & ensure alert appears with 0 redirect loop
          const realPageFetch = window.fetch;
          window.fetch = async (u, opts) => {
            if (String(u).includes('/api/billing/create')) {
              return new Response(JSON.stringify({ status: 'error', error: 'Shopify Billing Error', message: 'Simulated error check' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
            }
            return realPageFetch(u, opts);
          };
          document.querySelector('.plan-box[data-plan="Growth"]').click();
          await new Promise(r => setTimeout(r, 400));

          return JSON.stringify({
            tabActive,
            alertDisplay,
            declinedText: alertText,
            errorTextAfterClick: document.getElementById('billing-status-alert').textContent,
            badge,
            stayedOnAdmin: location.pathname === '/admin'
          });
        })()`
      });
      if (!declinedUiRaw || typeof declinedUiRaw.result?.value !== 'string') {
        throw new Error('Unexpected declinedUiRaw: ' + JSON.stringify(declinedUiRaw));
      }
      const declinedUi = JSON.parse(declinedUiRaw.result.value);
      const localExceptionsAfterDeclined = cdpExceptions.filter(e => !String(e.url).includes('cdn.shopify.com'));
      check(declinedUi.tabActive && declinedUi.declinedText.includes('Free Tier ($0/mo)') && declinedUi.badge.includes('Free Tier'), 'Headless Chrome ?billing=declined shows warning & Free Tier active', declinedUiRaw.result.value);
      check(declinedUi.errorTextAfterClick === 'Simulated error check' && declinedUi.stayedOnAdmin && localExceptionsAfterDeclined.length === 0, 'Headless Chrome failed plan click displays error inline without redirecting/looping', JSON.stringify(cdpExceptions));

      // Test real happy-path plan click in Chrome -> verify browser navigates to Shopify's confirmationUrl!
      await sendCdp('Fetch.enable', { patterns: [{ urlPattern: 'https://admin.shopify.com/*', requestStage: 'Request' }] });
      let interceptedBillingNav = null;
      ws.addEventListener('message', ev => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.method === 'Fetch.requestPaused') {
            interceptedBillingNav = msg.params?.request?.url || null;
            sendCdp('Fetch.failRequest', { requestId: msg.params.requestId, errorReason: 'Aborted' }).catch(() => {});
          }
        } catch (_) {}
      });
      await sendCdp('Runtime.evaluate', {
        awaitPromise: true,
        returnByValue: true,
        expression: `(async () => {
          window.fetch = async (u, opts) => {
            if (String(u).includes('/api/billing/create')) {
              return new Response(JSON.stringify({
                status: 'ok',
                confirmationUrl: 'https://admin.shopify.com/store/burapika/charges/pulse-mascot/123456/confirm_recurring_application_charge',
                isDirectCharge: true
              }), { status: 200, headers: { 'Content-Type': 'application/json' } });
            }
            return Promise.resolve(new Response('{}', { status: 200 }));
          };
          document.querySelector('.plan-box[data-plan="Enterprise"]').click();
          return 'clicked';
        })()`
      });
      for (let i = 0; i < 20 && !interceptedBillingNav; i++) {
        await new Promise(r => setTimeout(r, 150));
      }
      await sendCdp('Fetch.disable').catch(() => {});
      check(
        Boolean(interceptedBillingNav && interceptedBillingNav.includes('admin.shopify.com/store/burapika/charges/pulse-mascot/123456/confirm_recurring_application_charge')),
        'Headless Chrome clicking Enterprise triggers real browser navigation to Shopify Billing confirmationUrl',
        String(interceptedBillingNav)
      );

      ws.close();
    } catch (chromeErr) {
      check(false, 'Headless Chromium UI suite error', chromeErr.message);
    } finally {
      try { chrome.kill(); } catch (_) {}
      await new Promise(r => setTimeout(r, 300));
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {}
    }

    console.log('\n======================================================================');
    console.log(`🏆 ALL-SCENARIO COMPLIANCE SCORE: ${passed} / ${total} PASSED`);
    console.log('======================================================================\n');
  } catch (err) {
    console.error('Fatal test suite error:', err);
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(shopsPath, origShops, 'utf8');
    fs.writeFileSync(tokensPath, origTokens, 'utf8');
    if (hadTokenMeta && origTokenMeta !== null) {
      fs.writeFileSync(tokenMetaPath, origTokenMeta, 'utf8');
    } else if (fs.existsSync(tokenMetaPath)) {
      fs.unlinkSync(tokenMetaPath);
    }
    if (hadShopAnalytics && origShopAnalytics !== null) {
      fs.writeFileSync(shopAnalyticsPath, origShopAnalytics, 'utf8');
    } else if (fs.existsSync(shopAnalyticsPath)) {
      fs.unlinkSync(shopAnalyticsPath);
    }
    if (hadSettings && origSettings !== null) {
      fs.writeFileSync(settingsPath, origSettings, 'utf8');
    } else if (fs.existsSync(settingsPath)) {
      fs.unlinkSync(settingsPath);
    }
    process.exit(passed === total ? 0 : 1);
  }
}, 400);
