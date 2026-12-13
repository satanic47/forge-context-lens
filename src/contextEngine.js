/**
 * Pure Teamwork Graph & Jira Context Health scoring engine.
 * Works inside Forge runtime and locally in Node tests.
 */

export function buildTeamworkGraphPayload(issueKey, graphEdges = []) {
  const normalizedKey = String(issueKey || '').trim().toUpperCase();
  if (!normalizedKey) {
    throw new Error('issueKey is required');
  }

  const goals = graphEdges.filter((e) => e.type === 'GOAL');
  const decisions = graphEdges.filter((e) => e.type === 'DECISION');
  const blockers = graphEdges.filter((e) => e.type === 'BLOCKER');
  const pullRequests = graphEdges.filter((e) => e.type === 'PULL_REQUEST');

  let score = 40; // Base score for existing tracked Jira issue
  if (goals.length > 0) score += 20;
  if (decisions.length > 0) score += 25;
  if (pullRequests.length > 0) score += 15;
  score -= Math.min(30, blockers.filter((b) => b.status !== 'RESOLVED').length * 15);
  score = Math.max(0, Math.min(100, score));

  const gaps = [];
  if (goals.length === 0) gaps.push('Link this issue to an Atlassian Goal in Teamwork Graph.');
  if (decisions.length === 0) gaps.push('Attach a Confluence decision/ADR page so rationale is preserved.');
  const openBlockers = blockers.filter((b) => b.status !== 'RESOLVED');
  if (openBlockers.length > 0) {
    gaps.push(`Resolve ${openBlockers.length} upstream blocker(s) before release.`);
  }

  return {
    issueKey: normalizedKey,
    contextHealthScore: score,
    grade: score >= 80 ? 'SHIP READY' : score >= 55 ? 'NEEDS CONTEXT' : 'AT RISK',
    counts: {
      goals: goals.length,
      decisions: decisions.length,
      openBlockers: openBlockers.length,
      pullRequests: pullRequests.length,
    },
    edges: graphEdges,
    gaps,
  };
}

export async function fetchTeamworkGraphViaApi(apiClient, routeFn, issueKey) {
  const query = `
    query ContextLensGraph($key: String!) {
      graphStore {
        cypherQuery(query: "MATCH (i:JiraIssue {key: $key})-[r]-(n) RETURN type(r) AS rel, labels(n) AS lbls, n.title AS title, n.url AS url, n.status AS status LIMIT 25", params: {key: $key}) {
          edges { node { columns { key value } } }
        }
      }
    }
  `;
  const res = await apiClient.asUser().requestGraph(query, { key: issueKey });
  if (!res.ok) {
    throw new Error(`Teamwork Graph API returned ${res.status}`);
  }
  const body = await res.json();
  const rows = body?.data?.graphStore?.cypherQuery?.edges || [];
  return rows.map((row) => {
    const cols = Object.fromEntries((row?.node?.columns || []).map((c) => [c.key, c.value]));
    return {
      type: String(cols.lbls || 'DECISION').toUpperCase().includes('GOAL')
        ? 'GOAL'
        : String(cols.rel || '').toUpperCase().includes('BLOCK')
        ? 'BLOCKER'
        : 'DECISION',
      title: cols.title || 'Linked node',
      url: cols.url || '#',
      status: cols.status || 'OPEN',
    };
  });
}
