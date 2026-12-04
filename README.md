# ENTROPY: The Myth of the Last Hour

ENTROPY is my Kiroween 2026 Skeleton Crew project about how postponed commitments and unnoticed recurring costs shape the way we experience time.

**One temporal engine. Two worlds. One history. Every choice has a consequence.**

- **Clockspire** (`apps/clockspire/`): time, attention and tasks. Due states, postponement, Drifters, focus sessions, the candle and the Hand of Time.
- **Gilded Abyss** (`apps/gilded-abyss/`): money and commitments. Income, expenses, subscriptions as golden contracts, leak signals and projected charges.
- **Observatory of Turning** (in both): one slider from 7 days ago to 14 days ahead. The past is rebuilt from recorded events; the future is a labelled projection from the same events. The **Engine Lens** shows every recorded event and explains what it changed.

**Project owner:** Ashita Phulwani · **License:** MIT (see `LICENSE`)

## Two separate applications on one skeleton

The two apps are separate folders with their own `package.json`, Vite config, entry point and tests. Neither imports the other; `pnpm check:boundaries` enforces it.

```
apps/
  clockspire/       Application 1 (standalone dev port 5173)
  gilded-abyss/     Application 2 (standalone dev port 5174)
  entropy-host/     Thin neutral host: no app source. Builds both apps into one static site
                    and serves it on 127.0.0.1:4173 so both share one browser origin.
packages/
  entropy-contracts/   Zod command and event schemas (the shared contract)
  entropy-core/        Pure deterministic temporal engine: decide, stateAt, project, explainEvent, policies
  entropy-world/       Pure character and narrative selectors (Nyxara, Tick, The Null, Drifters)
  entropy-persistence/ Async IndexedDB repository: generations, idempotency, stale-command rejection
  entropy-ui/          Shared React UI: world controls, Observatory, Engine Lens
.kiro/               Specs, steering, hooks, agents, skills and settings used to build this
```

Core rule: `State = f(events up to asOf, versioned policy, asOf)`. Core reads no clock and no randomness; time is always passed in. The event log is append-only.

## How both apps use one foundation

Neither app has its own engine. Both send commands to the same pipeline and read state from the same fold:

1. **Contract** (`@entropy/contracts`). Every action is a Zod-validated command (`CreateTask`, `PostponeTask`, `AddExpense`, `VoidLedgerEntry`, ...). Every accepted command produces exactly one versioned event.
2. **Decision** (`@entropy/core` `decide`). A pure function checks a command against the state at its own time and returns one event or a rejection reason. Nothing is written on rejection.
3. **Persistence** (`@entropy/persistence`). The browser repository appends the event in one IndexedDB transaction, inside a *generation* (a demo or empty world). Commands from an outdated view are rejected as `stale-generation`; repeated command IDs return the original event.
4. **Fold** (`@entropy/core` `stateAt`, `project`, `explainEvent`). State at any moment is rebuilt from the events up to that moment. Futures are labelled projections that never write events. The Engine Lens shows what each event changed.
5. **Presentation**. Each app renders the parts of that state that belong to its domain.

What each app takes from the same state:

| | Clockspire | Gilded Abyss |
|---|---|---|
| Domain | Tasks, priorities, commitments, focus | Money, expenses, subscriptions, budget |
| Its commands | Create, rename, complete, release, postpone, reschedule, restore, protect; focus start/pause/resume/end | Income, expense, void an entry, add and cancel subscriptions, set the monthly limit |
| Derived views | Due states, Drifters (postponed tasks), Tick's state, focused time | Recorded balance, leak signals, monthly budget, projected charges, "What if I cancel?" |
| Shared | Observatory, Engine Lens, world controls, one history | Same |

A task with a bill links the two: postponing it in Clockspire changes Gilded Abyss's projected late fee, because both read the same event.

## Run it

Requirements: Node 24.7+ and pnpm 12.23 (`npm install -g pnpm@12.23.0`).

```
pnpm install
pnpm prepare:camera      # once, online: re-creates the local MediaPipe runtime and hand model (~23 MB; used by Clockspire's camera and the story's hand control; copies are already in the repository)
pnpm check               # typecheck, boundary check and all unit tests
```

**Integrated shared world (the real experience):**

```
pnpm build:site          # builds apps/entropy-host/dist: /, /clockspire/, /gilded-abyss/
pnpm start               # serves it at http://127.0.0.1:4173/
```

Use exactly `http://127.0.0.1:4173/`. `localhost` is a different origin with separate storage.

**Each application on its own** (isolated history per port, labelled "Standalone" in the app):

```
pnpm dev:clockspire      # http://localhost:5173/
pnpm dev:gilded-abyss    # http://localhost:5174/
```

## Development with Kiro Dev Containers

Optional. The repository defines a Linux development environment in `.devcontainer/devcontainer.json`: Node 24, pnpm 12.23.0 and the locked dependencies. The local workflow above is unchanged. Full step-by-step guide with troubleshooting: [`docs/DEV_CONTAINER.md`](docs/DEV_CONTAINER.md).

1. **Prerequisites:** Kiro IDE and a running Docker-compatible engine (Docker Desktop with WSL 2 on Windows).
2. **Open** this folder (`entropy`) in Kiro IDE.
3. Open the Command Palette (Ctrl+Shift+P) and run **Dev Containers: Reopen in Container**. Approve workspace trust. The first start downloads the image and runs `pnpm install --frozen-lockfile`; **Dev Containers: Show Container Log** shows progress.
4. **Check** in the integrated terminal: `uname -s` prints `Linux`, `node --version` prints v24, `pnpm --version` prints 12.23.0. Then `pnpm check`.
5. **Start the integrated app:** `pnpm build:site`, then `pnpm start`.
6. **Open** `http://127.0.0.1:4173/` in your normal browser (Kiro forwards the port; see the Ports panel). The standalone apps forward on 5173 and 5174.
7. **Return to the local environment:** close the container window, or use **File > Open Folder** and choose this folder again.

Good to know:
- Source files are shared with your computer. Each `node_modules` folder and the integrated build (`apps/entropy-host/dist`) live in Docker volumes inside the container, so the container never overwrites your local packages or local build, and the reverse.
- Do not run `pnpm start` locally and in the container at the same time: both use port 4173.
- The camera and microphone work, because the app runs in your normal browser. `pnpm prepare:camera` output is shared, so run it once on either side.
- The container window has its own Kiro sign-in and chat history.
- The headless-Edge browser checks in `apps/entropy-host/e2e/` expect Microsoft Edge and run on Windows, not in the container.
- File access through the shared folder is slower than local. On a Windows test machine, `pnpm check` took several minutes in the container, most of it in the `scripts` tests scanning the shared folder.

**Deploying:** `apps/entropy-host/dist/` is one complete static site. Upload that folder to any static host. It contains `_headers` for hosts that read it, and every page also carries its own Content-Security-Policy, so the shared world and the privacy guarantees work without server configuration.

## Try it (testing instructions)

1. Open `http://127.0.0.1:4173/`, choose **Clockspire**, press **Load Demo**.
2. Press **Postpone** on a task. It becomes a **Drifter**. Catch it, choose **Restore**, confirm.
3. Move the **Observatory** slider back and forward. Select a bead in the **Engine Lens** to see what that event changed.
4. Open **Gilded Abyss** in another tab: the same history is already there. Inspect the D-02 leak signals and projected charges.
5. In Gilded Abyss, set a **monthly budget** limit, press **What if I cancel?** on a subscription (a preview that records nothing), and **Void** a ledger entry (it is reversed by a new event; the original stays in history).
6. Under the Engine Lens, open **What if the rules were different?**, change one value (for example the value of a work-hour) and press **Run replay**: the table lists every derived value that would change and the recorded events behind it. Nothing is recorded.
7. Press **Load Decay Demo** (demo data), then move the Observatory 4 to 13 days forward (or press **One day forward** under the Hand of Time): **the Decay** grows from real overdue tasks, an overdue bill and leaking contracts, labelled "projected, not recorded"; **The ghost** lists what is not recorded yet. **Return to now**, complete "Pay the Lantern Oil Bill" or cancel a leaking contract, and slide forward again to see the realm recover.
8. Press **Enter the Lightless Hour** for a playful dark mode. Press Tab at any time for a way back.
9. Optional: **Enable microphone** and blow out the candle, or **Enable camera** and pinch a Drifter with the Hand of Time. Every physical interaction has a button equivalent.

`Reset Demo` creates a fresh demo world and keeps the old one; `Load Demo` is safe to press again.

## Documentation

- [Kiro usage log](docs/KIRO_USAGE.md): what was used, what was verified and what was not.
- [Property-based testing case study](docs/PROPERTY_TESTING_CASE_STUDY.md): how a generated test found a wrong requirement.
- [Dev Container guide](docs/DEV_CONTAINER.md): run ENTROPY in a Linux container from Kiro IDE.
- [Master brief](docs/ENTROPY_MASTER_BRIEF.md) · [Temporal engine handbook](docs/TEMPORAL_ENGINE_HANDBOOK.md) · [Open items](docs/OPEN_ITEMS_AND_EOD_PLAN.md)

## Adding a third domain to the skeleton

This is a description only; no third app exists in this repository.

The engine is domain-neutral: a domain is a set of commands and events, a decision rule and a fold into state. Take a hypothetical "Herbarium" for plants that need watering. Its contract would add a `WaterPlant` command and a `PlantWatered` event to `@entropy/contracts`. Its decision rule in `decide.ts` would accept watering only for a plant that exists, and reject anything else with a reason. Its fold in `state.ts` would build a `plants` view and derive "thirsty" from the time since the last watering at `asOf`, never from a clock. A new folder under `apps/` would then render that view with `@entropy/persistence` and `@entropy/ui`. It would get the shared history, Observatory, Engine Lens, generations, stale-command protection and offline storage without new infrastructure, and a watering recorded there would appear in the other apps' histories too.

Tests for each layer would follow the patterns in `packages/entropy-core/tests/` and `apps/*/src/*.test.tsx`.

## Verifying it

| Command | What it checks |
|---|---|
| `pnpm check` | Type checks, the boundary check (no app imports another; pure packages read no clock or DOM) and every unit test |
| `pnpm build:site`, then `node apps/entropy-host/e2e/packaging.check.mjs` | Each app builds alone with plain `vite build`; each standalone dev server starts; on the integrated host, `/`, `/clockspire`, `/clockspire/`, `/gilded-abyss`, `/gilded-abyss/` load, survive a refresh and resolve every asset |
| `pnpm start`, then `pnpm e2e` | Real browser (headless Edge): shared history across tabs, Reset Demo generations, stale-tab rejection, reload, and offline operation with the host running |
| `pnpm --filter @entropy/host e2e:visual` | Screenshots at 320 to 1920 px and a horizontal-overflow check |

Offline here means: the internet is unreachable while the local host (or the deployed static site) is still being served. A first visit without a network, and use after the server stops, are not claimed.

## Privacy

- Your tasks and money records are stored only in this browser (IndexedDB). Nothing is uploaded, and there is no analytics or tracking.
- Camera and microphone are optional. They start only after you press a button, are processed in the page, and are never recorded or sent anywhere.
- With the camera on, the Observatory follows one fingertip: drawing a line from the middle dot to the right or left dot moves the viewed time one day forward or back. It never changes a task. The Observatory slider and its arrow keys do the same.
- The Lightless Hour is a presentation mode only: it records nothing, is never saved, and a reload always returns to the normal view.
- Hand tracking uses Google's MediaPipe, packaged locally. MediaPipe tries by default to send usage metrics (not images) to Google. ENTROPY blocks that request: its pages allow connections only to their own origin.

## Credits and licences

ENTROPY's own code is MIT (`LICENSE`). The media and the bundled third-party files come from these sources:

| What | Where in the repository | Source | Licence |
|---|---|---|---|
| Artwork: characters, rooms, doorways, world map, Decay, Lightless Hour props | `images/` (originals), `apps/clockspire/src/assets/`, `apps/gilded-abyss/src/assets/`, `packages/entropy-ui/src/assets/`, `apps/entropy-host/public/` (`doors/`, `nexus/`, `map/`, `story/assets/`) | Generated with ChatGPT image generation (OpenAI) from the owner's prompts, then cut out, resized and edited by the owner. The original PNGs keep their C2PA content credentials. | Owner's project art, used under OpenAI's terms |
| Character voices | `apps/entropy-host/public/voices/`, `apps/entropy-host/public/story/audio/` | [ElevenLabs](https://elevenlabs.io), generated on the owner's account | Used under ElevenLabs' terms for the plan active when each clip was made |
| Sound effects and ambience | `apps/entropy-host/public/story/audio/sfx/` | [Pixabay](https://pixabay.com), trimmed and level-matched (source list in the presentation's `tools/prep-sfx.mjs`) | [Pixabay Content License](https://pixabay.com/service/license-summary/) |
| Hand tracking runtime and model | `apps/clockspire/public/mediapipe/` (made by `pnpm prepare:camera`, which can recreate it) and `apps/entropy-host/public/story/vendor/mediapipe/` (the story's hand control) | [MediaPipe](https://github.com/google-ai-edge/mediapipe) Tasks Vision 1.2.3 and the Hand Landmarker model, unmodified | Apache-2.0 (`LICENSE` and `NOTICE` in both folders) |

## How it was built with Kiro

The code was written with Kiro: the Kiro IDE agent for the engine, tests and documents, and Kiro Crew for parts of the visual work. The owner set the vision and approved every consequential decision. Everything Kiro-related is in the [`.kiro/`](.kiro/) folder. [`docs/KIRO_USAGE.md`](docs/KIRO_USAGE.md) records what was used, what was checked and what was not.

| Kiro feature | What we used it for | Where | Status |
|---|---|---|---|
| **Specs** | Requirements, design and tasks before code. Five specs: application foundation, temporal engine, Kiro capabilities, enhancement pack and correctness properties (EARS requirements, numbered properties, one fast-check test each). | `.kiro/specs/` | Used for the whole build |
| **Steering** | Six rules the agent reads: Kiro-first engineering, package boundaries, privacy and input, accessibility and motion, shell commands, and `agent-coordination.md`. The last one let two agents share one repository: file claims, a change log and a rule that nobody commits unasked. | `.kiro/steering/` | Loaded in sessions |
| **Hooks** | Three `PostFileSave` hooks: engine tests, engine invariants (I1 to I7) and the package boundary check. | `.kiro/hooks/`, `scripts/hook-*.ts` | Fired on agent edits and passed (logged 2026-12-04). A save typed by hand in the editor was not tested. |
| **Skills** | Four step-by-step procedures: check temporal invariants, add a policy scenario, record a device trial, write a decision record. | `.kiro/skills/` | Used to write decisions and trial notes |
| **Agents** | `sentinel`, a read-only reviewer of engine rules and boundaries, and `tick`, a helper for docs and tests. | `.kiro/agents/` | Sentinel ran once; Tick was written but not run |
| **Powers** | Two powers: `ticks-workshop` (the skills above as one pack) and `entropy-experience-qa` (a read-only review of the apps' user experience). | `.kiro/powers/` | Installed with `kiro-cli powers install`; both used |
| **MCP** | Three servers: Context7 (live library docs, used to fix a TypeScript config error), filesystem (read-only, this repository) and git (read-only). | `.kiro/settings/mcp.json` | Context7 used; all three answer a handshake test (`node scripts/mcp-probe.mjs`) |
| **Dev Containers** | A Linux environment with Node 24 and pnpm 12.23.0 and the locked dependencies, opened with **Dev Containers: Reopen in Container**. | `.devcontainer/`, [`docs/DEV_CONTAINER.md`](docs/DEV_CONTAINER.md) | Checked in Kiro and with the Dev Containers CLI |

Two things we learned:

- **A property test found a wrong requirement.** A generated history showed that "resolving a problem never raises the Decay" was false for Restore: restoring a postponed task whose original due time has passed makes it overdue. The engine was right and the requirement was wrong, so we corrected the requirement. Details: [`docs/PROPERTY_TESTING_CASE_STUDY.md`](docs/PROPERTY_TESTING_CASE_STUDY.md).
- **Hooks only run in the right workspace.** For a while no hook fired, because the parent folder was open as the workspace and Kiro never saw `entropy/.kiro/`. Opening the `entropy` folder fixed it.

Engine invariants: `pnpm test:invariants` prints I1 to I7.
