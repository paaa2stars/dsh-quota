/**
 * Browser client entrypoint for `dsh-model-quota`.
 *
 * Mounts:
 *   1. Official `shell.bottom` slot — slim, always-visible, non-blocking native status bar + detail popover.
 *   2. Official `settings.models.footer` slot — compact provider & preference configuration card.
 */

import { createQuotaClientStore } from './api.js';
import { ensureStyles } from './styles.js';
import { createQuotaBarComponent } from './quota-bar.js';
import { createSettingsPanelComponent } from './settings-panel.js';

export function createClientPlugin(React, ReactDOM) {
  return {
    name: 'dsh-model-quota',
    apply(ctx) {
      const disposeStyles = ensureStyles();
      ctx.effect?.(() => disposeStyles);

      const store = createQuotaClientStore(ctx);
      const QuotaBar = createQuotaBarComponent(React, ReactDOM, store);
      const SettingsCard = createSettingsPanelComponent(React, store);

      ctx.inject(['slots'], (scope) => {
        scope.slots.inject('shell.bottom', () =>
          scope.slots.register(
            {
              name: 'shell.bottom',
              id: 'dsh-model-quota.bar',
            },
            QuotaBar,
          ),
        );

        scope.slots.inject('settings.models.footer', () =>
          scope.slots.register(
            {
              name: 'settings.models.footer',
              id: 'dsh-model-quota.settings',
            },
            SettingsCard,
          ),
        );
      });
    },
  };
}
