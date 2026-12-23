/**
 * Native DSH-themed CSS for "模型额度":
 *   - Crisp 3-color SVG circular progress rings (emerald / amber / red)
 *   - Bottom-right collapsible floating card (`corner`)
 *   - Left sidebar footer collapsible card (`sidebar`)
 *   - Horizontally scrollable bottom status bar with wheel + arrow controls (`bottom`)
 *   - Standalone Settings page (`settings.section`)
 */

const STYLE_ID = 'dsh-quota-styles';

const CSS_TEXT = `
.dsh-q-ring {
  display: block;
  flex-shrink: 0;
}

@keyframes dsh-q-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.dsh-q-spin {
  animation: dsh-q-spin 850ms linear infinite;
}

@keyframes dsh-q-pulse {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
}

.dsh-q-dot-live {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #10b981;
  animation: dsh-q-pulse 900ms ease-in-out infinite;
  flex-shrink: 0;
}

.dsh-q-icon-btn {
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
  transition: background 120ms ease, color 120ms ease, opacity 140ms ease;
}

.dsh-q-icon-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-icon-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.dsh-q-card-refresh {
  opacity: 0;
}

.dsh-q-item:hover .dsh-q-card-refresh,
.dsh-q-item:focus-within .dsh-q-card-refresh,
.dsh-q-card-refresh[data-visible="true"] {
  opacity: 1;
}

.dsh-q-seg {
  display: inline-flex;
  flex-shrink: 0;
  padding: 2px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
}

.dsh-q-seg-btn {
  height: 20px;
  padding: 0 7px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #888);
  font: inherit;
  font-size: 11px;
  white-space: nowrap;
  cursor: pointer;
}

.dsh-q-seg-btn[data-active="true"] {
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  font-weight: 500;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
}

.dsh-q-pill {
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 500;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  color: var(--dsw-alias-label-secondary, #888);
  flex-shrink: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ── Shared Quota Item Card with Per-Window Circular Rings ────────────────── */
.dsh-q-item {
  padding: 9px 10px;
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-settings-card-fill, rgba(128, 128, 128, 0.05));
  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.15));
  font-variant-numeric: tabular-nums;
}

.dsh-q-item-compact {
  padding: 7px 8px;
  border-radius: var(--dsw-radius-md, 8px);
}

.dsh-q-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 7px;
}

.dsh-q-item-title {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-item-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-q-ring-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.dsh-q-ring-grid-compact {
  gap: 6px;
}

.dsh-q-win-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px 5px 6px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-module-platform, rgba(128, 128, 128, 0.05));
  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.14));
  flex: 0 0 auto;
  max-width: 100%;
  box-sizing: border-box;
}

.dsh-q-win-chip-selectable {
  cursor: pointer;
  user-select: none;
  padding: 5px 10px 5px 8px;
  transition: opacity 140ms ease, border-color 140ms ease, background 140ms ease;
}

.dsh-q-win-chip-selectable:hover {
  border-color: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.35));
}

.dsh-q-win-chip-selectable[data-checked="false"] {
  opacity: 0.45;
  background: transparent;
}

.dsh-q-win-check {
  width: 14px;
  height: 14px;
  margin: 0 1px 0 0;
  accent-color: var(--dsw-alias-button-primary-fill, #2563eb);
  cursor: pointer;
  flex-shrink: 0;
}

.dsh-q-win-chip-text {
  padding: 5px 10px;
  gap: 6px;
}

.dsh-q-win-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.dsh-q-win-line1 {
  display: flex;
  align-items: baseline;
  gap: 4px;
  line-height: 1.2;
}

.dsh-q-win-tag {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary, #888);
  white-space: nowrap;
}

.dsh-q-win-tag-strong {
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.25;
  color: var(--dsw-alias-label-primary, inherit);
  white-space: nowrap;
}

.dsh-q-win-val {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-win-line2 {
  font-size: 10.5px;
  line-height: 1.2;
  color: var(--dsw-alias-label-secondary, #888);
  white-space: nowrap;
}

/* ── Placement 1: Bottom-Right Collapsible Floating Card (corner) ─────────── */
.dsh-q-corner-wrap {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 9400;
  font-variant-numeric: tabular-nums;
}

.dsh-q-corner-pill {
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

.dsh-q-corner-pill:hover {
  border-color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.45));
}

.dsh-q-corner-pill-rings {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dsh-q-corner-card {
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

.dsh-q-card-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 9px 11px;
  border-bottom: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
}

.dsh-q-card-topbar-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
}

.dsh-q-card-topbar-title > span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
}

.dsh-q-card-topbar-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.dsh-q-card-scroll {
  padding: 9px 10px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.dsh-q-card-foot {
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
.dsh-q-sb-card {
  width: 100%;
  margin: 0 0 6px;
  border-radius: var(--dsw-radius-lg, 10px);
  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.18));
  background: var(--dsw-alias-settings-card-fill, rgba(128, 128, 128, 0.04));
  color: var(--dsw-alias-label-primary, inherit);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
}

.dsh-q-sb-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 6px 7px;
  cursor: pointer;
  user-select: none;
}

.dsh-q-sb-head .dsh-q-card-topbar-title {
  gap: 2px;
  font-size: 11.5px;
}

.dsh-q-sb-head .dsh-q-card-topbar-actions {
  gap: 2px;
}

.dsh-q-sb-head .dsh-q-icon-btn {
  width: 18px;
  height: 18px;
}

.dsh-q-sb-head .dsh-q-seg-btn {
  padding: 0 4.5px;
  font-size: 10.5px;
}

.dsh-q-sb-head:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.08));
}

.dsh-q-sb-body {
  padding: 0 7px 7px;
  max-height: 240px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dsh-q-sb-collapsed-btn {
  position: relative;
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

.dsh-q-sb-collapsed-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
  color: var(--dsw-alias-label-primary, inherit);
}

/* ── Placement 3: Scrollable Bottom Status Bar (bottom) ───────────────────── */
.dsh-q-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border-top: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.16));
  background: var(--dsw-alias-bg-base, var(--dsw-alias-bg-layer-1, transparent));
  color: var(--dsw-alias-label-secondary, #888);
  font-size: 11.5px;
  line-height: 1;
  user-select: none;
  font-variant-numeric: tabular-nums;
}

.dsh-q-bar-scroller-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  gap: 2px;
}

.dsh-q-bar-scroll-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm, 5px);
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  color: var(--dsw-alias-label-primary, inherit);
  cursor: pointer;
  flex-shrink: 0;
}

.dsh-q-bar-scroll-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.22));
}

.dsh-q-chips {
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

.dsh-q-chips::-webkit-scrollbar {
  display: none;
}

.dsh-q-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 26px;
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

.dsh-q-chip:hover,
.dsh-q-chip[data-active="true"] {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-chip-name {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-chip-win {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dsh-q-chip-win-meta {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
}

.dsh-q-chip-win-tag {
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-chip-win-reset {
  font-size: 10px;
  font-weight: 400;
  line-height: 1;
  color: var(--dsw-alias-label-tertiary, #888);
}

.dsh-q-chip-tag {
  font-size: 10.5px;
  color: var(--dsw-alias-label-tertiary, #888);
}

.dsh-q-chip-val {
  font-weight: 600;
  font-size: 11.5px;
  line-height: 1;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-sep {
  width: 1px;
  height: 12px;
  background: var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.22));
  flex-shrink: 0;
}

.dsh-q-bar-right {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.dsh-q-bar-time {
  font-size: 10.5px;
  color: var(--dsw-alias-label-tertiary, #888);
  margin-right: 4px;
}

.dsh-q-bar-right .dsh-q-icon-btn {
  width: 22px;
  height: 22px;
}

.dsh-q-popover {
  position: fixed;
  bottom: 38px;
  left: 12px;
  z-index: 9500;
  width: min(360px, calc(100vw - 24px));
  max-height: min(460px, calc(100vh - 64px));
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

.dsh-q-single-popover {
  position: fixed;
  bottom: 38px;
  z-index: 9500;
  width: max-content;
  min-width: 220px;
  max-width: min(380px, calc(100vw - 20px));
  border-radius: var(--dsw-radius-lg, 10px);
  background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, #1e1e1e));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-single-popover > .dsh-q-item {
  background: transparent;
}

.dsh-q-bar-menu {
  position: fixed;
  bottom: 38px;
  right: 10px;
  z-index: 9520;
  width: 228px;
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

.dsh-q-bar-menu-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dsh-q-bar-menu-label {
  color: var(--dsw-alias-label-secondary, #888);
  font-size: 11.5px;
}

.dsh-q-alias-input {
  height: 26px;
  width: 140px;
  padding: 0 8px;
  border-radius: var(--dsw-radius-sm, 6px);
  border: none;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12.5px;
  outline: none;
}

.dsh-q-alias-input:focus {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-focus-ring-color, #3b82f6) 35%, transparent);
}

.dsh-q-preview-box {
  margin-top: 8px;
  padding-left: 22px;
}

/* ── Standalone Settings Page (settings.section) ──────────────────────────── */
.dsh-q-page {
  display: flex;
  flex-direction: column;
  gap: 28px;
  padding: 8px 0;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-page-title {
  margin: 0 0 -4px;
  font-size: 18px;
  font-weight: 500;
  line-height: 28px;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.dsh-q-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.dsh-q-group-head-left {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.dsh-q-group-title {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 22px;
  color: var(--dsw-alias-label-primary, inherit);
}

.dsh-q-group-sub {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #888);
}

.dsh-q-card {
  border: 0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.2)));
  border-radius: var(--dsw-radius-xl, 16px);
  background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.04)));
  min-width: 0;
  padding: 0 16px;
}

.dsh-q-setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  padding: 16px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.16));
}

.dsh-q-setting-row:last-child {
  border-bottom: none;
}

.dsh-q-summary-expandable {
  cursor: pointer;
}

.dsh-q-chevron {
  display: inline-flex;
  align-items: center;
  transition: transform 160ms ease;
}

.dsh-q-chevron-open {
  transform: rotate(180deg);
}

.dsh-q-row-meta {
  min-width: 160px;
  flex: 1 1 220px;
}

.dsh-q-row-title {
  font-size: 14px;
  font-weight: 400;
  line-height: 20px;
  color: var(--dsw-alias-label-primary, inherit);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.dsh-q-row-desc {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #888);
  margin-top: 4px;
}

.dsh-q-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.dsh-q-toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  user-select: none;
  font-size: 13.5px;
}

.dsh-q-toggle input[type="checkbox"] {
  width: 15px;
  height: 15px;
  accent-color: var(--dsw-alias-button-primary-fill, #2563eb);
  cursor: pointer;
}

/* Native pill toggle switch */
.dsh-q-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 36px;
  height: 20px;
  cursor: pointer;
  flex-shrink: 0;
}

.dsh-q-switch input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.dsh-q-switch-track {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.32));
  transition: background 160ms ease;
}

.dsh-q-switch-thumb {
  position: absolute;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  transition: transform 160ms ease;
}

.dsh-q-switch input:checked + .dsh-q-switch-track {
  background: var(--dsw-alias-button-primary-fill, #2563eb);
}

.dsh-q-switch input:checked ~ .dsh-q-switch-thumb {
  transform: translateX(16px);
}

.dsh-q-switch input:disabled + .dsh-q-switch-track {
  opacity: 0.45;
  cursor: not-allowed;
}

.dsh-q-select {
  height: 34px;
  min-width: 120px;
  padding: 0 28px 0 12px;
  border-radius: var(--dsw-radius-md, 10px);
  border: none;
  background-color: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1));
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 16 16' fill='none' stroke='%23888888' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  appearance: none;
  -webkit-appearance: none;
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  outline: none;
}

.dsh-q-select:focus-visible {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-focus-ring-color, #3b82f6) 35%, transparent);
}

.dsh-q-select:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.dsh-q-input {
  height: 32px;
  padding: 0 10px;
  border-radius: var(--dsw-radius-md, 8px);
  border: none;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1));
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12.5px;
  outline: none;
  min-width: 220px;
  flex: 1 1 220px;
}

.dsh-q-input:focus {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-focus-ring-color, #3b82f6) 35%, transparent);
}

.dsh-q-btn {
  height: 30px;
  padding: 0 12px;
  border-radius: var(--dsw-radius-md, 8px);
  border: none;
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1));
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.dsh-q-btn-sm {
  height: 26px;
  padding: 0 9px;
  font-size: 12px;
}

.dsh-q-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover-solid, rgba(128, 128, 128, 0.18));
}

.dsh-q-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dsh-q-btn-primary {
  background: var(--dsw-alias-button-primary-fill, #2563eb);
  color: var(--dsw-alias-label-primary-foreground, #fff);
}

.dsh-q-btn-primary:hover:not(:disabled) {
  background: var(--dsw-alias-button-primary-hover, #1d4ed8);
}

.dsh-q-item-row {
  padding: 14px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.16));
}

.dsh-q-item-row:last-child {
  border-bottom: none;
}

.dsh-q-empty-row {
  padding: 16px 0;
  font-size: 13px;
  color: var(--dsw-alias-label-secondary, #888);
}

.dsh-q-prov-desc {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, #888);
  margin-top: 3px;
}

.dsh-q-prov-edit {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 0.5px dashed var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2));
}

.dsh-q-status-err {
  color: var(--dsw-alias-state-error-primary, #dc2626);
}

.dsh-q-error-text {
  padding: 8px 12px;
  border-radius: var(--dsw-radius-md, 8px);
  font-size: 12px;
  color: var(--dsw-alias-state-error-primary, #dc2626);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 10%, transparent);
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
