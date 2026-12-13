export {
  asRecord,
  readArray,
  readBoolean,
  readOptionalBoolean,
  readFirstNumber,
  readFirstString,
  readNumber,
  readOptionalNumber,
  readOptionalString,
  readString,
} from './payload-parse.util';

export {
  type DateBoundary,
  formatVietnamDate,
  formatVietnamDateTime,
  formatVietnamDateTimeLocalInput,
  formatVietnamDateTimeWithSeconds,
  formatVietnameseDateInput,
  parseDateInputToIso,
  parseVietnamDateTimeToIso,
} from './date-format.util';

export {
  type MultiRolePrincipal,
  type StandardRoleFamily,
  canEditDroneFleet,
  canManageDroneFleet,
  canManagePreMission,
  canPerformDroneBist,
  canViewDroneTechnicalHistory,
  extractRoleFamilies,
  hasAnyRoleFamily,
} from './role-access.util';

export {
  type ParsedGpsCoordinates,
  formatGpsPair,
  parseGpsCoordinates,
} from './gps-parse.util';

export { readPaginationMeta } from './pagination.util';

export {
  type ContiguousToggleResult,
  CONTIGUOUS_TOWER_RANGE_ERROR,
  isContiguousTowerRange,
  normalizeContiguousSelection,
  sameTowerSequence,
  toggleContiguousTower,
} from './contiguous-tower-range';
