import { CONTRACTS_PACKAGE, type Command } from '@entropy/contracts';
import {
  CORE_PACKAGE,
  createEngine,
  createInMemoryEventStore,
  SUBSCRIPTION_LEAK_POLICY,
  type Engine,
  type SubscriptionView,
} from '@entropy/core';
import { useReducer, useState, type FormEvent } from 'react';
import { describeEvent, formatCents, formatCentsCount, formatDuration, formatTime, parseAmount } from './format';
import { Timeline } from './Timeline';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type CommandInput = DistributiveOmit<Command, 'commandId' | 'issuedAt'>;

export interface AppProps {
  /** Defaults to a new engine over an in-memory store (no persistence in this slice). */
  readonly engine?: Engine;
  /** The app, not core, reads the clock and passes the time in. */
  readonly clock?: () => number;
  readonly newId?: () => string;
}

interface Message {
  readonly kind: 'ok' | 'error';
  readonly text: string;
}

const AMOUNT_HINT = 'Enter an amount such as 12 or 12.50.';

export function App({ engine: provided, clock = Date.now, newId = () => crypto.randomUUID() }: AppProps) {
  const [engine] = useState(() => provided ?? createEngine(createInMemoryEventStore()));
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [message, setMessage] = useState<Message>();
  const [viewAt, setViewAt] = useState<number>();
  const [kind, setKind] = useState<'income' | 'expense'>('expense');
  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState('');
  const [subName, setSubName] = useState('');
  const [subAmount, setSubAmount] = useState('');

  const live = viewAt === undefined;
  const history = engine.history();
  const state = engine.stateAt(live ? clock() : viewAt);
  const { budget } = state;
  const times = [...new Set(history.map((event) => event.occurredAt))].sort((a, b) => a - b);
  const activeSubs = budget.subscriptions.filter((s) => s.status === 'active');
  const cancelledSubs = budget.subscriptions.filter((s) => s.status === 'cancelled');

  function send(input: CommandInput, success: string): boolean {
    const result = engine.submit({ ...input, commandId: newId(), issuedAt: clock() });
    setMessage(result.status === 'rejected' ? { kind: 'error', text: result.reason } : { kind: 'ok', text: success });
    refresh();
    return result.status !== 'rejected';
  }

  function onRecord(event: FormEvent) {
    event.preventDefault();
    const cents = parseAmount(amount);
    if (cents === undefined) {
      setMessage({ kind: 'error', text: AMOUNT_HINT });
      return;
    }
    const type = kind === 'income' ? 'AddIncome' : 'AddExpense';
    if (send({ type, entryId: newId(), amountCents: cents, label }, `${kind === 'income' ? 'Income' : 'Expense'} recorded.`)) {
      setAmount('');
      setLabel('');
    }
  }

  function onAddSubscription(event: FormEvent) {
    event.preventDefault();
    const cents = parseAmount(subAmount);
    if (cents === undefined) {
      setMessage({ kind: 'error', text: AMOUNT_HINT });
      return;
    }
    const added = send(
      { type: 'AddSubscription', subscriptionId: newId(), name: subName, amountCents: cents, cadence: 'monthly' },
      `Subscription "${subName.trim()}" added.`,
    );
    if (added) {
      setSubName('');
      setSubAmount('');
    }
  }

  return (
    <main className="app">
      <header>
        <h1>Gilded Abyss</h1>
        <p className="tagline">Budgets and recurring expenses. Every coin leaves a trace.</p>
      </header>

      <Timeline times={times} viewAt={viewAt} onChange={setViewAt} />

      {message && (
        <p id="message" className={`message ${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}

      <section className="panel" aria-labelledby="summary-heading">
        <h2 id="summary-heading">Summary</h2>
        <dl className="summary">
          <dt>Income recorded</dt>
          <dd id="income-total">{formatCents(budget.incomeCents)}</dd>
          <dt>Expenses recorded</dt>
          <dd id="expense-total">{formatCents(budget.expenseCents)}</dd>
          <dt>Recorded balance</dt>
          <dd id="recorded-balance">{formatCents(budget.recordedBalanceCents)}</dd>
          <dt>Monthly subscription commitments</dt>
          <dd id="monthly-commitments">{formatCents(budget.activeMonthlyCents)}</dd>
        </dl>
        <p className="note">
          Subscription commitments are expected charges, not recorded expenses. They are not deducted from the
          balance yet.
        </p>
      </section>

      <section className="panel" aria-labelledby="entry-heading">
        <h2 id="entry-heading">Record income or expense</h2>
        <form id="new-entry" onSubmit={onRecord}>
          <fieldset disabled={!live}>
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

      <section className="panel" aria-labelledby="subs-heading">
        <h2 id="subs-heading">Subscriptions</h2>
        <form id="new-subscription" onSubmit={onAddSubscription}>
          <fieldset disabled={!live}>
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
            <li key={sub.id} data-subscription-id={sub.id}>
              <div className="subscription-head">
                <span className="item-title">{sub.name}</span>
                <span className="meta">{formatCents(sub.amountCents)} monthly</span>
                <button
                  type="button"
                  disabled={!live}
                  aria-label={`Cancel ${sub.name}`}
                  onClick={() => send({ type: 'CancelSubscription', subscriptionId: sub.id }, `"${sub.name}" cancelled.`)}
                >
                  Cancel
                </button>
              </div>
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

      <section className="panel" aria-labelledby="ledger-heading">
        <h2 id="ledger-heading">Ledger ({budget.entries.length})</h2>
        <ul id="ledger" className="items">
          {budget.entries.map((entry) => (
            <li key={entry.id}>
              <span className="item-title">{entry.label}</span>
              <span className={`amount ${entry.kind}`}>
                {entry.kind === 'income' ? '+' : '-'}
                {formatCents(entry.amountCents)}
              </span>
            </li>
          ))}
        </ul>
      </section>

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

      <footer>
        <p data-testid="shared-packages">
          Shared packages: {CONTRACTS_PACKAGE}, {CORE_PACKAGE}
        </p>
        <p>Nothing is saved yet: reloading the page starts an empty log.</p>
      </footer>
    </main>
  );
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
