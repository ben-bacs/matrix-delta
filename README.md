# Matrix Delta

[Open the live diff](https://ben-bacs.github.io/matrix-delta/) · [CI runs](https://github.com/ben-bacs/matrix-delta/actions) · [Report a mismatch](https://github.com/ben-bacs/matrix-delta/issues/new)

A pull request can add a CI job and still lose coverage. Compare two GitHub Actions matrices before pushing, then copy the diff into your review.

The included [before](before.yml) and [after](after.yml) examples grow from four jobs to five. Both Node 20 checks disappear.

| Change | os | node |
| --- | --- | --- |
| + Added | ubuntu-latest | 24 |
| + Added | windows-latest | 24 |
| + Added | macos-latest | 24 |
| − Removed | ubuntu-latest | 20 |
| − Removed | windows-latest | 20 |

## Browser

Paste complete workflow files and select a matrix job by ID, or paste the mappings inside `strategy.matrix`. Choose **Workflow** to try a multi-job example. A missing job is reported explicitly. The app processes both inputs in memory without analytics, remote parsing or browser storage. Select **Show unchanged jobs** to include matches. **Copy PR summary** copies up to 50 visible rows as Markdown. The table displays up to 200 rows.

## CLI

With Node 24 and npm installed, run

```sh
git clone https://github.com/ben-bacs/matrix-delta.git
cd matrix-delta
npm ci
node cli.mjs before.yml after.yml
```

For a CI guard, run `node cli.mjs before.yml after.yml --fail-on-removal`. By default both modes print JSON with added, removed and unchanged arrays. Success returns 0. The guard returns 1 for any removed configuration, including intentional replacements. Invalid input returns 2.

## Set a job budget

In a GitHub Actions Bash step after installing dependencies, append the review to the [job summary](https://docs.github.com/en/actions/reference/workflows-and-actions/variables) and fail if the proposed count exceeds your budget.

```sh
node cli.mjs before.yml after.yml --max-jobs 16 --format markdown >> "$GITHUB_STEP_SUMMARY"
```

`--max-jobs N` accepts a nonnegative integer. Equality passes. Combine with `--fail-on-removal` to check both conditions. A failed guard returns 1 after printing the report. JSON remains the default. Markdown lists removals first and caps details at 50 changes or 32,000 characters. [GitHub limits a matrix to 256 jobs](https://docs.github.com/en/actions/reference/limits). This budget measures job count, not runtime or cost.

## Compare workflow revisions

Use the same job ID in both files. For example, from a repository with a job called `check`, compare your working tree with the last commit in Bash.

```sh
previous=$(mktemp)
git show HEAD:.github/workflows/ci.yml > "$previous"
node /path/to/matrix-delta/cli.mjs "$previous" .github/workflows/ci.yml --job check --fail-on-removal
```

The CLI reads YAML locally. It never runs workflow steps. Expressions elsewhere in the workflow are ignored. Missing jobs, missing matrices and unresolved expressions return 2 with file and job context and no JSON output.

## Dynamic matrices

In the [browser](https://ben-bacs.github.io/matrix-delta/), choose **Dynamic example** to compare two simulated runs. Edit the JSON under **Runtime data**. Swap moves each snapshot with its YAML. The CLI example below uses a smaller after snapshot.

Run the same matrix with two sets of upstream outputs.

```sh
node cli.mjs dynamic.yml dynamic.yml --before-context old.json --after-context new.json
```

The [example](dynamic.yml) reads `${{ fromJSON(needs.plan.outputs.versions) }}`. The [before snapshot](old.json) stores the job output as a JSON string. The [after snapshot](new.json) replaces Node 20 with 24 on both platforms. Combine the flags with `--job` for complete workflows. Supply each side independently. Omitted snapshots are empty.

Use a whole YAML value such as `${{ github.event.client_payload.versions }}` or `${{ fromJSON(inputs.matrix) }}` for a complete matrix, an axis or a rule value. Match key spelling exactly. Supported roots are needs, inputs, vars and github. Dotted identifiers only. No operators, indexing, embedded interpolation, dynamic keys or other functions. Quote expressions inside YAML flow lists.

Only provide the required nonsecret fields. The tool reads no runner contexts automatically and never runs upstream jobs. Values are data and can appear in output. Each context and resolved matrix is limited to 131,072 characters. See [GitHub’s dynamic matrix examples](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/run-job-variations).

## Limitations

This preview uses only supplied data. It compares complete matrix objects, including metadata. Changing a label appears as a removal and an addition. Key order is ignored, duplicate jobs count separately and quoted numbers differ from numbers.

Following [GitHub’s matrix rules](https://docs.github.com/en/actions/using-jobs/using-a-matrix-for-your-jobs), the engine filters partial exclusions before applying ordered includes to surviving original combinations. Extra jobs remain independent.

- Supply YAML 1.2 arrays of strings, booleans or finite numbers. Include-only lists also work. Quote version strings such as "3.10".
- The browser accepts workflows up to 524,288 characters. Unlisted expressions, aliases and nested values are outside scope. Runner availability, job conditions and billing are not evaluated.
- Each input allows 32,768 characters, 32 axes, 256 entries per rule list and 4,096 combinations before filtering. GitHub limits a matrix to 256 jobs.

## Contribute

Run `npm test` for engine fixtures. Run `npm run build` and open `dist/index.html` to preview locally. With Chrome installed, run `node smoke.mjs` for desktop and mobile checks. GitHub Actions runs these checks and deploys passing main builds to Pages.

For a mismatch, include minimal sanitized YAML, expected rows and actual output. Add a regression case in matrix.test.mjs when submitting a fix.

[MIT](LICENSE)


## Verify against GitHub Actions

The [manual workflow](.github/workflows/observe.yml) uses fixed examples with no repository checkout. The [initial run](https://github.com/ben-bacs/matrix-delta/actions/runs/50512437298) produced seven rows across include-only, reintroduced exclusions and overlapping metadata. Offline tests compare complete rows with duplicate counts regardless of scheduling order. These cases cover a subset of GitHub behavior.

To refresh with an authenticated GitHub CLI, run `gh workflow run observe.yml` on main. Find the run ID with `gh run list -w observe.yml`. After it succeeds run `node capture.mjs RUN_ID`, inspect the observed.json diff and run `npm test`. Commit the sanitized rows and source URL together. Investigate any discrepancy before accepting new expectations.
