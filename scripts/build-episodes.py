#!/usr/bin/env python3
"""Sync podcast episodes from the Spotify/Anchor RSS feed into data/episodes.json.

Optional local overrides in data/episodes/*.json (or data/*.json) can enrich
matching RSS episodes (e.g. adding an open.spotify.com link, Castbox/Apple links,
or custom cover). Direct audio files in data/audio/ or data/ are also supported
as a fallback/addition.

Zero external dependencies (Python 3 stdlib only).
"""

from __future__ import annotations

import html
import json
import os
import re
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
CONFIG_FILE = DATA_DIR / "config.json"
EPISODES_DIR = DATA_DIR / "episodes"
AUDIO_DIR = DATA_DIR / "audio"
COVERS_DIR = DATA_DIR / "covers"
OUTPUT_FILE = DATA_DIR / "episodes.json"

DEFAULT_PODCAST_NAME = "رادیو شبگرد"
DEFAULT_COVER = "assets/night-room-reference.gif"
AUDIO_EXTS = {".mp3", ".ogg", ".m4a", ".wav"}
IMAGE_EXTS = {".gif", ".webp", ".png", ".jpg", ".jpeg"}

NS = {
    "itunes": "http://www.itunes.com/dtds/podcast-1.0.dtd",
    "content": "http://purl.org/rss/1.0/modules/content/",
    "atom": "http://www.w3.org/2005/Atom",
}

PERSIAN_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


class _HTMLStripper(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []

    def handle_data(self, data: str) -> None:
        self.parts.append(data)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in {"p", "br", "div", "li"}:
            self.parts.append(" ")

    def get_text(self) -> str:
        return "".join(self.parts)


def strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    unescaped = html.unescape(str(raw))
    stripper = _HTMLStripper()
    stripper.feed(unescaped)
    text = html.unescape(stripper.get_text())
    return re.sub(r"\s+", " ", text).strip()


def normalize_relative_path(value: str | None) -> str:
    if not value:
        return ""
    raw = str(value).strip().replace("\\", "/")
    if re.match(r"^https?://", raw, flags=re.IGNORECASE):
        return raw
    while raw.startswith("../"):
        raw = raw[3:]
    if raw.startswith("./"):
        raw = raw[2:]
    return raw.lstrip("/")


def parse_number_key(num_value: str) -> tuple[int, str]:
    text = str(num_value or "").translate(PERSIAN_DIGITS).strip()
    match = re.search(r"\d+", text)
    return (int(match.group(0)) if match else 0, text)


def format_episode_number(raw: Any, fallback: str = "") -> str:
    text = str(raw if raw is not None else fallback).translate(PERSIAN_DIGITS).strip()
    if not text:
        return ""
    if text.isdigit():
        return text.zfill(2)
    return text


def format_duration(raw: str | None) -> str:
    text = str(raw or "").strip()
    if not text or text == "—":
        return ""
    if text.isdigit():
        total = int(text)
        hrs, rem = divmod(total, 3600)
        mins, secs = divmod(rem, 60)
        return f"{hrs:02d}:{mins:02d}:{secs:02d}" if hrs > 0 else f"{mins:02d}:{secs:02d}"
    parts = text.split(":")
    if len(parts) == 3 and all(p.isdigit() for p in parts):
        h, m, s = (int(p) for p in parts)
        return f"{h:02d}:{m:02d}:{s:02d}" if h > 0 else f"{m:02d}:{s:02d}"
    return text


def format_pub_date(raw: str | None) -> str:
    text = str(raw or "").strip()
    if not text:
        return ""
    try:
        dt = parsedate_to_datetime(text)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%d")
    except Exception:
        return text


def extract_episode_number(item: ET.Element, title: str) -> str:
    itunes_ep = item.findtext("itunes:episode", default="", namespaces=NS).strip()
    if itunes_ep:
        return format_episode_number(itunes_ep)
    normalized_title = title.translate(PERSIAN_DIGITS)
    patterns = (
        r"(?:ep(?:isode)?\.?\s*[-:#]?\s*)(\d+)",
        r"(?:اپیزود|قسمت|شماره)\s*[-:#]?\s*(\d+)",
        r"#\s*(\d+)",
    )
    for pattern in patterns:
        match = re.search(pattern, normalized_title, flags=re.IGNORECASE)
        if match:
            return format_episode_number(match.group(1))
    return ""


def load_config() -> dict[str, Any]:
    config: dict[str, Any] = {
        "rssUrl": "",
        "podcastName": DEFAULT_PODCAST_NAME,
        "defaultCover": DEFAULT_COVER,
    }
    if CONFIG_FILE.is_file():
        loaded = json.loads(CONFIG_FILE.read_text(encoding="utf-8-sig"))
        if isinstance(loaded, dict):
            config.update(loaded)
    env_rss = os.environ.get("RSS_URL", "").strip()
    if env_rss:
        config["rssUrl"] = env_rss
    return config


def fetch_rss_xml(rss_url: str) -> tuple[dict[str, str], list[dict[str, Any]]]:
    req = urllib.request.Request(
        rss_url,
        headers={
            "User-Agent": "RadioShabgard-SiteBuilder/1.0 (+https://github.com)",
            "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        xml_bytes = resp.read()

    root = ET.fromstring(xml_bytes)
    channel = root.find("channel")
    if channel is None:
        raise ValueError("RSS feed is missing <channel> element.")

    channel_image_el = channel.find("itunes:image", namespaces=NS)
    channel_image = ""
    if channel_image_el is not None and channel_image_el.attrib.get("href"):
        channel_image = channel_image_el.attrib["href"].strip()
    if not channel_image:
        channel_image = channel.findtext("image/url", default="").strip()

    channel_meta = {
        "title": strip_html(channel.findtext("title", default="")),
        "description": strip_html(
            channel.findtext("description", default="")
            or channel.findtext("itunes:summary", default="", namespaces=NS)
        ),
        "link": channel.findtext("link", default="").strip(),
        "cover": channel_image,
    }

    raw_items = channel.findall("item")
    total_items = len(raw_items)
    episodes: list[dict[str, Any]] = []

    for idx, item in enumerate(raw_items):
        title = strip_html(item.findtext("title", default="")) or f"اپیزود {total_items - idx}"
        raw_desc = (
            item.findtext("description", default="")
            or item.findtext("itunes:summary", default="", namespaces=NS)
            or item.findtext("content:encoded", default="", namespaces=NS)
        )
        description = strip_html(raw_desc)
        guid = item.findtext("guid", default="").strip()
        link = item.findtext("link", default="").strip()
        pub_date = format_pub_date(item.findtext("pubDate", default=""))
        duration = format_duration(item.findtext("itunes:duration", default="", namespaces=NS))
        number = extract_episode_number(item, title) or format_episode_number(total_items - idx)

        enclosure = item.find("enclosure")
        audio_url = ""
        if enclosure is not None:
            enc_url = enclosure.attrib.get("url", "").strip()
            enc_type = enclosure.attrib.get("type", "").lower()
            if enc_url and ("audio" in enc_type or re.search(r"\.(mp3|ogg|m4a|wav)(\?|$)", enc_url, re.I)):
                audio_url = enc_url

        item_img_el = item.find("itunes:image", namespaces=NS)
        cover = ""
        if item_img_el is not None and item_img_el.attrib.get("href"):
            cover = item_img_el.attrib["href"].strip()
        if not cover:
            cover = channel_image

        episodes.append({
            "guid": guid,
            "number": number,
            "title": title,
            "description": description,
            "duration": duration,
            "date": pub_date,
            "cover": cover,
            "audioUrl": audio_url,
            "spotifyUrl": link,
            "castboxUrl": "",
            "appleUrl": "",
            "published": True,
        })

    return channel_meta, episodes


def find_matching_asset(directory: Path, stem: str, allowed_exts: set[str]) -> str:
    if not directory.is_dir() or not stem:
        return ""

    candidates = [stem.lower()]
    if stem.isdigit():
        padded = stem.zfill(2)
        padded3 = stem.zfill(3)
        unpadded = str(int(stem))
        for item in (padded, padded3, unpadded, f"ep-{padded}", f"ep{padded}", f"episode-{padded}"):
            if item not in candidates:
                candidates.append(item)

    files = sorted(
        f for f in directory.iterdir()
        if f.is_file() and f.suffix.lower() in allowed_exts and not f.name.startswith("_")
    )

    for candidate in candidates:
        for file_path in files:
            if file_path.stem.lower() == candidate:
                return file_path.relative_to(ROOT).as_posix()
    return ""


def normalize_override(raw: dict[str, Any], stem: str = "") -> dict[str, Any]:
    out: dict[str, Any] = {}
    if raw.get("guid"):
        out["guid"] = str(raw["guid"]).strip()
    if raw.get("number") is not None and str(raw.get("number")).strip():
        out["number"] = format_episode_number(raw["number"])
    elif stem and re.search(r"\d+", stem):
        out["number"] = format_episode_number(re.search(r"\d+", stem).group(0))

    for key in ("title", "description", "duration", "date", "spotifyUrl", "castboxUrl", "appleUrl"):
        val = str(raw.get(key) or "").strip()
        if val and val != "—":
            out[key] = val

    for key in ("cover", "audioUrl"):
        val = normalize_relative_path(raw.get(key))
        if val:
            out[key] = val

    if "published" in raw:
        out["published"] = raw["published"] is not False
    return out


def load_local_overrides() -> list[dict[str, Any]]:
    overrides: list[dict[str, Any]] = []
    json_sources: list[Path] = []

    if EPISODES_DIR.is_dir():
        json_sources.extend(sorted(EPISODES_DIR.glob("*.json")))

    if DATA_DIR.is_dir():
        for path in sorted(DATA_DIR.glob("*.json")):
            if path.name.lower() in {OUTPUT_FILE.name.lower(), CONFIG_FILE.name.lower()}:
                continue
            json_sources.append(path)

    for json_path in json_sources:
        if json_path.name.startswith("_"):
            continue
        content = json.loads(json_path.read_text(encoding="utf-8-sig"))
        if isinstance(content, dict):
            overrides.append(normalize_override(content, stem=json_path.stem))
        elif isinstance(content, list):
            for idx, item in enumerate(content, start=1):
                if isinstance(item, dict):
                    overrides.append(normalize_override(item, stem=f"{json_path.stem}-{idx}"))
    return overrides


def match_episode_index(episodes: list[dict[str, Any]], override: dict[str, Any]) -> int:
    guid = override.get("guid")
    if guid:
        for i, ep in enumerate(episodes):
            if ep.get("guid") == guid:
                return i

    num = override.get("number")
    if num:
        num_key = parse_number_key(num)[0]
        if num_key > 0:
            for i, ep in enumerate(episodes):
                if parse_number_key(ep.get("number", ""))[0] == num_key:
                    return i

    title = override.get("title")
    if title:
        for i, ep in enumerate(episodes):
            if ep.get("title", "").strip().lower() == title.strip().lower():
                return i
    return -1


def merge_overrides(episodes: list[dict[str, Any]], overrides: list[dict[str, Any]], default_cover: str) -> list[dict[str, Any]]:
    merged = [dict(ep) for ep in episodes]
    for ov in overrides:
        idx = match_episode_index(merged, ov)
        if idx >= 0:
            for key, val in ov.items():
                if val != "" and val is not None:
                    merged[idx][key] = val
        else:
            # Local-only episode (only add if it has a title or audioUrl or spotifyUrl)
            if ov.get("title") or ov.get("audioUrl") or ov.get("spotifyUrl"):
                number = ov.get("number", "")
                merged.append({
                    "guid": ov.get("guid", ""),
                    "number": number,
                    "title": ov.get("title") or (f"اپیزود {number}" if number else "اپیزود جدید"),
                    "description": ov.get("description", ""),
                    "duration": ov.get("duration", ""),
                    "date": ov.get("date", ""),
                    "cover": ov.get("cover") or find_matching_asset(COVERS_DIR, number, IMAGE_EXTS) or default_cover,
                    "audioUrl": ov.get("audioUrl") or find_matching_asset(AUDIO_DIR, number, AUDIO_EXTS) or find_matching_asset(DATA_DIR, number, AUDIO_EXTS),
                    "spotifyUrl": ov.get("spotifyUrl", ""),
                    "castboxUrl": ov.get("castboxUrl", ""),
                    "appleUrl": ov.get("appleUrl", ""),
                    "published": ov.get("published", True) is not False,
                })

    # Fill missing cover/audio from local folders if empty
    for ep in merged:
        number = ep.get("number", "")
        if not ep.get("cover"):
            ep["cover"] = find_matching_asset(COVERS_DIR, number, IMAGE_EXTS) or default_cover
        if not ep.get("audioUrl"):
            ep["audioUrl"] = (
                find_matching_asset(AUDIO_DIR, number, AUDIO_EXTS)
                or find_matching_asset(DATA_DIR, number, AUDIO_EXTS)
            )
    return merged


def discover_unlinked_audio(existing: list[dict[str, Any]], default_cover: str) -> list[dict[str, Any]]:
    referenced = {
        normalize_relative_path(ep.get("audioUrl")).lower()
        for ep in existing
        if ep.get("audioUrl")
    }
    discovered: list[dict[str, Any]] = []

    for folder in (AUDIO_DIR, DATA_DIR):
        if not folder.is_dir():
            continue
        for audio_path in sorted(folder.iterdir()):
            if not audio_path.is_file() or audio_path.suffix.lower() not in AUDIO_EXTS:
                continue
            if audio_path.name.startswith("_"):
                continue
            rel = audio_path.relative_to(ROOT).as_posix()
            if rel.lower() in referenced:
                continue

            match = re.search(r"\d+", audio_path.stem)
            number = format_episode_number(match.group(0) if match else "")
            cover = (
                find_matching_asset(COVERS_DIR, number, IMAGE_EXTS)
                or find_matching_asset(COVERS_DIR, audio_path.stem, IMAGE_EXTS)
                or default_cover
            )
            title = re.sub(r"[-_]+", " ", audio_path.stem).strip()
            if audio_path.stem.isdigit() or not title:
                title = f"اپیزود {number}" if number else "اپیزود جدید"
            discovered.append({
                "guid": "",
                "number": number,
                "title": title,
                "description": "اپیزود جدید رادیو شبگرد.",
                "duration": "",
                "date": "",
                "cover": cover,
                "audioUrl": rel,
                "spotifyUrl": "",
                "castboxUrl": "",
                "appleUrl": "",
                "published": True,
            })
            referenced.add(rel.lower())
    return discovered


def main() -> None:
    config = load_config()
    rss_url = str(config.get("rssUrl") or "").strip()
    podcast_name = str(config.get("podcastName") or DEFAULT_PODCAST_NAME).strip()
    default_cover = normalize_relative_path(config.get("defaultCover")) or DEFAULT_COVER

    channel_meta: dict[str, str] = {}
    episodes: list[dict[str, Any]] = []
    source = "local"

    if rss_url:
        try:
            channel_meta, episodes = fetch_rss_xml(rss_url)
            source = "rss"
            print(f"Fetched {len(episodes)} episode(s) from RSS: {rss_url}")
        except (urllib.error.URLError, TimeoutError, ValueError, ET.ParseError) as exc:
            print(f"WARNING: Could not fetch RSS ({exc}); falling back to existing data/episodes.json.")
            if OUTPUT_FILE.is_file():
                cached = json.loads(OUTPUT_FILE.read_text(encoding="utf-8-sig"))
                if isinstance(cached, dict):
                    channel_meta = cached.get("channel") or {}
                    episodes = list(cached.get("episodes") or [])
                    source = "cache"

    overrides = load_local_overrides()
    episodes = merge_overrides(episodes, overrides, default_cover)
    episodes.extend(discover_unlinked_audio(episodes, default_cover))

    # Sort newest first: date descending, then episode number descending.
    episodes.sort(
        key=lambda ep: (
            ep.get("date") or "",
            parse_number_key(ep.get("number", "")),
            ep.get("title", ""),
        ),
        reverse=True,
    )

    payload: dict[str, Any] = {
        "podcastName": podcast_name,
        "rssUrl": rss_url,
        "source": source,
        "lastSynced": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "channel": channel_meta,
        "episodes": episodes,
    }

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Built {OUTPUT_FILE.relative_to(ROOT).as_posix()} ({len(episodes)} episode(s), source={source}).")


if __name__ == "__main__":
    main()
