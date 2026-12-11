(() => {
  'use strict';

  const bridge = window.SilkloopNative;
  const isNative = typeof bridge?.getAppVersion === 'function';
  const format = 'silkloop-2027-android-migration/v1';
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const backupName = () => '丝路随行-App迁移备份-' + new Date().toISOString().slice(0, 10) + '.json';

  function downloadText(name, content, type) {
    if (!isNative) return false;
    bridge.saveOrShareText(name, content, type);
    return true;
  }

  function downloadBlob(blob, name, report = message => bridge.toast?.(message)) {
    if (!isNative) return false;
    const type = blob.type || 'application/octet-stream';
    const textual = /^(text\/|application\/(?:json|xml)(?:[;\s]|$))/i.test(type);
    const work = textual
      ? blob.text().then(text => bridge.saveOrShareText(name, text, type))
      : blob.arrayBuffer().then(buffer => {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let start = 0; start < bytes.length; start += 32768) {
          binary += String.fromCharCode(...bytes.subarray(start, start + 32768));
        }
        return bridge.saveOrShareBase64(name, btoa(binary), type);
      });
    work.catch(() => report('打开系统保存面板失败，请重试。'));
    return true;
  }

  function mobileEntry() {
    return isNative
      ? '<section class="day-highlights android-app-controls" aria-label="安卓应用">' +
        '<strong>安卓应用</strong> · 资源版本 <span data-android-version></span>' +
        '<div class="travel-tools"><button class="primary-button" type="button" data-android-check>检查热更新</button>' +
        '<button class="soft-button" type="button" data-android-migrate>迁移与备份</button>' +
        '<button class="soft-button" type="button" data-android-reset>回退内置版本</button></div></section>'
      : '';
  }

  function makeBackup() {
    return {
      format,
      exportedAt: new Date().toISOString(),
      progress: window.TripPocket.getPublicBackup(),
      ledger: window.TripLedgerStore.portableBackup(),
      journal: window.TripJournal.portableBackup()
    };
  }

  async function importBackup(file) {
    if (!file || file.size > 20 * 1024 * 1024) throw Error('请选择 20 MB 以内的丝路随行备份。');
    const source = (await file.text()).replace(/^\uFEFF/, '');
    const markdown = /^# 丝路随行 · 58 天手账\r?\n/.test(source);
    const csv = /\.csv$/i.test(file.name || '');
    const data = markdown || csv ? null : JSON.parse(source);
    let progress, ledger, journal;
    if (markdown) journal = window.TripJournal.prepareBackup(source);
    else if (csv) ledger = window.TripLedgerStore.prepareBackup(window.TripLedgerCore.parseCSV(source));
    else if (data?.format === format) {
      progress = window.TripPocket.preparePublicBackup(data.progress);
      ledger = window.TripLedgerStore.prepareBackup(data.ledger);
      journal = window.TripJournal.prepareBackup(data.journal);
    } else if (data?.format === 'silkloop-2027-trip/v1') {
      progress = window.TripPocket.preparePublicBackup(data);
    } else if (Array.isArray(data?.records)) {
      ledger = window.TripLedgerStore.prepareBackup(data);
    } else if (data?.format === 'silkloop-journal/v1') {
      journal = window.TripJournal.prepareBackup(data);
    } else {
      throw Error('备份格式无法识别。加密备份请从“恢复加密备份”验证口令。');
    }

    const results = [];
    if (ledger) results.push('账本新增 ' + await window.TripLedgerStore.mergeBackup(ledger) + ' 笔');
    if (progress) results.push('补入打卡与清单 ' + window.TripPocket.mergePublicBackup(progress) + ' 项');
    if (journal) {
      const result = window.TripJournal.mergeBackup(journal);
      window.TripPocket.refreshJournal();
      results.push('手账新增 ' + result.notes + ' 日，收集勾选新增 ' + result.checks + ' 项');
      if (result.pending) throw Error('有手账暂存在当前页面。请留在此页，在手账中重试保存或先导出备份。');
    }
    return results.join('，') + '。同编号的本机记录保留。';
  }

  function mount() {
    document.body.insertAdjacentHTML('beforeend',
      '<dialog id="android-migration" class="help-dialog" aria-labelledby="android-migration-title">' +
      '<div class="dialog-top"><h2 id="android-migration-title">迁移与备份</h2>' +
      '<button class="icon-button" data-close="android-migration" aria-label="关闭">×</button></div>' +
      '<div class="help-content"><p>先在原来记账的浏览器或离线文件中导出，再把文件带到 App 导入。</p>' +
      '<p class="minor">迁移包包含账本、每日一句、收集勾选和公开进度，为明文文件，请自己保管。' +
      '酒店、私人备忘和票夹由加密区恢复。票据原件需要单独带到新设备。</p>' +
      '<div class="help-actions"><button class="primary-button" type="button" data-android-export>导出 App 迁移备份</button>' +
      '<label class="soft-button file-label">选择备份文件<input type="file" data-android-import ' +
      'accept=".json,.md,.csv,application/json,text/markdown,text/csv"></label></div>' +
      '<p class="minor">也支持导入旧版手账 Markdown、账本 JSON 或 CSV、公开清单 JSON。' +
      '旧版手账 Markdown 只包含文字。</p><p class="saved-state" role="status" aria-live="polite" data-android-import-status></p>' +
      '<button class="soft-button" type="button" data-android-private>恢复加密备份</button></div></dialog>');

    const dialog = $('#android-migration');
    const status = $('[data-android-import-status]', dialog);
    if (isNative) {
      document.addEventListener('click', async event => {
        if (event.defaultPrevented) return;
        const link = event.target.closest('a[download][href]');
        if (!link || !link.href.startsWith(location.origin + '/web/')) return;
        event.preventDefault();
        try {
          const response = await fetch(link.href);
          if (!response.ok) throw Error('download');
          downloadBlob(await response.blob(), link.download || new URL(link.href).pathname.split('/').at(-1));
        } catch {
          bridge.toast?.('未能打开这份离线文件，请重试。');
        }
      });
    }
    document.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-android-check')) bridge.checkUpdate();
      if (button.hasAttribute('data-android-reset')) bridge.resetBundle();
      if (button.hasAttribute('data-android-migrate')) {
        const help = $('#help-dialog');
        if (help?.open) help.close();
        dialog.showModal();
      }
      if (button.hasAttribute('data-android-private')) {
        dialog.close();
        window.TripPocket.setView('vault');
        const restore = $('#vault-view [data-pv-restore]');
        const details = restore?.closest('details');
        if (details) details.open = true;
        restore?.scrollIntoView({block: 'center'});
      }
      if (button.hasAttribute('data-android-export')) {
        const name = backupName();
        const contents = JSON.stringify(makeBackup(), null, 2);
        try {
          if (!downloadText(name, contents, 'application/json')) {
            const url = URL.createObjectURL(new Blob([contents], {type: 'application/json'}));
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = name;
            document.body.append(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
          }
        } catch {
          status.textContent = '备份导出失败，请重试。';
        }
      }
    });
    const input = $('[data-android-import]', dialog);
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      input.disabled = true;
      status.textContent = '正在校验并合并…';
      try {
        status.textContent = await importBackup(file);
      } catch (error) {
        status.textContent = '导入未完成。' + (error instanceof SyntaxError ? '请选择有效的备份文件。' : error.message);
      } finally {
        input.value = '';
        input.disabled = false;
      }
    });
  }

  window.TripAndroid = {isNative, mount, mobileEntry, downloadText, downloadBlob, importBackup};
})();
