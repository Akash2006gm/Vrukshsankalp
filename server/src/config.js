// Central settings for VrukshSankalp monitoring rules and green cover estimates.
// Students can adjust these constants in one place without hunting through SQL queries.

// Number of days without an update before a living tree is flagged as Overdue
export const OVERDUE_DAYS = 30;

// Trees with 23+ days since last update appear in a caretaker's "Due this week" checklist
export const DUE_SOON_DAYS = 23;

// Estimated canopy area in square metres for each canopy_size category
export const CANOPY_AREA_SQM = {
  small: 4,
  medium: 12,
  large: 28,
};

// Large-canopy shade trees vs medium fruit/ornamental trees
const LARGE_SPECIES = new Set(['Banyan', 'Peepal', 'Rain Tree', 'Tamarind', 'Neem', 'Arjun']);
const MEDIUM_SPECIES = new Set(['Mango', 'Jamun', 'Gulmohar', 'Pongamia', 'Ashoka']);

/**
 * Picks a sensible default canopy_size ('small' | 'medium' | 'large')
 * based on tree species and how many months ago it was planted.
 */
export function getDefaultCanopySize(species, plantedDate) {
  const planted = plantedDate ? new Date(plantedDate) : new Date();
  const ageMonths = Math.max(
    0,
    (Date.now() - planted.getTime()) / (1000 * 60 * 60 * 24 * 30.4)
  );

  // Newly planted saplings (< 3 months) start with a small canopy
  if (ageMonths < 3) {
    return 'small';
  }
  if (ageMonths >= 12 && LARGE_SPECIES.has(species)) {
    return 'large';
  }
  if (LARGE_SPECIES.has(species) || MEDIUM_SPECIES.has(species)) {
    return 'medium';
  }
  return 'small';
}
