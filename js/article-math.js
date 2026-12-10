const scrollEquations = document.currentScript.hasAttribute('data-scroll-equations');

window.MathJax = {
  tex: {
    macros: {
      vec: ['\\mathbf{#1}', 1],
      E: '\\mathbb{E}',
      infdiv: ['D(#1\\;\\|\\;#2)', 2]
    }
  },
  output: {
    displayAlign: 'left',
    displayOverflow: scrollEquations ? 'overflow' : 'linebreak',
    linebreaks: { inline: !scrollEquations, width: '100%' }
  },
  startup: {
    pageReady() {
      return MathJax.startup.defaultPageReady().then(() => {
        const article = document.querySelector('.article-page');
        const equations = article.querySelectorAll('.equation, .long-formula');
        function markScrollable() {
          for (const equation of equations) {
            const wide = equation.clientWidth > 0 && equation.scrollWidth > equation.clientWidth + 2;
            equation.classList.toggle('scrollable', wide);
            if (wide) {
              equation.setAttribute('tabindex', '0');
              equation.setAttribute('role', 'region');
              equation.setAttribute('aria-label', 'Equation, scroll horizontally');
            } else {
              equation.removeAttribute('tabindex');
              equation.removeAttribute('role');
              equation.removeAttribute('aria-label');
            }
          }
        }
        markScrollable();
        document.fonts.ready.then(markScrollable);
        let width = article.clientWidth;
        let pending;
        function reflow() {
          if (scrollEquations) {
            markScrollable();
            return;
          }
          clearTimeout(pending);
          pending = setTimeout(() => {
            // Re-measure the line width after rotation or opening a derivation.
            const metrics = MathJax._.core.MathItem.STATE.METRICS;
            MathJax.startup.document.rerenderPromise(metrics).then(markScrollable);
          }, 100);
        }
        new ResizeObserver(() => {
          if (width !== article.clientWidth) {
            width = article.clientWidth;
            reflow();
          }
        }).observe(article);
        article.addEventListener('toggle', event => {
          if (event.target.matches('details[open]')) reflow();
        }, true);
      });
    }
  }
};
