#!/usr/bin/env python3
"""
File watcher service that monitors h5ad files and processes them to generate 3D UMAP zarr files.
Runs continuously and processes new/modified h5ad files automatically.
"""

import os
import sys
import time
import subprocess
import logging
from pathlib import Path
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler


class H5ADHandler(FileSystemEventHandler):
    def __init__(self, input_dir, output_dir, logger=None):
        self.input_dir = Path(input_dir)
        self.output_dir = Path(output_dir)
        self.processing = set()  # Track files currently being processed
        self.logger = logger or logging.getLogger("h5ad-handler")
        
    def process_h5ad_file(self, h5ad_path):
        """Process a single h5ad file to generate 3D UMAP zarr files."""
        h5ad_path = Path(h5ad_path)
        
        # Skip if already processing this file
        if str(h5ad_path) in self.processing:
            return
            
        # Get filename without extension for output directory
        output_name = h5ad_path.stem
        output_path = self.output_dir / output_name
        
        self.logger.info(f"Processing {h5ad_path.name} -> {output_name}/")
        
        # Mark as processing
        self.processing.add(str(h5ad_path))
        
        try:
            # Create output directory
            output_path.mkdir(parents=True, exist_ok=True)
            
            # Define common attributes to extract (adjust as needed)
            # These are typical attributes found in protein localization datasets
            common_attrs = [
                "author_annotation", "hein2024_gt_component", "hein2024_component"
            ]
            
            # Build command to run the processing script
            cmd = [
                "python", "/app/anndata_to_zarr_umap.py",
                "--adata-file", str(h5ad_path),
                "--output-dir", str(output_path),
                "--attr-names"
            ] + common_attrs
            
            # Run the processing script
            result = subprocess.run(
                cmd, 
                capture_output=True, 
                text=True, 
                timeout=3600  # 1 hour timeout
            )
            
            if result.returncode == 0:
                self.logger.info(f"✓ Successfully processed {h5ad_path.name}")
                self.logger.info(f"  Output: {output_path}")
            else:
                self.logger.error(f"✗ Error processing {h5ad_path.name}")
                self.logger.error(f"  Error: {result.stderr}")
                
        except subprocess.TimeoutExpired:
            self.logger.error(f"✗ Timeout processing {h5ad_path.name} (exceeded 1 hour)")
        except Exception as e:
            self.logger.error(f"✗ Exception processing {h5ad_path.name}: {e}")
        finally:
            # Remove from processing set
            self.processing.discard(str(h5ad_path))
    
    def on_created(self, event):
        """Handle file creation events."""
        if event.is_directory:
            return
        self.on_modified(event)
    
    def on_modified(self, event):
        """Handle file modification events."""
        if event.is_directory:
            return
            
        file_path = Path(event.src_path)
        
        # Only process .h5ad files
        if file_path.suffix.lower() == '.h5ad':
            # Small delay to ensure file is fully written
            time.sleep(2)
            self.process_h5ad_file(file_path)


def process_existing_files(input_dir, output_dir, logger):
    """Process all existing h5ad files on startup."""
    input_path = Path(input_dir)
    handler = H5ADHandler(input_dir, output_dir, logger)
    
    logger.info("Processing existing h5ad files...")
    
    for h5ad_file in input_path.glob("*.h5ad"):
        output_name = h5ad_file.stem
        output_path = Path(output_dir) / output_name
        
        # Skip if output already exists and is newer than input
        if output_path.exists():
            coords_file = output_path / "coords.zarr"
            if coords_file.exists() and coords_file.stat().st_mtime > h5ad_file.stat().st_mtime:
                logger.info(f"⏭ Skipping {h5ad_file.name} (output up to date)")
                continue
        
        handler.process_h5ad_file(h5ad_file)


def setup_logging():
    """Set up logging to both file and console."""
    log_dir = Path("/var/log/umap")
    log_dir.mkdir(parents=True, exist_ok=True)
    
    # Configure logging
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        handlers=[
            logging.FileHandler(log_dir / "umap-generator.log"),
            logging.StreamHandler(sys.stdout)
        ]
    )
    return logging.getLogger("3d-umap-generator")


def main():
    input_dir = "/data/h5ad"
    output_dir = "/data/umap-output"
    
    # Set up logging
    logger = setup_logging()
    
    # Ensure directories exist
    Path(input_dir).mkdir(parents=True, exist_ok=True)
    Path(output_dir).mkdir(parents=True, exist_ok=True)
    
    logger.info("3D UMAP Generator Service Starting...")
    logger.info(f"Watching: {input_dir}")
    logger.info(f"Output: {output_dir}")
    
    # Process existing files first
    process_existing_files(input_dir, output_dir, logger)
    
    # Set up file watcher
    event_handler = H5ADHandler(input_dir, output_dir, logger)
    observer = Observer()
    observer.schedule(event_handler, input_dir, recursive=False)
    
    logger.info("Starting file watcher...")
    observer.start()
    
    try:
        while True:
            time.sleep(10)
            logger.info(f"Monitoring {input_dir} for h5ad files...")
    except KeyboardInterrupt:
        logger.info("Shutting down...")
        observer.stop()
    
    observer.join()


if __name__ == "__main__":
    main()
