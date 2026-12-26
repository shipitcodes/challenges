## Describe a tool

To request an action, the model needs its name and the data it accepts. Add a `tools` array next to `model` and `messages` in every request. Keep printing text answers. You won’t execute any tools yet.

Look at `read_file`. Its `description` explains when to use it. In the [JSON schema](https://json-schema.org/understanding-json-schema/reference/object "How to describe object properties"), `properties` defines the parameters and `required` identifies mandatory ones. The model can request a whole file with just a `path`.

## Declare all three tools

Declare `read_file`, `write_file` and `patch_file` in that order. Open the block below for the exact definitions. You can copy the array. Preserve the descriptions and array order. Object keys may appear in any order. Keep the response in JSON format with `stream` disabled.

> [!TIP] View all three schemas
>
> ```json
> [
>   {
>     "type": "function",
>     "function": {
>       "name": "read_file",
>       "description": "Read a text file from the workspace. Returns its lines numbered as 'N: text'. Use start_line and end_line (1-based, inclusive) to read only part of it.",
>       "parameters": {
>         "type": "object",
>         "properties": {
>           "path": {
>             "type": "string",
>             "description": "File path relative to the workspace root"
>           },
>           "start_line": {
>             "type": "integer",
>             "description": "First line to return (1-based, inclusive)"
>           },
>           "end_line": {
>             "type": "integer",
>             "description": "Last line to return (1-based, inclusive)"
>           }
>         },
>         "required": ["path"]
>       }
>     }
>   },
>   {
>     "type": "function",
>     "function": {
>       "name": "write_file",
>       "description": "Create a file or replace its whole content. Parent directories are created as needed.",
>       "parameters": {
>         "type": "object",
>         "properties": {
>           "path": {
>             "type": "string",
>             "description": "File path relative to the workspace root"
>           },
>           "content": {
>             "type": "string",
>             "description": "Complete new content of the file"
>           }
>         },
>         "required": ["path", "content"]
>       }
>     }
>   },
>   {
>     "type": "function",
>     "function": {
>       "name": "patch_file",
>       "description": "Replace one exact, unique occurrence of old_str with new_str in a file. Copy old_str from the file without the line-number prefixes.",
>       "parameters": {
>         "type": "object",
>         "properties": {
>           "path": {
>             "type": "string",
>             "description": "File path relative to the workspace root"
>           },
>           "old_str": {
>             "type": "string",
>             "description": "Exact text to replace; it must appear exactly once"
>           },
>           "new_str": {
>             "type": "string",
>             "description": "Replacement text"
>           }
>         },
>         "required": ["path", "old_str", "new_str"]
>       }
>     }
>   }
> ]
> ```

## Check the declaration

Use `model-requests tools` in your local scenario. Expect `request 1: read_file, write_file, patch_file`.

> [!TIP] How to isolate a schema mismatch
>
> Use `model-requests tools read_file` to inspect just that declaration. Check that line numbers have type `integer` and that `required` contains only `path`.
