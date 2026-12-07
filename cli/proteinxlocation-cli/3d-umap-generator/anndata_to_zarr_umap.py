#!/usr/bin/env python3
"""
Script to process AnnData objects and save coordinates and attributes as zarr files.
Create the environment with:
conda create -n adtoum python zarr scanpy
"""

import argparse
import json
import os
import shutil
import sys
from pathlib import Path
import zarr
import numpy as np
import anndata as ad
import scanpy as sc


import pandas as pd
from matplotlib import colors as mcolors


def obs_color_mapping(adata, obs_col: str, include_nan: bool = True):
    """
    Return a dict mapping values in `adata.obs[obs_col]` to plotting colors.

    Behavior:
    - If `adata.uns[f"{obs_col}_colors"]` exists and matches the categories, use it.
    - Otherwise, ask Scanpy to generate its standard categorical palette.
    - Missing values are handled like Scanpy plotting: light gray.

    Returns
    -------
    dict
        Mapping from category -> hex color (6-digit, no alpha).
        If `include_nan=True`, also includes `np.nan: <lightgray hex>`.
    """
    if obs_col not in adata.obs:
        raise KeyError(f"{obs_col!r} not found in adata.obs")

    s = adata.obs[obs_col]

    # Scanpy categorical plotting logic is based on categorical dtype
    if not isinstance(s.dtype, pd.CategoricalDtype):
        s = s.astype("category")

    categories = list(s.cat.categories)
    uns_key = f"{obs_col}_colors"

    # Start from stored colors if present and long enough
    colors_list = adata.uns.get(uns_key, None)
    if colors_list is not None and len(colors_list) >= len(categories):
        colors_list = list(colors_list[: len(categories)])
    else:
        # Ask Scanpy to assign its default categorical palette
        # Function name changed across Scanpy versions.
        try:
            from scanpy.plotting._utils import set_default_colors_for_categorical_obs
        except ImportError:
            from scanpy.plotting._utils import (
                _set_default_colors_for_categorical_obs as set_default_colors_for_categorical_obs,
            )

        # Work on a shallow copy so we don't mutate the caller's adata
        ad = adata.copy()
        ad.obs[obs_col] = s
        set_default_colors_for_categorical_obs(ad, obs_col)
        colors_list = list(ad.uns[uns_key][: len(categories)])

    # Only use 6-digit hex codes (drop alpha if present)
    def six_hex(col):
        hexcode = mcolors.to_hex(col, keep_alpha=False)
        if len(hexcode) == 9:  # Remove #RRGGBBAA (shouldn't happen if keep_alpha=False)
            return "#" + hexcode[1:7]
        return hexcode

    mapping = {
        cat: six_hex(col) for cat, col in zip(categories, colors_list, strict=True)
    }

    # Scanpy plotting handles missing values separately via na_color="lightgray"
    if include_nan:
        if any(s.isna()):
            mapping["nan"] = "#d3d3d3"  # Already 6-digit

    return mapping

def swap_into_place(staged: Path, final: Path):
    """Replace `final` with `staged`: two renames, so readers never see a partial set."""
    old = final.with_name(final.name + ".old")
    if old.exists():
        shutil.rmtree(old)
    if final.exists():
        final.rename(old)
    staged.rename(final)
    if old.exists():
        shutil.rmtree(old)


def main():
    # This file is copied standalone into /app by the Dockerfile, so it can't import
    # src.telemetry. Unlike the import pipeline it lets exceptions escape, so a plain init is
    # enough — the SDK's excepthook reports the traceback. No-op when SENTRY_DSN is unset.
    if os.getenv("SENTRY_DSN"):
        import sentry_sdk

        sentry_sdk.init(release=os.getenv("__ARGUS_APP_REVISION_SHORT"), send_default_pii=False)
        sentry_sdk.set_tag("service", "cli-umap")

    parser = argparse.ArgumentParser(
        description="Process AnnData file and save coordinates and attributes as zarr files"
    )

    parser.add_argument(
        "--adata-file",
        "-i",
        required=True,
        type=str,
        help="Path to the input AnnData h5ad file",
    )

    parser.add_argument(
        "--output-dir",
        "-o",
        required=True,
        type=str,
        help="Output directory for zarr files",
    )

    parser.add_argument(
        "--attr-names",
        "-a",
        required=True,
        nargs="+",
        help="List of attribute names to process (space-separated)",
    )

    parser.add_argument(
        "--name-column",
        "-n",
        type=str,
        default="gene_symbol",
        help="Column in adata.obs to use for point names/gene names (default: gene_symbol)",
    )

    parser.add_argument(
        "--min-dist",
        type=float,
        default=0.1,
        help="Minimum distance parameter for UMAP (default: 0.1)",
    )

    parser.add_argument(
        "--n-components",
        type=int,
        default=3,
        help="Number of UMAP components (default: 3)",
    )

    parser.add_argument(
        "--unclassified-color",
        type=str,
        default="#3a3a3a",
        help=(
            "Hex color to force on any category whose name is 'unclassified' "
            "(case-insensitive). Overrides the color Scanpy/AnnData would "
            "otherwise assign (typically #bebebe), which blooms into a glaring "
            "cloud on the 3D viewer's black background. Pass an empty string "
            "to keep the upstream color."
        ),
    )

    args = parser.parse_args()

    # Validate input file exists
    if not os.path.exists(args.adata_file):
        print(f"Error: Input file '{args.adata_file}' does not exist")
        sys.exit(1)

    # Everything is written to a sibling staging directory and swapped in at the end.
    # A failed run leaves the previous complete output in place, which the entrypoint
    # retries because its coords.zarr stays older than the h5ad. Viewers never load a
    # half-written set, and attributes the file no longer carries don't linger.
    final_path = Path(args.output_dir)
    output_path = final_path.with_name(final_path.name + ".partial")
    if output_path.exists():
        shutil.rmtree(output_path)
    output_path.mkdir(parents=True)

    print(f"Reading AnnData file: {args.adata_file}")
    adata = ad.read_h5ad(args.adata_file)

    # Use precomputed 3D UMAP if available, otherwise compute it
    if "X_umap3D" in adata.obsm:
        precomputed = adata.obsm["X_umap3D"]
        if precomputed.shape == (adata.shape[0], 3):
            print("Using precomputed X_umap3D from adata.obsm")
            coords_3d = precomputed
        else:
            print(f"Warning: X_umap3D has unexpected shape {precomputed.shape}, expected ({adata.shape[0]}, 3). Computing UMAP instead.")
            adata3d = sc.tl.umap(adata, min_dist=args.min_dist, n_components=args.n_components, copy=True)
            coords_3d = adata3d.obsm["X_umap"]
    else:
        print(f"Computing {args.n_components}D UMAP with min_dist={args.min_dist}")
        adata3d = sc.tl.umap(adata, min_dist=args.min_dist, n_components=args.n_components, copy=True)
        coords_3d = adata3d.obsm["X_umap"]

    # Save coordinates (flattened format for compatibility)
    print(f"Saving coordinates to {output_path}/coords.zarr")
    # coords_3d shape: (n_cells, 3)

    # Center the coordinates around the origin
    print("Centering coordinates around origin...")
    centroid = coords_3d.mean(axis=0)
    coords_centered = coords_3d - centroid

    # Optional: Report the bounds for debugging
    min_bounds = coords_centered.min(axis=0)
    max_bounds = coords_centered.max(axis=0)
    print(f"  Centered bounds: X[{min_bounds[0]:.2f}, {max_bounds[0]:.2f}], Y[{min_bounds[1]:.2f}, {max_bounds[1]:.2f}], Z[{min_bounds[2]:.2f}, {max_bounds[2]:.2f}]")

    coords_flattened = coords_centered.flatten().astype("float32")  # Shape: (n_cells * 3,)
    zarr.save(f"{output_path}/coords.zarr", coords_flattened)

    # Save point names (gene names) as JSON
    if args.name_column and args.name_column in adata.obs.columns:
        names_path = f"{output_path}/names.json"
        print(f"Saving point names from '{args.name_column}' to {names_path}")
        names = [str(v) for v in adata.obs[args.name_column]]
        with open(names_path, "w") as f:
            json.dump(names, f)
        print(f"  Saved {len(names)} names")
    elif args.name_column:
        print(f"Warning: Name column '{args.name_column}' not found in adata.obs, skipping names.json")

    # Save attributes
    print(f"Processing {len(args.attr_names)} attributes...")
    for attr_name in args.attr_names:
        if attr_name not in adata.obs.columns:
            print(
                f"Warning: Attribute '{attr_name}' not found in adata.obs, skipping..."
            )
            continue

        print(f"  Processing attribute: {attr_name}")
        # Missing values become the literal "nan" the curated maps already use for
        # them. Without this, a column holding real NaN crashes below: NaN never
        # equals itself, so uniqueValues.index(nan) raises even when NaN is listed.
        dataFrameColumn = adata.obs[attr_name]
        dataFrameColumn = dataFrameColumn.astype(object).where(
            dataFrameColumn.notna(), "nan"
        )
        outputZarr = f"{output_path}/attribute_{attr_name}.zarr"

        store = zarr.DirectoryStore(outputZarr)
        z = zarr.create(shape=(adata.n_obs,), dtype="i4", store=store)

        # Find the unique values in dataFrameColumn
        uniqueValues = dataFrameColumn.unique()
        # Turn it into a list so we can easily find the index of a value
        uniqueValues = list(uniqueValues)

        # Fill z with the indexes of the uniqueValues
        for i, value in enumerate(dataFrameColumn):
            z[i] = uniqueValues.index(value)

        # Convert uniqueValues to strings before storing in attributes
        # This is the case when the attribute is a number
        string_uniqueValues = [str(val) for val in uniqueValues]
        # Fill z.attrs["map"] with string version of uniqueValues
        z.attrs["map"] = string_uniqueValues
        color_dict = obs_color_mapping(adata, attr_name)
        if args.unclassified_color:
            for key in list(color_dict.keys()):
                if key.lower() == "unclassified":
                    color_dict[key] = args.unclassified_color
        z.attrs["colors"] = [color_dict[s] for s in string_uniqueValues]

        print(f"    Saved {len(uniqueValues)} unique values: {string_uniqueValues}")

    swap_into_place(output_path, final_path)
    print(f"Processing complete! Output saved to: {final_path}")


if __name__ == "__main__":
    main()