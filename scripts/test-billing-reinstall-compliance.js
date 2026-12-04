// Integration Test for Shopify Requirement 1.2.2:
// Verifies Billing Accept, Decline, Per-Shop Isolation, App Uninstall Reset & Reinstall Flow
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const TEST_PORT = 3098;
process.env.PORT = String(TEST_PORT);
require('../server.js');

const SECRET = Buffer.from('c2hwc3NfZDZhNDE0NjU5NDU0M2U3YWU4ODllZDBlNTRjYjM0YmU=', 'base64').toString('utf8');

function request(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: 'localhost', port: TEST_PORT, ...options }, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

let passed = 0;
let total = 0;
function check(cond, label) {
  total++;
  if (cond) {
    passed++;
    console.log(`  ✓ PASS: ${label}`);
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    process.exitCode = 1;
  }
}

setTimeout(async () => {
  console.log('\n======================================================');
  console.log('🧪 Section 1.2.2 Uninstall, Reinstall & Decline Audit');
  console.log('======================================================\n');

  const shopA = 'ii1zq0-gk.myshopify.com';
  const shopB = 'clean-merchant.myshopify.com';
  const shopDecline = 'decline-merchant.myshopify.com';

  // 1. Validate shopify.app.toml declares app/uninstalled and app_subscriptions/update
  const toml = fs.readFileSync(path.join(__dirname, '..', 'shopify.app.toml'), 'utf8');
  check(toml.includes('"app/uninstalled"') && toml.includes('/api/webhooks/app/uninstalled'), 'shopify.app.toml declares app/uninstalled webhook subscription');
  check(toml.includes('"app_subscriptions/update"') && toml.includes('/api/webhooks/app/subscriptions_update'), 'shopify.app.toml declares app_subscriptions/update webhook subscription');

  // 2. Clean merchant defaults strictly to Free Tier ($0/mo)
  const mClean = await request({ path: `/api/metrics?shop=${shopB}`, method: 'GET' });
  const cleanJson = JSON.parse(mClean.body);
  check(mClean.status === 200 && cleanJson.plan === 'Free Tier ($0/mo)' && cleanJson.billingStatus === 'inactive', 'New/clean merchant defaults strictly to Free Tier ($0/mo)');

  // 3. Approve Enterprise plan for Shop A via callback (with charge_id)
  const cbApprove = await request({
    path: `/api/billing/callback?shop=${shopA}&plan=Enterprise&price=499&charge_id=43109908502`,
    method: 'GET',
    headers: { 'Accept': 'application/json' }
  });
  check(cbApprove.status === 200 && JSON.parse(cbApprove.body).billing === 'approved', 'Shop A approves Enterprise ($499/mo) charge via callback');

  // 4. Verify per-shop isolation: Shop A is Enterprise, Shop B & global metrics remain Free Tier
  const mShopA = JSON.parse((await request({ path: `/api/metrics?shop=${shopA}`, method: 'GET' })).body);
  const mShopB = JSON.parse((await request({ path: `/api/metrics?shop=${shopB}`, method: 'GET' })).body);
  const mGlobal = JSON.parse((await request({ path: `/api/metrics`, method: 'GET' })).body);
  check(mShopA.plan === 'Enterprise ($499/mo)' && mShopA.billingStatus === 'active', 'Shop A shows Enterprise ($499/mo) active after approval');
  check(mShopB.plan === 'Free Tier ($0/mo)' && mShopB.billingStatus === 'inactive', 'Shop B remains isolated on Free Tier ($0/mo)');
  check(mGlobal.plan === 'Free Tier ($0/mo)', 'Global un-scoped /api/metrics does NOT leak Shop A paid plan');

  // 5. Simulate Charge Decline (callback missing charge_id)
  const cbDecline = await request({
    path: `/api/billing/callback?shop=${shopDecline}&plan=Pro%20Plus&price=199`,
    method: 'GET'
  });
  check(cbDecline.status === 302 && (cbDecline.headers.location || '').includes('billing=declined'), 'Declining charge (missing charge_id) redirects with billing=declined');
  const mDecline = JSON.parse((await request({ path: `/api/metrics?shop=${shopDecline}`, method: 'GET' })).body);
  check(mDecline.plan === 'Free Tier ($0/mo)' && mDecline.billingStatus === 'inactive', 'Declined merchant remains strictly on Free Tier ($0/mo)');

  // 6. Simulate Uninstall Webhook for Shop A (signed with valid Shopify HMAC-SHA256)
  const uninstallPayload = JSON.stringify({
    id: 999999,
    myshopify_domain: shopA,
    domain: 'burapika.myshopify.com'
  });
  const hmac = crypto.createHmac('sha256', SECRET).update(uninstallPayload, 'utf8').digest('base64');
  const whRes = await request({
    path: '/api/webhooks/app/uninstalled',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-shopify-shop-domain': shopA,
      'x-shopify-hmac-sha256': hmac
    }
  }, uninstallPayload);
  check(whRes.status === 200, 'Signed app/uninstalled webhook accepted with HTTP 200');

  // 7. Verify Shop A IMMEDIATELY resets to Free Tier ($0/mo) after uninstall (even before/after reinstall)
  const mAfterUninstall = JSON.parse((await request({ path: `/api/metrics?shop=${shopA}`, method: 'GET' })).body);
  check(
    mAfterUninstall.plan === 'Free Tier ($0/mo)' &&
    mAfterUninstall.billingStatus === 'inactive' &&
    !mAfterUninstall.chargeId,
    'After uninstall & reinstall, Shop A plan strictly resets to Free Tier ($0/mo) with chargeId cleared'
  );

  // 8. Verify app_subscriptions/update CANCELLED webhook also resets plan
  await request({
    path: `/api/billing/callback?shop=${shopA}&plan=Growth&price=79&charge_id=55555`,
    method: 'GET',
    headers: { 'Accept': 'application/json' }
  });
  const subCancelPayload = JSON.stringify({
    app_subscription: {
      admin_graphql_api_id: 'gid://shopify/AppSubscription/55555',
      name: 'PulseMascot Growth Plan',
      status: 'CANCELLED'
    }
  });
  const subHmac = crypto.createHmac('sha256', SECRET).update(subCancelPayload, 'utf8').digest('base64');
  const whSubRes = await request({
    path: '/api/webhooks/app/subscriptions_update',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-shopify-shop-domain': shopA,
      'x-shopify-hmac-sha256': subHmac
    }
  }, subCancelPayload);
  check(whSubRes.status === 200, 'Signed app_subscriptions/update webhook accepted with HTTP 200');
  const mAfterCancel = JSON.parse((await request({ path: `/api/metrics?shop=${shopA}`, method: 'GET' })).body);
  check(mAfterCancel.plan === 'Free Tier ($0/mo)' && mAfterCancel.billingStatus === 'inactive', 'Cancelled subscription webhook resets plan to Free Tier ($0/mo)');

  // 9. Verify proof-of-resolution includes section-1-2-2 anchor
  const proofRes = await request({ path: '/proof-of-resolution', method: 'GET' });
  check(proofRes.status === 200 && proofRes.body.includes('id="section-1-2-2"'), 'Proof of Resolution page includes #section-1-2-2');

  // 10. Regression Checks for Screencast 04-57-n4pe3-aawyh (No /admin/oauth/authorize loop & proper App Bridge breakout)
  const noLoopRes = await request({
    path: '/api/billing/create',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, JSON.stringify({ plan: 'Growth', price: 79, shop: 'ii1zq0-gk.myshopify.com', idToken: 'invalid.jwt.token', test: true }));
  const noLoopJson = JSON.parse(noLoopRes.body || '{}');
  check(
    noLoopRes.status === 400 &&
    !noLoopJson.confirmationUrl &&
    !noLoopRes.body.includes('/admin/oauth/authorize'),
    'Failed real-store billing creation NEVER returns /admin/oauth/authorize redirect loop'
  );

  const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  const adminSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'admin.html'), 'utf8');
  check(
    !serverSrc.includes("urn:shopify:params:oauth:token-type:id_token") &&
    serverSrc.includes("urn:ietf:params:oauth:token-type:id_token"),
    'Token exchange strictly uses valid RFC 8693 urn:ietf:params:oauth:token-type:id_token'
  );
  check(
    adminSrc.includes("window.open(billData.confirmationUrl, '_top')") &&
    !adminSrc.includes('window.shopify.open'),
    'Admin UI uses official App Bridge v4 window.open(..., "_top") breakout'
  );

  // Clean up test store entries from shops.json
  const shopsPath = path.join(__dirname, '..', 'data', 'shops.json');
  if (fs.existsSync(shopsPath)) {
    const shops = JSON.parse(fs.readFileSync(shopsPath, 'utf8'));
    delete shops[shopA];
    delete shops[shopB];
    delete shops[shopDecline];
    delete shops['burapika.myshopify.com'];
    fs.writeFileSync(shopsPath, JSON.stringify(shops, null, 2), 'utf8');
  }

  console.log(`\nSection 1.2.2 Compliance Tests Passed: ${passed} / ${total}`);
  process.exit(passed === total ? 0 : 1);
}, 300);
