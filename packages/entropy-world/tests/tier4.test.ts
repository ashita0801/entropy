import type { DomainEvent } from '@entropy/contracts';
import { createDemoSeed, createEngine, createInMemoryEventStore, DEMO_NOW, PRICE_IN_TIME_POLICY, project, resetDemo, type Engine } from '@entropy/core';
import { describe, expect, it } from 'vitest';
import {
  consciousChoiceNullPresence,
  MORVEX_LINES,
  selectMorvexCue,
  selectNullCue,
  selectTickCue,
  selectTickLines,
  TICK_LINES,
} from '../src/index';

const DAY = 86_400_000;
const ARCH = 'demo-task-architecture';
const INVOICE = 'demo-task-cloud-invoice';
const NOTES = 'demo-task-semester-notes';
let n = 0;
const cid = () => `t4-${++n}`;
const at = DEMO_NOW;
const protect = (e: Engine, taskId: string, consciousChoiceId: string) =>
  e.submit({ type: 'ProtectTask', commandId: cid(), issuedAt: at, taskId, consciousChoiceId });
const release = (e: Engine, taskId: string, consciousChoiceId?: string) =>
  e.submit({ type: 'ReleaseTask', commandId: cid(), issuedAt: at, taskId, ...(consciousChoiceId ? { consciousChoiceId } : {}) });
const presence = (e: Engine) => selectNullCue({ state: e.stateAt(at), resolvePresence: consciousChoiceNullPresence }).presence;

describe('ProtectTask', () => {
  it('rejects missing, inactive and already protected tasks', () => {
    const e = resetDemo();
    expect(protect(e, 'missing', 'c1').status).toBe('rejected');
    e.submit({ type: 'CompleteTask', commandId: cid(), issuedAt: at, taskId: NOTES });
    expect(protect(e, NOTES, 'c1').status).toBe('rejected');
    expect(protect(e, ARCH, 'c1').status).toBe('accepted');
    release(e, INVOICE, 'c1');
    expect(protect(e, ARCH, 'c2')).toMatchObject({ status: 'rejected', reason: expect.stringContaining('gold seal') });
  });

  it('leaves due date, importance, status and money projections unchanged', () => {
    const e = resetDemo();
    const before = e.stateAt(at).tasks.find((t) => t.id === ARCH)!;
    const projectionBefore = project(e.history(), { fromAsOf: at, toAsOf: at + 14 * DAY });
    expect(protect(e, ARCH, 'c1').status).toBe('accepted');
    const after = e.stateAt(at).tasks.find((t) => t.id === ARCH)!;
    expect(after).toMatchObject({ dueAt: before.dueAt, importance: before.importance, status: 'active', protected: true });
    const projectionAfter = project(e.history(), { fromAsOf: at, toAsOf: at + 14 * DAY });
    expect(projectionAfter.charges).toEqual(projectionBefore.charges);
    expect(projectionAfter.at.budget).toEqual(projectionBefore.at.budget);
    expect(PRICE_IN_TIME_POLICY.lateFeeCents).toBe(1_500);
  });

  it('a protected task can still be postponed and released later (not a lock)', () => {
    const e = resetDemo();
    protect(e, ARCH, 'c1');
    expect(e.submit({ type: 'PostponeTask', commandId: cid(), issuedAt: at, taskId: ARCH }).status).toBe('accepted');
    expect(release(e, ARCH).status).toBe('accepted');
  });
});

describe('Conscious Choice completion and The Null', () => {
  it('ordinary releases work without metadata and do not complete a choice', () => {
    const e = resetDemo();
    expect(release(e, NOTES).status).toBe('accepted');
    expect(e.history().at(-1)?.payload).toEqual({});
    expect(presence(e)).toBe('present');
    protect(e, ARCH, 'c1');
    expect(release(e, INVOICE).status).toBe('accepted');
    expect(presence(e)).toBe('present');
  });

  it('completes only with the same choice ID and a different task', () => {
    const e = resetDemo();
    protect(e, ARCH, 'c1');
    expect(release(e, ARCH, 'c1')).toMatchObject({ status: 'rejected', reason: expect.stringContaining('different') });
    expect(release(e, INVOICE, 'other')).toMatchObject({ status: 'rejected' });
    expect(presence(e)).toBe('present');
    expect(release(e, INVOICE, 'c1').status).toBe('accepted');
    expect(presence(e)).toBe('faint');
    expect(e.stateAt(at).consciousChoices).toEqual([
      { id: 'c1', protectedTaskId: ARCH, protectedAt: at, releasedTaskId: INVOICE, releasedAt: at, complete: true },
    ]);
  });

  it('only one incomplete choice at a time; an incomplete choice can be resumed without re-protecting', () => {
    const e = resetDemo();
    protect(e, ARCH, 'c1');
    expect(protect(e, NOTES, 'c2')).toMatchObject({ status: 'rejected', reason: expect.stringContaining('in progress') });
    expect(e.history().filter((ev) => ev.type === 'TaskProtected')).toHaveLength(1);
    expect(release(e, NOTES, 'c1').status).toBe('accepted');
  });

  it('a rejected second command never completes the ending', () => {
    const e = resetDemo();
    protect(e, ARCH, 'c1');
    expect(release(e, 'missing', 'c1').status).toBe('rejected');
    expect(presence(e)).toBe('present');
  });

  it('a completed pair in another generation does not affect this one', () => {
    const g1 = resetDemo();
    protect(g1, ARCH, 'c1');
    release(g1, INVOICE, 'c1');
    expect(presence(g1)).toBe('faint');
    const g2 = resetDemo();
    expect(presence(g2)).toBe('present');
  });

  it('old TaskReleased events with an empty payload still replay', () => {
    const store = createInMemoryEventStore();
    for (const ev of createDemoSeed()) store.append(ev);
    const e = createEngine(store);
    const legacy: DomainEvent = { id: 'evt-legacy', seq: 7, occurredAt: at, entityId: NOTES, schemaVersion: 1, commandId: 'legacy', type: 'TaskReleased', payload: {} };
    store.append(legacy);
    expect(e.stateAt(at).tasks.find((t) => t.id === NOTES)?.status).toBe('released');
  });
});

describe('Tick lines', () => {
  it('persistent line always shown; acknowledgement is separate and subordinate', () => {
    const e = createEngine(createInMemoryEventStore());
    e.submit({ type: 'CreateTask', commandId: cid(), issuedAt: 0, taskId: 'b', title: 'B', importance: 2, dueAt: 10 });
    e.submit({ type: 'CreateTask', commandId: cid(), issuedAt: 0, taskId: 'a', title: 'A', importance: 2 });
    const done = e.submit({ type: 'CompleteTask', commandId: cid(), issuedAt: 20, taskId: 'a' });
    if (done.status !== 'accepted') throw new Error('setup');
    const lines = selectTickLines(selectTickCue({ state: e.stateAt(20), newlyAcceptedEvent: done.event }));
    expect(lines).toEqual({ persistent: TICK_LINES.concerned, reaction: TICK_LINES.acknowledged });
    expect(selectTickLines(selectTickCue({ state: e.stateAt(20) })).reaction).toBeUndefined();
  });
});

describe('Morvex lines', () => {
  it('reflects the real D-02 conditions', () => {
    const demo = resetDemo().stateAt(DEMO_NOW);
    expect(selectMorvexCue({ state: demo }).line).toBe(MORVEX_LINES.costOnly);
    const later = resetDemo().stateAt(DEMO_NOW + 40 * DAY);
    expect(selectMorvexCue({ state: later }).line).toBe(MORVEX_LINES.leak);
  });

  it('age-only and silent cases', () => {
    const e = createEngine(createInMemoryEventStore());
    e.submit({ type: 'AddSubscription', commandId: cid(), issuedAt: 0, subscriptionId: 's', name: 'Big', amountCents: 200_000, cadence: 'monthly' });
    expect(selectMorvexCue({ state: e.stateAt(DAY) }).line).toBeUndefined();
    expect(selectMorvexCue({ state: e.stateAt(40 * DAY) }).line).toBe(MORVEX_LINES.ageOnly);
  });

  it('speaks of dissolution only after an accepted, confirmed cancellation', () => {
    const e = resetDemo();
    const cancelled = e.submit({ type: 'CancelSubscription', commandId: cid(), issuedAt: at, subscriptionId: 'demo-subscription-aetherstream' });
    if (cancelled.status !== 'accepted') throw new Error('setup');
    expect(selectMorvexCue({ state: e.stateAt(at), newlyAcceptedEvent: cancelled.event }).line).toBe(MORVEX_LINES.dissolved);
    expect(selectMorvexCue({ state: e.stateAt(at - 1), newlyAcceptedEvent: cancelled.event }).key).not.toBe('dissolved');
  });
});
