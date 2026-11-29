---
"@qubo/api": minor
"@qubo/blocks": minor
"@qubo/storage": minor
"@qubo/storefront": minor
"qubo-admin": minor
"qubo-storefront": minor
---

Browse a large catalog: pagination, reference search and sized images.

The catalog API takes `offset` and returns `total`; `q` matches name, brand,
description, legacy id and variant SKU, and returns `exact` when a single
product's reference matches. Product grids on search and collection pages
paginate (page 2 and later are `noindex, follow`), the search page has its own
field and sends an exact reference straight to the product. The Chapters
masthead gets a search field (an icon on phones), on by default. The discount
code form has a searchable product picker with paste-a-list and a filterable
category list. Media routes serve resized WebP variants on `?w=` (sharp,
cached on disk), and blocks emit `srcset` for library images.
