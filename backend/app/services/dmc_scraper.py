"""Fetch the latest hydrological report PDF from the Sri Lanka DMC website."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from pathlib import Path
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
}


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
    """Parse the DMC reports listing HTML and return the latest PDF link."""
    soup = BeautifulSoup(html, "html.parser")

    for anchor in soup.find_all("a", href=True):
        href = anchor["href"].strip()
        if ".pdf" not in href.lower():
            continue
        pdf_url = urljoin(base_url, href)
        title = " ".join(anchor.get_text(" ", strip=True).split())
        filename = _extract_filename(pdf_url)
        return DMCReportInfo(
            title=title or filename,
            pdf_url=pdf_url,
            filename=filename,
        )

    raise ValueError("No PDF report link found on the DMC reports page.")


def fetch_latest_report_info(
    url: str = DMC_REPORTS_URL,
    timeout: float = 20.0,
) -> DMCReportInfo:
    """Fetch the DMC reports page and return metadata for the latest PDF."""
    with httpx.Client(headers=DEFAULT_HEADERS, timeout=timeout, follow_redirects=True) as client:
        response = client.get(url)
        response.raise_for_status()
    return parse_latest_report_from_html(response.text, base_url=url)


def download_report_pdf(
    pdf_url: str,
    dest_dir: Path | None = None,
    filename: str | None = None,
    timeout: float = 30.0,
) -> tuple[bytes, str, Path | None]:
    """Download a DMC PDF and return (pdf_bytes, sha256_hex, saved_path)."""
    with httpx.Client(headers=DEFAULT_HEADERS, timeout=timeout, follow_redirects=True) as client:
        response = client.get(pdf_url)
        response.raise_for_status()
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
