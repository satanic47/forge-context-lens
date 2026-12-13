import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTeamworkGraphPayload } from '../src/contextEngine.js';

test('buildTeamworkGraphPayload scores a fully documented issue as SHIP READY', () => {
  const result = buildTeamworkGraphPayload('proj-104', [
    { type: 'GOAL', title: 'Q4 Reliability', url: 'https://example.com/goal', status: 'ON_TRACK' },
    { type: 'DECISION', title: 'ADR-014', url: 'https://example.com/adr', status: 'APPROVED' },
    { type: 'PULL_REQUEST', title: 'PR #42', url: 'https://example.com/pr', status: 'MERGED' },
  ]);

  assert.equal(result.issueKey, 'PROJ-104');
  assert.equal(result.contextHealthScore, 100);
  assert.equal(result.grade, 'SHIP READY');
  assert.deepEqual(result.gaps, []);
});

test('buildTeamworkGraphPayload penalizes open blockers and missing ADRs', () => {
  const result = buildTeamworkGraphPayload('PROJ-209', [
    { type: 'BLOCKER', title: 'DB migration pending', url: '#', status: 'OPEN' },
  ]);

  assert.equal(result.contextHealthScore, 25);
  assert.equal(result.grade, 'AT RISK');
  assert.equal(result.gaps.length, 3);
});
