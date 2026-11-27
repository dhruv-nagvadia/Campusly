// Enforces the design-token rule (docs/rules/3-design-system.md):
//  - raw colours (#hex, rgb(), hsl()) only inside src/design/tokens.css
//  - primitives (--p-*) only inside src/design/tokens.css
//  - @media breakpoints only 640 / 1024 / 1536 px (or 1 px less for max-width): responsive hard rule
//  - font-size / font-weight / font-family / border-radius / padding / margin / gap use tokens, not literals
// Usage: node scripts/check-tokens.mjs   (exit code 1 when a violation is found)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const TOKENS = join(ROOT, 'design', 'tokens.css');
const files = [];

(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (name.endsWith('.css')) files.push(full);
  }
})(ROOT);

const rules = [
  { name: 'raw colour', re: /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/ },
  { name: 'primitive token used in a component', re: /var\(--p-/ },
  { name: 'literal font-size', re: /font-size\s*:\s*[\d.]+(px|rem|em)/ },
  { name: 'literal font-weight', re: /font-weight\s*:\s*\d/ },
  { name: 'literal font-family', re: /font-family\s*:\s*(?!var\()\S/ },
  { name: 'literal border-radius', re: /border(-[a-z]+)*-radius\s*:\s*[^;]*\b[1-9]\d*(px|rem)/ },
  { name: 'literal padding/margin/gap', re: /(padding|margin|gap)(-[a-z]+)?\s*:\s*[^;]*(?<![-\w.])[1-9]\d*(px|rem)/ },
];

const BREAKPOINTS = new Set([640, 1024, 1536, 639, 1023, 1535]);

let problems = 0;
for (const file of files) {
  if (file === TOKENS) continue;
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    const code = line.replace(/\/\*.*?\*\//g, '');
    if (/@media/.test(code)) {
      for (const m of code.matchAll(/(?:min|max)-width\s*:\s*(\d+)px/g)) {
        if (!BREAKPOINTS.has(Number(m[1]))) {
          problems++;
          console.error(`${relative(process.cwd(), file).split(sep).join('/')}:${i + 1}  breakpoint ${m[1]}px is not allowed (use 640, 1024 or 1536): ${line.trim()}`);
        }
      }
    }
    for (const rule of rules) {
      if (rule.re.test(code)) {
        problems++;
        console.error(`${relative(process.cwd(), file).split(sep).join('/')}:${i + 1}  ${rule.name}: ${line.trim()}`);
      }
    }
  });
}

if (problems) {
  console.error(`\n${problems} token violation(s). Use the tokens in src/design/tokens.css.`);
  process.exit(1);
}
console.log(`Token check passed (${files.length} CSS files).`);
