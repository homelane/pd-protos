// Timeline's planner, for the customer app. Timeline owns the plan; the customer app runs Timeline's own code to
// show a home without a plan of record what lies ahead, as Timeline would plan it. make-customer.sh bundles this
// file (esbuild, at build time) into the customer page as TIMELINE_PLANNER. Rebuild after Timeline's scheduler,
// rulebook or default assumptions change. The same files showcase.js imports; don't move or rename them.
import { makePlan } from '../../../Timeline Alterego/server/src/schedule/plan.js'
import { TL_TO_ROSTER } from '../../../Timeline Alterego/server/src/roster/map.js'
import { withContext } from '../../../Timeline Alterego/server/src/roster/context.js'
import rulebook from '../../../Timeline Alterego/server/data/rulebook.json'
import assumptions from '../../../Timeline Alterego/server/data/assumptions.default.json'

globalThis.TIMELINE_PLANNER = { makePlan, TL_TO_ROSTER, withContext, rulebook, assumptions }
