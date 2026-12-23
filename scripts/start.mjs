// Nur für Browser, die einer per Doppelklick geöffneten Datei keine Kamera geben.
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';

const file = new URL('../index.html', import.meta.url), port = Number(process.env.PORT ?? 8123);
createServer((request, response) => {
  if (request.url !== '/') return response.writeHead(404).end();
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  createReadStream(file).pipe(response);
}).listen(port, 'localhost', () => console.log(`http://localhost:${port}`));
