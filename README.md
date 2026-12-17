# Module loader: interview problem

A three-stage coding exercise about dependency graphs, scheduling and recursion depth.
Each module is `{ id, ms, deps }`. Tests live at the bottom of the file; set `STAGE` to unlock the next stage.

| Stage | Task |
|---|---|
| 1 | Fix `loadOrder`: a shared dependency is not a cycle, a missing module is named in the error |
| 2 | Implement `schedule(modules, entry, k)`: at most `k` loads at once, longest remaining chain first |
| 3 | Make it survive 50,000-deep chains and 50,000 siblings (no recursion, no quadratic scans) |

## Run

```bash
node starter/loader.js     # stage 1: expect 1 PASS, 2 FAIL
node solution/loader.js    # reference: all PASS
```

Keep `solution/` away from whoever is solving it.
