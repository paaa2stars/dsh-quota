/**
 * Native DSH-themed CSS for the slim `shell.bottom` quota status bar,
 * anchored detail popover, and Settings -> Models card.
 */

const STYLE_ID = 'dsh-model-quota-styles';

const CSS_TEXT = `
/* ── Always-visible native bottom status bar (shell.bottom) ──────────────── */
.dsh-mq-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 28px;
  padding: 0 12px;
  border-top: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
  background: var(--dsw-alias-bg-base, var(--dsw-alias-bg-layer-1, transparent));
  color: var(--dsw-alias-label-secondary, #888);
  font-size: 11.5px;
  line-height: 1;
  user-select: none;
  font-variant-numeric: tabular-nums;
}

.dsh-mq-chips {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  flex: 1 1 auto;
  overflow-x: auto;
  scrollbar-width: none;
}

.dsh-mq-chips::-webkit-scrollbar {
  display: none;
}

.dsh-mq-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 22px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, inherit);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 120ms ease, color 120ms ease;
}

.dsh-mq-chip:hover,
.dsh-mq-chip[data-active="true"] {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-chip-name {
  font-weight: 500;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-chip-val {
  font-weight: 500;
}

.dsh-mq-chip-sub {
  color: var(--dsw-alias-label-tertiary, #888);
  font-size: 11px;
}

.dsh-mq-microbar {
  width: 26px;
  height: 3.5px;
  border-radius: 999px;
  background: var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.22));
  overflow: hidden;
  flex-shrink: 0;
}

.dsh-mq-microbar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 260ms ease;
  background: var(--dsw-alias-state-success-primary, #10b981);
}

.dsh-mq-microbar-fill[data-tone="warn"] {
  background: var(--dsw-alias-state-warn-label, #f59e0b);
}

.dsh-mq-microbar-fill[data-tone="danger"] {
  background: var(--dsw-alias-state-error-primary, #ef4444);
}

.dsh-mq-val-warn {
  color: var(--dsw-alias-state-warn-label, #f59e0b);
}

.dsh-mq-val-danger {
  color: var(--dsw-alias-state-error-primary, #ef4444);
}

.dsh-mq-sep {
  width: 1px;
  height: 11px;
  background: var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.2));
  flex-shrink: 0;
}

.dsh-mq-bar-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.dsh-mq-updated {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, #888);
}

.dsh-mq-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #888);
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}

.dsh-mq-icon-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-icon-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@keyframes dsh-mq-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.dsh-mq-spin {
  animation: dsh-mq-spin 850ms linear infinite;
}

@keyframes dsh-mq-pulse {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
}

.dsh-mq-dot-live {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--dsw-alias-state-business-primary, #3b82f6);
  animation: dsh-mq-pulse 900ms ease-in-out infinite;
  flex-shrink: 0;
}

/* ── Anchored Detail Popover ──────────────────────────────────────────────── */
.dsh-mq-popover {
  position: fixed;
  bottom: 36px;
  left: 12px;
  z-index: 9500;
  width: min(440px, calc(100vw - 24px));
  max-height: min(520px, calc(100vh - 64px));
  display: flex;
  flex-direction: column;
  border-radius: var(--dsw-radius-xl, 12px);
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, #1e1e1e));
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25));
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.24);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
}

.dsh-mq-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
}

.dsh-mq-pop-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-pop-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dsh-mq-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
}

.dsh-mq-seg-btn {
  height: 22px;
  padding: 0 8px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #888);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}

.dsh-mq-seg-btn[data-active="true"] {
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  font-weight: 500;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
}

.dsh-mq-pop-body {
  padding: 10px 14px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dsh-mq-group {
  padding: 10px 12px;
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-settings-card-fill, rgba(128, 128, 128, 0.05));
  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.15));
}

.dsh-mq-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.dsh-mq-group-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  font-size: 12.5px;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-pill {
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 500;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  color: var(--dsw-alias-label-secondary, #888);
}

.dsh-mq-win-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.dsh-mq-win-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dsh-mq-win-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.dsh-mq-win-label {
  color: var(--dsw-alias-label-secondary, #888);
  font-size: 12px;
}

.dsh-mq-win-meta {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
}

.dsh-mq-win-reset {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, #888);
}

.dsh-mq-win-pct {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-bar-track {
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.2));
  overflow: hidden;
}

.dsh-mq-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 260ms ease;
  background: var(--dsw-alias-state-success-primary, #10b981);
}

.dsh-mq-bar-fill[data-tone="warn"] {
  background: var(--dsw-alias-state-warn-label, #f59e0b);
}

.dsh-mq-bar-fill[data-tone="danger"] {
  background: var(--dsw-alias-state-error-primary, #ef4444);
}

.dsh-mq-pop-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 14px;
  border-top: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
  font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, #888);
}

/* ── Settings -> Models Card ──────────────────────────────────────────────── */
.dsh-mq-card {
  margin-top: 20px;
  padding: 16px 18px;
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.06)));
  border: 1px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.2)));
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 13px;
  line-height: 1.5;
}

.dsh-mq-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.dsh-mq-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.dsh-mq-card-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #888);
}

.dsh-mq-section {
  padding: 10px 0;
  border-top: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
}

.dsh-mq-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.dsh-mq-row + .dsh-mq-row {
  margin-top: 8px;
}

.dsh-mq-toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  user-select: none;
  font-size: 12.5px;
}

.dsh-mq-toggle input[type="checkbox"] {
  width: 15px;
  height: 15px;
  accent-color: var(--dsw-alias-button-primary-fill, #2563eb);
  cursor: pointer;
}

.dsh-mq-select,
.dsh-mq-input {
  height: 30px;
  padding: 0 10px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.28));
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, transparent));
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12.5px;
  outline: none;
}

.dsh-mq-input {
  min-width: 220px;
  flex: 1 1 220px;
}

.dsh-mq-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25));
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.dsh-mq-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
}

.dsh-mq-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dsh-mq-btn-primary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill, #2563eb);
  color: var(--dsw-alias-label-primary-foreground, #fff);
}

.dsh-mq-prov-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}

.dsh-mq-prov-item {
  padding: 8px 10px;
  border-radius: var(--dsw-radius-md, 8px);
  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.15));
  background: var(--dsw-alias-bg-module-platform, transparent);
}

.dsh-mq-prov-desc {
  font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, #888);
  margin-top: 2px;
}

.dsh-mq-prov-edit {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.18));
}

.dsh-mq-error-text {
  font-size: 11.5px;
  color: var(--dsw-alias-state-error-primary, #ef4444);
}
`;

export function ensureStyles() {
  if (typeof document === 'undefined') return () => {};
  let el = document.getElementById(STYLE_ID);
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = CSS_TEXT;
    document.head.appendChild(el);
  }
  return () => {
    const existing = document.getElementById(STYLE_ID);
    if (existing) existing.remove();
  };
}
