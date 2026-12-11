(() => {
  'use strict';

  function fill(root, mode, isolated = false) {
    const postal = mode === 'postal';
    const key = postal ? 'printPostal' : 'printGreeting';
    const languages = window.TripJournalCopy.filter(language => language[key]);
    const title = document.createElement(isolated ? 'h1' : 'h2');
    title.textContent = postal ? '询问邮戳' : '请人留言';
    root.replaceChildren(title);
    for (const language of languages) {
      const section = document.createElement('section');
      const heading = document.createElement(isolated ? 'h2' : 'h3');
      const paragraph = document.createElement('p');
      for (const node of [heading, paragraph]) {
        node.lang = language.lang;
        node.dir = language.dir;
      }
      heading.textContent = language.label;
      paragraph.textContent = language[key];
      section.append(heading, paragraph);
      root.append(section);
    }
    return languages.length === 4;
  }

  window.TripJournalPrintable = { fill };
  const root = document.querySelector('[data-journal-print-root]');
  if (root && fill(root, new URLSearchParams(location.search).get('mode'), true)) {
    document.documentElement.dataset.printReady = 'true';
  }
})();
