// Renders the guided tour (page.dc.html) into #app. React is loaded through the import map in
// index.html; if anything here fails, index.html shows the static page kept in <noscript>.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { loadPage } from './dc.js';

try {
  const source = await (await fetch('page.dc.html')).text();
  const { head, Page } = loadPage(source);
  // Styles from the page's <helmet>; fonts are linked from index.html.
  const holder = document.createElement('template');
  holder.innerHTML = head;
  holder.content.querySelectorAll('style').forEach((s) => document.head.appendChild(s));
  createRoot(document.getElementById('app')).render(createElement(Page));
} catch (err) {
  console.error(err);
  window.wfFallback();
}
