/**
 * Crisp SVG circular progress ring gauges (with centered integer) & shared UI icons for "模型余量".
 */

import {
  displayPct,
  formatResetLabel,
  healthLevelOfWindow,
  ringColorOfLevel,
  shortWindowTag,
} from './api.js';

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
      className: spinning ? 'dsh-mq-spin' : undefined,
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
      strokeWidth: 1.6,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      style: rot ? { transform: `rotate(${rot}deg)` } : undefined,
      'aria-hidden': 'true',
    },
    React.createElement('path', { d: 'M4 6l4 4 4-4' }),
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
        ? 6.6
        : 8.2
      : size <= 26
        ? isThreeDigits
          ? 7.6
          : 9.4
        : isThreeDigits
          ? 8.4
          : 10.2;

  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: `0 0 ${size} ${size}`,
      className: 'dsh-mq-ring',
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
            style: { fontVariantNumeric: 'tabular-nums', letterSpacing: isThreeDigits ? '-0.4px' : undefined },
          },
          String(pct),
        )
      : null,
  );
}

/**
 * Render the row of window chips (each with centered-number SVG ring + window tag + reset countdown).
 * Reused in quota cards AND inside the Settings page live 1-to-1 selectable preview.
 */
export function renderWindowChips(
  React,
  { windows, displayMode, nowMs, compact, selectable = null },
) {
  const h = React.createElement;
  return h(
    'div',
    { className: compact ? 'dsh-mq-ring-grid dsh-mq-ring-grid-compact' : 'dsh-mq-ring-grid' },
    (windows || []).map((win) => {
      const pct = displayPct(win, displayMode);
      const level = healthLevelOfWindow(win);
      const tag = shortWindowTag(win);
      const resetLabel = formatResetLabel(win.resetsAt, nowMs);
      const tooltip = [
        win.label || tag,
        pct !== null ? `${pct}%` : '',
        win.text || '',
        resetLabel,
      ]
        .filter(Boolean)
        .join(' · ');

      const isChecked = selectable ? Boolean(selectable.isChecked(win)) : true;
      const checkboxNode = selectable
        ? h('input', {
            type: 'checkbox',
            className: 'dsh-mq-win-check',
            checked: isChecked,
            disabled: Boolean(selectable.disabled),
            onChange: (e) => selectable.onToggle(win, e.target.checked),
          })
        : null;

      const Tag = selectable ? 'label' : 'div';
      const baseClass = pct === null ? 'dsh-mq-win-chip dsh-mq-win-chip-text' : 'dsh-mq-win-chip';
      const chipProps = {
        key: win.id,
        className: selectable ? `${baseClass} dsh-mq-win-chip-selectable` : baseClass,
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
            { className: 'dsh-mq-win-info' },
            h(
              'div',
              { className: 'dsh-mq-win-line1' },
              h('span', { className: 'dsh-mq-win-tag' }, win.label || tag),
              h('span', { className: 'dsh-mq-win-val' }, win.text || '—'),
            ),
            resetLabel ? h('div', { className: 'dsh-mq-win-line2' }, resetLabel) : null,
          ),
        );
      }

      // Always prioritize reset countdown over auxiliary display text (fixes zcode hiding countdown).
      const subText = resetLabel || win.text || '';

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
          { className: 'dsh-mq-win-info' },
          h('div', { className: 'dsh-mq-win-tag-strong' }, tag),
          subText ? h('div', { className: 'dsh-mq-win-line2' }, subText) : null,
        ),
      );
    }),
  );
}

/**
 * Render one model/channel card:
 *   - Header shows model name (or user alias) + source badge on its right + refresh icon.
 *   - Body shows individual colored circular rings (with integer inside) + reset countdown per window.
 */
export function renderQuotaItemCard(React, { entry, displayMode, nowMs, compact, onRefreshSource }) {
  const h = React.createElement;
  const { item, sourceId, sourceBadge, displayName, isRefreshing } = entry;
  const titleText = displayName || item.groupLabel || item.shortLabel;

  return h(
    'div',
    { key: item.id, className: compact ? 'dsh-mq-item dsh-mq-item-compact' : 'dsh-mq-item' },
    h(
      'div',
      { className: 'dsh-mq-item-head' },
      h(
        'div',
        { className: 'dsh-mq-item-title' },
        h('span', { className: 'dsh-mq-item-name', title: titleText }, titleText),
        sourceBadge ? h('span', { className: 'dsh-mq-pill' }, sourceBadge) : null,
        isRefreshing ? h('span', { className: 'dsh-mq-dot-live' }) : null,
      ),
      onRefreshSource
        ? h(
            'button',
            {
              type: 'button',
              className: 'dsh-mq-icon-btn',
              title: '刷新',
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
    item.message ? h('div', { className: 'dsh-mq-error-text' }, item.message) : null,
    renderWindowChips(React, { windows: item.windows || [], displayMode, nowMs, compact }),
  );
}
