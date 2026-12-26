## Accept a task

Open `main.py` for Python or `src/index.ts` for TypeScript. Make your program accept **exactly one nonempty argument**. Preserve the text as given, including spaces and accents.

For now, validation is enough. A valid task can exit with status `0` and no output. You’ll send it to the model in the next stage.

## Reject incorrect input

If the task is missing, empty (`""`) or split across multiple arguments, write a line containing `usage` to stderr, leave stdout empty and exit with status `2`. Do not contact the model in these cases.

## Check your work

From the project root, choose the command for your language. The quotes keep the task together as one argument.

```sh
# TypeScript
bun src/index.ts "Review the file"
# Python
python3 main.py "Review the file"
```

Repeat without quotes and check `echo $?`. You should see `2`. Run `shipcode test` to verify the stage and `shipcode submit` to advance.

**About `agent`:** tests create that command inside a temporary directory. Outside the tests it could run another program on your machine. Use the commands above to try your code directly.

> [!TIP] Hint for counting arguments
>
> Python’s `sys.argv` includes the program name. Bun’s `process.argv` includes the executable and the file path. Count only the arguments that follow.
