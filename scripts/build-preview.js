// 公開前に試すための版を作る。インストールせず、フォルダの中の exe をそのまま開いて使う。
// package.json に preview の印を付けるだけで、公開版と同じコードが動く（main.js の PREVIEW を参照）
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const root = path.join(__dirname, '..');

(async () => {
  const { packager } = await import('@electron/packager');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'kaihen-preview-'));
  for (const f of ['main.js', 'preload.js', 'lib', 'renderer']) fs.cpSync(path.join(root, f), path.join(stage, f), { recursive: true });
  const { name, productName, version, description, main } = pkg;
  fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name, productName, version, description, main, preview: true }, null, 2));
  const [out] = await packager({
    dir: stage, out: path.join(root, 'dist'), overwrite: false, platform: 'win32', arch: 'x64', asar: true,
    name: 'KaihenCloset-Preview',
    electronVersion: require(path.join(root, 'node_modules/electron/package.json')).version,
  });
  console.log(out);
})();
