## Container PID 1 Init Process

The first process running inside a PID namespace becomes the container's **PID 1**. It bears critical system responsibilities: setting the hostname, isolating mount propagation, and reaping zombie child processes.

### Mental Model: PID 1 Startup Sequence

To cleanly boot the container environment:

1. `"sethostname:<hostname>"`: Sets container network identity.
2. `"mount-propagation:private"`: Prevents internal mount changes from leaking to the host.
3. `"reap-children"`: Registers the process as a subreaper to adopt and harvest orphaned children.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "init-plan"` and container `hostname`. Emit the ordered lifecycle `steps`.

#### Input Format

```json
{
  "op": "init-plan",
  "hostname": "box"
}
```

#### Output Format

```json
{
  "steps": ["sethostname:box", "mount-propagation:private", "reap-children"]
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Check `op === "init-plan"` and non-empty string `hostname`.
2. **Assemble steps**:
   - `"sethostname:" + hostname`
   - `"mount-propagation:private"`
   - `"reap-children"`
3. **Emit output**: Print JSON object to stdout.

### Acceptance Criteria

- ✅ Emits the 3 init steps in exact order.
- ✅ Injects specified hostname correctly.
