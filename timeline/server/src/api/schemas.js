// Request body schemas. Each is built fresh so no two routes share an object.
export const ISO = '^\\d{4}-\\d{2}-\\d{2}$';
const isoOrNull = () => ({ type: ['string', 'null'], pattern: ISO });

export const overridesSchema = () => ({
  type: 'object',
  properties: {
    items: { type: 'object', additionalProperties: { type: 'object', properties: { tier: { enum: ['A', 'B', 'C', null] }, excluded: { type: 'boolean' }, where: { enum: ['factory', 'site', null] } }, additionalProperties: false } },
    toggles: { type: 'object', additionalProperties: { type: 'boolean' } },
    // a what-if: QC finds a part that has to be re-ordered
    snagOrders: { type: 'boolean' },
    // facts about the site: when the keys are in hand, and whether we may measure before that
    site: { type: 'object', properties: { possession: isoOrNull(), measurementAllowed: { type: 'boolean' } }, additionalProperties: false },
  },
  additionalProperties: false,
});

export const planBody = () => ({
  type: 'object', required: ['quoteUuid'],
  properties: { quoteUuid: { type: 'string' }, moveIn: isoOrNull(), asOf: isoOrNull(), overrides: overridesSchema() },
});

export const compareBody = () => ({
  type: 'object', required: ['quoteUuids'],
  properties: {
    quoteUuids: { type: 'array', minItems: 2, maxItems: 3, items: { type: 'string' } },
    moveIn: isoOrNull(), asOf: isoOrNull(),
    overrides: { type: 'object', additionalProperties: overridesSchema() },
  },
});

export const publishBody = () => ({
  type: 'object', required: ['quoteUuid'],
  properties: { quoteUuid: { type: 'string' }, moveIn: isoOrNull(), overrides: overridesSchema() },
  additionalProperties: false,
});

export const savePlanBody = () => ({
  type: 'object', required: ['quoteUuid'],
  properties: {
    id: { type: 'string' }, name: { type: 'string', maxLength: 120 }, quoteUuid: { type: 'string' }, moveIn: isoOrNull(),
    overrides: overridesSchema(), compareWith: { type: 'array', items: { type: 'string' }, maxItems: 2 },
  },
});

export const assumptionsBody = () => ({ type: 'object', required: ['values'], properties: { values: { type: 'object' } } });
