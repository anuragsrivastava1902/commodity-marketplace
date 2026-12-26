import { ConflictError, NotFoundError } from '../../utils/errors';
import { findListing, findPaths } from '../listings/listings.repository';
import { isOpenForSale } from '../listings/listings.visibility';
import { findRequirement } from '../requirements/requirements.repository';
import { isOpenForDemand } from '../requirements/requirements.visibility';

export type SourceType = 'SUPPLY' | 'REQUIREMENT';

// What an enquiry remembers about its source, at the time it is sent. It never changes after that.
export interface Snapshot {
  // `code` (for example MILK) is for the icon. Enquiries sent before it was saved have none.
  commodity: { id: string; code?: string; name: string; nameHi: string | null };
  unit: { name: string; nameHi: string | null; symbol: string };
  // Price per unit of the listing, or the expected price of the requirement (may be empty).
  pricePerUnit: number | null;
  place: Array<{ name: string; nameHi: string | null; type: string }>;
  receiverBusinessName: string;
  senderBusinessName: string | null;
}

export interface OpenSource {
  type: SourceType;
  id: string;
  ownerOrganisationId: string;
  // Supply only: how much is available now (a check, nothing is reserved).
  availableQuantity: number | null;
  snapshot: Omit<Snapshot, 'senderBusinessName'>;
}

const NOT_FOUND = () => new NotFoundError('Not found');

// The error for a source that was public once but is not open now (sold, paused, expired...).
export const sourceNotOpen = () =>
  new ConflictError('This is not open any more', [{ field: 'source', code: 'SOURCE_NOT_OPEN' }]);

// Finds the source and checks that it is open (the same functions as the marketplace and the
// requirements list: one rule). A made-up id and a Draft give 404. A source that is not open any
// more gives 409 SOURCE_NOT_OPEN.
export async function loadOpenSource(type: SourceType, id: string): Promise<OpenSource> {
  if (type === 'SUPPLY') {
    const row = await findListing(id);
    if (!row || row.status === 'DRAFT') throw NOT_FOUND();
    if (!isOpenForSale(row)) throw sourceNotOpen();
    const paths = await findPaths([row.locationId]);
    return {
      type,
      id,
      ownerOrganisationId: row.organisationId,
      availableQuantity: row.quantityAvailable.toNumber(),
      snapshot: {
        commodity: {
          id: row.commodity.id,
          code: row.commodity.code,
          name: row.commodity.name,
          nameHi: row.commodity.nameHi,
        },
        unit: {
          name: row.commodity.unit.name,
          nameHi: row.commodity.unit.nameHi,
          symbol: row.commodity.unit.symbol,
        },
        pricePerUnit: row.pricePerUnit.toNumber(),
        place: (paths.get(row.locationId) ?? []).map(({ name, nameHi, type }) => ({
          name,
          nameHi,
          type,
        })),
        receiverBusinessName: row.organisation.name,
      },
    };
  }

  const row = await findRequirement(id);
  if (!row) throw NOT_FOUND();
  if (!isOpenForDemand(row)) throw sourceNotOpen();
  const paths = await findPaths([row.locationId]);
  return {
    type,
    id,
    ownerOrganisationId: row.organisationId,
    availableQuantity: null,
    snapshot: {
      commodity: {
        id: row.commodity.id,
        code: row.commodity.code,
        name: row.commodity.name,
        nameHi: row.commodity.nameHi,
      },
      unit: {
        name: row.commodity.unit.name,
        nameHi: row.commodity.unit.nameHi,
        symbol: row.commodity.unit.symbol,
      },
      pricePerUnit: row.expectedPricePerUnit ? row.expectedPricePerUnit.toNumber() : null,
      place: (paths.get(row.locationId) ?? []).map(({ name, nameHi, type }) => ({
        name,
        nameHi,
        type,
      })),
      receiverBusinessName: row.organisation.name,
    },
  };
}
