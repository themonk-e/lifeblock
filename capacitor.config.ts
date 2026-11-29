import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lifeblock.ledger',
  appName: 'LIFEBLOCK',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
