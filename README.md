# duncanrocha.github.io

A small site with three pages. Each one is built from plain text, with no template to look after.

Everything you edit is in `source`. The pages at the top of this repository are written from it, so a change made there is overwritten.

| To change | Edit |
| --- | --- |
| Your bio | `source/content/about.md` |
| Your talks | `source/content/talks.txt`, one line per talk |
| Your name, headline, tagline, links and the words that describe your photo | `source/content/site.json` |
| Your round photo | `source/static/images/portrait.jpg`, square |
| The strip at the top | `source/static/images/strip.jpg` for computers and `source/static/images/strip-phone.jpg` for phones. Each shows whole, so crop it the way you want it. If its shape changes, change `width` and `height` in `page()` in `source/build.py` |
| Colors and type | `source/static/style.css` |

Publications come from [INSPIRE](https://inspirehep.net/authors/2712952) every day. If something in the list is wrong, correct it on INSPIRE. `source/publications.json` holds the last good copy, which stays up when INSPIRE is down.

GitHub rewrites the site a few minutes after each change, and checks INSPIRE every morning. To look at it on your own computer, run `python3 source/build.py` and then `python3 -m http.server -d source/_site`.

A CV: put `cv.pdf` in `source/static/`, then add `["CV", "/cv.pdf", "building"]` to the links in `source/content/site.json`.

Save photos without their location and camera details before adding them: everything here is public.

The design started from the Academic Pages template and Minimal Mistakes, under the MIT License in `source/static/LICENSE-theme.txt`. The serif is Source Serif 4, under the license in `source/static/fonts`.
