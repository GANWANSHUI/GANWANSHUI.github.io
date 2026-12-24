// The gallery and comparison tables share the same model labels.
const modelLabel = (id, name) => id === 'deepseek' ? 'DeepSeek-V4.1 Flash' : name;
const configurationLabel = (id, name) => {
  const effort=benchmark.models.find(m=>m.id===id)?.effort;
  const base = id.startsWith('astra') ? name.replace(/ Max$/, '') : modelLabel(id, name);
  return base + (effort ? ' ['+effort+']' : '');
};

(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const models = new Map(benchmark.models.map(model => [model.id, model]));
  const metricLabels = {semantic_score: 'Semantics', abs_rel: 'AbsRel', sq_rel: 'SqRel', delta1: 'δ₁', delta2: 'δ₂', delta3: 'δ₃'};
  const percentKeys = new Set(['delta1','delta2','delta3','miou','miou_foreground','depth_coverage','coverage_3d']);
  const metrics = new Map(benchmark.metrics.map(metric =>
    [metric.key, {...metric, name: metricLabels[metric.key] ?? metric.name}]));
  const components = ['geometry', 'semantic_score', 'appearance_score'];
  const defaults = [50, 25, 25];
  const displayName = row => row.name;
  const weights = [...defaults];
  let weightBasis;
  const rankingSort = {key: 'overall', reverse: false};
  const depthSort = {key: 'abs_rel', reverse: false};
  const mainMetrics = ['overall', ...components];
  const geometryKeys = ['point_m','cd_m','coverage_3d'];
  const usageKeys = ['cost_usd','time_min'];
  function shownKeys(raw) {
    const full = byId('stage').value === 'final' && byId('cohort').value === 'all';
    const global = full && byId('dataset').value === 'all';
    const keys = raw ? benchmark.metrics.map(m => m.key) : [...mainMetrics,'point_m',...usageKeys];
    return keys.filter(k => (!geometryKeys.includes(k) || full) && (!usageKeys.includes(k) || global));
  }
  const datasets = {all: 'All six datasets', ...benchmark.datasets};
  const depthScopes = {all: 'All six datasets', driving: 'Driving', room: 'Indoor', tabletop: 'Tabletop', ...benchmark.datasets};
  let currentRanking = [];

  function options(id, entries) {
    for (const [key, label] of Object.entries(entries)) byId(id).add(new Option(label, key));
  }

  function bestFirst(rows, key) {
    const direction = metrics.get(key).direction === '↑' ? -1 : 1;
    return [...rows].sort((a, b) => {
      const x = a.metrics[key], y = b.metrics[key];
      if (!Number.isFinite(x)) return Number.isFinite(y) ? 1 : 0;
      if (!Number.isFinite(y)) return -1;
      return direction * (x - y);
    });
  }

  // Rank before reversing the display order. Partial coverage always follows ranked rows.
  function ranked(rows, sort) {
    const sorted = bestFirst(rows, sort.key);
    const complete = sorted.filter(row => row.scored === row.expected && Number.isFinite(row.metrics[sort.key]));
    const ranks = new Map();
    let rank = 0;
    complete.forEach((row, index) => {
      if (!index || row.metrics[sort.key] !== complete[index - 1].metrics[sort.key]) rank = index + 1;
      ranks.set(row, rank);
    });
    const partial = sorted.filter(row => !ranks.has(row));
    const displayed = sort.reverse ? [...complete.reverse(), ...partial.reverse()] : [...complete, ...partial];
    return displayed.map(row => ({...row, rank: ranks.get(row) ?? null}));
  }

  function score(value, key) {
    if (!Number.isFinite(value)) return '—';
    if (percentKeys.has(key)) return (100 * value).toFixed(2);
    if (key === 'time_min') return value.toFixed(1);
    if (key === 'cost_usd') return value.toFixed(2);
    return value.toFixed(mainMetrics.includes(key) || key === 'psnr_db' ? 2 : key === 'abs_rel' ? 4 : 3);
  }

  function heading(key, sort, interactive) {
    const {name, unit, direction} = metrics.get(key);
    const suffix = percentKeys.has(key) ? ' (%)' : unit && unit !== '/100' ? ' (' + unit + ')' : '';
    const label = name + suffix + ' ' + direction;
    if (!interactive || usageKeys.includes(key)) return '<th>' + label + '</th>';
    const active = sort.key === key;
    const descending = (direction === '↑') !== sort.reverse;
    const aria = active ? ' aria-sort="' + (descending ? 'descending' : 'ascending') + '"' : '';
    return '<th' + aria + '><button type="button" data-sort="' + key + '">' + label + '</button></th>';
  }

  function bindSort(table, sort, render) {
    byId(table).tHead.addEventListener('click', event => {
      const button = event.target.closest('button[data-sort]');
      if (!button) return;
      const key = button.dataset.sort;
      sort.reverse = sort.key === key && !sort.reverse;
      sort.key = key;
      render();
      byId(table).tHead.querySelector('[data-sort="' + key + '"]').focus({preventScroll: true});
    });
  }

  function columnColors(rows, key) {
    const eligible = rows.filter(row => row.expected > 0 && row.scored === row.expected && Number.isFinite(row.metrics[key]));
    const ordered = bestFirst(eligible, key);
    const colors = new Map();
    ordered.forEach((row, index) => {
      const value = row.metrics[key];
      if (colors.has(value)) return;
      const fraction = index / Math.max(1, ordered.length - 1);
      const endpoint = fraction < 0.5 ? '#7686c7' : '#ed7a28';
      const strength = Math.abs(2 * fraction - 1) * 100;
      colors.set(value, {background: 'color-mix(in srgb, ' + endpoint + ' ' + strength + '%, #f4f1ed)', best: index === 0});
    });
    return colors;
  }

  function cell(row, key, colors, label = score(row.metrics[key], key)) {
    if (key === 'cost_usd' && row.metrics.cost_high_usd > row.metrics.cost_usd)
      label += '–' + row.metrics.cost_high_usd.toFixed(2);
    const partial = row.scored < row.expected;
    const shade = !partial && colors?.get(row.metrics[key]);
    const text = shade?.best ? '<strong>' + label + '</strong>' : label;
    const background = shade ? ' style="background:' + shade.background + '"' : '';
    return '<td' + background + '>' + text + (partial ? '†' : '') + '</td>';
  }

  function drawRanking() {
    const stage = byId('stage').value, cohort = byId('cohort').value, dataset = byId('dataset').value;
    const raw = benchmark.aggregates[stage][cohort][dataset];
    const keys = shownKeys(byId('show-raw').checked);
    byId('usage-note').hidden = !keys.includes('cost_usd');
    byId('effort-note').hidden = !keys.includes('cost_usd');
    if (!keys.includes(rankingSort.key)) Object.assign(rankingSort, {key:'overall',reverse:false});
    const custom = weights.some((weight, i) => weight !== defaults[i]);
    const rows = raw.map(row => {
      if (!custom) return row;
      const valid = components.every(key => Number.isFinite(row.metrics[key]));
      const overall = valid ? components.reduce((sum, key, i) => sum + row.metrics[key] * weights[i] / 100, 0) : null;
      return {...row, metrics: {...row.metrics, overall}};
    });
    currentRanking = ranked(rows, rankingSort);
    const comparison = byId('ranking-comparison');
    const latest = rows.find(row => row.model_id === 'astra63_max');
    const previous = rows.find(row => row.model_id === 'astra_max');
    if (latest?.complete && previous?.complete) {
      const gap = latest.metrics.overall - previous.metrics.overall;
      const scope = dataset === 'all' ? 'all six datasets' : datasets[dataset];
      const weightsLabel = custom ? 'your weights' : 'the report weights';
      const delta = Math.abs(gap).toFixed(2);
      const relation = delta === '0.00' ? 'matches GPT-6 Astra [Max] to two decimals' :
        (gap > 0 ? 'leads' : 'trails') + ' GPT-6 Astra [Max] by ' + delta + ' points';
      comparison.textContent = 'With ' + weightsLabel + ', GPT-6.3 Astra [Max] ' + relation +
        ' on Overall for ' + scope + '.';
    } else {
      comparison.textContent = 'The archived ten configurations exclude GPT-6.3 Astra [Max] and Claude Opus 5.';
    }

    const colors = Object.fromEntries(keys.map(key => [key, usageKeys.includes(key) ? null : columnColors(rows, key)]));
    const table = byId('rank-table');
    table.tHead.innerHTML = '<tr><th>Rank</th><th>Model</th>' + keys.map(k => heading(k, rankingSort, true)).join('') + '<th>Scored</th></tr>';
    table.tBodies[0].innerHTML = currentRanking.map(row => {
      const model = models.get(row.model_id);
      return '<tr' + (row.rank === 1 ? ' class="lead"' : '') + '><td>' + (row.rank ?? '—') + '</td><td><b>' +
        configurationLabel(model.id, model.name).split(' [')[0] + '</b> <span class="effort">[' + model.effort + ']</span>' + '</td>' +
        keys.map(key => cell(row, key, colors[key])).join('') + '<td>' + row.scored + '/' + row.expected + '</td></tr>';
    }).join('');
    const rankCount = currentRanking.filter(row => row.rank != null).length;
    const coverage = cohort === 'common'
      ? 'Archived shared subset · ' + benchmark.aggregates[stage].common.all[0].expected + ' scenes across all six datasets. '
      : '';
    byId('rank-note').textContent = coverage + rankCount + ' of ' + rows.length + ' configurations ranked · ' +
      raw[0].expected + ' target scenes per configuration · Ranked by ' + metrics.get(rankingSort.key).name +
      ' using unrounded values. Exact ties share a rank. Rank 1 is best in either sort order.';
    byId('ratio').textContent = weights.join(' / ') + ' %';
    weights.forEach((value, i) => {
      byId('weight-' + i).value = value;
      byId('w-number-' + i).textContent = value + '%';
    });
    byId('reset').disabled = !custom;
  }

  function adjustWeight(index, value) {
    const [first, second] = [0, 1, 2].filter(i => i !== index);
    // Keep the original split across pointer and keyboard events, including a visit to 100%.
    if (weightBasis?.index !== index) {
      const basis = weights[first] + weights[second] ? weights : defaults;
      weightBasis = {index, part: basis[first], total: basis[first] + basis[second]};
    }
    weights[index] = value;
    weights[first] = Math.round((100 - value) * weightBasis.part / weightBasis.total);
    weights[second] = 100 - value - weights[first];
    Object.assign(rankingSort, {key: 'overall', reverse: false});
    drawRanking();
  }

  function exportRanking() {
    const keys = shownKeys(true).flatMap(k => k === 'cost_usd' ? ['cost_usd','cost_high_usd'] : [k]);
    const header = ['Rank', 'Model', 'Reasoning effort', 'Stage', 'Dataset', 'Cohort', 'Sorted metric', 'Geometry weight (%)', 'Semantic weight (%)', 'Appearance weight (%)', 'Scored', 'Expected', ...keys.map(k=>({cost_usd:'mean_cost_usd_low',cost_high_usd:'mean_cost_usd_high',time_min:'mean_time_min',coverage_3d:'coverage_3d_pct'})[k] || k)];
    const rows = currentRanking.map(row => [row.rank, configurationLabel(row.model_id, models.get(row.model_id).name).split(' [')[0], models.get(row.model_id).effort, byId('stage').value, byId('dataset').value,
      byId('cohort').value, rankingSort.key, ...weights, row.scored, row.expected, ...keys.map(key => key==='coverage_3d' ? 100 * row.metrics[key] : row.metrics[key])]);
    const csv = [header, ...rows].map(fields => fields.map(value => '"' + String(value ?? '').replaceAll('"', '""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'spatial-coding-exam-ranking.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function drawDepthMatrix() {
    const table = byId('depth-matrix');
    const scopes = ['driving', 'room', 'tabletop', 'all'];
    const logos = {opus5:'claude', astra_calibrated:'gpt', astra: 'gpt', astra_max: 'gpt', astra63_max: 'gpt', sol: 'gpt', claude: 'claude', glm: 'glm',
      qwen: 'qwen', qwen_max: 'qwen', deepseek: 'deepseek', kimi: 'kimi', hy4: 'hunyuan'};
    const columns = scopes.flatMap(scope => ['abs_rel', 'delta1'].map(key => {
      const rows = depthData.tables[scope];
      const colors = columnColors(rows, key);
      const cells = new Map();
      for (const row of rows) {
        const value = row.metrics[key];
        const label = key === 'delta1' && Number.isFinite(value) ? (100 * value).toFixed(1) : score(value, key);
        cells.set(row.method_id, cell(row, key, colors, label));
      }
      return cells;
    }));

    for (const [family, title] of [['depth_baseline', 'Dedicated depth models'], ['vlm_code', 'Native VLM scene programs']]) {
      const body = table.createTBody();
      const methods = depthData.tables.all.filter(row => row.family === family);
      if (family === 'vlm_code') methods.sort((a, b) => b.metrics.delta1 - a.metrics.delta1);
      body.innerHTML = '<tr class="matrix-group"><th scope="rowgroup" colspan="9">' + title + '</th></tr>' +
        methods.map(row => {
          const brand = logos[row.method_id];
          const icon = brand ? '<img src="assets/model-logos/' + brand + '.svg" loading="lazy" alt="">' : '';
          const calibrated = row.profile === 'single_calibrated' ? '<sup>‡</sup>' : '';
          return '<tr><th scope="row">' + icon + displayName(row) + calibrated + '</th>' +
            columns.map(column => column.get(row.method_id) ?? '<td>—</td>').join('') + '</tr>';
        }).join('');
    }
  }

  function drawDepth() {
    const rows = depthData.tables[byId('depth-scope').value];
    const family = byId('family').value;
    const single = rows.filter(row => row.profile === 'single_rgb' && (family === 'all' || row.family === family));
    const keys = depthData.metrics;
    const table = byId('depth-table');
    table.tHead.innerHTML = '<tr><th>Rank</th><th>Method</th><th>Family</th><th>Scored</th>' +
      keys.map(key => heading(key, depthSort, true)).join('') + '</tr>';
    table.tBodies[0].innerHTML = ranked(single, depthSort).map(row =>
      '<tr' + (row.rank === 1 ? ' class="lead"' : '') + '><td>' + (row.rank ?? '—') + '</td><td><b>' + displayName(row) +
      '</b></td><td>' + (row.family === 'depth_baseline' ? 'Depth model' : 'Scene program') + '</td><td>' +
      row.scored + '/' + row.expected + '</td>' + keys.map(key => cell(row, key)).join('') + '</tr>').join('');
    const reference = byId('calibrated');
    reference.tHead.innerHTML = '<tr><th>Method</th><th>Input</th><th>Scored</th>' + keys.map(key => heading(key, depthSort, false)).join('') + '</tr>';
    reference.tBodies[0].innerHTML = rows.filter(row => row.profile === 'single_calibrated').map(row =>
      '<tr><td><b>' + row.name + '</b></td><td>RGB + intrinsics</td><td>' + row.scored + '/' + row.expected + '</td>' +
      keys.map(key => cell(row, key)).join('') + '</tr>').join('');
  }

  options('dataset', datasets);
  options('depth-scope', depthScopes);
  const leader = ranked(benchmark.aggregates.final.all.all, rankingSort)[0];
  byId('hero-score').textContent = score(leader.metrics.overall, 'overall');
  byId('hero-model').textContent = configurationLabel(leader.model_id, models.get(leader.model_id).name);
  byId('weight-inputs').innerHTML = components.map((key, i) =>
    '<label>' + metrics.get(key).name + ' <output id="w-number-' + i + '"></output><input id="weight-' + i +
    '" type="range" min="0" max="100" step="1" aria-label="' + metrics.get(key).name + ' weight"></label>').join('');
  components.forEach((_, i) => byId('weight-' + i).oninput = event => adjustWeight(i, event.target.valueAsNumber));
  byId('reset').onclick = () => {
    weightBasis = null;
    weights.splice(0, 3, ...defaults);
    Object.assign(rankingSort, {key: 'overall', reverse: false});
    drawRanking();
  };
  byId('show-raw').onchange = () => {
    if (!byId('show-raw').checked && !shownKeys(false).includes(rankingSort.key)) Object.assign(rankingSort, {key:'overall', reverse:false});
    drawRanking();
  };
  for (const id of ['stage', 'dataset', 'cohort']) byId(id).onchange = drawRanking;
  byId('export').onclick = exportRanking;
  for (const id of ['depth-scope', 'family']) byId(id).onchange = drawDepth;
  bindSort('rank-table', rankingSort, drawRanking);
  bindSort('depth-table', depthSort, drawDepth);
  drawRanking();
  drawDepthMatrix();
  drawDepth();
})();
