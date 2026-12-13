---
title: "AI Prompts I Use to Define a Task and Check the Result"
date: 2026-12-13T00:00:00+08:00
lastmod: 2026-12-13T00:00:00+08:00
description: "A growing collection of prompts I keep handy. These first eight cover clarifying a goal, working independently, verifying results, and trimming project rules."
tags: ["Prompts", "Agent"]
categories: ["Technology"]
---

I use these prompts alongside a short description of the task. Write a sentence or two about what you’re working on, pick a prompt, and replace any text in square brackets before sending the two together.

Take “I want to make my blog easier to read.” If I can’t put my finger on what feels awkward, I start with prompt 2 and let the AI interview me. If I already know that switching languages should keep readers in the same section, I give it that goal with prompt 6 and use prompt 7 to ask for a demonstration.

## 1. Goal Alignment

**I know what I want and need to check that the AI understands it.** I use this when a misunderstanding would be expensive to undo.

{{< prompt >}}
Before making any changes, pause and check your understanding of the task.

Answer these five questions in your own words.

1. What outcome am I trying to achieve?
2. What is the main problem standing in my way?
3. What will you deliver, and how will I use it?
4. Which constraints have I stated? List any additional constraints and acceptance criteria you inferred separately.
5. Which ambiguities could change the approach or the deliverable? Explain what each interpretation would lead to.

Wait for me to confirm or correct your understanding before you start work.
{{< /prompt >}}

## 2. User Interview

**I’m still working out what I want.** When all I can say is “something feels off,” I start with a specific experience.

{{< prompt >}}
I may still be figuring out my requirements. Interview me as a problem analyst to help me define them.

1. Start by asking about the most recent situation that made me want to solve this problem.
2. Ask one question at a time. Wait for my answer and use it to decide what to ask next.
3. Explore my goals, decision criteria, preferences, trade-offs, and definition of success.
4. If you suspect an unstated need, use a concrete example to check it with me.
5. If my answers conflict, point out the tension and ask me which consideration should take priority.

Once you can explain who needs what, in which situation, and how we’ll know it worked, summarize the problem in one short paragraph. Wait for my confirmation before proposing a solution.
{{< /prompt >}}

## 3. Communication

**I’m losing track of what needs my attention.** This helps when several agents are working on the same task.

{{< prompt >}}
Follow these communication guidelines throughout the task.

1. Use plain language. Lead with the result or what changed, then give the reason if it matters.
2. When a technical term first comes up, explain what it means here in one sentence.
3. Send an update when there is meaningful progress, a key decision, a blocker, or something I need to do. Include the next step.
4. For work you’ve already reported, describe only what has changed. If several agents are involved, combine duplicate updates and flag disagreements that could affect the outcome.
5. When I need to decide, give me the options, the cost of each, and your recommendation.

Keep each update short enough that I can see at a glance where the task stands and whether you need my input.
{{< /prompt >}}

## 4. Expand Your Imagination

**I’m new to a field and don’t even know what to search for.** I use this to learn what choices I have before committing to one.

{{< prompt >}}
I’m unfamiliar with this field and may lack the vocabulary to express what I need. Start with my stated goal and help me explore the possibilities.

1. Identify the concepts most relevant to the problem. Include common English and Chinese terms and useful search queries.
2. Use simple examples to explain what each concept helps solve and how it affects my choices.
3. Find a few verifiable examples of good practice. Cite the sources and explain which ideas would transfer to my situation and which depend on specific conditions.
4. Suggest approaches I may have overlooked. Describe the benefits, costs, and conditions under which each would work.
5. Rewrite my original request using what you found. Preserve my intent and flag new assumptions and decisions that still belong to me.
{{< /prompt >}}

## 5. Ambitious Goals

**I want to explore the limits of an optimization.** Cutting a run from 10 seconds to 100 milliseconds means eliminating 99% of its runtime. A timing breakdown tells me where a change could make that much difference.

{{< prompt >}}
My stretch goal is [enter a target, e.g. cut runtime from 10 seconds to 100 milliseconds on the same machine with the same inputs].

1. Establish a baseline, test conditions, and correctness criteria. Measure time spent in each stage and identify the main bottlenecks.
2. Review the architecture, algorithms, data layout, and engineering constraints. Distinguish hard requirements from design choices we can reconsider.
3. Explore alternatives that could yield an order-of-magnitude improvement. Estimate how much time each could save at most.
4. Test the most promising approaches within the authorized scope, including architectural changes if necessary. Preserve core behavior and existing interfaces unless I explicitly approve a change.
5. Repeat the measurements under the same conditions. Report raw before-and-after numbers, speedup, output consistency, and extra costs such as memory use.

If the target is out of reach, report the measured gain, remaining bottlenecks, and any upper bound you can justify. Explain your assumptions and distinguish estimates from measurements. Flag any numbers you could not verify.
{{< /prompt >}}

## 6. Outcome-Driven Execution

**I can define success and want the AI to choose the route.** I use this when several implementations could work.

{{< prompt >}}
The outcome I want is [describe the goal].
The requirements are [list compatibility, time, resource, or other constraints].
I will check success by [describe an observable scenario].

Take responsibility for the work from analysis through delivery within the authorized scope.

1. Inspect the existing project, code, and environment. Understand how the problem arises.
2. Choose a technical approach. Treat implementation steps I suggest as guidance while honoring explicit constraints and acceptance criteria.
3. If a better approach emerges, explain why and adapt. Address the underlying cause.
4. Investigate obstacles and try viable alternatives. When you genuinely need additional permissions, authentication, or a decision from me, make a specific request and explain what it unlocks.
5. Verify the result through the entry point I actually use. Deliver a working result and identify anything still unverified.
{{< /prompt >}}

## 7. Evidence-Based Verification

**When the AI says it’s done, I want to see what it ran.** For a language switcher, I’d check whether it can take me from section three in English to the corresponding section in Chinese.

{{< prompt >}}
Check the deliverable against each original acceptance criterion. Give me evidence I can inspect.

1. Run the modified program through its normal entry point and complete the main workflow.
2. Run relevant automated tests. Check edge cases and look for regressions in existing behavior.
3. For performance work, compare before and after using the same inputs and environment. State the measurement method and number of repetitions.
4. For visual or interactive work, provide screenshots or recordings from an actual run. Describe what you did and what you observed.
5. When several approaches are viable, implement comparable versions and evaluate them under the same conditions. If resources or permissions limit a comparison, identify what remains untested.

In the final report, explain what changed, why, what happened when you ran it, where to find the evidence, and whether each acceptance criterion was met. Include reproducible commands or steps.

Mark each check as passed, failed, or not run. Never report an unexecuted test as passing.
{{< /prompt >}}

## 8. Rulebook Optimization

**The project’s AI instructions keep growing. Which ones actually help?** Tools can enforce formatting before a commit. Rules about confidential business information still need to be explicit.

{{< prompt >}}
Audit this project’s AI instructions, prompts, and development guidelines. Reduce context usage while preserving the quality of the work.

1. Inventory the rule files, their scope, precedence, and when they actually load. Identify duplicated, conflicting, outdated, or ambiguous rules.
2. Find rules that type checks, linting, automated tests, or other code can enforce. Implement checks within the authorized scope and use a deliberately failing example to verify that each catches the intended issue.
3. Group the remaining written rules by purpose. Explain what each protects and what could go wrong if it were removed.
4. Select representative tasks. Run them with both the original and the shorter instructions, holding the model, starting project state, and acceptance criteria fixed. Record the number of trials.
5. Compare instruction tokens actually loaded, elapsed time, test pass rates, and regressions. Explain any metrics you couldn’t measure.
6. Recommend which rules to keep, merge, rewrite, or remove based on the evidence. Preserve essential safety and business constraints. Keep important rules that haven’t been evaluated. List the exact scope of any proposed deletions and wait for my confirmation.

Deliver a change log with a rationale for each change, instructions for running automated checks, and a side-by-side comparison of measured results.
{{< /prompt >}}
