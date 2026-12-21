import type { LocationType } from '../../generated/prisma/client';
import { prisma } from '../../config/prisma';
import { nameKey } from './cleanName';
import { assertValidTree, type TreeNode } from './locationTree';

export interface SeedLocationsResult {
  added: number;
  skipped: number;
}

// Writes the place tree to the database. Safe to run again and again:
//  - the whole tree is checked FIRST. A problem stops everything and nothing is written,
//  - everything is written in ONE transaction, level by level with bulk inserts,
//  - a place that already exists (same parent, same name, letter case ignored) is skipped and
//    NOT changed (an admin may have renamed it or switched it off).
export async function seedLocations(tree: unknown): Promise<SeedLocationsResult> {
  assertValidTree(tree);

  const levels: { type: LocationType; childKey: string | null }[] = [
    { type: 'STATE', childKey: 'districts' },
    { type: 'DISTRICT', childKey: 'blocks' },
    { type: 'BLOCK', childKey: 'villages' },
    { type: 'VILLAGE', childKey: null },
  ];

  return prisma.$transaction(
    async (tx) => {
      let added = 0;
      let skipped = 0;

      // The nodes of the current level, each with the id of its parent (null for states).
      let current: { node: TreeNode & Record<string, unknown>; parentId: string | null }[] =
        tree.states.map((node) => ({ node: node as never, parentId: null }));

      for (const level of levels) {
        if (current.length === 0) break;

        // What already exists under these parents.
        const parentIds = [...new Set(current.map((c) => c.parentId))];
        const existing = await tx.location.findMany({
          where:
            level.type === 'STATE'
              ? { type: 'STATE' }
              : { parentId: { in: parentIds as string[] } },
          select: { id: true, name: true, parentId: true },
        });
        const idByKey = new Map(existing.map((e) => [`${e.parentId}|${nameKey(e.name)}`, e.id]));

        const toCreate = current.filter(
          (c) => !idByKey.has(`${c.parentId}|${nameKey(c.node.name)}`),
        );
        skipped += current.length - toCreate.length;

        if (toCreate.length > 0) {
          const created = await tx.location.createManyAndReturn({
            data: toCreate.map((c) => ({
              name: c.node.name.trim(),
              nameHi: c.node.nameHi?.trim() || null,
              code: c.node.code?.trim() || null,
              type: level.type,
              parentId: c.parentId,
            })),
            select: { id: true, name: true, parentId: true },
          });
          added += created.length;
          for (const row of created) idByKey.set(`${row.parentId}|${nameKey(row.name)}`, row.id);
        }

        // The next level: the children of every node (new or old), with the parent id.
        current = level.childKey
          ? current.flatMap((c) => {
              const parentId = idByKey.get(`${c.parentId}|${nameKey(c.node.name)}`)!;
              const children =
                (c.node[level.childKey!] as (TreeNode & Record<string, unknown>)[]) ?? [];
              return children.map((node) => ({ node, parentId }));
            })
          : [];
      }

      return { added, skipped };
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}
