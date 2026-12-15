import type { APIRoute } from 'astro';
import data from '../../data/spacecraft-plans.json';

// Geometry of each traced plan, for the 3D view (no prices, no customer data).
export function getStaticPaths() {
  return data.plans.map((p) => ({ params: { id: p.id }, props: { plan: p } }));
}

export const GET: APIRoute = ({ props }) => Response.json((props as any).plan.geometry);
