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

  it('seeds the anonymised example for a brand-new user', () => {
    useStore.getState().init();
    const { doc } = useStore.getState();
    expect(doc?.name).toBe(EXAMPLE_DOC_NAME);
    expect(Object.keys(doc?.acts ?? {})).toHaveLength(24);
    expect(Object.keys(doc?.performers ?? {})).toHaveLength(193); // variant pairs merged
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
