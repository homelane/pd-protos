// Which assistant conversation a button opens. Pages keep their links (for crawlers
// and for anyone without JavaScript); the assistant takes the click when it can.
const BY_HREF: Record<string, string> = {
  '/estimate': 'estimate',
  '/plan-your-move-in': 'plan',
  '/is-my-home-ready': 'ready',
  '/what-do-i-pay-and-when': 'payments',
  '/studio-visit': 'visit',
  '/see-your-home-in-3d': 'home3d',
};

// A page whose first block is a tool opens straight into that conversation.
const BY_BLOCK: Record<string, string> = {
  estimator: 'estimate',
  answerFirst: 'plan',
  lookPicker: 'looks',
  planner: 'plan',
  readiness: 'ready',
  paymentCalendar: 'payments',
  studioVisit: 'visit',
  dollhouse: 'home3d',
};

export const flowFor = (href: string | undefined): string | undefined => (href ? BY_HREF[href] : undefined);
export const pageFlow = (blocks: { type: string }[]): string | null => BY_BLOCK[blocks[0]?.type] ?? null;
