/**
 * Browser client entrypoint for `dsh-quota` ("模型额度").
 *
 * Mounts:
 *   1. `shell.overlay`         — Bottom-right collapsible floating card (`placement === 'corner'`)
 *   2. `sidebar.footer.action` — Left sidebar footer collapsible card (`placement === 'sidebar'`)
 *   3. `shell.bottom`          — Scrollable circular-ring bottom status bar (`placement === 'bottom'`)
 *   4. `settings.section` + `settings.section.icon` — Dedicated "模型额度" Settings page
 */

import { createQuotaClientStore } from './api.js';
import { attachLocaleService, t } from './i18n.js';
import { ensureStyles } from './styles.js';
import { QuotaNavIcon } from './rings.js';
import {
  createBottomBarComponent,
  createCornerWidgetComponent,
  createSidebarWidgetComponent,
} from './quota-views.js';
import { createSettingsPanelComponent } from './settings-panel.js';

export function createClientPlugin(React, ReactDOM) {
  return {
    name: 'dsh-quota',
    apply(ctx) {
      const disposeStyles = ensureStyles();
      ctx.effect?.(() => disposeStyles);

      let detachLocale = null;
      const bindLocale = (service) => {
        if (!service) return () => {};
        detachLocale?.();
        const off = attachLocaleService(service);
        detachLocale = off;
        return () => {
          off();
          if (detachLocale === off) detachLocale = null;
        };
      };
      const initialLocale = ctx.get?.('locale') ?? ctx.locale;
      if (initialLocale) {
        const off = bindLocale(initialLocale);
        ctx.effect?.(() => off);
      }
      ctx.inject?.(['locale'], (scope) => {
        const service = scope?.locale ?? scope?.get?.('locale');
        if (!service) return;
        const off = bindLocale(service);
        scope.effect?.(() => off);
      });

      const store = createQuotaClientStore(ctx);
      const CornerWidget = createCornerWidgetComponent(React, store);
      const SidebarWidget = createSidebarWidgetComponent(React, ReactDOM, store);
      const BottomBar = createBottomBarComponent(React, ReactDOM, store);
      const SettingsPage = createSettingsPanelComponent(React, store);

      ctx.inject(['slots'], (scope) => {
        if (!scope?.slots) return;
        store.setSlots(scope.slots);

        // 1. Bottom-right collapsible floating card (active when placement === 'corner')
        scope.slots.inject('shell.overlay', () =>
          scope.slots.register(
            {
              name: 'shell.overlay',
              id: 'dsh-quota.corner',
            },
            CornerWidget,
          ),
        );

        // 2. Left sidebar footer card (active when placement === 'sidebar')
        scope.slots.inject('sidebar.footer.action', () =>
          scope.slots.register(
            {
              name: 'sidebar.footer.action',
              id: 'dsh-quota.sidebar',
            },
            SidebarWidget,
          ),
        );

        // 3. Scrollable bottom status bar (active when placement === 'bottom')
        scope.slots.inject('shell.bottom', () =>
          scope.slots.register(
            {
              name: 'shell.bottom',
              id: 'dsh-quota.bar',
            },
            BottomBar,
          ),
        );

        // 4. Dedicated Settings section ("设置 → 模型额度")
        scope.slots.inject('settings.section.icon', () =>
          scope.slots.register(
            {
              name: 'settings.section.icon',
              id: 'quota',
            },
            function QuotaNavIconSlot({ size = 16 }) {
              return QuotaNavIcon(React, size);
            },
          ),
        );

        scope.slots.inject('settings.section', () =>
          scope.slots.register(
            {
              name: 'settings.section',
              id: 'quota',
              order: 13,
              label: () => t('pluginTitle'),
            },
            SettingsPage,
          ),
        );
      });
    },
  };
}
