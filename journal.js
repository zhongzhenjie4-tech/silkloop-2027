(() => {
  'use strict';

  const days = window.TRIP_DATA.days;
  const languages = window.TripJournalCopy;
  const stops = window.TripJournalCollection;
  const prefix = 'silkloop-2027-journal-v1:';
  const backupFormat = 'silkloop-journal/v1';
  const recent = new Map();
  const pending = new Map();
  const choices = { greeting: '请人留言', postal: '询问邮戳' };
  const defaultLanguages = {
    CN: 'zh', KZ: 'ru', UZ: 'ru', AZ: 'ru', GE: 'ka', AM: 'hy',
    RS: 'sr', BA: 'sr', TR: 'tr', EG: 'ar', AE: 'ar'
  };
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const E = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const noteKey = id => 'note:' + id;
  const checkKey = (id, type) => 'collect:' + id + ':' + type;
  const countryDay = day => Number(day.id.slice(3));
  const checkKeys = stops.flatMap(stop => ['postal', 'banknote'].map(type => checkKey(stop.id, type)));

  let storageWorks = true;
  let languageId;
  let mode = 'greeting';
  let page;
  let dialog;
  let previousFocus;
  let printSheet;

  try {
    localStorage.setItem(prefix + 'probe', '1');
    localStorage.removeItem(prefix + 'probe');
  } catch {
    storageWorks = false;
  }

  function read(key) {
    if (pending.has(key)) return pending.get(key);
    try {
      const value = localStorage.getItem(prefix + key) ?? '';
      recent.set(key, value);
      return value;
    } catch {
      storageWorks = false;
      return recent.get(key) ?? '';
    }
  }

  function save(key, value) {
    recent.set(key, value);
    try {
      if (value) localStorage.setItem(prefix + key, value);
      else localStorage.removeItem(prefix + key);
      pending.delete(key);
      storageWorks = true;
    } catch {
      pending.set(key, value);
      storageWorks = false;
    }
  }

  function refreshStatus() {
    for (const status of document.querySelectorAll('[data-journal-status]')) {
      const key = status.dataset.journalStatus;
      let message = '只保存在当前浏览器，可导出备份。';
      if (key && pending.has(key)) message = '本机保存失败，草稿还在当前页面。请先导出或复制，再关闭页面。';
      else if (!key && pending.size) message = '有记录暂未写入本机。请重试保存，或先备份再关闭页面。';
      else if (!storageWorks) message = '本机存储暂不可用。请在关闭页面前导出或复制记录。';
      else if (key && recent.get(key)) message = '已保存到当前浏览器。';
      status.textContent = message;
      status.dataset.state = storageWorks && !(key ? pending.has(key) : pending.size) ? 'saved' : 'error';
    }
    for (const button of document.querySelectorAll('[data-journal-retry]')) {
      button.hidden = storageWorks && pending.size === 0;
    }
  }

  function currentLanguage() {
    return languages.find(language => language.id === languageId) || languages[0];
  }

  function copyHTML(language, cssClass, text) {
    return '<p class="' + cssClass + '" lang="' + E(language.lang) + '" dir="' + E(language.dir) + '">' + E(text) + '</p>';
  }

  function cardHTML() {
    const language = currentLanguage();
    const reference = mode === 'postal'
      ? '中文提示：先问能否给手账或明信片盖日期邮戳、是否必须寄出，再决定买不买邮票。'
      : '中文提示：邀请对方用自己的语言写一句祝福或旅行感受，并表达感谢。';
    return copyHTML(language, 'journal-copy', language[mode]) +
      (language.id === 'zh' ? '' : copyHTML(languages[0], 'journal-translation', reference));
  }

  function updateCard() {
    $('.journal-card', page).innerHTML = cardHTML();
    for (const button of page.querySelectorAll('[data-journal-language], [data-journal-mode]')) {
      button.setAttribute('aria-pressed', String(
        button.dataset.journalLanguage === languageId || button.dataset.journalMode === mode
      ));
    }
  }

  function collectionHTML(currentDay) {
    return stops.map((stop, index) => {
      const planned = days[stop.day - 1];
      const time = planned?.date ? ' · ' + E(planned.date.slice(5).replace('-', '/')) : '';
      const boxes = [['postal', '邮戳或当地纪念'], ['banknote', '小额流通纸币']].map(([type, label]) => {
        const key = checkKey(stop.id, type);
        return '<label><input type="checkbox" data-journal-check="' + E(key) + '"' +
          (read(key) ? ' checked' : '') + '>' + label + '</label>';
      }).join('');
      const links = (stop.source || []).filter(link => /^https:\/\//.test(link.url)).map(link =>
        '<a href="' + E(link.url) + '" target="_blank" rel="noopener noreferrer">' + E(link.label) + ' ↗</a>'
      ).join('');
      return '<div class="journal-stop"><details' + (stop.day === currentDay ? ' open' : '') +
        '><summary>' + (index + 1) + '. ' + E(stop.country) + ' · ' + E(stop.city) +
        ' · D' + stop.day + time + '</summary><div class="journal-stop-body"><p>' + E(stop.postal) +
        '</p><p><strong>纸币参考</strong> ' + E(stop.banknote) + '</p><p>' + E(stop.keepsake) +
        '</p>' + links + '</div></details><div class="journal-checks" role="group" aria-label="' + E(stop.city) +
        '收集进度">' + boxes + '</div></div>';
    }).join('');
  }

  function backupActions() {
    return '<div class="journal-actions">' +
      '<button class="soft-button" type="button" data-journal-download>导出 Markdown</button>' +
      '<button class="soft-button" type="button" data-journal-copy>查看可复制文本</button>' +
      '<button class="soft-button" type="button" data-journal-retry hidden>重试本机保存</button></div>' +
      '<div class="journal-backup" data-journal-backup hidden><label class="field-label">手账备份文本' +
      '<textarea rows="7" readonly></textarea></label><p class="minor">可长按或全选复制，再粘贴到自己的文档。</p></div>';
  }

  function mount(root, day) {
    page = root;
    languageId ||= defaultLanguages[day.countryCode] || 'en';
    const modeButtons = Object.entries(choices).map(([key, label]) =>
      '<button type="button" data-journal-mode="' + key + '" aria-pressed="false">' + label + '</button>'
    ).join('');
    const languageButtons = languages.map(language =>
      '<button type="button" data-journal-language="' + E(language.id) + '" aria-pressed="false" lang="' +
      E(language.lang) + '" dir="' + E(language.dir) + '">' + E(language.label) + '</button>'
    ).join('');
    page.innerHTML = '<header class="journal-hero"><div><h2>留言·盖章</h2>' +
      '<p class="minor">把卡片递给对方看，给这趟丝路旅行留一点回忆。</p></div>' +
      '<button type="button" class="soft-button" data-view="notes">返回备忘</button></header>' +
      '<div class="journal-modes" role="group" aria-label="卡片类型">' + modeButtons +
      '</div><div class="journal-languages" role="group" aria-label="语言">' + languageButtons +
      '</div><article class="journal-card" aria-live="polite"></article><div class="journal-actions">' +
      '<button class="primary-button" type="button" data-journal-present>全屏展示</button>' +
      '<button class="soft-button" type="button" data-journal-print>打印 A6 · 四语短版</button></div>' +
      '<section class="journal-collection"><h3>沿途收集清单</h3>' +
      '<p class="minor">先确认能否盖戳再买票。纸币选小额流通钞，买东西找零时留一张即可。</p>' +
      collectionHTML(countryDay(day)) + '</section><section class="journal-archive"><h3>睡前记录备份</h3>' +
      '<p class="minor">导出全部 58 天。文字只留在本机，公开站、私有站和离线文件各自保存。</p>' +
      '<p class="journal-status" data-journal-status role="status"></p>' + backupActions() + '</section>';
    updateCard();
    refreshStatus();
  }

  function dayHTML(day) {
    const key = noteKey(day.id);
    const value = read(key);
    const status = pending.has(key)
      ? '本机保存失败，草稿还在当前页面。请先导出或复制，再关闭页面。'
      : !storageWorks ? '本机存储暂不可用。请在关闭页面前导出或复制记录。'
        : value ? '已保存到当前浏览器。' : '只保存在当前浏览器，可导出备份。';
    return '<section class="journal-day-wrap"><details class="journal-day">' +
      '<summary>睡前充电 2 分钟 · 记一句今天最戳你的瞬间</summary>' +
      '<div class="journal-entry"><label class="field-label">今天想留下什么？' +
      '<textarea rows="4" maxlength="10000" data-journal-note="' + E(key) +
      '" placeholder="今天遇见了谁？哪道菜最好吃？哪一幕最想记住？">\n' + E(value) + '</textarea></label>' +
      '<p class="journal-status" data-journal-status="' + E(key) + '" role="status" data-state="' +
      (storageWorks && !pending.has(key) ? 'saved' : 'error') + '">' + status + '</p>' +
      backupActions() + '</div></details><button class="soft-button journal-notes-entry" type="button" data-view="journal">' +
      '打开留言·盖章</button></section>';
  }

  function notesHTML() {
    return '<button type="button" class="primary-button journal-notes-entry" data-view="journal">留言·盖章</button>';
  }

  function backupText() {
    const entries = days.map(day => {
      const heading = '## D' + countryDay(day) + ' · ' + day.date + ' · ' + day.label;
      const content = read(noteKey(day.id));
      return heading + '\n\n' + (content ? content.split(/\r?\n/).map(line => '> ' + line).join('\n') : '（空白）');
    });
    return '# 丝路随行 · 58 天手账\n\n' + entries.join('\n\n') + '\n';
  }

  function portableBackup() {
    const notes = Object.fromEntries(days.map(day => [day.id, read(noteKey(day.id))]).filter(([, text]) => text));
    return {format: backupFormat, notes, checked: checkKeys.filter(key => read(key) === '1')};
  }

  function legacyMarkdown(source) {
    const lines = source.replace(/\r\n/g, '\n').split('\n');
    if (lines.shift() !== '# 丝路随行 · 58 天手账' || lines.shift() !== '') throw Error('手账 Markdown 标题无效。');
    const notes = {};
    for (const day of days) {
      const heading = '## D' + countryDay(day) + ' · ' + day.date + ' · ';
      if (!lines.shift()?.startsWith(heading) || lines.shift() !== '') throw Error('手账日期或段落不完整。');
      const parts = [];
      while (lines[0]?.startsWith('> ')) parts.push(lines.shift().slice(2));
      if (parts.length) notes[day.id] = parts.join('\n');
      else if (lines.shift() !== '（空白）') throw Error('手账段落无法识别。');
      if (lines.shift() !== '') throw Error('手账段落间隔不完整。');
    }
    if (lines.some(Boolean)) throw Error('手账含有无法识别的附加内容。');
    return {format: backupFormat, notes, checked: []};
  }

  function prepareBackup(source) {
    const data = typeof source === 'string' ? legacyMarkdown(source) : source;
    if (data?.format !== backupFormat || !data.notes || typeof data.notes !== 'object' ||
        Array.isArray(data.notes) || !Array.isArray(data.checked)) throw Error('手账备份格式无效。');
    const validDays = new Set(days.map(day => day.id));
    const notes = Object.entries(data.notes);
    if (notes.some(([id, text]) => !validDays.has(id) || typeof text !== 'string' || text.length > 10000) ||
        data.checked.length > checkKeys.length || data.checked.some(key => !checkKeys.includes(key))) {
      throw Error('手账备份含未知日期、勾选项或超长内容。');
    }
    return {notes, checked: [...new Set(data.checked)]};
  }

  function mergeBackup(data) {
    let notes = 0, checks = 0;
    for (const [id, value] of data.notes) {
      const key = noteKey(id);
      if (value && !read(key) && !pending.has(key)) {
        save(key, value);
        if (!pending.has(key)) notes++;
      }
    }
    for (const key of data.checked) {
      if (!read(key) && !pending.has(key)) {
        save(key, '1');
        if (!pending.has(key)) checks++;
      }
    }
    return {notes, checks, pending: pending.size > 0};
  }

  function showBackup(button, text) {
    const container = $('.journal-backup', button.parentElement.parentElement);
    const field = $('textarea', container);
    container.hidden = false;
    field.value = text;
    field.focus();
    field.select();
  }

  function download(button) {
    const text = backupText();
    try {
      if (window.TripAndroid?.downloadText('丝路随行-58天手账.md', text, 'text/markdown;charset=utf-8')) return;
      const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = '丝路随行-58天手账.md';
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch {
      showBackup(button, text);
    }
  }

  function hidePresentation() {
    if (dialog.close && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
    previousFocus?.focus();
  }

  function present(button) {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'journal-dialog';
      dialog.setAttribute('aria-label', '留言·盖章展示卡');
      dialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          hidePresentation();
        }
      });
      document.body.append(dialog);
    }
    previousFocus = button;
    dialog.innerHTML = '<div class="journal-dialog-body"><button class="journal-dialog-close" type="button" ' +
      'data-journal-close>退出全屏</button>' + cardHTML() + '</div>';
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
    $('.journal-dialog-close', dialog).focus();
  }

  function finishPrint() {
    document.body.classList.remove('journal-printing');
    if (printSheet) printSheet.hidden = true;
  }

  function printCard() {
    if (window.TripAndroid?.isNative) {
      window.SilkloopNative.printPage(mode);
      return;
    }
    if (!printSheet) {
      printSheet = document.createElement('article');
      printSheet.className = 'journal-print-sheet';
      document.body.append(printSheet);
    }
    window.TripJournalPrintable.fill(printSheet, mode);
    printSheet.hidden = false;
    document.body.classList.add('journal-printing');
    try { window.print(); } catch { finishPrint(); }
  }

  document.addEventListener('input', event => {
    const field = event.target;
    if (!field.matches('[data-journal-note]')) return;
    save(field.dataset.journalNote, field.value);
    refreshStatus();
  });
  document.addEventListener('change', event => {
    const field = event.target;
    if (!field.matches('[data-journal-check]')) return;
    save(field.dataset.journalCheck, field.checked ? '1' : '');
    refreshStatus();
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.journalLanguage) {
      languageId = button.dataset.journalLanguage;
      updateCard();
    } else if (button.dataset.journalMode) {
      mode = button.dataset.journalMode;
      updateCard();
    } else if (button.hasAttribute('data-journal-present')) present(button);
    else if (button.hasAttribute('data-journal-close')) hidePresentation();
    else if (button.hasAttribute('data-journal-print')) printCard();
    else if (button.hasAttribute('data-journal-download')) download(button);
    else if (button.hasAttribute('data-journal-copy')) showBackup(button, backupText());
    else if (button.hasAttribute('data-journal-retry')) {
      if (pending.size) {
        for (const [key, value] of [...pending]) save(key, value);
      } else {
        save('probe', '');
      }
      refreshStatus();
    }
  });
  window.addEventListener('afterprint', finishPrint);

  window.TripJournal = { dayHTML, notesHTML, mount, refreshStatus, portableBackup, prepareBackup, mergeBackup };
})();
