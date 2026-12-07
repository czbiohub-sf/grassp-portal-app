#!/usr/bin/env python3
"""
Download reviewed UniProtKB entries as JSON for a list of organisms.

By default, filters to reviewed:true and organism_id:<taxid> (generic).
If you specifically want UniProt's model organisms filter, pass --use-model-organism.

Organisms to download:
- 9606: Homo sapiens (Human)
- 10090: Mus musculus (Mouse)
- 559292: Saccharomyces cerevisiae (Yeast)
- 3702: Arabidopsis thaliana (Thale cress)
Main download example:
  python uniprot_downloader.py --taxids 9606 10090 559292 3702 --merged all.json
Other Examples:
  python uniprot_downloader.py --taxids 9606 --merged all.json
  python uniprot_downloader.py --taxids 9606 10090 --workers 4
"""

import argparse
import json
import sys
import time
from pathlib import Path
from typing import List, Optional, Dict, Any

from concurrent.futures import ThreadPoolExecutor, as_completed

import requests

BASE_URL = "https://rest.uniprot.org/uniprotkb/stream"
DEFAULT_FIELDS = ",".join(
    [
        "id",
        "protein_name",
        "gene_names",
        "organism_name",
        "length",
        "gene_primary",
        "organism_id",
        "sequence",
        "mass",
        "ft_intramem",
        "cc_subcellular_location",
        "cc_function",
        "ft_topo_dom",
        "ft_transmem",
        "accession",
        "reviewed",
        "xref_ensembl",
    ]
)


def build_query(
    taxid: int, reviewed: bool = True, use_model_organism: bool = False
) -> str:
    parts = []
    if reviewed:
        parts.append("(reviewed:true)")
    if use_model_organism:
        parts.append(f"(model_organism:{taxid})")
    else:
        parts.append(f"(organism_id:{taxid})")
    return " AND ".join(parts)


def get_with_retries(
    url: str, params: dict, headers: dict, timeout: int = 120, max_retries: int = 6
) -> requests.Response:
    """
    Robust GET with exponential backoff on 429/5xx.
    """
    attempt = 0
    backoff = 2.0
    while True:
        resp = requests.get(
            url, params=params, headers=headers, stream=True, timeout=timeout
        )
        if resp.status_code < 400:
            return resp

        retry_after = resp.headers.get("Retry-After")
        if retry_after:
            try:
                sleep_s = float(retry_after)
            except ValueError:
                sleep_s = backoff
        else:
            sleep_s = backoff

        attempt += 1
        if attempt > max_retries:
            resp.raise_for_status()

        sys.stderr.write(
            f"[warn] HTTP {resp.status_code} — retrying in {sleep_s:.1f}s (attempt {attempt}/{max_retries})\n"
        )
        sys.stderr.flush()
        time.sleep(sleep_s)
        backoff = min(backoff * 2, 60.0)


def _cache_path(cache_dir: Path, taxid: int, use_model_organism: bool) -> Path:
    suffix = "model" if use_model_organism else "taxid"
    return Path(cache_dir) / f"uniprot_reviewed_{suffix}_{taxid}.json"


def _fetch_entries_for_taxid(
    taxid: int,
    fields: str,
    use_model_organism: bool,
    timeout: int,
    user_agent: Optional[str],
    cache_dir: Optional[Path] = None,
    cache_max_age_days: float = 14.0,
) -> List[Dict[str, Any]]:
    """Fetch JSON entries for a single taxid and return the parsed `results` list.

    If ``cache_dir`` is set, a fresh-enough per-taxid JSON cache is reused
    instead of re-downloading (UniProt re-download is ~minutes per run).
    """
    # Try the on-disk cache first
    if cache_dir:
        cpath = _cache_path(cache_dir, taxid, use_model_organism)
        if cpath.exists():
            age_days = (time.time() - cpath.stat().st_mtime) / 86400.0
            if age_days <= cache_max_age_days:
                try:
                    with open(cpath, "r", encoding="utf-8") as fh:
                        results = json.load(fh).get("results", [])
                    sys.stderr.write(
                        f"Using cached UniProt JSON for taxid {taxid} "
                        f"({len(results)} entries, age {age_days:.1f}d)\n"
                    )
                    return results
                except Exception as e:
                    sys.stderr.write(
                        f"[warn] failed to read UniProt cache {cpath}: {e}; re-downloading\n"
                    )

    query = build_query(taxid, reviewed=True, use_model_organism=use_model_organism)
    params = {
        "fields": fields,
        "format": "json",
        "query": query,
        "includeIsoform": "true",
    }
    headers = {
        "Accept": "application/json",
        "User-Agent": user_agent or "uniprot-json-downloader/1.0",
    }

    sys.stderr.write(f"Downloading UniProt JSON for taxid {taxid}...\n")
    resp = get_with_retries(BASE_URL, params=params, headers=headers, timeout=timeout)
    payload = resp.json()
    results = payload.get("results", [])
    sys.stderr.write(f"Downloaded {len(results)} entries for taxid {taxid}\n")

    # Write to cache for the next run (atomic via temp file + rename)
    if cache_dir:
        try:
            cpath = _cache_path(cache_dir, taxid, use_model_organism)
            cpath.parent.mkdir(parents=True, exist_ok=True)
            tmp = cpath.with_suffix(".tmp")
            with open(tmp, "w", encoding="utf-8") as fh:
                json.dump({"results": results}, fh)
            tmp.rename(cpath)
            sys.stderr.write(f"Cached UniProt JSON for taxid {taxid} -> {cpath}\n")
        except Exception as e:
            sys.stderr.write(f"[warn] failed to write UniProt cache: {e}\n")

    return results


def download_uniprot_entries(
    taxids: List[int],
    fields: str = DEFAULT_FIELDS,
    use_model_organism: bool = False,
    timeout: int = 120,
    user_agent: Optional[str] = None,
    cache_dir: Optional[Path] = None,
    cache_max_age_days: float = 14.0,
) -> List[Dict[str, Any]]:
    """
    Download UniProt data for multiple taxids and return all entries as a single list.

    Args:
        taxids: List of taxonomy IDs to download
        fields: Comma-separated UniProt fields
        use_model_organism: Use model_organism filter instead of organism_id
        timeout: Request timeout in seconds
        user_agent: Custom User-Agent string
        cache_dir: If set, reuse/write a per-taxid JSON cache here to avoid
            re-downloading on every run.
        cache_max_age_days: Max age before a cached file is considered stale.

    Returns:
        Flat list of UniProt entry dicts (as returned by the UniProt JSON API).
    """
    all_entries: List[Dict[str, Any]] = []
    for taxid in taxids:
        all_entries.extend(
            _fetch_entries_for_taxid(
                taxid=taxid,
                fields=fields,
                use_model_organism=use_model_organism,
                timeout=timeout,
                user_agent=user_agent,
                cache_dir=cache_dir,
                cache_max_age_days=cache_max_age_days,
            )
        )
    sys.stderr.write(f"Total UniProt entries: {len(all_entries)}\n")
    return all_entries


def download_one_taxid(
    taxid: int,
    outdir: Path,
    fields: str = DEFAULT_FIELDS,
    use_model_organism: bool = False,
    timeout: int = 120,
    user_agent: Optional[str] = None,
) -> Path:
    """
    Download one JSON file for a single taxonomy ID.
    """
    outdir.mkdir(parents=True, exist_ok=True)
    suffix = "model" if use_model_organism else "taxid"
    outfile = outdir / f"uniprot_reviewed_{suffix}_{taxid}.json"

    query = build_query(taxid, reviewed=True, use_model_organism=use_model_organism)
    params = {
        "fields": fields,
        "format": "json",
        "query": query,
        "includeIsoform": "true",
    }
    headers = {
        "Accept": "application/json",
        "User-Agent": user_agent or "uniprot-json-downloader/1.0",
    }

    resp = get_with_retries(BASE_URL, params=params, headers=headers, timeout=timeout)
    with open(outfile, "wb") as fh:
        for chunk in resp.iter_content(chunk_size=1024 * 64):
            if chunk:
                fh.write(chunk)

    return outfile


def merge_jsons(json_paths: List[Path], merged_out: Path) -> Path:
    """
    Merge multiple UniProt JSON files into a single JSON file by concatenating
    their `results` arrays.
    """
    if not json_paths:
        raise ValueError("No JSON files to merge.")
    merged_out.parent.mkdir(parents=True, exist_ok=True)

    combined: List[Dict[str, Any]] = []
    for p in json_paths:
        with open(p, "rb") as fh:
            payload = json.load(fh)
        combined.extend(payload.get("results", []))

    with open(merged_out, "w", encoding="utf-8") as outfh:
        json.dump({"results": combined}, outfh)
    return merged_out


def parse_args() -> argparse.Namespace:
    ap = argparse.ArgumentParser(
        description="Download UniProtKB reviewed entries as JSON for one or more organisms."
    )
    ap.add_argument(
        "--taxids",
        type=int,
        nargs="+",
        required=True,
        help="NCBI taxonomy IDs (e.g., 9606 10090 10116).",
    )
    ap.add_argument(
        "--outdir",
        type=Path,
        default=Path("uniprot_jsons"),
        help="Directory to write per-organism JSONs.",
    )
    ap.add_argument(
        "--fields",
        type=str,
        default=DEFAULT_FIELDS,
        help=f"Comma-separated UniProt fields (default: {DEFAULT_FIELDS})",
    )
    ap.add_argument(
        "--use-model-organism",
        action="store_true",
        help="Use model_organism:<taxid> instead of organism_id:<taxid>.",
    )
    ap.add_argument(
        "--merged",
        type=Path,
        default=None,
        help="Optional path to write a merged JSON file.",
    )
    ap.add_argument(
        "--workers", type=int, default=3, help="Concurrent downloads (default: 3)."
    )
    ap.add_argument(
        "--timeout", type=int, default=180, help="Per-request timeout in seconds."
    )
    ap.add_argument(
        "--user-agent",
        type=str,
        default=None,
        help="Custom User-Agent string for API calls.",
    )
    return ap.parse_args()


def main():
    args = parse_args()

    workers = max(1, min(args.workers, len(args.taxids)))

    futures = []
    outputs: List[Path] = []
    with ThreadPoolExecutor(max_workers=workers) as ex:
        for taxid in args.taxids:
            futures.append(
                ex.submit(
                    download_one_taxid,
                    taxid=taxid,
                    outdir=args.outdir,
                    fields=args.fields,
                    use_model_organism=args.use_model_organism,
                    timeout=args.timeout,
                    user_agent=args.user_agent,
                )
            )
        for fut in as_completed(futures):
            try:
                path = fut.result()
                outputs.append(path)
                sys.stderr.write(f"[ok] wrote {path}\n")
            except Exception as e:
                sys.stderr.write(f"[error] {e}\n")

    if args.merged and outputs:
        order = {p: i for i, p in enumerate(args.outdir.glob("*.json"))}
        outputs_sorted = sorted(outputs, key=lambda p: order.get(p, 0))
        merged_path = merge_jsons(outputs_sorted, args.merged)
        sys.stderr.write(f"[ok] merged -> {merged_path}\n")


if __name__ == "__main__":
    main()
