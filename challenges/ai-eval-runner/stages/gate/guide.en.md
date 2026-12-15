## Turn the report into a decision

A higher F1 can hide more false alarms. Your team wants to protect legitimate messages while still catching spam. A release policy makes those trade-offs explicit. The evaluator reports a decision only. It never deploys a model.

Add `gate` to `evaluate`. Keep all `compare` inputs, alignment checks and score rules. Require three more fields, each a JSON integer between 0 and 10000 inclusive, measured in basis points. They apply to the **candidate**. The classification threshold still uses the original 0 to 100 score scale.

```json
{
  "op": "gate",
  "labels": [1, 1, 0, 0],
  "baseline": [80, 50, 55, 20],
  "candidate": [80, 35, 55, 25],
  "threshold": 50,
  "min_precision": 5100,
  "min_recall": 5200,
  "max_drop": 500
}
```

## Check every rule in order

Use the reported integer metrics from the earlier stages. Evaluate all three rules even after one fails. Include a reason exactly once for each failed rule in this order.

| Reason        | When to include it                                 |
| ------------- | -------------------------------------------------- |
| `"precision"` | Candidate precision falls below `min_precision`.   |
| `"recall"`    | Candidate recall falls below `min_recall`.         |
| `"f1_drop"`   | Baseline F1 minus candidate F1 exceeds `max_drop`. |

Equality passes every rule. A positive F1 change never consumes the drop budget. A tie can still fail a minimum. Set `allow` to the JSON boolean true only when the reasons list is empty.

## Inspect a blocked release

Here the candidate flags two messages and only one is spam. It catches one of the two spam messages. Precision and recall are both 5000, below the requested minimums. F1 drops from 8000 to 5000, a loss of 3000 points against a budget of 500. Return

```text
{"allow":false,"reasons":["precision","recall","f1_drop"]}
```

Change both minimums to 5000 and the budget to 3000. The scores stay the same, but now the result is

```text
{"allow":true,"reasons":[]}
```

## Test the boundary

Pipe each request into `python3 main.py`. Both decisions are successful evaluations. Emit compact JSON in the order shown, a final newline and exit 0, even when `allow` is false. An invalid request, including a missing or out-of-range rule, requires empty stdout, `error` on stderr and exit 1.

Run `shipcode test` and check that all four operations still work, then run `shipcode submit`. Before reusing a report, ask whether the batch represents the mail your users receive. Passing this policy only describes the examples you measured.
