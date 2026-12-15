import type { APIRoute } from 'astro';
import { ledgerDay } from '../../server/roster';

export const prerender = false;

// The sandbox's day when Roster's sandbox ledger runs; null otherwise (the website then uses today).
export const GET: APIRoute = async () => Response.json({ today: await ledgerDay() }, { headers: { 'cache-control': 'no-store' } });
