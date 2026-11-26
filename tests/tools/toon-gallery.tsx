// Alat tinjau: render 16 tokoh + punggung kartu ke HTML statis.
import { writeFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { ROLES, ROLE_ORDER } from '../../src/shared/roles';
import { CardBack } from '../../src/client/scene/RoleSymbol';
import { Toon } from '../../src/client/scene/Toon';

const cells = ROLE_ORDER.map((r) => `<figure class="panel" style="margin:0;display:flex;flex-direction:column;align-items:center;gap:6px">${renderToStaticMarkup(<Toon role={r} size={120} idle={false} />)}<figcaption style="font-family:var(--display);text-align:center;font-size:15px;line-height:1.1">${ROLES[r].name}</figcaption></figure>`).join('');
const back = renderToStaticMarkup(<div style={{ width: 200 }}><CardBack /></div>);
const out = process.argv[2];
writeFileSync(out, `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="./fonts/lg/latin-400.css"><link rel="stylesheet" href="./fonts/nu/latin-800.css"><link rel="stylesheet" href="./gallery.css"></head><body style="padding:24px"><h1 style="margin-bottom:16px">16 tokoh Malam di Seberang</h1><div style="display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:12px;align-items:stretch">${cells}<div class="panel" style="display:grid;place-items:center;padding:8px">${back}</div></div></body></html>`);
