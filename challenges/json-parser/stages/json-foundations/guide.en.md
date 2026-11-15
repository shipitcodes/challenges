## Before writing code

In this project you will build a program that receives one JSON document on standard input, turns it into your own data structures and writes it back in a **canonical form**: a single, fixed way of writing each value. If the document is invalid, the program explains what went wrong and where. You do not need compiler theory: this lesson gives you the whole map first.

> **This is a reading stage.** You do not need to run `shipcode test` or `shipcode submit`. When you finish, choose **Mark as read and continue**.

## What JSON is

[JSON](https://www.rfc-editor.org/rfc/rfc8259 "RFC 8259: the official specification of the JSON format") is text governed by precise rules. It can represent seven kinds of values:

- `null`, `true` and `false`;
- numbers, such as `42`, `-3.5` or `6.02e23`;
- double-quoted strings, such as `"hello"`;
- arrays, such as `[1, true, null]`;
- objects, such as `{"name":"Ana"}`.

A JSON document contains exactly **one root value**. That is why `null` is valid but `null true` is not: content remains after the first value.

## Text and value are not the same thing

Many different texts represent the same value. These two documents describe the same object:

```json
{ "b": 1, "a": 1.5 }
```

```json
{ "a": 1.5, "b": 1 }
```

Whitespace, key order and the way a number is spelled are freedoms **of whoever writes the input**. Your program accepts all of those variants and always produces the same output:

```text
{"a":1.5,"b":1}
```

That output follows rules you will meet stage by stage: no whitespace, sorted keys, exact decimal numbers and a fixed escaping for strings. You write them yourself, starting from the tree your parser builds. That way the tests can compare exact text without depending on any language's serializer, and a test never judges you on a detail the guide does not explain.

## What parsing means

Parsing is not searching for words. It means reading from a position, recognizing one complete structure and stopping exactly at the next character. Picture a finger—the **cursor**—that starts at the beginning of the text:

1. skip the permitted whitespace;
2. look at the current character to decide which kind of value starts;
3. consume every character of that value;
4. skip trailing whitespace;
5. check that the document has ended.

Your central function answers one question: “what value starts here?”. If it sees `n`, it tries to read `null`; if it sees `"`, it reads a string; if it sees `[`, it reads an array. Arrays and objects ask that same question for their elements; that is where recursion comes from.

```mermaid
---
title: From input text to canonical output
---
flowchart LR
  stdin["stdin: UTF-8 bytes"] --> text["Text: a list of characters"]
  text --> parser["Parser with a cursor"]
  parser --> tree["Your values: the tree"]
  tree --> printer["Canonical printer"]
  printer --> stdout["stdout"]
  parser -- "invalid document" --> stderr["stderr: error: ..."]
```

## The pieces you will build

The course splits the work into six increments. Each stage keeps everything that already works:

1. **Literal values**: the cursor, permitted whitespace and `null`, `true`, `false`.
2. **Numbers**: JSON's grammar and an exact decimal representation.
3. **Strings**: escapes, `\uXXXX` and Unicode surrogate pairs.
4. **Arrays**: the first recursive structure.
5. **Objects**: keys, values, repeated keys and the complete document.
6. **Errors and limits**: line and column in every error, and protection against hostile input.

By the time you reach objects, your parser already knows how to read every value that can appear inside them.

## The project contract

Your program reads **one complete JSON document from standard input (stdin)**, encoded as UTF-8.

- If it is valid, it writes its canonical form to **stdout**, followed by a newline, and exits with code **0**.
- If it is invalid, it writes nothing to stdout, writes **one line** starting with `error:` to **stderr**, and exits with code **1**.

Each stage defines the exact message of its errors, for example `error: invalid literal`. In the last stage you add the line and column: `error: line 1, column 4: invalid literal`. Messages are in English so that the contract is identical in every language of the course.

If these names are new:

- **stdin** is the text the program receives;
- **stdout** is the normal output, reserved for the result;
- **stderr** is the diagnostic output, reserved for errors;
- the **exit code** is 0 when everything went well and 1 when the document is invalid.

## What you may and may not use

Do not use any JSON library, neither to read nor to write: not `JSON.parse`/`JSON.stringify`, not Python's `json` module, not Go's `encoding/json`, and no equivalent dependency in Java. The parser **and** the canonical printer are the project. The printer is short, and you will build it little by little.

You may use everything else in the standard library: strings, lists, maps or dictionaries, sorting, string builders, UTF-8 encoding, and converting digits you already validated into an integer.

## A workflow that keeps you moving

For each stage, follow a small loop:

1. read the goal and write two or three examples by hand;
2. implement the simplest valid case;
3. try one valid and one invalid input manually;
4. check the acceptance criteria;
5. run `shipcode test`: it runs the current stage's tests and also those of the stages you already completed;
6. fix one failure at a time, and record your progress with `shipcode submit` when everything passes.

Tests describe observable behavior, not the internal shape of your code. Choose names, types and files that make sense in your language.

## Before continuing

Make sure you can explain in your own words:

- why a cursor is needed;
- the difference between the input text and the value it represents;
- why `null true` must fail;
- why the canonical output is the same for `{"b":1,"a":1.5}` and `{ "a": 1.50, "b": 1e0 }`;
- what goes to stdout and what goes to stderr.

You do not need to memorize anything. Come back to this page whenever a later stage uses these ideas.
