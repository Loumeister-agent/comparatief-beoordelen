// Namen en ids van beoordelaars, zoals dit apparaat ze onthoudt.

/** Oude vorm: liet accenten en niet-Latijnse letters weg. Alleen nog voor ids die al bestaan. */
export const legacySlug = (name: string) => name.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
export const slug = (name: string) =>
  name.normalize('NFC').toLowerCase().trim().replace(/\s+/g, '-').replace(/[^\p{L}\p{M}\p{N}-]/gu, '');

export const ownIdKey = (name: string) => `raterId:${name.trim().toLowerCase()}`;
/** Naam van wie een opdracht deelde; de ontvanger kiest een andere. */
export const senderKey = (assignmentId: number) => `afzender-${assignmentId}`;
/** Naam die op dit apparaat alleen voor deze opdracht geldt. */
export const assignmentNameKey = (assignmentId: number) => `raterName:${assignmentId}`;

export const currentName = (assignmentId?: number) =>
  (assignmentId && localStorage.getItem(assignmentNameKey(assignmentId))) || localStorage.getItem('raterName') || '';

/** Een eigen id per naam gaat voor. */
export const raterIdFor = (name: string) => !name ? 'rater-anon' : localStorage.getItem(ownIdKey(name)) ?? `rater-${legacySlug(name)}`;
