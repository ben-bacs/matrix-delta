# Matrix Delta CI

**Which GitHub Actions jobs did this pull request remove?** Compare two workflow files or matrix snippets in the browser, on the command line or in CI.

[Try the live demo](https://ben-bacs.github.io/matrix-delta/#demo=upgrade) · [GitHub Marketplace](https://github.com/marketplace/actions/matrix-delta-ci) · [Download offline](https://github.com/ben-bacs/matrix-delta/releases/latest) · [Report a mismatch](https://github.com/ben-bacs/matrix-delta/issues/new)

The example grows from four jobs to five, yet loses both Node 20 checks. [Add 20 back to the After list](https://ben-bacs.github.io/matrix-delta/#demo=upgrade) and watch both removals disappear.

[![Matrix Delta shows three new Node 24 jobs and two removed Node 20 jobs](https://raw.githubusercontent.com/ben-bacs/matrix-delta/v1.8.0/preview.png)](https://ben-bacs.github.io/matrix-delta/#demo=upgrade)

## Field guides

- [Two jobs passed. Which Node version stopped running?](https://ben-bacs.github.io/matrix-delta/matrix-diff.html) Follow an equal-count replacement in the browser.
- [Protect a Node.js test matrix in pull requests](https://ben-bacs.github.io/matrix-delta/node-coverage.html) Reproduce a missing version with a temporary file. See [the real PR check](https://github.com/ben-bacs/matrix-delta/actions/runs/50602626250) and [workflow source](https://github.com/ben-bacs/matrix-delta/blob/v1.8.0/.github/workflows/compatibility.yml).

## Try a scenario

| Question                                                | Open the interactive example                                                             |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Can a job disappear while the count stays the same?     | [Compare two jobs in a workflow](https://ben-bacs.github.io/matrix-delta/#demo=workflow) |
| Why did identical YAML run more jobs?                   | [Edit upstream JSON snapshots](https://ben-bacs.github.io/matrix-delta/#demo=dynamic)    |
| Does the proposed matrix still cover Ubuntu on Node 20? | [Find a missing requirement](https://ben-bacs.github.io/matrix-delta/#demo=coverage)     |

**Copy demo link** shares the built-in example only. Your edits stay in the tab.

## First run on GitHub

1. Save [the sample workflow](https://ben-bacs.github.io/matrix-delta/try-matrix-delta.yml) as `.github/workflows/try-matrix-delta.yml` on your default branch.
2. In **Actions**, choose **Try Matrix Delta** and click **Run workflow**.
3. Open the run summary. Expect three additions, two removals and two unchanged jobs.

The sample creates its own inputs without checking out your code. [Set up a PR check](#github-action) to compare real revisions, or [run the CLI](#cli) locally.

## Protect required configurations

Retiring Node 20? Keep the two Node 24 combinations you still support in [required.yml](https://github.com/ben-bacs/matrix-delta/blob/v1.8.0/required.yml).

```yaml
- os: ubuntu-latest
  node: 24
- os: windows-latest
  node: 24
```

Run `node cli.mjs before.yml after.yml --require required.yml`. The example passes despite losing two Node 20 jobs. Reverse the files and it reports both missing configurations and exits 1. Invalid requirements exit 2. Try **Required coverage → Try coverage example** in the browser for an editable example with one missing rule.

For the workflow below, commit the file to your base branch first, then add `require: baseline/required.yml` under the Action’s `with`. Reading from the baseline keeps proposed policy edits out of the comparison. Use `fail-on-removal: true` as well if every existing configuration must remain.

Each rule matches a single proposed job after expansion. Extra fields are allowed, types must match and object values must match in full. One job can satisfy multiple rules. Supply 1–256 nonempty mappings in static YAML up to 32,768 characters. The Action emits a `missing` count when enabled. JSON adds `coverage.required` and `coverage.missing`. Markdown shows the first 20 missing rules.

## GitHub Action

Add this as `.github/workflows/matrix-review.yml`. Replace `ci.yml` and `test` with an existing workflow and matrix job ID. The read-only check compares the PR base with GitHub’s proposed merge and posts a summary on the run. It needs no npm install or comment permissions.

```yaml
name: Review matrix
on: pull_request
permissions:
  contents: read
jobs:
  compare:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7.0.1
        with:
          path: proposed
          persist-credentials: false
      - uses: actions/checkout@v7.0.1
        with:
          ref: ${{ github.event.pull_request.base.sha }}
          path: baseline
          persist-credentials: false
      - uses: ben-bacs/matrix-delta@v1.8.0
        id: delta
        with:
          before: baseline/.github/workflows/ci.yml
          after: proposed/.github/workflows/ci.yml
          job: test
          max-jobs: 16
          fail-on-removal: false
```

Only `before` and `after` are required. Omit `job` for snippets. Use `before-context` and `after-context` for JSON snapshot paths. Keep contexts free of secrets because changed rows appear in the run summary. For production, pin actions to reviewed commit SHAs.

Read counts with `${{ steps.delta.outputs.removed }}`. The five count outputs are `before`, `after`, `added`, `removed` and `unchanged`. A budget breach or guarded removal fails the step after writing counts and summary. Missing files or jobs fail the check. Use this for workflows present in both revisions.

## Run a job for each addition

In the example above, add `emit-added-matrix: true` under the Action’s `with`. Add these job outputs under `compare`, alongside `runs-on`.

```yaml
outputs:
  count: ${{ steps.delta.outputs.added }}
  plan: ${{ steps.delta.outputs.added-matrix }}
```

Then add this job under `jobs`. For a matrix with a `node` key, it prints each newly added version. Replace the print step with your own smoke check. Keep your existing test suite for code changes that leave the matrix unchanged.

```yaml
preview:
  needs: compare
  if: needs.compare.outputs.count != '0'
  runs-on: ubuntu-latest
  strategy:
    matrix: ${{ fromJSON(needs.compare.outputs.plan) }}
  steps:
    - env:
        VERSION: ${{ matrix.node }}
      run: printf 'New Node configuration %s\\n' "$VERSION"
```

The [complete tested workflow](https://github.com/ben-bacs/matrix-delta/blob/v1.8.0/.github/workflows/release-smoke.yml) uses two JSON snapshots. An empty diff emits `{"include":[]}` when enabled. Keep the count check to skip it. Above 256 additions or 64 KiB of compact JSON the opt-in step fails instead of truncating. Treat PR values as untrusted. Keep runners fixed, pass values through quoted environment variables and never feed secrets into this output.

## Paired settings

GitHub supports [object-valued axes](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstrategymatrix). These settings produce four jobs. Changing the environment of Node 24 replaces two configurations.

```yaml
os: [ubuntu-latest, windows-latest]
node:
  - version: 22
  - version: 24
    env: production
```

Matrix Delta compares the complete object, ignoring property order and preserving types. Include and exclude rules match an object by all its fields. Partial matches inside objects are unsupported.

## Browser

Paste complete workflow files and select a matrix job by ID, or paste the mappings inside `strategy.matrix`. Choose **Multiple jobs** to try a multi-job example. A missing job is reported explicitly. The app processes both inputs in memory without analytics, remote parsing or browser storage. Select **Show unchanged jobs** to include matches. **Copy PR summary** copies up to 50 visible rows as Markdown. Search by platform, key, value or change type. The table displays up to 200 rows. **Copy added YAML** copies every addition as a matrix mapping, regardless of search. It is disabled for zero additions, expression-like strings and oversized plans, including YAML over 32,768 characters. **Export all JSON** downloads the complete comparison, including unchanged jobs and rows hidden by the filter. Share exports only after reviewing their contents.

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

In the [browser](https://ben-bacs.github.io/matrix-delta/), choose **Dynamic inputs** to compare two simulated runs. Edit the JSON under **Runtime data**. Swap moves each snapshot with its YAML. The CLI example below uses a smaller after snapshot.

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

- Supply YAML 1.2 arrays of strings, booleans, finite numbers or nonempty flat objects containing those scalar types. Include-only lists also work. Quote version strings such as "3.10".
- The browser accepts workflows up to 524,288 characters. Unlisted expressions, aliases, deeper objects and nested lists are outside scope. Runner availability, job conditions and billing are not evaluated.
- Each input allows 32,768 characters, 32 axes, 256 entries per rule list and 4,096 combinations before filtering. GitHub limits a matrix to 256 jobs.

## Build the offline package

Run `npm ci` and `npm run portable` in a fresh checkout. Zip the contents of `portable/` for the standalone browser and CLI. Run `npm run bundle` after changing Action dependencies or shared code and commit the regenerated `action/index.cjs`. CI checks for drift.

## Contribute

Run `npm test` for engine fixtures. Run `npm run build` and open `dist/index.html` to preview locally. With Chrome installed, run `node smoke.mjs` for desktop and mobile checks. GitHub Actions runs these checks and deploys passing main builds to Pages.

For a mismatch, include minimal sanitized YAML, expected rows and actual output. Add a regression case in matrix.test.mjs when submitting a fix.

[MIT](LICENSE)

## Verify against GitHub Actions

The [manual workflow](.github/workflows/observe.yml) uses fixed examples with no repository checkout. The [initial run](https://github.com/ben-bacs/matrix-delta/actions/runs/50512437298) produced seven rows across include-only, reintroduced exclusions and overlapping metadata. Offline tests compare complete rows with duplicate counts regardless of scheduling order. These cases cover a subset of GitHub behavior.

To refresh with an authenticated GitHub CLI, run `gh workflow run observe.yml` on main. Find the run ID with `gh run list -w observe.yml`. After it succeeds run `node capture.mjs RUN_ID`, inspect the observed.json diff and run `npm test`. Commit the sanitized rows and source URL together. Investigate any discrepancy before accepting new expectations.
