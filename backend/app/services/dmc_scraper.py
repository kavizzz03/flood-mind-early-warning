"""Fetch the latest hydrological report PDF from the Sri Lanka DMC website."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from pathlib import Path
import time
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

DMC_REPORTS_URL = (
    "https://www.dmc.gov.lk/index.php"
    "?option=com_dmcreports&view=reports&Itemid=277&report_type_id=6&lang=en"
)

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Connection": "close",
}


def _http_get_with_retry(
    url: str,
    *,
    read_timeout: float = 60.0,
    max_attempts: int = 3,
) -> httpx.Response:
    """GET a URL with generous read timeout and automatic retries for slow dmc.gov.lk responses."""
    timeout_cfg = httpx.Timeout(connect=20.0, read=read_timeout, write=20.0, pool=20.0)
    last_exc: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            with httpx.Client(
                headers=DEFAULT_HEADERS,
                timeout=timeout_cfg,
                follow_redirects=True,
                http2=False,
            ) as client:
                response = client.get(url)
                response.raise_for_status()
                return response
        except (httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError) as exc:
            last_exc = exc
            # Do not retry on 4xx client errors
            if isinstance(exc, httpx.HTTPStatusError) and 400 <= exc.response.status_code < 500:
                raise
            if attempt < max_attempts:
                time.sleep(2.0 * attempt)
    assert last_exc is not None
    raise last_exc


@dataclass(frozen=True)
class DMCReportInfo:
    """Metadata for the latest DMC hydrological PDF report."""

    title: str
    pdf_url: str
    filename: str


def _extract_filename(pdf_url: str) -> str:
    path = urlparse(pdf_url).path
    name = Path(path).name
    return name or "dmc_report.pdf"


def parse_latest_report_from_html(html: str, base_url: str = DMC_REPORTS_URL) -> DMCReportInfo:
    """Parse the DMC reports listing HTML and return the latest Water Level & Rainfall PDF link."""
    soup = BeautifulSoup(html, "html.parser")
    candidates: list[DMCReportInfo] = []

    for anchor in soup.find_all("a", href=True):
        href = anchor["href"].strip()
        if ".pdf" not in href.lower():
            continue
        pdf_url = urljoin(base_url, href)
        title = " ".join(anchor.get_text(" ", strip=True).split())
        filename = _extract_filename(pdf_url)
        candidates.append(
            DMCReportInfo(
                title=title or filename,
                pdf_url=pdf_url,
                filename=filename,
            )
        )

    if not candidates:
        raise ValueError("No PDF report link found on the DMC reports page.")

    # Prefer actual islandwide Water Level & Rainfall table PDFs over narrative Flood Warning letters
    for item in candidates:
        hay = f"{item.filename} {item.title}".lower()
        if ("water_level" in hay or "water level" in hay or "rainfall" in hay) and "flood_warning" not in hay:
            return item

    return candidates[0]


def fetch_latest_report_info(
    url: str = DMC_REPORTS_URL,
    timeout: float = 60.0,
) -> DMCReportInfo:
    """Fetch the DMC reports page and return metadata for the latest PDF."""
    response = _http_get_with_retry(url, read_timeout=timeout, max_attempts=3)
    return parse_latest_report_from_html(response.text, base_url=url)


def download_report_pdf(
    pdf_url: str,
    dest_dir: Path | None = None,
    filename: str | None = None,
    timeout: float = 60.0,
) -> tuple[bytes, str, Path | None]:
    """Download a DMC PDF and return (pdf_bytes, sha256_hex, saved_path)."""
    response = _http_get_with_retry(pdf_url, read_timeout=timeout, max_attempts=3)
    pdf_bytes = response.content

    if not pdf_bytes.startswith(b"%PDF"):
        raise ValueError(f"Downloaded content from {pdf_url} is not a valid PDF.")

    sha256_hex = hashlib.sha256(pdf_bytes).hexdigest()
    saved_path: Path | None = None

    if dest_dir is not None:
        dest_dir.mkdir(parents=True, exist_ok=True)
        out_name = filename or _extract_filename(pdf_url)
        saved_path = dest_dir / out_name
        saved_path.write_bytes(pdf_bytes)

    return pdf_bytes, sha256_hex, saved_path
