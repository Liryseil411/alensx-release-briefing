(() => {
  'use strict';

  const categories = [
    ['product', '产品功能需求'],
    ['security', '安全与合规需求'],
    ['optimization', '性能与稳定性优化'],
    ['bug', '缺陷修复'],
    ['release', '发布与验收'],
    ['operations', '运营与流程'],
  ];

  const issueStates = [
    ['tracked', '已有 Issue'],
    ['unfiled', '未开单'],
  ];

  function element(tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function selectField(label, allLabel, options) {
    const field = element('label', label, 'requirements-field');
    const input = element('select', '', 'requirements-control');
    input.add(new Option(allLabel, ''));
    for (const [key, name] of options) {
      input.add(new Option(name, key));
    }
    field.append(input);
    return { field, input };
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

    const panel = element('details', '', 'requirement-detail');
    panel.append(element('summary', '背景与验收'));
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

  function displayItem(item) {
    const li = element('li', '', 'requirement-item');
    li.dataset.requirementId = item.id;
    li.dataset.requirementStatus = item.issues.length ? 'tracked' : 'unfiled';

    const header = element('div', '', 'requirement-item-header');
    header.append(element('h5', item.title));
    const identifiers = element('div', '', 'requirement-links');
    if (item.issues.length) {
      for (const [label, href] of item.issues) identifiers.append(linkTo(label, href));
    } else {
      identifiers.append(element('span', item.label, 'secondary'));
    }
    header.append(identifiers);
    li.append(header, element('p', item.action, 'requirement-action'));

    const details = displayDetails(item);
    if (details) li.append(details);
    return li;
  }

  function keyword(text) {
    return text.trim().replaceAll('#', '').toLowerCase();
  }

  function mount(root, records) {
    if (!root) return;

    const definitions = JSON.parse(document.querySelector('#requirement-data').textContent);
    const catalog = new Map(records.filter(record => !record.history).map(record => [record.id, record]));
    const items = definitions.filter(definition => catalog.has(definition.id)).map(definition => {
      const record = catalog.get(definition.id);
      const issues = definition.issues ?? (record.href ? [[record.label, record.href]] : []);
      return {
        ...definition,
        record,
        issues,
        title: definition.title ?? record.title,
        label: record.label,
        search: keyword([
          definition.id, definition.title ?? record.title, record.label,
          definition.action, definition.detail ?? record.detail ?? '', ...issues.flat(),
        ].join(' ')),
      };
    });

    const header = element('h2', '需求清单');
    const filters = element('div', '', 'requirements-filters');
    const category = selectField('需求类型', '全部类型', categories);
    const status = selectField('开单状态', '全部状态', issueStates);
    const searchField = element('label', '查编号或需求关键词', 'requirements-field');
    const search = element('input', '', 'requirements-control');
    search.type = 'search';
    search.placeholder = '例如 2312、官网、积分';
    searchField.append(search);

    const clear = element('button', '清除需求筛选', 'button');
    clear.type = 'button';
    filters.append(category.field, status.field, searchField, clear);

    const counts = element('p', '', 'requirements-count secondary');
    counts.setAttribute('role', 'status');
    const results = element('div', '', 'requirement-groups');
    root.replaceChildren(header, filters, counts, results);

    function updateResults() {
      const term = keyword(search.value);
      const visible = items.filter(item => (
        (!category.input.value || item.group === category.input.value) &&
        (!status.input.value || (item.issues.length ? 'tracked' : 'unfiled') === status.input.value) &&
        (!term || item.search.includes(term))
      ));
      const filed = visible.filter(item => item.issues.length).length;
      counts.textContent = '显示 ' + visible.length + ' / ' + items.length + ' 条 · 已有 Issue ' + filed + ' · 未开单 ' + (visible.length - filed);

      const content = document.createDocumentFragment();
      for (const [key, name] of categories) {
        const inCategory = visible.filter(item => item.group === key);
        if (!inCategory.length) continue;

        const section = element('section', '', 'requirement-group');
        section.dataset.requirementGroup = key;
        section.append(element('h3', name + ' · ' + inCategory.length + ' 条'));

        for (const [state, label] of issueStates) {
          const inState = inCategory.filter(item => Boolean(item.issues.length) === (state === 'tracked'));
          if (!inState.length) continue;

          const block = element('div', '', 'requirement-status-group');
          block.append(element('h4', label + ' · ' + inState.length + ' 条'));
          const list = element('ul', '', 'requirement-items');
          list.append(...inState.map(displayItem));
          block.append(list);
          section.append(block);
        }
        content.append(section);
      }
      if (!visible.length) content.append(element('p', '没有符合筛选条件的需求。', 'secondary'));
      results.replaceChildren(content);
    }

    category.input.addEventListener('change', updateResults);
    status.input.addEventListener('change', updateResults);
    search.addEventListener('input', updateResults);
    clear.addEventListener('click', () => {
      category.input.value = '';
      status.input.value = '';
      search.value = '';
      updateResults();
    });
    updateResults();
  }

  window.alensxTodoRequirements = { mount };
})();
