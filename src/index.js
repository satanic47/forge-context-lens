import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { buildTeamworkGraphPayload, fetchTeamworkGraphViaApi } from './contextEngine.js';

const resolver = new Resolver();

resolver.define('getContext', async (req) => {
  const issueKey = req.context?.extension?.issue?.key || req.payload?.issueKey || 'DEMO-101';
  try {
    const edges = await fetchTeamworkGraphViaApi(api, route, issueKey);
    return buildTeamworkGraphPayload(issueKey, edges);
  } catch (err) {
    // Graceful fallback if Teamwork Graph scope is not yet populated in a fresh sandbox
    return {
      ...buildTeamworkGraphPayload(issueKey, [
        { type: 'GOAL', title: 'Q4 Zero-Downtime Checkout Migration', url: '#', status: 'ON_TRACK' },
        { type: 'DECISION', title: 'ADR-014: Idempotent Webhook Ledger', url: '#', status: 'APPROVED' },
      ]),
      note: `Fallback preview (${err.message})`,
    };
  }
});

export const handler = resolver.getDefinitions();
