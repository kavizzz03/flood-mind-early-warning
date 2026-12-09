"""Unified 4-river PDF extractor for Sri Lanka DMC hydrological reports."""

from __future__ import annotations

import io
import re
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

import pdfplumber

DATE_TIME_RE = re.compile(
    r"DATE\s*:\s*([0-9]{1,2}-[A-Za-z]+-[0-9]{4})\s+TIME\s*:\s*([0-9]{1,2}:[0-9]{2}\s*[AP]M)",
    re.IGNORECASE,
)

# Canonical mapping: (river_key, station_id, canonical_name, aliases)
STATION_MAPPINGS: list[tuple[str, int, str, tuple[str, ...]]] = [
    # Kelani Ganga (RB 01)
    ("kelani", 1, "Station 1 - Nagalagam Street", ("nagalagam",)),
    ("kelani", 2, "Station 2 - Hanwella", ("hanwella",)),
    ("kelani", 3, "Station 3 - Glencourse", ("glencourse",)),
    ("kelani", 4, "Station 4 - Kithulgala", ("kithulgala", "kitulgala")),
    ("kelani", 5, "Station 5 - Holombuwa", ("holombuwa",)),
    ("kelani", 6, "Station 6 - Deraniyagala", ("deraniyagala",)),
    ("kelani", 7, "Station 7 - Norwood", ("norwood",)),
    # Kalu Ganga (RB 03)
    ("kalu", 8, "Magura (Maguru Ganga)", ("magura",)),
    ("kalu", 9, "Kalawellawa / Millakanda (Kuda Ganga)", ("kalawellawa", "millakanda")),
    ("kalu", 10, "Rathnapura (Kalu Ganga)", ("rathnapura", "ratnapura")),
    ("kalu", 11, "Ellagawa (Kalu Ganga)", ("ellagawa",)),
    ("kalu", 12, "Putupaula (Kalu Ganga)", ("putupaula",)),
    # Nilwala Ganga (RB 12)
    ("nilwala", 13, "Thalgahagoda (Nilwala Ganga)", ("thalgahagoda", "talgahagoda")),
    ("nilwala", 14, "Panadugama (Nilwala Ganga)", ("panadugama",)),
    ("nilwala", 15, "Pitabeddara (Nilwala Ganga)", ("pitabeddara",)),
    ("nilwala", 16, "Urawa (Urubokka Ganga)", ("urawa",)),
    # Mahaweli Ganga (RB 60)
    ("mahaweli", 17, "Nawalapitiya (Mahaweli Ganga)", ("nawalapitiya",)),
    ("mahaweli", 18, "Peradeniya (Mahaweli Ganga)", ("peradeniya",)),
    ("mahaweli", 19, "Thaldena (Badulu Oya)", ("thaldena", "taldena")),
    ("mahaweli", 20, "Weraganthota (Mahaweli Ganga)", ("weraganthota", "weragantota")),
    ("mahaweli", 21, "Manampitiya (Mahaweli Ganga)", ("manampitiya",)),
]


@dataclass(frozen=True)
class ExtractedStationReading:
    """Normalized reading extracted from a DMC PDF table row."""

    river_key: str
    station_id: int
    station_name: str
    raw_station: str
    recorded_at: str
    water_level_m: float
    previous_level_m: float | None
    rainfall_mm: float
    status: str
    rising_or_falling: str
    remarks: str


@dataclass
class DMCExtractionResult:
    """All extracted readings categorized by the 4 rivers."""

    report_datetime: str
    readings_by_river: dict[str, list[ExtractedStationReading]] = field(
        default_factory=lambda: {"kelani": [], "kalu": [], "mahaweli": [], "nilwala": []}
    )
    warnings: list[str] = field(default_factory=list)

    @property
    def total_readings(self) -> int:
        return sum(len(items) for items in self.readings_by_river.values())


def _clean_cell(value: Any) -> str:
    if value is None:
        return ""
    return " ".join(str(value).split())


def _parse_float(value: str) -> float | None:
    cleaned = _clean_cell(value).replace(",", "")
    match = re.search(r"-?\d+(?:\.\d+)?", cleaned)
    if not match:
        return None
    try:
        return float(match.group(0))
    except ValueError:
        return None


def _parse_report_datetime(text: str) -> str:
    match = DATE_TIME_RE.search(text or "")
    if not match:
        return datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    date_str, time_str = match.group(1), match.group(2)
    normalized = f"{date_str.strip()} {re.sub(r'\s+', ' ', time_str.strip().upper())}"
    for fmt in ("%d-%b-%Y %I:%M %p", "%d-%B-%Y %I:%M %p"):
        try:
            return datetime.strptime(normalized, fmt).strftime("%Y-%m-%d %H:%M:%S")
        except ValueError:
            continue
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _match_station(raw_station: str) -> tuple[str, int, str] | None:
    lowered = raw_station.lower()
    for river_key, station_id, canonical_name, aliases in STATION_MAPPINGS:
        if any(alias in lowered for alias in aliases):
            return river_key, station_id, canonical_name
    return None


def _compute_status(
    curr_wl: float,
    prev_wl: float | None,
    alert_lvl: float | None,
    minor_lvl: float | None,
    major_lvl: float | None,
    rising_or_falling: str,
) -> str:
    if major_lvl is not None and curr_wl >= major_lvl:
        base = "Major Flood"
    elif minor_lvl is not None and curr_wl >= minor_lvl:
        base = "Minor Flood"
    elif alert_lvl is not None and curr_wl >= alert_lvl:
        base = "Alert"
    else:
        return "Normal"

    rf = rising_or_falling.strip().capitalize()
    if rf in ("Rising", "Falling"):
        return f"{base} {rf}"
    if prev_wl is not None:
        diff = round(curr_wl - prev_wl, 2)
        if diff > 0:
            return f"{base} Rising"
        if diff < 0:
            return f"{base} Falling"
    return base


def extract_dmc_pdf(pdf_source: bytes | Path) -> DMCExtractionResult:
    """Extract and categorize station readings for all 4 rivers from a DMC PDF."""
    source_obj: Any = io.BytesIO(pdf_source) if isinstance(pdf_source, (bytes, bytearray)) else pdf_source
    result = DMCExtractionResult(report_datetime="")
    seen_station_ids: set[int] = set()

    with pdfplumber.open(source_obj) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text() or ""
            if not result.report_datetime:
                result.report_datetime = _parse_report_datetime(page_text)

            tables = page.extract_tables() or []
            for table in tables:
                for row in table:
                    if not row or len(row) < 9:
                        continue

                    # DMC table columns:
                    # 0: River Basin, 1: Tributary, 2: Gauging Station, 3: Unit,
                    # 4: Alert, 5: Minor, 6: Major, 7: Prev WL, 8: Curr WL,
                    # 9: Remarks, 10: Rising/Falling, 11+: Rainfall (mm)
                    raw_station = _clean_cell(row[2])
                    if not raw_station or raw_station.lower() in ("gauging station", "station"):
                        continue

                    matched = _match_station(raw_station)
                    if not matched:
                        continue

                    river_key, station_id, canonical_name = matched
                    if station_id in seen_station_ids:
                        continue

                    curr_wl = _parse_float(_clean_cell(row[8]))
                    if curr_wl is None:
                        result.warnings.append(f"Missing current water level for {canonical_name}")
                        continue

                    prev_wl = _parse_float(_clean_cell(row[7]))
                    alert_lvl = _parse_float(_clean_cell(row[4]))
                    minor_lvl = _parse_float(_clean_cell(row[5]))
                    major_lvl = _parse_float(_clean_cell(row[6]))
                    remarks = _clean_cell(row[9]) if len(row) > 9 else ""
                    rising_or_falling = _clean_cell(row[10]) if len(row) > 10 else ""

                    rainfall_raw = ""
                    if len(row) > 11:
                        rainfall_raw = " ".join(_clean_cell(c) for c in row[11:] if _clean_cell(c))
                    rainfall_mm = _parse_float(rainfall_raw) or 0.0

                    status = _compute_status(
                        curr_wl=curr_wl,
                        prev_wl=prev_wl,
                        alert_lvl=alert_lvl,
                        minor_lvl=minor_lvl,
                        major_lvl=major_lvl,
                        rising_or_falling=rising_or_falling,
                    )

                    reading = ExtractedStationReading(
                        river_key=river_key,
                        station_id=station_id,
                        station_name=canonical_name,
                        raw_station=raw_station,
                        recorded_at=result.report_datetime,
                        water_level_m=curr_wl,
                        previous_level_m=prev_wl,
                        rainfall_mm=rainfall_mm,
                        status=status,
                        rising_or_falling=rising_or_falling,
                        remarks=remarks,
                    )
                    result.readings_by_river[river_key].append(reading)
                    seen_station_ids.add(station_id)

    return result
