# UML diagrams

| File | What it has |
|---|---|
| `class-diagram.md` | The class diagrams, made from the code by `python docs/uml/generate_uml.py` (never edit it by hand) |
| `statecharts.md` | The statecharts, written by hand |
| `images/` | A PNG picture of every diagram, for viewers that cannot show Mermaid |

The diagrams are written in Mermaid. GitHub shows them as pictures. In VS Code, install the extension "Markdown Preview Mermaid Support" and press Cmd + Shift + V (Ctrl + Shift + V on Windows) to see them.

## Pictures

| Picture | Diagram |
|---|---|
| [class-1-controller-and-model.png](images/class-1-controller-and-model.png) | Class diagram 1: Controller and Model |
| [class-2-view-data.png](images/class-2-view-data.png) | Class diagram 2: data the View works with |
| [class-3-view-folders.png](images/class-3-view-folders.png) | Class diagram 3: View (React folders) |
| [statechart-1-job-on-server.png](images/statechart-1-job-on-server.png) | Statechart 1: a job on the server |
| [statechart-2-job-page.png](images/statechart-2-job-page.png) | Statechart 2: the job page |
| [statechart-3-upload-screen.png](images/statechart-3-upload-screen.png) | Statechart 3: the upload screen |
| [structure-mvc.png](images/structure-mvc.png) | Structure: Model, View, Controller (from `docs/structure-and-algorithm.md`) |
| [structure-job-flow.png](images/structure-job-flow.png) | Structure: how a job moves through the system (from `docs/structure-and-algorithm.md`) |

The pictures are made from the Mermaid code in the `.md` files. If a diagram changes, make its picture again so they match.
