#!/usr/bin/env python3
"""
Simplified orchestrator for h5ad dataset synchronization and metadata import.
Uses atomic approach: either complete metadata is in MongoDB or file needs processing.
"""

import argparse
import os
import logging
from pathlib import Path
from datetime import datetime, timezone
import shutil
import anndata as ad

from .models import get_mongo_repository
from .dataset_scanner import DatasetScanner
from .h5ad_downloader import H5adDownloader
from .integrated_map_source import IntegratedMapSource, mongo_datetime
from .importer import H5adImporter, UniProtLoader
from .uniprot_downloader import download_uniprot_entries
from .orthology_downloader import ensure_orthology_file, load_orthology_data
from .integrated_maps_config import INTEGRATED_MAPS
from .telemetry import capture, init_sentry
from .constants import DATASETS_BUCKET, MAX_STALE_DELETES


def setup_logging():
    """Set up logging configuration."""
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s %(levelname)s: %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )
    return logging.getLogger(__name__)


def load_uniprot(logger) -> UniProtLoader:
    """Load UniProt entries for import enrichment, or an empty loader if the download fails."""
    logger.info("=== DOWNLOADING UNIPROT DATA ===")
    try:
        # Optional on-disk cache (set UNIPROT_CACHE_DIR) avoids re-downloading
        # the full UniProt JSON (~minutes) on every run.
        uniprot_cache_dir = os.getenv("UNIPROT_CACHE_DIR")
        # Download for common organisms (Human, Mouse, Yeast, Arabidopsis)
        uniprot_entries = download_uniprot_entries(
            taxids=[9606, 10090, 559292, 3702],
            timeout=300,
            cache_dir=uniprot_cache_dir,
        )
        logger.info("UniProt data loaded successfully")
        return UniProtLoader(entries=uniprot_entries)
    except Exception as e:
        logger.warning(f"Failed to download UniProt data: {e}")
        logger.warning("Continuing without UniProt metadata enrichment")
        capture(e, level="warning", phase="uniprot")
        return UniProtLoader()


def main():
    """Main entry point for simplified dataset synchronization and import."""
    parser = argparse.ArgumentParser(description="h5ad dataset sync and import")
    parser.add_argument(
        "--skip-sync",
        action="store_true",
        help="Skip remote dataset fetch; only import local .h5ad files",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-import all local .h5ad files even if already in the database",
    )
    parser.add_argument(
        "--skip-map-download",
        action="store_true",
        help="Skip downloading integrated-map h5ad files (use the local copy if present)",
    )
    args = parser.parse_args()

    logger = setup_logging()
    init_sentry()

    # Get project root directory (assumes we're in /cli/proteinxlocation-cli/src/)
    project_root = Path(__file__).parent.parent.parent.parent
    datasets_dir = project_root / "datasets"
    # Integrated maps live in a dedicated dir so PHASE 2's datasets glob and the
    # UMAP loop in docker-entrypoint.sh never pick them up.
    maps_dir = project_root / "integrated-maps"
    umap_output_dir = Path("/app/generated-3d-umaps")

    logger.info("Starting simplified h5ad dataset synchronization and import")
    logger.info(f"Datasets directory: {datasets_dir}")

    # Initialize MongoDB repository
    try:
        repository = get_mongo_repository()
        logger.info("Connected to MongoDB successfully")
    except Exception as e:
        logger.error(f"Failed to connect to MongoDB: {e}")
        logger.error("Ensure MONGODB_URI environment variable is set")
        capture(e, phase="connect")
        return 1

    # PHASE 0: ORTHOLOGY DATA - Import gene orthology mappings
    logger.info("=== PHASE 0: ORTHOLOGY DATA ===")
    try:
        # Check if orthologs already imported
        ortholog_count = repository.get_ortholog_count()
        if ortholog_count > 0:
            logger.info(f"Orthologs already imported ({ortholog_count:,} entries), skipping")
        else:
            logger.info("Importing orthology data...")

            # Ensure orthology file exists (download if needed)
            orthology_file = ensure_orthology_file(project_root / "cli" / "proteinxlocation-cli")

            if orthology_file:
                # Load and insert orthologs
                orthologs = list(load_orthology_data(orthology_file))
                logger.info(f"Inserting {len(orthologs):,} orthology mappings into MongoDB...")
                repository.bulk_insert_orthologs(orthologs)
                logger.info(f"Successfully imported {len(orthologs):,} orthology mappings")
            else:
                logger.warning("Failed to download orthology data, continuing without it")
    except Exception as e:
        logger.warning(f"Failed to import orthology data: {e}")
        logger.warning("Continuing without orthology mappings")
        capture(e, level="warning", phase="orthology")

    downloaded_count = 0
    delete_count = 0
    sync_error_count = 0
    remote_datasets = []
    downloaded_mod_times = {}

    try:
        if not args.skip_sync:
            # PHASE 1: SYNC - Download files that need updating
            logger.info("=== PHASE 1: SYNC ===")
            scanner = DatasetScanner()
            downloader = H5adDownloader(str(datasets_dir))
            remote_datasets = scanner.scan_remote_datasets()
            logger.info(f"Found {len(remote_datasets)} remote datasets")

            for dataset_file in remote_datasets:
                filename = dataset_file.name
                h5ad_name = filename.replace('.h5ad', '')
                remote_mod_time = dataset_file.mod_time

                try:
                    # Check if download is needed: newer version available, OR UMAP output incomplete
                    needs_db_update = repository.needs_update(h5ad_name, remote_mod_time)
                    umap_dir = umap_output_dir / h5ad_name
                    umap_incomplete = (
                        not (umap_dir / "coords.zarr").exists()
                        or not any(umap_dir.glob("attribute_*.zarr"))
                    )
                    if needs_db_update or umap_incomplete:
                        reason = "newer version available" if needs_db_update else "UMAP output incomplete"
                        logger.info(f"Downloading {filename} - {reason}")
                        success = downloader.download_file(filename, repository)
                        if success:
                            downloaded_count += 1
                            downloaded_mod_times[h5ad_name] = remote_mod_time
                        else:
                            sync_error_count += 1
                    else:
                        logger.info(f"Skipping {filename} - up to date")

                except Exception as e:
                    logger.error(f"Error syncing {filename}: {e}")
                    capture(e, phase="sync", dataset=h5ad_name)
                    sync_error_count += 1

            logger.info(f"Sync complete - {downloaded_count} downloaded, {sync_error_count} errors")
        else:
            logger.info("=== PHASE 1: SYNC (skipped via --skip-sync) ===")

        # PHASE 1.5: DELETE - Remove datasets no longer on remote
        if not args.skip_sync and remote_datasets:
            logger.info("=== PHASE 1.5: DELETE STALE DATASETS ===")

            remote_names = {d.name.replace('.h5ad', '') for d in remote_datasets}
            db_names = set(repository.get_all_dataset_names())
            stale_names = db_names - remote_names

            if len(stale_names) > MAX_STALE_DELETES:
                logger.warning(
                    f"=== PHASE 1.5: DELETE (skipped - {len(stale_names)} stale datasets exceeds "
                    f"MAX_STALE_DELETES={MAX_STALE_DELETES}, refusing to delete) ==="
                )
                capture(
                    RuntimeError(f"Refused to delete {len(stale_names)} stale datasets"),
                    level="warning",
                    phase="delete",
                )
            elif stale_names:
                logger.info(f"Found {len(stale_names)} stale datasets to delete: {sorted(stale_names)}")

                for h5ad_name in sorted(stale_names):
                    try:
                        db_deleted = repository.delete_dataset(h5ad_name)

                        local_file = datasets_dir / f"{h5ad_name}.h5ad"
                        if local_file.exists():
                            local_file.unlink()
                            logger.info(f"Deleted local file: {local_file}")

                        umap_dir = umap_output_dir / h5ad_name
                        if umap_dir.exists():
                            shutil.rmtree(umap_dir)
                            logger.info(f"Deleted UMAP directory: {umap_dir}")

                        if db_deleted:
                            delete_count += 1
                    except Exception as e:
                        logger.error(f"Failed to delete stale dataset {h5ad_name}: {e}")
                        capture(e, phase="delete", dataset=h5ad_name)
            else:
                logger.info("No stale datasets found")
        else:
            if args.skip_sync:
                logger.info("=== PHASE 1.5: DELETE (skipped via --skip-sync) ===")
            elif not remote_datasets:
                logger.warning("=== PHASE 1.5: DELETE (skipped - remote returned 0 datasets, refusing to delete) ===")

        # PHASE 2: PROCESS - Import metadata for local files not in database
        logger.info("=== PHASE 2: PROCESS ===")

        # Get all local h5ad files
        local_files = list(datasets_dir.glob("*.h5ad"))
        local_h5ad_names = [f.stem for f in local_files]
        logger.info(f"Found {len(local_files)} local h5ad files")

        # Get h5ad names already in database
        db_h5ad_names = set(repository.get_all_dataset_names())
        logger.info(f"Found {len(db_h5ad_names)} datasets in MongoDB")

        # Find files that need processing
        files_to_process = []
        for h5ad_file in local_files:
            h5ad_name = h5ad_file.stem

            # Check if we need to process this file
            if h5ad_name not in db_h5ad_names or args.force:
                # Only a file downloaded this run is known to match the remote mod time.
                # Storing None for the rest makes needs_update re-download them next run.
                files_to_process.append((h5ad_file, h5ad_name, downloaded_mod_times.get(h5ad_name)))
            else:
                # Check if remote version is newer
                remote_dataset = next((d for d in remote_datasets if d.name == h5ad_file.name), None)
                if remote_dataset and repository.needs_update(h5ad_name, remote_dataset.mod_time):
                    # If the download failed, the local file is still the old version; storing None
                    # makes the next run retry the download instead of marking it current.
                    files_to_process.append((h5ad_file, h5ad_name, downloaded_mod_times.get(h5ad_name)))

        import_success_count = 0
        import_error_count = 0

        if not files_to_process:
            logger.info("No files need processing - all up to date")
        else:
            logger.info(f"Processing {len(files_to_process)} files")
            # Only imports use UniProt, so runs with nothing to import never load it.
            importer = H5adImporter(repository, load_uniprot(logger))

            for h5ad_file, h5ad_name, remote_mod_time in files_to_process:
                try:
                    logger.info(f"Processing {h5ad_name}")

                    # Load AnnData in backed mode: the importer only reads obs/var/uns,
                    # never the .X matrix, so we avoid materializing it into memory.
                    adata = ad.read_h5ad(h5ad_file, backed='r')
                    try:
                        logger.info(f"Loaded {h5ad_name}: {adata.n_obs} proteins x {adata.n_vars} samples")

                        # Import all metadata atomically
                        success = importer.import_all_metadata(adata, h5ad_name, remote_mod_time)

                        if success:
                            logger.info(f"Successfully processed {h5ad_name}")
                            import_success_count += 1
                        else:
                            import_error_count += 1
                    finally:
                        # Backed mode keeps the HDF5 file handle open; release it.
                        if getattr(adata, "isbacked", False) and adata.file is not None:
                            adata.file.close()

                except Exception as e:
                    logger.error(f"Error processing {h5ad_name}: {e}")
                    capture(e, phase="process", dataset=h5ad_name)
                    import_error_count += 1

        logger.info(f"Processing complete - {import_success_count} successful, {import_error_count} errors")

        # PHASE 3: INTEGRATED MAPS - Import per-organism consensus map annotations.
        # Each map is one object outside the datasets listing, checked even under
        # --skip-sync. --skip-map-download (or no bucket, as in local dev) uses the
        # local copy instead.
        logger.info("=== PHASE 3: INTEGRATED MAPS ===")
        maps_dir.mkdir(parents=True, exist_ok=True)
        use_bucket = bool(DATASETS_BUCKET) and not args.skip_map_download
        map_source = IntegratedMapSource() if use_bucket else None
        # Its own importer: Phase 2 only builds one when a dataset needs processing,
        # and reading a map's annotations needs no UniProt data.
        map_importer = H5adImporter(repository)
        for config in INTEGRATED_MAPS:
            map_id = config["map_id"]
            local_path = maps_dir / Path(config["s3_key"]).name

            try:
                # The source version is the object's LastModified (or the local
                # file's mtime), in Mongo's millisecond precision so it compares
                # equal to the stored value on the next 5-minute loop.
                if map_source:
                    source_mod_time = map_source.last_modified(config["s3_key"])
                    if source_mod_time is None:
                        logger.warning(
                            f"Integrated map '{map_id}' is not in s3://{DATASETS_BUCKET}/{config['s3_key']}, skipping"
                        )
                        continue
                elif local_path.exists():
                    source_mod_time = mongo_datetime(
                        datetime.fromtimestamp(local_path.stat().st_mtime, tz=timezone.utc)
                    )
                else:
                    logger.warning(f"Integrated map '{map_id}' not present at {local_path}, skipping")
                    continue

                stored_mod_time = repository.get_integrated_map_source_mod_time(map_id)
                up_to_date = stored_mod_time == source_mod_time and not args.force

                # The 3D UMAP step reads the map file from disk. A restarted
                # importer starts with an empty disk while the database still says
                # the map is current, so fetch the file again whenever it is gone
                # and its UMAP output is missing (as Phase 1 does for datasets).
                umap_dir = umap_output_dir / local_path.stem
                umap_incomplete = (
                    not (umap_dir / "coords.zarr").exists()
                    or not any(umap_dir.glob("attribute_*.zarr"))
                )
                needs_file = map_source is not None and (
                    not up_to_date or (umap_incomplete and not local_path.exists())
                )
                if needs_file:
                    if up_to_date:
                        logger.info(
                            f"Integrated map '{map_id}' is up to date but its 3D UMAP "
                            "output is missing; downloading the file again"
                        )
                    if not map_source.download(config["s3_key"], local_path):
                        continue

                if up_to_date:
                    logger.info(f"Integrated map '{map_id}' up to date, skipping import")
                    continue

                adata = ad.read_h5ad(local_path, backed='r')
                try:
                    docs = map_importer.import_integrated_map(adata, config, source_mod_time)
                    repository.replace_integrated_map(
                        map_id, docs, source_mod_time,
                        protein_total=int(adata.obs_names.nunique()),
                    )
                    logger.info(f"Imported integrated map '{map_id}': {len(docs)} annotations")
                finally:
                    if getattr(adata, "isbacked", False) and adata.file is not None:
                        adata.file.close()

            except Exception as e:
                logger.error(f"Failed to import integrated map '{map_id}': {e}")
                capture(e, phase="integrated_map", map_id=map_id)

        # Ensure Atlas Search indexes exist after import (in case DB was freshly created)
        logger.info("Ensuring Atlas Search index for protein search...")
        if repository.ensure_protein_search_index():
            logger.info("Atlas Search protein index is ready")
        else:
            logger.warning("Atlas Search protein index could not be created - search will use regex fallback")

        logger.info("Ensuring Atlas Search index for dataset search...")
        if repository.ensure_dataset_search_index():
            logger.info("Atlas Search dataset index is ready")
        else:
            logger.warning("Atlas Search dataset index could not be created - dataset search will not work")

        # FINAL SUMMARY
        total_errors = sync_error_count + import_error_count
        logger.info(f"=== FINAL SUMMARY ===")
        logger.info(f"Sync: {downloaded_count} downloaded, {sync_error_count} errors")
        logger.info(f"Deleted: {delete_count} stale datasets")
        logger.info(f"Processing: {import_success_count} successful, {import_error_count} errors")
        logger.info(f"Total errors: {total_errors}")

        return 0 if total_errors == 0 else 1

    except Exception as e:
        logger.error(f"Pipeline failed: {e}")
        capture(e, phase="pipeline")
        return 1


if __name__ == "__main__":
    exit(main())