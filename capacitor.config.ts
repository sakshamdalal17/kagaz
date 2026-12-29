import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kagaz.reader',
  appName: 'Kagaz',
  webDir: 'dist',
  backgroundColor: '#f3eee4',
  android: {
    backgroundColor: '#f3eee4',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
