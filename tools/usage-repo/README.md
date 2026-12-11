# BackTrack usage

A private home for BackTrack's usage log. The app sends new events here (Setup ▸ Save ▸ Usage log ▸ Upload) as
`logs/<device id>/<run>-<first event>.json`, one new file per upload; nothing is ever rewritten.

Every Monday the **Weekly summary** action writes `summary/README.md` (in words, per device) and
`summary/events.jsonl` (every event from every device, one JSON object per line, repeats removed) for any later
pipeline. Run it any time from Actions ▸ Weekly summary ▸ Run workflow.

Copied from `tools/usage-repo/` in harmonicsystems/backtrack.
