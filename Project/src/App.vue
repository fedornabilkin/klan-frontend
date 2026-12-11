<script setup lang="ts">
import { NConfigProvider, NDialogProvider, NMessageProvider, darkTheme, ruRU, dateRuRU } from 'naive-ui';
import AppTooltip from '@/components/ui/AppTooltip.vue';
import type { GlobalThemeOverrides } from 'naive-ui';

const theme: GlobalThemeOverrides = {
  common: {
    primaryColor: '#ff792f', primaryColorHover: '#ff985d', primaryColorPressed: '#e96520',
    bodyColor: '#141414', cardColor: '#202020', modalColor: '#202020', popoverColor: '#2a2928',
    borderColor: '#41403f', textColorBase: '#faf8f6', borderRadius: '0.75rem',
    fontFamily: "'Manrope', 'Segoe UI', sans-serif",
  },
  Button: { textColorPrimary: '#18100b', textColorHoverPrimary: '#18100b', textColorPressedPrimary: '#18100b', heightMedium: '2.75rem', heightLarge: '3rem', borderRadiusMedium: '0.85rem' },
  Input: { heightMedium: '2.75rem', borderRadius: '0.85rem', color: '#191919' },
  Select: { peers: { InternalSelection: { heightMedium: '2.75rem', borderRadius: '0.85rem', color: '#191919' } } },
  Modal: { peers: { Card: { borderRadius: '1.25rem' } } },
};
</script>

<template lang="pug">
n-config-provider(:theme="darkTheme" :theme-overrides="theme" :locale="ruRU" :date-locale="dateRuRU")
  n-dialog-provider
    n-message-provider
      router-view
      AppTooltip
</template>
