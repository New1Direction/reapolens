// Share-card page: decodes the verdict card from the URL hash and renders it.
// Lives in its own file because MV3 extension pages block inline scripts.
// Implemented in Blood: core/exporter.blood.
import { call } from './core/bridge.js';
import { decodeShareCard } from './share-card.js';

const card = document.getElementById('card');
const data = decodeShareCard(location.hash);

card.innerHTML = data ? call('share.page', data) : call('share.invalid');
if (data) document.title = `RepoLens — ${data.repoId}`;
