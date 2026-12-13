# Learn how the ingestion pipeline works

A scheduled import finishes, but the client loses its connection before it gets a reply. Someone runs the job again. **Should we end up with 48 observations or 96? How could we prove what happened?**

That question ties together the CSV format, JavaScript, SQL transactions and the data we might later use to train a model. Work through the lessons in order, or start with the question that interests you.

| Lesson | What you will learn to explain | What you need |
|---|---|---|
| [1 / Read one observation](01-observation.md) | What a number measures, when it was measured and how it reaches SQL | A browser |
| [2 / Change the input](02-experiments.md) | How missing values, repeated timestamps and file edits change the outcome | Node.js 24 for exercises |
| [3 / Reconstruct a retry](03-retries.md) | Why two attempts can produce one version and how to investigate a failure | A browser, with optional SQL lab |
| [4 / Challenge a forecast](04-forecast.md) | How a file can pass validation and still produce a misleading forecast | A calculator or pencil |
| [5 / Extend the core](05-extension.md) | How to turn a new rule into a small, testable function | Node.js 24 for exercises |

Each lesson includes the data needed to reason through the examples on the page. Try making a prediction before opening each answer. You can do the reading without a working lab.

## If this is your first visit

A **repository** holds the source code and its documentation. The **repository root** is the folder containing [package.json](../../package.json). To work locally, download and extract the repository or clone it with Git. Open a terminal in that folder. The examples use Node.js 24 and npm.

```sh
node --version
npm ci
```

`npm ci` installs the dependency versions recorded in the lockfile. It needs package access. Once installed, the Node exercises run locally with the supplied [synthetic data](../../examples/proxmox-cpu/synthetic.csv). The [setup guide](../getting-started.md) covers the optional SQL Server exercise.

## Where machine learning enters the story

A forecast is a claim about a future measurement. To compare two forecasting rules fairly, we need to know which observations each rule could see at prediction time and which values we used to score it. This project gives the input a durable identity. The shipped application stops at ingestion. Lessons 4 and 5 use the stored data to explore what would come next.

## Use the documentation as a map

- [Setup and operations](../getting-started.md) gives the commands and expected output.
- [Decision 0001](../decisions/0001-ingestion.md) records why SQL Server owns the transaction and which costs that choice introduces.
- [Contributing](../../CONTRIBUTING.md) points to rules that matter when changing the implementation.
- Comments next to the code explain local hazards, such as a row count that another SQL statement could reset.

**Start with [the first five minutes of CPU data](01-observation.md).**
