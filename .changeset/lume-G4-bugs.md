---
"@qubo/blocks": minor
"@qubo/stylekit": patch
"qubo-admin": patch
---

Six fixes from building real pages with the blocks.

- Documents built by a script keep the blocks placed inside list items, such as the body of a tab. A block that does not belong there is refused with a clear error instead of disappearing.
- Every text that uses a step of the type scale also takes the line height of that step, in all blocks.
- A section has a new option, Keep content off the screen edge. With full width it holds text clear of the edge of a phone while the background still reaches it. It is off by default.
- With a header that lies over the page, the top margin of the first section shows the page background instead of the colour behind it.
- The gallery spotlight enlarges small pictures to fill its frame.
- A heading with fixed line breaks can be edited on the page. The breaks step aside while you type and return if the words are the same.
