---
"@qubo/stylekit": minor
"@qubo/blocks": minor
"@qubo/studio": minor
"qubo-admin": minor
"qubo-storefront": patch
---

Six screen widths instead of three. Layout settings such as columns, gaps, text size, alignment, section width and spacing can now have their own value from 640, 768, 1024, 1280 and 1536 pixels, and a width without its own value uses the one below it. In the Studio the preview has a size for each of these widths and always shows the page at exactly that width. A setting that can change per width shows the widths under it, marks the ones with their own value and has a button to reset the current one. Existing pages are converted when they are opened and look the same.
