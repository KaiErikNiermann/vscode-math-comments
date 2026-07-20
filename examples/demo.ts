// Hover any of the math snippets below to see them rendered.

// Inline: the quadratic formula $x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$ solves $ax^2+bx+c=0$.
export const quadratic = true;

// Display, single line: $$\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}$$
export const basel = true;

/**
 * Mass–energy equivalence as multi-line display math in a JSDoc block:
 * \[
 *   E = \sqrt{(mc^2)^2 + (pc)^2}
 * \]
 */
export function energy(): void {}

// Multi-line display across consecutive line comments:
// \[
//   \nabla \times \mathbf{B} = \mu_0 \mathbf{J} + \mu_0 \varepsilon_0 \frac{\partial \mathbf{E}}{\partial t}
// \]
export const maxwell = true;

// Edge case — these stray delimiters must NOT pair with each other:
// here is a lonely $$ delimiter
export function far() {}
// and seven lines later, another lonely $$ delimiter
export function apart() {}

// Currency, not math: it costs $5 today and $10 tomorrow (reads as prose, so no render).
export const price = 15;

// Math in a string literal below is code, not a comment — nothing renders there:
export const notAComment = "$x^2$";

// Template interpolation is not math either: `${price}` and `${notAComment}`.
