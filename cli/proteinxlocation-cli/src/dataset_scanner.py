#!/usr/bin/env python3
"""
Dataset scanner: lists available h5ad files from the private S3 datasets bucket.
Uses IRSA-provided credentials (in-cluster) via boto3.
"""

import logging
from datetime import datetime, timezone
from typing import List

import boto3

from .constants import AWS_REGION, DATASETS_BUCKET, DATASETS_PREFIX


logger = logging.getLogger(__name__)


class DatasetFile:
    """Represents a dataset file with metadata."""

    def __init__(self, name: str, size: int, mod_time: datetime):
        self.name = name
        self.size = size
        # The DB stores naive UTC times; S3 returns tz-aware ones.
        if mod_time.tzinfo is not None:
            mod_time = mod_time.astimezone(timezone.utc).replace(tzinfo=None)
        self.mod_time = mod_time

    def __repr__(self):
        return f"<DatasetFile(name='{self.name}', size={self.size}, mod_time='{self.mod_time}')>"


class DatasetScanner:
    """Lists all available h5ad files in the S3 datasets bucket."""

    def __init__(self, bucket: str = DATASETS_BUCKET, prefix: str = DATASETS_PREFIX):
        if not bucket:
            raise RuntimeError("DATASETS_BUCKET is not set")
        self.bucket = bucket
        self.prefix = prefix
        self.s3 = boto3.client("s3", region_name=AWS_REGION)

    def scan_remote_datasets(self) -> List[DatasetFile]:
        """
        List dataset files in the bucket.

        Returns:
            List of DatasetFile objects
        """
        logger.info(f"Scanning datasets in s3://{self.bucket}/{self.prefix}")

        datasets: List[DatasetFile] = []
        try:
            paginator = self.s3.get_paginator("list_objects_v2")
            # Delimiter limits the listing to direct children of the prefix: the local datasets dir is
            # flat and the import phase only reads its top level.
            for page in paginator.paginate(Bucket=self.bucket, Prefix=self.prefix, Delimiter="/"):
                for obj in page.get("Contents", []):
                    name = obj["Key"][len(self.prefix):]
                    if not name.endswith(".h5ad"):
                        continue
                    datasets.append(
                        DatasetFile(
                            name=name,
                            size=obj["Size"],
                            mod_time=obj["LastModified"],
                        )
                    )

            logger.info(f"Found {len(datasets)} h5ad datasets in s3://{self.bucket}")
            return datasets

        except Exception as e:
            logger.error(f"Failed to scan datasets in s3://{self.bucket}: {e}")
            raise
