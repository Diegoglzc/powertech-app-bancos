/**
 * Utility functions for flexible/fuzzy matching during bulk imports
 * Handles ERP naming conventions that differ from internal database records
 */

/**
 * Normalizes text for comparison: removes accents, extra spaces, converts to uppercase
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove accents
    .toUpperCase()
    .trim()
    .replace(/\s+/g, ' '); // Normalize multiple spaces
}

/**
 * Branch mapping from ERP format to internal names
 * ERP format: [CODE] NAME
 * Special case: [GEN] GENERAL → TORREON
 */
const BRANCH_SPECIAL_MAPPINGS: Record<string, string> = {
  '[GEN] GENERAL': 'TORREON',
  'GENERAL': 'TORREON',
  'GEN': 'TORREON',
};

/**
 * Extracts the branch name from ERP format
 * Examples:
 * - "[VER] VERACRUZ" → "VERACRUZ"
 * - "[LEON] LEÓN" → "LEON"
 * - "[EDM] EDOMEX" → "ESTADO DE MEXICO" (via similarity)
 * - "[GEN] GENERAL" → "TORREON" (special case)
 */
export function extractBranchName(erpBranchName: string): string {
  const normalized = normalizeText(erpBranchName);
  
  // Check special mappings first
  for (const [erpKey, dbValue] of Object.entries(BRANCH_SPECIAL_MAPPINGS)) {
    if (normalized.includes(normalizeText(erpKey))) {
      return dbValue;
    }
  }
  
  // Extract name from [CODE] NAME format (supports hyphens in code)
  const match = normalized.match(/^\[[\w-]+\]\s*(.+)$/);
  if (match) {
    return match[1].trim();
  }
  
  return normalized;
}

/**
 * Branch name variations for matching
 */
const BRANCH_VARIATIONS: Record<string, string[]> = {
  'ESTADO DE MEXICO': ['EDOMEX', 'EDO MEX', 'EDO. MEX', 'EDO MEXICO', 'EDOMX'],
  'LEON': ['LEON', 'LEÓN'],
  'VERACRUZ': ['VERACRUZ', 'VER'],
  'MONTERREY': ['MONTERREY', 'MTY'],
  'GUADALAJARA': ['GUADALAJARA', 'GDL'],
  'SERVICIOS': ['SERVICIOS', 'SERV'],
};

/**
 * Finds the best matching branch from the database
 * Returns the branch ID if found, null otherwise
 */
export function findMatchingBranch(
  erpBranchName: string,
  branches: Array<{ id: string; name: string }>
): { id: string; name: string; matchType: 'exact' | 'fuzzy' | 'variation' } | null {
  const extractedName = extractBranchName(erpBranchName);
  const normalizedExtracted = normalizeText(extractedName);
  
  // 1. Try exact match
  for (const branch of branches) {
    if (normalizeText(branch.name) === normalizedExtracted) {
      return { id: branch.id, name: branch.name, matchType: 'exact' };
    }
  }
  
  // 2. Try variation matching
  for (const branch of branches) {
    const normalizedBranchName = normalizeText(branch.name);
    
    // Check if database name has known variations
    const variations = BRANCH_VARIATIONS[normalizedBranchName];
    if (variations) {
      for (const variation of variations) {
        if (normalizedExtracted.includes(normalizeText(variation))) {
          return { id: branch.id, name: branch.name, matchType: 'variation' };
        }
      }
    }
    
    // Check if extracted name matches any variation key
    for (const [dbName, vars] of Object.entries(BRANCH_VARIATIONS)) {
      if (normalizedBranchName === normalizeText(dbName)) {
        for (const variation of vars) {
          if (normalizedExtracted.includes(normalizeText(variation))) {
            return { id: branch.id, name: branch.name, matchType: 'variation' };
          }
        }
      }
    }
  }
  
  // 3. Try partial/contains matching (the extracted name contains the branch name or vice versa)
  for (const branch of branches) {
    const normalizedBranchName = normalizeText(branch.name);
    
    if (normalizedExtracted.includes(normalizedBranchName) || 
        normalizedBranchName.includes(normalizedExtracted)) {
      return { id: branch.id, name: branch.name, matchType: 'fuzzy' };
    }
  }
  
  return null;
}

/**
 * Extracts meaningful name parts from ERP seller format
 * ERP format: "NOMBRE APELLIDO - POWER TECH"
 * Removes company suffix and splits into parts
 */
export function extractSellerNameParts(erpSellerName: string): string[] {
  const normalized = normalizeText(erpSellerName);
  
  // Remove [CODE] prefix (e.g., "[VHGS-TRC-DG] NAME")
  const withoutPrefix = normalized.replace(/^\[[\w-]+\]\s*/, '');
  
  // Remove common suffixes
  const withoutSuffix = withoutPrefix
    .replace(/\s*-\s*POWER\s*TECH\s*$/i, '')
    .replace(/\s*-\s*PT\s*$/i, '')
    .trim();
  
  // Split into individual name parts (keep single chars as potential initials)
  return withoutSuffix.split(/\s+/).filter(part => part.length >= 1);
}

/**
 * Finds the best matching seller from the database
 * Uses multi-part name matching to handle partial names from ERP
 * 
 * Strategy:
 * 1. Extract name parts from ERP name (e.g., ["ALEJANDRO", "ORELLANA"])
 * 2. For each seller in DB, check if ALL parts exist in their full name
 * 3. To avoid false positives with common surnames, require at least 2 parts to match
 */
export function findMatchingSeller(
  erpSellerName: string,
  sellers: Array<{ id: string; name: string }>
): { id: string; name: string; matchType: 'exact' | 'fuzzy'; matchedParts: number } | null {
  const erpParts = extractSellerNameParts(erpSellerName);
  
  if (erpParts.length === 0) return null;

  // Debug: log for Victor cases
  const isVictorCase = erpSellerName.toUpperCase().includes('VICTOR') && erpSellerName.toUpperCase().includes('GONZALEZ');
  if (isVictorCase) {
    console.log('[MATCH DEBUG] ERP input:', erpSellerName);
    console.log('[MATCH DEBUG] Extracted parts:', erpParts);
  }
  
  // 1. Try exact match first
  const normalizedErp = normalizeText(erpSellerName.replace(/\s*-\s*POWER\s*TECH\s*$/i, ''));
  for (const seller of sellers) {
    if (normalizeText(seller.name) === normalizedErp) {
      if (isVictorCase) console.log('[MATCH DEBUG] EXACT match:', seller.name);
      return { id: seller.id, name: seller.name, matchType: 'exact', matchedParts: erpParts.length };
    }
  }
  
  // 2. Multi-part fuzzy matching with abbreviation support
  let bestMatch: { id: string; name: string; matchedParts: number; matchScore: number } | null = null;
  
  for (const seller of sellers) {
    const sellerNameParts = normalizeText(seller.name).split(/\s+/);
    
    let matchedParts = 0;
    let matchScore = 0;
    
    for (const erpPart of erpParts) {
      if (sellerNameParts.some(sellerPart => sellerPart === erpPart)) {
        matchedParts++;
        matchScore += 2;
      } 
      else if (erpPart.length <= 3) {
        const initial = erpPart.replace(/\./g, '');
        if (initial.length >= 1 && sellerNameParts.some(sellerPart => sellerPart.startsWith(initial) && sellerPart.length > initial.length)) {
          matchedParts++;
          matchScore += 1;
        }
      }
    }

    if (isVictorCase) {
      console.log(`[MATCH DEBUG] vs "${seller.name}" → parts=${matchedParts}, score=${matchScore}, sellerParts=${JSON.stringify(sellerNameParts)}`);
    }
    
    const minRequiredParts = Math.min(2, erpParts.length);
    
    if (matchedParts >= minRequiredParts) {
      if (!bestMatch || matchedParts > bestMatch.matchedParts || 
          (matchedParts === bestMatch.matchedParts && matchScore > bestMatch.matchScore)) {
        bestMatch = { id: seller.id, name: seller.name, matchedParts, matchScore };
      }
    }
  }

  if (isVictorCase) {
    console.log('[MATCH DEBUG] WINNER:', bestMatch?.name, 'parts:', bestMatch?.matchedParts, 'score:', bestMatch?.matchScore);
  }
  
  if (bestMatch) {
    return { 
      id: bestMatch.id, 
      name: bestMatch.name, 
      matchType: 'fuzzy', 
      matchedParts: bestMatch.matchedParts 
    };
  }
  
  return null;
}

/**
 * Finds the best matching client from the database
 * Uses normalized comparison with some flexibility
 */
export function findMatchingClient(
  erpClientName: string,
  clients: Array<{ id: string; name: string }>
): { id: string; name: string; matchType: 'exact' | 'fuzzy' } | null {
  const normalizedErp = normalizeText(erpClientName);
  
  // 1. Try exact match
  for (const client of clients) {
    if (normalizeText(client.name) === normalizedErp) {
      return { id: client.id, name: client.name, matchType: 'exact' };
    }
  }
  
  // 2. Try contains match (for cases with slight variations)
  for (const client of clients) {
    const normalizedClient = normalizeText(client.name);
    
    // Check if one contains the other (useful for abbreviations)
    if (normalizedErp.includes(normalizedClient) || normalizedClient.includes(normalizedErp)) {
      return { id: client.id, name: client.name, matchType: 'fuzzy' };
    }
  }
  
  return null;
}
