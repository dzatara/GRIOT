import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The token system is only real if nothing bypasses it. Tests cannot see a stylesheet, so
 * this reads the files: any hex colour, rgba() or numeric font size in the component and
 * screen layers means someone typed a design value instead of looking it up.
 *
 * Geometry is allowed and expected — aspect ratios, 0/1 flex values, column arithmetic.
 */
const LAYERS = ['src/ui/components', 'src/ui/screens'];

const FORBIDDEN: Array<{ name: string; pattern: RegExp }> = [
  { name: 'hex colour', pattern: /#[0-9A-Fa-f]{3,8}\b/ },
  { name: 'rgb/rgba colour', pattern: /\brgba?\(/ },
  { name: 'numeric fontSize', pattern: /fontSize:\s*\d/ },
  { name: 'numeric borderRadius', pattern: /borderRadius:\s*\d/ },
];

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(full);
    return entry.name.endsWith('.tsx') || entry.name.endsWith('.ts') ? [full] : [];
  });
}

describe('design values come from tokens', () => {
  for (const layer of LAYERS) {
    it(`${layer} carries no hard-coded design values`, () => {
      const offences: string[] = [];
      for (const file of tsxFiles(layer)) {
        const lines = readFileSync(file, 'utf8').split('\n');
        lines.forEach((line, index) => {
          for (const rule of FORBIDDEN) {
            if (rule.pattern.test(line)) {
              offences.push(`${file}:${index + 1} ${rule.name} → ${line.trim()}`);
            }
          }
        });
      }
      expect(offences).toEqual([]);
    });
  }

  it('screens do not import storage, AI or platform modules', () => {
    const offences = tsxFiles('src/ui').filter((file) => {
      const source = readFileSync(file, 'utf8');
      return /from '(.*\/)?(data|ai|platform|modules)\//.test(source);
    });
    expect(offences).toEqual([]);
  });
});
