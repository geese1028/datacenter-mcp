import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditCommissioningScript,
  verifyHydraulicBoundary,
  calculatePipeFrictionLoss,
  searchFieldProtocols,
  classifyCorrosionSeverity,
  lookupDefectCode,
  DEFECT_DATABASE,
} from '../index.js';

test('A supply thermometer cannot establish equipment qualification', () => {
  for (const temp of [1.5, 2, 15, 17, 25, 27, 30, 32, 40, 45, 48]) {
    const r = verifyHydraulicBoundary({ heat_load_kw: 132, delta_t_c: 10, supply_temp_c: temp });
    assert.equal(r.ashraeClass, 'UNDETERMINED');
    assert.ok(Math.abs(r.req_lpm - (132 * 60000) / 3.96 / 10 / 1022) < 1e-7);
    assert.doesNotMatch(r.output, /OPTIMAL|COMPLIANT/i);
  }
});

test('Commissioning Script Regex False Positives Prevention', (t) => {
  // Test benign sentence containing "checklist", "assist", "people", "barrier", "moped"
  const benignText = `
    Standard Maintenance Checklist:
    1. Confirm all technical staff and operations people are present.
    2. Inspect pedestrian safety barrier around the moped parking and generator compound.
    3. Verify warehouse lighting and clear access.
  `;
  const result = auditCommissioningScript({ script_text: benignText, commissioning_level: 'ALL' });
  assert.equal(result.isCategoryA, false);
  assert.equal(result.findings.length, 0);
  assert.match(result.verdict, /INSUFFICIENT EVIDENCE/);
});

test('Commissioning Script True Positive Detection', (t) => {
  // Test CAT-A-01: NVL72 with air load bank
  const scriptA01 = `Execute test on NVL72 rack using 120kW resistive air heaters.`;
  const resA01 = auditCommissioningScript({ script_text: scriptA01 });
  assert.equal(resA01.isCategoryA, true);
  assert.ok(resA01.findings.some((f) => f.code === 'CAT-A-01'));

  // Test CAT-A-04 & CAT-B-04: MOP without PONR or back-out
  const scriptA04 = `MOP for 10kV switchgear transfer between bus A and bus B. Step 1: Open breaker. Step 2: Close tie.`;
  const resA04 = auditCommissioningScript({ script_text: scriptA04 });
  assert.equal(resA04.isCategoryA, true);
  assert.ok(resA04.findings.some((f) => f.code === 'CAT-A-04'));
  assert.ok(resA04.findings.some((f) => f.code === 'CAT-B-04'));

  // Test CAT-A-05: EOP with troubleshooting
  const scriptA05 = `Emergency Operating Procedure (EOP): Upon loss of primary pump, troubleshoot inverter fault code and inspect circuit board.`;
  const resA05 = auditCommissioningScript({ script_text: scriptA05 });
  assert.equal(resA05.isCategoryA, true);
  assert.ok(resA05.findings.some((f) => f.code === 'CAT-A-05'));

  // Test CAT-B-02: Hydrostatic test with pressure units but no PSV
  const scriptB02 = `Perform hydrostatic pressure test on header at 10 bar for 4 hours. Record gauge pressure.`;
  const resB02 = auditCommissioningScript({ script_text: scriptB02 });
  assert.ok(resB02.findings.some((f) => f.code === 'CAT-B-02'));

  // Test CAT-C-05 & CAT-B-05: IST without NTP/PTP or alarm audit
  const scriptIST = `Execute IST integrated system test for facility handover. Observe BMS overall green status.`;
  const resIST = auditCommissioningScript({ script_text: scriptIST, commissioning_level: 'L5' });
  assert.ok(resIST.findings.some((f) => f.code === 'CAT-C-05'));
  assert.ok(resIST.findings.some((f) => f.code === 'CAT-B-05'));
});

test('Defect Database and Lookup Completeness', (t) => {
  const expectedCodes = ['A-01', 'A-04', 'A-05', 'B-02', 'B-04', 'B-05', 'C-05'];

  for (const code of expectedCodes) {
    // Test direct code
    const res = lookupDefectCode({ defect_code: code });
    assert.ok(res.found, `Code ${code} must exist in database`);
    assert.equal(typeof res.found.title, 'string');
    assert.equal(typeof res.found.mandate, 'string');

    // Test with CAT- prefix
    const resPrefixed = lookupDefectCode({ defect_code: `CAT-${code}` });
    assert.ok(resPrefixed.found, `CAT-${code} must resolve`);

    // Test lowercase
    const resLower = lookupDefectCode({ defect_code: `cat-${code.toLowerCase()}` });
    assert.ok(resLower.found, `cat-${code.toLowerCase()} must resolve`);
  }

  // Test unknown code
  const unknown = lookupDefectCode({ defect_code: 'Z-99' });
  assert.equal(unknown.found, null);
  assert.match(unknown.text, /not found in quick table/i);
});

test('Paired corrosion screening bands', (t) => {
  const g1 = classifyCorrosionSeverity({ copper_angstroms_30d: 250, silver_angstroms_30d: 150 });
  assert.equal(g1.overallLevel, 'G1');
  assert.equal(g1.isWarrantySafe, null);

  const g2 = classifyCorrosionSeverity({ copper_angstroms_30d: 450, silver_angstroms_30d: 100 });
  assert.equal(g2.overallLevel, 'G2');
  assert.equal(g2.isWarrantySafe, null);

  const gx = classifyCorrosionSeverity({ copper_angstroms_30d: 2200, silver_angstroms_30d: 150 });
  assert.equal(gx.overallLevel, 'GX');
  assert.equal(gx.isWarrantySafe, null);
});

test('Hydraulics and Pipe Sizing Darcy-Weisbach', (t) => {
  const pipeRes = calculatePipeFrictionLoss({
    flow_lpm: 162.5,
    pipe_dn: 'DN50',
    pipe_length_m: 20,
    coolant_type: 'pg25',
  });
  assert.ok(pipeRes.velocity > 1.0 && pipeRes.velocity < 2.0);
  assert.ok(pipeRes.reynolds > 4000);
  assert.ok(pipeRes.delta_p_kpa > 0);
});
