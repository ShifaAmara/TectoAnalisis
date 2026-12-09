(function (root) {
  'use strict';

  var CANONICAL_COLUMNS = [
    'Jam',
    'Waktu_Detik',
    'Waktu_ms',
    'Getaran_X',
    'Getaran_Y',
    'Getaran_Z',
    'Total_Getaran_g',
    'Amplitudo_g',
    'Durasi_Gempa_s',
    'Magnitudo_SR',
    'Skala_MMI',
    'Status_Gempa'
  ];

  var CANONICAL_13_COLUMNS = ['Tanggal'].concat(CANONICAL_COLUMNS);

  var LEGACY_11_COLUMNS = [
    'Waktu_Detik',
    'Waktu_ms',
    'Getaran_X',
    'Getaran_Y',
    'Getaran_Z',
    'Total_Getaran_g',
    'Amplitudo_g',
    'Durasi_Gempa_s',
    'Magnitudo_SR',
    'Skala_MMI',
    'Status_Gempa'
  ];

  var LEGACY_10_COLUMNS = [
    'Waktu_Detik',
    'Waktu_ms',
    'Getaran_X',
    'Getaran_Y',
    'Getaran_Z',
    'Total_Getaran_g',
    'Durasi_Gempa_s',
    'Magnitudo_SR',
    'Skala_MMI',
    'Status_Gempa'
  ];

  // Normalized header aliases (lowercase, stripped of spaces, underscores, hyphens, parens, dots)
  var HEADER_ALIASES = {
    Tanggal: [
      'tanggal', 'tgl', 'date', 'hari'
    ],
    Jam: [
      'jam', 'waktujam', 'clock', 'pukul', 'hms', 'timeofday', 'rtc', 'jammenitdetik'
    ],
    Waktu_Detik: [
      'waktudetik', 'detikke', 'detik', 'waktu', 'time', 'times', 'timesec',
      'elapsed', 'elapseds', 'timestamp', 't'
    ],
    Waktu_ms: [
      'waktums', 'ms', 'millis', 'millisecond', 'milliseconds', 'timems'
    ],
    Getaran_X: [
      'getaranx', 'x', 'ax', 'accx', 'accelx', 'gx', 'sumbux', 'axisx'
    ],
    Getaran_Y: [
      'getarany', 'y', 'ay', 'accy', 'accely', 'gy', 'sumbuy', 'axisy'
    ],
    Getaran_Z: [
      'getaranz', 'z', 'az', 'accelz', 'accz', 'gz', 'sumbuz', 'axisz'
    ],
    Total_Getaran_g: [
      'totalgetarang', 'totalgetaran', 'resultang', 'resultan', 'totalg',
      'pga', 'getarang', 'gforce', 'total'
    ],
    Amplitudo_g: [
      'amplitudog', 'amplitudo', 'amplitude', 'amplitudeg', 'ampg', 'amp'
    ],
    Durasi_Gempa_s: [
      'durasigempas', 'durasigempa', 'durasi', 'durasis', 'duration', 'durations'
    ],
    Magnitudo_SR: [
      'magnitudosr', 'estmag', 'estimatemag', 'magnitudo', 'magnitude', 'mag', 'sr'
    ],
    Skala_MMI: [
      'skalammi', 'mmi', 'intensitasmmi', 'skala'
    ],
    Status_Gempa: [
      'statusgempa', 'status', 'kondisi', 'keterangan', 'level', 'kategori'
    ]
  };

  var ALL_KNOWN_COLUMNS = ['Tanggal'].concat(CANONICAL_COLUMNS);

  var ROMAN_MMI = {
    I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6,
    VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12
  };

  function normalizeHeader(value) {
    return String(value || '')
      .replace(/^\uFEFF/, '')
      .toLowerCase()
      .replace(/[\s_\-()[\]./]+/g, '');
  }

  function parseFlexibleNumber(raw, preferCommaDecimal) {
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? raw : NaN;
    }
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return NaN;
    if (preferCommaDecimal && s.indexOf(',') !== -1 && s.indexOf('.') === -1) {
      s = s.replace(',', '.');
    } else if (s.indexOf(',') !== -1 && s.indexOf('.') === -1 && /^-?\d+,\d+$/.test(s)) {
      s = s.replace(',', '.');
    }
    var n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function parseClockToSeconds(clockStr) {
    var s = String(clockStr == null ? '' : clockStr).trim();
    var m = s.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:[.,](\d+))?)?$/);
    if (!m) return null;
    var hh = parseInt(m[1], 10);
    var mm = parseInt(m[2], 10);
    var ss = m[3] !== undefined ? parseInt(m[3], 10) : 0;
    var frac = m[4] !== undefined ? Number('0.' + m[4]) : 0;
    if (!Number.isFinite(hh) || !Number.isFinite(mm) || !Number.isFinite(ss)) return null;
    return hh * 3600 + mm * 60 + ss + frac;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatSecondsAsClock(totalSec) {
    if (!Number.isFinite(totalSec)) return '-';
    var rounded = Math.round(totalSec);
    var wrapped = ((rounded % 86400) + 86400) % 86400;
    var hh = Math.floor(wrapped / 3600);
    var mm = Math.floor((wrapped % 3600) / 60);
    var ss = wrapped % 60;
    return pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss);
  }

  function normalizeDateInput(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    var year = 0;
    var month = 0;
    var day = 0;
    var iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (iso) {
      year = parseInt(iso[1], 10);
      month = parseInt(iso[2], 10);
      day = parseInt(iso[3], 10);
    } else {
      var dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
      if (!dmy) return '';
      year = parseInt(dmy[3], 10);
      month = parseInt(dmy[2], 10);
      day = parseInt(dmy[1], 10);
    }
    if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return '';
    }
    return year + '-' + pad2(month) + '-' + pad2(day);
  }

  function formatDisplayDateID(isoDate) {
    var norm = normalizeDateInput(isoDate);
    if (!norm) return '';
    var parts = norm.split('-');
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function normalizeTimeInput(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    var m = s.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/);
    if (!m) return '';
    var hh = parseInt(m[1], 10);
    var mm = parseInt(m[2], 10);
    var ss = m[3] !== undefined ? parseInt(m[3], 10) : 0;
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return '';
    return pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss);
  }

  function resolveFileClockInfo(file) {
    var rows = (file && file.rows) || [];
    var stats = (file && file.stats) || {};
    var firstT = rows.length ? rows[0].Timeline_Detik : 0;
    var lastT = rows.length ? rows[rows.length - 1].Timeline_Detik : 0;
    var span = Math.max(0, lastT - firstT);
    var custom = normalizeTimeInput(file && file.customStartTime);

    if (custom) {
      var baseSec = parseClockToSeconds(custom);
      return {
        hasClock: true,
        isCustom: true,
        baseSec: baseSec,
        baseTimeline: firstT,
        startClock: formatSecondsAsClock(baseSec),
        endClock: formatSecondsAsClock(baseSec + span),
        getRowClock: function (row) {
          if (!row) return '';
          return formatSecondsAsClock(baseSec + (row.Timeline_Detik - firstT));
        },
        getClockAtTimeline: function (timelineSec) {
          if (!Number.isFinite(timelineSec)) return '';
          return formatSecondsAsClock(baseSec + (timelineSec - firstT));
        }
      };
    }

    if (stats.hasClock) {
      var csvBaseSec = stats.startClockSeconds;
      return {
        hasClock: true,
        isCustom: false,
        baseSec: csvBaseSec,
        baseTimeline: firstT,
        startClock: stats.startClock,
        endClock: stats.endClock,
        getRowClock: function (row) {
          return (row && row.Jam) ? row.Jam : '';
        },
        getClockAtTimeline: function (timelineSec) {
          if (csvBaseSec == null || !Number.isFinite(timelineSec)) return '';
          return formatSecondsAsClock(csvBaseSec + (timelineSec - firstT));
        }
      };
    }

    return {
      hasClock: false,
      isCustom: false,
      baseSec: null,
      baseTimeline: firstT,
      startClock: '-',
      endClock: '-',
      getRowClock: function () { return ''; },
      getClockAtTimeline: function () { return ''; }
    };
  }

  function looksLikeClockString(val) {
    return /^\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?$/.test(String(val == null ? '' : val).trim());
  }

  function looksLikeDateString(val) {
    return normalizeDateInput(val) !== '';
  }

  function detectDelimiter(lines) {
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      var commas = (line.match(/,/g) || []).length;
      var semis = (line.match(/;/g) || []).length;
      if (semis > commas && semis >= 3) return ';';
      return ',';
    }
    return ',';
  }

  function mapHeaderColumns(rawRow) {
    var mapping = {};
    var matchedCount = 0;
    for (var colIdx = 0; colIdx < rawRow.length; colIdx++) {
      var norm = normalizeHeader(rawRow[colIdx]);
      if (!norm) continue;
      for (var c = 0; c < ALL_KNOWN_COLUMNS.length; c++) {
        var canonical = ALL_KNOWN_COLUMNS[c];
        if (mapping[canonical] !== undefined) continue;
        if (HEADER_ALIASES[canonical].indexOf(norm) !== -1) {
          mapping[canonical] = colIdx;
          matchedCount++;
          break;
        }
      }
    }
    return { mapping: mapping, matchedCount: matchedCount };
  }

  function countNumericCells(rawRow, startIdx, endIdx, preferCommaDecimal) {
    var hits = 0;
    for (var i = startIdx; i < Math.min(endIdx, rawRow.length); i++) {
      if (Number.isFinite(parseFlexibleNumber(rawRow[i], preferCommaDecimal))) {
        hits++;
      }
    }
    return hits;
  }

  function detectHeaderlessOrder(rawRow, preferCommaDecimal) {
    if (!rawRow || rawRow.length < 6) return null;
    if (looksLikeDateString(rawRow[0]) && looksLikeClockString(rawRow[1])) {
      if (countNumericCells(rawRow, 2, 8, preferCommaDecimal) >= 5) {
        return CANONICAL_13_COLUMNS;
      }
    }
    if (looksLikeClockString(rawRow[0])) {
      if (countNumericCells(rawRow, 1, 7, preferCommaDecimal) >= 5) {
        return CANONICAL_COLUMNS;
      }
    }
    if (countNumericCells(rawRow, 0, 6, preferCommaDecimal) >= 5) {
      return rawRow.length >= 11 ? LEGACY_11_COLUMNS : LEGACY_10_COLUMNS;
    }
    return null;
  }

  function parseMMIRank(val) {
    var s = String(val == null ? '' : val).trim().toUpperCase();
    if (!s || s === '-' || s === '0') return 0;
    if (ROMAN_MMI[s] !== undefined) return ROMAN_MMI[s];
    var matchRoman = s.match(/\b(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)\b/);
    if (matchRoman && ROMAN_MMI[matchRoman[1]] !== undefined) {
      return ROMAN_MMI[matchRoman[1]];
    }
    var num = parseInt(s, 10);
    return Number.isFinite(num) && num >= 1 && num <= 12 ? num : 0;
  }

  function parseStatusRank(statusText) {
    var s = String(statusText || '').toLowerCase();
    if (!s || s === '-') return 0;
    if (/sangat\s*kuat|merusak|ekstrem|parah|bahaya|besar/.test(s)) return 5;
    if (/kuat|tinggi|waspada/.test(s)) return 4;
    if (/sedang|menengah|moderat/.test(s)) return 3;
    if (/ringan|lemah|kecil/.test(s)) return 2;
    if (/aman|normal|tenang|tidak\s*terasa|mikro/.test(s)) return 1;
    return 1;
  }

  function computeStats(rows) {
    if (!rows || rows.length === 0) {
      return {
        rowCount: 0,
        minTime: 0,
        maxTime: 0,
        timelineMax: 0,
        peakG: 0,
        peakGTime: 0,
        peakAmplitudeG: 0,
        peakAmplitudeGTime: 0,
        peakAmplitudeClock: '',
        maxSR: 0,
        maxSRTime: 0,
        maxSRClock: '',
        maxDuration: 0,
        highestMMI: '-',
        highestMMIRank: 0,
        highestStatus: '-',
        highestStatusRank: 0,
        hasClock: false,
        startClock: '-',
        endClock: '-',
        startClockSeconds: null,
        csvDate: ''
      };
    }

    var minTime = rows[0].Timeline_Detik;
    var maxTime = rows[0].Timeline_Detik;
    var peakG = -Infinity;
    var peakGTime = rows[0].Timeline_Detik;
    var peakAmplitudeG = -Infinity;
    var peakAmplitudeGTime = rows[0].Timeline_Detik;
    var peakAmplitudeClock = '';
    var maxSR = -Infinity;
    var maxSRTime = rows[0].Timeline_Detik;
    var maxSRClock = '';
    var maxDuration = 0;

    var bestMMIRank = -1;
    var bestStatusRank = -1;
    var bestRowAmp = -Infinity;
    var highestMMI = '-';
    var highestStatus = '-';

    var startClock = '';
    var endClock = '';
    var csvDate = '';
    var clockCount = 0;
    var nonZeroClockCount = 0;

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.Timeline_Detik < minTime) minTime = r.Timeline_Detik;
      if (r.Timeline_Detik > maxTime) maxTime = r.Timeline_Detik;

      if (r.Jam) {
        clockCount++;
        if (r.Jam !== '00:00:00' && r.Jam !== '0:00:00') {
          nonZeroClockCount++;
        }
        if (!startClock) startClock = r.Jam;
        endClock = r.Jam;
      }
      if (!csvDate && r.Tanggal) {
        csvDate = r.Tanggal;
      }

      if (r.Total_Getaran_g > peakG) {
        peakG = r.Total_Getaran_g;
        peakGTime = r.Timeline_Detik;
      }
      if (r.Amplitudo_g > peakAmplitudeG) {
        peakAmplitudeG = r.Amplitudo_g;
        peakAmplitudeGTime = r.Timeline_Detik;
        peakAmplitudeClock = r.Jam || '';
      }
      if (r.Magnitudo_SR > maxSR) {
        maxSR = r.Magnitudo_SR;
        maxSRTime = r.Timeline_Detik;
        maxSRClock = r.Jam || '';
      }
      if (r.Durasi_Gempa_s > maxDuration) {
        maxDuration = r.Durasi_Gempa_s;
      }

      var mmiRank = parseMMIRank(r.Skala_MMI);
      var statusRank = parseStatusRank(r.Status_Gempa);
      var isBetter =
        mmiRank > bestMMIRank ||
        (mmiRank === bestMMIRank && statusRank > bestStatusRank) ||
        (mmiRank === bestMMIRank && statusRank === bestStatusRank && r.Amplitudo_g > bestRowAmp);

      if (isBetter) {
        bestMMIRank = mmiRank;
        bestStatusRank = statusRank;
        bestRowAmp = r.Amplitudo_g;
        highestMMI = r.Skala_MMI || '-';
        highestStatus = r.Status_Gempa || '-';
      }
    }

    if (clockCount > 1 && nonZeroClockCount === 0 && (maxTime - minTime) >= 1) {
      startClock = '';
      endClock = '';
      peakAmplitudeClock = '';
      maxSRClock = '';
      for (var k = 0; k < rows.length; k++) {
        rows[k].Jam = '';
      }
    }

    var startClockSeconds = startClock ? parseClockToSeconds(startClock) : null;

    return {
      rowCount: rows.length,
      minTime: minTime,
      maxTime: maxTime,
      timelineMax: maxTime,
      peakG: Number.isFinite(peakG) ? peakG : 0,
      peakGTime: peakGTime,
      peakAmplitudeG: Number.isFinite(peakAmplitudeG) ? peakAmplitudeG : 0,
      peakAmplitudeGTime: peakAmplitudeGTime,
      peakAmplitudeClock: peakAmplitudeClock,
      maxSR: Number.isFinite(maxSR) ? maxSR : 0,
      maxSRTime: maxSRTime,
      maxSRClock: maxSRClock,
      maxDuration: maxDuration,
      highestMMI: highestMMI,
      highestMMIRank: Math.max(0, bestMMIRank),
      highestStatus: highestStatus,
      highestStatusRank: Math.max(0, bestStatusRank),
      hasClock: Boolean(startClock),
      startClock: startClock || '-',
      endClock: endClock || '-',
      startClockSeconds: startClockSeconds,
      csvDate: csvDate
    };
  }

  function buildRow(rawRow, colMap, preferCommaDecimal, fallbackIndex) {
    function getCell(colName) {
      var idx = colMap[colName];
      return idx !== undefined && idx < rawRow.length ? rawRow[idx] : undefined;
    }

    var rawJam = getCell('Jam');
    var jamStr = rawJam != null ? String(rawJam).trim() : '';

    var rawTanggal = getCell('Tanggal');
    var tanggalStr = normalizeDateInput(rawTanggal);

    var gx = parseFlexibleNumber(getCell('Getaran_X'), preferCommaDecimal);
    var gy = parseFlexibleNumber(getCell('Getaran_Y'), preferCommaDecimal);
    var gz = parseFlexibleNumber(getCell('Getaran_Z'), preferCommaDecimal);

    var waktuMs = parseFlexibleNumber(getCell('Waktu_ms'), preferCommaDecimal);
    var waktuDetik = parseFlexibleNumber(getCell('Waktu_Detik'), preferCommaDecimal);

    if (!Number.isFinite(waktuDetik) && Number.isFinite(waktuMs)) {
      waktuDetik = waktuMs / 1000;
    }
    if (!Number.isFinite(waktuMs) && Number.isFinite(waktuDetik)) {
      waktuMs = Math.round(waktuDetik * 1000);
    }

    var totalG = parseFlexibleNumber(getCell('Total_Getaran_g'), preferCommaDecimal);
    if (!Number.isFinite(totalG) && Number.isFinite(gx) && Number.isFinite(gy) && Number.isFinite(gz)) {
      totalG = Math.sqrt(gx * gx + gy * gy + gz * gz);
    }

    var ampG = parseFlexibleNumber(getCell('Amplitudo_g'), preferCommaDecimal);
    if (!Number.isFinite(ampG)) {
      ampG = totalG;
    }

    var durasi = parseFlexibleNumber(getCell('Durasi_Gempa_s'), preferCommaDecimal);
    var magnitudo = parseFlexibleNumber(getCell('Magnitudo_SR'), preferCommaDecimal);

    // Require at least time + one seismic measurement to count as valid data row
    var hasTime = Number.isFinite(waktuDetik);
    var hasAccel = Number.isFinite(totalG) || Number.isFinite(ampG) || Number.isFinite(gx) || Number.isFinite(magnitudo);
    if (!hasTime || !hasAccel) {
      return null;
    }

    var rawMMI = getCell('Skala_MMI');
    var rawStatus = getCell('Status_Gempa');
    var mmi = rawMMI != null && String(rawMMI).trim() ? String(rawMMI).trim() : '-';
    var status = rawStatus != null && String(rawStatus).trim() ? String(rawStatus).trim() : '-';

    var wDetik = Number(waktuDetik.toFixed(4));
    return {
      Tanggal: tanggalStr,
      Jam: jamStr,
      Waktu_Detik: wDetik,
      Timeline_Detik: wDetik,
      Waktu_ms: Number.isFinite(waktuMs) ? Math.round(waktuMs) : fallbackIndex * 200,
      Getaran_X: Number.isFinite(gx) ? gx : 0,
      Getaran_Y: Number.isFinite(gy) ? gy : 0,
      Getaran_Z: Number.isFinite(gz) ? gz : 0,
      Total_Getaran_g: Number.isFinite(totalG) ? totalG : 0,
      Amplitudo_g: Number.isFinite(ampG) ? ampG : 0,
      Durasi_Gempa_s: Number.isFinite(durasi) ? durasi : 0,
      Magnitudo_SR: Number.isFinite(magnitudo) ? magnitudo : 0,
      Skala_MMI: mmi,
      Status_Gempa: status
    };
  }

  function buildMonotonicTimeline(rows) {
    if (!rows.length) return;
    var offset = 0;
    var prevRaw = rows[0].Waktu_Detik;
    var prevStep = 0;
    rows[0].Timeline_Detik = prevRaw;

    for (var i = 1; i < rows.length; i++) {
      var curr = rows[i].Waktu_Detik;
      if (curr < prevRaw - 0.05) {
        // Arduino millis/Waktu_Detik restarted mid-file; continue monotonic timeline
        offset += prevRaw + (prevStep > 0 ? prevStep : 1);
      } else if (curr > prevRaw) {
        prevStep = curr - prevRaw;
      }
      rows[i].Timeline_Detik = Number((offset + curr).toFixed(4));
      prevRaw = curr;
    }
  }

  function parseCSVText(text, fileName, papaInstance) {
    var papa = papaInstance || root.Papa;
    if (!papa || typeof papa.parse !== 'function') {
      return {
        ok: false,
        error: 'Library PapaParse tidak tersedia.',
        fileName: fileName || 'data.csv',
        rows: [],
        stats: computeStats([])
      };
    }

    var cleaned = String(text || '').replace(/^\uFEFF/, '');
    if (!cleaned.trim()) {
      return {
        ok: false,
        error: 'File "' + (fileName || 'CSV') + '" kosong.',
        fileName: fileName || 'data.csv',
        rows: [],
        stats: computeStats([])
      };
    }

    var sampleLines = cleaned.split(/\r?\n/).slice(0, 10);
    var delimiter = detectDelimiter(sampleLines);
    var preferCommaDecimal = delimiter === ';';

    var parsed = papa.parse(cleaned, {
      delimiter: delimiter,
      header: false,
      skipEmptyLines: 'greedy'
    });

    var rawRows = (parsed && parsed.data) || [];
    if (rawRows.length === 0) {
      return {
        ok: false,
        error: 'File "' + (fileName || 'CSV') + '" tidak memiliki baris data.',
        fileName: fileName || 'data.csv',
        rows: [],
        stats: computeStats([])
      };
    }

    var firstRow = rawRows[0];
    var headerCheck = mapHeaderColumns(firstRow);
    var colMap = {};
    var startIndex = 0;
    var formatNote = 'Header standar';

    if (headerCheck.matchedCount >= 3) {
      colMap = headerCheck.mapping;
      startIndex = 1;
      var exactMatches = 0;
      for (var i = 0; i < firstRow.length; i++) {
        if (ALL_KNOWN_COLUMNS.indexOf(String(firstRow[i]).trim()) !== -1) exactMatches++;
      }
      formatNote = exactMatches >= 10 ? 'Header standar 12 kolom' : 'Header fallback / alias';
    } else {
      var headerlessOrder = detectHeaderlessOrder(firstRow, preferCommaDecimal);
      if (headerlessOrder) {
        for (var c = 0; c < headerlessOrder.length; c++) {
          colMap[headerlessOrder[c]] = c;
        }
        startIndex = 0;
        formatNote = 'Tanpa header (pemetaan ' + headerlessOrder.length + ' kolom berurutan)';
      } else {
        return {
          ok: false,
          error: 'Format header CSV pada "' + (fileName || 'CSV') + '" tidak dikenali. Pastikan berisi kolom MPU6050 atau data numerik berurutan.',
          fileName: fileName || 'data.csv',
          rows: [],
          stats: computeStats([])
        };
      }
    }

    var rows = [];
    for (var r = startIndex; r < rawRows.length; r++) {
      var built = buildRow(rawRows[r], colMap, preferCommaDecimal, r - startIndex);
      if (built) rows.push(built);
    }

    if (rows.length === 0) {
      return {
        ok: false,
        error: 'Tidak ada baris numerik valid yang ditemukan pada "' + (fileName || 'CSV') + '".',
        fileName: fileName || 'data.csv',
        rows: [],
        stats: computeStats([])
      };
    }

    buildMonotonicTimeline(rows);

    return {
      ok: true,
      error: null,
      fileName: fileName || 'data.csv',
      formatNote: formatNote,
      rows: rows,
      stats: computeStats(rows)
    };
  }

  function classifySeismic(g) {
    if (g >= 0.45) return { mmi: 'VI', status: 'Gempa Kuat' };
    if (g >= 0.25) return { mmi: 'V', status: 'Gempa Sedang' };
    if (g >= 0.12) return { mmi: 'IV', status: 'Getaran Sedang' };
    if (g >= 0.05) return { mmi: 'III', status: 'Getaran Ringan' };
    if (g >= 0.02) return { mmi: 'II', status: 'Getaran Lemah' };
    return { mmi: 'I', status: 'Normal' };
  }

  function buildSampleCSV(cfg) {
    var lines = [CANONICAL_COLUMNS.join(',')];
    var step = 0.2;
    var totalSeconds = 30;
    var count = Math.round(totalSeconds / step);
    var activeDuration = 0;
    var baseClockSec = parseClockToSeconds(cfg.startClock || '08:00:00') || 0;

    for (var i = 0; i <= count; i++) {
      var t = Number((i * step).toFixed(1));
      var ms = Math.round(t * 1000);
      var jamStr = formatSecondsAsClock(baseClockSec + t);
      var dt = t - cfg.peakAt;
      var envelope = Math.exp(-(dt * dt) / cfg.width);
      var secondaryEnv = Math.exp(-Math.pow(t - cfg.aftershockAt, 2) / (cfg.width * 0.6)) * 0.45;
      var amp = cfg.peakAmp * Math.max(envelope, secondaryEnv) + 0.004;

      var x = Number((amp * Math.sin(t * cfg.freqX) * 0.72 + 0.003 * Math.cos(t * 1.7)).toFixed(4));
      var y = Number((amp * Math.cos(t * cfg.freqY) * 0.65 - 0.002 * Math.sin(t * 2.1)).toFixed(4));
      var z = Number((amp * Math.sin(t * cfg.freqZ + 0.8) * 0.48 + 0.002).toFixed(4));
      var totalG = Number(Math.sqrt(x * x + y * y + z * z).toFixed(4));

      if (totalG >= 0.03) {
        activeDuration = Number((activeDuration + step).toFixed(1));
      }

      var ampG = Number((Math.max(totalG, Math.abs(x), Math.abs(y), Math.abs(z)) * 1.12).toFixed(4));
      var sr = totalG >= 0.02
        ? Number(Math.max(1.2, cfg.baseSR + 1.9 * Math.log10(totalG * 35 + 1)).toFixed(2))
        : Number((1.1 + totalG * 10).toFixed(2));
      var cls = classifySeismic(ampG);

      lines.push([
        jamStr,
        t.toFixed(1),
        ms,
        x.toFixed(4),
        y.toFixed(4),
        z.toFixed(4),
        totalG.toFixed(4),
        ampG.toFixed(4),
        activeDuration.toFixed(1),
        sr.toFixed(2),
        cls.mmi,
        cls.status
      ].join(','));
    }

    return lines.join('\n');
  }

  function generateSampleCSVs() {
    return [
      {
        fileName: 'Simulasi_Gempa_Ringan.csv',
        csvText: buildSampleCSV({
          startClock: '08:15:00',
          peakAt: 11.0,
          aftershockAt: 20.5,
          width: 7.5,
          peakAmp: 0.145,
          baseSR: 2.1,
          freqX: 4.8,
          freqY: 6.1,
          freqZ: 5.4
        })
      },
      {
        fileName: 'Simulasi_Gempa_Kuat.csv',
        csvText: buildSampleCSV({
          startClock: '14:30:00',
          peakAt: 13.4,
          aftershockAt: 22.8,
          width: 11.0,
          peakAmp: 0.58,
          baseSR: 3.3,
          freqX: 7.2,
          freqY: 8.6,
          freqZ: 6.5
        })
      }
    ];
  }

  function getTimeUnitMeta(unit) {
    if (unit === 'm') {
      return {
        unit: 'm',
        divisor: 60,
        axisLabel: 'Waktu (menit)',
        shortUnit: 'mnt',
        label: 'Menit'
      };
    }
    if (unit === 'h') {
      return {
        unit: 'h',
        divisor: 3600,
        axisLabel: 'Waktu (jam)',
        shortUnit: 'jam',
        label: 'Jam'
      };
    }
    if (unit === 'clock') {
      return {
        unit: 'clock',
        divisor: 1,
        axisLabel: 'Waktu (HH:MM:SS)',
        shortUnit: 'dtk',
        label: 'Pukul (HH:MM:SS)'
      };
    }
    return {
      unit: 's',
      divisor: 1,
      axisLabel: 'Waktu (detik)',
      shortUnit: 'dtk',
      label: 'Detik'
    };
  }

  function formatTimeValue(seconds, unit, maxSeconds) {
    if (!Number.isFinite(seconds)) return '-';
    var meta = getTimeUnitMeta(unit);
    var val = seconds / meta.divisor;
    var span = Number.isFinite(maxSeconds) ? maxSeconds : Math.abs(seconds);
    var decimals = 2;
    if (meta.unit === 'm') {
      decimals = span < 600 ? 3 : 2;
    } else if (meta.unit === 'h') {
      decimals = span < 3600 ? 4 : 2;
    } else if (span < 10) {
      decimals = 2;
    } else {
      decimals = 1;
    }
    return val.toFixed(decimals);
  }

  var api = {
    CANONICAL_COLUMNS: CANONICAL_COLUMNS,
    parseCSVText: parseCSVText,
    computeStats: computeStats,
    generateSampleCSVs: generateSampleCSVs,
    getTimeUnitMeta: getTimeUnitMeta,
    formatTimeValue: formatTimeValue,
    parseClockToSeconds: parseClockToSeconds,
    formatSecondsAsClock: formatSecondsAsClock,
    normalizeDateInput: normalizeDateInput,
    formatDisplayDateID: formatDisplayDateID,
    normalizeTimeInput: normalizeTimeInput,
    resolveFileClockInfo: resolveFileClockInfo
  };

  root.TectoGuardParser = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
