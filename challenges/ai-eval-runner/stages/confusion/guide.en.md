## When a spam filter makes a mistake

A user is waiting for a receipt. Your model scores it 70 out of 100 for spam. The filter hides it. The user says it was legitimate. The model raised a false alarm. Another user receives spam in the inbox. That is a missed detection. Counting just the number of errors hides this difference.

In this project you evaluate saved predictions. The scores are already in the input, so you can reproduce the report offline without a trained model or API key. Use Python 3.8+ and its standard library. Implement the counting and metrics yourself.

## Read one batch

Open the starter README and run this command from the directory containing `shipcode.yml`. There is no build step.

```sh
echo '{"op":"confusion","labels":[1,0,0,1],"scores":[90,70,5,10],"threshold":50}' | python3 main.py
```

The starter handles the JSON envelope and initially exits 1 with an unfinished operation. Implement the `confusion` branch of `evaluate` in `main.py`. Each invocation reads one UTF-8 JSON object on stdin until EOF. Require the following fields.

- `op` selects the operation.
- `labels` is a nonempty array of integers. A human assigned each message 1 for spam or 0 for legitimate mail.
- `scores` contains exactly one integer from 0 through 100 per label, in the same order.
- `threshold` is an integer from 0 through 100. Predict spam for scores **greater than or equal to** this value.

All integers in this project must be JSON integers. Reject booleans, strings and decimal forms such as `50.0`. Python treats booleans as a subtype of integers, so check the actual type. Ignore extra fields. Inputs use at most 1,000 messages per batch.

## Trace each pair

Read the arrays by index. Sorting either one breaks the connection between a score and its message. Validate lengths before pairing because Python's `zip` stops at the shorter list.

| Label      | Prediction | Counter             | Example score |
| ---------- | ---------- | ------------------- | ------------- |
| Spam       | Spam       | `tp` true positive  | 90            |
| Legitimate | Spam       | `fp` false positive | 70            |
| Legitimate | Legitimate | `tn` true negative  | 5             |
| Spam       | Legitimate | `fn` false negative | 10            |

Return the four integer counts in the order below. Include zero counts.

```text
{"tp":1,"fp":1,"tn":1,"fn":1}
```

The counts must sum to the number of messages. Try raising the threshold to 71. Which counter loses the receipt with score 70, and which one gains it?

## Verify the contract

For every stage, write one compact JSON object to stdout with keys in the order shown, no optional spaces and one final newline. Exit 0. The runner compares exact bytes and allows two seconds per case. Keep diagnostics off stdout.

For malformed JSON, a non-object, an unknown operation, missing fields or invalid values, leave stdout empty, write a message containing lowercase `error` to stderr and exit 1. The starter does this when you raise `ValueError`.

Run `shipcode test`, then `shipcode submit` when the checks pass. Keep earlier operations working as you add the next ones.
