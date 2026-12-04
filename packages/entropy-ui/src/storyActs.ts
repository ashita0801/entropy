/**
 * The story's films, placed in the world (owner's plan). The FIRST time in a browser tab that the visitor
 * goes somewhere that has a film, the story player (/story/, a separate page on the same origin) plays
 * those scenes and then returns them to where they were going. "First time" is kept in the tab's session
 * memory (sessionStorage): it survives coming back from a film, and is gone when the tab is closed.
 * Watching is a presentation choice only: no world event is ever written.
 *
 * Mirror of apps/entropy-host/public/story-acts.js for the opening (the home page cannot import TypeScript).
 */
export interface StoryAct {
  readonly id: string;
  readonly name: string;
  readonly from: string;
  readonly until: string;
  /** Path prefixes that open this film the first time the visitor travels to them. */
  readonly at: readonly string[];
}

export const STORY_ACTS: readonly StoryAct[] = [
  { id: 'opening', name: 'Replay the Prologue', from: 's01', until: 's03', at: [] },
  // the first "Add task" that really creates a task: the Ledger of Hours, the Measure of Importance, the Dial of Tomorrow
  { id: 'ledger', name: 'The Ledger of Hours', from: 's04', until: 's06', at: [] },
  { id: 'drifters', name: 'The Drifters in the Rafters', from: 's07', until: 's07', at: ['/clockspire/drifters'] },
  { id: 'focus', name: 'The Candle of the Last Hour', from: 's08', until: 's08', at: ['/clockspire/focus'] },
  { id: 'observatory', name: 'The One History', from: 's09', until: 's09', at: ['/clockspire/observatory', '/gilded-abyss/observatory'] },
  { id: 'ledger-resources', name: 'The Ledger of Resources', from: 's11', until: 's11', at: ['/gilded-abyss/ledger'] },
  // the first budget limit really saved in the Treasury Hall
  { id: 'restraint', name: 'The Art of Restraint', from: 's12', until: 's12', at: [] },
  { id: 'contracts', name: "Morvex's Golden Contracts", from: 's13', until: 's14', at: ['/gilded-abyss/contracts'] },
  { id: 'abyss', name: 'Descent into the Vault', from: 's10', until: 's10', at: ['/gilded-abyss'] },
  // the ENTROPY plaque, back to the home page: both realms seen as one
  { id: 'realms', name: 'The Two Realms', from: 's15', until: 's15', at: ['/'] },
  { id: 'final', name: 'The Null Speaks', from: 's16', until: 's17', at: ['/clockspire/final-chamber'] },
  // the first time the World map is opened
  { id: 'ending', name: 'The Last Hour', from: 's18', until: 's18', at: [] },
];

const KEY = 'entropy.story.seen';

function seen(): string[] {
  try {
    const value: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** The opening can always be replayed; any other film only once it has really been reached. */
export function actReplayable(id: string): boolean {
  return id === 'opening' || seen().includes(id);
}

export function markActSeen(id: string): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify([...new Set([...seen(), id])]));
  } catch {
    /* storage off: the film may simply play again */
  }
}

/** Automated browsers and tests never get sent into the story. */
function storyAllowed(): boolean {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return typeof window !== 'undefined' && !navigator.webdriver && !env?.VITEST;
}

export function storyHref(act: StoryAct, returnTo: string): string {
  // the opening is the same film the first visit plays: Enter after scene 01, then 02 and 03, then the Sanctum
  const q =
    act.id === 'opening'
      ? new URLSearchParams({
          scene: 's01', until: 's03', pauseafter: 's01', return: '/clockspire/', returnlabel: 'Enter the Clockspire Sanctum', skip: returnTo,
        })
      : new URLSearchParams({ scene: act.from, until: act.until, return: returnTo, skip: returnTo });
  // only the Prologue opens on the "Enter the Turning" title screen; every later film starts straight away
  return `/story/index.html?present${act.id === 'opening' ? '' : '&autostart'}&${q.toString()}`;
}

const sceneNo = (id: string) => Number(id.slice(1));

/** The unplayed films waiting on the way to `path`, earliest scene first. */
function actsOnTheWay(path: string, skip?: string): StoryAct[] {
  if (!storyAllowed()) return [];
  const done = seen();
  return STORY_ACTS.filter(
    (a) => a.id !== skip && !done.includes(a.id) && a.at.some((p) => path === p || (p !== '/' && (path === `${p}/` || path.startsWith(`${p}/`)))),
  ).sort((a, b) => sceneNo(a.from) - sceneNo(b.from));
}

/** The first unplayed film waiting on the way to `path`, if any. */
export function actOnTheWay(path: string): StoryAct | undefined {
  return actsOnTheWay(path)[0];
}

/** Plays film `id` once per tab, then returns to `returnTo`. Returns true when the story took over. */
export function playActOnce(id: string, returnTo: string): boolean {
  if (!storyAllowed()) return false;
  const act = STORY_ACTS.find((a) => a.id === id);
  if (!act || seen().includes(id)) return false;
  markActSeen(id);
  window.location.assign(storyHref(act, returnTo));
  return true;
}

/** Travel to `path`, through its film the first time. `skip` names a film not to play (the realm the
 *  visitor is already in). Returns true when the story took over. */
export function travelThroughStory(path: string, skip?: string): boolean {
  const acts = actsOnTheWay(path, skip);
  const first = acts[0];
  if (!first) return false;
  // films that follow on from each other play as one (e.g. first trip straight to the Ledger Chamber:
  // Descent into the Vault, then the Ledger of Resources); a later one waits for the next visit
  let last = first;
  for (const next of acts.slice(1)) {
    if (sceneNo(next.from) !== sceneNo(last.until) + 1) break;
    last = next;
  }
  const played = acts.slice(0, acts.indexOf(last) + 1);
  played.forEach((a) => markActSeen(a.id));
  const film: StoryAct = { ...first, until: last.until };
  window.location.assign(storyHref(film, path));
  return true;
}
