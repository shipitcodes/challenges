## Your procedures remember an environment; now rely on it

In the previous stage every compound procedure stored the environment where its
`lambda` was evaluated, and each call frame used it as its parent. Most tests
there defined procedures at the top level, where that environment is simply the
global frame. This stage is about procedures created **inside other calls**:
they keep the frame of the call that created them alive, even after that call
has returned. A procedure together with its captured environment is a
[closure](<https://en.wikipedia.org/wiki/Closure_(computer_programming)> "A function packaged with the environment its free variables come from").

If your stage 7 implementation already used the stored environment as the
parent of each call frame, most of this stage passes immediately. The tests
pin down the behaviors that a shortcut would break.

## The rules, made precise

- **Free variables are resolved lexically.** A name that is not a parameter or
  a local definition is looked up starting from the frame where the procedure
  was **created**, never from the frame of whoever calls it.
- **Frames are shared, not copied.** A closure keeps a reference to its frame.
  If a later `define` or `set!` changes that frame, the closure sees the change.
  Two closures created by the same call share the same frame.
- **Every call creates a fresh frame.** Two calls of the same maker produce
  independent closures.
- **Lookup happens when the body runs.** A free variable that is unbound is
  only an error when the procedure is called and the body reaches it.

```mermaid
---
title: add5 keeps the frame of the call (make-adder 5)
---
flowchart LR
  call["call frame of (add5 10): x = 10"] -->|parent| made["frame of (make-adder 5): n = 5"]
  made -->|parent| global["global frame: make-adder, add5"]
```

```lisp
(define (make-adder n) (lambda (x) (+ x n)))
(define add5 (make-adder 5))
(add5 10)
add5
```

```text
15
#<procedure:add5>
```

`add5` prints with a name because `define` names the anonymous procedure that
`make-adder` returned (stage 7).

### Lexical, not dynamic

```lisp
(define x 'global)
(define (show-x) x)
(let ((x 'local)) (show-x))
(define (call-with-x x) (show-x))
(call-with-x 'param)
```

```text
global
global
```

`show-x` was created in the global frame, so its `x` is the global one no matter
which bindings exist where it is called. An interpreter that looked up `x` in
the caller's frame would print `local` and `param`: that is _dynamic scope_,
which this language does not have.

### Private, mutable state

```lisp
(define (make-counter) (let ((n 0)) (lambda () (set! n (+ n 1)) n)))
(define c1 (make-counter))
(define c2 (make-counter))
(c1)
(c1)
(c2)
```

```text
1
2
1
```

Each call to `make-counter` creates a new `let` frame with its own `n`; `set!`
updates the frame the closure captured. An internal `define` works the same way:
it lives in the call's frame and is invisible from outside, so after
`(define (make-greeter g) (define (greet name) (list g name)) greet)`, the
symbol `greet` is still unbound at the top level.

## How to approach it

- Make sure each call frame's parent is the **procedure's** environment, not
  the environment where the call is evaluated.
- Never copy environments when creating a closure or calling it: store
  references. Copying breaks shared state and later definitions.
- Keep frames mutable: `define` and `set!` write into them after the closure
  exists.
- Nothing here needs a new special form or builtin; the tests reuse stages 4 to 7.

## Try it locally

```sh
printf "(define x 'global)\n(define (show-x) x)\n(let ((x 'local)) (show-x))\n" | python3 main.py
```

It must print `global`.

## When a test fails

- **`(show-x)` printed `local`:** you resolved the free variable in the
  caller's environment.
- **Both counters share one count:** the frame was created once instead of per
  call, or the closure captured the global frame.
- **A counter keeps returning 1:** `set!` updated a copy of the frame.
- **`(get-y)` failed after `(define y 1)`:** the closure copied the environment
  at creation time instead of referencing it.
- **`greet` was visible at the top level:** an internal `define` wrote to the
  global frame.

## Acceptance criteria

- [ ] A returned lambda keeps the variables of its frame.
- [ ] Each call creates an independent closure.
- [ ] Counters keep private state between calls.
- [ ] Resolves free variables lexically, not dynamically.
- [ ] Sees later definitions and changes in the captured frame.
- [ ] Two closures from one call share the same state.
- [ ] Curried procedures capture one argument at a time.
- [ ] Composes procedures, including builtins.
- [ ] Keeps internal definitions private to the call.
- [ ] An inner procedure recurses and reads outer parameters.
- [ ] A lambda created inside let keeps the let frame.
- [ ] Reports an unbound free variable only when called.
