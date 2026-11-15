## How the model knows which tools exist

Your agent already sends the task and shows the answer. Now you tell the model **what it can ask you for**. A model does not see your code: it only knows the tools you declare in the `tools` field of each request. With that list it decides whether to reply with text or to ask, for example, to read a file.

In this stage you do not run any tool yet; you only declare them. You will implement them one by one in the following stages.

## Anatomy of a declaration

Each tool is an object with `"type": "function"` and a `function` object with three fields:

- `name`: the identifier the model will use in `tool_calls` (`read_file`).
- `description`: text for the model. It is part of the "prompt": a good description explains what the tool does and how to use it well (for example, that `old_str` is copied without the line numbers).
- `parameters`: a [JSON object schema](https://json-schema.org/understanding-json-schema/reference/object "properties describes each field; required lists the mandatory ones"). `properties` describes each argument with its [type](https://json-schema.org/understanding-json-schema/reference/type "string, integer, number, boolean, object, array, or null") and `required` lists the mandatory ones. The others are optional.

The model generates the arguments following that schema and sends them as a JSON string in `function.arguments`. The schema guides the model; it is not a guarantee: in the dispatcher stage you will validate whatever arrives.

## This stage's contract

From now on, **every** request includes the `tools` field with exactly this array: three tools, in this order, with these texts. Your body has `model`, `messages`, and `tools`. Do not add `stream`: your agent expects one complete JSON response, not an event stream.

```json
[
  {
    "type": "function",
    "function": {
      "name": "read_file",
      "description": "Read a text file from the workspace. Returns its lines numbered as 'N: text'. Use start_line and end_line (1-based, inclusive) to read only part of it.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "File path relative to the workspace root"
          },
          "start_line": {
            "type": "integer",
            "description": "First line to return (1-based, inclusive)"
          },
          "end_line": {
            "type": "integer",
            "description": "Last line to return (1-based, inclusive)"
          }
        },
        "required": ["path"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "write_file",
      "description": "Create a file or replace its whole content. Parent directories are created as needed.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "File path relative to the workspace root"
          },
          "content": {
            "type": "string",
            "description": "Complete new content of the file"
          }
        },
        "required": ["path", "content"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "patch_file",
      "description": "Replace one exact, unique occurrence of old_str with new_str in a file. Copy old_str from the file without the line-number prefixes.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "File path relative to the workspace root"
          },
          "old_str": {
            "type": "string",
            "description": "Exact text to replace; it must appear exactly once"
          },
          "new_str": {
            "type": "string",
            "description": "Replacement text"
          }
        },
        "required": ["path", "old_str", "new_str"]
      }
    }
  }
]
```

You can copy the array as-is as a constant in your program. Key order inside each object does not matter, but the order of array elements (`tools` and each `required`) and every character of the texts do.

Nothing else changes: the text answer is printed as in the previous stage.

## Example

```sh
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."},"finish_reason":"stop"}]}
JSON
agent "Say done"
model-requests tools
model-requests tools write_file
```

Expected output:

```text
Done.
request 1: read_file, write_file, patch_file
request 1: read_file, write_file, patch_file
  {"function":{"description":"Create a file or replace its whole content. Parent directories are created as needed.","name":"write_file","parameters":{"properties":{"content":{"description":"Complete new content of the file","type":"string"},"path":{"description":"File path relative to the workspace root","type":"string"}},"required":["path","content"],"type":"object"}},"type":"function"}
```

`model-requests tools` prints the names declared in each request; with a name, it also prints that tool's full JSON with keys sorted alphabetically (that is why `function` comes before `type`).

## How to test locally

```sh
sh harness/run.sh <<'EOF'
model-reply <<'JSON'
{"choices":[{"index":0,"message":{"role":"assistant","content":"Done."},"finish_reason":"stop"}]}
JSON
agent "Say done"
model-requests tools read_file
model-requests tools patch_file
EOF
```

Compare each line with the array above and run `shipcode test`. The previous stage's tests must keep passing.

## When a test fails

- `request 1: no tools`: you did not add the field, or you nested it inside another object.
- The names appear in another order: the `tools` array must follow `read_file`, `write_file`, `patch_file`.
- `(no tool named read_file)`: the name is elsewhere or misspelled; it belongs in `function.name`.
- The JSON differs by a word or a period: copy the exact descriptions; one typo is enough to fail.
- `"required":["content","path"]`: the order inside `required` is compared too.

## Acceptance criteria

- Every request declares `read_file`, `write_file`, and `patch_file`, in that order.
- `read_file` has the exact schema: required `path`, optional integer `start_line` and `end_line`.
- `write_file` has the exact schema: required `path` and `content`.
- `patch_file` has the exact schema: required `path`, `old_str`, and `new_str`.
