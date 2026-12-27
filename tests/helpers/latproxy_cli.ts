/** Proxy de latencia como proceso aparte (para pruebas de navegador): npx tsx tests/helpers/latproxy_cli.ts <puertoProxy> <urlServidor> <msIda> <jitterMs> [stallPct] [stallMs] */
import { startProxy } from './latproxy';
const [port, up, one, jit, sp, sm] = process.argv.slice(2);
startProxy(up!, { oneWayMs: Number(one), jitterMs: Number(jit), stallPct: Number(sp ?? 0), stallMs: Number(sm ?? 0) }, Number(port)).then(p => console.log('proxy listo', p.url), e => { console.error(e); process.exit(1); });
