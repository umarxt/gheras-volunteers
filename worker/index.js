import worker from './worker.js';
import A from './assets.js';
const BIN = {};
const bytes = (p) => BIN[p] || (BIN[p] = Uint8Array.from(atob(A[p][1]), (c) => c.charCodeAt(0)));
const SEC = { 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' };
export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.pathname === '/api') return worker.fetch(req, env, ctx);
    let p = decodeURIComponent(u.pathname);
    if (p.endsWith('/')) p += 'index.html';
    if (!A[p]) { const nf = A['/404.html']; if (nf && (req.headers.get('accept') || '').includes('text/html')) return new Response(bytes('/404.html'), { status: 404, headers: Object.assign({ 'content-type': nf[0], 'cache-control': 'no-store' }, SEC) }); return new Response('not found', { status: 404, headers: SEC }); }
    const h = Object.assign({ 'content-type': A[p][0], 'cache-control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }, SEC);
    return new Response(req.method === 'HEAD' ? null : bytes(p), { headers: h });
  },
  scheduled: worker.scheduled
};
