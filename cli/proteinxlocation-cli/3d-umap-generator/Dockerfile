# 3D UMAP Generator Service
# Processes h5ad files to generate 3D UMAP coordinates and attributes as zarr files
FROM continuumio/miniconda3:latest

ENV LC_ALL=C.UTF-8
ENV LANG=C.UTF-8
ENV PYTHONIOENCODING=utf-8

# Install required conda packages
RUN conda install -c conda-forge -c bioconda \
    python=3.10 \
    zarr \
    scanpy \
    anndata \
    pandas \
    numpy \
    watchdog \
    && conda clean -a

# Create working directories
WORKDIR /app
RUN mkdir -p /data/h5ad /data/umap-output

# Copy processing scripts
COPY anndata_to_zarr_umap.py /app/
COPY process_h5ad.py /app/

# Make scripts executable
RUN chmod +x /app/anndata_to_zarr_umap.py /app/process_h5ad.py

# Default command runs the file watcher
CMD ["python", "/app/process_h5ad.py"]
