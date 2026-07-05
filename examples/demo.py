"""Hover the math below. In Python docstrings, LaTeX backslashes must be
doubled to avoid Pylance's "unsupported escape sequence" warning; the
extension un-escapes them before rendering, so both Pylance and the renderer
are happy. See the function docstrings for the real examples."""


def summarize(frame, config):
    """Filter, derive net revenue, aggregate per category, rank by revenue.

    Net revenue per order: $r = q \\cdot p \\cdot (1 - d)$.
    Revenue share per category: $s_c = R_c / \\sum_c R_c$.
    """
    return frame


def eigen():
    r"""Raw docstrings need no doubling — write LaTeX directly.

    Characteristic equation: $\det(A - \lambda I) = 0$.
    """
    return None


# Real comments are literal — no doubling needed here: $\nabla \cdot \mathbf{E}$.
DENSITY = 1.0
