(function (root) {
  'use strict';

  var AXIS_COLORS = {
    x: '#0F4C81',
    y: '#047857',
    z: '#C2410C'
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatNumber(val, decimals) {
    if (!Number.isFinite(val)) return '-';
    return val.toFixed(decimals);
  }

  function hexToRgba(hex, alpha) {
    var clean = String(hex || '#0F4C81').replace('#', '');
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var num = parseInt(clean, 16);
    var r = (num >> 16) & 255;
    var g = (num >> 8) & 255;
    var b = num & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function shortName(fileName) {
    var s = String(fileName || '');
    return s.length > 28 ? s.slice(0, 25) + '...' : s;
  }

  function getUnitMeta(unit) {
    if (root.TectoGuardParser && typeof root.TectoGuardParser.getTimeUnitMeta === 'function') {
      return root.TectoGuardParser.getTimeUnitMeta(unit);
    }
    return { unit: 's', divisor: 1, axisLabel: 'Waktu (detik)', shortUnit: 'dtk', label: 'Detik' };
  }

  function formatSecondsAsClock(totalSec) {
    if (root.TectoGuardParser && typeof root.TectoGuardParser.formatSecondsAsClock === 'function') {
      return root.TectoGuardParser.formatSecondsAsClock(totalSec);
    }
    return '-';
  }

  function formatDisplayDateID(isoDate) {
    if (root.TectoGuardParser && typeof root.TectoGuardParser.formatDisplayDateID === 'function') {
      return root.TectoGuardParser.formatDisplayDateID(isoDate);
    }
    return isoDate || '';
  }

  function formatAxisTick(value, unitMeta, clockCtx) {
    if (!Number.isFinite(value)) return '';
    if (unitMeta.unit === 'clock' && clockCtx) {
      return formatSecondsAsClock(clockCtx.baseSec + (value - clockCtx.baseTimeline));
    }
    var decimals = unitMeta.unit === 'h' ? 4 : (unitMeta.unit === 'm' ? 3 : 2);
    return String(Number(value.toFixed(decimals)));
  }

  function formatTooltipTime(convertedVal, unitMeta, clockCtx) {
    if (unitMeta.unit === 'clock' && clockCtx) {
      return formatSecondsAsClock(clockCtx.baseSec + (convertedVal - clockCtx.baseTimeline));
    }
    var decimals = unitMeta.unit === 'h' ? 4 : (unitMeta.unit === 'm' ? 3 : 2);
    var mainText = formatNumber(convertedVal, decimals) + ' ' + unitMeta.shortUnit;
    if (unitMeta.unit === 's') return mainText;
    var secVal = convertedVal * unitMeta.divisor;
    return mainText + ' (' + formatNumber(secVal, 1) + ' dtk)';
  }

  function createChartController(containerEl) {
    var chart = null;
    var resizeObserver = null;
    var currentZoom = { start: 0, end: 100 };

    function ensureInit() {
      if (!chart && containerEl && root.echarts) {
        chart = root.echarts.init(containerEl, null, { renderer: 'canvas' });
        chart.on('datazoom', function () {
          var opt = chart.getOption();
          if (opt && opt.dataZoom && opt.dataZoom.length > 0) {
            var dz = opt.dataZoom[0];
            if (typeof dz.start === 'number' && typeof dz.end === 'number') {
              currentZoom.start = dz.start;
              currentZoom.end = dz.end;
            }
          }
        });
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(function () {
            if (chart) chart.resize();
          });
          resizeObserver.observe(containerEl);
        }
      }
      return chart;
    }

    function baseOption() {
      return {
        backgroundColor: '#FFFFFF',
        animationDuration: 220,
        textStyle: {
          fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
          color: '#111827'
        },
        legend: {
          type: 'scroll',
          top: 6,
          left: 12,
          right: 12,
          itemWidth: 16,
          itemHeight: 8,
          textStyle: {
            color: '#374151',
            fontSize: 12
          }
        },
        toolbox: { show: false }
      };
    }

    function resolveClockInfo(file) {
      if (root.TectoGuardParser && typeof root.TectoGuardParser.resolveFileClockInfo === 'function') {
        return root.TectoGuardParser.resolveFileClockInfo(file);
      }
      return {
        hasClock: false,
        baseSec: null,
        baseTimeline: 0,
        startClock: '-',
        endClock: '-',
        getRowClock: function () { return ''; },
        getClockAtTimeline: function () { return ''; }
      };
    }

    function buildSingleTooltip(file, unitMeta, clockCtx) {
      var rows = file.rows;
      var dateLabel = formatDisplayDateID(file.recordingDate);
      var clockInfo = resolveClockInfo(file);
      return {
        trigger: 'axis',
        backgroundColor: '#FFFFFF',
        borderColor: '#D8DEE6',
        borderWidth: 1,
        textStyle: { color: '#111827', fontSize: 12 },
        axisPointer: { type: 'cross', lineStyle: { color: '#9CA3AF' } },
        formatter: function (params) {
          if (!params || !params.length) return '';
          var t = params[0].value[0];
          var idx = params[0].dataIndex;
          var row = rows && rows[idx];
          var rowClock = clockInfo.getRowClock(row);
          var headerParts = [];
          if (dateLabel) headerParts.push(escapeHtml(dateLabel));
          if (rowClock) {
            headerParts.push('Pukul ' + escapeHtml(rowClock));
          }
          var elapsedText = unitMeta.unit === 'clock' && row
            ? formatNumber(row.Timeline_Detik, 1) + ' dtk'
            : formatTooltipTime(t, unitMeta, clockCtx);

          var lines = [];
          if (headerParts.length) {
            lines.push('<div style="font-weight:600;margin-bottom:2px;">' + headerParts.join(' | ') + '</div>');
            lines.push('<div style="font-size:11px;color:#4B5563;margin-bottom:4px;">Waktu: ' + escapeHtml(elapsedText) + '</div>');
          } else {
            lines.push('<div style="font-weight:600;margin-bottom:4px;">Waktu: ' + escapeHtml(elapsedText) + '</div>');
          }

          for (var i = 0; i < params.length; i++) {
            var p = params[i];
            var v = Array.isArray(p.value) ? p.value[1] : p.value;
            var dec = p.seriesName.indexOf('SR') !== -1 ? 2 : 4;
            lines.push(
              '<div style="display:flex;justify-content:space-between;gap:14px;">' +
              '<span>' + p.marker + escapeHtml(p.seriesName) + '</span>' +
              '<strong style="font-family:monospace;">' + formatNumber(v, dec) + '</strong>' +
              '</div>'
            );
          }
          if (row) {
            lines.push(
              '<div style="margin-top:5px;padding-top:4px;border-top:1px solid #E5E7EB;color:#4B5563;">' +
              'MMI: <strong>' + escapeHtml(row.Skala_MMI) + '</strong> | Status: <strong>' + escapeHtml(row.Status_Gempa) + '</strong>' +
              '</div>'
            );
          }
          return lines.join('');
        }
      };
    }

    function buildCompareTooltip(files, unitMeta, clockCtx) {
      var fileClocks = files.map(function (f) {
        return {
          prefix: shortName(f.fileName),
          dateLabel: formatDisplayDateID(f.recordingDate),
          clockInfo: resolveClockInfo(f)
        };
      });
      return {
        trigger: 'axis',
        backgroundColor: '#FFFFFF',
        borderColor: '#D8DEE6',
        borderWidth: 1,
        textStyle: { color: '#111827', fontSize: 12 },
        axisPointer: { type: 'line', lineStyle: { color: '#9CA3AF' } },
        formatter: function (params) {
          if (!params || !params.length) return '';
          var t = params[0].value[0];
          var timelineSec = unitMeta.unit === 'clock' ? t : t * unitMeta.divisor;
          var lines = ['<div style="font-weight:600;margin-bottom:4px;">Waktu: ' + formatTooltipTime(t, unitMeta, clockCtx) + '</div>'];
          for (var i = 0; i < params.length; i++) {
            var p = params[i];
            var v = Array.isArray(p.value) ? p.value[1] : p.value;
            var dec = p.seriesName.indexOf('(SR)') !== -1 ? 2 : 4;
            lines.push(
              '<div style="display:flex;justify-content:space-between;gap:14px;">' +
              '<span>' + p.marker + escapeHtml(p.seriesName) + '</span>' +
              '<strong style="font-family:monospace;">' + formatNumber(v, dec) + '</strong>' +
              '</div>'
            );
          }
          var clockNotes = [];
          for (var c = 0; c < fileClocks.length; c++) {
            var fc = fileClocks[c];
            var clk = fc.clockInfo.getClockAtTimeline(timelineSec);
            if (clk) {
              clockNotes.push(escapeHtml(fc.prefix) + ': ' + (fc.dateLabel ? escapeHtml(fc.dateLabel) + ' ' : '') + 'Pukul ' + escapeHtml(clk));
            }
          }
          if (clockNotes.length) {
            lines.push('<div style="margin-top:5px;padding-top:4px;border-top:1px solid #E5E7EB;font-size:11px;color:#4B5563;">' + clockNotes.join('<br/>') + '</div>');
          }
          return lines.join('');
        }
      };
    }

    function buildDataZoom(xAxisIndices) {
      return [
        {
          type: 'inside',
          xAxisIndex: xAxisIndices,
          start: currentZoom.start,
          end: currentZoom.end,
          filterMode: 'none'
        },
        {
          type: 'slider',
          xAxisIndex: xAxisIndices,
          start: currentZoom.start,
          end: currentZoom.end,
          height: 22,
          bottom: 10,
          borderColor: '#D8DEE6',
          fillerColor: 'rgba(15, 76, 129, 0.12)',
          handleStyle: { color: '#0F4C81' },
          filterMode: 'none'
        }
      ];
    }

    function render(state) {
      var instance = ensureInit();
      if (!instance) return;

      var files = state.mode === 'single'
        ? (state.activeFile ? [state.activeFile] : [])
        : state.compareFiles;

      if (!files || files.length === 0) {
        instance.clear();
        return;
      }

      var opt = baseOption();
      var isSingle = state.mode === 'single';
      var chartType = state.chartType;
      var unitMeta = getUnitMeta(state.timeUnit || 's');
      var div = unitMeta.divisor;

      var clockCtx = null;
      if (unitMeta.unit === 'clock') {
        if (isSingle) {
          var singleClockInfo = resolveClockInfo(files[0]);
          clockCtx = {
            baseSec: singleClockInfo.baseSec != null ? singleClockInfo.baseSec : 0,
            baseTimeline: singleClockInfo.baseTimeline
          };
        } else {
          var firstInfo = resolveClockInfo(files[0]);
          var sharedClock = firstInfo.baseSec;
          var sameBase = sharedClock != null;
          for (var ci = 1; ci < files.length; ci++) {
            if (resolveClockInfo(files[ci]).baseSec !== sharedClock) {
              sameBase = false;
              break;
            }
          }
          clockCtx = {
            baseSec: sameBase ? sharedClock : 0,
            baseTimeline: sameBase ? firstInfo.baseTimeline : 0
          };
        }
      }

      function buildXAxis(extra) {
        var base = {
          type: 'value',
          name: (unitMeta.unit === 'clock' && !isSingle && clockCtx && clockCtx.baseSec === 0)
            ? 'Durasi (HH:MM:SS)'
            : unitMeta.axisLabel,
          nameLocation: 'middle',
          nameGap: 26,
          nameTextStyle: { color: '#4B5563', fontSize: 12 },
          axisLine: { lineStyle: { color: '#CBD5E1' } },
          axisLabel: {
            color: '#4B5563',
            fontSize: 11,
            formatter: function (val) { return formatAxisTick(val, unitMeta, clockCtx); }
          },
          splitLine: { lineStyle: { color: '#F1F5F9' } }
        };
        if (extra) {
          for (var k in extra) {
            if (Object.prototype.hasOwnProperty.call(extra, k)) base[k] = extra[k];
          }
        }
        return base;
      }

      if (chartType === 'combo') {
        opt.tooltip = isSingle ? buildSingleTooltip(files[0], unitMeta, clockCtx) : buildCompareTooltip(files, unitMeta, clockCtx);
        opt.grid = { top: 52, right: 64, bottom: 72, left: 64, containLabel: false };
        opt.xAxis = buildXAxis();
        opt.yAxis = [
          {
            type: 'value',
            name: 'Amplitudo (g)',
            nameTextStyle: { color: '#0F4C81', fontSize: 12, fontWeight: 600 },
            axisLine: { show: true, lineStyle: { color: '#0F4C81' } },
            axisLabel: { color: '#374151', fontSize: 11 },
            splitLine: { lineStyle: { color: '#F1F5F9' } }
          },
          {
            type: 'value',
            name: 'Magnitudo (SR)',
            nameTextStyle: { color: '#C2410C', fontSize: 12, fontWeight: 600 },
            axisLine: { show: true, lineStyle: { color: '#C2410C' } },
            axisLabel: { color: '#374151', fontSize: 11 },
            splitLine: { show: false }
          }
        ];
        opt.dataZoom = buildDataZoom([0]);
        opt.series = [];

        for (var i = 0; i < files.length; i++) {
          var f = files[i];
          var gColor = isSingle ? '#0F4C81' : f.color;
          var srColor = isSingle ? '#C2410C' : f.color;
          var labelPrefix = isSingle ? '' : shortName(f.fileName) + ' - ';

          opt.series.push({
            name: labelPrefix + 'Amplitudo (g)',
            type: 'line',
            yAxisIndex: 0,
            showSymbol: false,
            smooth: false,
            lineStyle: { width: 2, color: gColor },
            itemStyle: { color: gColor },
            data: f.rows.map(function (r) { return [r.Timeline_Detik / div, r.Amplitudo_g]; })
          });
          opt.series.push({
            name: labelPrefix + 'Magnitudo (SR)',
            type: 'line',
            yAxisIndex: 1,
            showSymbol: false,
            smooth: false,
            lineStyle: { width: 2, color: srColor, type: isSingle ? 'solid' : 'dashed' },
            itemStyle: { color: srColor },
            data: f.rows.map(function (r) { return [r.Timeline_Detik / div, r.Magnitudo_SR]; })
          });
        }
      } else if (chartType === 'seismograph') {
        if (isSingle) {
          var singleFile = files[0];
          opt.tooltip = buildSingleTooltip(singleFile, unitMeta, clockCtx);
          opt.grid = { top: 52, right: 24, bottom: 72, left: 64 };
          opt.xAxis = buildXAxis();
          opt.yAxis = {
            type: 'value',
            name: 'Percepatan (g)',
            nameTextStyle: { color: '#374151', fontSize: 12, fontWeight: 600 },
            axisLine: { show: true, lineStyle: { color: '#CBD5E1' } },
            axisLabel: { color: '#374151', fontSize: 11 },
            splitLine: { lineStyle: { color: '#F1F5F9' } }
          };
          opt.dataZoom = buildDataZoom([0]);
          opt.series = [
            {
              name: 'Getaran X',
              type: 'line',
              showSymbol: false,
              lineStyle: { width: 1.8, color: AXIS_COLORS.x },
              itemStyle: { color: AXIS_COLORS.x },
              data: singleFile.rows.map(function (r) { return [r.Timeline_Detik / div, r.Getaran_X]; })
            },
            {
              name: 'Getaran Y',
              type: 'line',
              showSymbol: false,
              lineStyle: { width: 1.8, color: AXIS_COLORS.y },
              itemStyle: { color: AXIS_COLORS.y },
              data: singleFile.rows.map(function (r) { return [r.Timeline_Detik / div, r.Getaran_Y]; })
            },
            {
              name: 'Getaran Z',
              type: 'line',
              showSymbol: false,
              lineStyle: { width: 1.8, color: AXIS_COLORS.z },
              itemStyle: { color: AXIS_COLORS.z },
              data: singleFile.rows.map(function (r) { return [r.Timeline_Detik / div, r.Getaran_Z]; })
            }
          ];
        } else {
          // Compare Mode: 3 stacked synchronized subplots (X, Y, Z)
          opt.tooltip = buildCompareTooltip(files, unitMeta, clockCtx);
          opt.axisPointer = { link: [{ xAxisIndex: 'all' }] };
          opt.grid = [
            { left: 64, right: 24, top: 48, height: '21%' },
            { left: 64, right: 24, top: '40%', height: '21%' },
            { left: 64, right: 24, top: '69%', height: '21%' }
          ];
          opt.xAxis = [
            { type: 'value', gridIndex: 0, axisLabel: { show: false }, axisLine: { lineStyle: { color: '#CBD5E1' } }, splitLine: { lineStyle: { color: '#F1F5F9' } } },
            { type: 'value', gridIndex: 1, axisLabel: { show: false }, axisLine: { lineStyle: { color: '#CBD5E1' } }, splitLine: { lineStyle: { color: '#F1F5F9' } } },
            buildXAxis({ gridIndex: 2, nameGap: 24 })
          ];
          opt.yAxis = [
            { type: 'value', gridIndex: 0, name: 'Sumbu X (g)', nameTextStyle: { color: '#374151', fontSize: 11 }, splitLine: { lineStyle: { color: '#F1F5F9' } } },
            { type: 'value', gridIndex: 1, name: 'Sumbu Y (g)', nameTextStyle: { color: '#374151', fontSize: 11 }, splitLine: { lineStyle: { color: '#F1F5F9' } } },
            { type: 'value', gridIndex: 2, name: 'Sumbu Z (g)', nameTextStyle: { color: '#374151', fontSize: 11 }, splitLine: { lineStyle: { color: '#F1F5F9' } } }
          ];
          opt.dataZoom = buildDataZoom([0, 1, 2]);
          opt.series = [];

          var axes = [
            { field: 'Getaran_X', label: 'X', idx: 0 },
            { field: 'Getaran_Y', label: 'Y', idx: 1 },
            { field: 'Getaran_Z', label: 'Z', idx: 2 }
          ];
          for (var a = 0; a < axes.length; a++) {
            var ax = axes[a];
            for (var fi = 0; fi < files.length; fi++) {
              var fileObj = files[fi];
              opt.series.push({
                name: shortName(fileObj.fileName) + ' (' + ax.label + ')',
                type: 'line',
                xAxisIndex: ax.idx,
                yAxisIndex: ax.idx,
                showSymbol: false,
                lineStyle: { width: 1.8, color: fileObj.color },
                itemStyle: { color: fileObj.color },
                data: fileObj.rows.map(function (r) { return [r.Timeline_Detik / div, r[ax.field]]; })
              });
            }
          }
        }
      } else if (chartType === 'vibration') {
        var style = state.vibrationStyle || 'line';
        var seriesMode = state.vibrationSeries || 'both';
        var yAxisTitle = seriesMode === 'amplitude'
          ? 'Amplitudo (g)'
          : (seriesMode === 'total' ? 'Total Getaran (g)' : 'Amplitudo / Getaran (g)');

        opt.tooltip = isSingle ? buildSingleTooltip(files[0], unitMeta, clockCtx) : buildCompareTooltip(files, unitMeta, clockCtx);
        opt.grid = { top: 52, right: 24, bottom: 72, left: 64 };
        opt.xAxis = buildXAxis();
        opt.yAxis = {
          type: 'value',
          name: yAxisTitle,
          nameTextStyle: { color: '#374151', fontSize: 12, fontWeight: 600 },
          axisLine: { show: true, lineStyle: { color: '#CBD5E1' } },
          axisLabel: { color: '#374151', fontSize: 11 },
          splitLine: { lineStyle: { color: '#F1F5F9' } }
        };
        opt.dataZoom = buildDataZoom([0]);
        opt.series = [];

        for (var vi = 0; vi < files.length; vi++) {
          var fileItem = files[vi];
          var fileLabel = isSingle ? '' : shortName(fileItem.fileName) + ' - ';

          if (seriesMode !== 'total') {
            var ampColor = isSingle ? '#0F4C81' : fileItem.color;
            var ampSeries = {
              name: fileLabel + 'Amplitudo (g)',
              type: style === 'bar' ? 'bar' : 'line',
              showSymbol: false,
              itemStyle: { color: ampColor },
              data: fileItem.rows.map(function (r) { return [r.Timeline_Detik / div, r.Amplitudo_g]; })
            };
            if (style === 'bar') {
              ampSeries.barMaxWidth = 14;
            } else {
              ampSeries.lineStyle = { width: 2, color: ampColor };
              if (style === 'area') {
                ampSeries.areaStyle = { color: hexToRgba(ampColor, isSingle ? 0.16 : 0.10) };
              }
            }
            opt.series.push(ampSeries);
          }

          if (seriesMode !== 'amplitude') {
            var totalColor = isSingle ? '#047857' : fileItem.color;
            var totalSeries = {
              name: fileLabel + 'Total Getaran (g)',
              type: style === 'bar' ? 'bar' : 'line',
              showSymbol: false,
              itemStyle: { color: totalColor },
              data: fileItem.rows.map(function (r) { return [r.Timeline_Detik / div, r.Total_Getaran_g]; })
            };
            if (style === 'bar') {
              totalSeries.barMaxWidth = 14;
            } else {
              totalSeries.lineStyle = {
                width: 2,
                color: totalColor,
                type: (!isSingle && seriesMode === 'both') ? 'dashed' : 'solid'
              };
              if (style === 'area') {
                totalSeries.areaStyle = { color: hexToRgba(totalColor, isSingle ? 0.14 : 0.08) };
              }
            }
            opt.series.push(totalSeries);
          }
        }
      } else if (chartType === 'magnitude') {
        opt.tooltip = isSingle ? buildSingleTooltip(files[0], unitMeta, clockCtx) : buildCompareTooltip(files, unitMeta, clockCtx);
        opt.grid = { top: 52, right: 24, bottom: 72, left: 64 };
        opt.xAxis = buildXAxis();
        opt.yAxis = {
          type: 'value',
          name: 'Magnitudo (SR)',
          nameTextStyle: { color: '#374151', fontSize: 12, fontWeight: 600 },
          axisLine: { show: true, lineStyle: { color: '#CBD5E1' } },
          axisLabel: { color: '#374151', fontSize: 11 },
          splitLine: { lineStyle: { color: '#F1F5F9' } }
        };
        opt.dataZoom = buildDataZoom([0]);
        opt.series = files.map(function (fileItem) {
          var seriesColor = isSingle ? '#C2410C' : fileItem.color;
          return {
            name: isSingle ? 'Magnitudo (SR)' : shortName(fileItem.fileName) + ' (SR)',
            type: 'line',
            showSymbol: false,
            lineStyle: { width: 2.2, color: seriesColor },
            itemStyle: { color: seriesColor },
            data: fileItem.rows.map(function (r) { return [r.Timeline_Detik / div, r.Magnitudo_SR]; })
          };
        });
      }

      instance.setOption(opt, true);
    }

    function applyZoom(start, end) {
      var instance = ensureInit();
      if (!instance) return;
      currentZoom.start = Math.max(0, Math.min(98, start));
      currentZoom.end = Math.max(currentZoom.start + 2, Math.min(100, end));
      instance.dispatchAction({
        type: 'dataZoom',
        start: currentZoom.start,
        end: currentZoom.end
      });
    }

    function zoomIn() {
      var span = currentZoom.end - currentZoom.start;
      if (span <= 6) return;
      var delta = span * 0.2;
      applyZoom(currentZoom.start + delta / 2, currentZoom.end - delta / 2);
    }

    function zoomOut() {
      var span = currentZoom.end - currentZoom.start;
      if (span >= 100) return;
      var delta = Math.max(10, span * 0.35);
      applyZoom(Math.max(0, currentZoom.start - delta / 2), Math.min(100, currentZoom.end + delta / 2));
    }

    function resetZoom() {
      currentZoom.start = 0;
      currentZoom.end = 100;
      applyZoom(0, 100);
    }

    function getHighResPNG() {
      var instance = ensureInit();
      if (!instance) return null;
      return instance.getDataURL({
        type: 'png',
        pixelRatio: 3,
        backgroundColor: '#FFFFFF'
      });
    }

    function clear() {
      currentZoom.start = 0;
      currentZoom.end = 100;
      if (chart) chart.clear();
    }

    function resize() {
      if (chart) chart.resize();
    }

    return {
      render: render,
      zoomIn: zoomIn,
      zoomOut: zoomOut,
      resetZoom: resetZoom,
      getHighResPNG: getHighResPNG,
      clear: clear,
      resize: resize
    };
  }

  root.TectoGuardCharts = {
    createChartController: createChartController
  };
})(typeof window !== 'undefined' ? window : globalThis);
