import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXAMPLE_DOC_NAME, useStore } from './store';
import exampleCsv from '../assets/example-runsheet.csv?raw';

describe('first-run example seeding (D-SEED)', () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState(useStore.getInitialState(), true);
  });

  it('seeds the early show of the anonymised example, in single-show mode', () => {
    useStore.getState().init();
    const { doc } = useStore.getState();
    expect(doc?.name).toBe(EXAMPLE_DOC_NAME);
    expect(doc?.showMode).toBe('single');
    // only the early show's half of the 24-class sample
    expect(Object.keys(doc?.acts ?? {})).toHaveLength(12);
    expect(Object.keys(doc?.performers ?? {})).toHaveLength(113); // variant pairs merged
    expect(doc?.arrangement.buckets['early/set1']).toHaveLength(6);
    expect(doc?.arrangement.buckets['early/set2']).toHaveLength(6);
    expect(doc?.arrangement.buckets['late/set1']).toHaveLength(0);
    expect(doc?.arrangement.buckets['late/set2']).toHaveLength(0);
  });

  it('does not re-seed once the flag is set, even with no documents', () => {
    localStorage.setItem('runsheet.seeded', '1');
    useStore.getState().init();
    expect(useStore.getState().doc).toBeNull();
  });

  it('the bundled example asset stays in sync with the docs fixture', () => {
    const fixture = readFileSync(
      join(__dirname, '../../docs/reference/2026-august-cherry-poppers-running-order.anon.csv'),
      'utf8',
    );
    expect(exampleCsv).toBe(fixture);
  });
});
