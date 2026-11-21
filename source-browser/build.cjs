const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const template = read('index.html');
const bundled = template.replace(/<script src="([\w.-]+\.js)"><\/script>/g, (_, file) => {
  const script = read(file).replace(/<\/script/gi, '<\\/script');
  return '<script>\n' + script + '\n</script>';
});
if (/<script\b[^>]*\bsrc\s*=/.test(bundled)) throw new Error('External script left in offline build.');
const output = path.join(__dirname, 'Hop Mania Pro Max.html');
fs.writeFileSync(output, bundled);
console.log('Built ' + path.basename(output));
