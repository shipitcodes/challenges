## Remembering between runs

Every run starts from scratch: the model only knows what is in its request. What the agent learned yesterday (that Ana is the accountant, that the person does not want messages before 8) is lost if nobody writes it down. **Memory** is that place: a durable store, outside the process, that outlives any worker.

Following Claude Code and the memory tool of the Anthropic API, your memory is a **directory of files** in `BUTLER_HOME/memory/`. The article's golden rule: store only what the agent cannot look up again. If something lives in another system (an email, a ticket), store a pointer, not a copy.

Not everything is always loaded. Loading the whole memory on every run would fill the context and cost tokens on every request. The split is this:

| File                                  | Written by | Loaded                             |
| ------------------------------------- | ---------- | ---------------------------------- |
| `memory/instructions.md`              | the person | on every run, in the system prompt |
| `memory/index.md`                     | the agent  | on every run, in the system prompt |
| `memory/notes/…`, `memory/progress/…` | the agent  | on demand, with `memory_read`      |

The index is the key piece: a short list of which notes exist and what they are about, so the model knows what to ask for.

## The contract

### System prompt sections

When you build the system prompt (once per run), add one section per file after the `Current time` line, in this order:

1. `## Instructions` with the content of `memory/instructions.md`.
2. `## Memory index` with the content of `memory/index.md`.

Each section is preceded by a blank line: it is `"\n\n## Instructions\n"` followed by the content. Strip the trailing newlines (`\n`) from the content. If the file does not exist or is empty after stripping them, omit its section.

```text
You are butler, a personal agent that works in the background while the person is away. Nobody reads your final reply: call send_message only when something deserves the person's attention.
Current time: 2026-11-14T09:00:00Z

## Instructions
Answer in Spanish.
Never message me before 08:00.

## Memory index
- notes/ana.md: Ana, accountant
```

### The `memory_read` and `memory_write` tools

Declare both alongside the earlier ones:

```json
{
  "type": "function",
  "function": {
    "name": "memory_read",
    "description": "Read a file from your memory directory.",
    "parameters": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "File path relative to the memory directory, like notes/ana.md"
        }
      },
      "required": ["path"]
    }
  }
}
```

```json
{
  "type": "function",
  "function": {
    "name": "memory_write",
    "description": "Create or replace a file in your memory directory.",
    "parameters": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "File path relative to the memory directory, like notes/ana.md"
        },
        "content": {
          "type": "string",
          "description": "The complete new content of the file"
        }
      },
      "required": ["path", "content"]
    }
  }
}
```

Rules, in this order, after validating the arguments as usual:

1. **Valid path:** not empty, no leading `/`, and no empty, `.`, or `..` components when split on `/` (`notes//a.md` and `notes/../../x` are not valid). Otherwise: `error: invalid memory path: <path>`. For `memory_write`, a path that is already a directory is not valid either.
2. `memory_write` on `instructions.md`: `error: instructions.md is written by the person`. The agent cannot rewrite its own instructions: if a malicious message convinced it to do so, the change would survive every later run.
3. `memory_read` returns the file's content as is, or `error: no such memory file: <path>` if it does not exist or is a directory.
4. `memory_write` creates any missing folders, replaces the whole file, and returns `Memory saved: <path>`.

Unlike messages and follow-ups, **memory is written immediately**, not on commit: the model can read in the same run what it has just written. That is why what was written is kept even if the run fails later.

## Example

```sh
mkdir -p "$BUTLER_HOME/memory/notes"
printf 'Ana Ruiz, accountant.\nPrefers email.\n' > "$BUTLER_HOME/memory/notes/ana.md"
printf 'Email Ana' | butler ingest chat m1
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"memory_read","arguments":"{\"path\":\"notes/ana.md\"}"}},{"id":"c2","type":"function","function":{"name":"memory_read","arguments":"{\"path\":\"notes/bob.md\"}"}}]}}]}
JSON
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."}}]}
JSON
butler work
model-requests messages 2
```

Expected output:

```text
queued e1
run s1 e1: nothing to send
request 2: 5 messages
  {"role":"system"}
  {"role":"user","content":"[e1] chat m1 at 2026-11-14T09:00:00Z\nEmail Ana"}
  {"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"memory_read","arguments":"{\"path\":\"notes/ana.md\"}"}},{"id":"c2","type":"function","function":{"name":"memory_read","arguments":"{\"path\":\"notes/bob.md\"}"}}]}
  {"role":"tool","tool_call_id":"c1","content":"Ana Ruiz, accountant.\nPrefers email.\n"}
  {"role":"tool","tool_call_id":"c2","content":"error: no such memory file: notes/bob.md"}
```

## Implementation hints

- Validate the path as text before joining it with the memory directory: that way no path gets out of `BUTLER_HOME/memory/`.
- Read `instructions.md` and `index.md` when the run starts, not on every request: if the model updates the index, the change shows up in the next run.
- To create folders, use [recursive creation](ref:mkdir "Python: os.makedirs(..., exist_ok=True) · TypeScript: fs.mkdirSync(..., { recursive: true })").

## How to test locally

Save the example as `/tmp/memory.sh` and run `sh harness/run.sh < /tmp/memory.sh`. Also write an `instructions.md` and check its section with `model-requests system 1`. Then run `shipcode test`.

## When a test fails

- `loads-instructions-and-index` shows the sections the wrong way round: instructions first, then the index.
- `loads-instructions-and-index` leaves blank lines at the end of a section: strip the trailing newlines from the content.
- `omits-missing-or-empty-files` shows an empty `## Instructions`: a file that contains only newlines counts as empty.
- `rejects-paths-outside-memory` reads `../policy.json`: validate the path's components before opening anything.
- `next-run-sees-new-memory` shows the new index in request 1: build the prompt when the run starts.
- `memory-writes-are-immediate` does not find the file: memory is written on the spot, not on commit.

## Acceptance criteria

- Loads `instructions.md` and `index.md` into the system prompt.
- Omits the sections of missing or empty files.
- Declares `memory_read` and `memory_write` with their JSON Schema.
- `memory_read` returns the file, or an error if it does not exist.
- `memory_write` creates or replaces files and their folders.
- Refuses absolute paths, empty paths, and paths that leave the memory.
- The agent cannot rewrite `instructions.md`.
- The next run loads the updated index.
- Written memory is kept even if the run fails.
