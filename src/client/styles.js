/**
 * Native DSH-themed CSS for "模型余量":
 *   - Crisp colored SVG circular progress rings (emerald / blue / amber / red)
 *   - Bottom-right collapsible overview card (`corner`)
 *   - Left sidebar footer collapsible card (`sidebar`)
 *   - Horizontally scrollable bottom status bar with wheel + arrow controls (`bottom`)
 *   - Standalone Settings page (`settings.section`)
 */

const STYLE_ID = 'dsh-model-quota-styles';

const CSS_TEXT = `
.dsh-mq-ring {
  display: block;
  flex-shrink: 0;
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
  background: #3b82f6;
  animation: dsh-mq-pulse 900ms ease-in-out infinite;
  flex-shrink: 0;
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
  flex-shrink: 0;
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

.dsh-mq-text-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 7px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.2));
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #888);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
}

.dsh-mq-text-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-text-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dsh-mq-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
}

.dsh-mq-seg-btn {
  height: 20px;
  padding: 0 7px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #888);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.dsh-mq-seg-btn[data-active="true"] {
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  font-weight: 500;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
}

.dsh-mq-pill {
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 500;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  color: var(--dsw-alias-label-secondary, #888);
  flex-shrink: 0;
}

/* ── Shared Quota Item Card with Per-Window Circular Rings ────────────────── */
.dsh-mq-item {
  padding: 9px 10px;
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-settings-card-fill, rgba(128, 128, 128, 0.05));
  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.15));
  font-variant-numeric: tabular-nums;
}

.dsh-mq-item-compact {
  padding: 7px 8px;
  border-radius: var(--dsw-radius-md, 8px);
}

.dsh-mq-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 7px;
}

.dsh-mq-item-title {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-item-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-mq-ring-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.dsh-mq-ring-grid-compact {
  gap: 6px;
}

.dsh-mq-win-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 4px 5px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-module-platform, rgba(128, 128, 128, 0.05));
  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.14));
  min-width: 0;
}

.dsh-mq-win-chip-text {
  padding: 5px 8px;
  gap: 6px;
}

.dsh-mq-win-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.dsh-mq-win-line1 {
  display: flex;
  align-items: baseline;
  gap: 4px;
  line-height: 1.2;
}

.dsh-mq-win-tag {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, #888);
}

.dsh-mq-win-tag-strong {
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.2;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-win-val {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-win-line2 {
  font-size: 10.5px;
  line-height: 1.2;
  color: var(--dsw-alias-label-secondary, #888);
  white-space: nowrap;
}

/* ── Placement 1: Bottom-Right Collapsible Overview Card (corner) ─────────── */
.dsh-mq-corner-wrap {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 9400;
  font-variant-numeric: tabular-nums;
}

.dsh-mq-corner-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 10px 0 9px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.28));
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, #1e1e1e));
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.dsh-mq-corner-pill:hover {
  border-color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.45));
}

.dsh-mq-corner-pill-rings {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dsh-mq-corner-card {
  width: min(350px, calc(100vw - 32px));
  max-height: min(460px, calc(100vh - 96px));
  display: flex;
  flex-direction: column;
  border-radius: var(--dsw-radius-xl, 12px);
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, #1e1e1e));
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.26));
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
  color: var(--dsw-alias-label-primary, inherit);
  overflow: hidden;
}

.dsh-mq-card-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 9px 11px;
  border-bottom: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
}

.dsh-mq-card-topbar-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
}

.dsh-mq-card-topbar-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dsh-mq-card-scroll {
  padding: 9px 10px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.dsh-mq-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 10px;
  border-top: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, #888);
}

/* ── Placement 2: Left Sidebar Footer Card (sidebar) ──────────────────────── */
.dsh-mq-sb-card {
  width: 100%;
  margin: 0 0 6px;
  border-radius: var(--dsw-radius-lg, 10px);
  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.18));
  background: var(--dsw-alias-settings-card-fill, rgba(128, 128, 128, 0.04));
  color: var(--dsw-alias-label-primary, inherit);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
}

.dsh-mq-sb-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 7px 9px;
  cursor: pointer;
  user-select: none;
}

.dsh-mq-sb-head:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.08));
}

.dsh-mq-sb-body {
  padding: 0 7px 7px;
  max-height: 240px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dsh-mq-sb-collapsed-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: none;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #888);
  cursor: pointer;
}

.dsh-mq-sb-collapsed-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  color: var(--dsw-alias-label-primary, inherit);
}

/* ── Placement 3: Scrollable Bottom Status Bar (bottom) ───────────────────── */
.dsh-mq-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border-top: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
  background: var(--dsw-alias-bg-base, var(--dsw-alias-bg-layer-1, transparent));
  color: var(--dsw-alias-label-secondary, #888);
  font-size: 11.5px;
  line-height: 1;
  user-select: none;
  font-variant-numeric: tabular-nums;
}

.dsh-mq-bar-scroller-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  gap: 2px;
}

.dsh-mq-bar-scroll-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm, 5px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  color: var(--dsw-alias-label-primary, inherit);
  cursor: pointer;
  flex-shrink: 0;
}

.dsh-mq-bar-scroll-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.22));
}

.dsh-mq-chips {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  flex: 1 1 auto;
  overflow-x: auto;
  overflow-y: hidden;
  scroll-behavior: smooth;
  scrollbar-width: none;
}

.dsh-mq-chips::-webkit-scrollbar {
  display: none;
}

.dsh-mq-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, inherit);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
  flex-shrink: 0;
}

.dsh-mq-chip:hover,
.dsh-mq-chip[data-active="true"] {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-chip-name {
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-chip-win {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.dsh-mq-chip-tag {
  font-size: 10.5px;
  color: var(--dsw-alias-label-tertiary, #888);
}

.dsh-mq-chip-val {
  font-weight: 600;
  font-size: 11.5px;
}

.dsh-mq-sep {
  width: 1px;
  height: 12px;
  background: var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.22));
  flex-shrink: 0;
}

.dsh-mq-bar-right {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.dsh-mq-bar-time {
  font-size: 10.5px;
  color: var(--dsw-alias-label-tertiary, #888);
  margin-right: 4px;
}

.dsh-mq-bar-right .dsh-mq-icon-btn {
  width: 20px;
  height: 20px;
}

.dsh-mq-popover {
  position: fixed;
  bottom: 38px;
  left: 12px;
  z-index: 9500;
  width: min(420px, calc(100vw - 24px));
  max-height: min(500px, calc(100vh - 64px));
  display: flex;
  flex-direction: column;
  border-radius: var(--dsw-radius-xl, 12px);
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, #1e1e1e));
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25));
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.24);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 12.5px;
  overflow: hidden;
}

.dsh-mq-single-popover {
  position: fixed;
  bottom: 36px;
  z-index: 9500;
  width: max-content;
  min-width: 220px;
  max-width: min(380px, calc(100vw - 20px));
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, #1e1e1e));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-mq-single-popover > .dsh-mq-item {
  background: transparent;
}

.dsh-mq-bar-menu {
  position: fixed;
  bottom: 36px;
  right: 10px;
  z-index: 9520;
  width: 224px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-radius: var(--dsw-radius-xl, 12px);
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, #1e1e1e));
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.26));
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.24);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 12px;
}

.dsh-mq-bar-menu-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dsh-mq-bar-menu-label {
  color: var(--dsw-alias-label-secondary, #888);
  font-size: 11.5px;
}

.dsh-mq-bar-menu-divider {
  height: 1px;
  background: var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.18));
  margin: 2px 0;
}

.dsh-mq-bar-menu-more {
  width: 100%;
  height: 26px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
}

.dsh-mq-bar-menu-more:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
}

.dsh-mq-alias-input {
  height: 24px;
  width: 120px;
  padding: 0 7px;
  border-radius: var(--dsw-radius-sm, 6px);
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25));
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, transparent));
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 11.5px;
  outline: none;
}

.dsh-mq-alias-input:focus {
  border-color: var(--dsw-focus-ring-color, #3b82f6);
}

.dsh-mq-preview-box {
  margin-top: 8px;
  padding-left: 22px;
}

/* ── Standalone Settings Page (settings.section) ──────────────────────────── */
.dsh-mq-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 13px;
  line-height: 1.5;
}

.dsh-mq-card {
  padding: 16px 18px;
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.06)));
  border: 1px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.2)));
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
  margin-top: 10px;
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
  gap: 7px;
  margin-top: 8px;
}

.dsh-mq-prov-item {
  padding: 9px 11px;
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

.dsh-mq-win-toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin-top: 7px;
  padding-left: 22px;
}

.dsh-mq-error-text {
  font-size: 11.5px;
  color: #ef4444;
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
