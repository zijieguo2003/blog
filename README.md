# Zijie Guo’s Technical Blog

[Read the blog](https://zijieguo2003.github.io/blog/) · [Browse topics](https://zijieguo2003.github.io/blog/posts/) · [Chinese edition](https://zijieguo2003.github.io/blog/zh/)

I use this blog to work through machine learning papers, derive training objectives, and document what I learn while debugging AI agents. Each article has an English and a Chinese edition. The language switcher takes you to the corresponding section.

## Where to start

- [Deriving Cross-Entropy from First Principles](https://zijieguo2003.github.io/blog/posts/cross-entropy/) follows a probability assigned to the correct answer all the way to the softmax gradient.
- [The Piccolo paper review](https://zijieguo2003.github.io/blog/posts/piccolo/) follows a training regression into the design of the next experiment.
- [AI prompts I use](https://zijieguo2003.github.io/blog/posts/prompts/) collects eight copyable prompts for defining tasks, working with agents, and checking results.

## Run locally

Install Git and Hugo Extended 0.146.0 or later. The recursive clone fetches [PaperMod](https://github.com/adityatelange/hugo-PaperMod), the theme used by this site.

```sh
git clone --recurse-submodules https://github.com/zijieguo2003/blog.git
cd blog
hugo server --baseURL http://localhost:1313/blog/
```

Open [the English preview](http://localhost:1313/blog/) or [the Chinese preview](http://localhost:1313/blog/zh/). For an existing checkout, run `git submodule update --init --recursive` if the theme directory is empty.

The [academic homepage](https://github.com/zijieguo2003/zijieguo2003.github.io) serves the avatar at `/images/site-avatar.png`. A standalone blog preview can run without that image.

## Add an article

1. Create `content/posts/<slug>/index.md` and its translation, `index.zh.md`. Keep the top-level sections in the same order so readers can switch languages mid-article.
2. Place figures beside the Markdown files. Set `math: true` for KaTeX and update `lastmod` when revising a post.
3. Use tags listed in [hugo.toml](hugo.toml) to place the article on a topic page. The [Piccolo bundle](content/posts/piccolo/) illustrates the paper review format.
4. Build with `hugo --minify --panicOnWarning` and check both language editions, including image links and navigation.

## Site layout

| Path | Purpose |
| --- | --- |
| [content/posts](content/posts/) | Article bundles and illustrations |
| [content/topics](content/topics/) | Bilingual topic introductions |
| [layouts](layouts/) | Hugo templates and shortcodes |
| [assets/js](assets/js/) | Reading tools, preferences, and the activity calendar |
| [static/shared](static/shared/) | Appearance settings shared with the academic homepage |

The [Pages workflow](.github/workflows/deploy.yml) builds and publishes the site under `/blog/` when changes reach `master`. Published posts populate the calendar automatically. Personal check-ins and reading positions stay in the reader’s browser.
