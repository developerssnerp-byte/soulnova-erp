import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.soulnova.erp',
  appName: 'SoulNova',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
}

export default config
