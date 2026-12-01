# Central Limit Theorem, animated

Interactive animations that show why averages of very different random variables all end up normally distributed.

**Live site:** https://furkansamli.github.io/central-limit-theorem/

I built this while working as a student tutor for a Probability and Statistics course, so that students could *see* the central limit theorem instead of only reading the formula. I made it together with Claude.

## The steps

1. **Galton board.** Each peg sends a ball left (−1) or right (+1). The bin where it lands is the sum of its bounces, and the pile of sums forms a bell.
2. **Five random machines.** A fair die, a passenger who shows up with probability 0.9, a spinner, a hotline waiting time `Exp(1)`, and a pendulum photographed at a random moment (U-shaped arcsine distribution). None of them is normal.
3. **Averaging.** Draw *n* values, take their mean, repeat. The histogram of the means stays centred at μ, shrinks like σ/√n and turns into a bell.
4. **Running means.** 400 simulated students repeat an experiment 1,000 times. Every running mean settles at μ (law of large numbers), and a slice through the funnel is normally distributed (central limit theorem).
5. **Any shape.** Exact distributions of the standardized mean Zₙ for all five machines, computed by convolution rather than simulated. A CDF view shows the largest gap to Φ.
6. **The theorem.** An airline overbooking example: 400 tickets, each passenger shows up with p = 0.9. Simulate flights and watch the histogram grow, then compare it with the exact binomial distribution and the normal approximation P(S₄₀₀ ≤ 372) ≈ Φ(2) ≈ 97.7%.

### Extras

7. **Draw your own.** Draw any distribution with the mouse and watch the exact distribution of its mean turn into a bell as *n* grows.
8. **When it fails.** A laser pointer at a random angle hits a wall at a Cauchy-distributed position. Its variance is infinite, so the theorem does not apply: the running mean never settles, and the mean of 1,000 hits is spread exactly as widely as a single hit.

## Using it in class

| Key | Action |
| --- | --- |
| ← → (or a presentation clicker) | previous / next step |
| Space | play / pause |
| R | reset the current step |
| F | fullscreen |
| 1–8 | jump to a step |

There is a dark mode (default) and a light mode for bright projectors. The site also works offline: download `index.html` and open it in a browser.

## How it is built

A single self-contained `index.html`: plain JavaScript and the Canvas API, MathML for the formulas, no build step and no dependencies.
