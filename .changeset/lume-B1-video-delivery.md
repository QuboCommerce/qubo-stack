---
"@qubo/storage": minor
"@qubo/db": patch
"qubo-admin": minor
"qubo-storefront": patch
---

Video delivery. Media files now answer byte-range requests, so videos play in Safari and seek in every browser without downloading the whole file. The media library takes MP4, WebM and MOV videos up to 200 MB, refuses bigger ones before uploading, and warns above 25 MB because they are heavy on mobile data. If ffmpeg is installed on the server, uploads also get their size, duration and a poster image.
