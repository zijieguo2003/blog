---
title: "Studying the Claude Code Source: A Debugging Journal"
date: 2026-04-24T10:00:00+08:00
lastmod: 2026-04-24T10:00:00+08:00
description: "A step-by-step debugging journal for learn-claude-code, from the agent loop and context compaction to background work, teams, skills, and worktrees."
keywords: ["Claude Code", "Agent", "LLM", "Debug", "Source Reading"]
tags: ["Claude Code", "Agent", "LLM"]
categories: ["Technology"]
draft: false
showToc: true
TocOpen: false
ShowReadingTime: true
ShowCodeCopyButtons: true
ShowShareButtons: true
---

**How to read this journal.** The sections follow the examples in learn-claude-code. Each test records what I asked the agent to do, the expected data flow, and what I looked for in the debugger. The screenshots are from the original debugging sessions.

## 1. The basic agent loop (s01)

**Test goal.** Follow one round trip across the model, the tool, and message history.

### 1.1 The tool loop

**Prompt:** “List all Python files in this directory.”

**Expected flow:** The model emits a bash tool call. `run_bash` executes it. The tool result is appended to `messages`, and the model answers in text. Watch for the sequence `user → assistant → user(tool_result) → assistant`.

In the lead agent, each iteration first handles context compaction. It then drains any completed background work, puts the results in a user message wrapped in `<background-results>`, and checks its inbox. Other agents append to `lead.jsonl`. `read_inbox("lead")` drains the file. The lead wraps the messages in `<inbox>` and also appends those as user content.

The context sent to the model includes the system prompt, message history, and tool schemas. In the recorded run the client used `MODEL = 'qwen-max'` and `max_tokens=8000`:

```python
response = client.messages.create(
    model=MODEL, system=SYSTEM, messages=messages,
    tools=TOOLS, max_tokens=8000,
)
messages.append({"role": "assistant", "content": response.content})
```

The original prompt was in Chinese. The model first attempted `ls .py`. The Windows shell returned an error saying `ls` was unavailable, and the bash wrapper returned at most its first 5,000 characters. The error went back into `messages` as a `tool_result`. A later iteration used `dir` successfully. When the model returned `stop_reason == "end_turn"`, the loop exited because the stop reason was no longer `tool_use`.

If open to-dos remain after three rounds without a TodoWrite update, the loop can append `<reminder>Update your todos.</reminder>` so the model sees it on the next call.

![Context compaction](Pasted-image-20260423151534.png)

![Completed background results added to messages](Pasted-image-20260423152043.png)

![Reading the lead agent inbox](Pasted-image-20260423155941.png)

![Bash tool call and returned error](Pasted-image-20260423172545.png)

![Todo reminder in the next round](Pasted-image-20260423173439.png)

![Tool result appended to the conversation](Pasted-image-20260423183231.png)

### 1.2 Synchronous blocking

Ask the agent to run `echo hello && sleep 5 && echo world`. The bash handler blocks for about five seconds and returns the entire output. This contrasts with the background runner in §7.

### 1.3 Blocking dangerous commands

The test case expects the shell wrapper to return `Error: Dangerous command blocked` for a destructive command that matches the dangerous-command list. This was a placeholder in my notes, so there is no recorded test result here.

## 2. Dispatching multiple tools (s02)

**Dispatch** means taking the model's requested action and routing it to the implementation. One response can include several tool calls. The dispatcher can execute multiple calls and gather their results in the same round.

The `TOOLS` entries contain a `name`, a `description`, and an `input_schema`. The schema describes the input object, required fields, field types, and enums. For example, TodoWrite requires an array of items with `content`, `status`, and `activeForm`. `status` is one of `pending`, `in_progress`, or `completed`.

```javascript
{
  "name": "TodoWrite",
  "description": "Update task tracking list.",
  "input_schema": {
    "type": "object",  # Require an object
    "properties": {    # Require items
      "items": {
        "type": "array",  # An array of objects
        "items": {
          "type": "object",
          "properties": {  # All three fields are required in each item
            "content": {"type": "string"},
            "status": {
              "type": "string",
              "enum": ["pending", "in_progress", "completed"]
            },
            "activeForm": {"type": "string"}
          },
          "required": ["content", "status", "activeForm"]
        }
      }
    },
    "required": ["items"]
  }
}
```

The tool schemas are interfaces the model sees. `TOOL_HANDLERS` contains the functions the program executes. The test goal is to observe that routing and the workspace boundary checked by `safe_path`.

### 2.1 Writing a file

**Prompt:** “Create a file called debug_test.txt with content ‘hello world’.”

**Expected:** `write_file` is dispatched to the write handler, creates the file, and returns `Wrote N bytes`.

In the recorded trace the tool call used `debug_test.py` and `hello world!`. The loop skipped the thinking block. For a tool-use block, it looked up `block.name` in `TOOL_HANDLERS` and called the handler with `block.input`. An unknown name would produce an error. The special `compress` tool sets a flag for the main loop.

```python
for block in response.content:
    if block.type == "tool_use":
        if block.name == "compress":
            manual_compress = True
        handler = TOOL_HANDLERS.get(block.name)
        output = handler(**block.input) if handler else f"Unknown tool: {block.name}"
```

![Thinking block skipped during dispatch](Pasted-image-20260423190143.png)

![Write tool request in the debugger](Pasted-image-20260423190428.png)

![Resolving the write handler by name](Pasted-image-20260423190454.png)

### 2.2 Reading only part of a file

**Prompt:** Read only the first 10 lines of `agents/s01_agent_loop.py`. Check that the model passes `limit=10` and `run_read` slices the result. **Result: passed.**

### 2.3 Replacing text

**Prompt:** In `debug_test.txt`, replace “hello world” with “goodbye world.” The expected call is `edit_file(old_text, new_text)`. The error path handles a source string that cannot be found. **Result: passed.**

### 2.4 The workspace boundary

Test a file read outside the workspace. The expected error is `ValueError: Path escapes workspace`. The check resolves the path and verifies `path.is_relative_to(WORKDIR)` before accessing it. I left this security test for later.

## 3. Planning with TodoWrite (s03)

In a multi-step task, the model can forget what it has finished, drift away from its plan, or pursue too many things at once. A to-do list makes the plan and the current action visible.

`TodoManager` stores the items. `update` validates a complete snapshot before replacing the old one. Only one item can be `in_progress`. `activeForm` describes what is happening now. Rendering marks pending items with `[ ]`, the current task with `[>]`, and completed items with `[x]`, followed by a count such as `2/5 completed`.

`has_open_items()` keeps the reminder active while any item remains. A round with TodoWrite resets the counter. After at least three rounds without it, unfinished work triggers a reminder in the tool results.

![The TodoManager reminder condition in the agent loop](Pasted-image-20260423195045.png)

### 3.1 Plan and execute a calculator task

**Prompt:** Make a simple Python calculator for addition, subtraction, multiplication, and division. The model should plan with TodoWrite, test each operation, and mark tasks complete as it goes.

The first call created five tasks: implement and test `add`, `subtract`, `multiply`, and `divide` with a zero check, then add a user interface. All five started pending. The tool response rendered `0/5 completed`. The model then sent a complete replacement snapshot with just the addition task `in_progress`. Later tool calls and reminders showed the state progressing.

![Initial five-item todo list](Pasted-image-20260423195756.png)

![Rendered todo snapshot with addition in progress](Pasted-image-20260423201145.png)

![Reminder when the list is left stale](Pasted-image-20260423203531.png)

### 3.2 Injecting a reminder

Use simple follow-up work to get three consecutive rounds without TodoWrite. `<reminder>Update your todos.</reminder>` should appear in the results after the third round while the list still has open items. **Result: passed.**

### 3.3 Enforcing one active item

Ask to mark two tasks `in_progress` simultaneously. `TodoManager.update` should raise `ValueError: Only one task can be in_progress at a time`. See the validation around s03:73. **Result: passed.**

### 3.4 Rendering progress

Give the model one done, one in-progress, and one pending step. Verify the `[x]`, `[>]`, and `[ ]` markers in `TODO.render()`. **Result: passed.**

## 4. Subagents and context isolation (s04)

A subagent starts with a fresh context containing only its task prompt. It shares the filesystem but keeps its own message history. Its tools are filtered, it cannot keep spawning subagents recursively, and its loop is capped at 30 rounds. The parent receives a result summary, which avoids filling its context with the intermediate steps. This makes subagents a good fit for self-contained tasks with clear outputs and completion conditions.

A subagent is short-lived. A teammate in §8 has an identity and inbox and can continue working across requests.

### 4.1 Returning a summary

Ask the parent to explore a directory and summarize the files. The expected flow is `task` → `run_subagent` → a fresh child message list → file reads → a summary passed back to the parent. In the recorded run the parent assigned an Explore subagent to the `tests/` directory and asked about the file layout, purposes, dependencies, and noteworthy patterns. The loop concatenated the child's text blocks into one tool result. The parent saw that result and retained no child tool-call history.

```python
ToolUseBlock(id='019dba5b9faffe7dde0ed92841564474',
caller=None,
input={'agent_type': 'Explore', 'prompt': 'Explore D:\\Dev\\Projects\\Claude_Learning\\learn-claude-code\\tests and inspect everything under it. Check the following in detail:\n1. Directory layout and all files\n2. Each file’s contents and purpose\n3. Relationships and dependencies among files\n\nThen provide a detailed summary covering:\n- Overall directory structure\n- Role of each file\n- Important features of the code\n- Noteworthy patterns or architecture'},
name='task',
type='tool_use')],
```

![Starting a subagent with its own messages](Pasted-image-20260423205642.png)

![Returning the subagent’s text summary](Pasted-image-20260423211958.png)

### 4.2 Isolating histories

Ask two successive questions and delegate the second. The parent history should continue growing, while the child starts fresh. **Result: passed.**

### 4.3 Limiting the number of rounds

The test case asks for 31 tool calls so the child loop's `range(30)` limit should end it. The notes identify the guard near s04:120 and do not record a separate outcome.

## 5. Context compaction (s06)

The example has three layers: `micro_compact`, `auto_compact`, and a tool-triggered manual compaction.

### 5.1 Lightweight compaction

Run at least five short commands. `micro_compact` runs every round and trims older `tool_result` entries. The two screenshots show the implementation and the processing of a tool result.

![Lightweight compaction implementation](Pasted-image-20260424093415.png)

![Handling a tool_result entry](Pasted-image-20260424092735.png)

### 5.2 Keeping file reads

Read a large file and then run bash. `PRESERVE_RESULT_TOOLS = {"read_file"}` keeps the file contents available through micro-compaction. They may still be needed as reference material.

### 5.3 Automatic compaction

Send a long prompt to cross the example's estimated 50,000-token threshold. When automatic compaction triggers, the full transcript is first written under `.transcripts/`. The model then summarizes the history and replaces the accumulated messages with the summary and a path to the original transcript.

![Estimating context size](Pasted-image-20260424095802.png)

![Calling auto_compact above the threshold](Pasted-image-20260424095843.png)

![Persisting and summarizing the transcript](Pasted-image-20260424100109.png)

### 5.4 Manual compaction

**Prompt:** “Please compact the conversation now.”

The model calls `compress`. The handler records the request, and the main loop compacts after all tool calls in the current round finish. This defers a change to shared state until the loop has collected the tool results.

```text
ToolUseBlock(id='call_8fcad2c9b4eb4e82b9591121',
caller=None,
input={'raw_arguments': 'null{}'},
name='compress',
type='tool_use')],
```

![Running manual compaction after the tool batch](Pasted-image-20260424100618.png)

## 6. The persistent task system (s07)

A to-do list tracks the current plan. The persistent task board lives under `.tasks/` and gives longer jobs dependencies that survive compaction and program restarts.

A pending task can start when `blockedBy` is empty. Completing a task automatically removes its ID from the dependencies of other tasks. `_clear_dependency()` near line 95 in `agents/s07_task_system.py` makes this a small dependency scheduler.

### 6.1 Creating tasks

**Prompt:** Create tasks for setting up the environment, writing code, and running tests. Verify that three `task_N.json` files appear under `.tasks/` and are still readable after restarting. The setup task in the trace had ID 2, status `pending`, a null owner, and an empty `blockedBy` list.

![Calling task_create](Pasted-image-20260424101917.png)

![Task creation arguments](Pasted-image-20260424101900.png)

![The structured task response](Pasted-image-20260424102235.png)

![Writing the task record](Pasted-image-20260424102304.png)

```text
output = '{\n "id": 2,\n "subject": "set up env",\n "description": "Configure development environment including dependencies, configuration files, and project setup",\n "status": "pending",\n "owner": null,\n "blockedBy": []\n}'
```

![Inspecting persisted task files](Pasted-image-20260424102317.png)

### 6.2 Updating dependencies

Ask for task 4 to wait for task 3, and task 3 to wait for task 2. The recorded `task_update` calls used `add_blocked_by` with the corresponding IDs. The handler passes the task ID, status, dependencies to add, and dependencies to remove to `TASK_MGR.update`.

```text
ToolUseBlock(id='call_cf06450b4f934ad2ae636962',
caller=None,
input={'task_id': 4, 'add_blocked_by': [3]},
name='task_update',
type='tool_use'),
ToolUseBlock(id='call_6ed33dee54aa4f339b6e3c5b',
caller=None,
input={'task_id': 3, 'add_blocked_by': [2]},
name='task_update',
type='tool_use')],
```

![Dispatching task_update](Pasted-image-20260424102903.png)

![Adding task dependencies](Pasted-image-20260424103103.png)

![Inspecting blockedBy in the JSON record](Pasted-image-20260424103129.png)

### 6.3 Unblocking follow-up tasks

Mark task 2 complete. The update scans the other task files and removes the completed ID from their `blockedBy` fields, making any now-unblocked work eligible to start.

![Dependency cleanup inside the update method](Pasted-image-20260424103507.png)

![Task state after automatic unblocking](Pasted-image-20260424103413.png)

### 6.4 Listing tasks

Call `task_list` and look for the status markers and `blocked by: [N]`. The file-backed list is still available after the in-memory session ends. **Result: passed.**

## 7. Background tasks (s08)

The background manager keeps two data structures. A task table stores full status and results for `check_background`. A notification queue carries lightweight events back into the foreground conversation. The test goal is to see the threads run concurrently and watch the main loop drain the queue.

![The background task table and notification queue](Pasted-image-20260424104758.png)

### 7.1 Running in the background

**Prompt:** Run `sleep 3 && echo done` in the background. `background_run` should return a task ID immediately. After about three seconds, a later iteration of the agent loop receives the completion event.

`run()` allocates an ID, registers the task as running, and starts a daemon thread. The worker does not keep the process alive after the foreground program exits. On completion, it adds a notification. The foreground drains available entries with `get_nowait()` instead of blocking for a new entry. The results are injected before the next model call, around line 192 in the example.

```text
block = ToolUseBlock(id='019dbd5d67d2b84dcf4dda6eb04e07c5',
caller=None,
input={'command': 'sleep 3 && echo done'},
name='background_run',
type='tool_use')
```

![Background tool call](Pasted-image-20260424104235.png)

![Task registration and thread creation](Pasted-image-20260424104311.png)

![Completion notification](Pasted-image-20260424105018.png)

![Draining available notifications](Pasted-image-20260424105034.png)

![Injecting the background result into the loop](Pasted-image-20260424104421.png)

### 7.2 Handling concurrent notifications

Start three tasks at once and examine their separate entries in `BackgroundManager.tasks`. The worker threads call `put()` on Python's thread-safe `Queue`. The foreground is the only consumer. If a notification arrives just after an emptiness check, it will be picked up on the next drain. The task IDs address separate records in the task table. The debugging question is whether status and notifications remain consistent when several workers complete at once.

### 7.3 Checking task status

Query a background task ID and observe the transition from `running` to `completed` with the result attached.

![Checking a background task in progress](Pasted-image-20260424110527.png)

![Reading the completed task result](Pasted-image-20260424110546.png)

### 7.4 Handling timeouts

A command that takes more than 300 seconds should yield `Error: Timeout (300s)` and update the task state. See the exception handler near s08:76. **Result: passed.**

## 8. Agent teams (s09)

### 8.1 How a teammate receives a message

`BUS.read_inbox(name)` reads and clears `.team/inbox/name.jsonl`. The loop then adds each message as a user entry, so the next model call sees it:

```python
inbox = BUS.read_inbox(name)
for msg in inbox:
    messages.append({"role": "user", "content": json.dumps(msg)})
```

![Draining a teammate inbox into its own conversation](Pasted-image-20260424140858.png)

### 8.2 Starting a teammate

**Prompt:** Start a teammate named Alice with the role “code reviewer.” `TEAM.spawn` should start a thread for Alice and record her in `.team/config.json`.

The implementation first looks for a teammate with that name. It can restart an existing idle or shut-down teammate. For a new name, it creates a member record. The thread runs a distinct message list seeded with the role prompt. In the trace, Alice sent a greeting to the team, received the tool result, and called `idle` to wait for a task.

![Spawn request](Pasted-image-20260424110905.png)

![Teammate startup implementation](Pasted-image-20260424111918.png)

![Alice sends her greeting](Pasted-image-20260424113450.png)

![Entering the idle state](Pasted-image-20260424113030.png)

### 8.3 Sending a targeted message

Ask the lead to tell Alice to review `agents/s01_agent_loop.py`. `BUS.send` appends an entry with a message type, sender, content, and timestamp to Alice's JSONL inbox. Alice drains it, reviews the file, and sends the key points back to the lead.

![Sending a review request](Pasted-image-20260424114253.png)

![Appending the message to disk](Pasted-image-20260424114311.png)

![The entry in Alice’s JSONL inbox](Pasted-image-20260424115004.png)

### 8.4 Reading the inbox

Use `/inbox` to read the lead inbox. Draining it should consume the messages so a second read does not return the same entries. **Result: passed.**

### 8.5 Broadcasting a message

Ask the lead to announce an all-hands meeting in five minutes. `BUS.broadcast` writes a broadcast entry to each teammate's inbox. `VALID_MSG_TYPES` filters invalid message types.

![Broadcast tool request](Pasted-image-20260424124328.png)

![Broadcast entries delivered to the team](Pasted-image-20260424124400.png)

### 8.6 Listing team state

Use `/team` to view the names, roles, and statuses in `config.json`. The trace shows Alice moving from working to idle.

![Listing teammates after Alice enters idle](Pasted-image-20260424134314.png)

## 9. Loading skills

The loader scans the `skills/` directory at startup. It splits each `SKILL.md` into front matter and body, then stores the metadata, body, and path. `descriptions()` assembles the skill names and descriptions into the system prompt, for example `f"  - {name}: {desc}"`.

```python
self.skills[name] = {
    "meta": meta,
    "body": body,
    "path": str(f),
}
```

The model can then decide which skill to load. The `load_skill` handler retrieves the complete skill body and wraps it in `<skill name="…">`. The result enters the conversation as a tool result. A skill with the same name can overwrite an earlier entry.

```python
TOOL_HANDLERS = {
    # ...
    "load_skill": lambda **kw: SKILL_LOADER.get_content(kw["name"]),
}
```

![Loading skills from the directory](Pasted-image-20260424141801.png)

![Splitting front matter and body](Pasted-image-20260424142002.png)

![Adding skill descriptions to the system prompt](Pasted-image-20260424142248.png)

![Formatting the description list](Pasted-image-20260424142310.png)

![Returning the skill body to the agent](Pasted-image-20260424143745.png)

### 9.1 Load tests

1. Ask what skills are available.
2. Ask the agent to load `code-review` before reviewing `quicksort.py`. The trace shows a `load_skill` call and then a `read_file` call.
3. Load `agent-builder` and use it to outline a minimal agent.
4. Try to load an unknown skill named `foo` and check for `Error: Unknown skill`.

**Result: passed.**

```text
ToolUseBlock(id='call_00_N6P1oAepTj5i6XCpK2tMdKNf',
caller=None,
input={'name': 'code-review'},
name='load_skill',
type='tool_use'),
ToolUseBlock(id='call_01_hFzviVGyOfUMerx7JLxlmdgA',
caller=None,
input={'path': 'D:\\Dev\\Projects\\Claude_Learning\\learn-claude-code\\agents\\quicksort.py'},
name='read_file',
type='tool_use')],
```

![Code-review skill loaded before the file is opened](Pasted-image-20260424143154.png)

### 9.2 Data flow

At startup the loader reads the skill files. Layer 1 puts names and descriptions into the system prompt. At runtime the model calls `load_skill(name)` when needed. Layer 2 returns the full instructions. The model can then continue with tools such as `read_file`, `write_file`, and `edit_file`.

### 9.3 What to look for

In the second and third test prompts, look for a `load_skill` call and a corresponding named `<skill>` block in its result.

## 10. Team protocols

### 10.1 Protocol tests

1. Start Alice as a coder and request shutdown. A shutdown request enters her inbox. After accepting it, her state becomes `shutdown` and her loop returns, ending that thread.
2. Check the shutdown request status and list teammates.
3. Start Bob and tell him to wait for plan approval before editing. When his plan arrives, reject it with “too risky, split it first.” His request enters the lead's context through its inbox.
4. Ask Charlie to submit a short plan before acting, and approve it when it arrives.

**Result: passed.**

![Starting Alice](Pasted-image-20260424145315.png)

![Sending a shutdown request](Pasted-image-20260424145459.png)

![Alice receives the request](Pasted-image-20260424145551.png)

![Alice reaches shutdown](Pasted-image-20260424150030.png)

![Bob sends a plan for approval](Pasted-image-20260424150643.png)

![The lead receives Bob’s plan in its context](Pasted-image-20260424150859.png)

### 10.2 Request and response flow

The dedicated s10 example exercises a fuller protocol than the version in `s_full.py`.

- **Shutdown.** The lead calls `shutdown_request`. The system creates a request ID, marks it pending, and writes it to Alice's inbox. Alice responds with `shutdown_response`. The state table records approval or rejection, and the response goes back to the lead. An approved shutdown exits Alice's thread.
- **Plan approval.** Alice submits a plan. The system creates a request ID, marks it pending, and sends the plan and ID to the lead. The lead calls `plan_approval(request_id, approve, feedback)`. The handler updates the record and routes the decision to the requester recorded in `from`. Alice then proceeds, revises the plan, or stops.
- **Several concurrent plans.** Alice might submit Plan A and Plan B, while Bob submits Plan C. An approval like “yes” is ambiguous unless it is linked to the right request. `request_id` gives each response a precise correlation key.

```json
plan_requests = {
  "aaa11111": {
    "from": "alice",
    "plan": "Plan A",
    "status": "pending"
  },
  "bbb22222": {
    "from": "alice",
    "plan": "Plan B",
    "status": "pending"
  },
  "ccc33333": {
    "from": "bob",
    "plan": "Plan C",
    "status": "pending"
  }
}
```

The analogy with TCP is the use of identifiers to associate messages with acknowledgments. TCP tracks ranges in a byte stream with sequence numbers. The team protocol tracks discrete application requests.

An application-level coordination protocol needs message shape, unique request IDs, a state table, per-agent inboxes, and clear transitions. For example, a plan moves from pending to approved or rejected. A teammate can move from active through shutdown requested to shutdown. The inbox is drained when the receiver starts processing the next round.

### 10.3 Request correlation and enforcement

The requester and responder must agree on `request_id`. The plan protocol combines bookkeeping with prompt instructions. Whether a teammate actually waits also depends on whether the model follows those instructions.

## 11. Autonomous teammates

A teammate first works its current task, then enters idle and polls its inbox and the task board. A new message or an eligible task sets the resume flag. The worker claims a task under a lock, changes back to working, and receives the claim in its context. If no work or message arrives within 60 seconds, the example shuts the worker down.

![Resuming when a message arrives](Pasted-image-20260424154620.png)

![Claiming a task under a lock](Pasted-image-20260424154743.png)

![Choosing between working again and shutdown](Pasted-image-20260424154810.png)

### 11.1 Autonomy tests

1. Create three tasks and start Alice and Bob. In the trace, both looked at task 1, and Alice claimed it first. `_claim_lock` prevents both from owning it.
2. Start a coder and let it pick up work from the board.
3. Add dependencies and confirm that blocked tasks wait.
4. Leave an idle teammate with no messages or tasks for 60 seconds, then list teammates.

![Two teammates inspect the same task](Pasted-image-20260424160830.png)

![Alice claims the task first](Pasted-image-20260424160640.png)

### 11.2 State and data flow

`task_create` writes pending work under `.tasks/`. A running teammate can idle explicitly or reach a stop reason other than `tool_use`. Once idle, it checks the inbox and `scan_unclaimed_tasks()` every five seconds. `claim_task()` acquires a lock and updates the owner and status. The loop injects the auto-claimed task, then resumes working.

### 11.3 Claim criteria

A task is eligible when it is pending, has no owner, and has no remaining blockers. Allow time for the polling interval. Check the task files for owner and status, and `.team/config.json` for working, idle, or shutdown. The example also reinjects identity when resuming with a very short message list, such as after compaction.

## 12. Isolating tasks with Git worktrees

The task board tracks **what** a teammate needs to do. A Git worktree gives it a separate directory that controls **where** it does that work. Linking them by task ID keeps uncommitted changes from different tasks separate and makes review, testing, and cleanup easier.

### 12.1 Isolation tests

1. Create backend-auth and frontend-login tasks and list them.
2. Bind `auth-refactor` to task 1 and `ui-login` to task 2.
3. Run `git status --short --branch` in `auth-refactor`.
4. Keep `ui-login`, list the worktrees, and inspect the event log.
5. Remove `auth-refactor` with `complete_task=true`, then inspect the tasks, worktrees, and events.

![Backend and frontend tasks on the board](Pasted-image-20260424165830.png)

![Worktrees bound to separate tasks](Pasted-image-20260424165928.png)

![Git status inside auth-refactor](Pasted-image-20260424170032.png)

### 12.2 Worktree workflow

`worktree_create(name, task_id)` creates a branch and worktree under `.worktrees/name`, adds it to `.worktrees/index.json`, and binds it to the task. Binding an eligible pending task moves it to in progress. `worktree_run` runs its command in that directory. Keep and removal operations write events to `.worktrees/events.jsonl`. Removal with `complete_task=true` completes the task and clears its worktree binding.

```text
task_create
  -> Write  .tasks/task_1.json

worktree_create(name, task_id=1)
  -> git worktree add
  -> Write  .worktrees/index.json
  -> Update  task_1.json: worktree=name, status=in_progress
  -> Write  events.jsonl

worktree_run(name, command)
  -> cwd=.worktrees/name Run the command

worktree_remove(name, complete_task=True)
  -> git worktree remove
  -> task_1.json status=completed, worktree=""
  -> index.json status=removed
  -> Write  events.jsonl
```

### 12.3 What to verify

Run this test in a Git repository. Uncommitted changes can prevent a normal worktree removal. The meaningful evidence is in `.tasks/`, `.worktrees/index.json`, and `.worktrees/events.jsonl`.

## Notes from the debugging sessions

- Tools, skills, and teammates all offer clear extension points.
- Interrupting the process could previously leave a teammate shown as working in the config. The notes mark that issue as fixed.
- A lead can send an inbox message while the teammate's thread is offline. The message is stored, but it will get no immediate response. Checking the team's status and restarting the teammate can address this case.
- The full example has a simplified team protocol. Use the dedicated s10 example to inspect correlation across multiple request IDs.
- Autonomous teammates currently claim eligible tasks without matching them to the worker's role.
