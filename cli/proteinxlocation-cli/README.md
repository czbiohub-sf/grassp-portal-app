# Dataset importer

Synchronize `.h5ad` datasets and import their metadata, proteins, and reference annotations into MongoDB.

The importer reads `.h5ad` files from an S3 bucket. It can remove database records for datasets that no longer exist in the bucket, but skips that step when a run would remove more than `MAX_STALE_DELETES` datasets (default 5). Use a local development database when testing imports.

## Run in Docker

From the repository root, set the bucket, export temporary AWS credentials, and start the container:

~~~sh
export DATASETS_BUCKET=my-datasets-bucket DATASETS_PREFIX=datasets/
eval "$(aws configure export-credentials --profile my-profile --format env)"
docker compose -f docker-compose.dev.yml up -d --build cli
docker compose -f docker-compose.dev.yml logs -f cli
~~~

The exported credentials expire; export them again and recreate the container when they do. The container imports datasets and generates 3D UMAP files every five minutes. Dataset files and generated UMAPs are mounted from the repository root. UMAPs are served at [the local UMAP server](http://localhost:3001/umaps/).

## Run a metadata import locally

Use Python 3.11 or later, uv, and a running local MongoDB instance.

1. Load the local database configuration from the repository root:

   ~~~sh
   source .envrc
   ~~~

2. Point the importer at a bucket and an AWS profile that can read it:

   ~~~sh
   export DATASETS_BUCKET=my-datasets-bucket DATASETS_PREFIX=datasets/ AWS_PROFILE=my-profile
   ~~~

3. Change to the importer directory:

   ~~~sh
   cd cli/proteinxlocation-cli
   ~~~

4. Synchronize and import datasets:

   ~~~sh
   uv run python -m src.main
   ~~~

To import only existing files in the root `datasets/` directory, use:

~~~sh
uv run python -m src.main --skip-sync
~~~

Add `--force` to re-import existing datasets. These manual commands import metadata; the Docker entrypoint also generates UMAP files.

## Configuration

`MONGODB_URI` and `DATASETS_BUCKET` are required. `DATASETS_PREFIX` optionally limits the importer to one folder in the bucket. AWS credentials come from the standard AWS sources, such as `AWS_PROFILE` or exported environment variables. `MAX_STALE_DELETES` sets how many datasets one run may remove (default 5). `UNIPROT_CACHE_DIR` optionally enables a local cache for reference annotations. `SENTRY_DSN` optionally enables error reporting; leave it unset for local development.

Dataset licensing and publication approval are separate from the code license.
