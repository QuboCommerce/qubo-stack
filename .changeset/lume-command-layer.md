---
"@qubo/blocks": minor
"@qubo/studio": minor
"@qubo/api": patch
"qubo-admin": patch
---

Safer page edits. Scripts can now change a page through a fixed set of commands (add, set, reset, move, remove, duplicate, page settings) that either all apply or leave the page as it was, and each batch is kept as a named version in the page history. The Studio uses the same rules when it saves a draft: a block placed where it does not belong, an unknown option, a block the site has no feature for, or a change to a setting reserved for site builders is refused with a message that says which block is concerned. Existing pages keep saving as before.
