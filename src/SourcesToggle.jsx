import React, { useState } from 'react';
import { t } from './i18n.mjs';

// Fontes/referências/atribuições: fora da tela em repouso, atrás de um
// botão discreto — quem quiser ver, clica. O crédito continua existindo
// e acessível num clique; só não fica jogado na cara de quem só quer
// usar o app. Não persiste aberto: trocou de aba/reabriu, fecha.
export default function SourcesToggle({ label, children }) {
  const buttonLabel = label ?? t('Fontes', 'Sources');
  const [open, setOpen] = useState(false);
  return (
    <div className="sources-toggle">
      <button
        type="button"
        className="sources-btn"
        aria-expanded={open}
        aria-label={t(`${buttonLabel} — fontes e referências`, `${buttonLabel} — sources and references`)}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
        </svg>
        {buttonLabel}
        <span className="build-tree-tool-tip" role="tooltip">{t('Fontes e referências', 'Sources and references')}</span>
      </button>
      {open && <div className="sources-panel">{children}</div>}
    </div>
  );
}
