'use strict';

var assert = require('assert');
var path = require('path');

var Papa = require(path.join(__dirname, '..', 'vendor', 'papaparse.min.js'));
var parser = require(path.join(__dirname, '..', 'js', 'parser.js'));

// 1. Standard 12-column CSV (with Jam, BOM, CRLF)
var standard12Csv =
  '\uFEFFJam,Waktu_Detik,Waktu_ms,Getaran_X,Getaran_Y,Getaran_Z,Total_Getaran_g,Amplitudo_g,Durasi_Gempa_s,Magnitudo_SR,Skala_MMI,Status_Gempa\r\n' +
  '09:10:00,0.2,200,0.01,0.02,0.01,0.0245,0.0310,0.2,1.80,II,Getaran Lemah\r\n' +
  '09:10:02,0.4,400,0.10,0.15,0.08,0.1972,0.2510,0.4,3.85,IV,Getaran Sedang\r\n' +
  '09:10:05,0.6,600,0.02,0.03,0.01,0.0374,0.0440,0.6,2.10,III,Getaran Ringan\r\n';

var res12 = parser.parseCSVText(standard12Csv, 'standard12.csv', Papa);
assert.strictEqual(res12.ok, true, 'Standard 12-column CSV should parse cleanly');
assert.strictEqual(res12.rows.length, 3);
assert.strictEqual(res12.stats.hasClock, true);
assert.strictEqual(res12.stats.startClock, '09:10:00');
assert.strictEqual(res12.stats.endClock, '09:10:05');
assert.strictEqual(res12.stats.peakAmplitudeClock, '09:10:02');
assert(Math.abs(res12.stats.peakAmplitudeG - 0.2510) < 1e-6);
assert(Math.abs(res12.stats.maxSR - 3.85) < 1e-6);

// 2. Exact user screenshot style: Jam=03:03:85 + mid-file Waktu_Detik reset (11.9 -> 2.1)
var rtcRebootCsv =
  'Jam,Waktu_Detik,Waktu_ms,Getaran_X,Getaran_Y,Getaran_Z,Total_Getaran_g,Amplitudo_g,Durasi_Gempa_s,Magnitudo_SR,Skala_MMI,Status_Gempa\n' +
  '03:03:85,9.8,9845,0.010,0.020,0.010,0.024,0.030,0.5,1.5,I,Normal\n' +
  '03:03:85,11.9,11868,0.050,0.060,0.030,0.083,0.110,1.5,2.6,III,Getaran Ringan\n' +
  '03:03:85,2.1,2115,0.120,0.140,0.080,0.201,0.260,2.5,3.9,IV,Getaran Sedang\n' +
  '03:03:85,4.1,4136,0.020,0.010,0.010,0.024,0.035,2.5,1.8,II,Getaran Lemah\n';

var resRtc = parser.parseCSVText(rtcRebootCsv, 'rtc_reboot.csv', Papa);
assert.strictEqual(resRtc.ok, true, 'RTC reboot CSV should parse cleanly');
assert.strictEqual(resRtc.stats.startClock, '03:03:85');
assert.strictEqual(resRtc.rows[0].Timeline_Detik, 9.8);
assert.strictEqual(resRtc.rows[1].Timeline_Detik, 11.9);
assert(resRtc.rows[2].Timeline_Detik > resRtc.rows[1].Timeline_Detik, 'Timeline_Detik should stay monotonic across reset');
assert(resRtc.rows[3].Timeline_Detik > resRtc.rows[2].Timeline_Detik, 'Timeline_Detik should advance monotonically');

// 3. 13-column CSV with Tanggal + Jam
var dated13Csv =
  'Tanggal,Jam,Waktu_Detik,Waktu_ms,Getaran_X,Getaran_Y,Getaran_Z,Total_Getaran_g,Amplitudo_g,Durasi_Gempa_s,Magnitudo_SR,Skala_MMI,Status_Gempa\n' +
  '09/12/2026,13:45:10,0.5,500,0.10,0.10,0.05,0.150,0.180,0.5,3.2,IV,Getaran Sedang\n';
var res13 = parser.parseCSVText(dated13Csv, 'dated13.csv', Papa);
assert.strictEqual(res13.ok, true);
assert.strictEqual(res13.stats.csvDate, '2026-12-09');
assert.strictEqual(res13.stats.startClock, '13:45:10');

// 4. Fallback 11-column & 10-column CSVs without Jam / Amplitudo_g
var legacy11Csv =
  'Waktu_Detik,Waktu_ms,Getaran_X,Getaran_Y,Getaran_Z,Total_Getaran_g,Amplitudo_g,Durasi_Gempa_s,Magnitudo_SR,Skala_MMI,Status_Gempa\n' +
  '0.4,400,0.10,0.15,0.08,0.1972,0.2200,0.4,3.85,IV,Getaran Sedang\n';
var res11 = parser.parseCSVText(legacy11Csv, 'legacy11.csv', Papa);
assert.strictEqual(res11.ok, true);
assert.strictEqual(res11.stats.hasClock, false);
assert(Math.abs(res11.stats.peakAmplitudeG - 0.2200) < 1e-6);

var legacy10Csv =
  'Waktu_Detik,Waktu_ms,Getaran_X,Getaran_Y,Getaran_Z,Total_Getaran_g,Durasi_Gempa_s,Magnitudo_SR,Skala_MMI,Status_Gempa\n' +
  '0.4,400,0.10,0.15,0.08,0.1972,0.4,3.85,IV,Getaran Sedang\n';
var res10 = parser.parseCSVText(legacy10Csv, 'legacy10.csv', Papa);
assert.strictEqual(res10.ok, true);
assert(Math.abs(res10.rows[0].Amplitudo_g - 0.1972) < 1e-6);

// 5. Headerless 12-column and 10-column CSV
var headerless12Csv =
  '07:30:00,0.0,0,0.01,0.01,0.01,0.0173,0.0200,0.0,1.2,I,Normal\n' +
  '07:30:01,0.5,500,0.20,0.20,0.10,0.3000,0.3600,0.5,4.4,V,Gempa Sedang\n';
var resH12 = parser.parseCSVText(headerless12Csv, 'noheader12.csv', Papa);
assert.strictEqual(resH12.ok, true);
assert.strictEqual(resH12.stats.startClock, '07:30:00');
assert.strictEqual(resH12.stats.endClock, '07:30:01');
assert(Math.abs(resH12.stats.peakAmplitudeG - 0.3600) < 1e-6);

var headerless10Csv =
  '0.0,0,0.01,0.01,0.01,0.0173,0.0,1.2,I,Normal\n' +
  '0.5,500,0.20,0.20,0.10,0.3000,0.5,4.4,V,Gempa Sedang\n';
var resH10 = parser.parseCSVText(headerless10Csv, 'noheader10.csv', Papa);
assert.strictEqual(resH10.ok, true);
assert(Math.abs(resH10.stats.peakAmplitudeG - 0.3000) < 1e-6);

// 6. Generated sample CSVs include Jam + Amplitudo_g (12 columns)
var samples = parser.generateSampleCSVs();
assert.strictEqual(samples.length, 2);
samples.forEach(function (s) {
  var headerCols = s.csvText.split('\n')[0].split(',');
  assert.strictEqual(headerCols.length, 12, s.fileName + ' should have 12 header columns');
  assert.strictEqual(headerCols[0], 'Jam');
  var parsedSample = parser.parseCSVText(s.csvText, s.fileName, Papa);
  assert.strictEqual(parsedSample.ok, true, s.fileName + ' should parse cleanly');
  assert.strictEqual(parsedSample.stats.hasClock, true);
  assert(parsedSample.rows.length >= 100);
});

// 7. Time, clock, and date helpers
assert.strictEqual(parser.getTimeUnitMeta('clock').unit, 'clock');
assert.strictEqual(parser.formatSecondsAsClock(3661), '01:01:01');
assert.strictEqual(parser.parseClockToSeconds('03:03:85'), 3 * 3600 + 3 * 60 + 85);
assert.strictEqual(parser.normalizeDateInput('09/12/2026'), '2026-12-09');
assert.strictEqual(parser.formatDisplayDateID('2026-12-09'), '09/12/2026');
assert.strictEqual(parser.formatTimeValue(90, 'm', 120), '1.500');

// 8. Manual start clock fallback & normalizeTimeInput (for CSV without Jam column)
assert.strictEqual(parser.normalizeTimeInput('9:5'), '09:05:00');
assert.strictEqual(parser.normalizeTimeInput('09:05:12'), '09:05:12');
assert.strictEqual(parser.normalizeTimeInput('03:03:85'), '');
assert.strictEqual(parser.normalizeTimeInput('25:00:00'), '');

var legacy10SpanCsv =
  'Waktu_Detik,Waktu_ms,Getaran_X,Getaran_Y,Getaran_Z,Total_Getaran_g,Durasi_Gempa_s,Magnitudo_SR,Skala_MMI,Status_Gempa\n' +
  '0.4,400,0.01,0.02,0.01,0.0245,0.4,1.80,II,Getaran Lemah\n' +
  '10.4,10400,0.10,0.15,0.08,0.1972,10.4,3.85,IV,Getaran Sedang\n';
var res10Span = parser.parseCSVText(legacy10SpanCsv, 'legacy10_span.csv', Papa);
assert.strictEqual(res10Span.ok, true);
assert.strictEqual(res10Span.stats.hasClock, false);

var clockManual = parser.resolveFileClockInfo({
  rows: res10Span.rows,
  stats: res10Span.stats,
  customStartTime: '09:00:00'
});
assert.strictEqual(clockManual.hasClock, true);
assert.strictEqual(clockManual.isCustom, true);
assert.strictEqual(clockManual.startClock, '09:00:00');
assert.strictEqual(clockManual.endClock, '09:00:10');
assert.strictEqual(clockManual.getClockAtTimeline(5.4), '09:00:05');
assert.strictEqual(clockManual.getRowClock(res10Span.rows[0]), '09:00:00');
assert.strictEqual(clockManual.getRowClock(res10Span.rows[1]), '09:00:10');

var clockFromCsv = parser.resolveFileClockInfo({
  rows: res12.rows,
  stats: res12.stats,
  customStartTime: ''
});
assert.strictEqual(clockFromCsv.hasClock, true);
assert.strictEqual(clockFromCsv.isCustom, false);
assert.strictEqual(clockFromCsv.startClock, '09:10:00');
assert.strictEqual(clockFromCsv.endClock, '09:10:05');
assert.strictEqual(clockFromCsv.getRowClock(res12.rows[1]), '09:10:02');

// 9. Reject failed-RTC 2000-00-00 dates and stuck 00:00:00 clocks across >= 1s
assert.strictEqual(parser.normalizeDateInput('2000-00-00'), '');
assert.strictEqual(parser.normalizeDateInput('00/00/2000'), '');

var badRtcCsv =
  'Tanggal,Jam,Waktu_Detik,Waktu_ms,Getaran_X,Getaran_Y,Getaran_Z,Total_Getaran_g,Amplitudo_g,Durasi_Gempa_s,Magnitudo_SR,Skala_MMI,Status_Gempa\n' +
  '2000-00-00,00:00:00,1.0,1000,0.010,0.020,0.010,0.024,0.030,0.0,1.50,I,AMAN\n' +
  '2000-00-00,00:00:00,3.0,3000,0.200,0.250,0.120,0.342,0.400,2.0,4.80,VII,RINGAN\n';
var resBadRtc = parser.parseCSVText(badRtcCsv, 'bad_rtc.csv', Papa);
assert.strictEqual(resBadRtc.ok, true);
assert.strictEqual(resBadRtc.stats.csvDate, '');
assert.strictEqual(resBadRtc.stats.hasClock, false);
assert.strictEqual(resBadRtc.stats.startClock, '-');

var clockBadRtcManual = parser.resolveFileClockInfo({
  rows: resBadRtc.rows,
  stats: resBadRtc.stats,
  customStartTime: '10:00:00'
});
assert.strictEqual(clockBadRtcManual.startClock, '10:00:00');
assert.strictEqual(clockBadRtcManual.endClock, '10:00:02');

console.log('ALL PARSER TESTS PASSED (9/9 suites)');
