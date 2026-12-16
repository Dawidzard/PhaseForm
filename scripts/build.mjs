import fs from 'node:fs';
import { Script } from 'node:vm';

const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const shell = read('index.html');
const entry = '<script src="js/app.js"></script>';
const runner = 'phaseform_v1_1_test_runner.html';
if (shell.split(entry).length !== 2) throw Error('Expected one application entry point');

// Use the same markup and script order for the workstation and the browser tests.
const testPage = shell.replace(entry, '<script src="tests/browser.js"></script>')
  .replace(/<script type="application\/json" id="snapshot">.*?<\/script>\n/s, '');
if (process.argv.includes('--check')) {
  if (read(runner) !== testPage) throw Error('Browser runner is stale. Run npm run build.');
} else {
  fs.writeFileSync(runner, testPage);
}

// Keep script boundaries intact. In particular, do not hoist functions across files.
function standalone(page) {
  return page.replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g,
    (_, file) => '<style>\n' + read(file) + '</style>')
    .replace(/<script src="([^"]+)"><\/script>/g, (_, file) => {
      const source = read(file);
      new Script(source, {filename:file});
      if (/<\/script\b/i.test(source)) throw Error('Unsafe inline script in ' + file);
      return '<script>\n' + source + '</script>';
    });
}

fs.mkdirSync('dist', {recursive:true});
for (const [file, page] of [['index.html', shell], [runner, testPage]]) {
  const output = standalone(page);
  if (/<script src=|href="css\//.test(output)) throw Error('Unbundled resource in ' + file);
  fs.writeFileSync('dist/' + file, output);
}
