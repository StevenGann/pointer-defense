import type { Tile } from '../core/grid.ts';
import { currentRoutes, type RunState } from '../core/state.ts';

// rebuildField replaces the distance fields on every pathing change. Keep the
// shared paths read-only and out of the simulation, which owns its own arrays.
const cache = new WeakMap<RunState, {
  field: RunState['field'];
  fields: RunState['routeFields'];
  col: number;
  row: number;
  paths: ReturnType<typeof currentRoutes>;
}>();

export function viewRoutes(s: RunState): readonly (readonly Tile[])[] {
  const { col, row } = s.level.starts[0];
  const hit = cache.get(s);
  if (hit && hit.field === s.field && hit.fields === s.routeFields && hit.col === col && hit.row === row) {
    return hit.paths;
  }
  const paths = currentRoutes(s);
  cache.set(s, { field: s.field, fields: s.routeFields, col, row, paths });
  return paths;
}
