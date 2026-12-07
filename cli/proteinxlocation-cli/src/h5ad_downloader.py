#!/usr/bin/env python3
"""
H5AD file downloader. Fetches individual h5ad objects from the private S3 datasets bucket using
IRSA-provided credentials (in-cluster) via boto3.
"""

import logging
from pathlib import Path
from typing import Optional
from datetime import datetime

import boto3

from .models import MongoRepository
from .telemetry import capture
from .constants import AWS_REGION, DATASETS_BUCKET, DATASETS_PREFIX


logger = logging.getLogger(__name__)


class H5adDownloader:
    """Downloads individual h5ad objects from S3, writing to a temp file then renaming."""

    def __init__(self, datasets_dir: str, bucket: str = DATASETS_BUCKET, prefix: str = DATASETS_PREFIX):
        if not bucket:
            raise RuntimeError("DATASETS_BUCKET is not set")
        self.datasets_dir = Path(datasets_dir)
        self.bucket = bucket
        self.prefix = prefix
        self.s3 = boto3.client("s3", region_name=AWS_REGION)

        # Ensure datasets directory exists
        self.datasets_dir.mkdir(parents=True, exist_ok=True)

    def get_local_file_info(self, filename: str) -> Optional[dict]:
        """
        Get local file info if it exists.

        Returns:
            Dict with 'mod_time' and 'size' if file exists, None otherwise
        """
        local_path = self.datasets_dir / filename
        if not local_path.exists():
            return None

        stat = local_path.stat()
        return {
            'mod_time': datetime.fromtimestamp(stat.st_mtime),
            'size': stat.st_size,
            'path': local_path
        }

    def needs_download(self, filename: str, remote_mod_time: datetime) -> tuple[bool, str]:
        """
        Check if file needs to be downloaded by comparing timestamps.

        Returns:
            (needs_download: bool, reason: str)
        """
        local_info = self.get_local_file_info(filename)

        if not local_info:
            return True, "not found"

        if remote_mod_time > local_info['mod_time']:
            return True, "remote is newer"

        return False, "up to date"

    def download_file(self, filename: str, repository: MongoRepository = None) -> bool:
        """
        Download a specific object from the S3 datasets bucket.

        Args:
            filename: Bare dataset filename (DB _id + ".h5ad"). The prefix is re-added here to form
                the S3 key; the local file keeps the bare filename.
            repository: MongoDB repository (unused, kept for compatibility)

        Returns:
            True if successful, False otherwise
        """
        s3_key = f"{self.prefix}{filename}"
        local_path = self.datasets_dir / filename
        # Download to a temp file first, then atomically rename into place.
        temp_path = local_path.with_suffix('.tmp')

        logger.info(f"Starting download of s3://{self.bucket}/{s3_key}")

        try:
            self.s3.download_file(self.bucket, s3_key, str(temp_path))
            temp_path.rename(local_path)

            size_mb = local_path.stat().st_size / (1024 * 1024)
            logger.info(f"Downloaded {filename} ({size_mb:.1f} MB)")

            return True

        except Exception as e:
            logger.error(f"Failed to download {filename}: {e}")
            capture(e, phase="download", dataset=filename.replace(".h5ad", ""))

            # Clean up temp file if it exists
            if temp_path.exists():
                temp_path.unlink()

            return False
