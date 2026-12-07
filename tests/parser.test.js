'use strict';

var assert = require('assert');
var path = require('path');

var Papa = require(path.join(__dirname, '..', 'vendor', 'papaparse.min.js'));
var parser = require(path.join(__dirname, '..', 'js', 'parser.js'));

// 1. Standard 11-column CSV (with distinct Amplitudo_g and Total_Getaran_g, BOM, CRLF)
var standard11Csv =
  '\uFEFFWaktu_Detik,Waktu_ms,Getaran_X,Getaran_Y,Getaran_Z,Total_Getaran_g,Amplitudo_g,Durasi_Gempa_s,Magnitudo_SR,Skala_MMI,Status_Gempa\r\n' +
  '0.2,200,0.01,0.02,0.01,0.0245,0.0310,0.2,1.80,II,Getaran Lemah\r\n' +
  '0.4,400,0.10,0.15,0.08,0.1972,0.2510,0.4,3.85,IV,Getaran Sedang\r\n' +
  '0.6,600,0.02,0.03,0.01,0.0374,0.0440,0.6,2.10,III,Getaran Ringan\r\n';

var res11 = parser.parseCSVText(standard11Csv, 'standard11.csv', Papa);
assert.strictEqual(res11.ok, true, 'Standard 11-column CSV should parse cleanly');
assert.strictEqual(res11.rows.length, 3);
assert(Math.abs(res11.stats.peakG - 0.1972) < 1e-6);
assert(Math.abs(res11.stats.peakAmplitudeG - 0.2510) < 1e-6);
assert.strictEqual(res11.stats.peakAmplitudeGTime, 0.4);
assert(Math.abs(res11.stats.maxSR - 3.85) < 1e-6);
assert.strictEqual(res11.stats.maxDuration, 0.6);
assert.strictEqual(res11.stats.highestMMI, 'IV');
assert.strictEqual(res11.stats.highestStatus, 'Getaran Sedang');

// 2. Fallback 10-column CSV without Amplitudo_g (should fall back to Total_Getaran_g)
var legacy10Csv =
  'Waktu_Detik,Waktu_ms,Getaran_X,Getaran_Y,Getaran_Z,Total_Getaran_g,Durasi_Gempa_s,Magnitudo_SR,Skala_MMI,Status_Gempa\n' +
  '0.4,400,0.10,0.15,0.08,0.1972,0.4,3.85,IV,Getaran Sedang\n';

var res10 = parser.parseCSVText(legacy10Csv, 'legacy10.csv', Papa);
assert.strictEqual(res10.ok, true, '10-column CSV without Amplitudo_g should still parse cleanly');
assert(Math.abs(res10.rows[0].Amplitudo_g - 0.1972) < 1e-6, 'Amplitudo_g should fallback to Total_Getaran_g');
assert(Math.abs(res10.stats.peakAmplitudeG - 0.1972) < 1e-6);

// 3. Legacy header aliases (Detik_Ke, Resultan_g, Est_Mag, X/Y/Z)
var legacyAliasCsv =
  'Detik_Ke,Waktu_ms,X,Y,Z,Resultan_g,Durasi,Est_Mag,MMI,Status\n' +
  '1.0,1000,0.05,0.05,0.05,0.0866,1.0,3.1,III,Getaran Ringan\n' +
  '2.0,2000,0.30,0.35,0.20,0.5025,2.0,5.5,VI,Gempa Kuat\n';

var resAlias = parser.parseCSVText(legacyAliasCsv, 'alias.csv', Papa);
assert.strictEqual(resAlias.ok, true, 'Legacy alias CSV should parse cleanly');
assert(Math.abs(resAlias.stats.peakAmplitudeG - 0.5025) < 1e-6);
assert(Math.abs(resAlias.stats.maxSR - 5.5) < 1e-6);
assert.strictEqual(resAlias.stats.highestMMI, 'VI');

// 4. Headerless 11-column and 10-column CSV
var headerless11Csv =
  '0.0,0,0.01,0.01,0.01,0.0173,0.0200,0.0,1.2,I,Normal\n' +
  '0.5,500,0.20,0.20,0.10,0.3000,0.3600,0.5,4.4,V,Gempa Sedang\n';
var resH11 = parser.parseCSVText(headerless11Csv, 'noheader11.csv', Papa);
assert.strictEqual(resH11.ok, true, 'Headerless 11-col CSV should map positionally');
assert(Math.abs(resH11.stats.peakAmplitudeG - 0.3600) < 1e-6);
assert.strictEqual(resH11.stats.highestMMI, 'V');
assert.strictEqual(resH11.stats.highestStatus, 'Gempa Sedang');

var headerless10Csv =
  '0.0,0,0.01,0.01,0.01,0.0173,0.0,1.2,I,Normal\n' +
  '0.5,500,0.20,0.20,0.10,0.3000,0.5,4.4,V,Gempa Sedang\n';
var resH10 = parser.parseCSVText(headerless10Csv, 'noheader10.csv', Papa);
assert.strictEqual(resH10.ok, true, 'Headerless 10-col CSV should map positionally');
assert(Math.abs(resH10.stats.peakAmplitudeG - 0.3000) < 1e-6);
assert.strictEqual(resH10.stats.highestMMI, 'V');

// 5. Semicolon delimiter + comma decimal + derived Total_Getaran_g / Amplitudo_g
var semiCsv =
  'Waktu_Detik;Waktu_ms;Getaran_X;Getaran_Y;Getaran_Z;Total_Getaran_g;Amplitudo_g;Durasi_Gempa_s;Magnitudo_SR;Skala_MMI;Status_Gempa\n' +
  '1,5;1500;0,30;0,40;0,00;;0,58;1,5;4,20;IV;Getaran Sedang\n';
var resSemi = parser.parseCSVText(semiCsv, 'semi.csv', Papa);
assert.strictEqual(resSemi.ok, true, 'Semicolon + comma decimal CSV should parse');
assert(Math.abs(resSemi.rows[0].Total_Getaran_g - 0.5) < 1e-6);
assert(Math.abs(resSemi.rows[0].Amplitudo_g - 0.58) < 1e-6);

// 6. Invalid / empty CSV error
assert.strictEqual(parser.parseCSVText('   \n  ', 'empty.csv', Papa).ok, false);
assert.strictEqual(parser.parseCSVText('foo,bar,baz\na,b,c\n', 'bad.csv', Papa).ok, false);

// 7. Generated sample CSVs include Amplitudo_g (11 columns)
var samples = parser.generateSampleCSVs();
assert.strictEqual(samples.length, 2);
samples.forEach(function (s) {
  var headerCols = s.csvText.split('\n')[0].split(',');
  assert.strictEqual(headerCols.length, 11, s.fileName + ' should have 11 header columns');
  assert.notStrictEqual(headerCols.indexOf('Amplitudo_g'), -1, s.fileName + ' should include Amplitudo_g');
  var parsedSample = parser.parseCSVText(s.csvText, s.fileName, Papa);
  assert.strictEqual(parsedSample.ok, true, s.fileName + ' should parse cleanly');
  assert(parsedSample.rows.length >= 100);
  assert(parsedSample.stats.peakAmplitudeG > 0);
});

// 8. Time unit metadata and formatting (s, m, h)
assert.strictEqual(parser.getTimeUnitMeta('s').divisor, 1);
assert.strictEqual(parser.getTimeUnitMeta('m').divisor, 60);
assert.strictEqual(parser.getTimeUnitMeta('h').divisor, 3600);
assert.strictEqual(parser.formatTimeValue(90, 'm', 120), '1.500');
assert.strictEqual(parser.formatTimeValue(1800, 'h', 3600), '0.50');
assert.strictEqual(parser.formatTimeValue(30, 'h', 30), '0.0083');

console.log('ALL PARSER TESTS PASSED (8/8 suites)');
