/** Shared test fixture: the anonymised August 2026 running order, imported with
 *  the four planted name-variant pairs merged — mirrors the real event exactly
 *  (spec §13). Node-only (fs); for unit tests. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseRoster } from '../csv';
import { tokeniseCsv } from '../../io/csvText';
import { buildImport, findUndecidedPairs } from '../performers';
import { defaultSettings, type MergeDecision } from '../model';

export const loadReferenceImport = () => {
  const text = readFileSync(
    join(__dirname, '../../../docs/reference/2026-august-cherry-poppers-running-order.anon.csv'),
    'utf8',
  );
  const roster = parseRoster(tokeniseCsv(text));
  const decisions: MergeDecision[] = findUndecidedPairs(roster, []).map((p) => ({
    nameA: p.a,
    nameB: p.b,
    decision: 'merge',
  }));
  const result = buildImport(roster, decisions, defaultSettings().prefThresholds);
  const actIdByName = new Map(Object.values(result.acts).map((a) => [a.name, a.id]));
  const performerByName = new Map(Object.values(result.performers).map((p) => [p.name, p]));
  return { roster, result, actIdByName, performerByName };
};

/** Anonymised counterparts of the §13 named fixtures (see docs/reference). */
export const ANON = {
  siennaCurnow: 'Silken Peacock',
  nicoleMesic: 'Feathered Heron',
  jazMorice: 'Bold Reindeer',
  kaylaHartland: 'Gallant Narwhal',
} as const;
