import { safeText } from '../ui/safeText';

const status = document.querySelector('#status');
if (status) safeText(status, 'The collection is coming soon.');
