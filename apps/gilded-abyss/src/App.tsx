import { CONTRACTS_PACKAGE, type Command, type DomainEvent } from '@entropy/contracts';
import {
  addUtcCalendarMonths,
  commitmentCoverageMonths,
  CORE_PACKAGE,
  decayOf,
  monthlyBudget,
  previewCancellation,
  project,
  runwayEstimate,
  stateAt,
  SUBSCRIPTION_LEAK_POLICY,
  workHours,
  type Engine,
  type LedgerEntry,
  type SubscriptionView,
} from '@entropy/core';
import { createMemoryWorldClient, type WorldClient } from '@entropy/persistence';
import { AmbientField, DecayLayer, EngineLens, GhostPanel, LightlessHour, lightlessReveals, Observatory, PolicyReplayPanel, timeMode, useWorld, whenSettled, WorldControls } from '@entropy/ui';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  describeEvent,
  formatCents,
  formatCentsCount,
  formatDuration,
  formatLensValue,
  formatTime,
  formatWorkHours,
  parseAmount,
} from './format';
import { Place, usePlaces, useNoticeFade, WorldNav, type PlaceSpec } from '@entropy/ui';
import { playActOnce, StoryDirector, storyEvent, storyState, storyStates, type StoryMoment } from '@entropy/ui';
import { PLAIN_MESSAGES, plainReason } from '@entropy/ui';
import './places.css';
import { Morvex } from './Morvex';
import { GildedMoth } from './GildedMoth';
import { selectMorvexCue } from '@entropy/world';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type CommandInput = DistributiveOmit<Command, 'commandId' | 'issuedAt'>;

export interface AppProps {
  /** Where the world is read and written. Defaults to an in-memory client over `engine`. */
  readonly client?: WorldClient;
  /** For an in-memory client only; ignored when `client` is supplied. */
  readonly engine?: Engine;
  /** The app, not core, reads the clock and passes the time in. */
  readonly clock?: () => number;
  readonly newId?: () => string;
  /** True when served by the integrated host (shared origin with Clockspire). */
  readonly integrated?: boolean;
}

interface Message {
  readonly kind: 'ok' | 'info' | 'error';
  readonly text: string;
}

const AMOUNT_HINT = PLAIN_MESSAGES.amount;
const PREVIEW_MONTHS = 3;

/** Candle-lit dust in the treasury: amber, old gold and a faint copper. */
const ABYSS_DUST = ['245, 180, 90', '232, 200, 119', '200, 130, 80'] as const;

/** The Gilded Abyss's places (URL segments under /gilded-abyss/). Presentation only: no place owns any state. */
const PLACES: readonly PlaceSpec[] = [
  { id: 'hall', segment: '', name: 'The Treasury Hall', purpose: 'What the treasury holds, its boundary and what is foretold.' },
  { id: 'ledger', segment: 'ledger', name: 'The Ledger Chamber', purpose: 'Every coin that entered or left, in ink.' },
  { id: 'contracts', segment: 'contracts', name: 'The Golden Contracts', purpose: 'Recurring commitments, hanging on their chains.' },
  { id: 'observatory', segment: 'observatory', name: 'The Observatory of Turning', purpose: 'Walk the one history, past to future.' },
];

export function App({
  client: providedClient,
  engine: providedEngine,
  clock = Date.now,
  newId = () => crypto.randomUUID(),
  integrated = false,
}: AppProps) {
  const [client] = useState(() => providedClient ?? createMemoryWorldClient(providedEngine, clock));
  const { snapshot, events: history } = useWorld(client);
  const ready = snapshot.status === 'ready';
  const [message, setMessage] = useState<Message>();
  // A result message belongs to the place where it happened; it does not follow the visitor around.
  const placeNow = typeof window === 'undefined' ? '' : window.location.pathname;
  useEffect(() => setMessage(undefined), [placeNow]);
  // The note fades by itself after a few seconds instead of staying until the next one.
  const notice = useNoticeFade(message);
  // Counts every message shown (data-note on #message), so the same mistake twice sounds twice.
  const [noteSeq, setNoteSeq] = useState(0);
  useEffect(() => {
    if (message) setNoteSeq((n) => n + 1);
  }, [message]);
  // In tests every place renders at once, so one document still holds every control.
  const places = usePlaces(PLACES, import.meta.env.BASE_URL, { showAll: import.meta.env.MODE === 'test' });
  // Owner: one gold butterfly flutters through the Gilded Abyss pages (served by the host at /butterflies.js).
  useEffect(() => {
    if (places.showAll || document.querySelector('script[data-butterflies]')) return;
    const s = document.createElement('script');
    s.src = '/butterflies.js';
    s.dataset.butterflies = 'gold';
    document.head.appendChild(s);
    // Owner: little glowing stars and motes all over the treasury (warm gold).
    const g = document.createElement('script');
    g.src = '/glimmers.js';
    g.dataset.glimmers = 'gold';
    document.head.appendChild(g);
  }, [places.showAll]);
  const [viewAt, setViewAt] = useState<number>();
  const [selected, setSelected] = useState<string>();
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [kind, setKind] = useState<'income' | 'expense'>('expense');
  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState('');
  const [subName, setSubName] = useState('');
  const [subAmount, setSubAmount] = useState('');
  /** The latest accepted cancellation, so Morvex can acknowledge it; presentation only. */
  const [dissolved, setDissolved] = useState<DomainEvent>();
  const [limitText, setLimitText] = useState('');
  /** Ledger entry (by its event ID) waiting for the void confirmation. */
  const [voiding, setVoiding] = useState<string>();
  /** Subscription whose "What if I cancel?" preview is open. */
  const [previewId, setPreviewId] = useState<string>();

  const now = clock();
  const mode = timeMode(viewAt, now);
  const live = mode === 'now';
  const asOf = viewAt ?? now;
  const projection = useMemo(
    () => (mode === 'future' ? project(history, { fromAsOf: now, toAsOf: asOf }) : undefined),
    [mode, history, now, asOf],
  );
  const state = projection ? projection.at : stateAt(history, asOf);
  const { budget } = state;
  const coverage = commitmentCoverageMonths(state);
  // Derived in core (DEC-38); this component only shows it. Unavailable means the old sentence stays.
  const runway = runwayEstimate(state);
  // A historical or projected view never shows a new reaction.
  const morvex = selectMorvexCue(live && dissolved ? { state, newlyAcceptedEvent: dissolved } : { state });
  const monthly = monthlyBudget(state);
  const activeSubs = budget.subscriptions.filter((s) => s.status === 'active');
  // "What if I cancel?" looks three calendar months ahead of now. Hypothetical; nothing is recorded.
  const previewUntil = addUtcCalendarMonths(now, PREVIEW_MONTHS) ?? now;
  const preview =
    live && previewId !== undefined ? previewCancellation(history, previewId, { fromAsOf: now, toAsOf: previewUntil }) : undefined;
  const cancelledSubs = budget.subscriptions.filter((s) => s.status === 'cancelled');
  // Story: a contract brought forward ("What if I cancel?"). Morvex's D-02 lines follow its REAL signals.
  const inspected = live ? activeSubs.find((s) => s.id === previewId) : undefined;
  useEffect(() => {
    if (!inspected) return;
    if (inspected.costSignal && inspected.reviewAgeSignal) storyState('contract-old-and-small');
    else if (inspected.costSignal) storyState('contract-small-not-old');
    else if (inspected.reviewAgeSignal) storyState('contract-old-not-small');
  }, [inspected?.id, inspected?.costSignal, inspected?.reviewAgeSignal]);
  // what is really true in the treasury now (Morvex's "quiet ledger", Nyxara on past and future views)
  const noLeaks = live && !activeSubs.some((s) => s.isLeak);
  useEffect(() => {
    const truths: StoryMoment[] = [];
    if (noLeaks) truths.push('no-leaks');
    if (mode === 'past') truths.push('view-past');
    if (mode === 'future') truths.push('view-future');
    storyStates(truths);
  }, [noLeaks, mode]);

  /**
   * Submits through the world client. `onAccepted` runs only when a new event was accepted and
   * persisted. Duplicates get neutral feedback, never success; a stale view is reloaded, not retried.
   */
  function send(input: CommandInput, success: string, onAccepted?: () => void): void {
    whenSettled(client.submit({ ...input, commandId: newId(), issuedAt: clock() } as Command), (result) => {
      setMessage(
        result.status === 'accepted'
          ? { kind: 'ok', text: success }
          : result.status === 'duplicate'
            ? { kind: 'info', text: 'Already recorded. Nothing new was added.' }
            : result.status === 'stale-generation'
              ? { kind: 'error', text: 'This view was out of date: another tab changed the world. It now shows the current world, and your action was not applied.' }
              : { kind: 'error', text: plainReason(result.reason) },
      );
      setDissolved(result.status === 'accepted' && result.event.type === 'SubscriptionCancelled' ? result.event : undefined);
      if (result.status === 'accepted') {
        setFresh((ids) => new Set(ids).add(result.event.id));
        onAccepted?.();
        storyEvent(result.event.type); // the story reacts only to accepted events
        // the first budget limit really saved in this tab: The Art of Restraint (scene 12)
        if (result.event.type === 'MonthlyBudgetLimitSet') {
          const back = window.location.pathname;
          window.setTimeout(() => playActOnce('restraint', back), 700);
        }
      }
    });
  }

  function changeView(next: number | undefined) {
    setDissolved(undefined);
    setViewAt(next);
    if (next === undefined) setSelected(undefined);
  }

  function selectEvent(event: DomainEvent | undefined) {
    setSelected(event?.id);
    setViewAt(event?.occurredAt);
  }

  function onRecord(event: FormEvent) {
    event.preventDefault();
    const cents = parseAmount(amount);
    if (cents === undefined || cents === 0) {
      setMessage({ kind: 'error', text: AMOUNT_HINT });
      return;
    }
    if (label.trim() === '') {
      setMessage({ kind: 'error', text: PLAIN_MESSAGES.label });
      return;
    }
    const type = kind === 'income' ? 'AddIncome' : 'AddExpense';
    send({ type, entryId: newId(), amountCents: cents, label }, `${kind === 'income' ? 'Income' : 'Expense'} recorded.`, () => {
      setAmount('');
      setLabel('');
    });
  }

  function onSetLimit(event: FormEvent) {
    event.preventDefault();
    const cents = parseAmount(limitText);
    if (cents === undefined || cents === 0) {
      setMessage({ kind: 'error', text: AMOUNT_HINT });
      return;
    }
    send({ type: 'SetMonthlyBudgetLimit', limitCents: cents }, `Monthly budget limit set to ${formatCents(cents)}.`, () => setLimitText(''));
  }

  function onAddSubscription(event: FormEvent) {
    event.preventDefault();
    if (subName.trim() === '') {
      setMessage({ kind: 'error', text: PLAIN_MESSAGES.name });
      return;
    }
    const cents = parseAmount(subAmount);
    if (cents === undefined || cents === 0) {
      setMessage({ kind: 'error', text: AMOUNT_HINT });
      return;
    }
    send(
      { type: 'AddSubscription', subscriptionId: newId(), name: subName, amountCents: cents, cadence: 'monthly' },
      `Subscription "${subName.trim()}" added.`,
      () => {
        setSubName('');
        setSubAmount('');
      },
    );
  }

  return (
    <main className={`app time-${mode}`} data-time-mode={mode} data-place={places.current.id}>
      {!places.showAll && <WorldNav realm="gilded-abyss" places={places} />}
      {!places.showAll && <StoryDirector realm="gilded-abyss" place={places.current.id} />}
      <div className="world-backdrop" aria-hidden="true">
        <span className="backdrop-art" />
        <span className="backdrop-chains" />
        <span className="backdrop-embers" />
      </div>
      <AmbientField dust={ABYSS_DUST} spark="255, 196, 110" drift="rise" />
      <GildedMoth />
      {!places.showAll && places.current.id !== 'hall' && (
        <header className={`place-header place-header-${places.current.id}`}>
          <div className="place-title">
            <p className="realm-kicker">THE GILDED ABYSS</p>
            <h1>{places.current.name}</h1>
            <p className="tagline">{places.current.purpose}</p>
          </div>
          {/* Owner: on the Golden Contracts Morvex stands in the header, as on the Treasury Hall, only a little smaller. */}
          {places.current.id === 'contracts' && <div className="contracts-morvex"><Morvex watching={activeSubs.some((s) => s.isLeak)} line={morvex.line} /></div>}
        </header>
      )}
      <Place at="hall" places={places}>
      {/* The realm as one scene: Morvex keeps the treasury and speaks only of real signals. */}
      <header className="app-header realm-scene">
        <div className="app-title">
          <h1>Gilded Abyss</h1>
          <p className="tagline">Budgets and recurring expenses. Every coin leaves a trace.</p>
        </div>
        <Morvex watching={activeSubs.some((s) => s.isLeak)} line={morvex.line} />
      </header>

      {/* Demo and world controls: kept, working, but tucked into a quiet drawer so they do not compete with the treasury. */}
      <details className="world-drawer" open={places.showAll || undefined}>
        <summary>World controls</summary>
        <WorldControls
          client={client}
          snapshot={snapshot}
          integrated={integrated}
          otherRealm="Clockspire"
          onResult={(resultKind, text) => {
            setViewAt(undefined);
            setSelected(undefined);
            setMessage({ kind: resultKind, text });
          }}
        />
      </details>
      </Place>

      <Place at="observatory" places={places}>
      <Observatory now={now} viewAt={viewAt} onChange={changeView} formatTime={formatTime} />
      <DecayLayer decay={decayOf(state, 'gilded-abyss')} projected={mode === 'future'} realm="gilded-abyss" />
      <GhostPanel events={history} now={now} viewAt={asOf} formatTime={formatTime} formatCents={formatCents} realm="gilded-abyss" />
      <LightlessHour reveals={lightlessReveals(state, 'gilded-abyss', formatCents)} realmName="Gilded Abyss" />
      </Place>

      {message && notice !== 'gone' && (
        <p id="message" data-note={noteSeq} className={`message ${message.kind}${notice === 'leaving' ? ' leaving' : ''}`} role={message.kind === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}

      <div className="realm-grid">
        <div className="realm-column">
          <Place at="hall" places={places}>
          <section className="panel treasury" aria-labelledby="summary-heading">
            <h2 id="summary-heading">The Treasury Ledger</h2>
            <dl className="summary">
              <dt>Income recorded</dt>
              <dd id="income-total">{formatCents(budget.incomeCents)}</dd>
              <dt>Expenses recorded</dt>
              <dd id="expense-total">{formatCents(budget.expenseCents)}</dd>
              <dt>Recorded balance</dt>
              <dd id="recorded-balance">{formatCents(budget.recordedBalanceCents)}</dd>
              <dt>Monthly subscription commitments</dt>
              <dd id="monthly-commitments">{formatCents(budget.activeMonthlyCents)}</dd>
              <dt>Commitment coverage</dt>
              <dd id="coverage">
                {coverage === null
                  ? 'Not applicable: no active commitments or no positive balance.'
                  : `The recorded balance covers ${coverage.toFixed(1)} months of current subscription commitments.`}
              </dd>
              <dt>Runway</dt>
              <dd id="runway">
                {mode === 'future' ? (
                  'Runway is not estimated for a projected time: nothing after now has been recorded. Return to now to see it.'
                ) : runway.estimable ? (
                  <>
                    <span className="runway-label">Estimated runway at recent spending.</span>{' '}
                    <strong id="runway-months">{runway.monthsRounded.toFixed(1)} months</strong>
                    <p className="note runway-basis" id="runway-basis">
                      Recorded balance {formatCents(runway.fundsCents)} divided by a monthly burn of {formatCents(Math.round(runway.monthlyBurnCents))}: the
                      average of {formatCents(Math.round(runway.averageMonthlyExpenseCents))} in recorded expenses over the last three complete months
                      plus {formatCents(runway.activeSubscriptionCents)} in active subscriptions. An estimate: the recorded balance has no opening
                      balance and does not deduct subscription charges.
                    </p>
                  </>
                ) : runway.reason === 'funds-not-positive' ? (
                  'Runway not yet estimable: the recorded balance is not above zero.'
                ) : runway.reason === 'no-spending' ? (
                  'Runway not yet estimable: there is no spending to measure.'
                ) : (
                  'Runway not yet estimable: the recorded history is too short to estimate everyday spending.'
                )}
              </dd>
            </dl>
            <p className="note">
              Subscription commitments are expected charges, not recorded expenses. They are not deducted from the
              balance.
            </p>
          </section>

          <section className="panel budget-panel" aria-labelledby="budget-heading" data-testid="monthly-budget">
            <p className="ledger-kicker">The Budget Decree</p>
            <h2 id="budget-heading">Monthly budget</h2>
            <p className="note">
              {formatTime(monthly.periodStart).slice(0, 7)} (UTC calendar month). The limit is compared with recorded
              expenses this month plus active subscription commitments, shown separately below.
            </p>
            <dl className="summary">
              <dt>Limit</dt>
              <dd id="budget-limit">{monthly.limitCents === undefined ? 'No limit set' : formatCents(monthly.limitCents)}</dd>
              <dt>Recorded expenses this month</dt>
              <dd id="budget-recorded">{formatCents(monthly.recordedExpenseCents)}</dd>
              <dt>Active monthly subscriptions</dt>
              <dd id="budget-subscriptions">{formatCents(monthly.activeSubscriptionCents)}</dd>
              <dt>Total against the limit</dt>
              <dd id="budget-committed">{formatCents(monthly.committedCents)}</dd>
              {monthly.remainingCents !== undefined && (
                <>
                  <dt>{monthly.over ? 'Over the limit by' : 'Remaining'}</dt>
                  <dd id="budget-remaining" className={monthly.over ? 'amount expense' : ''}>
                    {formatCents(Math.abs(monthly.remainingCents))}
                  </dd>
                </>
              )}
            </dl>
            {monthly.limitCents !== undefined && <BudgetGauge limit={monthly.limitCents} recorded={monthly.recordedExpenseCents} subscriptions={monthly.activeSubscriptionCents} />}
            <p className="note">Subscriptions count as commitments, not as recorded expenses.</p>
            <form id="budget-form" onSubmit={onSetLimit}>
              <fieldset disabled={!live || !ready}>
                <label htmlFor="budget-amount">{monthly.limitCents === undefined ? 'Set a monthly limit' : 'Change the monthly limit'}</label>
                <input
                  id="budget-amount"
                  inputMode="decimal"
                  placeholder={monthly.limitCents === undefined ? 'e.g. 500' : `Now ${formatCents(monthly.limitCents)}`}
                  value={limitText}
                  onChange={(e) => setLimitText(e.target.value)}
                />
                <button type="submit">Save limit</button>
              </fieldset>
            </form>
          </section>

          {projection && (
            <section className="panel projection" aria-labelledby="projection-heading" data-testid="projection">
              <h2 id="projection-heading">Projected until {formatTime(asOf)}</h2>
              <p className="note">Hypothetical. These charges have not happened and are not in the history.</p>
              {projection.charges.length === 0 ? (
                <p className="empty">No subscription charge falls due in this window.</p>
              ) : (
                <ul className="items">
                  {projection.charges.map((charge) => (
                    <li key={`${charge.subscriptionId}-${charge.index}`}>
                      <span className="item-title">{charge.name}</span>
                      <span className="meta">{formatTime(charge.chargeAt)}</span>
                      <span className="amount expense">-{formatCents(charge.amountCents)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {projection.lateFees.map((fee) => (
                <p key={fee.taskId} className="note">
                  Late fee on the overdue bill "{fee.title}": {formatCents(fee.feeCents)} ({formatWorkHours(fee.feeWorkHours)}),
                  projected only.
                </p>
              ))}
              <p>
                Projected outflow in this window: <strong id="projected-outflow">{formatCents(projection.projectedOutflowCents)}</strong>
              </p>
            </section>
          )}
          </Place>

          <Place at="ledger" places={places}>
          <section className="panel" aria-labelledby="entry-heading">
            <h2 id="entry-heading">Record income or expense</h2>
            <form id="new-entry" onSubmit={onRecord}>
              <fieldset disabled={!live || !ready}>
                <label htmlFor="entry-kind">Kind</label>
                <select id="entry-kind" value={kind} onChange={(e) => setKind(e.target.value === 'income' ? 'income' : 'expense')}>
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
                <label htmlFor="entry-amount">Amount</label>
                <input id="entry-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                <label htmlFor="entry-label">Label</label>
                <input id="entry-label" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
                <button type="submit">Record</button>
              </fieldset>
            </form>
          </section>
          </Place>
        </div>

        <div className="realm-column realm-main">
          <Place at="contracts" places={places}>
            <section className="panel contracts-panel" aria-labelledby="subs-heading">
            <p className="ledger-kicker">The Golden Contracts</p>
            <h2 id="subs-heading">Subscriptions</h2>
            <form id="new-subscription" onSubmit={onAddSubscription}>
              <fieldset disabled={!live || !ready}>
                <label htmlFor="sub-name">Name</label>
                <input id="sub-name" value={subName} maxLength={120} onChange={(e) => setSubName(e.target.value)} />
                <label htmlFor="sub-amount">Monthly amount</label>
                <input id="sub-amount" inputMode="decimal" value={subAmount} onChange={(e) => setSubAmount(e.target.value)} />
                <button type="submit">Add subscription</button>
              </fieldset>
            </form>
            <h3>Active ({activeSubs.length})</h3>
            <ul id="active-subscriptions" className="items subscriptions">
              {activeSubs.map((sub) => (
                <li key={sub.id} data-subscription-id={sub.id} className={`contract${sub.isLeak ? ' contract-leak' : ''}`}>
                  <div className="subscription-head">
                    <span className="item-title">{sub.name}</span>
                    <span className="meta">
                      {formatCents(sub.amountCents)} monthly · {formatWorkHours(workHours(sub.amountCents))} a month
                    </span>
                    <button
                      type="button"
                      disabled={!live}
                      aria-label={`What if I cancel ${sub.name}?`}
                      aria-expanded={previewId === sub.id}
                      onClick={() => setPreviewId((id) => (id === sub.id ? undefined : sub.id))}
                    >
                      What if I cancel?
                    </button>
                    <button
                      type="button"
                      disabled={!live}
                      aria-label={`Cancel ${sub.name}`}
                      onClick={() =>
                        send({ type: 'CancelSubscription', subscriptionId: sub.id }, `"${sub.name}" cancelled.`, () => setPreviewId(undefined))
                      }
                    >
                      Cancel
                    </button>
                  </div>
                  {preview && preview.subscriptionId === sub.id && (
                    <div className="cancel-preview" data-testid={`preview-${sub.id}`} aria-live="polite">
                      <p className="note">
                        Hypothetical, next {PREVIEW_MONTHS} months (until {formatTime(previewUntil)}). Nothing is
                        recorded; only the Cancel button cancels.
                      </p>
                      <dl className="summary">
                        <dt>Charges avoided</dt>
                        <dd data-preview="avoided">
                          {preview.avoidedCharges.length} × {formatCents(sub.amountCents)} = {formatCents(preview.avoidedCents)} (
                          {formatWorkHours(preview.avoidedWorkHours)})
                        </dd>
                        <dt>Monthly commitments</dt>
                        <dd data-preview="monthly">
                          {formatCents(preview.monthlyBeforeCents)} → {formatCents(preview.monthlyAfterCents)}
                        </dd>
                        <dt>Commitment coverage</dt>
                        <dd data-preview="coverage">
                          {formatCoverage(preview.coverageBeforeMonths)} → {formatCoverage(preview.coverageAfterMonths)}
                        </dd>
                      </dl>
                    </div>
                  )}
                  <SubscriptionSignals sub={sub} />
                </li>
              ))}
            </ul>
            <p className="note">
              Review age is measured as age since added, not from a recorded review. A leak label never cancels a
              subscription; only the Cancel button does.
            </p>
            <h3>Cancelled ({cancelledSubs.length})</h3>
            <ul id="cancelled-subscriptions" className="items">
              {cancelledSubs.map((sub) => (
                <li key={sub.id} data-subscription-id={sub.id}>
                  <span className="item-title">{sub.name}</span>
                  <span className="meta">{formatCents(sub.amountCents)} monthly</span>
                </li>
              ))}
            </ul>
          </section>
          </Place>

          <Place at="ledger" places={places}>
          <section className="panel" aria-labelledby="ledger-heading">
            <h2 id="ledger-heading">Ledger ({budget.entries.length})</h2>
            <ul id="ledger" className="items">
              {budget.entries.map((entry) => (
                <li key={entry.id} data-entry-event-id={entry.eventId} className={entry.voided ? 'voided' : undefined}>
                  <span className="item-title">
                    {entry.label}
                    {entry.voided && <span className="badge"> Voided</span>}
                  </span>
                  <span className={`amount ${entry.kind}`}>
                    {entry.voided ? <s>{signed(entry)}</s> : signed(entry)}
                  </span>
                  {!entry.voided &&
                    (voiding === entry.eventId ? (
                      <span className="void-confirm">
                        <button
                          type="button"
                          disabled={!live}
                          onClick={() =>
                            send({ type: 'VoidLedgerEntry', targetEventId: entry.eventId }, `"${entry.label}" voided. The original stays in history.`, () =>
                              setVoiding(undefined),
                            )
                          }
                        >
                          Confirm void
                        </button>
                        <button type="button" onClick={() => setVoiding(undefined)}>
                          Keep
                        </button>
                      </span>
                    ) : (
                      <button type="button" disabled={!live} aria-label={`Void ${entry.label}`} onClick={() => setVoiding(entry.eventId)}>
                        Void
                      </button>
                    ))}
                </li>
              ))}
            </ul>
          </section>
          </Place>
        </div>
      </div>

      <Place at="observatory" places={places}>
      <EngineLens
        events={history}
        asOf={asOf}
        selectedId={selected}
        onSelect={selectEvent}
        freshIds={fresh}
        projected={(projection?.charges ?? []).map((c) => ({
          key: `${c.subscriptionId}-${c.index}`,
          at: c.chargeAt,
          label: `${c.name} charge ${formatCents(c.amountCents)}`,
        }))}
        describe={describeEvent}
        formatTime={formatTime}
        formatValue={formatLensValue}
      />
      <PolicyReplayPanel events={history} asOf={asOf} describe={describeEvent} formatTime={formatTime} formatCents={formatCents} onSelectEvent={selectEvent} />

      <section className="panel" aria-labelledby="chronicle-heading">
        <h2 id="chronicle-heading">Chronicle ({state.eventCount} of {history.length} events)</h2>
        <ol id="chronicle" className="chronicle">
          {history
            .filter((event) => event.occurredAt <= state.asOf)
            .map((event) => (
              <li key={event.id}>
                <time>{formatTime(event.occurredAt)}</time> {describeEvent(event)}
              </li>
            ))}
        </ol>
      </section>
      </Place>

      {/* The Decay reaches every chamber of the realm (owner brief): the same derived state as the
          Observatory's, shown here as the atmosphere plus the small Condition of the Realm. */}
      {!places.showAll && places.current.id !== 'observatory' && (
        <DecayLayer decay={decayOf(state, 'gilded-abyss')} projected={mode === 'future'} realm="gilded-abyss" />
      )}

      {!places.showAll && <WorldNav realm="gilded-abyss" places={places} part="doorways" />}

      <footer>
        {/* developer information: kept for tests and tools, not shown on the page */}
        <p data-testid="shared-packages" className="visually-hidden">
          Shared packages: {CONTRACTS_PACKAGE}, {CORE_PACKAGE}
        </p>
        <p>
          {snapshot.mode === 'shared'
            ? 'Saved in this browser only (IndexedDB). Nothing is uploaded.'
            : 'Nothing is saved: reloading the page starts an empty log.'}
        </p>
      </footer>
    </main>
  );
}

function signed(entry: LedgerEntry): string {
  return `${entry.kind === 'income' ? '+' : '-'}${formatCents(entry.amountCents)}`;
}

/**
 * The budget at a glance: recorded expenses and subscription commitments as two shades of one bar, with the
 * limit marked. Presentation only: the three values come straight from `monthlyBudget`; nothing is recomputed
 * except their share of the bar's width.
 */
function BudgetGauge({ limit, recorded, subscriptions }: { readonly limit: number; readonly recorded: number; readonly subscriptions: number }) {
  const total = recorded + subscriptions;
  const scale = Math.max(limit, total, 1);
  const pct = (n: number) => `${((n / scale) * 100).toFixed(2)}%`;
  const over = total > limit;
  return (
    <div
      className={`budget-gauge${over ? ' over' : ''}`}
      role="img"
      aria-label={`${formatCents(total)} against a limit of ${formatCents(limit)}${over ? `, over by ${formatCents(total - limit)}` : ''}.`}
    >
      <span className="bg-recorded" style={{ width: pct(recorded) }} />
      <span className="bg-subs" style={{ left: pct(recorded), width: pct(subscriptions) }} />
      <span className="bg-limit" style={{ left: pct(limit) }} />
    </div>
  );
}

function formatCoverage(months: number | null): string {
  return months === null ? 'not applicable' : `${months.toFixed(1)} months`;
}

/** D-02 signals for one active subscription. All values come from `@entropy/core`; nothing is recomputed here. */
function SubscriptionSignals({ sub }: { readonly sub: SubscriptionView }) {
  const limit = formatCentsCount(SUBSCRIPTION_LEAK_POLICY.maxMonthlyCostCents);
  const cost = formatCentsCount(sub.amountCents);
  const due = sub.reviewDueAt === null ? undefined : formatTime(sub.reviewDueAt);
  const unmet = [!sub.costSignal && 'cost', !sub.reviewAgeSignal && 'review age'].filter(Boolean).join(' and ');

  return (
    <dl className="signals" data-testid={`signals-${sub.id}`}>
      <dt>Monthly cost</dt>
      <dd data-signal="cost-amount">{cost} cents per month</dd>
      <dt>Cost condition</dt>
      <dd data-signal="cost">
        {sub.costSignal ? 'Met' : 'Not met'}: {cost} cents per month is {sub.costSignal ? 'at or below' : 'above'} the{' '}
        {limit}-cent monthly limit.
      </dd>
      <dt>Age since added</dt>
      <dd data-signal="age">{formatDuration(sub.ageSinceAddedMs)}</dd>
      <dt>Review-age condition</dt>
      <dd data-signal="review-age">
        {due === undefined
          ? 'Not met: one calendar month after it was added is beyond the supported date range.'
          : sub.reviewAgeSignal
            ? `Met: one calendar month since added was reached at ${due}.`
            : `Not met yet: one calendar month since added is reached at ${due}.`}
      </dd>
      <dt>Classification</dt>
      <dd data-signal="leak">
        {sub.isLeak
          ? 'Leak: the subscription is active and both the cost and review-age conditions are met.'
          : `Not a leak: a leak needs both conditions on an active subscription; the ${unmet} condition is not met.`}
      </dd>
    </dl>
  );
}
