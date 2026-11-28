// PROTOTYPE server for #25. Serves the prototype and collects Agentation annotations.
// Run: node docs/design/review-ux-prototype.serve.mjs   then open http://localhost:4848
// Annotations append to $FEEDBACK_FILE (default: ./review-ux-feedback.md, PROTOTYPE, wipe me).
import { createServer } from 'node:http';
import { readFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const page = fileURLToPath(new URL('./review-ux-prototype.html', import.meta.url));
const out = process.env.FEEDBACK_FILE || 'review-ux-feedback.md';
const port = Number(process.env.PORT || 4848);
createServer((req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url.startsWith('/?'))) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(readFileSync(page)); // read on every request, so edits show on refresh
  }
  if (req.method === 'POST' && req.url === '/annotations') {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', () => {
      const { output, context } = JSON.parse(body);
      appendFileSync(out, `\n\n## Sent ${new Date().toISOString()}\n\nPrototype state: \`${JSON.stringify(context)}\`\n\n${output}\n`);
      console.log(`annotations received -> ${out}`);
      res.writeHead(204).end();
    });
    return;
  }
  res.writeHead(404).end();
}).listen(port, () => console.log(`prototype on http://localhost:${port}, feedback -> ${out}`));
