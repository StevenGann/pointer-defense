import { t } from '../i18n/index.ts';
import type { HelpPage } from '../content/help.ts';
import { parseHelpMarkdown } from './helpMarkdown.ts';

/** Native controls and reflowing text keep topics readable independently of the board scale. */
export function createHelpReader(host: HTMLElement, topics: () => HelpPage[], current: () => string | null) {
  const button = document.createElement('button');
  button.id = 'help-reader-button';
  button.hidden = true;
  button.textContent = t('screen.help.readerIcon');
  button.title = t('screen.help.reader');
  button.setAttribute('aria-label', button.title);

  const dialog = document.createElement('dialog');
  dialog.id = 'help-reader';
  dialog.setAttribute('aria-label', t('screen.help.title'));
  const controls = document.createElement('div');
  const select = document.createElement('select');
  select.setAttribute('aria-label', t('screen.help.nav.contents'));
  const close = document.createElement('button');
  close.textContent = t('shell.confirm.close');
  close.onclick = () => dialog.close();
  controls.append(select, close);
  const article = document.createElement('article');
  article.tabIndex = 0;
  dialog.append(controls, article);
  host.append(button, dialog);

  function show(page: HelpPage): void {
    const heading = document.createElement('h1');
    heading.textContent = page.title;
    article.replaceChildren(heading);
    for (const block of parseHelpMarkdown(page.body)) {
      if (block.kind === 'table') {
        const table = document.createElement('table');
        const header = table.createTHead().insertRow();
        for (const label of block.header) {
          const th = document.createElement('th');
          th.textContent = label;
          header.append(th);
        }
        const body = table.createTBody();
        for (const row of block.rows) {
          const tr = body.insertRow();
          for (const cell of row) tr.insertCell().textContent = cell.map(r => r.text).join('');
        }
        article.append(table);
      } else {
        const line = document.createElement(block.kind === 'heading' ? 'h2' : 'p');
        line.textContent = (block.kind === 'bullet' ? '• ' : '') + block.runs.map(r => r.text).join('');
        article.append(line);
      }
    }
    article.scrollTop = 0;
  }

  button.addEventListener('keydown', e => {
    if (e.key.toLowerCase() === 'enter' || e.key === ' ') e.stopPropagation();
  });
  button.onclick = () => {
    const pages = topics();
    select.replaceChildren(...pages.map(page => new Option(page.title, page.id)));
    const page = pages.find(p => p.id === current()) ?? pages[0];
    select.value = page.id;
    select.onchange = () => show(pages[select.selectedIndex]);
    show(page);
    dialog.showModal();
  };
  // Keep native keyboard navigation and Escape inside the modal.
  dialog.addEventListener('keydown', e => e.stopPropagation());
  return { button, dialog };
}
