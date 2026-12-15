import { describe, expect, it } from 'vitest';
import { ProjectDetail } from './project-detail';

interface CompiledComponentMeta {
  readonly ɵcmp?: {
    readonly styles?: readonly string[];
  };
}

describe('FE-REQ-242 — ProjectDetail stylesheet typography', () => {
  it('uses --font-sans with tabular-nums instead of monospace fonts for .mono-value and a.code-link', () => {
    const styles = ((ProjectDetail as unknown as CompiledComponentMeta).ɵcmp?.styles ?? []).join('\n');

    expect(styles).not.toMatch(/ui-monospace|Consolas|Cascadia/i);
    expect(styles).toMatch(/\.mono-value(?:\[_ngcontent-[^\]]+\])?\s*\{[^}]*font-family:\s*var\(--font-sans\)/);
    expect(styles).toMatch(/\.mono-value(?:\[_ngcontent-[^\]]+\])?\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
    expect(styles).toMatch(/a\.code-link(?:\[_ngcontent-[^\]]+\])?\s*\{[^}]*font-family:\s*var\(--font-sans\)/);
    expect(styles).toMatch(/a\.code-link(?:\[_ngcontent-[^\]]+\])?\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
  });
});
