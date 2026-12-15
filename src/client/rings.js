/**
 * Crisp SVG circular progress ring gauges & shared UI icons for "模型余量".
 */

import {
  displayPct,
  formatCountdownClient,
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
 * Crisp SVG Circular Progress Ring (`RingGauge`).
 * Always uses vivid semantic color (emerald / blue / amber / red) so quota level
 * is immediately readable at a glance even at 15px size.
 */
export function RingGauge(React, { percent, level, size = 18, strokeWidth = 2.4, title }) {
  const pct = typeof percent === 'number' && Number.isFinite(percent)
    ? Math.max(0, Math.min(100, percent))
    : 0;
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct / 100);
  const color = ringColorOfLevel(level);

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
  );
}

/**
 * Render one model/channel card with dedicated colored circular rings for EVERY window
 * (5h, 周, 月, 积分, 余额) — reused across the corner overview card, sidebar card, and popover.
 */
export function renderQuotaItemCard(React, { entry, displayMode, nowMs, compact, onRefreshSource }) {
  const h = React.createElement;
  const { item, sourceId, isRefreshing } = entry;
  const windows = item.windows || [];

  return h(
    'div',
    { key: item.id, className: compact ? 'dsh-mq-item dsh-mq-item-compact' : 'dsh-mq-item' },
    h(
      'div',
      { className: 'dsh-mq-item-head' },
      h(
        'div',
        { className: 'dsh-mq-item-title' },
        h('span', { className: 'dsh-mq-item-name', title: item.groupLabel || item.shortLabel }, compact ? item.shortLabel : item.groupLabel || item.shortLabel),
        item.plan ? h('span', { className: 'dsh-mq-pill' }, item.plan) : null,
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
    h(
      'div',
      { className: compact ? 'dsh-mq-ring-grid dsh-mq-ring-grid-compact' : 'dsh-mq-ring-grid' },
      windows.map((win) => {
        const pct = displayPct(win, displayMode);
        const level = healthLevelOfWindow(win);
        const color = ringColorOfLevel(level);
        const tag = shortWindowTag(win);
        const countdown = formatCountdownClient(win.resetsAt, nowMs);
        const tooltip = [win.label || tag, pct !== null ? `${pct}%` : win.text, countdown ? `${countdown}后重置` : '']
          .filter(Boolean)
          .join(' · ');

        if (pct === null) {
          return h(
            'div',
            { key: win.id, className: 'dsh-mq-win-chip dsh-mq-win-chip-text', title: tooltip },
            h('span', { className: 'dsh-mq-win-tag' }, win.label || tag),
            h('span', { className: 'dsh-mq-win-val' }, win.text || '—'),
          );
        }

        return h(
          'div',
          { key: win.id, className: 'dsh-mq-win-chip', title: tooltip },
          RingGauge(React, {
            percent: pct,
            level,
            size: compact ? 22 : 26,
            strokeWidth: compact ? 2.6 : 2.8,
          }),
          h(
            'div',
            { className: 'dsh-mq-win-info' },
            h(
              'div',
              { className: 'dsh-mq-win-line1' },
              h('span', { className: 'dsh-mq-win-tag' }, tag),
              h('span', { className: 'dsh-mq-win-val', style: { color } }, `${pct}%`),
            ),
            countdown || win.text
              ? h(
                  'div',
                  { className: 'dsh-mq-win-line2' },
                  win.text ? win.text : countdown === '即将重置' ? countdown : `${countdown}重置`,
                )
              : null,
          ),
        );
      }),
    ),
  );
}
