#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import fs from 'node:fs';
import { registerReviews } from './lib/server.js';
import { VERSION } from './lib/core.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize MCP Server
export const server = new McpServer({
  name: 'datacenter-auditor',
  version: VERSION,
});

// Load Protocol Catalog
const DATA_DIR = path.join(__dirname, 'data');
const PROTOCOLS_JSON = path.join(DATA_DIR, 'protocols.json');

// Distribution includes public titles and canonical URLs only.
export const protocols = JSON.parse(fs.readFileSync(PROTOCOLS_JSON, 'utf-8')).map(({ title, url }) =>
  Object.freeze({ title, url }),
);

export const DISCLAIMER = [
  `-------------------------------------------------------`,
  `Engineering scope`,
  `This calculation and audit output is provided strictly for first-principles`,
  `theoretical modeling and peer review. It does not replace stamped drawings`,
  `from a licensed Professional Engineer (PE) or OEM equipment submittals.`,
].join('\n');

export const DEFECT_DATABASE = {
  'A-01': {
    title: 'Air Load Bank on Liquid Infrastructure',
    severity: 'CATEGORY A - PRIORITY REVIEW',
    trigger:
      'Specifying resistive air heaters or air load banks for liquid-cooled NVL72 / GB200 infrastructure.',
    consequence:
      'Zero verification of coolant loop delta-T, pressure drop, flow balancing, or CDU response under load.',
    mandate: 'Ask which record demonstrates the liquid duty at the specified boundary.',
    standards: 'ASHRAE TC 9.9 Thermal Guidelines for Liquid Cooling',
  },
  'A-04': {
    title: 'MOP Switching Without Defined Point of No Return (PONR)',
    severity: 'CATEGORY A - PRIORITY REVIEW',
    trigger:
      'Execution of medium-voltage, low-voltage, or chilled water switching without declaring explicit PONR.',
    consequence:
      'Undefined operational state during mid-switching abort; risk of arc flash or catastrophic dual-bus outage.',
    mandate: 'Declare explicit PONR step before any irreversible switching operation begins.',
    standards: 'NFPA 70E Standard for Electrical Safety in the Workplace',
  },
  'A-05': {
    title: 'EOP With In-Band Troubleshooting',
    severity: 'CATEGORY A - PRIORITY REVIEW',
    trigger:
      'Including diagnostic or root-cause troubleshooting steps inside an Emergency Operating Procedure.',
    consequence:
      'Operator distraction during critical incident; cascading failure while trying to diagnose root cause.',
    mandate:
      'Have the procedure owner review the distinction between emergency stabilization and diagnosis.',
    standards: 'Uptime Institute Operational Sustainability Standard',
  },
  'B-02': {
    title: 'Hydrostatic Test Without Independent Calibrated Relief Protection',
    severity: 'CATEGORY B - DEFICIENCY',
    trigger: 'Hydrostatic pressure test without independent calibrated pressure relief valve (PSV).',
    consequence:
      'Risk of hydraulic overpressurization, flange yield, or rupture under thermal fluid expansion.',
    mandate: 'Ask the responsible engineer for the approved protection basis and calibration record.',
    standards: 'ASME B31.3 Process Piping Code',
  },
  'B-04': {
    title: 'Missing Pre-Verified Back-Out Procedure',
    severity: 'CATEGORY B - DEFICIENCY',
    trigger: 'The screen could not identify a back-out instruction. Check the controlled reference.',
    consequence:
      'Field switching technicians have no verified path to safe resting state when switching fails or stalls.',
    mandate: 'Include verified back-out steps with defined safe physical resting states.',
    standards: 'NFPA 70E / Field Guide Vol 05: Run the Day',
  },
  'B-05': {
    title: 'BMS Turnover Sign-off With Active Alarm Suppression',
    severity: 'CATEGORY B - DEFICIENCY',
    trigger:
      'Signing off BMS/EPMS turnover without auditing Shelved, Out-of-Service, or Forced-Manual point lists.',
    consequence:
      'Silent blind spots during commercial operation; suppressed alarms fail to notify staff of impending loss of redundancy.',
    mandate: 'Obtain the suppression register and verify its scope, owner, expiry and authorization.',
    standards: 'ISA-18.2 Management of Alarm Systems for the Process Industries',
  },
  'C-05': {
    title: 'Sequence-of-Events (SOE) Time Sync Unverified',
    severity: 'CATEGORY C - OBSERVATION',
    trigger: 'The screen could not identify a clock synchronization reference.',
    consequence:
      'Root cause forensics fail after multi-breaker trip; chronological order of events cannot be determined.',
    mandate: 'Request clock offset records and the project timing tolerance for each recording device.',
    standards: 'IEEE 1588 PTP / NIST NTP Standard',
  },
};

// Lexical triage can locate a candidate instruction, never prove that it works.
function mentionsAction(text, keyword) {
  const lines = text.split(/[\n.!?;]+/).filter((line) => keyword.test(line));
  const negative =
    /\b(?:missing|absent|omitted|pending|unknown|without|unavailable|undefined|tbd|none|todo|n\/a|not|lacks?|no)\b/i;
  if (lines.some((line) => negative.test(line.replace(/\bpoint[- ]of[- ]no[- ]return\b/gi, 'PONR'))))
    return false;
  return lines.some(
    (line) =>
      line
        .replace(keyword, '')
        .trim()
        .split(/\s+/)
        .filter((w) => /[a-z0-9]/i.test(w)).length >= 3,
  );
}
// -------------------------------------------------------------
// CORE AUDIT / CALCULATION LOGIC
// -------------------------------------------------------------

export function auditCommissioningScript({ script_text, commissioning_level = 'ALL' }) {
  const findings = [];
  let isCategoryA = false;

  // Check 1: Liquid vs Air Thermal Boundary (Rule 01)
  const hasLiquidTech = /\b(nvl72|gb200|liquid[- ]cooling|direct[- ]to[- ]chip)\b/i.test(script_text);
  const hasAirLoad = /\b(air[- ]load[- ]banks?|resistive[- ]heaters?|air[- ]heaters?)\b/i.test(
    script_text,
  );
  const hasLiquidLoad = /\bliquid[- ]load[- ]banks?\b/i.test(script_text);

  if (hasLiquidTech && hasAirLoad && !hasLiquidLoad) {
    isCategoryA = true;
    findings.push({
      code: 'CAT-A-01',
      rule: 'Liquid vs. Air Thermal Boundary Violation (Rule 01)',
      severity: 'CATEGORY A - PRIORITY REVIEW',
      finding: 'Liquid cooling and air load terms appear together without a liquid load bank reference.',
      action: 'Request the liquid-side duty record and review its measurement boundary.',
    });
  }

  // Check 2: MOP Governance - Point of No Return & Back-out (Rule 04)
  const isMOP = /\b(mop|method[- ]of[- ]procedure)\b/i.test(script_text);
  if (isMOP) {
    const hasPONR = mentionsAction(script_text, /\b(point[- ]of[- ]no[- ]return|ponr)\b/i);
    if (!hasPONR) {
      isCategoryA = true;
      findings.push({
        code: 'CAT-A-04',
        rule: 'State-Machine Governance Missing PONR (Rule 04)',
        severity: 'CATEGORY A - PRIORITY REVIEW',
        finding: 'The screen could not identify an affirmative Point of No Return (PONR) instruction.',
        action: 'Refer the decision boundary and recovery reference to the authorized reviewer.',
      });
    }
    const hasBackout = mentionsAction(script_text, /\b(back[- ]?out|roll[- ]?back)\b/i);
    if (!hasBackout) {
      findings.push({
        code: 'CAT-B-04',
        rule: 'Missing Pre-Verified Back-Out Procedure (Rule 04)',
        severity: 'CATEGORY B - DEFICIENCY',
        finding: 'The screen could not identify a back-out instruction. Check the controlled reference.',
        action: 'Include verified back-out steps with defined safe physical resting states.',
      });
    }
  }

  // Check 3: EOP Troubleshooting Prohibition (Rule 04)
  const isEOP = /\b(eop|emergency[- ]operating[- ]procedure)\b/i.test(script_text);
  if (isEOP) {
    const hasTroubleshooting =
      /\b(troubleshoot(?:ing)?|diagnos(?:e|ing)\s+root\s+cause|inspect\s+circuit\s+board)\b/i.test(
        script_text,
      );
    if (hasTroubleshooting) {
      isCategoryA = true;
      findings.push({
        code: 'CAT-A-05',
        rule: 'EOP Boundary Violation: In-Band Troubleshooting (Rule 04)',
        severity: 'CATEGORY A - PRIORITY REVIEW',
        finding:
          'Emergency and diagnostic keywords appear together. Verify the context, including prohibitions.',
        action:
          'Have the procedure owner review the distinction between emergency stabilization and diagnosis.',
      });
    }
  }

  // Check 4: Pressure Envelope Verification (Rule 02)
  const isPressureTest = /\b(hydrostatic|pressure[- ]test|leak[- ]check)\b/i.test(script_text);
  if (isPressureTest) {
    const hasPressureUnits = /\b(bar|psi|kpa)\b/i.test(script_text);
    if (hasPressureUnits) {
      const hasRelief = /\b(relief|psv|prv)\b/i.test(script_text);
      if (!hasRelief) {
        findings.push({
          code: 'CAT-B-02',
          rule: 'Hydrostatic Test Missing Overpressure Relief Protection (Rule 02)',
          severity: 'CATEGORY B - DEFICIENCY',
          finding: 'The pressure test text has no identifiable relief reference.',
          action:
            'Ask the responsible engineer for the approved protection basis and calibration record.',
        });
      }
    }
  }

  // Check 5: BMS / Alarm Integrity & Clock Synchronization (Rule 05)
  if (commissioning_level === 'L4' || commissioning_level === 'L5' || commissioning_level === 'ALL') {
    const isTurnoverOrIST = /\b(handover|turnover|ist|integrated[- ]systems?[- ]test(?:ing)?)\b/i.test(
      script_text,
    );
    if (isTurnoverOrIST) {
      const hasTimeSync = /\b(ntp|ptp|clock[- ]sync)\b/i.test(script_text);
      if (!hasTimeSync) {
        findings.push({
          code: 'CAT-C-05',
          rule: 'Sequence-of-Events (SOE) Time Sync Unverified (Rule 05)',
          severity: 'CATEGORY C - OBSERVATION',
          finding: 'The screen could not identify a clock synchronization reference.',
          action:
            'Request clock offset records and the project timing tolerance for each recording device.',
        });
      }
      const hasAlarmAudit = /\b(shelved|forced|out[- ]of[- ]service)\b/i.test(script_text);
      if (!hasAlarmAudit) {
        findings.push({
          code: 'CAT-B-05',
          rule: 'BMS Alarm Suppression Audit Missing (Rule 05)',
          severity: 'CATEGORY B - DEFICIENCY',
          finding: 'The screen could not identify a reference to suppressed or overridden points.',
          action:
            'Obtain the suppression register and verify its scope, owner, expiry and authorization.',
        });
      }
    }
  }

  const verdict = isCategoryA
    ? 'PRIORITY REVIEW - CATEGORY A FLAG'
    : findings.length
      ? 'REVIEW REQUIRED - POSSIBLE EVIDENCE GAPS'
      : script_text.trim().length < 60 ||
          !/\b(mop|sop|eop|ist|turnover|handover|method of procedure|standard operating procedure|emergency operating procedure)\b/i.test(
            script_text,
          )
        ? 'INSUFFICIENT EVIDENCE - SUPPLY THE CONTROLLED PROCEDURE'
        : 'NO KEYWORD FLAGS - HUMAN REVIEW REQUIRED';

  const report = [
    `=======================================================`,
    `DATA CENTER AUDITOR // COMMISSIONING SCRIPT AUDIT REPORT`,
    `=======================================================`,
    `Commissioning Level : ${commissioning_level}`,
    `Audit Verdict       : ${verdict}`,
    `Total Findings      : ${findings.length}`,
    `Category A flag     : ${isCategoryA ? 'YES - REFER TO THE RESPONSIBLE REVIEWER' : 'NONE'}`,
    `-------------------------------------------------------`,
    ...findings.map(
      (f, i) =>
        `[${i + 1}] ${f.severity}\n    Code   : ${f.code}\n    Rule   : ${f.rule}\n    Finding: ${f.finding}\n    Action : ${f.action}\n`,
    ),
    `-------------------------------------------------------`,
    `Keyword screening only. No authorization, safety determination or compliance assessment.`,
    `Public resources: https://datacenterfieldguides.com/SKILL.md`,
    DISCLAIMER,
  ].join('\n');

  return { report, findings, isCategoryA, verdict };
}

export function verifyHydraulicBoundary({
  heat_load_kw,
  delta_t_c,
  coolant_type = 'pg25',
  measured_flow_lpm,
  supply_temp_c,
}) {
  const fluidProps = {
    water: { cp: 4.18, rho: 994, name: 'Deionized / Treated Water' },
    pg25: { cp: 3.96, rho: 1022, name: '25% Propylene Glycol (PG25)' },
    pg30: { cp: 3.88, rho: 1028, name: '30% Propylene Glycol (PG30)' },
    eg25: { cp: 3.85, rho: 1035, name: '25% Ethylene Glycol (EG25)' },
  };

  if (
    !Object.hasOwn(fluidProps, coolant_type) ||
    ![heat_load_kw, delta_t_c].every((v) => Number.isFinite(v) && v > 0) ||
    (measured_flow_lpm !== undefined &&
      (!Number.isFinite(measured_flow_lpm) || measured_flow_lpm < 0)) ||
    (supply_temp_c !== undefined && !Number.isFinite(supply_temp_c))
  )
    throw new RangeError('Check fluid, load, temperature rise and readings.');
  const prop = fluidProps[coolant_type];
  const massFlow_kg_s = heat_load_kw / (prop.cp * delta_t_c);
  const volFlow_m3_s = massFlow_kg_s / prop.rho;
  const req_lpm = volFlow_m3_s * 1000 * 60;
  const req_gpm = req_lpm * 0.264172;

  if (![req_lpm, req_gpm, massFlow_kg_s].every((v) => Number.isFinite(v) && v > 0))
    throw new RangeError('Inputs outside the supported flow range.');
  const notes = [
    'Fluid properties are illustrative constants. Use project fluid data at the test temperature and verify the liquid share independently.',
  ];
  let flowVerdict = 'THEORETICAL REQUIREMENT CALCULATED';
  if (measured_flow_lpm !== undefined) {
    const deviation = 100 * (measured_flow_lpm / req_lpm - 1);
    if (!Number.isFinite(deviation)) throw new RangeError('Inputs outside the supported flow range.');
    flowVerdict = 'MEASURED DIFFERENCE ' + deviation.toFixed(2) + '% OF CALCULATED FLOW';
    notes.push('Check measurement uncertainty, bypasses, actual heat pickup and project tolerances.');
  }

  // Kept for existing clients. A single water reading cannot identify an equipment class.
  const ashraeClass = 'UNDETERMINED';
  if (supply_temp_c !== undefined) {
    notes.push(
      'Compare with the equipment qualification, fluid freeze point and local dew point. Supply temperature alone cannot determine an equipment class.',
    );
  }

  const output = [
    `=======================================================`,
    `DATA CENTER AUDITOR // HYDRAULIC & THERMAL VERIFICATION`,
    `=======================================================`,
    `Target Heat Load      : ${heat_load_kw.toFixed(1)} kW`,
    `Design Delta-T (ΔT)   : ${delta_t_c.toFixed(1)} °C`,
    `Fluid Type            : ${prop.name} (Cp = ${prop.cp} kJ/kg·K, ρ = ${prop.rho} kg/m³)`,
    `Required Mass Flow    : ${massFlow_kg_s.toFixed(3)} kg/s`,
    `Required Flow (LPM)   : ${req_lpm.toFixed(1)} LPM`,
    `Required Flow (GPM)   : ${req_gpm.toFixed(1)} GPM`,
    supply_temp_c !== undefined
      ? `Supply Temperature    : ${supply_temp_c.toFixed(1)} °C (${ashraeClass})`
      : '',
    measured_flow_lpm !== undefined ? `Measured Flow Rate    : ${measured_flow_lpm.toFixed(1)} LPM` : '',
    `Hydraulic Verdict     : ${flowVerdict}`,
    `-------------------------------------------------------`,
    ...notes.map((n) => `- ${n}`),
    `-------------------------------------------------------`,
    `Field Guide Reference: https://datacenterfieldguides.com/blog/nvl72-liquid-load-bank-testing-guide`,
    DISCLAIMER,
  ]
    .filter(Boolean)
    .join('\n');

  return { output, req_lpm, req_gpm, massFlow_kg_s, flowVerdict, ashraeClass, notes };
}

export function calculatePipeFrictionLoss({ flow_lpm, pipe_dn, pipe_length_m, coolant_type = 'pg25' }) {
  const dnMap = {
    DN25: 0.026,
    DN32: 0.035,
    DN40: 0.041,
    DN50: 0.0525,
    DN65: 0.063,
    DN80: 0.078,
    DN100: 0.1023,
  };

  const fluidProps = {
    water: { rho: 994, mu: 0.00072, name: 'Water' },
    pg25: { rho: 1022, mu: 0.0022, name: 'PG25 (25% Propylene Glycol)' },
    pg30: { rho: 1028, mu: 0.0028, name: 'PG30 (30% Propylene Glycol)' },
    eg25: { rho: 1035, mu: 0.0019, name: 'EG25 (25% Ethylene Glycol)' },
  };

  const d = Object.hasOwn(dnMap, pipe_dn) ? dnMap[pipe_dn] : undefined;
  if (!d) throw new Error(`Unknown pipe diameter DN: ${pipe_dn}`);
  if (
    !Object.hasOwn(fluidProps, coolant_type) ||
    ![flow_lpm, pipe_length_m].every((v) => Number.isFinite(v) && v > 0)
  )
    throw new RangeError('Supply positive flow, pipe length and a supported fluid.');
  const fluid = fluidProps[coolant_type];
  const q_m3_s = flow_lpm / (1000 * 60);
  const area = Math.PI * Math.pow(d / 2, 2);
  const velocity = q_m3_s / area;
  const reynolds = (fluid.rho * velocity * d) / fluid.mu;

  const roughness = 0.000015;
  let f;
  let flowRegime;
  if (reynolds < 2300) {
    f = 64 / reynolds;
    flowRegime = 'Laminar (Re < 2,300)';
  } else {
    flowRegime = reynolds < 4000 ? 'Transitional, estimate only' : 'Turbulent';
    const term1 = roughness / (3.7 * d);
    const term2 = 5.74 / Math.pow(reynolds, 0.9);
    f = 0.25 / Math.pow(Math.log10(term1 + term2), 2);
  }

  const delta_p_pa = f * (pipe_length_m / d) * ((fluid.rho * Math.pow(velocity, 2)) / 2);
  const delta_p_kpa = delta_p_pa / 1000;
  const delta_p_psi = delta_p_kpa * 0.145038;

  if (![f, velocity, reynolds, delta_p_kpa, delta_p_psi].every((v) => Number.isFinite(v) && v > 0))
    throw new RangeError('Inputs outside the supported pipe range.');
  const velocityStatus = 'COMPARE WITH PROJECT LIMITS';
  const warnings = [
    'Illustrative internal diameter, fluid properties and 0.015 mm roughness. Verify with the actual material, wall schedule and temperature. Straight pipe only. Excludes fittings and equipment.',
  ];
  if (reynolds >= 2300 && reynolds < 4000)
    warnings.push(
      'High uncertainty in transitional flow. Do not use the turbulent approximation as a design value.',
    );

  const report = [
    `=======================================================`,
    `DATA CENTER AUDITOR // DARCY-WEISBACH HYDRAULIC SIZING`,
    `=======================================================`,
    `Flow Rate             : ${flow_lpm.toFixed(1)} LPM (${(flow_lpm * 0.264172).toFixed(1)} GPM)`,
    `Pipe Size             : ${pipe_dn} (Inner Diameter: ${(d * 1000).toFixed(1)} mm)`,
    `Pipe Length           : ${pipe_length_m.toFixed(1)} m`,
    `Coolant Fluid         : ${fluid.name} (ρ = ${fluid.rho} kg/m³, μ = ${fluid.mu} Pa·s)`,
    `Fluid Velocity        : ${velocity.toFixed(2)} m/s (${velocityStatus})`,
    `Reynolds Number (Re)  : ${reynolds.toFixed(0)} [${flowRegime}]`,
    `Darcy Friction Factor : ${f.toFixed(4)}`,
    `Pressure Drop (ΔP)    : ${delta_p_kpa.toFixed(2)} kPa (${delta_p_psi.toFixed(2)} psi)`,
    `-------------------------------------------------------`,
    ...(warnings.length > 0
      ? warnings.map((w) => `- ${w}`)
      : ['- Compare with project and equipment limits. Excludes fittings and other local losses.']),
    `-------------------------------------------------------`,
    `Related reading: https://datacenterfieldguides.com/blog/marketing-multiples-are-not-flow`,
    DISCLAIMER,
  ].join('\n');

  return { report, velocity, reynolds, delta_p_kpa, delta_p_psi, f, warnings };
}

export function searchFieldProtocols({ query }) {
  const terms = [
    ...new Set(
      query
        .toLowerCase()
        .trim()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length > 1),
    ),
  ];
  const ranked = protocols
    .map((record) => {
      const content = (record.title + ' ' + record.url.split('/').at(-1)).toLowerCase();
      const score = terms.reduce((n, t) => n + Number(content.includes(t)), 0);
      return { record, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const matches = ranked.slice(0, 10).map((x) => x.record);
  const text = [
    ranked.length + ' public title matches. Showing ' + matches.length + '.',
    ...matches.map((m) => m.title + ' · ' + m.url),
    'Public references only. Confirm applicability and source dates. https://datacenterfieldguides.com/llms.txt',
  ].join('\n');
  return { text, matches };
}

export function classifyCorrosionSeverity({ copper_angstroms_30d, silver_angstroms_30d }) {
  if (![copper_angstroms_30d, silver_angstroms_30d].every((v) => Number.isFinite(v) && v >= 0))
    throw new RangeError('Paired nonnegative rates required.');
  let cuLevel = 'G1';
  if (copper_angstroms_30d >= 2000) cuLevel = 'GX';
  else if (copper_angstroms_30d >= 1000) cuLevel = 'G3';
  else if (copper_angstroms_30d >= 300) cuLevel = 'G2';

  let agLevel = 'G1';
  if (silver_angstroms_30d >= 2000) agLevel = 'GX';
  else if (silver_angstroms_30d >= 1000) agLevel = 'G3';
  else if (silver_angstroms_30d >= 200) agLevel = 'G2';

  const rank = { G1: 1, G2: 2, G3: 3, GX: 4 };
  const overallLevel = rank[cuLevel] >= rank[agLevel] ? cuLevel : agLevel;

  const output = [
    `=======================================================`,
    `ILLUSTRATIVE CORROSION RATE SCREEN`,
    `=======================================================`,
    `Copper (Cu) Rate     : ${copper_angstroms_30d} Å / 30 days (Classification: Level ${cuLevel})`,
    `Silver (Ag) Rate     : ${silver_angstroms_30d} Å / 30 days (Classification: Level ${agLevel})`,
    `Higher rate band     : Level ${overallLevel}`,
    'Rate screen only. No warranty, compliance or site acceptance conclusion.',
    'Check the paired lab records, exposure, field blanks and applicable specification.',
    `-------------------------------------------------------`,
    `Handbook Reference: https://datacenterfieldguides.com/blog/data-center-corrosion-coupon-isa-71-04-guide`,
    DISCLAIMER,
  ].join('\n');

  return { output, cuLevel, agLevel, overallLevel, isWarrantySafe: null };
}

export function lookupDefectCode({ defect_code }) {
  const cleanCode = defect_code.toUpperCase().replace(/^CAT-/, '').trim();
  const found = Object.hasOwn(DEFECT_DATABASE, cleanCode) ? DEFECT_DATABASE[cleanCode] : null;

  if (!found) {
    return {
      text: `Defect code "${defect_code}" not found in quick table. Review the public index at https://datacenterfieldguides.com/SKILL.md`,
      found: null,
    };
  }

  const report = [
    `=======================================================`,
    `DEFECT CODE AUDIT SHEET: ${defect_code}`,
    `=======================================================`,
    `Title       : ${found.title}`,
    `Severity    : ${found.severity}`,
    `Trigger     : ${found.trigger}`,
    `Consequence : ${found.consequence}`,
    `Review      : ${found.mandate}`,
    `Context     : ${found.standards}`,
    `=======================================================`,
    DISCLAIMER,
  ].join('\n');

  return { text: report, found };
}

// -------------------------------------------------------------
// MCP TOOL DEFINITIONS
// -------------------------------------------------------------

// TOOL 1: Audit Commissioning Script
server.tool(
  'audit_commissioning_script',
  'Locate possible evidence gaps in a redacted commissioning script by English keywords. No approval or safety decision.',
  {
    script_text: z
      .string()
      .max(250000)
      .describe('The redacted text of the MOP, SOP, EOP or commissioning script to audit'),
    commissioning_level: z
      .enum(['L1', 'L2', 'L3', 'L4', 'L5', 'ALL'])
      .optional()
      .default('ALL')
      .describe(
        'Commissioning level being executed (L1 Factory, L2 Quality/Receipt, L3 Component/PFT, L4 System/FPT, L5 Integrated IST)',
      ),
  },
  async ({ script_text, commissioning_level }) => {
    const { report } = auditCommissioningScript({ script_text, commissioning_level });
    return {
      content: [{ type: 'text', text: report }],
    };
  },
);

// TOOL 2: Verify Hydraulic Boundary
server.tool(
  'verify_hydraulic_boundary',
  'Estimate coolant flow for a liquid duty and temperature rise using illustrative fluid data. Equipment class remains undetermined.',
  {
    heat_load_kw: z
      .number()
      .describe('Total heat load to be rejected via liquid loop in kW (e.g. 132 for NVL72)'),
    delta_t_c: z
      .number()
      .describe('Coolant temperature rise across compute cold plates in °C (e.g. 10 to 15)'),
    coolant_type: z
      .enum(['water', 'pg25', 'pg30', 'eg25'])
      .optional()
      .default('pg25')
      .describe('Coolant fluid: water, pg25 (25% Propylene Glycol), pg30, eg25 (25% Ethylene Glycol)'),
    measured_flow_lpm: z
      .number()
      .optional()
      .describe('Actual measured coolant flow rate in Liters/Minute (optional)'),
    supply_temp_c: z.number().optional().describe('Supply coolant temperature in °C (optional)'),
  },
  async ({ heat_load_kw, delta_t_c, coolant_type, measured_flow_lpm, supply_temp_c }) => {
    const { output } = verifyHydraulicBoundary({
      heat_load_kw,
      delta_t_c,
      coolant_type,
      measured_flow_lpm,
      supply_temp_c,
    });
    return {
      content: [{ type: 'text', text: output }],
    };
  },
);

// TOOL 3: Darcy-Weisbach Pipe Hydraulics & Sizing
server.tool(
  'calculate_pipe_friction_loss',
  'Calculates Darcy-Weisbach pipe friction pressure drop, flow velocity, Reynolds number, and friction factor for data center liquid cooling loops.',
  {
    flow_lpm: z
      .number()
      .describe('Volumetric flow rate in Liters/Minute (e.g. 162.5 LPM for NVL72 132kW)'),
    pipe_dn: z
      .enum(['DN25', 'DN32', 'DN40', 'DN50', 'DN65', 'DN80', 'DN100'])
      .describe('Standard pipe nominal diameter'),
    pipe_length_m: z.number().describe('Total straight pipe length in meters'),
    coolant_type: z
      .enum(['water', 'pg25', 'pg30', 'eg25'])
      .optional()
      .default('pg25')
      .describe('Coolant fluid type'),
  },
  async ({ flow_lpm, pipe_dn, pipe_length_m, coolant_type }) => {
    const { report } = calculatePipeFrictionLoss({ flow_lpm, pipe_dn, pipe_length_m, coolant_type });
    return {
      content: [{ type: 'text', text: report }],
    };
  },
);

// TOOL 4: Search Field Protocols
server.tool(
  'search_field_protocols',
  'Find public DCFG article titles and canonical links. Returns up to ten ranked references.',
  {
    query: z
      .string()
      .trim()
      .min(1)
      .max(180)
      .describe(
        'Search terms or protocol topic (e.g. "NVL72", "corrosion", "MOP", "BMS", "hydrostatic")',
      ),
  },
  async ({ query }) => {
    const { text } = searchFieldProtocols({ query });
    return {
      content: [{ type: 'text', text }],
    };
  },
);

// TOOL 5: ANSI/ISA-71.04 Corrosion Reactivity Classifier
server.tool(
  'classify_corrosion_severity',
  'Compare paired copper and silver reactivity rates to legacy screening bands. Verify the applicable project edition and exposure method. No compliance or warranty verdict.',
  {
    copper_angstroms_30d: z
      .number()
      .finite()
      .nonnegative()
      .describe('Copper reactivity rate in Angstroms per 30 days (Å/30 days)'),
    silver_angstroms_30d: z
      .number()
      .finite()
      .nonnegative()
      .describe('Silver reactivity rate in Angstroms per 30 days (Å/30 days)'),
  },
  async ({ copper_angstroms_30d, silver_angstroms_30d }) => {
    const { output } = classifyCorrosionSeverity({ copper_angstroms_30d, silver_angstroms_30d });
    return {
      content: [{ type: 'text', text: output }],
    };
  },
);

// TOOL 6: Defect Code Lookup
server.tool(
  'lookup_defect_code',
  'Look up an illustrative public review code such as A-01, B-02 or C-05. Verify applicability with the project reviewer.',
  {
    defect_code: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .describe('Defect code such as "A-01", "B-04", "CAT-A-01"'),
  },
  async ({ defect_code }) => {
    const { text } = lookupDefectCode({ defect_code });
    return {
      content: [{ type: 'text', text }],
    };
  },
);

registerReviews(server);

// Start server on stdio if run directly from CLI
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

if (
  process.argv[1] &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((err) => {
    console.error('Fatal MCP Server error:', err);
    process.exit(1);
  });
}
