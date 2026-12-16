/** Catalog creation is available to approved accounts; other writes keep their existing permissions. */
export function canCreateStatementParty(isAdmin: boolean, isApproved: boolean | null): boolean {
  return isAdmin || isApproved === true;
}