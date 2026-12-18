import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.anonyoumss.gatver',
  appName: 'GATVer',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
