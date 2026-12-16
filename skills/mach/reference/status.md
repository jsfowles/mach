# Status

Use `node "$M" list` to find the board and `node "$M" summary "$D"` to read the options, rounds, decisions and feedback. For named options append `--only 01,03` to the summary. For an open request run `node "$M" serve "$D"` only if needed. Give the board URL, not a raw preview. Use `node "$M" doctor` for setup problems.

For local usage, give the board link ending in `#behind`. The summary omits private run details. If asked for numbers, read only relevant run fields from local board.json and match the rounds by run index. Count each batch once. Separate generation from checks, fresh input from cached input, skills from agents. Omit unknown numbers and price estimates. See [Run details](BOARD.md#run-details). Do not write reports or alter the board for a status request.
