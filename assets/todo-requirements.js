(() => {
  'use strict';

  const categories = [
    ['', '全部需求'],
    ['product', '产品功能需求', '产品功能'],
    ['security', '安全与合规需求', '安全与合规'],
    ['optimization', '性能与稳定性优化', '性能与稳定性'],
    ['bug', '缺陷修复'],
    ['release', '发布与验收'],
    ['operations', '运营与流程'],
  ];
  const categoryNames = new Map(categories);
  const issueStates = [
    ['', '全部'],
    ['tracked', '已有 Issue'],
    ['unfiled', '未开单'],
  ];

  function element(tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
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
    const { record, issues, detail, acceptance } = item;
    const context = detail ?? record.detail;
    const expected = acceptance ?? record.acceptance;
    const issueUrls = new Set(issues.map(([, href]) => href));
    const related = (record.links ?? []).filter(([, href]) => !issueUrls.has(href));
    if (!context && !expected && !related.length) return null;

    const panel = element('div', '', 'requirement-detail-panel');
    panel.id = 'requirement-detail-' + item.id;
    panel.hidden = true;
    if (context) panel.append(element('p', context));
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
    copy.append(title, element('p', item.action, 'requirement-action'));

    const side = element('div', '', 'requirement-item-side');
    const identifiers = element('div', '', 'requirement-links');
    if (item.issues.length) {
      for (const [label, href] of item.issues) identifiers.append(linkTo(label, href));
    } else {
      identifiers.append(element('span', item.label, 'secondary'));
    }
    side.append(identifiers);
    line.append(copy, side);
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

  function requirementItems(records) {
    const definitions = JSON.parse(document.querySelector('#requirement-data').textContent);
    const catalog = new Map(records.filter(record => !record.history).map(record => [record.id, record]));
    return definitions.filter(definition => catalog.has(definition.id)).map(definition => {
      const record = catalog.get(definition.id);
      const issues = definition.issues ?? (record.href ? [[record.label, record.href]] : []);
      const title = definition.title ?? record.title;
      return {
        ...definition,
        record,
        issues,
        title,
        label: record.label,
        status: issues.length ? 'tracked' : 'unfiled',
        search: keyword([
          definition.id, title, record.label, categoryNames.get(definition.group),
          definition.action, definition.detail ?? record.detail ?? '', ...issues.flat(),
        ].join(' ')),
      };
    });
  }

  function mount(root, records) {
    if (!root) return;

    const items = requirementItems(records);
    const categoryCounts = new Map([['', items.length]]);
    for (const item of items) {
      categoryCounts.set(item.group, (categoryCounts.get(item.group) ?? 0) + 1);
    }
    let category = 'product';
    let status = '';
    let term = '';

    const categoryRail = element('nav', '', 'requirements-categories');
    categoryRail.setAttribute('aria-label', '需求分类');
    const showCategoryCounts = filterButtons(
      categoryRail, categories, 'requirements-category', 'requirements-category-count',
      value => {
        category = value;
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
    heading.append(title, searchField);

    const filters = element('div', '', 'requirement-statuses');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', '开单状态');
    const showStatusCounts = filterButtons(
      filters, issueStates, 'requirements-status', 'requirements-status-count',
      value => {
        status = value;
        updateResults();
      },
    );
    const reset = element('button', '清除筛选', 'requirements-reset');
    reset.type = 'button';
    filters.append(reset);

    const counts = element('p', '', 'requirements-sr-only');
    counts.setAttribute('role', 'status');
    const results = element('div', '', 'requirement-groups');
    main.append(heading, filters, counts, results);
    root.replaceChildren(categoryRail, main);

    function updateResults() {
      showCategoryCounts(category, categoryCounts);
      title.textContent = categoryNames.get(category);
      const matches = items.filter(item => (!category || item.group === category) && (!term || item.search.includes(term)));
      const tracked = matches.filter(item => item.status === 'tracked');
      const unfiled = matches.filter(item => item.status === 'unfiled');
      showStatusCounts(status, new Map([['', matches.length], ['tracked', tracked.length], ['unfiled', unfiled.length]]));
      reset.hidden = !status && !term;

      const content = document.createDocumentFragment();
      let visible = 0;
      for (const [key, name] of issueStates.slice(1)) {
        const inState = key === 'tracked' ? tracked : unfiled;
        if ((status && status !== key) || !inState.length) continue;

        const section = element('section', '', 'requirement-status-group');
        const list = element('ul', '', 'requirement-items');
        list.append(...inState.map(item => displayItem(item, !category)));
        section.append(element('h3', name), list);
        content.append(section);
        visible += inState.length;
      }
      if (!visible) content.append(element('p', '没有符合筛选条件的需求。', 'requirements-empty'));
      counts.textContent = '显示 ' + visible + ' 项需求';
      results.replaceChildren(content);
    }

    search.addEventListener('input', () => {
      const nextTerm = keyword(search.value);
      if (!term && nextTerm) category = '';
      term = nextTerm;
      updateResults();
    });
    reset.addEventListener('click', () => {
      category = 'product';
      status = '';
      term = '';
      search.value = '';
      updateResults();
      search.focus();
    });
    updateResults();
  }

  window.alensxTodoRequirements = { mount };
})();
