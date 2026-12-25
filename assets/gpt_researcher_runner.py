#!/usr/bin/env python3
"""Runner multiplataforma (Linux/Windows/macOS) do GPT-Researcher para o Furana.
Funciona imediatamente com ou sem o venv completo do gpt-researcher:
- --quick: usa gpt_researcher.retrievers.Duckduckgo -> ddgs/duckduckgo_search -> fallback HTML puro (stdlib)
- --deep: usa GPTResearcher completo (suporta Ollama local, Venice AI, OpenRouter, Cloudflare AI, Gemini, Groq e OpenAI)
"""
import asyncio
import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request

os.environ.setdefault("RETRIEVER", "duckduckgo")
os.environ.setdefault("FAST_LLM", "ollama:qwen3.5:4b")
os.environ.setdefault("SMART_LLM", "ollama:qwen3.5:4b")
os.environ.setdefault("EMBEDDING", "ollama:nomic-embed-text")
os.environ.setdefault("OLLAMA_BASE_URL", "http://127.0.0.1:11434")

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def _strip_tags(raw: str) -> str:
    txt = re.sub(r"<[^>]+>", " ", str(raw or ""))
    txt = html.unescape(txt)
    return re.sub(r"\s+", " ", txt).strip()


def _ddg_html_fallback(query: str, max_results: int = 6):
    url = "https://html.duckduckgo.com/html/?q=" + urllib.parse.quote_plus(query)
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": UA,
            "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        body = resp.read().decode("utf-8", errors="ignore")
    results = []
    pattern = re.compile(
        r'<a[^>]+class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)</a>[\s\S]*?(?:class="result__snippet"[^>]*>([\s\S]*?)</a>)?',
        re.IGNORECASE,
    )
    for m in pattern.finditer(body):
        href = _strip_tags(m.group(1))
        if href.startswith("//"):
            href = "https:" + href
        try:
            parsed = urllib.parse.urlparse(href)
            qs = urllib.parse.parse_qs(parsed.query)
            if "uddg" in qs and qs["uddg"]:
                href = qs["uddg"][0]
        except Exception:
            pass
        if not href.startswith("http") or "duckduckgo.com/y.js" in href:
            continue
        title = _strip_tags(m.group(2)) or href
        snippet = _strip_tags(m.group(3) or "")
        results.append({"title": title, "url": href, "content": snippet})
        if len(results) >= max_results:
            break
    return results


async def run_quick(query: str, max_results: int = 6):
    results = []
    # 1. Tenta retriever oficial do gpt-researcher
    try:
        from gpt_researcher.retrievers import Duckduckgo

        retriever = Duckduckgo(query=query)
        raw = retriever.search(max_results=max_results) or []
        for item in raw:
            if not isinstance(item, dict):
                continue
            url = item.get("href") or item.get("url") or ""
            title = item.get("title") or url
            body = item.get("body") or item.get("content") or item.get("snippet") or ""
            if url or title:
                results.append({"title": title, "url": url, "content": body})
    except Exception:
        results = []

    # 2. Tenta ddgs / duckduckgo_search direto
    if not results:
        for mod_name in ("ddgs", "duckduckgo_search"):
            try:
                mod = __import__(mod_name)
                DDGS = getattr(mod, "DDGS")
                with DDGS() as ddgs:
                    for item in ddgs.text(query, max_results=max_results) or []:
                        url = item.get("href") or item.get("url") or ""
                        title = item.get("title") or url
                        body = item.get("body") or item.get("snippet") or ""
                        if url or title:
                            results.append({"title": title, "url": url, "content": body})
                if results:
                    break
            except Exception:
                continue

    # 3. Fallback zero-dependência com stdlib (funciona em qualquer Python 3)
    if not results:
        try:
            results = _ddg_html_fallback(query, max_results=max_results)
        except Exception:
            results = []

    return {"engine": "gpt-researcher", "mode": "quick", "results": results}


async def run_research(query: str, max_results: int = 6):
    try:
        from gpt_researcher import GPTResearcher

        researcher = GPTResearcher(query=query, report_type="research_report")
        await researcher.conduct_research()
        report = await researcher.write_report()
        urls = list(researcher.get_source_urls() or [])
        results = [{"title": u, "url": u, "content": ""} for u in urls[:max_results]]
        return {
            "engine": "gpt-researcher",
            "mode": "research",
            "report": report,
            "sources": urls,
            "results": results,
        }
    except Exception:
        return await run_quick(query, max_results=max_results)


def main():
    args = sys.argv[1:]
    if not args:
        print(json.dumps({"error": "missing query"}))
        sys.exit(1)

    deep = "--deep" in args
    clean_args = [a for a in args if a not in ("--deep", "--quick")]
    query = clean_args[0] if clean_args else ""
    max_results = int(clean_args[1]) if len(clean_args) > 1 else 6

    if deep:
        out = asyncio.run(run_research(query, max_results))
    else:
        out = asyncio.run(run_quick(query, max_results))
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
