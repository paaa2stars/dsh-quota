/**
 * Crisp SVG circular progress ring gauges (with centered integer) & unified SVG icons for "模型额度".
 */

import {
  displayPct,
  displayWindowLabel,
  formatResetLabel,
  healthLevelOfWindow,
  ringColorOfLevel,
} from './api.js';
import { localizeHostMessage, localizeWindowText, t } from './i18n.js';

export function RefreshIcon(React, spinning, size = 13) {
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      className: spinning ? 'dsh-q-spin' : undefined,
      'aria-hidden': 'true',
    },
    React.createElement('path', { d: 'M13.5 8a5.5 5.5 0 1 1-1.4-3.65' }),
    React.createElement('path', { d: 'M13.5 2.5v2.8h-2.8' }),
  );
}

export function ChevronIcon(React, direction = 'down', size = 13) {
  const rot =
    direction === 'up' ? 180 : direction === 'left' ? 90 : direction === 'right' ? -90 : 0;
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      style: rot ? { transform: `rotate(${rot}deg)` } : undefined,
      'aria-hidden': 'true',
    },
    React.createElement('path', { d: 'M4 6l4 4 4-4' }),
  );
}

export function CloseIcon(React, size = 12) {
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
    },
    React.createElement('path', { d: 'M4 4l8 8' }),
    React.createElement('path', { d: 'M12 4l-8 8' }),
  );
}

export function ArrowUpIcon(React, size = 12) {
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
    },
    React.createElement('path', { d: 'M8 12.5v-9' }),
    React.createElement('path', { d: 'M4.5 7 8 3.5 11.5 7' }),
  );
}

export function ArrowDownIcon(React, size = 12) {
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
    },
    React.createElement('path', { d: 'M8 3.5v9' }),
    React.createElement('path', { d: 'M4.5 9 8 12.5 11.5 9' }),
  );
}

export function EditIcon(React, size = 12) {
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
    },
    React.createElement('path', { d: 'M11.3 2.5a1.5 1.5 0 0 1 2.2 2.2L5.6 12.6 2.5 13.5l.9-3.1 7.9-7.9Z' }),
  );
}

export function MoreIcon(React, size = 13) {
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'currentColor',
      'aria-hidden': 'true',
    },
    React.createElement('circle', { cx: 3.5, cy: 8, r: 1.25 }),
    React.createElement('circle', { cx: 8, cy: 8, r: 1.25 }),
    React.createElement('circle', { cx: 12.5, cy: 8, r: 1.25 }),
  );
}

export function GearIcon(React, size = 13) {
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.4,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
    },
    React.createElement('circle', { cx: 8, cy: 8, r: 2.2 }),
    React.createElement('path', {
      d: 'M6.7 2.2h2.6l.35 1.55c.4.14.78.34 1.12.58l1.5-.52 1.3 2.25-1.18 1.02c.05.3.08.6.08.92s-.03.62-.08.92l1.18 1.02-1.3 2.25-1.5-.52c-.34.24-.72.44-1.12.58L9.3 13.8H6.7l-.35-1.55a4.8 4.8 0 0 1-1.12-.58l-1.5.52-1.3-2.25 1.18-1.02a5.2 5.2 0 0 1 0-1.84L2.43 6.06l1.3-2.25 1.5.52c.34-.24.72-.44 1.12-.58L6.7 2.2Z',
    }),
  );
}

export function QuotaNavIcon(React, size = 16) {
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.5,
      strokeLinecap: 'round',
      'aria-hidden': 'true',
    },
    React.createElement('circle', { cx: 8, cy: 8, r: 5.5, opacity: 0.3 }),
    React.createElement('path', { d: 'M8 2.5A5.5 5.5 0 1 1 2.9 10' }),
  );
}

/**
 * Crisp SVG Circular Progress Ring (`RingGauge`) with optional pure integer centered inside.
 */
export function RingGauge(React, { percent, level, size = 28, strokeWidth = 2.6, showNumber = true, title }) {
  const pct = typeof percent === 'number' && Number.isFinite(percent)
    ? Math.max(0, Math.min(100, Math.round(percent)))
    : 0;
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct / 100);
  const color = ringColorOfLevel(level);
  const isThreeDigits = pct >= 100;
  const fontSize =
    size <= 22
      ? isThreeDigits
        ? 7.4
        : 8.8
      : size <= 26
        ? isThreeDigits
          ? 7.8
          : 9.4
        : isThreeDigits
          ? 8.6
          : 10.2;

  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: `0 0 ${size} ${size}`,
      className: 'dsh-q-ring',
      'aria-hidden': title ? undefined : 'true',
    },
    title ? React.createElement('title', null, title) : null,
    React.createElement('circle', {
      cx: size / 2,
      cy: size / 2,
      r,
      fill: 'none',
      stroke: 'currentColor',
      strokeOpacity: 0.16,
      strokeWidth,
    }),
    React.createElement('circle', {
      cx: size / 2,
      cy: size / 2,
      r,
      fill: 'none',
      stroke: color,
      strokeWidth,
      strokeLinecap: 'round',
      strokeDasharray: c,
      strokeDashoffset: offset,
      transform: `rotate(-90 ${size / 2} ${size / 2})`,
      style: { transition: 'stroke-dashoffset 260ms ease, stroke 200ms ease' },
    }),
    showNumber
      ? React.createElement(
          'text',
          {
            x: '50%',
            y: '50%',
            textAnchor: 'middle',
            dominantBaseline: 'central',
            fill: color,
            fontSize,
            fontWeight: 700,
            style: { fontVariantNumeric: 'tabular-nums', letterSpacing: isThreeDigits ? '-0.5px' : undefined },
          },
          String(pct),
        )
      : null,
  );
}

/**
 * Second-line text under a window's label.
 *   - `showRatio` on  : "0 / 12000 · 3h20m 后重置" (ratio/balance always shown, countdown appended when present)
 *   - `showRatio` off : countdown when present, otherwise ratio/balance text
 */
export function windowSubText(win, nowMs, showRatio) {
  const resetLabel = formatResetLabel(win?.resetsAt, nowMs);
  const ratio = localizeWindowText(win?.text);
  if (showRatio) return [ratio, resetLabel].filter(Boolean).join(' · ');
  return resetLabel || ratio;
}

/**
 * Render the row of window chips (each with centered-number SVG ring + window tag + reset countdown).
 * Reused in quota cards AND inside the Settings page live 1-to-1 selectable preview.
 */
export function renderWindowChips(
  React,
  { windows, displayMode, showRatio = false, nowMs, compact, selectable = null },
) {
  const h = React.createElement;
  return h(
    'div',
    { className: compact ? 'dsh-q-ring-grid dsh-q-ring-grid-compact' : 'dsh-q-ring-grid' },
    (windows || []).map((win) => {
      const pct = displayPct(win, displayMode);
      const level = healthLevelOfWindow(win);
      const fullLabel = displayWindowLabel(win);
      const resetLabel = formatResetLabel(win.resetsAt, nowMs);
      const localizedText = localizeWindowText(win.text);
      const subText = windowSubText(win, nowMs, showRatio);
      const tooltip = [
        fullLabel,
        pct !== null ? `${pct}%` : '',
        localizedText,
        resetLabel,
      ]
        .filter(Boolean)
        .join(' · ');

      const isChecked = selectable ? Boolean(selectable.isChecked(win)) : true;
      const checkboxNode = selectable
        ? h('input', {
            type: 'checkbox',
            className: 'dsh-q-win-check',
            checked: isChecked,
            disabled: Boolean(selectable.disabled),
            onChange: (e) => selectable.onToggle(win, e.target.checked),
          })
        : null;

      const Tag = selectable ? 'label' : 'div';
      const baseClass = pct === null ? 'dsh-q-win-chip dsh-q-win-chip-text' : 'dsh-q-win-chip';
      const chipProps = {
        key: win.id,
        className: selectable ? `${baseClass} dsh-q-win-chip-selectable` : baseClass,
        title: tooltip,
        ...(selectable ? { 'data-checked': isChecked ? 'true' : 'false' } : {}),
      };

      if (pct === null) {
        return h(
          Tag,
          chipProps,
          checkboxNode,
          h(
            'div',
            { className: 'dsh-q-win-info' },
            h(
              'div',
              { className: 'dsh-q-win-line1' },
              h('span', { className: 'dsh-q-win-tag' }, fullLabel),
              h('span', { className: 'dsh-q-win-val' }, localizedText || '—'),
            ),
            resetLabel ? h('div', { className: 'dsh-q-win-line2' }, resetLabel) : null,
          ),
        );
      }

      return h(
        Tag,
        chipProps,
        checkboxNode,
        RingGauge(React, {
          percent: pct,
          level,
          size: compact ? 26 : 30,
          strokeWidth: compact ? 2.4 : 2.6,
          showNumber: true,
        }),
        h(
          'div',
          { className: 'dsh-q-win-info' },
          h('div', { className: 'dsh-q-win-tag-strong' }, fullLabel),
          subText ? h('div', { className: 'dsh-q-win-line2' }, subText) : null,
        ),
      );
    }),
  );
}

/**
 * Render one quota item card:
 *   - Header shows item name (or user alias) + conditional source badge + hover-revealed refresh icon.
 *   - Body shows individual colored circular rings (with integer inside) + reset countdown per window.
 */
export function renderQuotaItemCard(
  React,
  { entry, displayMode, showRatio = false, nowMs, compact, onRefreshSource },
) {
  const h = React.createElement;
  const { item, sourceId, sourceBadge, sourceLabel, showBadge, displayName, isRefreshing } = entry;
  const titleText = displayName || item.groupLabel || item.shortLabel;
  const hasError = item.status === 'error' || Boolean(item.message) || entry.isStale;
  const refreshTitle = t('refreshSourceTitle', { name: sourceBadge || sourceLabel || sourceId });
  const errorText = entry.isStale
    ? t('staleBanner', { reason: localizeHostMessage(entry.sourceMessage) || t('retryLater') })
    : localizeHostMessage(item.message);

  return h(
    'div',
    { key: item.id, className: compact ? 'dsh-q-item dsh-q-item-compact' : 'dsh-q-item' },
    h(
      'div',
      { className: 'dsh-q-item-head' },
      h(
        'div',
        { className: 'dsh-q-item-title' },
        h('span', { className: 'dsh-q-item-name', title: titleText }, titleText),
        showBadge && sourceBadge ? h('span', { className: 'dsh-q-pill' }, sourceBadge) : null,
      ),
      onRefreshSource
        ? h(
            'button',
            {
              type: 'button',
              className: 'dsh-q-icon-btn dsh-q-card-refresh',
              'data-visible': isRefreshing || hasError ? 'true' : 'false',
              title: refreshTitle,
              disabled: isRefreshing,
              onClick: (e) => {
                e.stopPropagation();
                onRefreshSource(sourceId);
              },
            },
            RefreshIcon(React, isRefreshing, 12),
          )
        : null,
    ),
    errorText ? h('div', { className: 'dsh-q-error-text' }, errorText) : null,
    renderWindowChips(React, { windows: item.windows || [], displayMode, showRatio, nowMs, compact }),
  );
}
