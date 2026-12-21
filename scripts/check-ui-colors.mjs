import { readFileSync } from 'node:fs';

const styles = [
  'packages/core/css/find.css',
  'packages/core/css/feedback.css',
  'packages/web/src/app.css',
  'packages/vscode/src/webview/viewer.css',
  'packages/web/src/gallery.css',
];

const literalColor = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|(?:ok)?l(?:ab|ch)|color)\(/i;

for (const file of styles) {
  const css = readFileSync(file, 'utf8').replace(/\/\*[^]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ''));
  for (const [index, line] of css.split('\n').entries()) {
    if (literalColor.test(line)) {
      console.error(`${file}:${index + 1} Use a theme token for ${line.trim()}`);
      process.exitCode = 1;
    }
  }
}
