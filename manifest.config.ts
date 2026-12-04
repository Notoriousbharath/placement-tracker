import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

export default defineManifest({
  manifest_version: 3,
  name: 'Placement Tracker',
  version: pkg.version,
  description:
    'See how ready you are for a job post (LinkedIn, Naukri, any site), what to learn, and track your applications. 100% local, no AI.',
  icons: {
    16: 'icons/icon16.png',
    48: 'icons/icon48.png',
    128: 'icons/icon128.png',
  },
  action: {
    default_popup: 'popup.html',
    default_title: 'Placement Tracker',
    default_icon: {
      16: 'icons/icon16.png',
      48: 'icons/icon48.png',
    },
  },
  permissions: ['activeTab', 'scripting', 'storage'],
});
