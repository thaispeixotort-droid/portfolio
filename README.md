# Thais Peixoto — Portfolio

Personal portfolio of Thais Peixoto, Senior Designer based in São Paulo.
Branding, campaigns, social, motion and art direction.

**Live site:** https://thaispeixotort-droid.github.io/portfolio/

## Structure

| Page | File |
| --- | --- |
| Home | `index.html` |
| Work | `work.html` |
| About | `about.html` |
| Contact | `contact.html` |
| Take Profit Trader | `project-tpt.html` |
| Lunar | `project-lunar.html` |
| Savi | `project-savi.html` |
| Ads 2025 | `project-ads.html` |
| Studio Água | `project-agua.html` |
| Milros | `project-milros.html` |

- `assets/` holds the images, videos and fonts.
- `js/dc-lite.js` is a small runtime with no dependencies. It renders each page's desktop or mobile layout (the phone layout applies up to 480 px wide) and runs its interactions.

Each page holds both of its layouts as `<template data-variant="desktop|mobile">` blocks. Each block has its own styles (`data-head`), markup (`data-body`) and logic (`data-logic`).

## Run locally

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Custom domain

To serve the site from your own domain, add it in **Settings › Pages › Custom domain**. Then, in Cloudflare DNS, point a `CNAME` record at `thaispeixotort-droid.github.io`.

© Thais Peixoto. All rights reserved. The images and work shown here may not be reused without permission.
