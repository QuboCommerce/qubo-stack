---
"@qubo/domains": patch
---

A domain now verifies within a few minutes of its DNS changing. The checker kept answers in a cache for up to an hour, so a domain that was just pointed at the server could stay "wrong" long after it was right.
