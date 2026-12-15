import { installCapture } from './capture';

const HEALTH_FIRST_CHECK_MS = 3000;
const HEALTH_INTERVAL_MS = 30000;

const { checkHealth } = installCapture(window as never, chrome as never);
setTimeout(() => void checkHealth(), HEALTH_FIRST_CHECK_MS);
setInterval(() => void checkHealth(), HEALTH_INTERVAL_MS);
