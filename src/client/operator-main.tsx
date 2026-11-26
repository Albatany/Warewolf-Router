import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts';
import './styles.css';
import { OperatorApp, OperatorLogin } from './Operator';

const app = location.pathname === '/masuk' ? <OperatorLogin /> : <OperatorApp />;
createRoot(document.getElementById('root')!).render(<StrictMode>{app}</StrictMode>);
