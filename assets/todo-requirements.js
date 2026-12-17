(() => {
  'use strict';

  const archiveKey = 'history';
  const categories = [
    ['', '全部需求'],
    ['product', '产品功能需求', '产品功能'],
    ['security', '安全与合规需求', '安全与合规'],
    ['optimization', '性能与稳定性优化', '性能与稳定性'],
    ['bug', '缺陷修复'],
    ['release', '发布与验收'],
    ['operations', '运营与流程'],
    [archiveKey, '历史关单'],
  ];
  const categoryNames = new Map(categories);
  const issueStates = [
    ['', '全部'],
    ['tracked', '已有 Issue'],
    ['unfiled', '未开单'],
  ];

  const ownership = new Map([
    ['core', ['system', '系统 · AlensX']],
    ['admin', ['system', '系统 · 管理后台']],
    ['website', ['system', '系统 · 大陆官网']],
    ['promotion', ['system', '系统 · 推广后台']],
    ['chrome', ['system', '系统 · Chrome 扩展']],
    ['chatgpt', ['system', '系统 · ChatGPT 插件']],
    ['qa', ['system', '系统 · QA 与发布']],
    ['probe', ['downstream', '下游 · 探针']],
    ['audit', ['downstream', '下游 · 审计']],
    ['crawler', ['downstream', '下游 · 爬虫']],
    ['spapi', ['downstream', '下游 · SP-API']],
    ['adsapi', ['downstream', '下游 · Ads API']],
    ['data', ['downstream', '下游 · 数据源']],
    ['sms', ['downstream', '下游 · 短信']],
    ['mail', ['downstream', '下游 · 邮件']],
    ['alerts', ['downstream', '下游 · 告警投递']],
  ]);

  function element(tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function selectField(label, options) {
    const field = element('label', label, 'requirements-option');
    const input = element('select');
    input.setAttribute('aria-label', label);
    input.add(new Option('全部', ''));
    for (const [value, text] of options) input.add(new Option(text, value));
    field.append(input);
    return { field, input };
  }

  function filterButtons(container, options, buttonClass, countClass, select) {
    const controls = options.map(([value, name, shortName]) => {
      const button = element('button', '', buttonClass);
      const count = element('span', '', countClass);
      button.type = 'button';
      button.append(element('span', shortName ?? name), count);
      button.addEventListener('click', () => select(value));
      container.append(button);
      return { value, button, count };
    });
    return (active, totals) => {
      for (const { value, button, count } of controls) {
        button.setAttribute('aria-pressed', String(value === active));
        count.textContent = totals.get(value) ?? 0;
      }
    };
  }

  function linkTo(label, href) {
    const link = element('a', label);
    link.href = href;
    return link;
  }

  function displayDetails(item) {
    const { record, issues, detail, acceptance, note, action } = item;
    const context = detail ?? record.detail;
    const expected = acceptance ?? record.acceptance;
    const issueUrls = new Set(issues.map(([, href]) => href));
    const related = (record.links ?? []).filter(([, href]) => !issueUrls.has(href));
    const showContext = context && context !== action;
    const showNote = note && note !== action && note !== context;
    if (!showContext && !showNote && !expected && !related.length) return null;

    const panel = element('div', '', 'requirement-detail-panel');
    panel.id = 'requirement-detail-' + item.id;
    panel.hidden = true;
    if (showContext) panel.append(element('p', context));
    if (showNote) panel.append(element('p', note));
    if (expected) {
      const result = element('p');
      result.append(element('strong', '验收条件'), '　', expected);
      panel.append(result);
    }
    if (related.length) {
      const sources = element('div', '', 'requirement-links');
      for (const [label, href] of related) sources.append(linkTo(label, href));
      panel.append(sources);
    }
    return panel;
  }

  function displayItem(item, showCategory) {
    const li = element('li', '', 'requirement-item');
    li.dataset.requirementId = item.id;
    li.dataset.requirementStatus = item.status;

    const line = element('div', '', 'requirement-item-line');
    const copy = element('div', '', 'requirement-copy');
    const title = element('h4', item.title);
    if (showCategory) {
      title.append(element('span', categoryNames.get(item.group), 'requirement-category-tag'));
    }
    if (item.owners.length) {
      const tags = element('span', '', 'requirement-owner-tags');
      for (const owner of item.owners) {
        const [kind, label] = ownership.get(owner);
        const tag = element('span', label, 'requirement-owner-tag');
        tag.dataset.owner = owner;
        tag.dataset.ownerKind = kind;
        tags.append(tag);
      }
      title.append(tags);
    }
    copy.append(title, element('p', item.action, 'requirement-action'));

    const lane = element('span', item.record.lane || '—', 'task-lane');
    lane.title = '主责';
    const states = { tracked: '已有 Issue', unfiled: '未开单', closed: '已关闭' };
    const state = element('span', states[item.status], 'task-state');
    const side = element('div', '', 'requirement-item-side');
    const identifiers = element('div', '', 'requirement-links');
    if (item.issues.length) {
      for (const [label, href] of item.issues) identifiers.append(linkTo(label, href));
    } else {
      identifiers.append(element('span', item.label, 'secondary'));
    }
    side.append(identifiers);
    line.append(copy, lane, state, side);
    li.append(line);

    const details = displayDetails(item);
    if (details) {
      const disclose = element('button', '详情', 'requirement-disclosure');
      disclose.type = 'button';
      disclose.setAttribute('aria-controls', details.id);
      disclose.setAttribute('aria-expanded', 'false');
      disclose.setAttribute('aria-label', '详情 · ' + item.title);
      disclose.addEventListener('click', () => {
        const open = details.hidden;
        details.hidden = !open;
        disclose.textContent = open ? '收起' : '详情';
        disclose.setAttribute('aria-expanded', String(open));
        disclose.setAttribute('aria-label', disclose.textContent + ' · ' + item.title);
      });
      side.append(disclose);
      li.append(details);
    }
    return li;
  }

  function keyword(text) {
    return text.trim().replaceAll('#', '').toLowerCase();
  }

  function assembleItems(records, schedule, stages, notes) {
    const definitions = JSON.parse(document.querySelector('#requirement-data').textContent);
    const catalog = new Map(records.map(record => [record.id, record]));
    const stageById = new Map();
    const archiveGroups = new Map();
    for (const group of schedule) {
      for (const id of group.ids) {
        if (catalog.get(id)?.history) archiveGroups.set(id, group.title);
        else stageById.set(id, [...(stageById.get(id) ?? []), stages[group.stage]]);
      }
    }

    function makeItem(definition, record) {
      const issues = definition.issues ?? (record.href ? [[record.label, record.href]] : []);
      const title = definition.title ?? record.title;
      const owners = definition.owners ?? [];
      const note = notes[record.id];
      return {
        ...definition,
        record,
        issues,
        owners,
        title,
        note,
        label: record.label,
        status: record.history ? 'closed' : issues.length ? 'tracked' : 'unfiled',
        stages: stageById.get(record.id) ?? [],
        search: keyword([
          definition.id, title, record.label, record.lane, categoryNames.get(definition.group),
          definition.action, definition.detail ?? record.detail ?? '', ...issues.flat(),
          ...owners.flatMap(owner => [owner, ownership.get(owner)[1]]),
        ].join(' ')),
      };
    }

    const active = definitions.filter(definition => catalog.has(definition.id))
      .map(definition => makeItem(definition, catalog.get(definition.id)));
    const archived = records.filter(record => record.history).map(record => makeItem({
      id: record.id,
      group: archiveGroups.get(record.id) ?? '已关闭',
      action: notes[record.id] ?? record.detail,
    }, record));
    return { active, archived };
  }

  function mount(root, { records, schedule, stages, lanes, kinds, notes, initialStage = '' }) {
    const { active, archived } = assembleItems(records, schedule, stages, notes);
    const categoryCounts = new Map([['', active.length], [archiveKey, archived.length]]);
    const serviceOptions = [...ownership].filter(([key]) => active.some(item => item.owners.includes(key)));
    for (const item of active) {
      categoryCounts.set(item.group, (categoryCounts.get(item.group) ?? 0) + 1);
    }
    const viewingArchive = initialStage === stages.at(-1);
    let category = viewingArchive ? archiveKey : initialStage ? '' : 'product';
    let status = '';
    let term = '';

    const categoryRail = element('nav', '', 'requirements-categories');
    categoryRail.setAttribute('aria-label', '需求分类');
    const showCategoryCounts = filterButtons(
      categoryRail, categories, 'requirements-category', 'requirements-category-count',
      value => {
        category = value;
        if (category === archiveKey) status = '';
        updateResults();
      },
    );

    const main = element('section', '', 'requirements-main');
    const heading = element('header', '', 'requirements-heading');
    const title = element('h2');
    title.id = 'requirements-heading';
    main.setAttribute('aria-labelledby', title.id);

    const searchField = element('label', '', 'requirements-search');
    searchField.append(element('span', '搜索编号或关键词', 'requirements-sr-only'));
    const search = element('input');
    search.type = 'search';
    search.placeholder = '搜索编号或关键词';
    searchField.append(search);
    title.className = 'requirements-sr-only';
    heading.append(title, searchField);

    const filters = element('div', '', 'requirement-statuses');
    const statusFilters = element('div', '', 'requirements-status-options');
    statusFilters.setAttribute('role', 'group');
    statusFilters.setAttribute('aria-label', '开单状态');
    const showStatusCounts = filterButtons(
      statusFilters, issueStates, 'requirements-status', 'requirements-status-count',
      value => {
        status = value;
        updateResults();
      },
    );

    const filterActions = element('div', '', 'requirements-filter-actions');
    const more = element('button', '更多筛选', 'requirements-reset');
    more.type = 'button';
    more.setAttribute('aria-controls', 'requirements-extra-filters');
    const reset = element('button', '清除筛选', 'requirements-reset');
    reset.type = 'button';
    filterActions.append(more, reset);
    filters.append(statusFilters, filterActions);

    const extra = element('div', '', 'requirements-extra-filters');
    extra.id = 'requirements-extra-filters';
    extra.hidden = !initialStage || viewingArchive;
    more.setAttribute('aria-expanded', String(!extra.hidden));
    const stage = selectField('排期', stages.slice(0,-1).map(label => [label, label]));
    if (!viewingArchive) stage.input.value = initialStage;
    const scope = selectField('归属', [
      ['system', '系统'], ['downstream', '下游服务'],
      ...serviceOptions.map(([key, [, label]]) => [key, label]),
    ]);
    const lane = selectField('主责', lanes.map(label => [label, label]));
    const kindLabels = { Bug: 'Bug · 缺陷', Task: 'Task · 任务', Feature: 'Feature · 功能' };
    const kind = selectField('原工单类型', kinds.map(key => [key, kindLabels[key]]));
    extra.append(stage.field, scope.field, lane.field, kind.field);

    const counts = element('p', '', 'requirements-sr-only');
    counts.setAttribute('role', 'status');
    const results = element('div', '', 'requirement-groups');
    main.append(heading, filters, extra, counts, results);
    root.replaceChildren(categoryRail, main);

    function displayBucket(content, label, items, showCategory) {
      if (!items.length) return;
      const section = element('section', '', 'requirement-status-group');
      const list = element('ul', '', 'requirement-items');
      list.append(...items.map(item => displayItem(item, showCategory)));
      section.append(element('h3', label, category === archiveKey ? '' : 'sr'), list);
      content.append(section);
    }

    function updateResults() {
      const history = category === archiveKey;
      showCategoryCounts(category, categoryCounts);
      title.textContent = categoryNames.get(category);
      statusFilters.hidden = history;
      stage.field.hidden = history;
      scope.field.hidden = history;
      reset.hidden = !status && !term && !lane.input.value && !kind.input.value
        && (history || (!stage.input.value && !scope.input.value));

      const matches = (history ? archived : active).filter(item => {
        if (term && !item.search.includes(term)) return false;
        if (lane.input.value && item.record.lane !== lane.input.value) return false;
        if (kind.input.value && item.record.kind !== kind.input.value) return false;
        if (history) return true;
        if (category && item.group !== category) return false;
        if (stage.input.value && !item.stages.includes(stage.input.value)) return false;
        return !scope.input.value || item.owners.some(owner =>
          owner === scope.input.value || ownership.get(owner)[0] === scope.input.value);
      });

      const content = document.createDocumentFragment();
      const columns = element('div', '', 'requirement-item-line task-columns');
      columns.setAttribute('aria-hidden', 'true');
      for (const text of ['事项', '主责', '状态', '工单与详情']) columns.append(element('span', text));
      content.append(columns);
      let visible = 0;
      if (history) {
        const archiveOrder = [...new Set(archived.map(item => item.group))];
        for (const label of archiveOrder) {
          displayBucket(content, label, matches.filter(item => item.group === label), false);
        }
        visible = matches.length;
      } else {
        const tracked = matches.filter(item => item.status === 'tracked');
        const unfiled = matches.filter(item => item.status === 'unfiled');
        showStatusCounts(status, new Map([['', matches.length], ['tracked', tracked.length], ['unfiled', unfiled.length]]));
        for (const [key, label] of issueStates.slice(1)) {
          if (status && status !== key) continue;
          const inState = key === 'tracked' ? tracked : unfiled;
          displayBucket(content, label, inState, !category);
          visible += inState.length;
        }
      }
      if (!visible) columns.remove();
      if (!visible) content.append(element('p', '没有符合筛选条件的事项。', 'requirements-empty'));
      counts.textContent = '显示 ' + visible + ' 项';
      results.replaceChildren(content);
    }

    search.addEventListener('input', () => {
      const nextTerm = keyword(search.value);
      if (category !== archiveKey && !term && nextTerm) category = '';
      term = nextTerm;
      updateResults();
    });
    more.addEventListener('click', () => {
      extra.hidden = !extra.hidden;
      more.setAttribute('aria-expanded', String(!extra.hidden));
    });
    for (const option of [stage, scope, lane, kind]) option.input.addEventListener('change', updateResults);
    reset.addEventListener('click', () => {
      if (category !== archiveKey) category = 'product';
      status = '';
      term = '';
      search.value = '';
      for (const option of [stage, scope, lane, kind]) option.input.value = '';
      updateResults();
      search.focus();
    });
    updateResults();
  }

  window.alensxTodoRequirements = { mount };
})();
