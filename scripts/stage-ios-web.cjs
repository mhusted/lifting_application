const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'www');
const assets = [
  'index.html', 'app.js', 'exercise-library.js', 'styles.css',
  'manifest.webmanifest', 'service-worker.js', 'icon-192.png', 'icon-512.png',
  'vendor/xlsx-0.20.3.full.min.js', 'vendor/SHEETJS-LICENSE.txt'
];

fs.rmSync(output, { recursive: true, force: true });
for (const asset of assets) {
  const destination = path.join(output, asset);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(root, asset), destination);
}
