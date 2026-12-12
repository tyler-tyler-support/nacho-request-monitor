import { installChromeShim } from './chromeShim';
import { defaultSeed, DEMO_HOST } from './seedData';

// Must run before the popup module evaluates, so use a require, not a hoisted import.
installChromeShim(window, { seed: defaultSeed, activeTabUrl: `https://${DEMO_HOST}/` });
// eslint-disable-next-line @typescript-eslint/no-var-requires
require('../popup/index');
