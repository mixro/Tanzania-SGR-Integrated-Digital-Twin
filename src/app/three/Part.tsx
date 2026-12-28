import { buildCached, type Finish, type Solid } from './geo';
import { FINISH, FINISH_GHOST, FINISH_HOVER, FINISH_SELECTED } from './materials';

export type Look = 'normal' | 'hover' | 'selected' | 'ghost';
const LOOKS = { normal: FINISH, hover: FINISH_HOVER, selected: FINISH_SELECTED, ghost: FINISH_GHOST };

/** Renders solids as one mesh per finish. `make` must be a module-level function: its geometry is built once and shared. */
export function Part({ make, look = 'normal', shadow = true }: { make: () => (Solid | Solid[])[]; look?: Look; shadow?: boolean }) {
  const built = buildCached(make);
  return (
    <>
      {(Object.keys(built) as Finish[]).map((f) => (
        <mesh key={f} geometry={built[f]} dispose={null} material={LOOKS[look][f]} castShadow={shadow && look !== 'ghost'} receiveShadow={look !== 'ghost'} />
      ))}
    </>
  );
}
