#!/usr/bin/env python3
"""
Integrated-map h5ads live in the datasets bucket at fixed keys outside the `datasets/` prefix.
The map is about 100 MB, so it's downloaded only when its S3 object changes.
"""

import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import boto3
from botocore.exceptions import ClientError

from .constants import AWS_REGION, DATASETS_BUCKET
from .telemetry import capture


logger = logging.getLogger(__name__)


def mongo_datetime(value: datetime) -> datetime:
    """Naive UTC truncated to milliseconds: what pymongo hands back after a round trip.

    Comparing a fresh timestamp with a stored one only works in this form.
    """
    if value.tzinfo is not None:
        value = value.astimezone(timezone.utc).replace(tzinfo=None)
    return value.replace(microsecond=value.microsecond // 1000 * 1000)


class IntegratedMapSource:
    def __init__(self, bucket: str = DATASETS_BUCKET):
        if not bucket:
            raise RuntimeError("DATASETS_BUCKET is not set")
        self.bucket = bucket
        self.s3 = boto3.client("s3", region_name=AWS_REGION)

    def last_modified(self, key: str) -> Optional[datetime]:
        """The object's LastModified, or None if the bucket doesn't have it."""
        try:
            head = self.s3.head_object(Bucket=self.bucket, Key=key)
        except ClientError as e:
            if e.response.get("Error", {}).get("Code") in ("404", "NoSuchKey", "NotFound"):
                return None
            raise
        return mongo_datetime(head["LastModified"])

    def download(self, key: str, local_path: Path) -> bool:
        """Download to a temp file, then rename into place. Returns False on failure."""
        local_path.parent.mkdir(parents=True, exist_ok=True)
        temp_path = local_path.with_suffix(".tmp")
        logger.info(f"Starting download of s3://{self.bucket}/{key}")
        try:
            self.s3.download_file(self.bucket, key, str(temp_path))
            temp_path.rename(local_path)
            size_mb = local_path.stat().st_size / (1024 * 1024)
            logger.info(f"Downloaded {local_path.name} ({size_mb:.1f} MB)")
            return True
        except Exception as e:
            logger.error(f"Failed to download s3://{self.bucket}/{key}: {e}")
            capture(e, phase="download", dataset=local_path.stem)
            if temp_path.exists():
                temp_path.unlink()
            return False
