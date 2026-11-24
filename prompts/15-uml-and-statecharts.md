# 15 UML class diagrams and statecharts

**MVC part:** documentation of all three parts. **Became:** `docs/uml/generate_uml.py`, `docs/uml/class-diagram.md` (Diego), `docs/uml/statecharts.md`.

## Context
The whole code base, `CLAUDE.md`, and the MVC table in `prompts/README.md`.

## Stage 1, plan (no code)
```text
You are a senior software architect. Plan the UML for ClipForge: which class diagrams show
the Model, View, and Controller, and which statecharts show how the system changes state.
Name each diagram, what it shows, and which code it comes from. No diagrams yet.
```

Plan we used:
```text
Class diagrams (generated from the code, so they never go out of date):
  1. Controller and Model (backend/, pipeline/, the trained model)
  2. The data the View works with (Job, Clip, ...)
  3. The React folders
Statecharts (written by hand, checked against the code):
  1. A job on the server: request check, Queued, Running (link download, AI 6 steps or
     manual 3 steps as nested states), Done or Failed
  2. The job page: Loading, Queued, Running, Results, Failed, Not found, and the polling
     loop with its Trouble state
  3. The upload screen: which video and which mode as parallel regions, then Start
```

## Stage 2, implement
```text
Class diagrams: write generate_uml.py that reads the Python code with ast and the React code
with regexes (never runs the app) and writes Mermaid. Add a CI job that fails when the
diagrams are out of date. Statecharts: Mermaid stateDiagram-v2, every state and transition
from the code, with a table that maps states to the API's status and step.
```

## Verify
* `python docs/uml/generate_uml.py --check` says "The UML diagrams are up to date."
* All statecharts render with Mermaid 11 without errors, and GitHub draws them.

## From the real session
> "Yes, let's go" (after the plan for the week: statecharts first, PR #24)
