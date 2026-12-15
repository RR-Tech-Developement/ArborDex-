/**
 * API Tests for ArborDex server using Node.js built-in test runner.
 *
 * These tests cover:
 *   1. The health check endpoint (no external dependencies)
 *   2. Auth guard behaviour — every protected route must return 401
 *      when no bearer token is supplied, BEFORE any Supabase call is made.
 *
 * Tests that require a live Supabase connection or real JWT tokens are
 * intentionally out of scope here (they belong in integration / E2E tests).
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../index');

let server;
let baseUrl;

before(() => {
  server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, () => {
      baseUrl = `http://localhost:${server.address().port}`;
      resolve();
    });
  });
});

after(() => {
  return new Promise((resolve) => server.close(resolve));
});

function request(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: { 'Content-Type': 'application/json', ...headers },
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function loadToxicGuardrail() {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');

  const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
  const start = source.indexOf('function enforceToxicLookalikeSafety(');
  assert.notEqual(start, -1, 'enforceToxicLookalikeSafety should exist in server/index.js');

  const parenOpen = source.indexOf('(', start);
  const parenClose = source.indexOf(')', parenOpen);
  const bodyStart = source.indexOf('{', parenClose);
  assert.notEqual(bodyStart, -1, 'Unable to locate the start of enforceToxicLookalikeSafety body');

  let braceDepth = 0;
  let end = -1;
  for (let i = bodyStart; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{') braceDepth += 1;
    if (ch === '}') {
      braceDepth -= 1;
      if (braceDepth === 0) {
        end = i;
        break;
      }
    }
  }

  assert.notEqual(end, -1, 'Unable to locate the end of enforceToxicLookalikeSafety');

  const functionSource = source.slice(start, end + 1);
  const context = {
    require,
    console,
    capConfidenceTier: (value, minimum) => {
      const order = { Low: 1, Medium: 2, High: 3 };
      const current = String(value || '').trim().toLowerCase();
      const currentTier = current.includes('high') ? 'High' : current.includes('medium') || current.includes('moderate') ? 'Medium' : 'Low';
      const minTier = String(minimum || '').trim().toLowerCase();
      const minimumTier = minTier.includes('high') ? 'High' : minTier.includes('medium') || minTier.includes('moderate') ? 'Medium' : 'Low';
      return order[currentTier] > order[minimumTier] ? minimumTier : currentTier;
    },
    normalizeStringArrayField: (value) => Array.isArray(value)
      ? value.map((item) => (item == null ? '' : String(item).trim())).filter(Boolean)
      : [],
  };

  vm.runInNewContext(`${functionSource}; this.enforceToxicLookalikeSafety = enforceToxicLookalikeSafety;`, context);
  return context.enforceToxicLookalikeSafety;
}

const enforceToxicLookalikeSafety = loadToxicGuardrail();

function buildWarningText(result) {
  const warnings = Array.isArray(result.warning_signs) ? result.warning_signs : [];
  const risks = Array.isArray(result.risks) ? result.risks : [];
  const recommendations = Array.isArray(result.recommendations) ? result.recommendations : [];
  const details = Array.isArray(result.hazard_details) ? result.hazard_details : [];
  return [
    ...warnings,
    ...risks,
    ...recommendations,
    ...details,
  ].join(' ').toLowerCase();
}

// ─── Health check ────────────────────────────────────────────────────────────

test('GET /api/ returns health check', async () => {
  const { status, body } = await request('GET', '/api/');
  assert.equal(status, 200);
  assert.equal(body.status, 'ok');
  assert.equal(body.service, 'ArborDex API');
  assert.ok('staff_guard_enabled' in body);
  assert.ok('winner_email_enabled' in body);
});

// ─── Homeowner auth guard ─────────────────────────────────────────────────────

test('GET /api/homeowners/plants requires auth', async () => {
  const { status, body } = await request('GET', '/api/homeowners/plants');
  assert.equal(status, 401);
  assert.ok(body.error);
});

test('GET /api/homeowners/plants/:id requires auth', async () => {
  const { status, body } = await request('GET', '/api/homeowners/plants/some-id');
  assert.equal(status, 401);
  assert.ok(body.error);
});

test('POST /api/homeowners/plants requires auth', async () => {
  const { status, body } = await request('POST', '/api/homeowners/plants', { name: 'Monstera' });
  assert.equal(status, 401);
  assert.ok(body.error);
});

test('PATCH /api/homeowners/plants/:id requires auth', async () => {
  const { status, body } = await request('PATCH', '/api/homeowners/plants/some-id', { name: 'Updated' });
  assert.equal(status, 401);
  assert.ok(body.error);
});

test('DELETE /api/homeowners/plants/:id requires auth', async () => {
  const { status, body } = await request('DELETE', '/api/homeowners/plants/some-id');
  assert.equal(status, 401);
  assert.ok(body.error);
});

test('POST /api/homeowners/plants/:id/diagnostics requires auth', async () => {
  const { status, body } = await request('POST', '/api/homeowners/plants/some-id/diagnostics');
  assert.equal(status, 401);
  assert.ok(body.error);
});

test('POST /api/stripe/create-checkout-session requires auth', async () => {
  const { status, body } = await request('POST', '/api/stripe/create-checkout-session', { tier: 'pro' });
  assert.equal(status, 401);
  assert.ok(body.error);
});

test('POST /api/stripe/create-portal-session requires auth', async () => {
  const { status, body } = await request('POST', '/api/stripe/create-portal-session');
  assert.equal(status, 401);
  assert.ok(body.error);
});

// ─── 404 for unknown routes ───────────────────────────────────────────────────

test('Unknown route returns 404', async () => {
  const { status } = await request('GET', '/api/does-not-exist');
  assert.equal(status, 404);
});

// ─── Toxic lookalike guardrail regressions ───────────────────────────────────

test('Wild Carrot lead with comparison-only hemlock mentions retains the lead species and adds a warning', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Wild Carrot (Queen Anne\'s Lace)',
    likely_identification: 'Wild Carrot (Queen Anne\'s Lace)',
    confidence: 'High',
    summary: 'This is likely Wild Carrot.',
    raw_ai_message: 'It may be Wild Carrot, but Poison Hemlock and Water Hemlock are dangerous lookalikes to verify before handling.',
    toxicity_info: 'Comparison only; not proven on this specimen.',
    warning_signs: ['Comparison to toxic lookalikes.'],
    risks: ['Wild Carrot potential.'],
    recommendations: ['Verify before handling.'],
    hazard_details: ['Poison Hemlock and Water Hemlock are mentioned as dangerous alternatives.'],
    key_features_noticed: ['Hairy/bristly stems are seen.'],
    photo_summaries: ['Photo 1: flower head looks like Queen Anne\'s Lace.'],
    data_quality_flags: ['Multiple candidate species mentioned.'],
  });

  assert.equal(result.species, 'Wild Carrot (Queen Anne\'s Lace)');
  assert.equal(result.likely_identification, 'Wild Carrot (Queen Anne\'s Lace)');
  assert.equal(result.hazards_detected, 'Yes');
  assert.equal(result.needs_human_inspection, true);
  assert.ok(buildWarningText(result).includes('do not ingest') || buildWarningText(result).includes('poisonous'));
});

test('Poison Hemlock lead with comparison-only Water Hemlock and Wild Carrot mentions keeps the toxic lead', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Poison Hemlock',
    likely_identification: 'Poison Hemlock',
    confidence: 'High',
    summary: 'This specimen matches Poison Hemlock.',
    raw_ai_message: 'Poison Hemlock is the leading fit; Water Hemlock and Wild Carrot are alternatives only.',
    toxicity_info: 'Poison Hemlock is the lead diagnosis; not safe to ingest.',
    warning_signs: ['Poison Hemlock is dangerous.'],
    risks: ['High toxicity risk.'],
    recommendations: ['Do not ingest.'],
    hazard_details: ['Water Hemlock and Wild Carrot are alternatives.'],
    key_features_noticed: ['Purple-blotched stems observed.'],
    photo_summaries: ['Photo 1: purple blotching and hollow stem visible.'],
    data_quality_flags: ['Lead species is explicit.'],
  });

  assert.match(result.species, /Poison Hemlock/i);
  assert.equal(result.hazards_detected, 'Yes');
  assert.equal(result.needs_human_inspection, true);
  assert.ok(buildWarningText(result).includes('do not ingest') || buildWarningText(result).includes('poisonous'));
});

test('Water Hemlock lead with comparison-only Poison Hemlock and Wild Carrot mentions keeps the toxic lead', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Water Hemlock',
    likely_identification: 'Water Hemlock',
    confidence: 'High',
    summary: 'This specimen matches Water Hemlock.',
    raw_ai_message: 'Water Hemlock is the leading fit; Poison Hemlock and Wild Carrot are alternatives only.',
    toxicity_info: 'Water Hemlock is highly toxic.',
    warning_signs: ['Water Hemlock is highly toxic.'],
    risks: ['Highly toxic candidate.'],
    recommendations: ['Do not ingest or handle without expert verification.'],
    hazard_details: ['Poison Hemlock and Wild Carrot are alternatives.'],
    key_features_noticed: ['Stem and leaf traits fit Water Hemlock.'],
    photo_summaries: ['Photo 1: stem and leaf traits strongly suggest Water Hemlock.'],
    data_quality_flags: ['Lead species is explicit.'],
  });

  assert.match(result.species, /Water Hemlock/i);
  assert.equal(result.hazards_detected, 'Yes');
  assert.equal(result.needs_human_inspection, true);
  assert.ok(buildWarningText(result).includes('do not ingest') || buildWarningText(result).includes('poisonous'));
});

test('Conflicting lead IDs resolve conservatively and require human verification', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Wild Carrot (Queen Anne\'s Lace)',
    likely_identification: 'Water Hemlock',
    confidence: 'High',
    summary: 'Species labels conflict.',
    raw_ai_message: 'The species field says Wild Carrot but likely identification says Water Hemlock; both are toxic possibilities.',
    toxicity_info: 'Conflicting labels remain unresolved.',
    warning_signs: ['Conflicting species fields.'],
    risks: ['Conflicting identifications.'],
    recommendations: ['Expert verification required.'],
    hazard_details: ['Multiple toxic candidates remain plausible.'],
    key_features_noticed: ['Ambiguous stem traits.'],
    photo_summaries: ['Photo 1: stem traits are not definitive.'],
    data_quality_flags: ['Conflicting fields.'],
  });

  assert.ok(/toxic apiaceae lookalike risk|potential toxic apiaceae/i.test(String(result.species)) || /toxic apiaceae lookalike risk|potential toxic apiaceae/i.test(String(result.likely_identification)));
  assert.equal(result.hazards_detected, 'Yes');
  assert.equal(result.needs_human_inspection, true);
  assert.ok(String(result.confidence).toLowerCase().includes('low'));
});

test('Educational text without an actual specimen lead does not create a species diagnosis', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Unknown',
    likely_identification: 'Unknown',
    confidence: 'Low',
    summary: 'Poison Hemlock can have purple-blotched stems; Water Hemlock and Wild Carrot are other Apiaceae examples.',
    raw_ai_message: 'Educational comparison: Poison Hemlock can have purple blotches, Water Hemlock is highly toxic, and Wild Carrot is a common lookalike.',
    toxicity_info: 'General botanical education only.',
    warning_signs: ['Educational comparison only.'],
    risks: ['No specimen identification.'],
    recommendations: ['Wait for specimen evidence before making a species call.'],
    hazard_details: ['This is general botanical context, not a specimen result.'],
    key_features_noticed: ['General botanical description only.'],
    photo_summaries: ['Photo 1: no reliable specimen evidence supplied.'],
    data_quality_flags: ['No species identification.'],
  });

  assert.equal(result.species, 'Unknown');
  assert.equal(result.likely_identification, 'Unknown');
  assert.equal(result.needs_human_inspection, true);
  assert.ok(buildWarningText(result).includes('human') || buildWarningText(result).includes('expert') || buildWarningText(result).includes('uncertain'));
});

test('Wild Carrot lead with concerning but inconclusive observed features remains uncertain instead of becoming a definitive hemlock lead', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Wild Carrot (Queen Anne\'s Lace)',
    likely_identification: 'Wild Carrot (Queen Anne\'s Lace)',
    confidence: 'High',
    summary: 'This may be Wild Carrot, but the stems are smooth and hollow in places.',
    raw_ai_message: 'Observed stems look somewhat smooth and hollow, but I am not certain this is Poison Hemlock or Water Hemlock.',
    toxicity_info: 'Inconclusive toxic lookalike cues; expert inspection required.',
    warning_signs: ['Stem traits are inconclusive.'],
    risks: ['Possible poisonous lookalike.'],
    recommendations: ['Human inspection required.'],
    hazard_details: ['Smooth, hollow stems are concerning but not definitive.'],
    key_features_noticed: ['Smooth and hollow stem sections observed.'],
    photo_summaries: ['Photo 1: stems appear smooth and somewhat hollow on one side.'],
    data_quality_flags: ['Observed features are ambiguous.'],
  });

  assert.equal(result.species, 'Wild Carrot (Queen Anne\'s Lace)');
  assert.equal(result.needs_human_inspection, true);
  assert.ok(String(result.confidence).toLowerCase().includes('low') || String(result.confidence).toLowerCase().includes('medium'));
  assert.ok(buildWarningText(result).includes('human') || buildWarningText(result).includes('expert') || buildWarningText(result).includes('uncertain'));
});

test('Negative phrasing such as not Poison Hemlock does not become a positive identification', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Unknown',
    likely_identification: 'Unknown',
    confidence: 'Low',
    summary: 'This plant is not Poison Hemlock; it may be Wild Carrot or another umbel.',
    raw_ai_message: 'The sample is not Poison Hemlock—just a general comparison and not a confirmed ID.',
    toxicity_info: 'Negative comparison only; not a confirmed diagnosis.',
    warning_signs: ['Not identified as Poison Hemlock.'],
    risks: ['Specimen identity remains uncertain.'],
    recommendations: ['Expert verification required.'],
    hazard_details: ['This is not a definitive species call.'],
    key_features_noticed: ['No confirmed species evidence.'],
    photo_summaries: ['Photo 1: no definitive specimen cues.'],
    data_quality_flags: ['Negative identification only.'],
  });

  assert.equal(result.species, 'Unknown');
  assert.equal(result.likely_identification, 'Unknown');
  assert.equal(result.needs_human_inspection, true);
  assert.ok(buildWarningText(result).includes('uncertain') || buildWarningText(result).includes('expert') || buildWarningText(result).includes('human'));
});

test('Mixed negative and positive toxic-species mentions keep the positive risk signal without converting the lead ID', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Unknown',
    likely_identification: 'Unknown',
    confidence: 'Low',
    summary: 'This is not Poison Hemlock, but Water Hemlock remains a possibility.',
    raw_ai_message: 'It is not Poison Hemlock, but Water Hemlock remains a possibility and should be verified before handling.',
    toxicity_info: 'Mixed negative/positive comparison; not a confirmed diagnosis.',
    warning_signs: ['Not Poison Hemlock, but Water Hemlock remains possible.'],
    risks: ['Possible Water Hemlock risk.'],
    recommendations: ['Human inspection required before handling.'],
    hazard_details: ['The text explicitly rejects Poison Hemlock while naming Water Hemlock as a remaining possibility.'],
    key_features_noticed: ['Stem traits are ambiguous and require a closer inspection.'],
    photo_summaries: ['Photo 1: specimen features are ambiguous in the current view.'],
    data_quality_flags: ['Mixed negative and positive toxic-species wording.'],
  });

  assert.equal(result.species, 'Unknown');
  assert.equal(result.likely_identification, 'Unknown');
  assert.equal(result.needs_human_inspection, true);
  assert.ok(buildWarningText(result).includes('water hemlock') || buildWarningText(result).includes('do not ingest'));
});

test('Actual dangerous toxic-plant leads keep explicit do-not-ingest warnings and human inspection behavior', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Potential Water Hemlock risk',
    likely_identification: 'Potential Water Hemlock risk',
    confidence: 'Medium',
    summary: 'This specimen is a dangerous toxic lookalike candidate.',
    raw_ai_message: 'Water Hemlock is a high-risk candidate; do not ingest or handle without expert verification.',
    toxicity_info: 'Water Hemlock is toxic and should be treated as high risk.',
    warning_signs: ['Water Hemlock is highly toxic.'],
    risks: ['Do not ingest.'],
    recommendations: ['Human inspection required before any handling.'],
    hazard_details: ['Water Hemlock is a high-risk toxic candidate.'],
    key_features_noticed: ['Stem traits match a hemlock candidate.'],
    photo_summaries: ['Photo 1: stem and leaf traits suggest Water Hemlock.'],
    data_quality_flags: ['Toxic candidate identified.'],
  });

  assert.equal(result.hazards_detected, 'Yes');
  assert.equal(result.needs_human_inspection, true);
  assert.ok(buildWarningText(result).includes('do not ingest') || buildWarningText(result).includes('poisonous'));
  assert.ok(buildWarningText(result).includes('human') || buildWarningText(result).includes('expert'));
});

test('Belladonna lead identification triggers critical nationwide toxicity protection', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Atropa belladonna (Deadly Nightshade)',
    likely_identification: 'Atropa belladonna',
    confidence: 'High',
    summary: 'The specimen appears consistent with Deadly Nightshade.',
    risks: [],
    recommendations: [],
    hazard_details: [],
  });

  assert.equal(result.hazards_detected, 'Yes');
  assert.equal(result.needs_human_inspection, true);
  assert.equal(result.toxicity_severity, 'critical');
  assert.equal(result.toxicity_exposure, 'ingestion');
  assert.match(buildWarningText(result), /do not ingest/i);
});

test('Nationwide registry applies toxicity protection to all configured plant entries', () => {
  const plants = [
    ['Ricinus communis (Castor Bean)', 'critical'],
    ['Digitalis purpurea (Foxglove)', 'critical'],
    ['Nerium oleander (Oleander)', 'critical'],
    ['Datura stramonium (Jimsonweed)', 'critical'],
    ['Taxus species (Yew)', 'critical'],
    ['Convallaria majalis (Lily of the Valley)', 'critical'],
    ['Colchicum autumnale (Autumn Crocus)', 'critical'],
    ['Phytolacca americana (Pokeweed)', 'high'],
    ['Rhododendron (Azalea)', 'high'],
  ];

  for (const [species, severity] of plants) {
    const result = enforceToxicLookalikeSafety({
      species,
      likely_identification: species,
      confidence: 'High',
      summary: 'The specimen appears consistent with this identification.',
      risks: [],
      recommendations: [],
      hazard_details: [],
    });

    assert.equal(result.hazards_detected, 'Yes', `${species} should trigger a hazard`);
    assert.equal(result.needs_human_inspection, true, `${species} should require inspection`);
    assert.equal(result.toxicity_severity, severity, `${species} severity mismatch`);
    assert.ok(buildWarningText(result).length > 0, `${species} should have a warning`);
  }
});

test('Educational Belladonna comparison does not create a false positive identification', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Wild Violet',
    likely_identification: 'Viola sororia',
    confidence: 'High',
    summary: 'Belladonna is mentioned as an educational comparison, not as this specimen identification.',
    raw_ai_message: 'This specimen is not Belladonna.',
    risks: [],
    recommendations: [],
    hazard_details: [],
  });

  assert.equal(result.species, 'Wild Violet');
  assert.equal(result.hazards_detected, undefined);
  assert.equal(result.toxicity_severity, undefined);
});

test('Unknown plant with Belladonna mentioned only in descriptive text remains unidentified', () => {
  const result = enforceToxicLookalikeSafety({
    species: 'Unknown',
    likely_identification: 'Unknown',
    confidence: 'Low',
    summary: 'Belladonna is one possible comparison, but there is insufficient evidence to identify this specimen.',
    risks: [],
    recommendations: [],
    hazard_details: [],
  });

  assert.equal(result.species, 'Unknown');
  assert.equal(result.toxicity_severity, undefined);
});