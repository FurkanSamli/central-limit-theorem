# Central Limit Theorem, animated

Interactive animations that show why averages of very different random variables all end up approximately normally distributed.

**Live site:** https://furkansamli.github.io/central-limit-theorem/

I built this while working as a student tutor for a Probability and Statistics course, so that students could *see* the central limit theorem instead of only reading the formula. I made it together with Claude.

## The steps

1. **Galton board.** Each peg sends a ball left (−1) or right (+1). The bin where it lands is the sum of its bounces, and the pile of sums forms a bell.
2. **Five random machines.** A fair die, a passenger who shows up with probability 0.9, a spinner, a hotline waiting time `Exp(1)`, and a pendulum photographed at a random moment (U-shaped arcsine distribution). None of them is normal.
3. **Averaging.** Draw *n* values, take their mean, repeat. The histogram of the means stays centred at μ, shrinks like σ/√n and turns into a bell.
4. **Running means.** 400 simulated students repeat an experiment 1,000 times. For large n the running means approach μ (law of large numbers), and a slice through the funnel becomes more and more normally distributed (central limit theorem). The highlighted line follows one student.
5. **Any shape.** Exact distributions of the standardized mean Zₙ for all five machines, computed by convolution rather than simulated. A CDF view shows the largest gap to Φ.
6. **Overbooked flight.** The theorem at work in an airline overbooking example: 400 tickets, each passenger shows up with p = 0.9. Simulate flights and watch the histogram grow, then compare it with the exact binomial distribution and the normal approximation P(S₄₀₀ ≤ 372) ≈ Φ(2) ≈ 97.7%.

### Extras

7. **Draw your own.** Draw any distribution with the mouse, discrete (bars) or continuous (a density curve), and pick *n*. Each trial draws *n* values from it and drops their mean into a histogram, like a ball in the Galton board, until the bell appears.
8. **When it fails.** A laser pointer at a random angle hits a wall at a Cauchy-distributed position. Its variance is infinite, so the theorem does not apply: the running mean never settles, and the mean of 1,000 hits is spread exactly as widely as a single hit.

## Using it in class

| Key | Action |
| --- | --- |
| ← → (or a presentation clicker) | previous / next step |
| Space | play / pause |
| R | reset the current step |
| F | fullscreen |
| 1–8 | jump to a step |

There is a dark mode (default) and a light mode for bright projectors.

**Offline:** download [`dist/central-limit-theorem.html`](dist/central-limit-theorem.html) and open it in a browser. It is the whole site in one file.

## How it is built

Plain JavaScript (ES modules) and the Canvas API, MathML for the formulas. No framework, no dependencies, no build step for the site itself.

```
index.html                 page markup and the text panel of every step
css/style.css              layout, colours, controls
js/main.js                 navigation, keyboard, pointer routing, animation loop
js/ui.js                   helpers for buttons and segmented controls
js/core/math.js            normal density and CDF, easing, random numbers, convolution
js/core/theme.js           dark and light palettes
js/core/canvas.js          shared canvas and drawing helpers (text, axes, plots, layout)
js/core/distributions.js   the five example random variables
js/machines.js             the animated machines (die, coin, spinner, clock, pendulum)
js/scenes/*.js             one file per step: galton, five-machines, averaging,
                           running-means, any-shape, theorem, draw-your-own, when-it-fails
tools/build_standalone.py  bundles everything into dist/central-limit-theorem.html
```

Each scene module exports one object with `init`, `update(dt)`, `draw`, `toggle` and `reset`, and `js/main.js` switches between them.

### Run it locally

ES modules need a web server, so opening `index.html` directly from disk does not work:

```
python3 -m http.server
```

Then open http://localhost:8000. After changing the code, rebuild the offline file with `python3 tools/build_standalone.py`.

## License

[MIT](LICENSE)
