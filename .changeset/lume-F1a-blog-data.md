---
"@qubo/db": minor
"@qubo/studio": minor
"@qubo/storefront": minor
"@qubo/api": minor
"@qubo/storage": patch
"qubo-storefront": minor
---

Blog posts, the data side. A post now has a cover and a gallery from the media library, a rich text body, tags, a reading time, search engine title and description, and a language. Sites with the blog feature serve their published posts at `/v1/blog/posts`, with paging, category, tag and language filters and related posts, and list them in the sitemap. Drafts only show with a preview token. Publishing, unpublishing or changing a live post refreshes the site straight away. Pictures used in posts no longer show up as unused in the media library.
