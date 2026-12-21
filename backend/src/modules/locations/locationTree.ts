import { nameKey } from './cleanName';

// The shape of prisma/seed-data/locations.json. The levels are fixed:
// states > districts > blocks > villages (a "village" is a gram panchayat).
export interface TreeNode {
  name: string;
  nameHi?: string | null;
  code?: string | null;
}
export type VillageNode = TreeNode;
export interface BlockNode extends TreeNode {
  villages: VillageNode[];
}
export interface DistrictNode extends TreeNode {
  blocks: BlockNode[];
}
export interface StateNode extends TreeNode {
  districts: DistrictNode[];
}
export interface LocationTree {
  _source?: string;
  states: StateNode[];
}

export class LocationTreeError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    const shown = problems.slice(0, 20).join('\n');
    const more = problems.length > 20 ? `\n... and ${problems.length - 20} more` : '';
    super(`The location tree is not valid:\n${shown}${more}`);
    this.problems = problems;
  }
}

const MIN = 2;
const MAX = 100;

function checkNode(node: unknown, where: string, problems: string[]): node is TreeNode {
  if (typeof node !== 'object' || node === null) {
    problems.push(`${where}: is not an object`);
    return false;
  }
  const { name, nameHi, code } = node as Record<string, unknown>;
  if (typeof name !== 'string' || name.trim() === '') {
    problems.push(`${where}: the name is missing`);
    return false;
  }
  if (name.trim().length < MIN || name.trim().length > MAX) {
    problems.push(`${where} "${name}": the name must be ${MIN} to ${MAX} characters`);
  }
  if (name !== name.trim()) problems.push(`${where} "${name}": the name has spaces at the ends`);
  if (nameHi != null && (typeof nameHi !== 'string' || nameHi.trim().length > MAX)) {
    problems.push(`${where} "${name}": nameHi must be text of at most ${MAX} characters`);
  }
  if (code != null && (typeof code !== 'string' || code.trim() === '')) {
    problems.push(`${where} "${name}": code must be text`);
  }
  return true;
}

// Checks the WHOLE tree and returns every problem (it does not stop at the first).
export function findTreeProblems(tree: unknown): string[] {
  const problems: string[] = [];
  const states = (tree as LocationTree | null)?.states;
  if (!Array.isArray(states)) return ['"states" must be a list'];

  const checkChildren = (
    children: unknown,
    parentLabel: string,
    levelName: string,
    parentWhere: string,
    visit: (child: Record<string, unknown>, where: string) => void,
  ) => {
    if (!Array.isArray(children)) {
      problems.push(`${parentWhere}: "${levelName}" must be a list`);
      return;
    }
    const seen = new Map<string, string>();
    for (const child of children) {
      const where = `${parentLabel} > ${levelName.replace(/s$/, '')}`;
      if (!checkNode(child, where, problems)) continue;
      const key = nameKey((child as TreeNode).name);
      if (seen.has(key)) {
        problems.push(`${where} "${(child as TreeNode).name}": written twice under ${parentLabel}`);
      }
      seen.set(key, (child as TreeNode).name);
      visit(
        child as unknown as Record<string, unknown>,
        `${parentLabel} / ${(child as TreeNode).name}`,
      );
    }
  };

  checkChildren(states, 'root', 'states', 'root', (state, stateLabel) => {
    checkChildren(
      state.districts,
      stateLabel,
      'districts',
      stateLabel,
      (district, districtLabel) => {
        checkChildren(
          district.blocks,
          districtLabel,
          'blocks',
          districtLabel,
          (block, blockLabel) => {
            checkChildren(block.villages, blockLabel, 'villages', blockLabel, () => {});
          },
        );
      },
    );
  });

  return problems;
}

// Throws one error that lists every problem. Used before anything is written.
export function assertValidTree(tree: unknown): asserts tree is LocationTree {
  const problems = findTreeProblems(tree);
  if (problems.length > 0) throw new LocationTreeError(problems);
}
