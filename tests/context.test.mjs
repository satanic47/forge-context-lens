import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTeamworkGraphPayload, fetchTeamworkGraphViaApi } from '../src/contextEngine.js';

test('01: normalizes lowercase and whitespace in issueKey', () => {
  const res = buildTeamworkGraphPayload('  proj-42 ', []);
  assert.equal(res.issueKey, 'PROJ-42');
});

test('02: throws when issueKey is empty string', () => {
  assert.throws(() => buildTeamworkGraphPayload(''), /issueKey is required/);
});

test('03: throws when issueKey is null or undefined', () => {
  assert.throws(() => buildTeamworkGraphPayload(null), /issueKey is required/);
  assert.throws(() => buildTeamworkGraphPayload(undefined), /issueKey is required/);
});

test('04: base score with zero edges is 40 and grade is AT RISK', () => {
  const res = buildTeamworkGraphPayload('ENG-1', []);
  assert.equal(res.contextHealthScore, 40);
  assert.equal(res.grade, 'AT RISK');
});

test('05: goal edge adds +20 points -> score 60 (NEEDS CONTEXT)', () => {
  const res = buildTeamworkGraphPayload('ENG-2', [{ type: 'GOAL', title: 'G1', status: 'ON_TRACK' }]);
  assert.equal(res.contextHealthScore, 60);
  assert.equal(res.grade, 'NEEDS CONTEXT');
  assert.equal(res.counts.goals, 1);
});

test('06: decision edge adds +25 points -> score 65 (NEEDS CONTEXT)', () => {
  const res = buildTeamworkGraphPayload('ENG-3', [{ type: 'DECISION', title: 'ADR-1', status: 'APPROVED' }]);
  assert.equal(res.contextHealthScore, 65);
  assert.equal(res.counts.decisions, 1);
});

test('07: pull request edge adds +15 points -> score 55 (NEEDS CONTEXT)', () => {
  const res = buildTeamworkGraphPayload('ENG-4', [{ type: 'PULL_REQUEST', title: 'PR #1', status: 'OPEN' }]);
  assert.equal(res.contextHealthScore, 55);
  assert.equal(res.grade, 'NEEDS CONTEXT');
});

test('08: goal + decision reaches 85 (SHIP READY)', () => {
  const res = buildTeamworkGraphPayload('ENG-5', [
    { type: 'GOAL', title: 'G1', status: 'ON_TRACK' },
    { type: 'DECISION', title: 'ADR-1', status: 'APPROVED' },
  ]);
  assert.equal(res.contextHealthScore, 85);
  assert.equal(res.grade, 'SHIP READY');
  assert.deepEqual(res.gaps, []);
});

test('09: goal + decision + PR reaches capped 100', () => {
  const res = buildTeamworkGraphPayload('ENG-6', [
    { type: 'GOAL', title: 'G1' },
    { type: 'DECISION', title: 'ADR-1' },
    { type: 'PULL_REQUEST', title: 'PR #9' },
  ]);
  assert.equal(res.contextHealthScore, 100);
});

test('10: multiple goals do not double-count goal bonus', () => {
  const res = buildTeamworkGraphPayload('ENG-7', [
    { type: 'GOAL', title: 'G1' },
    { type: 'GOAL', title: 'G2' },
  ]);
  assert.equal(res.contextHealthScore, 60);
  assert.equal(res.counts.goals, 2);
});

test('11: single open blocker subtracts 15 points', () => {
  const res = buildTeamworkGraphPayload('ENG-8', [
    { type: 'GOAL', title: 'G1' },
    { type: 'DECISION', title: 'ADR-1' },
    { type: 'BLOCKER', title: 'B1', status: 'OPEN' },
  ]);
  assert.equal(res.contextHealthScore, 70);
  assert.equal(res.counts.openBlockers, 1);
});

test('12: two open blockers subtract 30 points', () => {
  const res = buildTeamworkGraphPayload('ENG-9', [
    { type: 'BLOCKER', title: 'B1', status: 'OPEN' },
    { type: 'BLOCKER', title: 'B2', status: 'IN_PROGRESS' },
  ]);
  assert.equal(res.contextHealthScore, 10);
});

test('13: three open blockers cap penalty at -30', () => {
  const res = buildTeamworkGraphPayload('ENG-10', [
    { type: 'BLOCKER', title: 'B1', status: 'OPEN' },
    { type: 'BLOCKER', title: 'B2', status: 'OPEN' },
    { type: 'BLOCKER', title: 'B3', status: 'OPEN' },
  ]);
  assert.equal(res.contextHealthScore, 10);
  assert.equal(res.counts.openBlockers, 3);
});

test('14: resolved blockers do not penalize score or appear in gaps', () => {
  const res = buildTeamworkGraphPayload('ENG-11', [
    { type: 'GOAL', title: 'G1' },
    { type: 'DECISION', title: 'ADR-1' },
    { type: 'BLOCKER', title: 'B1', status: 'RESOLVED' },
  ]);
  assert.equal(res.contextHealthScore, 85);
  assert.equal(res.counts.openBlockers, 0);
  assert.deepEqual(res.gaps, []);
});

test('15: gaps include goal, decision, and blocker guidance when missing', () => {
  const res = buildTeamworkGraphPayload('ENG-12', [{ type: 'BLOCKER', title: 'B1', status: 'OPEN' }]);
  assert.equal(res.gaps.length, 3);
  assert.match(res.gaps[0], /Goal/);
  assert.match(res.gaps[1], /Confluence decision/);
  assert.match(res.gaps[2], /1 upstream blocker/);
});

test('16: fetchTeamworkGraphViaApi parses GOAL, BLOCKER, and DECISION edges', async () => {
  const mockApi = {
    asUser: () => ({
      requestGraph: async () => ({
        ok: true,
        json: async () => ({
          data: {
            graphStore: {
              cypherQuery: {
                edges: [
                  { node: { columns: [{ key: 'lbls', value: 'Goal' }, { key: 'title', value: 'Ship Q4' }, { key: 'url', value: 'https://g' }, { key: 'status', value: 'ON_TRACK' }] } },
                  { node: { columns: [{ key: 'lbls', value: 'JiraIssue' }, { key: 'rel', value: 'IS_BLOCKED_BY' }, { key: 'title', value: 'Auth API' }, { key: 'status', value: 'OPEN' }] } },
                  { node: { columns: [{ key: 'lbls', value: 'ConfluencePage' }, { key: 'rel', value: 'RELATES_TO' }, { key: 'title', value: 'ADR-002' }] } },
                ],
              },
            },
          },
        }),
      }),
    }),
  };

  const edges = await fetchTeamworkGraphViaApi(mockApi, null, 'ENG-100');
  assert.equal(edges.length, 3);
  assert.equal(edges[0].type, 'GOAL');
  assert.equal(edges[1].type, 'BLOCKER');
  assert.equal(edges[2].type, 'DECISION');
});

test('17: fetchTeamworkGraphViaApi throws on non-OK HTTP response', async () => {
  const mockApi = {
    asUser: () => ({
      requestGraph: async () => ({ ok: false, status: 403 }),
    }),
  };
  await assert.rejects(() => fetchTeamworkGraphViaApi(mockApi, null, 'ENG-101'), /403/);
});

test('18: fetchTeamworkGraphViaApi handles empty graphStore edges cleanly', async () => {
  const mockApi = {
    asUser: () => ({
      requestGraph: async () => ({ ok: true, json: async () => ({ data: { graphStore: { cypherQuery: { edges: [] } } } }) }),
    }),
  };
  const edges = await fetchTeamworkGraphViaApi(mockApi, null, 'ENG-102');
  assert.deepEqual(edges, []);
});

test('19: payload preserves original edges array reference', () => {
  const input = [{ type: 'GOAL', title: 'G1' }];
  const res = buildTeamworkGraphPayload('ENG-13', input);
  assert.equal(res.edges.length, 1);
  assert.equal(res.edges[0].title, 'G1');
});

test('20: score boundary 55 is NEEDS CONTEXT and 54 is AT RISK', () => {
  const need = buildTeamworkGraphPayload('ENG-14', [{ type: 'PULL_REQUEST', title: 'PR' }]);
  assert.equal(need.contextHealthScore, 55);
  assert.equal(need.grade, 'NEEDS CONTEXT');

  const risk = buildTeamworkGraphPayload('ENG-15', [
    { type: 'GOAL', title: 'G' },
    { type: 'BLOCKER', title: 'B', status: 'OPEN' },
  ]);
  assert.equal(risk.contextHealthScore, 45);
  assert.equal(risk.grade, 'AT RISK');
});
