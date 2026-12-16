"""Build the local preview using only Python's standard library."""
import base64
import hashlib
import json
import re
import shutil
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "dist"
NAV = [("home", "首页"), ("works", "作品"), ("notes", "笔记"), ("stars", "星标"), ("about", "关于")]


def star_summary(repo):
    """Use the repository's own text or facts until a Chinese introduction is written."""
    text = " ".join(repo["description"].split())
    if text:
        return text if len(text) <= 80 else text[:79].rstrip() + "…"
    topics = "、".join(repo.get("topics", [])[:3])
    language = repo.get("language")
    if topics:
        return f"项目主题包括 {topics}。"[:80]
    if language:
        return f"主要使用 {language} 编写的开源项目。"[:80]
    owner, project = repo["name"].split("/")
    return f"{owner} 在 GitHub 上公开的 {project} 项目。"


def load_stars():
    data = json.loads((ROOT / "content/stars.json").read_text(encoding="utf-8"))
    validate_stars(data)
    intros = json.loads((ROOT / "content/star-intros.json").read_text(encoding="utf-8"))
    by_name = {name.casefold(): intro for name, intro in intros.items()}
    for repo in data["repositories"]:
        intro = by_name.get(repo["name"].casefold())
        if intro is not None and (not isinstance(intro, str) or not 1 <= len(intro.strip()) <= 64):
            raise ValueError(f"Invalid Chinese introduction for {repo['name']}")
        repo["description"] = intro or star_summary(repo)
    return data


def validate_stars(data):
    seen = set()
    for repo in data["repositories"]:
        name = repo["name"]
        if not isinstance(name, str) or not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", name) or any(part in ('.', '..') for part in name.split('/')) or name.lower() in seen:
            raise ValueError(f"Invalid or duplicate repository name: {name}")
        if not isinstance(repo["description"], str):
            raise ValueError(f"Invalid description for {name}")
        seen.add(name.lower())


def layout(title, description, active, body, prefix=""):
    appearance_version = hashlib.sha256((ROOT / "assets/appearance.css").read_bytes()).hexdigest()[:12]
    style_version = hashlib.sha256((ROOT / "assets/style.css").read_bytes()).hexdigest()[:12]
    script = ""
    if not prefix and not active:
        script = ('<link rel="preconnect" href="https://morrow.xvyan.cn">\n  '
                  '<link rel="preconnect" href="https://design.xvyan.cn">\n  ')
        motion_version = hashlib.sha256((ROOT / "assets/motion.js").read_bytes()).hexdigest()[:12]
        script += f'<script src="assets/motion.js?v={motion_version}" defer></script>'
    nav = "".join(f'<a href="{prefix}#{key}"' + (' aria-current="location"' if key == active else '') + f'>{label}</a>' for key, label in NAV)
    theme_version = hashlib.sha256((ROOT / "assets/theme.js").read_bytes()).hexdigest()[:12]
    return f'''<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="description" content="{escape(description, quote=True)}">
  <meta name="theme-color" content="#FAF6EF">
  <title>{escape(title)} · Xv Yan</title>
  <script src="{prefix}assets/theme.js?v={theme_version}"></script>
  <link rel="stylesheet" href="{prefix}assets/appearance.css?v={appearance_version}">
  <link rel="stylesheet" href="{prefix}assets/style.css?v={style_version}">
  {script}
</head>
<body id="top">
  <a class="skip-link" href="#main">跳到正文</a>
  <div class="page">
  <header class="site-head site-header">
    <a class="brand" href="{prefix or './'}" aria-label="Xv Yan 首页"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M1 13.5 30 3 20 29l-7-10-5 5 .5-6Z" fill="currentColor"/><path d="M8.5 18 30 3 13 19" fill="var(--paper)"/></svg>Xv Yan</a>
    <nav class="site-nav" aria-label="主导航">{nav}</nav>
    <button class="theme-toggle" type="button" aria-label="切换为深色模式" aria-pressed="false" title="切换为深色模式">
      <svg class="theme-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 13A8.5 8.5 0 0 1 11 3.5 8.5 8.5 0 1 0 20.5 13Z"/></svg>
      <svg class="theme-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>
    </button>
  </header>
  <main id="main" tabindex="-1">{body}</main>
  <footer><span>Xv Yan</span><a href="{prefix}#home">回到顶部</a></footer>
  </div>
</body>
</html>
'''


def write(path, content):
    target = OUT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")


def inline_entry(page, folder):
    """Embed local render blockers, retaining FrameShelf's strict CSP."""
    def embed(match):
        name = match.group(1) or match.group(2)
        tag = "script" if match.group(1) else "style"
        source = (folder / name).read_text(encoding="utf-8")
        if f"</{tag}" in source.lower():
            raise ValueError(f"Cannot inline {name}")
        digest = base64.b64encode(hashlib.sha256(source.encode()).digest()).decode()
        hashes[tag].append(f"'sha256-{digest}'")
        return f"<{tag}>{source}</{tag}>"

    hashes = {"script": [], "style": []}
    head, body = page.split("</head>", 1)
    blockers = (r'<script src="((?:\.\./)?assets/theme\.js)\?[^"]*"></script>|'
                r'<link rel="stylesheet" href="((?:\.\./)?assets/(?:style|appearance)\.css|studio\.css)\?[^"]*">')
    head = re.sub(blockers, embed, head)
    for tag, values in hashes.items():
        rule = f"{tag}-src 'self'"
        head = head.replace(rule, " ".join([rule, *values]))
    return head + "</head>" + body


def build():
    stars = load_stars()
    OUT.mkdir(exist_ok=True)
    for directory in ("articles", "analog", "circuit", "complex-math", "frameshelf", "assets/downloads"):
        target = OUT / directory
        if target.exists():
            shutil.rmtree(target)
    exclude = shutil.ignore_patterns("downloads", "*.apk", "*.sha256", "*.pdf", "*.zip", "editorial-desk.webp")
    shutil.copytree(ROOT / "assets", OUT / "assets", dirs_exist_ok=True, ignore=exclude)
    for course in ("analog", "circuit", "complex-math"):
        shutil.copytree(ROOT / course, OUT / course, ignore=exclude)
    # Publish only the browser app. User-selected reference files stay on their device.
    for name in ("index.html", "studio.css", "studio.js"):
        content = (ROOT / "frameshelf" / name).read_text(encoding="utf-8")
        if name == "index.html":
            content = inline_entry(content, ROOT / "frameshelf")
        write(f"frameshelf/{name}", content)
    for old_image in ("avatar.webp", "editorial-desk.webp"):
        (OUT / "assets" / old_image).unlink(missing_ok=True)
    topics = json.loads((ROOT / "content/star-topics.json").read_text(encoding="utf-8"))
    lookup = {name.casefold(): topic for topic, names in topics.items() for name in names}
    items = []
    for repo in stars["repositories"]:
        name = repo["name"]
        topic = lookup.get(name.casefold(), "其他")
        search = escape(f"{name} {repo['description']} {topic}".lower(), quote=True)
        items.append(
            f'<li data-search="{search}" data-topic="{escape(topic, quote=True)}">'
            f'<a class="star-repo" href="https://github.com/{escape(name, quote=True)}">{escape(name)}</a>'
            f'<span class="star-desc">{escape(repo["description"])}</span></li>'
        )
    repositories = "".join(items)
    home = (ROOT / "home.html").read_text(encoding="utf-8")
    home = home.replace("__REPOSITORIES__", repositories).replace("__COUNT__", str(len(stars['repositories']))).replace("__UPDATED__", escape(stars['updated'], quote=True))
    write("index.html", inline_entry(layout("首页", "Xv Yan 的个人网站，分享作品与收藏。", "", home), ROOT))
    for key, label in NAV[1:]:
        target = f"../#{key}"
        body = f'<section class="page-intro"><h1>{label}</h1><p><a class="text-link" href="{target}">前往首页的{label}区域</a></p></section>'
        page = layout(label, f"Xv Yan 的{label}。", key, body, "../")
        page = page.replace('</head>', f'<meta http-equiv="refresh" content="0;url={target}"><link rel="canonical" href="https://xvyan.cn/#{key}"></head>')
        write(f"{key}/index.html", page)
    write("404.html", layout("页面未找到", "这个页面暂时不存在。", "", f'<section class="not-found"><p>404</p><h1>这一页，还没写到。</h1><p>地址可能有误，也可能已经移动。回首页看看吧。</p><a class="text-link" href="/">返回首页</a></section>', "/"))
    write(".nojekyll", "")
    shutil.copyfile(ROOT / "CNAME", OUT / "CNAME")
    print(f"Built {len(list(OUT.rglob('*.html')))} pages in {OUT}")


if __name__ == "__main__":
    build()
