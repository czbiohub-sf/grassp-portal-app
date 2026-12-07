#!/usr/bin/env python3
"""
Download and parse orthology data from Alliance of Genome Resources.
"""

import json
import gzip
import logging
from pathlib import Path
from typing import Iterator, Dict, Any, Optional

import requests

from .telemetry import capture

logger = logging.getLogger(__name__)


def parse_taxon_id(taxon_string: str) -> int:
    """Parse 'NCBITaxon:9606' to 9606."""
    if taxon_string.startswith("NCBITaxon:"):
        return int(taxon_string.split(":")[-1])
    return int(taxon_string)


def parse_boolean(value: str) -> bool:
    """Convert 'Yes'/'No' to boolean."""
    return value == "Yes"


def download_orthology_file(output_path: Path, version: str = "8.2.0", timeout: int = 300) -> bool:
    """
    Download orthology JSON file from Alliance Genome.

    Args:
        output_path: Path where the JSON file should be saved
        version: Alliance Genome release version
        timeout: Request timeout in seconds

    Returns:
        True if download successful, False otherwise
    """
    try:
        base_url = f"https://download.alliancegenome.org/{version}/ORTHOLOGY-ALLIANCE-JSON/COMBINED"
        filename = "ORTHOLOGY-ALLIANCE-JSON_COMBINED_2.json.gz"
        url = f"{base_url}/{filename}"

        logger.info(f"Downloading orthology data from {url}")

        # Download with requests
        response = requests.get(url, stream=True, timeout=timeout)
        response.raise_for_status()

        # Save and decompress in one step
        logger.info(f"Decompressing and saving to {output_path}")

        with gzip.open(response.raw, 'rt', encoding='utf-8') as gz_file:
            with open(output_path, 'w', encoding='utf-8') as out_file:
                for chunk in iter(lambda: gz_file.read(1024 * 1024), ''):
                    out_file.write(chunk)

        logger.info(f"Saved orthology data to {output_path}")
        return True

    except Exception as e:
        logger.error(f"Failed to download orthology data: {e}")
        capture(e, level="warning", phase="orthology")
        return False


def load_orthology_data(json_path: Path) -> Iterator[Dict[str, Any]]:
    """
    Load and parse orthology JSON file, yielding individual ortholog documents.

    Args:
        json_path: Path to the orthology JSON file

    Yields:
        Parsed orthology documents with proper types
    """
    logger.info(f"Loading orthology data from {json_path}")

    with open(json_path, 'r') as f:
        data = json.load(f)

    total_entries = len(data['data'])
    logger.info(f"Found {total_entries:,} orthology mappings")

    for i, entry in enumerate(data['data']):
        if i % 100000 == 0 and i > 0:
            logger.info(f"Processed {i:,}/{total_entries:,} orthology entries")

        # Parse and convert types to match our protein schema
        doc = {
            "Gene1ID": entry["Gene1ID"],
            "Gene1Symbol": entry["Gene1Symbol"],
            "Gene1SpeciesTaxonID": parse_taxon_id(entry["Gene1SpeciesTaxonID"]),
            "Gene1SpeciesName": entry["Gene1SpeciesName"],
            "Gene2ID": entry["Gene2ID"],
            "Gene2Symbol": entry["Gene2Symbol"],
            "Gene2SpeciesTaxonID": parse_taxon_id(entry["Gene2SpeciesTaxonID"]),
            "Gene2SpeciesName": entry["Gene2SpeciesName"],
            "Algorithms": entry.get("Algorithms", []),
            "AlgorithmsMatch": int(entry.get("AlgorithmsMatch", 0)),
            "OutOfAlgorithms": int(entry.get("OutOfAlgorithms", 0)),
            "IsBestScore": parse_boolean(entry.get("IsBestScore", "No")),
            "IsBestRevScore": parse_boolean(entry.get("IsBestRevScore", "No")),
        }

        yield doc

    logger.info(f"Finished processing {total_entries:,} orthology entries")


def ensure_orthology_file(data_dir: Path, version: str = "8.2.0") -> Optional[Path]:
    """
    Ensure orthology JSON file exists, downloading if necessary.

    Args:
        data_dir: Directory where orthology data should be stored
        version: Alliance Genome release version

    Returns:
        Path to the orthology JSON file, or None if download failed
    """
    data_dir.mkdir(parents=True, exist_ok=True)
    json_path = data_dir / "ORTHOLOGY-ALLIANCE-JSON_COMBINED_2.json"

    if json_path.exists():
        logger.info(f"Using existing orthology file: {json_path}")
        return json_path

    logger.info(f"Orthology file not found, downloading...")
    if download_orthology_file(json_path, version):
        return json_path
    else:
        logger.error("Failed to download orthology data")
        return None
