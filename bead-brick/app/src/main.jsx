import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { load } from './lib/store.js';
import './styles.css';

let begun = false;
async function start(data) {
  if (begun) return; begun = true;
  const saved = await load();
  createRoot(document.getElementById('root')).render(<App saved={data?.doc ? data : saved} />);
}
// On claude.ai a page that is updated while open hands its unsaved state to the new version
const hot = window.claude?.hot;
if (hot?.ready) { hot.ready(start); setTimeout(start, 2000); } else start(hot?.data);
