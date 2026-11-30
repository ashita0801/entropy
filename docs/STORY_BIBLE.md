# ENTROPY --- Story Bible

- **Project:** ENTROPY: The Myth of the Last Hour
- **Hackathon:** Kiroween 2026 --- Skeleton Crew
- **Owner:** Ashita Phulwani
- **Status:** Narrative foundation; details not explicitly established by
  the Master Project Brief are marked as open decisions.

> **Tagline:** Time does not disappear. It is consumed.

## 1. Purpose and authority

This Story Bible defines the narrative foundation, world logic,
character roles, tone, and experience principles for ENTROPY. It
accompanies `ENTROPY_MASTER_BRIEF.md`; it does not replace it.

The Master Project Brief remains authoritative for product scope,
technical architecture, interaction requirements, and delivery
priorities. If a narrative detail here conflicts with the Master Brief,
the Master Brief takes precedence until the project owner approves a
change.

The story must emerge from real application state. It must never claim
that a task, expense, subscription, focus session, or other domain
action occurred unless the application confirms it.

## 2. Narrative premise

ENTROPY is a dark-fantasy world shaped by the way people spend time,
attention, and resources.

People can lose control of these things through postponed tasks and
overlooked recurring costs. In this world, those patterns become visible
as disturbances in the Turning: the cycle through which existence moves.

The visitor enters as a wanderer encountering a world whose balance has
been distorted. Through deliberate actions in Clockspire and Gilded
Abyss, the visitor learns to see what has been postponed, what continues
to consume resources, and what can still be changed.

The story is not about defeating time. It is about recognising
consequences and deciding what deserves continued attention.

**Core thesis:** You cannot defeat time. You can only decide what
deserves it.

## 3. The Turning and the Entropy

The Turning is the five-stage cycle that gives the world its cosmology:

1.  **Creation** --- something begins.
2.  **Growth** --- it develops and receives attention and resources.
3.  **Decay** --- neglect, delay, or repeated patterns begin to have
    consequences.
4.  **Dissolution** --- something reaches the point where its existing
    form or claim on resources must end.
5.  **Rebirth** --- what remains can become the beginning of something
    new.

These stages are a narrative framework, not a universal numerical
formula. The application continues to use domain-specific policies for
task risk, workload, focus, spending runway, and recurring costs.

The Turning is cyclical, not a simple good-versus-evil progression.
Decay and Dissolution are not inherently villains: endings and release
can be necessary. The problem is losing awareness and agency while
patterns continue unchecked.

**The Entropy** is the distortion associated with postponed intentions
and unnoticed consumption. It makes the gap between intention and action
visible. Its presence should emerge through real application patterns:
overdue or repeatedly postponed tasks, attention that has drifted, and
recurring costs that continue without deliberate review.

The Entropy is not a monster to defeat through combat. Its precise
visual form and mythology remain open, provided they preserve this
premise.

## 4. The visitor's role

The visitor begins as a **Lost Wanderer** entering a world they do not
yet understand. Through observation and deliberate action, the visitor
becomes an **Architect**: someone who can examine the consequences of
choices and shape what happens next.

These are narrative roles, not account permissions or claims of
supernatural power.

Progress is expressed through real actions:

-   bringing tasks and priorities into view in Clockspire;
-   beginning and completing focus sessions;
-   reviewing income, expenses, budgets, and subscriptions in Gilded
    Abyss;
-   inspecting past events and future scenarios in the Observatory;
-   protecting one meaningful commitment and consciously releasing one
    thing that no longer deserves time or resources.

The ending honours both sides of deliberate choice: what the visitor
chooses to protect and what they choose to release.

## 5. Characters

Character dialogue, animation, and reactions must be driven by actual
application state. Characters must not announce a successful action
before the corresponding validated command and state transition have
succeeded.

### Aevaryn --- Keeper of the Turning

**Role:** Guardian and personification of the cycle.

**Narrative function:** Aevaryn represents continuity and balance across
Creation, Growth, Decay, Dissolution, and Rebirth. Aevaryn provides the
cosmological frame through which the visitor understands the world.

**Character direction:** Calm, measured, and concerned with balance
rather than punishment. Aevaryn should not frame every ending as failure
or every beginning as victory.

**Established fact:** Aevaryn is the Keeper of the Turning.

**Open decisions:** Appearance, voice, exact dialogue, and whether
Aevaryn appears directly or primarily through environmental
storytelling.

### Nyxara --- The Last Archivist

**Role:** Guide and interpreter of the world.

**Narrative function:** Nyxara helps the Lost Wanderer understand the
world, its records, and the choices available. Nyxara can guide the
visitor between realms and experiences.

**Proposed, not yet approved (open decision D-06 in
`OPEN_ITEMS_AND_EOD_PLAN.md`, awaiting owner review):** Nyxara opens at
the Threshold as the guide, while Aevaryn remains the Keeper and appears
later. The Master Brief does not name the opening speaker.

**Character direction:** Intelligent, perceptive, and composed. The
established concept allows wit, but it should be used sparingly and
should not undermine moments of consequence.

**Established fact:** Nyxara is the Last Archivist and guide.

**Open decisions:** Backstory, visual design, exact relationship to
Aevaryn, and the reason Nyxara is the last Archivist.

### Tick --- Clockwork Raven

**Role:** Companion and state-aware observer.

**Narrative function:** Tick gives the experience a small, immediate
voice. Tick can react to task and focus states in Clockspire and provide
concise feedback that makes changes feel acknowledged.

**Character direction:** Dry humour, observant, and concise. Tick should
feel like a companion, not a notification system wearing a character
costume.

**State rule:** Tick may acknowledge a task being completed only after
the task's validated state change succeeds.

**Established fact:** Tick is a clockwork raven companion with dry
humour and state-aware reactions.

**Open decisions:** Origin, personality boundaries, animation design,
and exact dialogue catalogue.

### The Drifters --- Manifestations of Postponed Tasks

**Role:** Visible manifestations of postponed tasks.

**Narrative function:** Drifters make the accumulation and persistence
of postponed intentions tangible in Clockspire. The Hand of Time
interaction may let the visitor catch or select a Drifter and resolve
the associated task.

**Character direction:** They communicate drift, delay, and unfinished
intention rather than evil or moral failure. Avoid shaming the visitor
for unfinished tasks.

**State rule:** A Drifter must correspond to a real task or a clearly
defined task-derived state. Catching or moving a visual object alone
must not mark a task complete. The associated validated command must
perform the domain change.

**Established fact:** Drifters are manifestations of postponed tasks.

**Open decisions:** Number, individual identities, visual forms, speech
(if any), and precise mapping to task states.

### Morvex --- Collector and Broker

**Role:** Character representing unnoticed recurring financial leaks.

**Narrative function:** Morvex personifies the way recurring costs can
continue consuming resources when they are not deliberately reviewed.
Morvex belongs to the Gilded Abyss experience.

**Character direction:** A collector or broker whose presence makes
recurring financial commitments visible. Avoid implying that every
subscription is bad: the point is conscious review, not automatic
cancellation.

**State rule:** Morvex's reactions must reflect actual subscription and
expense data. The application must never cancel a subscription
automatically. A cancellation or change must follow an explicit user
action and the relevant validated domain command.

**Established fact:** Morvex is a collector/broker representing
unnoticed recurring financial leaks.

**Open decisions:** Motives, visual design, dialogue, and whether Morvex
is adversarial, transactional, or morally ambiguous.

### The Null --- Manifestation of Unmade Choices

**Role:** Embodiment of choices left unmade.

**Narrative function:** The Null represents the consequences of
remaining indefinitely between intention and action. It is weakened by
conscious choices, not by combat.

**Character direction:** More absence or distortion than a conventional
enemy. The Null should not be presented as a villain that can be
defeated through violence.

**State rule:** Any change in the Null's presence or strength must be
tied to meaningful, recorded choices in application state. A decorative
animation alone cannot imply that the visitor has made a choice.

**Established fact:** The Null is a manifestation of unmade choices and
is weakened by conscious choices, not combat.

**Open decisions:** Appearance, voice, exact mechanics, and how its
state is represented across the two applications.

## 6. Realms and experience locations

### The Threshold

The visitor's entrance into ENTROPY. The introduction is cinematic but
skippable; audio must not autoplay; the visitor chooses a realm. Who
speaks first is proposed, not settled: Nyxara is the proposed opening
speaker (D-06, awaiting owner review). The visitor must be able to reach a working
application quickly.

### Clockspire

The realm of tasks, priorities, attention, and focus. The visitor can
create, edit, prioritise, and complete tasks and run focus sessions.
Drifters provide a narrative representation of postponed tasks. The
optional Hollow Archive may support notes or recall if time permits.

A Drifter interaction is complete only when it is connected to a real
task and a validated command resolves the relevant state.

### Gilded Abyss

The realm of budgets, income, expenses, recurring subscriptions, and
financial projections. Morvex represents unnoticed recurring financial
leakage. The visitor reviews commitments and may explicitly cancel or
change a subscription. The story must not assume that all recurring
expenses are wasteful or make decisions on the visitor's behalf.

### Observatory of Turning

The shared place for examining past, present, and possible future
states. The visitor can move through time, inspect the events and
policies contributing to a state, and explore hypothetical futures. Both
applications should reflect the same shared deterministic engine.

A hypothetical future is a projection, not a real event. The narrative
and interface must preserve that distinction.

### The Conscious Choice

The non-violent conclusion. The visitor protects one meaningful
commitment, consciously releases one thing that no longer deserves time
or resources, records both choices, and sees the world respond to the
resulting state.

The ending is about agency and discernment, not a perfect score or total
victory.

## 7. Narrative-state contract

The world must respond to the product, not the other way around.

1.  **State before spectacle.** A visual or dialogue response follows a
    successful, validated domain change.
2.  **No false success.** An animation cannot imply completion,
    cancellation, saving, or a changed projection when the domain state
    did not change.
3.  **Explainable reactions.** Important character reactions should be
    traceable to the task, focus, budget, expense, subscription, event,
    or projection state that caused them.
4.  **No moral judgement.** The world may reveal consequences, but it
    should not shame users for delay, financial difficulty, or changing
    priorities.
5.  **No automatic financial decisions.** Morvex may reveal or dramatise
    a recurring cost; only the user decides whether to cancel or change
    it.
6.  **Hypotheticals stay hypothetical.** Future scenarios must not be
    written into the real event history.
7.  **Accessibility remains complete.** Camera-based interactions are
    optional. Mouse, touch, and keyboard alternatives remain available.
8.  **Narrative never bypasses the engine.** Hand gestures and pointer
    interactions issue equivalent validated commands; neither changes
    domain state directly.

## 8. Hand of Time

The Hand of Time is an optional, locally processed camera experience. It
is a way for the visitor to interact physically with temporal objects,
not a separate source of truth.

Initial gesture language:

-   **Open palm:** attract or move temporal particles.
-   **Pinch:** grab or catch a Drifter, or select an object.
-   **Release pinch:** drop, restore, or release the object.

The first complete signature interaction should connect catching a
Drifter to the associated task and its validated resolution flow.
Gesture thresholds and reliability must be tested on the actual webcam
and device.

Camera footage must not be stored or uploaded. A camera-off walkthrough
remains complete.

## 9. Tone and writing guidance

**Overall tone:** dark fantasy, mysterious, thoughtful, and emotionally
grounded.

The world can be gothic and atmospheric, but product language must
remain understandable. Visitors should not need to decode elaborate lore
to complete a task, review a subscription, or understand a projection.

-   Prefer concise, evocative language over long exposition.
-   Use character dialogue to clarify or react, not merely repeat
    interface labels.
-   Keep humour primarily with Tick and use it with restraint.
-   Treat delay and financial strain with empathy.
-   Avoid combat language for the central conflict.
-   Distinguish real events from hypothetical projections in wording and
    presentation.
-   Do not promise that visitors can recover lost time or erase
    consequences.

## 10. Visual and audio direction

The Master Brief establishes a dark-fantasy direction and prioritises
lightweight 2D/2.5D character animation. More elaborate 3D is optional
and should be added only where performance is measured.

-   Keep the intro skippable.
-   Do not autoplay audio.
-   Make audio user-initiated and muteable.
-   Respect reduced-motion preferences.
-   Provide a fallback if WebGL is unavailable.
-   Use appropriately licensed audio and visual assets.
-   Do not claim measured performance without testing on the development
    laptop and webcam.

Specific character models, palettes, typography, environmental motifs,
and sound motifs should be recorded as approved art-direction decisions
when selected. They are not fixed canon here unless explicitly approved
by the project owner.

## 11. Canon, continuity, and change control

Source hierarchy:

1.  `ENTROPY_MASTER_BRIEF.md` --- authoritative product vision,
    character roster, world premise, experience sequence, technical
    constraints, and delivery priorities.
2.  `STORY_BIBLE.md` --- narrative interpretation and continuity
    companion to the Master Brief.
3.  Application specifications and implementation --- define actual
    state transitions and implemented interactions; they must not
    silently rewrite story canon.

When adding narrative content:

-   preserve the five stages of the Turning;
-   preserve established character roles;
-   keep the ending non-violent and centred on conscious choice;
-   make character reactions dependent on real application state;
-   do not invent character histories, relationships, powers, or
    motivations as established facts without owner approval;
-   record major approved canon changes here and keep the Master Brief
    consistent when product direction changes.

## 12. Open narrative decisions

These details are not settled by the Master Brief and remain open until
approved:

-   the origin and exact nature of the Entropy;
-   the detailed history and relationships of Aevaryn and Nyxara;
-   why Nyxara is the Last Archivist;
-   who speaks first at the Threshold (proposed: Nyxara, with Aevaryn
    appearing later; D-06, awaiting owner review);
-   Tick's origin and full personality;
-   individual Drifter designs and their precise mapping to task states;
-   Morvex's motives and moral position;
-   the Null's appearance and exact state mechanics;
-   the detailed visual identity of each realm;
-   the exact dialogue and ending presentation.

These are opportunities for deliberate creative decisions, not gaps to
be filled with arbitrary lore.

------------------------------------------------------------------------

**Continuity reminder:** ENTROPY is a story about attention,
consequences, and deliberate choice. Time is not an enemy to kill,
recurring costs are not automatically mistakes, and unfinished tasks are
not moral failures. The world should help the visitor see clearly and
choose consciously.
