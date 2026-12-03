# Scheduling work in an agentic workplace

## Premise

Human attention is the scarce resource. Agent time is cheap by comparison. A good schedule protects the work that needs sustained human judgment while keeping agents supplied with executable tasks when practical.

The goal is useful throughput, not maximum agent activity. It is fine for agents to sit idle when keeping them busy would fragment human attention or create review debt.

The basic flow is:

```text
capture
  -> specification
  -> ready to execute
  -> implementation
  -> test
  -> agent review and repair
  -> prepared human review
  -> done
```

A specification may remain in progress for several days. A scheduling block ending does not mean the specification must be finished.

## Human attention modes

### Deep work

Deep work is sustained human attention applied to a coherent problem where judgment, context, taste, or accountability matter more than production speed.

In an agentic workplace, much of this work is substantive review rather than first-pass production. Examples include:

- deciding whether an agent solved the right problem;
- comparing independent proposals and choosing a direction;
- reviewing architecture, assumptions, risks, and downstream effects;
- investigating a subtle failure using primary evidence;
- evaluating security, product behavior, writing, or design where acceptance criteria are incomplete;
- diagnosing a problem that several agents have failed to solve;
- improving the system after repeated agent failures;
- making consequential decisions for which a human remains accountable.

Mechanical checks are not deep work. Tests, formatting, checklist verification, change summaries, and routine conformance checks should happen before the work reaches a human.

### Specification carousel

Defining a task often requires dozens of short exchanges. Each agent may spend tens of seconds updating the specification and deciding what to ask next. Sitting idle during that latency wastes time and invites unrelated distractions.

Keep two or three independent specification sessions open and rotate among them:

1. Answer the next question in session A.
2. Move to session B while A processes the answer.
3. Move to session C while B processes.
4. Return to whichever session is ready.

This is deliberate, bounded context switching. Only the selected specification sessions belong in the carousel. Email, chat, news, and miscellaneous tasks stay out.

### Review carousel

Use a separate block to inspect every Agent item in Today. Handle short approvals, routing decisions, ordinary corrections, and agent blockers during this block. Gome does not need a separate Review item type.

If a review reveals a difficult design, risk, or correctness question, promote it to a deep-work outcome instead of solving it hurriedly inside the carousel.

An Agent item represents work that is ready to dispatch or has already been dispatched. It has no automated connection to the agent. When review produces new human work, create a separate Spec, Deep, or Misc item.

### Meetings and miscellaneous work

Meetings, communication, administrative work, and interruptions do not always fit the agent pipeline. Give them explicit flexible space. Do not pretend every day can follow an ideal template.

## Plan the day in priority order

At the beginning of the day:

1. Place fixed meetings and commitments.
2. Inspect the Agent items in Today and note anything that needs human review or an unblock decision.
3. Inventory every relevant concern that is not already represented by an Agent item.
4. Classify each new item as Spec, Deep, or Misc, or mark the concern waiting, deferred, or dropped.
5. Define the day's deep-work outcomes.
6. Put the most important outcome in the best available attention window.
7. Add a second deep-work block if the day supports one.
8. Choose the problems that may enter the specification carousel.
9. List the miscellaneous tasks that must be completed today.
10. Schedule short review and unblock checkpoints.
11. Size the specification carousel according to queue demand.
12. Leave room for administration, interruptions, and recovery.

Do not start by asking how to keep every agent busy. Start by asking what deserves the day's finite supply of human concentration.

Morning planning is complete when agent work has an Agent item and every non-Agent item in Today has a block. Nothing should remain as an unexamined obligation in the back of the mind.

Use a short daily inventory:

```text
Fixed commitments:
Agent items:
Deep-work outcomes:
Specification carousel candidates:
Miscellaneous tasks due today:
Waiting or blocked:
Deferred:
Dropped:
```

Specification candidates are problems worth defining, not commitments to finish a specification that day. The queue limits below determine how many receive carousel time.

## Define deep-work outcomes

A deep-work block needs an outcome, not a topic such as "review agent work."

Use this format:

```text
Outcome:
Decision or artifact that should exist when the block ends:
Material to inspect:
Questions that require human judgment:
Evidence that the outcome is good enough:
What can wait:
```

Examples:

- Decide which of three authentication designs to adopt, record the tradeoffs, and identify the required follow-up changes.
- Determine why the new synchronization logic loses updates under concurrency and produce a tested explanation or the next discriminating experiment.
- Review the agent-written proposal for factual support, narrative coherence, and unstated assumptions, then approve a publishable direction.

Some investigations will not produce a final answer. A valid outcome can be a narrower uncertainty, a rejected hypothesis, or a concrete next experiment.

## Flexible daily template

Think in movable blocks rather than fixed clock times.

| Block | Typical duration | Purpose |
| --- | ---: | --- |
| Daily triage | 15 to 25 minutes | Account for all work not represented by an Agent item. Define deep-work outcomes, specification candidates, and miscellaneous tasks. |
| Dispatch and unblock | 10 to 20 minutes | Start ready work and answer decisions that will free agents for substantial execution. |
| Primary deep work | 90 to 120 minutes | Work on the day's highest-value human outcome while agents execute independently. |
| Review checkpoint | 20 to 30 minutes | Accept results, request another autonomous pass, or answer blockers. |
| Meetings and flexible work | Variable | Meetings, lunch, collaboration, interruptions, communication, and miscellaneous tasks. |
| Secondary deep work | 60 to 120 minutes | Continue the primary outcome or complete another coherent review or decision. |
| Specification carousel | 0 to 90 minutes | Rotate among two or three definition sessions. Size this block from queue demand. |
| Review and administration | 30 to 45 minutes | Process routine outputs and communications. |
| Shutdown | 10 to 15 minutes | Preserve state and identify tomorrow's likely outcomes and first actions. |

On a meeting-heavy day, one protected deep-work block may be the correct plan. On a clear day, schedule two. Blocks may move, but deep work keeps priority over creating more agent work.

## Let queues control specification time

The specification carousel replenishes executable work. It should shrink when enough work is already waiting.

| Current state | Suggested specification time |
| --- | ---: |
| Zero or one ready task and little awaiting review | 60 to 90 minutes |
| Two or three ready tasks | 30 to 45 minutes |
| Four or more ready tasks | 0 to 20 minutes |
| Three or more substantial items awaiting human review | Pause new specification work |
| Several agents blocked on small human decisions | Run a 15-minute unblock round |

These thresholds are starting points. Adjust them to the size of the work and the number of agents. The rule matters more than the numbers: review capacity and human focus apply backpressure to specification and execution.

## Make unfinished specifications resumable

At the end of a specification block, each agent should record:

- the current specification;
- decisions already made;
- unresolved questions;
- assumptions still under examination;
- the exact next question;
- whether any useful subset is ready to execute.

This allows the session to wait without forcing a premature specification or requiring the human to reconstruct its state later.

## Keep agents working during deep work

Only dispatch tasks that can run without routine human involvement. An execution agent should continue through a complete loop:

```text
implement
  -> test
  -> compare against acceptance criteria
  -> review its own work
  -> repair failures or omissions
  -> retest
  -> prepare a review packet
  -> add it to the human review queue
```

The agent should interrupt deep work only when:

- required information is unavailable;
- an action requires explicit authorization;
- the specification contains a material contradiction;
- continuing could cause irreversible or high-risk consequences.

Routine uncertainty should not trigger a notification. The agent should make a documented, reversible choice or queue the question for the next checkpoint.

## Require a prepared review packet

Agent output should arrive ready for judgment. The review packet should state:

- what changed;
- which acceptance criteria passed or failed;
- which tests and checks ran, with results;
- important decisions and assumptions;
- known risks and unresolved questions;
- the exact artifacts the human should inspect;
- the recommended next action.

If the human must locate files, reconstruct intent, rerun standard checks, or discover what the agent attempted, the execution loop is incomplete.

## Operating rules

- Protect human deep work before optimizing agent utilization.
- Represent ready or dispatched agent work with Agent items during morning planning.
- Classify new human work as Spec, Deep, or Misc, or mark it waiting, deferred, or dropped.
- Define deep work as a concrete outcome each morning.
- Keep one human deep-work problem active at a time.
- Use rapid switching inside specification carousels, where agent latency makes it productive.
- Keep specification sessions independent when alternative framings would improve the result.
- Allow unfinished specifications to carry across days.
- Batch ordinary reviews, approvals, and blockers.
- Promote difficult reviews into deep-work outcomes.
- Reduce specification time when the ready or review queue grows.
- Let agents complete implementation, testing, self-review, repair, and review preparation without routine interruption.
- Preserve slack for meetings, interruptions, miscellaneous work, and recovery.

## Sources from the 2026 scan

- [Asana's operating system for human-agent teams](https://investors.asana.com/news-releases/news-release-details/asana-unveils-operating-system-human-agent-teams)
- [Slack's guide to an agentic operating system](https://slack.com/blog/productivity/what-is-an-agentic-os)
- [Microsoft's 2026 Work Trend Index](https://www.microsoft.com/en-us/worklab/work-trend-index/agents-human-agency-and-the-opportunity-for-every-organization)
- [Microsoft's event-driven agent workflow examples](https://microsoft.github.io/mcs-labs/labs/mcs-workflows/)
- [Microsoft Research on agents for productivity](https://www.microsoft.com/en-us/research/group/agents-for-productivity-a4p/)
- [Replit's planning, background execution, and review task system](https://docs.replit.com/core-concepts/agent/task-system)
- [VS Code's session model for agent work](https://code.visualstudio.com/docs/agents/concepts/agents)
- [Queue and AI: When Faster Tasks Slow Down the Workflow](https://arxiv.org/abs/2605.27202)
