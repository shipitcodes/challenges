## A high accuracy score can hide a useless filter

Imagine 100 messages, only one of them spam. A filter that calls everything legitimate gets 99 right but catches no spam. You need to know both how many flagged messages really were spam and how much spam escaped.

Add `metrics` to `evaluate`. Reuse the confusion counts and all validation from the previous stage. The input keeps the same aligned arrays and inclusive threshold.

```json
{
  "op": "metrics",
  "labels": [1, 1, 0, 0, 0],
  "scores": [80, 70, 60, 10, 40],
  "threshold": 50
}
```

## Choose the denominator

Each fraction answers a different question. Here `N` is the total number of messages.

| Key         | Question                                  | Fraction                  |
| ----------- | ----------------------------------------- | ------------------------- |
| `accuracy`  | How many predictions were right?          | `(tp + tn) / N`           |
| `precision` | Of flagged messages, how many were spam?  | `tp / (tp + fp)`          |
| `recall`    | Of all spam, how much was flagged?        | `tp / (tp + fn)`          |
| `f1`        | How well do precision and recall balance? | `2*tp / (2*tp + fp + fn)` |

F1 is the harmonic mean of precision and recall. A high value requires both to be high. True negatives never enter its formula. For this evaluator a zero denominator gives **0** for that metric, even if every message was legitimate and classified correctly.

## Report basis points

One basis point is 0.01 percentage points. Multiply each numerator by 10,000 before dividing by its denominator, then round down to an integer. A perfect score is 10000. Use the counts directly for F1. Mixing already truncated precision and recall can cost a point.

Here the filter flags three messages. Two are spam, one is legitimate and both unflagged messages are legitimate. Accuracy is four fifths, precision is two thirds, recall is perfect and F1 is four fifths. The exact result in key order is

```text
{"accuracy":8000,"precision":6666,"recall":10000,"f1":8000}
```

Try raising the threshold above 80. If all four metrics become zero, check what happens to the legitimate mail.

## Check locally

Pipe the example into `python3 main.py`. Write compact JSON plus one newline and exit 0. Invalid requests still require empty stdout, `error` on stderr and exit 1. Run `shipcode test` for this stage and the earlier operation, then `shipcode submit`.
