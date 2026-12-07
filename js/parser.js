(function (root) {
  'use strict';

  var CANONICAL_COLUMNS = [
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
    Waktu_Detik: [
      'waktudetik', 'detikke', 'detik', 'waktu', 'time', 'times', 'timesec',
      'elapsed', 'elapseds', 'timestamp', 't'
    ],
    Waktu_ms: [
      'waktums', 'ms', 'millis', 'millisecond', 'milliseconds', 'timems', 'waktu_ms'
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
      for (var c = 0; c < CANONICAL_COLUMNS.length; c++) {
        var canonical = CANONICAL_COLUMNS[c];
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

  function looksLikeHeaderlessDataRow(rawRow, preferCommaDecimal) {
    if (!rawRow || rawRow.length < 6) return false;
    var numericHits = 0;
    for (var i = 0; i < Math.min(6, rawRow.length); i++) {
      if (Number.isFinite(parseFlexibleNumber(rawRow[i], preferCommaDecimal))) {
        numericHits++;
      }
    }
    return numericHits >= 5;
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
        peakG: 0,
        peakGTime: 0,
        peakAmplitudeG: 0,
        peakAmplitudeGTime: 0,
        maxSR: 0,
        maxSRTime: 0,
        maxDuration: 0,
        highestMMI: '-',
        highestMMIRank: 0,
        highestStatus: '-',
        highestStatusRank: 0
      };
    }

    var minTime = rows[0].Waktu_Detik;
    var maxTime = rows[0].Waktu_Detik;
    var peakG = -Infinity;
    var peakGTime = rows[0].Waktu_Detik;
    var peakAmplitudeG = -Infinity;
    var peakAmplitudeGTime = rows[0].Waktu_Detik;
    var maxSR = -Infinity;
    var maxSRTime = rows[0].Waktu_Detik;
    var maxDuration = 0;

    var bestMMIRank = -1;
    var bestStatusRank = -1;
    var bestRowAmp = -Infinity;
    var highestMMI = '-';
    var highestStatus = '-';

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.Waktu_Detik < minTime) minTime = r.Waktu_Detik;
      if (r.Waktu_Detik > maxTime) maxTime = r.Waktu_Detik;

      if (r.Total_Getaran_g > peakG) {
        peakG = r.Total_Getaran_g;
        peakGTime = r.Waktu_Detik;
      }
      if (r.Amplitudo_g > peakAmplitudeG) {
        peakAmplitudeG = r.Amplitudo_g;
        peakAmplitudeGTime = r.Waktu_Detik;
      }
      if (r.Magnitudo_SR > maxSR) {
        maxSR = r.Magnitudo_SR;
        maxSRTime = r.Waktu_Detik;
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

    return {
      rowCount: rows.length,
      minTime: minTime,
      maxTime: maxTime,
      peakG: Number.isFinite(peakG) ? peakG : 0,
      peakGTime: peakGTime,
      peakAmplitudeG: Number.isFinite(peakAmplitudeG) ? peakAmplitudeG : 0,
      peakAmplitudeGTime: peakAmplitudeGTime,
      maxSR: Number.isFinite(maxSR) ? maxSR : 0,
      maxSRTime: maxSRTime,
      maxDuration: maxDuration,
      highestMMI: highestMMI,
      highestMMIRank: Math.max(0, bestMMIRank),
      highestStatus: highestStatus,
      highestStatusRank: Math.max(0, bestStatusRank)
    };
  }

  function buildRow(rawRow, colMap, preferCommaDecimal, fallbackIndex) {
    function getCell(colName) {
      var idx = colMap[colName];
      return idx !== undefined && idx < rawRow.length ? rawRow[idx] : undefined;
    }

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

    return {
      Waktu_Detik: Number(waktuDetik.toFixed(4)),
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
        if (CANONICAL_COLUMNS.indexOf(String(firstRow[i]).trim()) !== -1) exactMatches++;
      }
      formatNote = exactMatches >= 9 ? 'Header standar 11 kolom' : 'Header fallback / alias';
    } else if (looksLikeHeaderlessDataRow(firstRow, preferCommaDecimal)) {
      var headerlessOrder = firstRow.length >= 11 ? CANONICAL_COLUMNS : LEGACY_10_COLUMNS;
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

    rows.sort(function (a, b) {
      return a.Waktu_Detik - b.Waktu_Detik;
    });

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

    for (var i = 0; i <= count; i++) {
      var t = Number((i * step).toFixed(1));
      var ms = Math.round(t * 1000);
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
    formatTimeValue: formatTimeValue
  };

  root.TectoGuardParser = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
