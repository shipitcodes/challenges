## Make the comparison fair

Yesterday's model evaluated on easy examples may beat today's model evaluated on difficult ones. You cannot tell which change came from the model. Replay both versions on exactly the same labeled messages instead.

Add `compare` to `evaluate`. Keep the nonempty binary `labels` array and integer `threshold` from 0 through 100. Replace `scores` with two required arrays of integer scores from 0 through 100. The deployed version supplies `baseline`, the proposed version supplies `candidate`. Both arrays must match the length and message order of `labels`. Use the same inclusive threshold for both. Validate each array even if the other model scores perfectly.

```json
{
  "op": "compare",
  "labels": [1, 1, 0, 0],
  "baseline": [80, 35, 55, 25],
  "candidate": [80, 50, 55, 20],
  "threshold": 50
}
```

## Follow the changed messages

The second message is spam. Its score moves from 35 to exactly 50, so the candidate catches a message that the baseline missed. The fourth message also changes score but stays below the threshold.

- The baseline has one true positive, one false positive and one false negative. Its F1 is 5000 basis points.
- The candidate has two true positives, one false positive and no false negatives. Its F1 is 8000 basis points.

Compute each F1 separately with the previous stage's rules, including the zero denominator convention. Produce `delta` by subtracting the **reported baseline integer** from the **reported candidate integer**. For example, moving from 6666 to 8000 gives 1334, even if subtracting unrounded ratios would yield a different result.

## Name the winner

Return `"candidate"` for a positive delta, `"baseline"` for a negative delta and `"tie"` for zero. Only F1 decides. Two models can tie while making different predictions.

```text
{"baseline_f1":5000,"candidate_f1":8000,"delta":3000,"winner":"candidate"}
```

Swap the two score lists. The reported F1 values should trade places and the sign should reverse. If the winner stays the same, check for an absolute value or a reused counter.

## Verify your report

Feed the request to `python3 main.py`. Output one compact JSON line in the order shown with a final newline and exit 0. Keep the original error contract for invalid requests, including missing lists and boolean thresholds. Leave stdout empty, include `error` on stderr and exit 1. Keep `confusion` and `metrics` working. Run `shipcode test`, then `shipcode submit`.
