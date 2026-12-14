"""Офлайн-проверка сборки. Запуск из сайта: py -X utf8 _source/audit.py [папка]."""

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree as ET


def compact(value):
    return " ".join(value.split())


def css_links(css):
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    for match in re.finditer(r"""(?:url\(\s*|@import\s+)(['"]?)([^'")]+)\1""", css, re.I):
        href = match[2].strip()
        if not href.startswith("#"):
            yield href


class Document(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.ids = Counter()
        self.fields = defaultdict(list)
        self.links = []
        self.problems = []
        self.capture = None
        self.svg_depth = 0
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        a = {name: (value or "").strip() for name, value in attrs}
        line = self.getpos()[0]
        if tag == "svg":
            self.svg_depth += 1
        if "id" in a:
            self.ids[a["id"]] += 1
        if tag == "base" and "href" in a:
            self.problems.append(f"строка {line}, <base> меняет разрешение относительных ссылок")
        if tag == "img" and "alt" not in a:
            self.problems.append(f"строка {line}, нет alt у {a.get('src', '<img>')}")
        if (tag == "title" and not self.svg_depth) or tag in ("h1", "style") or (
            tag == "script" and a.get("type", "").lower() == "application/ld+json"
        ):
            self.capture = (tag, [])
        if tag == "meta":
            key = (a.get("property") or a.get("name", "")).lower()
            self.fields[key].append(a.get("content", ""))
            if key in ("og:image", "og:image:url", "twitter:image", "og:video"):
                self.links.append((line, "meta", a.get("content", "")))
        if tag == "link" and "canonical" in a.get("rel", "").lower().split():
            self.fields["canonical"].append(a.get("href", ""))
            return
        for key in ("href", "xlink:href", "src", "poster", "action", "data"):
            if key in a and (key != "data" or tag == "object"):
                self.links.append((line, tag, a[key]))
        for key in ("srcset", "imagesrcset"):
            for entry in re.finditer(r"(?:^|,\s*)(data:\S+|[^,\s]+)(?:\s+[^,]*)?", a.get(key, "")):
                self.links.append((line, tag, entry[1]))
        for ref in css_links(a.get("style", "")):
            self.links.append((line, "style", ref))

    def handle_data(self, data):
        if self.capture:
            self.capture[1].append(data)

    def handle_endtag(self, tag):
        if tag == "svg":
            self.svg_depth = max(0, self.svg_depth - 1)
        if not self.capture or tag != self.capture[0]:
            return
        value = "".join(self.capture[1])
        self.capture = None
        if tag == "style":
            self.links.extend((self.getpos()[0], "style", url) for url in css_links(value))
        else:
            self.fields[tag].append(value if tag == "script" else compact(value))


def sitemap(root):
    tree = ET.parse(root / "sitemap.xml")
    urls = [(node.findtext("{*}loc") or "").strip() for node in tree.findall("./{*}url")]
    if not urls:
        raise ValueError("sitemap.xml не содержит URL")
    base = urlsplit(urls[0])
    if base.scheme not in ("http", "https") or not base.netloc or not base.path.endswith("/"):
        raise ValueError("Первый URL в sitemap.xml должен вести на главную страницу со слешем в конце")
    return urls, base


def local_path(root, base, url):
    """Возвращает путь внутри публикации. Внешние адреса не запрашиваем."""
    target = urlsplit(url)
    if target.scheme not in ("http", "https") or target.netloc.lower() != base.netloc.lower():
        return None
    path = unquote(target.path)
    prefix = unquote(base.path)
    if not path.startswith(prefix):
        raise ValueError("ссылка ведёт за пределы " + base.path)
    rel = path[len(prefix):]
    if any(part in (".", "..") for part in rel.split("/")) or any(c in rel for c in "\\:\x00"):
        raise ValueError("недопустимый путь")
    if path.endswith("/"):
        rel += "index.html"
    file = (root / rel).resolve()
    if not file.is_relative_to(root):
        raise ValueError("путь вне каталога сборки")
    return file


def check_fields(doc, url, fail, unique):
    for problem in doc.problems:
        fail(problem)
    for name, count in doc.ids.items():
        if not name or count > 1:
            fail(f"пустой или повторяющийся id={name!r} ({count})")
    robots = set(re.split(r"[,\s]+", " ".join(doc.fields["robots"]).lower()))
    noindex = bool(robots & {"noindex", "none"})
    if url is None:
        if not noindex:
            fail("странице 404 нужен meta robots noindex")
        return
    if noindex:
        fail("страница из sitemap.xml закрыта для индексации")
    for name in ("title", "description", "h1", "canonical", "og:url"):
        values = doc.fields[name]
        if len(values) != 1 or not compact(values[0]):
            fail(f"ожидается один непустой {name}, получено {values!r}")
            continue
        if name in ("canonical", "og:url") and values[0] != url:
            fail(f"{name} {values[0]!r}, ожидается {url}")
        if name in ("title", "description"):
            key = (name, compact(values[0]).casefold())
            if key in unique:
                fail(f"{name} совпадает с {unique[key]}")
            unique[key] = url
    if not doc.fields["script"]:
        fail("нет JSON-LD")
    for i, raw in enumerate(doc.fields["script"], 1):
        try:
            data = json.loads(raw, parse_constant=reject_constant)
            items = data if isinstance(data, list) else [data]
            if not items or not all(isinstance(item, dict) and item for item in items):
                raise ValueError("нужен непустой объект или список объектов")
        except ValueError as exc:
            fail(f"JSON-LD №{i}, {exc}")


def reject_constant(token):
    raise ValueError(f"{token} недопустимо в JSON")


def audit(root):
    root = root.resolve()
    urls, base = sitemap(root)
    errors, docs, pages, unique = [], {}, {}, {}
    graph = defaultdict(set)
    page_404 = root / "404.html"
    for url in urls:
        try:
            parts = urlsplit(url)
            file = local_path(root, base, url)
            if not file or parts.query or parts.fragment or parts.scheme != base.scheme:
                raise ValueError("ожидается URL внутри сайта без параметров и якоря")
            if file.suffix.lower() != ".html":
                raise ValueError("ожидается URL страницы")
            if file == page_404 or file in pages:
                raise ValueError("повторная запись или страница 404 в карте сайта")
            pages[file] = url
        except ValueError as exc:
            errors.append(f"sitemap.xml, {url} — {exc}")
    pages[page_404] = None
    for file, url in pages.items():
        try:
            doc = docs[file] = Document(file.read_text(encoding="utf-8-sig"))
        except (OSError, UnicodeError) as exc:
            errors.append(f"{file.name} — {exc}")
            continue
        check_fields(doc, url, lambda msg: errors.append(f"{file.relative_to(root)} — {msg}"), unique)

    styles, svg_ids = set(), {}
    for file, doc in docs.items():
        origin = pages[file] or urljoin(urls[0], "404.html")
        links = [(origin, str(file.relative_to(root)), *item) for item in doc.links]
        # Подключённые стили дополняют очередь своими @import и url(...).
        for source, label, line, tag, ref in links:
            try:
                if not ref:
                    raise ValueError("пустая ссылка")
                target = urljoin(source, ref)
                path = local_path(root, base, target)
                if path is None:
                    continue
                if not path.is_file():
                    raise ValueError("файл не найден")
                fragment = unquote(urlsplit(target).fragment)
                if path.suffix.lower() == ".css" and path not in styles:
                    styles.add(path)
                    for asset in css_links(path.read_text(encoding="utf-8-sig")):
                        links.append((target, str(path.relative_to(root)), "-", "style", asset))
                if path.suffix.lower() == ".svg" and fragment:
                    if path not in svg_ids:
                        svg_ids[path] = {node.get("id") for node in ET.parse(path).iter()}
                    if fragment not in svg_ids[path]:
                        raise ValueError("в SVG нет такого id")
                if path.suffix.lower() != ".html":
                    continue
                if path not in docs:
                    raise ValueError("HTML-страница не найдена в sitemap.xml")
                if tag == "a" and path != page_404 and not urlsplit(ref).scheme and not ref.startswith("/"):
                    graph[file].add(path)
                state = path.parent in (root / "kontakty", root / "ceny") and (
                    fragment in ("uk", "bot") or fragment.startswith("c-")
                )
                if fragment and not state and fragment not in docs[path].ids:
                    raise ValueError("нет якоря #" + fragment)
            except (OSError, ValueError, ET.ParseError) as exc:
                errors.append(f"{label}:{line} — {ref!r}, {exc}")

    reached, stack = set(), [root / "index.html"]
    while stack:
        page = stack.pop()
        if page not in reached:
            reached.add(page)
            stack.extend(graph[page] - reached)
    for file in sorted(set(pages) - reached - {page_404}):
        errors.append(f"{file.relative_to(root)} — недостижима с главной по относительным ссылкам <a>")
    print(f"Страниц в sitemap.xml — {len(urls)}, достижимы с главной — {len(reached & docs.keys())}. "
          f"404.html — {'проверена' if page_404 in docs else 'недоступна'}. Ошибок — {len(errors)}.")
    for message in errors:
        print("  " + message)
    return int(bool(errors))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", nargs="?", type=Path, default=Path(__file__).resolve().parents[1])
    try:
        sys.exit(audit(parser.parse_args().root))
    except (OSError, ValueError, ET.ParseError) as exc:
        sys.exit(f"Проверка прервана — {exc}")
