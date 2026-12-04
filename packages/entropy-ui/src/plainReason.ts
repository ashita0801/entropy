/**
 * Turns a refusal into words a visitor can act on (owner request 2026-12-04). The engine's own rule
 * messages ("Task "Report" already has that title.") are already plain and pass through unchanged.
 * A schema refusal ("Invalid command. label: Too small: expected string to have >=1 characters") is
 * meant for developers, so it is replaced by a plain sentence about the field it names.
 */
export const PLAIN_MESSAGES = Object.freeze({
  amount: 'Enter an amount such as 12 or 12.50.',
  label: 'Enter a label for this entry (up to 120 characters), such as Groceries.',
  name: 'Enter a name for the subscription (up to 120 characters), such as Music streaming.',
  title: 'Enter a title for the task (up to 120 characters).',
  billNeedsDate: 'A bill needs a due date. Choose a due date, or leave the bill amount empty.',
  date: 'That date is outside the range this app can record. Choose another date.',
  other: 'That could not be saved. Check the fields and try again.',
});

const INVALID = 'Invalid command.';

/** The visitor-facing text for a refusal reason. */
export function plainReason(reason: string): string {
  if (!reason.startsWith(INVALID)) return reason;
  const detail = reason.slice(INVALID.length).trim();
  const field = /^([\w.]+):/.exec(detail)?.[1] ?? '';
  const last = field.split('.').at(-1) ?? '';
  if (last === 'bill' && /due date/i.test(detail)) return PLAIN_MESSAGES.billNeedsDate;
  if (/cents$/i.test(last) || last === 'bill') return PLAIN_MESSAGES.amount;
  if (last === 'label') return PLAIN_MESSAGES.label;
  if (last === 'name') return PLAIN_MESSAGES.name;
  if (last === 'title') return PLAIN_MESSAGES.title;
  if (last === 'dueAt' || last === 'issuedAt') return PLAIN_MESSAGES.date;
  return PLAIN_MESSAGES.other;
}
