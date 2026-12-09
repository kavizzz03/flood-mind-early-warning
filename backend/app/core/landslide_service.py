"""DMC / NBRO Sri Lanka Landslide Early Warning scraper, PDF analyzer, and cleanup service."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import os
from pathlib import Path
import re
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import unquote, urljoin, urlparse

from bs4 import BeautifulSoup
import pdfplumber
import requests

SL_TZ = timezone(timedelta(hours=5, minutes=30))

DMC_URL = (
    "https://www.dmc.gov.lk/index.php"
    "?option=com_dmcreports&view=reports&Itemid=276&report_type_id=5&lang=en"
)

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

WARNING_LEVEL_DEFINITIONS: Dict[str, Dict[str, Any]] = {
    "level_1_yellow": {
        "level": 1,
        "color": "Yellow",
        "label": "Watch",
        "threshold": "Rainfall > 75mm in past 24 hours",
        "guidance": "Be watchful on the possibility of landslides, slope failures, rock falls, cutting failures and ground subsidence.",
    },
    "level_2_amber": {
        "level": 2,
        "color": "Amber",
        "label": "Alert",
        "threshold": "Rainfall > 100mm in past 24 hours",
        "guidance": "Be on alert on the possibility of landslides, slope failures, rock falls, cut failures and ground subsidence, being ready to evacuate to a safe location if the need arises.",
    },
    "level_3_red": {
        "level": 3,
        "color": "Red",
        "label": "Evacuation",
        "threshold": "Rainfall > 150mm in past 24 hours",
        "guidance": "Evacuate to a safe location to avoid the risk of landslides, slope failures, rock falls, cutting failures and ground subsidence.",
    },
}

CHANGE_MARKERS: List[Tuple[str, str, str]] = [
    ("↑↑", "shifted_two_levels_up", "Shifted two levels up"),
    ("↓↓", "shifted_two_levels_down", "Shifted two levels down"),
    ("↑", "shifted_one_level_up", "Shifted one level up"),
    ("↓", "shifted_one_level_down", "Shifted one level down"),
    ("*", "newly_added", "Newly added with the last update"),
]

_BOILERPLATE_RE = re.compile(
    r"Divisional\s+Secretariat\s+Division\(s\)\s*\(DSD\)\s*and\s*surrounding\s*areas\.?",
    re.IGNORECASE,
)
_NOTE_ROW_RE = re.compile(
    r"(^\s*Note\s*:|Special\s+Note\s*:|shifted\s+one\s+level\s+up|Newly\s+added\s+with\s+the\s+last\s+update)",
    re.IGNORECASE,
)
_HEADER_ROW_RE = re.compile(r"^\s*District\s*$", re.IGNORECASE)


@dataclass(frozen=True)
class ReportEntry:
    """Metadata for a single report row listed on the DMC reports page."""

    title: str
    date: str
    time: str
    pdf_url: str
    filename: str
    published_iso: str

    def to_dict(self) -> Dict[str, str]:
        return asdict(self)


def _sanitize_filename(name: str) -> str:
    cleaned = unquote(name).strip()
    cleaned = os.path.basename(cleaned)
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", cleaned)
    if not cleaned:
        cleaned = "dmc_landslide_report.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned += ".pdf"
    return cleaned


def landslide_doc_id(pdf_url: str, filename: str = "") -> str:
    """Return a deterministic Firestore document ID so the same report is never stored twice."""
    key_src = (pdf_url or filename).strip().lower()
    digest = hashlib.sha1(key_src.encode("utf-8")).hexdigest()[:16]
    stem = Path(filename or urlparse(pdf_url).path).stem
    safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "_", stem).strip("_")[:48]
    return f"{safe_stem}_{digest}" if safe_stem else f"dmc_{digest}"


def _parse_sort_key(entry: ReportEntry, original_index: int) -> Tuple[int, str, str, int]:
    date_ok = 1 if re.fullmatch(r"\d{4}-\d{2}-\d{2}", entry.date) else 0
    time_norm = entry.time if re.fullmatch(r"\d{2}:\d{2}", entry.time) else "00:00"
    return (date_ok, entry.date, time_norm, -original_index)


def fetch_report_list(url: str = DMC_URL, timeout: int = 30) -> List[ReportEntry]:
    """Scrape the DMC Landslide Early Warning reports page and return sorted entries."""
    session = requests.Session()
    session.headers.update(DEFAULT_HEADERS)
    response = session.get(url, timeout=timeout)
    response.raise_for_status()

    soup = BeautifulSoup(response.text, "html.parser")
    table = soup.find("table", class_="mtable")
    if table is None:
        for candidate in soup.find_all("table"):
            if candidate.find("a", href=re.compile(r"dmcreports", re.I)):
                table = candidate
                break

    if table is None:
        raise ValueError("Could not locate the DMC reports table in the fetched HTML.")

    parsed: List[Tuple[int, ReportEntry]] = []
    for idx, row in enumerate(table.find_all("tr")):
        row_classes = row.get("class") or []
        if "mhead" in row_classes:
            continue
        cells = row.find_all("td")
        if len(cells) < 4:
            continue

        link = cells[3].find("a", href=True)
        if link is None:
            continue

        title = " ".join(cells[0].get_text(strip=True).split())
        date_str = " ".join(cells[1].get_text(strip=True).split())
        time_str = " ".join(cells[2].get_text(strip=True).split())
        pdf_url = urljoin(url, link["href"].strip())

        url_path = urlparse(pdf_url).path
        raw_filename = Path(url_path).name or f"report_{date_str}_{time_str}.pdf"
        filename = _sanitize_filename(raw_filename)
        published_iso = f"{date_str} {time_str}".strip()

        parsed.append(
            (
                idx,
                ReportEntry(
                    title=title or "Landslide EW Report",
                    date=date_str,
                    time=time_str,
                    pdf_url=pdf_url,
                    filename=filename,
                    published_iso=published_iso,
                ),
            )
        )

    if not parsed:
        raise ValueError("No report rows were found in the DMC reports table.")

    parsed.sort(key=lambda item: _parse_sort_key(item[1], item[0]), reverse=True)
    return [item[1] for item in parsed]


def download_report(entry: ReportEntry, downloads_dir: Path, timeout: int = 60) -> Path:
    """Download a report PDF to downloads_dir atomically."""
    downloads_dir = Path(downloads_dir)
    downloads_dir.mkdir(parents=True, exist_ok=True)
    target_path = downloads_dir / _sanitize_filename(entry.filename)
    temp_path = target_path.with_suffix(".pdf.part")

    session = requests.Session()
    session.headers.update(DEFAULT_HEADERS)
    with session.get(entry.pdf_url, stream=True, timeout=timeout) as resp:
        resp.raise_for_status()
        with open(temp_path, "wb") as fh:
            for chunk in resp.iter_content(chunk_size=65536):
                if chunk:
                    fh.write(chunk)

    if temp_path.stat().st_size == 0:
        temp_path.unlink(missing_ok=True)
        raise ValueError(f"Downloaded empty PDF from {entry.pdf_url}")

    temp_path.replace(target_path)
    return target_path


def clean_update_text(text: str) -> str:
    collapsed = " ".join(text.split())
    collapsed = re.sub(r"\b(\d+)\s+(st|nd|rd|th)\b", r"\1\2", collapsed, flags=re.IGNORECASE)
    return collapsed.strip()


def _extract_special_attention_areas(full_text: str) -> Optional[str]:
    match = re.search(
        r"Areas\s+and\s+places\s+which\s+need\s+special\s+attention\s*\n+([^\n]+(?:\n[^\n]+)*)",
        full_text,
        re.IGNORECASE,
    )
    if not match:
        return None
    block = match.group(1)
    english_lines: List[str] = []
    for raw_line in block.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if re.search(r"[\u0D80-\u0DFF\u0B80-\u0BFF]", line):
            break
        if re.match(r"^(Specially|Special\s+Note|Note|Previous\s+Message\s+ID)\b", line, re.I):
            break
        english_lines.append(line)
        if line.endswith("."):
            break
    result = " ".join(english_lines).strip()
    return result or None


def extract_metadata(pages_text: List[str]) -> Dict[str, Any]:
    full_text = "\n".join(pages_text)
    page1_text = pages_text[0] if pages_text else ""

    def _search_field(pattern: str, text: str = full_text, flags: int = re.IGNORECASE) -> Optional[str]:
        m = re.search(pattern, text, flags)
        return m.group(1).strip() if m else None

    first_warning_date = _search_field(
        r"First\s+warning\s+issued\s+date\s*:\s*([0-9]{2}-[0-9]{2}-[0-9]{4})",
        page1_text or full_text,
    )
    message_id = _search_field(r"Message\s+ID\s*:\s*([A-Z0-9-]+)", page1_text or full_text)

    update_val: Optional[str] = None
    update_match = re.search(
        r"Update\s*:\s*([^\n]+(?:\n\s*(?:st|nd|rd|th)\s+update)?)",
        page1_text or full_text,
        re.IGNORECASE,
    )
    if update_match:
        raw_update = re.split(r"Validity\s+Period\s*:", update_match.group(1), flags=re.IGNORECASE)[0]
        update_val = clean_update_text(raw_update)

    validity_raw: Optional[str] = None
    validity_from: Optional[str] = None
    validity_to: Optional[str] = None
    validity_match = re.search(
        r"Validity\s+Period\s*:\s*(From\s+(\d{2}:\d{2}\s*hrs\s+on\s+\d{2}\.\d{2}\.\d{4})\s+To\s+(\d{2}:\d{2}\s*hrs\s+on\s+\d{2}\.\d{2}\.\d{4}))",
        page1_text or full_text,
        re.IGNORECASE,
    )
    if validity_match:
        validity_raw = " ".join(validity_match.group(1).split())
        validity_from = " ".join(validity_match.group(2).split())
        validity_to = " ".join(validity_match.group(3).split())
    else:
        fallback_validity = _search_field(r"Validity\s+Period\s*:\s*([^\n]+)", page1_text or full_text)
        if fallback_validity:
            validity_raw = " ".join(fallback_validity.split())

    previous_message_id = _search_field(r"Previous\s+Message\s+ID\s*:\s*([^\n]+)")
    if previous_message_id:
        previous_message_id = " ".join(previous_message_id.split())

    issued_datetime = _search_field(r"(\d{2}-\d{2}-\d{4}\s*,\s*\d{2}:\d{2}\s*hrs)")
    if issued_datetime:
        issued_datetime = re.sub(r"\s*,\s*", ", ", issued_datetime)

    issuing_division = _search_field(r"(Landslide\s+Research\s+and\s+Risk\s+Management\s+Division)")
    issuing_org = _search_field(r"(National\s+Building\s+Research\s+(?:Institute|Organi[sz]ation))")
    authority_parts = [p for p in (issuing_division, issuing_org) if p]
    issuing_authority = ", ".join(authority_parts) if authority_parts else "National Building Research Institute (NBRO)"

    return {
        "first_warning_issued_date": first_warning_date,
        "message_id": message_id,
        "update": update_val,
        "validity_period_raw": validity_raw,
        "validity_from": validity_from,
        "validity_to": validity_to,
        "previous_message_id": previous_message_id,
        "issued_datetime": issued_datetime,
        "issuing_authority": issuing_authority,
        "special_attention_areas": _extract_special_attention_areas(full_text),
    }


def _extract_marker(token: str) -> Tuple[str, str, str, str]:
    text = token.strip()
    for symbol, code, desc in CHANGE_MARKERS:
        if text.startswith(symbol):
            return text[len(symbol) :].strip(), symbol, code, desc
    return text, "", "unchanged", "Unchanged"


def parse_dsd_cell(cell_text: Optional[str]) -> List[Dict[str, str]]:
    if not cell_text:
        return []

    cleaned = _BOILERPLATE_RE.sub("", cell_text)
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n")
    cleaned = re.sub(r"(?:\s+\band\b)?\s*\n+\s*(?=[*↑↓])", ", ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" ,;")
    if not cleaned:
        return []

    raw_parts = re.split(r"\s*,\s*(?:\band\b\s+)?|\s+\band\b\s+", cleaned, flags=re.IGNORECASE)
    results: List[Dict[str, str]] = []
    seen: set[str] = set()
    for part in raw_parts:
        part = part.strip(" .,;")
        if not part:
            continue
        dsd_name, marker, change_code, change_desc = _extract_marker(part)
        dsd_name = re.sub(r"\s+", " ", dsd_name).strip(" .,;")
        if not dsd_name:
            continue
        key = dsd_name.lower()
        if key in seen:
            continue
        seen.add(key)
        results.append(
            {
                "dsd": dsd_name,
                "marker": marker,
                "change_code": change_code,
                "change_description": change_desc,
            }
        )
    return results


def _is_risk_table(table: List[List[Optional[str]]]) -> bool:
    if not table or len(table[0]) < 4:
        return False
    has_district = False
    has_level_1 = False
    for row in table[:5]:
        if len(row) < 4:
            continue
        c0 = " ".join((row[0] or "").split())
        c1 = " ".join((row[1] or "").split())
        if _HEADER_ROW_RE.match(c0):
            has_district = True
        if "level 1" in c1.lower():
            has_level_1 = True
    return has_district and has_level_1


def _is_risk_table_header_or_title(row: List[Optional[str]]) -> bool:
    if len(row) < 4:
        return False
    c0 = " ".join((row[0] or "").split())
    c1 = " ".join((row[1] or "").split())
    if "locations for potential risk" in c0.lower():
        return True
    if _HEADER_ROW_RE.match(c0):
        return True
    if "level 1" in c1.lower() and "level 2" in " ".join((row[2] or "").split()).lower():
        return True
    return False


def _is_footer_or_note_row(row: List[Optional[str]]) -> bool:
    joined = " ".join(" ".join((c or "").split()) for c in row if c)
    return bool(joined and _NOTE_ROW_RE.search(joined))


def extract_risk_locations(pdf: pdfplumber.PDF) -> List[Dict[str, Any]]:
    districts_by_name: Dict[str, Dict[str, Any]] = {}
    district_order: List[str] = []
    found_risk_header = False

    for page in pdf.pages:
        tables = page.extract_tables() or []
        for table in tables:
            if not table:
                continue
            has_header_in_table = _is_risk_table(table)
            is_continuation = (
                found_risk_header
                and not has_header_in_table
                and len(table[0]) >= 4
                and not _is_footer_or_note_row(table[0])
            )
            if not has_header_in_table and not is_continuation:
                continue
            if has_header_in_table:
                found_risk_header = True

            for row in table:
                if len(row) < 4:
                    continue
                if _is_footer_or_note_row(row):
                    break
                if _is_risk_table_header_or_title(row):
                    continue

                district_name = " ".join((row[0] or "").split()).strip()
                if not district_name or len(district_name) > 50 or ":" in district_name:
                    continue

                l1 = parse_dsd_cell(row[1])
                l2 = parse_dsd_cell(row[2])
                l3 = parse_dsd_cell(row[3])

                key = district_name.lower()
                if key not in districts_by_name:
                    districts_by_name[key] = {
                        "district": district_name,
                        "level_1_yellow": [],
                        "level_2_amber": [],
                        "level_3_red": [],
                    }
                    district_order.append(key)

                target = districts_by_name[key]
                for level_key, parsed_items in (
                    ("level_1_yellow", l1),
                    ("level_2_amber", l2),
                    ("level_3_red", l3),
                ):
                    existing_names = {item["dsd"].lower() for item in target[level_key]}
                    for item in parsed_items:
                        if item["dsd"].lower() not in existing_names:
                            target[level_key].append(item)
                            existing_names.add(item["dsd"].lower())

    return [districts_by_name[k] for k in district_order]


def analyze_pdf(pdf_path: Path | str, source_entry: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Analyze a DMC Landslide Early Warning PDF and return structured JSON-ready data."""
    pdf_path = Path(pdf_path)
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    with pdfplumber.open(pdf_path) as pdf:
        pages_text = [(page.extract_text() or "") for page in pdf.pages]
        page_count = len(pdf.pages)
        metadata = extract_metadata(pages_text)
        districts = extract_risk_locations(pdf)

    alerts_by_level: Dict[str, List[Dict[str, str]]] = {
        "level_3_red": [],
        "level_2_amber": [],
        "level_1_yellow": [],
    }
    newly_added: List[Dict[str, str]] = []
    escalated: List[Dict[str, str]] = []
    downgraded: List[Dict[str, str]] = []

    level_labels = {
        "level_3_red": "Level 3 (Red - Evacuation)",
        "level_2_amber": "Level 2 (Amber - Alert)",
        "level_1_yellow": "Level 1 (Yellow - Watch)",
    }

    for dist_entry in districts:
        dist_name = dist_entry["district"]
        for level_key in ("level_3_red", "level_2_amber", "level_1_yellow"):
            for item in dist_entry[level_key]:
                flat = {
                    "district": dist_name,
                    "dsd": item["dsd"],
                    "marker": item["marker"],
                    "change_code": item["change_code"],
                    "change_description": item["change_description"],
                }
                alerts_by_level[level_key].append(flat)
                change_item = {**flat, "level": level_labels[level_key]}
                if item["change_code"] == "newly_added":
                    newly_added.append(change_item)
                elif item["change_code"] in ("shifted_one_level_up", "shifted_two_levels_up"):
                    escalated.append(change_item)
                elif item["change_code"] in ("shifted_one_level_down", "shifted_two_levels_down"):
                    downgraded.append(change_item)

    total_red = len(alerts_by_level["level_3_red"])
    total_amber = len(alerts_by_level["level_2_amber"])
    total_yellow = len(alerts_by_level["level_1_yellow"])

    summary = {
        "total_affected_districts": len(districts),
        "total_affected_dsds": total_red + total_amber + total_yellow,
        "level_3_red_count": total_red,
        "level_2_amber_count": total_amber,
        "level_1_yellow_count": total_yellow,
        "newly_added_count": len(newly_added),
        "escalated_count": len(escalated),
        "downgraded_count": len(downgraded),
    }

    src = source_entry or {}
    return {
        "analyzed_at": datetime.now(SL_TZ).strftime("%Y-%m-%d %H:%M:%S"),
        "timezone": "Asia/Colombo",
        "pdf_filename": pdf_path.name,
        "pdf_url": src.get("pdf_url", ""),
        "title": src.get("title", "Landslide EW Report"),
        "published_date": src.get("date", ""),
        "published_time": src.get("time", ""),
        "published_iso": src.get("published_iso", ""),
        "page_count": page_count,
        "is_active": True,
        "source_type": "dmc_auto",
        "metadata": metadata,
        "summary": summary,
        "districts": districts,
        "alerts_by_level": alerts_by_level,
        "highlights": {
            "newly_added": newly_added,
            "escalated": escalated,
            "downgraded": downgraded,
        },
    }
