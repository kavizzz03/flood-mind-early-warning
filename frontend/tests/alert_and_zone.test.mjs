import test from 'node:test';
import assert from 'node:assert/strict';

/** Mirrors AlertModal.tsx evaluateAlert flood threshold logic. */
function evaluateAlert(cur) {
  if (!cur.scaled_depth_meters) return null;
  const level = parseFloat(cur.scaled_depth_meters);
  const station = cur.station_name || 'Local River';
  if (level >= parseFloat(cur.critical_flood_m)) return { severity: 'CRITICAL', level, station };
  if (level >= parseFloat(cur.major_flood_m)) return { severity: 'MAJOR', level, station };
  if (level >= parseFloat(cur.minor_flood_m)) return { severity: 'MINOR', level, station };
  return null;
}

/** Mirrors ZoneSelects.tsx cascading River -> District -> Local Authority -> GN Zone filtering. */
function filterHierarchy(locations, riverKey, district = '', localAuthority = '') {
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];
  const byRiver = locations.filter((l) => (l.river_key || 'kelani') === riverKey);
  const districts = uniq(byRiver.map((l) => l.district));
  const authorities = uniq(byRiver.filter((l) => l.district === district).map((l) => l.local_authority));
  const gns = uniq(
    byRiver
      .filter((l) => l.district === district && l.local_authority === localAuthority)
      .map((l) => l.gn_zone),
  );
  return { districts, authorities, gns };
}

test('evaluateAlert classifies Normal, Minor, Major, and Critical water levels accurately', () => {
  const base = {
    station_name: 'Station 2 - Hanwella',
    minor_flood_m: '7.00',
    major_flood_m: '8.00',
    critical_flood_m: '10.00',
  };

  assert.equal(evaluateAlert({ ...base, scaled_depth_meters: '3.13' }), null);
  assert.equal(evaluateAlert({ ...base, scaled_depth_meters: '7.25' })?.severity, 'MINOR');
  assert.equal(evaluateAlert({ ...base, scaled_depth_meters: '8.50' })?.severity, 'MAJOR');
  assert.equal(evaluateAlert({ ...base, scaled_depth_meters: '11.41' })?.severity, 'CRITICAL');
});

test('filterHierarchy cascades River -> District -> Local Authority -> GN Zone cleanly', () => {
  const zones = [
    { river_key: 'kelani', district: 'Colombo', local_authority: 'Seethawaka Pradeshiya Sabha', gn_zone: 'Hanwella North (450)', station_id: 2 },
    { river_key: 'kelani', district: 'Colombo', local_authority: 'Kolonnawa Urban Council', gn_zone: 'Wellampitiya (105)', station_id: 1 },
    { river_key: 'kelani', district: 'Nuwara Eliya', local_authority: 'Ambagamuwa Pradeshiya Sabha', gn_zone: 'Norwood GN (110)', station_id: 7 },
  ];

  const kelaniStep = filterHierarchy(zones, 'kelani', 'Colombo', 'Seethawaka Pradeshiya Sabha');
  assert.deepEqual(kelaniStep.districts, ['Colombo', 'Nuwara Eliya']);
  assert.deepEqual(kelaniStep.authorities, ['Seethawaka Pradeshiya Sabha', 'Kolonnawa Urban Council']);
  assert.deepEqual(kelaniStep.gns, ['Hanwella North (450)']);

  const unknownRiver = filterHierarchy(zones, 'other_river', 'Colombo');
  assert.deepEqual(unknownRiver.districts, []);
  assert.deepEqual(unknownRiver.authorities, []);
});
