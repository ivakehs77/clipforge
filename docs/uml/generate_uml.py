# Makes docs/uml/class-diagram.md from the code. Never edit that file by hand.
#
# Run from any folder (only needs Python, no packages, and never runs the app's code):
#   python docs/uml/generate_uml.py           write the diagrams
#   python docs/uml/generate_uml.py --check   only check that they are up to date (exit 1 if not)
#
# How it works:
#   Python: the built in `ast` module reads each file. A file with functions becomes a «module» box,
#           and each class becomes a class box. Imports become arrows.
#   React:  small regexes read what each file exports and imports. It is not a full TypeScript parser.
#
# What it cannot see: anything that only exists while the app runs, like the keys of the `jobs` dict
# or calls through a callback (on_progress).

import argparse
import ast
import re
import sys
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "docs" / "uml" / "class-diagram.md"
FRONTEND = "frontend/src"
# Which part of MVC each folder is. Change this if the folders change.
PYTHON_LAYERS = {"backend": "Controller", "pipeline": "Model", "training": "Training"}
HTTP_METHODS = {"get", "post", "put", "patch", "delete"}


def node_id(text):
    return re.sub(r"\W", "_", text)


def clean(text):
    """Remove the characters that mean something else inside a Mermaid class."""
    text = re.sub(r"\s*\|\s*(null|None)\b", "?", text)
    text = re.sub(r"\s*\|\s*", " or ", text).replace("<", " of ")
    text = re.sub(r"\s+", " ", re.sub(r"[{}<>~'\"`()$*;]", " ", text)).strip()
    return text.replace(" ?", "?")


# ---------- Python ----------

class PyClass:
    def __init__(self, tree, module):
        self.name = tree.name
        self.id = node_id(f"{module.name}.{tree.name}")
        self.bases = [ast.unparse(b) for b in tree.bases]
        self.fields, self.methods = {}, []
        self.types = set()  # classes this class has (from annotations and self.x = SomeClass())
        for item in tree.body:
            if isinstance(item, ast.AnnAssign):
                self.add_field(item.target.id, item.annotation)
            elif isinstance(item, ast.Assign):
                for target in item.targets:
                    if isinstance(target, ast.Name):
                        self.add_field(target.id)
            elif isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
                self.methods.append(signature(item))
                self.find_self_fields(item)

    def add_field(self, name, annotation=None):
        if annotation is None:
            self.fields.setdefault(name, "")
        else:
            self.types |= {n.id for n in ast.walk(annotation) if isinstance(n, ast.Name)}
            self.fields[name] = clean(ast.unparse(annotation))

    def find_self_fields(self, method):
        """self.x = ... and self.x: T = ... inside a method are fields too."""
        for n in ast.walk(method):
            if not isinstance(n, (ast.Assign, ast.AnnAssign)):
                continue
            for t in n.targets if isinstance(n, ast.Assign) else [n.target]:
                if isinstance(t, ast.Attribute) and isinstance(t.value, ast.Name) and t.value.id == "self":
                    self.add_field(t.attr, getattr(n, "annotation", None))
                    if isinstance(n.value, ast.Call) and isinstance(n.value.func, ast.Name):
                        self.types.add(n.value.func.id)


class PyModule:
    def __init__(self, path):
        self.path = path.relative_to(ROOT).as_posix()
        self.name = self.path.removesuffix(".py").replace("/", ".").removesuffix(".__init__")
        self.is_package = path.name == "__init__.py"
        self.layer = PYTHON_LAYERS[self.path.split("/")[0]]
        self.id = node_id(self.name)
        self.constants, self.functions, self.classes, self.routes = [], [], [], []
        self.defined = set()
        self.tree = ast.parse(path.read_text(encoding="utf-8"), filename=self.path)
        for item in self.tree.body:
            if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
                self.functions.append(signature(item))
                self.defined.add(item.name)
                self.routes += routes_of(item)
            elif isinstance(item, ast.ClassDef):
                self.classes.append(PyClass(item, self))
                self.defined.add(item.name)
            elif isinstance(item, (ast.Assign, ast.AnnAssign)):
                for t in item.targets if isinstance(item, ast.Assign) else [item.target]:
                    # The training scripts are full of working variables, so only show their CONSTANTS.
                    if isinstance(t, ast.Name) and t.id not in self.defined:
                        self.defined.add(t.id)
                        if self.layer != "Training" or t.id.isupper():
                            self.constants.append(t.id)

    def imports(self):
        """(module name, imported name) for every import, with relative dots resolved."""
        package = self.name if self.is_package else self.name.rpartition(".")[0]
        for n in ast.walk(self.tree):
            if isinstance(n, ast.ImportFrom):
                base = n.module or ""
                if n.level:
                    parts = package.split(".")
                    parts = parts[: len(parts) - (n.level - 1)]
                    base = ".".join(parts + ([n.module] if n.module else []))
                for alias in n.names:
                    yield base, alias.name
            elif isinstance(n, ast.Import):
                for alias in n.names:
                    yield alias.name, None

    def strings(self):
        return {n.value for n in ast.walk(self.tree) if isinstance(n, ast.Constant) and isinstance(n.value, str)}

    def calls(self, name):
        return any(isinstance(n, ast.Call) and ast.unparse(n.func) == name for n in ast.walk(self.tree))


def signature(function):
    a = function.args
    names = [x.arg for x in a.posonlyargs + a.args + a.kwonlyargs if x.arg not in ("self", "cls")]
    names += [x.arg for x in (a.vararg, a.kwarg) if x]
    return f"{function.name}({', '.join(names)})"


def routes_of(function):
    """@app.get("/jobs") gives ["GET /jobs"]. Routes hidden from the API docs are skipped."""
    found = []
    for d in function.decorator_list:
        if not (isinstance(d, ast.Call) and isinstance(d.func, ast.Attribute) and d.func.attr in HTTP_METHODS):
            continue
        hidden = any(k.arg == "include_in_schema" and getattr(k.value, "value", True) is False for k in d.keywords)
        if not hidden and d.args and isinstance(d.args[0], ast.Constant):
            found.append(f"{d.func.attr.upper()} {d.args[0].value}")
    return found


def resolve(modules, name, imported, seen=()):
    """Follow re-exports: `from pipeline import make_clip` really comes from pipeline.manual_clip."""
    if f"{name}.{imported}" in modules:
        return modules[f"{name}.{imported}"]
    module = modules.get(name)
    if module is None or name in seen:
        return None
    if imported and imported not in module.defined:
        for base, other in module.imports():
            if other == imported:
                return resolve(modules, base, other, (*seen, name)) or module
    return module


def python_dependencies(modules):
    """{(from module, to module): {imported names}}"""
    found = {}
    for module in modules.values():
        if module.is_package:
            continue  # an __init__.py only re-exports
        for base, imported in module.imports():
            target = resolve(modules, base, imported)
            if target and target is not module and not target.is_package:
                found.setdefault((module, target), set()).add(imported or target.name)
    return found


# ---------- React (TypeScript) ----------

def strip_comments(text):
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return re.sub(r"(?m)(^|\s)//.*$", r"\1", text)


def braces(text, start):
    """The text inside the { } that opens at or after `start`."""
    depth, begin = 0, text.index("{", start)
    for i in range(begin, len(text)):
        depth += {"{": 1, "}": -1}.get(text[i], 0)
        if depth == 0:
            return text[begin + 1 : i]
    raise ValueError("unbalanced { in a TypeScript file")


class TsFile:
    def __init__(self, path):
        self.path = path.relative_to(ROOT / FRONTEND).as_posix()
        self.folder = self.path.split("/")[0] if "/" in self.path else "app"
        self.text = strip_comments(path.read_text(encoding="utf-8"))
        self.functions = re.findall(r"^export (?:default )?(?:async )?function (\w+)", self.text, re.M)
        self.functions += re.findall(r"^export const (\w+) = (?:async )?\([^)]*\)[^=\n]*=>", self.text, re.M)
        self.interfaces, self.enums, self.classes = {}, {}, {}
        for m in re.finditer(r"^export interface (\w+)", self.text, re.M):
            self.interfaces[m[1]] = fields_of(braces(self.text, m.end()))
        for m in re.finditer(r"^export class (\w+)(?: extends (\w+))?", self.text, re.M):
            self.classes[m[1]] = (m[2], fields_of(braces(self.text, m.end())))
        # export type Mode = 'ai' | 'manual'
        for m in re.finditer(r"^export type (\w+) = ((?:\| )?(?:'[^'\n]*'|[A-Z]\w*)(?: \| (?:'[^'\n]*'|[A-Z]\w*))*)$", self.text, re.M):
            self.enums[m[1]] = re.findall(r"[\w-]+", m[2])

    def imports(self):
        """The path of each of our own files that this file imports."""
        for target in re.findall(r"^import [^'\"]*?from '(\.[^']+)'", self.text, re.M):
            folder = PurePosixPath(self.path).parent
            for part in target.split("/"):
                folder = folder.parent if part == ".." else folder if part == "." else folder / part
            yield str(folder)


def fields_of(body):
    """The `name: type` lines at the top level of an interface or class (method bodies are skipped)."""
    fields, depth = {}, 0
    for line in body.splitlines():
        m = re.match(r"\s*(?:readonly )?(\w+)(\??): (.+?)[;,]?\s*$", line)
        if depth == 0 and m:
            fields[m[1]] = m[3] + (" | null" if m[2] and "null" not in m[3] else "")
        depth += line.count("{") - line.count("}")
    return fields


# ---------- Mermaid ----------

def box(id_, label, stereotype=None, fields=(), methods=()):
    lines = [f'class {id_}["{label}"] {{']
    if stereotype:
        lines.append(f"  <<{stereotype}>>")
    if stereotype == "enumeration":
        return [*lines, *(f"  {f.partition(':')[0]}" for f in fields), *(f"  +{m}" for m in methods), "}"]
    lines += [f"  {'-' if name.startswith('_') else '+'}{name}" for name in [*fields, *methods]]
    return lines + ["}"]


def typed(fields):
    """name: type, or name() for a field that holds a function, like `cancel: () => void`."""
    return [f"{n}()" if "=>" in t else f"{n}: {clean(t)}" if t else n for n, t in fields.items()]


def namespace(name, boxes):
    return [f"namespace {name} {{", *(f"  {line}" for b in boxes for line in b), "}"]


def diagram(*parts):
    lines = ["```mermaid", "classDiagram", "  direction LR"]
    lines += [f"  {line}" for part in parts for line in part]
    return "\n".join(lines + ["```"])


def python_boxes(module):
    boxes = []
    if module.functions or module.constants:
        boxes.append(box(module.id, module.path, "module", module.constants, module.functions))
    for c in module.classes:
        kind = "enumeration" if any("Enum" in b for b in c.bases) else None
        boxes.append(box(c.id, c.name, kind, typed(c.fields), c.methods))
    return boxes


def python_diagram(modules, files):
    """Controller and Model, the React files that call them, and the paths that are left out."""
    arrows, outside, linked = [], {}, set()
    classes = {c.name: c for m in modules.values() for c in m.classes}

    for m in modules.values():
        for c in m.classes:
            if m.functions or m.constants:
                arrows.append(f"{m.id} ..> {c.id} : defines")
            for base in c.bases:
                parent = classes.get(base.rpartition(".")[2])
                if parent is None:
                    outside[base] = box(node_id(base), base, "built in")
                arrows.append(f"{parent.id if parent else node_id(base)} <|-- {c.id}")
            for used in c.types & classes.keys() - {c.name}:
                arrows.append(f"{c.id} --> {classes[used].id}")

    for (a, b), names in python_dependencies(modules).items():
        linked |= {a.name, b.name}
        # A file that only holds classes has no «module» box, so its classes are the ends of the arrow.
        starts = [a.id] if a.functions or a.constants else [c.id for c in a.classes]
        ends = [b.id] if b.functions or b.constants else [c.id for c in b.classes if c.name in names]
        shown = sorted(names)
        label = ", ".join(shown[:3]) + (f" and {len(shown) - 3} more" if len(shown) > 3 else "")
        arrows += [f"{s} ..> {e} : {label}" for s in starts for e in ends]

    # Trained models on disk: a module that names the file and loads or saves it with joblib.
    artifacts = []
    for file in sorted((ROOT / "models").glob("*.pkl"), key=lambda p: p.name):
        for m in modules.values():
            if any(s.split("/")[-1] == file.name for s in m.strings()):
                for call, label in (("joblib.load", "loads"), ("joblib.dump", "saves")):
                    if m.calls(call):
                        arrows.append(f"{m.id} ..> {node_id(file.name)} : {label}")
                        linked.add(m.name)
        if any(f" {node_id(file.name)} :" in a for a in arrows):
            artifacts.append(box(node_id(file.name), f"models/{file.name}", "artifact"))

    # React files that mention the address of a route, like '/jobs'.
    view = {}
    for m in modules.values():
        for prefix in sorted({"/" + r.split(" /")[1].split("/")[0] for r in m.routes}):
            for f in files:
                if f.folder == "api" and re.search(rf"['\"`]{re.escape(prefix)}\b", f.text):
                    view[f.path] = box(node_id(f.path), f"{FRONTEND}/{f.path}", "module", [], [f"{x}()" for x in f.functions])
                    arrows.append(f"{node_id(f.path)} ..> {m.id} : HTTP {prefix}")
                    linked.add(m.name)

    layers = {"View": list(view.values()), "Controller": [], "Model": [], "Training": []}
    left_out = []
    for m in modules.values():
        if m.name in linked or m.classes:
            layers[m.layer] += python_boxes(m)
        elif not m.is_package:
            left_out.append(m.path)
    layers["Model"] += artifacts
    parts = [namespace(name, boxes) for name, boxes in layers.items() if boxes]
    return diagram(*parts, *outside.values(), sorted(set(arrows))), left_out


def data_diagram(files):
    """The interfaces, classes, and fixed lists of values that React uses."""
    boxes, arrows, shapes, enums = {}, [], {}, {}
    for f in files:
        enums |= f.enums
        shapes |= f.interfaces
        for name, fields in f.interfaces.items():
            boxes[name] = box(name, name, "interface", typed(fields))
        for name, (parent, fields) in f.classes.items():
            shapes[name] = fields
            boxes[name] = box(name, name, None, typed(fields))
            if parent:
                boxes.setdefault(parent, box(parent, parent, "built in"))
                arrows.append(f"{parent} <|-- {name}")
    known = shapes.keys() | enums.keys()
    for name, values in enums.items():
        boxes[name] = box(name, name, "enumeration", values)
        arrows += [f"{name} ..> {v} : includes" for v in values if v in known]
    for name, fields in shapes.items():
        for type_ in fields.values():
            for used in set(re.findall(r"\w+", re.sub(r"'[^']*'", "", type_))) & known - {name}:
                many = re.search(rf"\b{used}\[\]", type_)
                arrows.append(f'{name} "1" *-- "*" {used}' if many else f"{name} --> {used}")
    return diagram(*boxes.values(), sorted(set(arrows)))


def view_diagram(files):
    """Each React folder with the functions it exports, and which folders it imports."""
    folders, arrows = {}, set()
    by_path = {f.path: f for f in files}
    for f in files:
        folders.setdefault(f.folder, []).extend(f"{x}()" for x in f.functions)
        for target in f.imports():
            other = by_path.get(target)
            if other and other.folder != f.folder:
                arrows.add(f"pkg_{f.folder} ..> pkg_{other.folder}")
    boxes = [
        box(f"pkg_{folder}", FRONTEND if folder == "app" else f"{FRONTEND}/{folder}", "package", [], names)
        for folder, names in sorted(folders.items())
    ]
    return diagram(*boxes, sorted(arrows))


# ---------- Output ----------

def build():
    modules = {}
    for folder in PYTHON_LAYERS:
        for path in sorted((ROOT / folder).rglob("*.py"), key=lambda p: p.as_posix()):
            m = PyModule(path)
            modules[m.name] = m
    paths = [p for p in (ROOT / FRONTEND).rglob("*.ts*") if not p.name.endswith(".d.ts")]
    files = [TsFile(p) for p in sorted(paths, key=lambda p: p.as_posix())]

    controller_and_model, left_out = python_diagram(modules, files)
    routes = [f"`{r}`" for m in modules.values() for r in m.routes]
    return f"""# ClipForge class diagrams

Made from the code by `python docs/uml/generate_uml.py`. Do not edit this file by hand.

* A `«module»` box is one code file, with its functions as operations. ClipForge is mostly functions in modules instead of classes.
* Arrows: `..>` uses, `-->` has a, `*--` contains, `<|--` is the parent of.
* `+` is public, `-` is private (the name starts with `_`).

## 1. Controller and Model

{controller_and_model}

Routes: {", ".join(routes)}.

Not in the diagram, because nothing else in it uses them: {", ".join(f"`{p}`" for p in left_out) or "none"}.

## 2. Data the View works with

{data_diagram(files)}

## 3. View (React folders)

{view_diagram(files)}
"""


def main():
    parser = argparse.ArgumentParser(description="Make the UML class diagrams from the code.")
    parser.add_argument("--check", action="store_true", help="do not write, fail if the diagrams are out of date")
    args = parser.parse_args()
    text = build()
    if args.check:
        if not OUTPUT.exists() or OUTPUT.read_text(encoding="utf-8") != text:
            sys.exit("The UML diagrams are out of date. Run: python docs/uml/generate_uml.py")
        print("The UML diagrams are up to date.")
        return
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"Wrote {OUTPUT.relative_to(ROOT).as_posix()}")


if __name__ == "__main__":
    main()
