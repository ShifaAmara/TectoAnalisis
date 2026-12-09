(function () {
  'use strict';

  var MAX_FILES = 6;
  var FILE_PALETTE = [
    '#0F4C81',
    '#C2410C',
    '#047857',
    '#7C3AED',
    '#B91C1C',
    '#A16207'
  ];

  var state = {
    files: [],
    mode: 'single',
    activeFileId: null,
    visibleIds: {},
    chartType: 'combo',
    vibrationStyle: 'line',
    vibrationSeries: 'both',
    timeUnit: 's',
    nextId: 1
  };

  var chartController = null;
  var dom = {};

  function cacheDom() {
    dom.fileInput = document.getElementById('csv-file-input');
    dom.alertBanner = document.getElementById('alert-banner');
    dom.alertText = document.getElementById('alert-text');
    dom.btnCloseAlert = document.getElementById('btn-close-alert');
    dom.loadingBar = document.getElementById('loading-bar');
    dom.loadingText = document.getElementById('loading-text');

    dom.emptyState = document.getElementById('empty-state');
    dom.emptyDropzone = document.getElementById('empty-dropzone');
    dom.btnBrowseEmpty = document.getElementById('btn-browse-empty');
    dom.btnLoadSampleEmpty = document.getElementById('btn-load-sample-empty');
    dom.btnLoadSampleTop = document.getElementById('btn-load-sample-top');

    dom.btnModeSingle = document.getElementById('btn-mode-single');
    dom.btnModeCompare = document.getElementById('btn-mode-compare');

    dom.workspace = document.getElementById('workspace');
    dom.fileCount = document.getElementById('file-count');
    dom.compactDropzone = document.getElementById('compact-dropzone');
    dom.btnAddFiles = document.getElementById('btn-add-files');
    dom.btnClearAll = document.getElementById('btn-clear-all');
    dom.fileChipList = document.getElementById('file-chip-list');
    dom.recordingDateInput = document.getElementById('recording-date-input');
    dom.metaStartTimeField = document.getElementById('meta-start-time-field');
    dom.recordingStartTimeInput = document.getElementById('recording-start-time-input');
    dom.metaClockWrap = document.getElementById('meta-clock-wrap');
    dom.metaEndClock = document.getElementById('meta-end-clock');
    dom.metaClockRange = document.getElementById('meta-clock-range');

    dom.singleSummarySection = document.getElementById('single-summary-section');
    dom.singleRecordInfo = document.getElementById('single-record-info');
    dom.kpiPeakG = document.getElementById('kpi-peak-g');
    dom.kpiPeakGSub = document.getElementById('kpi-peak-g-sub');
    dom.kpiMaxSR = document.getElementById('kpi-max-sr');
    dom.kpiMaxSRSub = document.getElementById('kpi-max-sr-sub');
    dom.kpiMaxDur = document.getElementById('kpi-max-dur');
    dom.kpiMaxDurSub = document.getElementById('kpi-max-dur-sub');
    dom.kpiStatus = document.getElementById('kpi-status');
    dom.kpiStatusSub = document.getElementById('kpi-status-sub');

    dom.compareControlsSection = document.getElementById('compare-controls-section');
    dom.compareHint = document.getElementById('compare-hint');
    dom.compareCheckboxList = document.getElementById('compare-checkbox-list');

    dom.chartTabs = document.querySelectorAll('.chart-tab');
    dom.vibrationSeriesGroup = document.getElementById('vibration-series-group');
    dom.seriesButtons = document.querySelectorAll('#vibration-series-group .style-btn');
    dom.vibrationStyleGroup = document.getElementById('vibration-style-group');
    dom.styleButtons = document.querySelectorAll('#vibration-style-group .style-btn');
    dom.timeUnitButtons = document.querySelectorAll('#time-unit-group .style-btn');

    dom.btnZoomIn = document.getElementById('btn-zoom-in');
    dom.btnZoomOut = document.getElementById('btn-zoom-out');
    dom.btnZoomReset = document.getElementById('btn-zoom-reset');
    dom.btnDownloadPng = document.getElementById('btn-download-png');
    dom.btnDownloadPdf = document.getElementById('btn-download-pdf');

    dom.chartEmptyOverlay = document.getElementById('chart-empty-overlay');
    dom.chartCanvas = document.getElementById('chart-canvas');

    dom.compareTableSection = document.getElementById('compare-table-section');
    dom.compareDurHeader = document.getElementById('compare-dur-header');
    dom.compareTableBody = document.getElementById('compare-table-body');
  }

  function showAlert(message, isInfo) {
    dom.alertText.textContent = message;
    dom.alertBanner.classList.toggle('is-info', Boolean(isInfo));
    dom.alertBanner.hidden = false;
  }

  function hideAlert() {
    dom.alertBanner.hidden = true;
    dom.alertText.textContent = '';
  }

  function setLoading(active, message) {
    dom.loadingText.textContent = message || 'Memproses data...';
    dom.loadingBar.hidden = !active;
  }

  function pickAvailableColor() {
    var used = {};
    for (var i = 0; i < state.files.length; i++) {
      used[state.files[i].color] = true;
    }
    for (var c = 0; c < FILE_PALETTE.length; c++) {
      if (!used[FILE_PALETTE[c]]) return FILE_PALETTE[c];
    }
    return FILE_PALETTE[state.files.length % FILE_PALETTE.length];
  }

  function statusClassName(rank) {
    if (rank >= 4) return 'danger';
    if (rank >= 3) return 'warn';
    return 'safe';
  }

  function getActiveFile() {
    for (var i = 0; i < state.files.length; i++) {
      if (state.files[i].id === state.activeFileId) return state.files[i];
    }
    return state.files[0] || null;
  }

  function getVisibleCompareFiles() {
    return state.files.filter(function (f) {
      return Boolean(state.visibleIds[f.id]);
    });
  }

  function addParsedFile(parsed) {
    if (state.files.length >= MAX_FILES) {
      return { added: false, reason: 'Maksimal ' + MAX_FILES + ' file CSV sudah tercapai.' };
    }

    var id = 'file-' + state.nextId++;
    var entry = {
      id: id,
      fileName: parsed.fileName,
      formatNote: parsed.formatNote,
      recordingDate: parsed.stats.csvDate || '',
      customStartTime: '',
      rows: parsed.rows,
      stats: parsed.stats,
      color: pickAvailableColor()
    };

    state.files.push(entry);
    state.visibleIds[id] = true;
    if (!state.activeFileId) {
      state.activeFileId = id;
    }
    return { added: true, entry: entry };
  }

  function readFileAsText(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('Gagal membaca file "' + file.name + '".')); };
      reader.readAsText(file);
    });
  }

  function handleIncomingFiles(fileList) {
    var incoming = Array.prototype.slice.call(fileList || []);
    if (!incoming.length) return;

    hideAlert();
    var remainingSlots = MAX_FILES - state.files.length;
    if (remainingSlots <= 0) {
      showAlert('Slot penuh: maksimal ' + MAX_FILES + ' file CSV. Hapus salah satu file terlebih dahulu.');
      return;
    }

    var skippedCount = 0;
    if (incoming.length > remainingSlots) {
      skippedCount = incoming.length - remainingSlots;
      incoming = incoming.slice(0, remainingSlots);
    }

    setLoading(true, 'Membaca ' + incoming.length + ' file CSV...');

    Promise.all(incoming.map(function (file) {
      return readFileAsText(file).then(function (text) {
        return window.TectoGuardParser.parseCSVText(text, file.name, window.Papa);
      });
    }))
      .then(function (results) {
        var errors = [];
        var lastAddedId = null;

        for (var i = 0; i < results.length; i++) {
          var res = results[i];
          if (!res.ok) {
            errors.push(res.error);
          } else {
            var added = addParsedFile(res);
            if (added.added) {
              lastAddedId = added.entry.id;
            }
          }
        }

        if (lastAddedId && state.mode === 'single') {
          state.activeFileId = lastAddedId;
        }

        renderAll();

        if (errors.length > 0) {
          showAlert(errors.join(' '));
        } else if (skippedCount > 0) {
          showAlert('Sebagian file (' + skippedCount + ' file) tidak dimuat karena batas maksimal 6 file CSV.', true);
        }
      })
      .catch(function (err) {
        showAlert(err && err.message ? err.message : 'Terjadi kesalahan saat memproses file CSV.');
      })
      .finally(function () {
        setLoading(false);
        dom.fileInput.value = '';
      });
  }

  function loadSampleData() {
    hideAlert();
    setLoading(true, 'Memuat data simulasi gempa...');

    try {
      var samples = window.TectoGuardParser.generateSampleCSVs();
      state.files = [];
      state.visibleIds = {};
      state.activeFileId = null;

      for (var i = 0; i < samples.length; i++) {
        var parsed = window.TectoGuardParser.parseCSVText(
          samples[i].csvText,
          samples[i].fileName,
          window.Papa
        );
        if (parsed.ok) {
          addParsedFile(parsed);
        }
      }

      if (state.files.length > 0) {
        state.activeFileId = state.files[0].id;
      }

      renderAll();
    } catch (err) {
      showAlert('Gagal memuat sample data: ' + (err.message || 'kesalahan tidak diketahui'));
    } finally {
      setLoading(false);
    }
  }

  function removeFile(fileId) {
    var nextFiles = [];
    for (var i = 0; i < state.files.length; i++) {
      if (state.files[i].id !== fileId) {
        nextFiles.push(state.files[i]);
      }
    }
    state.files = nextFiles;
    delete state.visibleIds[fileId];

    if (state.activeFileId === fileId) {
      state.activeFileId = state.files.length > 0 ? state.files[0].id : null;
    }

    hideAlert();
    renderAll();
  }

  function clearAllFiles() {
    state.files = [];
    state.visibleIds = {};
    state.activeFileId = null;
    hideAlert();
    renderAll();
  }

  function setMode(mode) {
    state.mode = mode === 'compare' ? 'compare' : 'single';
    dom.btnModeSingle.classList.toggle('is-active', state.mode === 'single');
    dom.btnModeSingle.setAttribute('aria-pressed', String(state.mode === 'single'));
    dom.btnModeCompare.classList.toggle('is-active', state.mode === 'compare');
    dom.btnModeCompare.setAttribute('aria-pressed', String(state.mode === 'compare'));
    renderAll();
  }

  function setChartType(chartType) {
    state.chartType = chartType;
    for (var i = 0; i < dom.chartTabs.length; i++) {
      var tab = dom.chartTabs[i];
      var isMatch = tab.getAttribute('data-chart') === chartType;
      tab.classList.toggle('is-active', isMatch);
      tab.setAttribute('aria-selected', String(isMatch));
    }
    var isVibration = chartType === 'vibration';
    dom.vibrationSeriesGroup.hidden = !isVibration;
    dom.vibrationStyleGroup.hidden = !isVibration;
    renderChartOnly();
  }

  function setVibrationSeries(seriesMode) {
    state.vibrationSeries = seriesMode;
    for (var i = 0; i < dom.seriesButtons.length; i++) {
      var btn = dom.seriesButtons[i];
      var isMatch = btn.getAttribute('data-series') === seriesMode;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    }
    renderChartOnly();
  }

  function setVibrationStyle(style) {
    state.vibrationStyle = style;
    for (var i = 0; i < dom.styleButtons.length; i++) {
      var btn = dom.styleButtons[i];
      var isMatch = btn.getAttribute('data-style') === style;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    }
    renderChartOnly();
  }

  function setTimeUnit(unit) {
    state.timeUnit = (unit === 'm' || unit === 'h' || unit === 'clock') ? unit : 's';
    for (var i = 0; i < dom.timeUnitButtons.length; i++) {
      var btn = dom.timeUnitButtons[i];
      var isMatch = btn.getAttribute('data-unit') === state.timeUnit;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    }
    renderAll();
  }

  function formatClockRange(clockInfo) {
    if (!clockInfo || !clockInfo.hasClock) return '-';
    return clockInfo.startClock + ' - ' + clockInfo.endClock;
  }

  function getStartTimeInputValue(file) {
    if (!file) return '';
    var parser = window.TectoGuardParser;
    if (file.customStartTime) return parser.normalizeTimeInput(file.customStartTime);
    if (file.stats && file.stats.hasClock) return parser.normalizeTimeInput(file.stats.startClock);
    return '';
  }

  function renderMetadataBar() {
    var active = getActiveFile();
    if (!active) return;

    var clockInfo = window.TectoGuardParser.resolveFileClockInfo(active);

    if (dom.recordingDateInput) {
      dom.recordingDateInput.value = active.recordingDate || '';
    }
    var showSingleClock = state.mode === 'single' || state.files.length === 1;
    if (dom.metaStartTimeField) {
      dom.metaStartTimeField.hidden = !showSingleClock;
    }
    if (dom.metaClockWrap) {
      dom.metaClockWrap.hidden = !showSingleClock;
    }
    if (showSingleClock) {
      if (dom.recordingStartTimeInput) {
        dom.recordingStartTimeInput.value = getStartTimeInputValue(active);
      }
      if (dom.metaEndClock) {
        dom.metaEndClock.textContent = clockInfo.endClock || '-';
      }
      if (dom.metaClockRange) {
        dom.metaClockRange.textContent = formatClockRange(clockInfo);
      }
    }
  }

  function renderFileRail() {
    dom.fileCount.textContent = String(state.files.length);
    var isFull = state.files.length >= MAX_FILES;
    dom.btnAddFiles.disabled = isFull;
    dom.compactDropzone.classList.toggle('is-full', isFull);

    dom.fileChipList.innerHTML = '';

    for (var i = 0; i < state.files.length; i++) {
      var f = state.files[i];
      var isActive = state.mode === 'single' && f.id === state.activeFileId;

      var chip = document.createElement('div');
      chip.className = 'file-chip' + (isActive ? ' is-active' : '');

      var selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'file-chip-select';
      selectBtn.setAttribute('role', 'tab');
      selectBtn.setAttribute('aria-selected', String(isActive));
      selectBtn.title = f.fileName + ' (' + f.stats.rowCount + ' baris, ' + f.formatNote + ')';

      var swatch = document.createElement('span');
      swatch.className = 'color-swatch';
      swatch.style.backgroundColor = f.color;
      swatch.setAttribute('aria-hidden', 'true');

      var nameSpan = document.createElement('span');
      nameSpan.className = 'file-chip-name';
      nameSpan.textContent = f.fileName;

      selectBtn.appendChild(swatch);
      selectBtn.appendChild(nameSpan);

      (function (fileId) {
        selectBtn.addEventListener('click', function () {
          state.activeFileId = fileId;
          if (state.mode !== 'single') {
            setMode('single');
          } else {
            renderAll();
          }
        });
      })(f.id);

      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'file-chip-remove';
      removeBtn.setAttribute('aria-label', 'Hapus file ' + f.fileName);
      removeBtn.textContent = '×';

      (function (fileId) {
        removeBtn.addEventListener('click', function () {
          removeFile(fileId);
        });
      })(f.id);

      chip.appendChild(selectBtn);
      chip.appendChild(removeBtn);
      dom.fileChipList.appendChild(chip);
    }
  }

  function renderSingleSummary() {
    var active = getActiveFile();
    if (!active) return;

    var st = active.stats;
    var parser = window.TectoGuardParser;
    var meta = parser.getTimeUnitMeta(state.timeUnit);
    var span = st.maxTime;
    var clockInfo = parser.resolveFileClockInfo(active);

    if (dom.singleRecordInfo) {
      var dateText = active.recordingDate ? parser.formatDisplayDateID(active.recordingDate) : 'Belum diisi';
      var clockText = clockInfo.hasClock
        ? ('Pukul ' + clockInfo.startClock + ' sampai ' + clockInfo.endClock)
        : 'Isi Mulai Pukul di atas';
      dom.singleRecordInfo.innerHTML = '';
      var fileSpan = document.createElement('span');
      fileSpan.innerHTML = 'Data Aktif: ';
      var fileStrong = document.createElement('strong');
      fileStrong.textContent = active.fileName;
      fileSpan.appendChild(fileStrong);

      var timeSpan = document.createElement('span');
      timeSpan.className = 'mono';
      timeSpan.textContent = 'Tanggal: ' + dateText + ' | Jam: ' + clockText;

      dom.singleRecordInfo.appendChild(fileSpan);
      dom.singleRecordInfo.appendChild(timeSpan);
    }

    var ampClock = clockInfo.getClockAtTimeline(st.peakAmplitudeGTime);
    var srClock = clockInfo.getClockAtTimeline(st.maxSRTime);

    dom.kpiPeakG.textContent = st.peakAmplitudeG.toFixed(4) + ' g';
    dom.kpiPeakGSub.textContent =
      'Terjadi pada ' + parser.formatTimeValue(st.peakAmplitudeGTime, state.timeUnit, span) + ' ' + meta.shortUnit +
      (ampClock ? ' (pukul ' + ampClock + ')' : '');

    dom.kpiMaxSR.textContent = st.maxSR.toFixed(2) + ' SR';
    dom.kpiMaxSRSub.textContent =
      'Terjadi pada ' + parser.formatTimeValue(st.maxSRTime, state.timeUnit, span) + ' ' + meta.shortUnit +
      (srClock ? ' (pukul ' + srClock + ')' : '');

    dom.kpiMaxDur.textContent = parser.formatTimeValue(st.maxDuration, state.timeUnit, span) + ' ' + meta.shortUnit;
    dom.kpiMaxDurSub.textContent =
      st.rowCount + ' baris sampel (' +
      parser.formatTimeValue(st.minTime, state.timeUnit, span) + ' - ' +
      parser.formatTimeValue(st.maxTime, state.timeUnit, span) + ' ' + meta.shortUnit + ')';

    dom.kpiStatus.textContent = 'MMI ' + st.highestMMI;
    dom.kpiStatus.className = 'kpi-value status-' + statusClassName(st.highestStatusRank);
    dom.kpiStatusSub.textContent = st.highestStatus;
  }

  function renderCompareControls() {
    dom.compareHint.hidden = state.files.length >= 2;
    dom.compareCheckboxList.innerHTML = '';

    for (var i = 0; i < state.files.length; i++) {
      var f = state.files[i];
      var label = document.createElement('label');
      label.className = 'checkbox-label';

      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Boolean(state.visibleIds[f.id]);

      (function (fileId) {
        cb.addEventListener('change', function (e) {
          state.visibleIds[fileId] = e.target.checked;
          renderCompareTable();
          renderChartOnly();
        });
      })(f.id);

      var swatch = document.createElement('span');
      swatch.className = 'color-swatch';
      swatch.style.backgroundColor = f.color;
      swatch.setAttribute('aria-hidden', 'true');

      var text = document.createElement('span');
      text.textContent = f.fileName;

      label.appendChild(cb);
      label.appendChild(swatch);
      label.appendChild(text);
      dom.compareCheckboxList.appendChild(label);
    }
  }

  function renderCompareTable() {
    dom.compareTableBody.innerHTML = '';
    if (state.files.length === 0) return;

    var parser = window.TectoGuardParser;
    var meta = parser.getTimeUnitMeta(state.timeUnit);
    if (dom.compareDurHeader) {
      dom.compareDurHeader.textContent = 'Durasi Terlama (' + meta.shortUnit + ')';
    }

    var maxPeak = -Infinity;
    var maxSR = -Infinity;
    var maxDur = -Infinity;
    var globalMaxTime = 0;

    for (var i = 0; i < state.files.length; i++) {
      var st = state.files[i].stats;
      if (st.peakAmplitudeG > maxPeak) maxPeak = st.peakAmplitudeG;
      if (st.maxSR > maxSR) maxSR = st.maxSR;
      if (st.maxDuration > maxDur) maxDur = st.maxDuration;
      if (st.maxTime > globalMaxTime) globalMaxTime = st.maxTime;
    }

    for (var r = 0; r < state.files.length; r++) {
      var f = state.files[r];
      var s = f.stats;
      var tr = document.createElement('tr');
      if (!state.visibleIds[f.id]) {
        tr.className = 'is-hidden-row';
      }

      var tdFile = document.createElement('td');
      var fileWrap = document.createElement('span');
      fileWrap.className = 'table-file-cell';
      var dot = document.createElement('span');
      dot.className = 'color-swatch';
      dot.style.backgroundColor = f.color;
      dot.setAttribute('aria-hidden', 'true');
      var fname = document.createElement('span');
      fname.textContent = f.fileName;
      fileWrap.appendChild(dot);
      fileWrap.appendChild(fname);
      tdFile.appendChild(fileWrap);

      var tdDate = document.createElement('td');
      var dateInput = document.createElement('input');
      dateInput.type = 'date';
      dateInput.className = 'table-date-input';
      dateInput.value = f.recordingDate || '';
      dateInput.setAttribute('aria-label', 'Tanggal untuk ' + f.fileName);
      (function (fileObj) {
        dateInput.addEventListener('change', function (e) {
          fileObj.recordingDate = parser.normalizeDateInput(e.target.value);
          if (fileObj.id === state.activeFileId && dom.recordingDateInput) {
            dom.recordingDateInput.value = fileObj.recordingDate;
          }
          renderChartOnly();
        });
      })(f);
      tdDate.appendChild(dateInput);

      var tdStartTime = document.createElement('td');
      var timeInput = document.createElement('input');
      timeInput.type = 'time';
      timeInput.step = '1';
      timeInput.className = 'table-date-input';
      timeInput.value = getStartTimeInputValue(f);
      timeInput.setAttribute('aria-label', 'Mulai pukul untuk ' + f.fileName);
      tdStartTime.appendChild(timeInput);

      var tdClock = document.createElement('td');
      tdClock.className = 'mono';
      var clockInfo = parser.resolveFileClockInfo(f);
      tdClock.textContent = formatClockRange(clockInfo);

      (function (fileObj, rangeCell) {
        timeInput.addEventListener('change', function (e) {
          fileObj.customStartTime = parser.normalizeTimeInput(e.target.value);
          rangeCell.textContent = formatClockRange(parser.resolveFileClockInfo(fileObj));
          if (fileObj.id === state.activeFileId) {
            renderMetadataBar();
          }
          renderChartOnly();
        });
      })(f, tdClock);

      var tdPeak = document.createElement('td');
      tdPeak.className = 'num-col mono' + (s.peakAmplitudeG === maxPeak && state.files.length > 1 ? ' is-top-metric' : '');
      tdPeak.textContent = s.peakAmplitudeG.toFixed(4);

      var tdSR = document.createElement('td');
      tdSR.className = 'num-col mono' + (s.maxSR === maxSR && state.files.length > 1 ? ' is-top-metric' : '');
      tdSR.textContent = s.maxSR.toFixed(2);

      var tdDur = document.createElement('td');
      tdDur.className = 'num-col mono' + (s.maxDuration === maxDur && state.files.length > 1 ? ' is-top-metric' : '');
      tdDur.textContent = parser.formatTimeValue(s.maxDuration, state.timeUnit, globalMaxTime);

      var tdMMI = document.createElement('td');
      tdMMI.className = 'center-col mono';
      tdMMI.textContent = s.highestMMI;

      var tdStatus = document.createElement('td');
      tdStatus.className = 'status-text-' + statusClassName(s.highestStatusRank);
      tdStatus.textContent = s.highestStatus;

      var tdRows = document.createElement('td');
      tdRows.className = 'num-col mono';
      tdRows.textContent = String(s.rowCount);

      tr.appendChild(tdFile);
      tr.appendChild(tdDate);
      tr.appendChild(tdStartTime);
      tr.appendChild(tdClock);
      tr.appendChild(tdPeak);
      tr.appendChild(tdSR);
      tr.appendChild(tdDur);
      tr.appendChild(tdMMI);
      tr.appendChild(tdStatus);
      tr.appendChild(tdRows);
      dom.compareTableBody.appendChild(tr);
    }
  }

  function renderChartOnly() {
    if (!chartController) return;
    var active = getActiveFile();
    var compareFiles = getVisibleCompareFiles();
    var hasChartData = state.mode === 'single' ? Boolean(active) : compareFiles.length > 0;

    dom.chartEmptyOverlay.hidden = hasChartData;
    dom.chartCanvas.hidden = !hasChartData;
    dom.btnDownloadPng.disabled = !hasChartData;
    dom.btnDownloadPdf.disabled = !hasChartData;
    dom.btnZoomIn.disabled = !hasChartData;
    dom.btnZoomOut.disabled = !hasChartData;
    dom.btnZoomReset.disabled = !hasChartData;

    if (!hasChartData) {
      chartController.clear();
      return;
    }

    chartController.render({
      mode: state.mode,
      chartType: state.chartType,
      vibrationStyle: state.vibrationStyle,
      vibrationSeries: state.vibrationSeries,
      timeUnit: state.timeUnit,
      activeFile: active,
      compareFiles: compareFiles
    });
    chartController.resize();
  }

  function renderAll() {
    var hasFiles = state.files.length > 0;
    dom.emptyState.hidden = hasFiles;
    dom.workspace.hidden = !hasFiles;

    if (!hasFiles) {
      if (chartController) chartController.clear();
      return;
    }

    var isSingle = state.mode === 'single';
    dom.singleSummarySection.hidden = !isSingle;
    dom.compareControlsSection.hidden = isSingle;
    dom.compareTableSection.hidden = isSingle;

    renderFileRail();
    renderMetadataBar();
    if (isSingle) {
      renderSingleSummary();
    } else {
      renderCompareControls();
      renderCompareTable();
    }
    renderChartOnly();
  }

  function bindDropzone(el) {
    if (!el) return;
    el.addEventListener('dragover', function (e) {
      e.preventDefault();
      el.classList.add('is-dragover');
    });
    el.addEventListener('dragleave', function (e) {
      if (!el.contains(e.relatedTarget)) {
        el.classList.remove('is-dragover');
      }
    });
    el.addEventListener('drop', function (e) {
      e.preventDefault();
      el.classList.remove('is-dragover');
      if (e.dataTransfer && e.dataTransfer.files) {
        handleIncomingFiles(e.dataTransfer.files);
      }
    });
  }

  function bindEvents() {
    dom.fileInput.addEventListener('change', function (e) {
      handleIncomingFiles(e.target.files);
    });

    dom.btnBrowseEmpty.addEventListener('click', function () {
      dom.fileInput.click();
    });

    dom.btnAddFiles.addEventListener('click', function () {
      if (state.files.length < MAX_FILES) {
        dom.fileInput.click();
      }
    });

    dom.btnLoadSampleEmpty.addEventListener('click', loadSampleData);
    dom.btnLoadSampleTop.addEventListener('click', loadSampleData);
    dom.btnClearAll.addEventListener('click', clearAllFiles);
    dom.btnCloseAlert.addEventListener('click', hideAlert);

    dom.btnModeSingle.addEventListener('click', function () { setMode('single'); });
    dom.btnModeCompare.addEventListener('click', function () { setMode('compare'); });

    for (var i = 0; i < dom.chartTabs.length; i++) {
      (function (tab) {
        tab.addEventListener('click', function () {
          setChartType(tab.getAttribute('data-chart'));
        });
      })(dom.chartTabs[i]);
    }

    for (var sr = 0; sr < dom.seriesButtons.length; sr++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          setVibrationSeries(btn.getAttribute('data-series'));
        });
      })(dom.seriesButtons[sr]);
    }

    for (var s = 0; s < dom.styleButtons.length; s++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          setVibrationStyle(btn.getAttribute('data-style'));
        });
      })(dom.styleButtons[s]);
    }

    for (var u = 0; u < dom.timeUnitButtons.length; u++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          setTimeUnit(btn.getAttribute('data-unit'));
        });
      })(dom.timeUnitButtons[u]);
    }

    if (dom.recordingDateInput) {
      dom.recordingDateInput.addEventListener('change', function (e) {
        var newDate = window.TectoGuardParser.normalizeDateInput(e.target.value);
        if (state.mode === 'compare') {
          for (var i = 0; i < state.files.length; i++) {
            state.files[i].recordingDate = newDate;
          }
          renderCompareTable();
        } else {
          var active = getActiveFile();
          if (active) {
            active.recordingDate = newDate;
            renderSingleSummary();
          }
        }
        renderChartOnly();
      });
    }

    if (dom.recordingStartTimeInput) {
      dom.recordingStartTimeInput.addEventListener('change', function (e) {
        var newTime = window.TectoGuardParser.normalizeTimeInput(e.target.value);
        var active = getActiveFile();
        if (active) {
          active.customStartTime = newTime;
          renderMetadataBar();
          if (state.mode === 'single') {
            renderSingleSummary();
          } else {
            renderCompareTable();
          }
          renderChartOnly();
        }
      });
    }

    dom.btnZoomIn.addEventListener('click', function () {
      if (chartController) chartController.zoomIn();
    });
    dom.btnZoomOut.addEventListener('click', function () {
      if (chartController) chartController.zoomOut();
    });
    dom.btnZoomReset.addEventListener('click', function () {
      if (chartController) chartController.resetZoom();
    });

    dom.btnDownloadPng.addEventListener('click', function () {
      hideAlert();
      try {
        window.TectoGuardExport.downloadPNG(chartController, {
          mode: state.mode,
          chartType: state.chartType,
          activeFile: getActiveFile(),
          files: getVisibleCompareFiles()
        });
      } catch (err) {
        showAlert(err && err.message ? err.message : 'Gagal mengunduh gambar PNG.');
      }
    });

    dom.btnDownloadPdf.addEventListener('click', function () {
      hideAlert();
      dom.btnDownloadPdf.disabled = true;
      setLoading(true, 'Menyiapkan laporan PDF A4 Landscape...');

      window.TectoGuardExport.downloadPDF(chartController, {
        mode: state.mode,
        chartType: state.chartType,
        timeUnit: state.timeUnit,
        activeFile: getActiveFile(),
        allFiles: state.files
      })
        .catch(function (err) {
          showAlert(err && err.message ? err.message : 'Gagal membuat laporan PDF.');
        })
        .finally(function () {
          setLoading(false);
          renderChartOnly();
        });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !dom.alertBanner.hidden) {
        hideAlert();
      }
    });

    bindDropzone(dom.emptyDropzone);
    bindDropzone(dom.compactDropzone);
  }

  function init() {
    cacheDom();
    chartController = window.TectoGuardCharts.createChartController(dom.chartCanvas);
    bindEvents();
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
