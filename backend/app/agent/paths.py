"""Paths through the concept graph, for showing a root cause as a chain on screen."""

from __future__ import annotations

from collections import deque

from app.schemas import Concept


def prereq_path(concepts: list[Concept], root: str, symptom: str) -> list[str]:
    """Shortest chain root -> ... -> symptom following prerequisite links (prerequisite first).

    Falls back to [root, symptom] when the graph has no such chain, and [root] when they are equal.
    """
    if root == symptom:
        return [root]
    children: dict[str, list[str]] = {c.id: [] for c in concepts}
    for c in concepts:
        for p in c.prerequisites:
            children.setdefault(p, []).append(c.id)
    previous: dict[str, str | None] = {root: None}
    queue = deque([root])
    while queue:
        node = queue.popleft()
        if node == symptom:
            path = [node]
            while previous[path[-1]] is not None:
                path.append(previous[path[-1]])  # type: ignore[arg-type]
            return path[::-1]
        for child in children.get(node, []):
            if child not in previous:
                previous[child] = node
                queue.append(child)
    return [root, symptom]


def context_of(concepts: list[Concept], root: str, tested: set[str], exclude: list[str], limit: int = 2) -> list[str]:
    """The root's own prerequisites that the student was tested on (shown left of the chain)."""
    by_id = {c.id: c for c in concepts}
    parents = by_id[root].prerequisites if root in by_id else []
    return [p for p in parents if p in tested and p not in exclude][:limit]
