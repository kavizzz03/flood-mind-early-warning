import test from 'node:test';
import assert from 'node:assert/strict';

/** Mirrors AlertModal.tsx evaluateAlert flood threshold logic (including Department of Irrigation Alert level). */
function evaluateAlert(cur) {
  if (!cur.scaled_depth_meters) return null;
  const level = parseFloat(cur.scaled_depth_meters);
  const alertLvl = cur.alert_flood_m ? parseFloat(cur.alert_flood_m) : Infinity;
  const station = cur.station_name || 'Local River';
  if (level >= parseFloat(cur.critical_flood_m)) return { severity: 'CRITICAL', level, station };
  if (level >= parseFloat(cur.major_flood_m)) return { severity: 'MAJOR', level, station };
  if (level >= parseFloat(cur.minor_flood_m)) return { severity: 'MINOR', level, station };
  if (level >= alertLvl) return { severity: 'ALERT', level, station };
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

test('evaluateAlert classifies Normal, Alert, Minor, Major, and Critical water levels accurately', () => {
  const kelaniBase = {
    station_name: 'Station 2 - Hanwella',
    minor_flood_m: '7.00',
    major_flood_m: '8.00',
    critical_flood_m: '10.00',
  };

  assert.equal(evaluateAlert({ ...kelaniBase, scaled_depth_meters: '3.13' }), null);
  assert.equal(evaluateAlert({ ...kelaniBase, scaled_depth_meters: '7.25' })?.severity, 'MINOR');
  assert.equal(evaluateAlert({ ...kelaniBase, scaled_depth_meters: '8.50' })?.severity, 'MAJOR');
  assert.equal(evaluateAlert({ ...kelaniBase, scaled_depth_meters: '11.41' })?.severity, 'CRITICAL');

  // Kalu Ganga Magura Station (Alert: 4.00m, Minor: 6.00m, Major: 7.50m, Critical: 9.00m)
  const maguraBase = {
    station_name: 'Magura (Maguru Ganga)',
    alert_flood_m: '4.00',
    minor_flood_m: '6.00',
    major_flood_m: '7.50',
    critical_flood_m: '9.00',
  };
  assert.equal(evaluateAlert({ ...maguraBase, scaled_depth_meters: '3.89' }), null);
  assert.equal(evaluateAlert({ ...maguraBase, scaled_depth_meters: '4.20' })?.severity, 'ALERT');
  assert.equal(evaluateAlert({ ...maguraBase, scaled_depth_meters: '6.15' })?.severity, 'MINOR');
});

test('filterHierarchy cascades River -> District -> Local Authority -> GN Zone cleanly across Kelani and Kalu Ganga', () => {
  const zones = [
    { river_key: 'kelani', district: 'Colombo', local_authority: 'Seethawaka Pradeshiya Sabha', gn_zone: 'Hanwella North (450)', station_id: 2 },
    { river_key: 'kelani', district: 'Nuwara Eliya', local_authority: 'Ambagamuwa Pradeshiya Sabha', gn_zone: 'Norwood GN (110)', station_id: 7 },
    { river_key: 'kalu', district: 'Kalutara', local_authority: 'Palindanuwara Pradeshiya Sabha', gn_zone: 'Magura East', station_id: 8 },
    { river_key: 'kalu', district: 'Ratnapura', local_authority: 'Ratnapura Municipal Council', gn_zone: 'Ratnapura Town', station_id: 10 },
  ];

  const kelaniStep = filterHierarchy(zones, 'kelani', 'Colombo', 'Seethawaka Pradeshiya Sabha');
  assert.deepEqual(kelaniStep.districts, ['Colombo', 'Nuwara Eliya']);
  assert.deepEqual(kelaniStep.gns, ['Hanwella North (450)']);

  const kaluStep = filterHierarchy(zones, 'kalu', 'Kalutara', 'Palindanuwara Pradeshiya Sabha');
  assert.deepEqual(kaluStep.districts, ['Kalutara', 'Ratnapura']);
  assert.deepEqual(kaluStep.authorities, ['Palindanuwara Pradeshiya Sabha']);
  assert.deepEqual(kaluStep.gns, ['Magura East']);
});

test('prediction accuracy percentage and scheduler interval mapping stay bounded and accurate', () => {
  const computeLiveAccuracyPct = (actual, predicted, majorFloodM) => {
    const scale = Math.max(majorFloodM, actual, 2.5);
    const err = Math.abs(predicted - actual);
    return Number(Math.max(0, Math.min(100, (1 - err / scale) * 100)).toFixed(2));
  };

  assert.equal(computeLiveAccuracyPct(4.2, 4.2, 7.5), 100);
  assert.equal(computeLiveAccuracyPct(4.2, 4.48, 7.5), 96.27);
  assert.equal(computeLiveAccuracyPct(1.0, 20.0, 4.0), 0);

  const intervals = { '1h': 60, '2h': 120, '4h': 240, '6h': 360, '1d': 1440, '2d': 2880, '1w': 10080 };
  assert.deepEqual(Object.keys(intervals), ['1h', '2h', '4h', '6h', '1d', '2d', '1w']);
  assert.equal(intervals['1w'], 7 * 24 * 60);
});
