import type { BusinessType, Organisation, OrganisationRole } from '../../generated/prisma/client';

// One step of the path from the state down to the business's place.
export interface PathItem {
  id: string;
  name: string;
  nameHi: string | null;
  type: 'STATE' | 'DISTRICT' | 'BLOCK' | 'VILLAGE';
}

// The ONLY way to turn a database business into something we send out. It lists the fields one
// by one, so a new column can never leak by mistake. `path` goes from the state down; the
// place of the business is its last item.
export function toOrganisation(
  organisation: Pick<Organisation, 'id' | 'name' | 'phone' | 'isActive' | 'createdAt'> & {
    businessType: BusinessType;
  },
  myRole: OrganisationRole,
  path: PathItem[],
) {
  const place = path[path.length - 1];
  return {
    id: organisation.id,
    name: organisation.name,
    businessType: organisation.businessType,
    phone: organisation.phone,
    isActive: organisation.isActive,
    myRole,
    createdAt: organisation.createdAt,
    location: {
      id: place.id,
      name: place.name,
      nameHi: place.nameHi,
      type: place.type,
      path: path.map((item) => ({
        id: item.id,
        name: item.name,
        nameHi: item.nameHi,
        type: item.type,
      })),
    },
  };
}
