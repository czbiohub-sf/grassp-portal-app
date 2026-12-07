FROM continuumio/miniconda3:latest

ENV LC_ALL=C.UTF-8 LANG=C.UTF-8 PYTHONIOENCODING=utf-8

# Runs that import datasets need all reviewed UniProt entries; without a cache each of them
# re-downloads it, which can take 10+ min when rest.uniprot.org is slow and trips the Sentry cron
# monitor. The cache lives in the container fs, so a new pod starts empty and its first import run
# fills it.
ENV UNIPROT_CACHE_DIR=/app/uniprot-cache

# libgomp1: GNU OpenMP runtime scanpy/scikit-learn need at import (libgomp.so.1). It used to be
# pulled transitively by the conda stack, but that's non-deterministic (unpinned deps + :latest
# base) and a rebuild can drop it, breaking the 3D UMAP step. Install it explicitly so it can't.
RUN apt-get update && apt-get install -y nginx curl libgomp1 && rm -rf /var/lib/apt/lists/*

# anndata >= 0.12 (needs python >= 3.11) reads the encodings newer anndata
# releases write — notably the `null` uns encoding in the integrated-map h5ads.
# zarr stays on 2.x: zarr 3 removed DirectoryStore, which the 3D UMAP generator
# writes with, and writes the v3 format by default; grasspViz and the portal's
# 3D viewer both expect zarr v2.
RUN conda install -c conda-forge -c bioconda \
    python=3.12 "zarr>=2.18,<3" scanpy "anndata>=0.12" pandas numpy watchdog \
    && conda clean -a

RUN pip install --no-cache-dir \
    requests python-dotenv pydantic psutil python-dateutil httpx tqdm 'pymongo>=4.18.2' boto3 sentry-sdk

RUN mkdir -p /app/datasets /app/generated-3d-umaps

WORKDIR /app/cli/proteinxlocation-cli

COPY src/ ./src/
COPY 3d-umap-generator/anndata_to_zarr_umap.py /app/anndata_to_zarr_umap.py
COPY nginx.conf /etc/nginx/nginx.conf
COPY docker-entrypoint.sh /app/docker-entrypoint.sh

RUN chmod +x /app/docker-entrypoint.sh

CMD ["/app/docker-entrypoint.sh"]
