#!/usr/bin/env python3
"""
Create MongoDB Atlas Search indexes for protein and dataset searching.

Usage:
    cd cli/proteinxlocation-cli && uv run python -m src.create_search_index
"""

import logging

from .models import get_mongo_repository


def setup_logging():
    """Set up logging configuration."""
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s %(levelname)s: %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )
    return logging.getLogger(__name__)


def main():
    """Create the Atlas Search index."""
    logger = setup_logging()

    logger.info("Connecting to MongoDB...")
    try:
        repository = get_mongo_repository()
        logger.info("Connected to MongoDB successfully")
    except Exception as e:
        logger.error(f"Failed to connect to MongoDB: {e}")
        logger.error("Ensure MONGODB_URI environment variable is set")
        return 1

    logger.info("Creating Atlas Search index for protein search...")
    if repository.ensure_protein_search_index():
        logger.info("Atlas Search protein index is ready")
    else:
        logger.error("Failed to create Atlas Search protein index")
        return 1

    logger.info("Creating Atlas Search index for dataset search...")
    if repository.ensure_dataset_search_index():
        logger.info("Atlas Search dataset index is ready")
    else:
        logger.error("Failed to create Atlas Search dataset index")
        return 1

    return 0


if __name__ == "__main__":
    exit(main())
