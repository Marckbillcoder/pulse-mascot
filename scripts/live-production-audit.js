// Exhaustive Live Production Cloud Audit
const fs = require('node:fs');

async function fullAudit() {
  console.log('======================================================');
  console.log('🌐 EXHAUSTIVE LIVE PRODUCTION CLOUD AUDIT (RENDER)');
  console.log('======================================================\n');
  const base = 'https://pulse-mascot.onrender.com';
  
  const tests = [
    { name: 'Proof of Resolution (Main)', url: base + '/proof-of-resolution', check: t => t.includes('section-1-2-1') && t.includes('section-5-1-2') && t.includes('26-10-g99qn-uu9tt') },
    { name: 'Section 1.2.1 Deep Anchor', url: base + '/proof-of-resolution#section-1-2-1', check: t => t.includes('id="section-1-2-1"') },
    { name: 'Section 5.1.2 Deep Anchor', url: base + '/proof-of-resolution#section-5-1-2', check: t => t.includes('id="section-5-1-2"') },
    { name: 'Privacy Policy (Public)', url: base + '/privacy-policy', check: t => t.includes('Privacy Policy') && t.includes('GDPR') },
    { name: 'Terms of Service (Public)', url: base + '/terms-of-service', check: t => t.includes('Terms of Service') },
    { name: 'Analytics & Telemetry API', url: base + '/api/metrics', check: t => t.includes('attributedRevenue') },
    { name: 'Commercial Marketing Hub', url: base + '/marketing', check: t => t.includes('Commercial Acquisition & Marketing Kit') },
    { name: 'Growth Route Alias', url: base + '/growth', check: t => t.includes('Commercial Acquisition & Marketing Kit') },
    { name: 'Merchant Admin Embedded CSP', url: base + '/admin', check: (t, r) => r.headers.get('content-security-policy') && r.headers.get('content-security-policy').includes('frame-ancestors') }
  ];

  let passed = 0;
  for (const t of tests) {
    try {
      const res = await fetch(t.url);
      const text = await res.text();
      const ok = res.status === 200 && (!t.check || t.check(text, res));
      if (ok) {
        console.log(`  ✓ PASS: ${t.name} (HTTP ${res.status})`);
        passed++;
      } else {
        console.log(`  ✗ FAIL: ${t.name} (HTTP ${res.status})`);
      }
    } catch (e) {
      console.log(`  ✗ FAIL: ${t.name} (Error: ${e.message})`);
    }
  }

  // Test Billing API on Render
  console.log('\n--- Testing Live Billing API on Render ---');
  try {
    const billRes = await fetch(base + '/api/billing/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: 'Pro Plus', price: 199, shop: 'demo-store.myshopify.com', test: true })
    });
    const billData = await billRes.json();
    const hasModal = billData.status === 'ok' && billData.confirmationUrl && billData.confirmationUrl.includes('confirm_recurring_application_charge');
    if (hasModal) {
      console.log(`  ✓ PASS: POST /api/billing/create generates native confirmation URL (HTTP ${billRes.status})`);
      console.log('    Confirmation URL:', billData.confirmationUrl);
      console.log('    Trial Protection:', billData.trialDays + ' days');
      console.log('    Test Charge Flag:', billData.test);
      passed++;
    } else {
      console.log(`  ✗ FAIL: POST /api/billing/create (HTTP ${billRes.status})`);
    }
  } catch (e) {
    console.log('  ✗ FAIL: Billing API test error:', e.message);
  }

  console.log(`\nProduction Cloud Tests Passed: ${passed} / ${tests.length + 1}`);
  if (passed === tests.length + 1) {
    console.log('🎉 LIVE RENDER DEPLOYMENT IS 100% OPERATIONAL & COMPLIANT!\n');
  }
}

fullAudit();
