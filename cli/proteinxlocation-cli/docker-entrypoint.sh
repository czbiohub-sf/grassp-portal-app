#!/bin/bash
set -e

mkdir -p /app/datasets /app/generated-3d-umaps
nginx

run_pipeline() {
    cd /app/cli/proteinxlocation-cli
    python -m src.main || echo "Dataset import failed"

    for h5ad_file in /app/datasets/*.h5ad; do
        [ -f "$h5ad_file" ] || continue
        dataset_name=$(basename "$h5ad_file" .h5ad)
        output_dir="/app/generated-3d-umaps/$dataset_name"

        if [ -d "$output_dir/coords.zarr" ] && \
           [ "$output_dir/coords.zarr" -nt "$h5ad_file" ]; then
            continue
        fi

        mkdir -p "$output_dir"
        python /app/anndata_to_zarr_umap.py \
            --adata-file "$h5ad_file" \
            --output-dir "$output_dir" \
            --attr-names author_annotation author_markers marker_lilley marker_christopher marker_geladaki marker_itzhak marker_villaneuva marker_hein2025 marker_hein2025_gt marker_christoforou \
            || echo "UMAP generation failed for $dataset_name"
    done
}

run_pipeline
while true; do
    sleep 300
    run_pipeline
done
