#!/usr/bin/env python3
"""
Constants for proteinxlocation CLI tool.
"""
import os

# Objects live under DATASETS_PREFIX as <prefix><id>.h5ad. No default bucket, so an unconfigured env
# fails loudly instead of reading the wrong one.
DATASETS_BUCKET = os.environ.get("DATASETS_BUCKET")
AWS_REGION = os.environ.get("AWS_REGION", "us-west-2")

# Empty means the bucket root. "datasets", "/datasets" and "datasets/" all normalize to "datasets/",
# so the prefix can be stripped on scan and re-added on download, keeping the DB _id a bare filename.
_p = os.environ.get("DATASETS_PREFIX", "").strip("/")
DATASETS_PREFIX = f"{_p}/" if _p else ""

# The delete phase skips a run that would remove more datasets than this, so a partly filled bucket
# can't wipe the catalog. Raise it for an intentional bulk removal.
MAX_STALE_DELETES = int(os.environ.get("MAX_STALE_DELETES", "5"))
