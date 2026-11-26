import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts';
import './styles.css';
import { Home, Welcome } from './Home';
import { PhoneApp } from './Phone';
import { ScreenApp } from './Screen';

const path = location.pathname;
const m = /^\/m\/([A-Za-z]{4})/.exec(path);
const l = /^\/layar\/([A-Za-z]{4})/.exec(path);
const app = m ? <PhoneApp code={m[1].toUpperCase()} /> : l ? <ScreenApp code={l[1].toUpperCase()} /> : path === '/sambut' ? <Welcome /> : <Home />;
createRoot(document.getElementById('root')!).render(<StrictMode>{app}</StrictMode>);
