---
"qubo-storefront": patch
---

The storefront no longer runs out of memory in development. One render of a large page could fill
many gigabytes with repeated debug data. That data now travels with the page, and the dev server
has a memory ceiling of 4 GB. Production builds were never affected.
