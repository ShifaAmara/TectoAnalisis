(function (root) {
  'use strict';

  var CHART_LABELS = {
    combo: 'Gabungan (Amplitudo g & Magnitudo SR)',
    seismograph: 'Seismograf 3 Sumbu (X, Y, Z)',
    vibration: 'Grafik Amplitudo / Getaran (g)',
    magnitude: 'Grafik Magnitudo (SR)'
  };

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function buildTimestamp() {
    var d = new Date();
    return (
      d.getFullYear() +
      pad2(d.getMonth() + 1) +
      pad2(d.getDate()) +
      '_' +
      pad2(d.getHours()) +
      pad2(d.getMinutes()) +
      pad2(d.getSeconds())
    );
  }

  function formatDisplayDate() {
    var d = new Date();
    return (
      pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
    );
  }

  function sanitizeSlug(text) {
    return String(text || 'file')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'data';
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function triggerDataUrlDownload(dataUrl, fileName) {
    var link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function downloadPNG(chartApi, meta) {
    if (!chartApi) throw new Error('Grafik belum siap untuk diexport.');
    var dataUrl = chartApi.getHighResPNG();
    if (!dataUrl) throw new Error('Tidak ada grafik aktif untuk diunduh.');

    var modeTag = meta.mode === 'single'
      ? sanitizeSlug(meta.activeFile ? meta.activeFile.fileName : 'tunggal')
      : 'bandingkan_' + (meta.files ? meta.files.length : 0) + 'file';
    var fileName = 'TectoGuard_' + modeTag + '_' + sanitizeSlug(meta.chartType) + '_' + buildTimestamp() + '.png';
    triggerDataUrlDownload(dataUrl, fileName);
    return fileName;
  }

  function formatTime(seconds, unit, maxSeconds) {
    if (root.TectoGuardParser && typeof root.TectoGuardParser.formatTimeValue === 'function') {
      return root.TectoGuardParser.formatTimeValue(seconds, unit, maxSeconds);
    }
    return Number(seconds).toFixed(1);
  }

  function getUnitMeta(unit) {
    if (root.TectoGuardParser && typeof root.TectoGuardParser.getTimeUnitMeta === 'function') {
      return root.TectoGuardParser.getTimeUnitMeta(unit);
    }
    return { unit: 's', divisor: 1, axisLabel: 'Waktu (detik)', shortUnit: 'dtk', label: 'Detik' };
  }

  function formatDisplayDateID(isoDate) {
    if (root.TectoGuardParser && typeof root.TectoGuardParser.formatDisplayDateID === 'function') {
      return root.TectoGuardParser.formatDisplayDateID(isoDate);
    }
    return isoDate || '';
  }

  function resolveClockInfo(file) {
    if (root.TectoGuardParser && typeof root.TectoGuardParser.resolveFileClockInfo === 'function') {
      return root.TectoGuardParser.resolveFileClockInfo(file);
    }
    return {
      hasClock: false,
      startClock: '-',
      endClock: '-',
      getClockAtTimeline: function () { return ''; }
    };
  }

  function formatDateText(file) {
    return file.recordingDate ? (formatDisplayDateID(file.recordingDate) || '-') : '-';
  }

  function formatClockRange(file) {
    var clockInfo = resolveClockInfo(file);
    if (clockInfo.hasClock) {
      return clockInfo.startClock + ' - ' + clockInfo.endClock;
    }
    return '-';
  }

  function buildSingleSummaryHtml(file, unit) {
    var st = file.stats;
    var meta = getUnitMeta(unit);
    var span = st.maxTime;
    var clockInfo = resolveClockInfo(file);
    var ampClock = clockInfo.getClockAtTimeline(st.peakAmplitudeGTime);
    var srClock = clockInfo.getClockAtTimeline(st.maxSRTime);
    var ampSub = 'Terjadi pada ' + formatTime(st.peakAmplitudeGTime, unit, span) + ' ' + meta.shortUnit +
      (ampClock ? ' (pukul ' + ampClock + ')' : '');
    var srSub = 'Terjadi pada ' + formatTime(st.maxSRTime, unit, span) + ' ' + meta.shortUnit +
      (srClock ? ' (pukul ' + srClock + ')' : '');
    var items = [
      { label: 'Amplitudo Puncak', value: st.peakAmplitudeG.toFixed(4) + ' g', sub: ampSub },
      { label: 'Magnitudo Maksimal', value: st.maxSR.toFixed(2) + ' SR', sub: srSub },
      { label: 'Durasi Gempa Terlama', value: formatTime(st.maxDuration, unit, span) + ' ' + meta.shortUnit, sub: 'Total sampel: ' + st.rowCount + ' baris' },
      { label: 'Status Tertinggi', value: 'MMI ' + st.highestMMI, sub: st.highestStatus }
    ];

    var html = '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:12px;">';
    for (var i = 0; i < items.length; i++) {
      html +=
        '<div style="border:1px solid #111111;padding:8px 10px;background:#FFFFFF;">' +
        '<div style="font-size:10px;text-transform:uppercase;letter-spacing:0.04em;color:#333333;font-weight:600;">' + escapeHtml(items[i].label) + '</div>' +
        '<div style="font-size:17px;font-weight:700;color:#111111;margin-top:3px;font-family:monospace;">' + escapeHtml(items[i].value) + '</div>' +
        '<div style="font-size:10px;color:#444444;margin-top:2px;">' + escapeHtml(items[i].sub) + '</div>' +
        '</div>';
    }
    html += '</div>';
    return html;
  }

  function buildCompareTableHtml(files, unit) {
    var meta = getUnitMeta(unit);
    var globalMaxTime = 0;
    for (var k = 0; k < files.length; k++) {
      if (files[k].stats.maxTime > globalMaxTime) globalMaxTime = files[k].stats.maxTime;
    }
    var rowsHtml = '';
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var st = f.stats;
      rowsHtml +=
        '<tr>' +
        '<td style="border-bottom:1px solid #D1D5DB;padding:5px 8px;text-align:left;color:#111111;font-weight:600;">' + escapeHtml(f.fileName) + '</td>' +
        '<td style="border-bottom:1px solid #D1D5DB;padding:5px 8px;text-align:left;font-family:monospace;color:#111111;">' + escapeHtml(formatDateText(f)) + '</td>' +
        '<td style="border-bottom:1px solid #D1D5DB;padding:5px 8px;text-align:left;font-family:monospace;color:#111111;">' + escapeHtml(formatClockRange(f)) + '</td>' +
        '<td style="border-bottom:1px solid #D1D5DB;padding:5px 8px;text-align:right;font-family:monospace;color:#111111;">' + st.peakAmplitudeG.toFixed(4) + '</td>' +
        '<td style="border-bottom:1px solid #D1D5DB;padding:5px 8px;text-align:right;font-family:monospace;color:#111111;">' + st.maxSR.toFixed(2) + '</td>' +
        '<td style="border-bottom:1px solid #D1D5DB;padding:5px 8px;text-align:right;font-family:monospace;color:#111111;">' + formatTime(st.maxDuration, unit, globalMaxTime) + '</td>' +
        '<td style="border-bottom:1px solid #D1D5DB;padding:5px 8px;text-align:center;font-weight:600;color:#111111;">' + escapeHtml(st.highestMMI) + '</td>' +
        '<td style="border-bottom:1px solid #D1D5DB;padding:5px 8px;text-align:left;color:#111111;">' + escapeHtml(st.highestStatus) + '</td>' +
        '</tr>';
    }

    return (
      '<div style="margin-top:12px;">' +
      '<div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#111111;margin-bottom:5px;">Tabel Ringkasan Perbandingan</div>' +
      '<table style="width:100%;border-collapse:collapse;border-top:2px solid #111111;border-bottom:2px solid #111111;font-size:11px;background:#FFFFFF;">' +
      '<thead>' +
      '<tr style="border-bottom:1.5px solid #111111;background:#F9FAFB;">' +
      '<th style="padding:6px 8px;text-align:left;font-weight:700;color:#111111;">Nama File CSV</th>' +
      '<th style="padding:6px 8px;text-align:left;font-weight:700;color:#111111;">Tanggal</th>' +
      '<th style="padding:6px 8px;text-align:left;font-weight:700;color:#111111;">Jam (Mulai - Selesai)</th>' +
      '<th style="padding:6px 8px;text-align:right;font-weight:700;color:#111111;">Amplitudo Puncak (g)</th>' +
      '<th style="padding:6px 8px;text-align:right;font-weight:700;color:#111111;">Magnitudo Max (SR)</th>' +
      '<th style="padding:6px 8px;text-align:right;font-weight:700;color:#111111;">Durasi Terlama (' + escapeHtml(meta.shortUnit) + ')</th>' +
      '<th style="padding:6px 8px;text-align:center;font-weight:700;color:#111111;">Skala MMI</th>' +
      '<th style="padding:6px 8px;text-align:left;font-weight:700;color:#111111;">Status Tertinggi</th>' +
      '</tr>' +
      '</thead>' +
      '<tbody>' + rowsHtml + '</tbody>' +
      '</table>' +
      '</div>'
    );
  }

  function waitForImage(imgEl) {
    return new Promise(function (resolve) {
      if (imgEl.complete) return resolve();
      imgEl.onload = function () { resolve(); };
      imgEl.onerror = function () { resolve(); };
    });
  }

  function downloadPDF(chartApi, payload) {
    if (!root.html2canvas || !root.jspdf || !root.jspdf.jsPDF) {
      return Promise.reject(new Error('Library jsPDF atau html2canvas tidak tersedia.'));
    }
    if (!chartApi) {
      return Promise.reject(new Error('Grafik belum siap untuk diexport.'));
    }

    var chartDataUrl = chartApi.getHighResPNG();
    if (!chartDataUrl) {
      return Promise.reject(new Error('Tidak ada grafik aktif untuk diexport ke PDF.'));
    }

    var modeLabel = payload.mode === 'single' ? 'Mode Tunggal' : 'Mode Bandingkan';
    var chartLabel = CHART_LABELS[payload.chartType] || payload.chartType;
    var analyzedFiles = payload.mode === 'single'
      ? (payload.activeFile ? [payload.activeFile] : [])
      : (payload.allFiles || []);
    var fileListText = analyzedFiles.map(function (f) { return f.fileName; }).join(', ');

    var sheet = document.createElement('div');
    sheet.setAttribute('aria-hidden', 'true');
    sheet.style.cssText = [
      'position:fixed',
      'left:-10000px',
      'top:0',
      'width:1080px',
      'padding:24px 28px',
      'background:#FFFFFF',
      'color:#111111',
      'font-family:"Segoe UI",system-ui,-apple-system,sans-serif',
      'box-sizing:border-box'
    ].join(';');

    var chartHeightPx = payload.mode === 'compare' && analyzedFiles.length > 3 ? 340 : 390;

    var unit = payload.timeUnit || 's';
    var unitMeta = getUnitMeta(unit);
    var singleDateText = payload.mode === 'single' && payload.activeFile && payload.activeFile.recordingDate
      ? formatDisplayDateID(payload.activeFile.recordingDate)
      : '';
    var singleClockInfo = payload.mode === 'single' && payload.activeFile
      ? resolveClockInfo(payload.activeFile)
      : null;
    var singleClockText = singleClockInfo && singleClockInfo.hasClock
      ? (singleClockInfo.startClock + ' s.d. ' + singleClockInfo.endClock)
      : '';

    sheet.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111111;padding-bottom:10px;margin-bottom:12px;">' +
        '<div>' +
          '<div style="font-size:20px;font-weight:700;letter-spacing:-0.01em;color:#111111;">TectoGuard Analisa</div>' +
          '<div style="font-size:12px;color:#333333;margin-top:2px;">Laporan Analisis Rekaman Gempa Sensor Arduino MPU6050</div>' +
        '</div>' +
        '<div style="text-align:right;font-size:11px;color:#333333;">' +
          '<div><strong>Mode:</strong> ' + escapeHtml(modeLabel) + '</div>' +
          '<div><strong>Tanggal Cetak:</strong> ' + escapeHtml(formatDisplayDate()) + '</div>' +
        '</div>' +
      '</div>' +
      '<div style="font-size:11px;color:#111111;margin-bottom:10px;line-height:1.45;">' +
        '<div><strong>Jenis Grafik:</strong> ' + escapeHtml(chartLabel) + ' (Satuan Waktu: ' + escapeHtml(unitMeta.label) + ')</div>' +
        '<div><strong>File CSV Dianalisis:</strong> ' + escapeHtml(fileListText) + '</div>' +
        (singleDateText || singleClockText
          ? '<div>' +
              (singleDateText ? '<strong>Tanggal Rekaman:</strong> ' + escapeHtml(singleDateText) + ' ' : '') +
              (singleClockText ? '<strong>Jam Rekaman:</strong> ' + escapeHtml(singleClockText) : '') +
            '</div>'
          : '') +
      '</div>' +
      '<div style="border:1px solid #111111;padding:6px;background:#FFFFFF;">' +
        '<img id="tg-pdf-chart-img" src="' + chartDataUrl + '" alt="Grafik TectoGuard" style="display:block;width:100%;height:' + chartHeightPx + 'px;object-fit:contain;background:#FFFFFF;" />' +
      '</div>' +
      (payload.mode === 'single' && payload.activeFile
        ? buildSingleSummaryHtml(payload.activeFile, unit)
        : buildCompareTableHtml(analyzedFiles, unit));

    document.body.appendChild(sheet);

    var imgEl = sheet.querySelector('#tg-pdf-chart-img');

    return waitForImage(imgEl)
      .then(function () {
        return root.html2canvas(sheet, {
          scale: 2,
          backgroundColor: '#FFFFFF',
          logging: false,
          useCORS: true
        });
      })
      .then(function (canvas) {
        var imgData = canvas.toDataURL('image/jpeg', 0.94);
        var pdf = new root.jspdf.jsPDF({
          orientation: 'landscape',
          unit: 'mm',
          format: 'a4'
        });

        var pageW = pdf.internal.pageSize.getWidth();
        var pageH = pdf.internal.pageSize.getHeight();
        var margin = 10;
        var availW = pageW - margin * 2;
        var availH = pageH - margin * 2;

        var ratio = Math.min(availW / canvas.width, availH / canvas.height);
        var renderW = canvas.width * ratio;
        var renderH = canvas.height * ratio;
        var offsetX = (pageW - renderW) / 2;
        var offsetY = margin;

        pdf.addImage(imgData, 'JPEG', offsetX, offsetY, renderW, renderH);

        var fileName = 'TectoGuard_Laporan_' + (payload.mode === 'single' ? 'Tunggal' : 'Bandingkan') + '_' + buildTimestamp() + '.pdf';
        pdf.save(fileName);
        return fileName;
      })
      .finally(function () {
        if (sheet && sheet.parentNode) {
          sheet.parentNode.removeChild(sheet);
        }
      });
  }

  root.TectoGuardExport = {
    downloadPNG: downloadPNG,
    downloadPDF: downloadPDF
  };
})(typeof window !== 'undefined' ? window : globalThis);
