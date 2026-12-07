# grassp portal

Browse spatial proteomics datasets, search proteins, and explore subcellular localizations with interactive 3D UMAPs.

> **Read the preprint:** Max Frank, ..., Manuel Leonetti, Duo Peng *et al.*, [grassp: A graph-based framework unifies subcellular proteomics across assays and studies](https://doi.org/10.64898/2026.11.23.768756)

The application uses Next.js 16, React 19, TypeScript, MongoDB, and the SDS design system. The Python importer synchronizes dataset metadata and generates files for the 3D viewer.

Publication copies are snapshots of selected revisions. They contain the application and importer; hosted deployment configuration is managed separately. A published copy records its source revision in `SNAPSHOT.json`.

## Prerequisites

Use Node.js 22 and the pnpm version declared in `package.json`. Docker with Compose is needed for the dataset-backed setup. Python and uv are needed only when running the importer outside Docker.

The 3D viewer is part of the application in `src/components/datasets/umap`. UI components use the published [Science Design System](https://github.com/chanzuckerberg/sci-components) package. See [third-party notices](THIRD_PARTY_NOTICES.md) for dependency licensing.

## Run with sample fixtures

This mode runs without MongoDB or downloaded datasets. It uses a small set of test fixtures; the 3D viewer needs separately generated UMAP files.

1. Install the application dependencies:

   ~~~sh
   pnpm install --frozen-lockfile
   ~~~

2. Start the application with fixtures:

   ~~~sh
   USE_DB_FIXTURES=true pnpm dev
   ~~~

3. Open [the local portal](http://localhost:3000).

## Run with datasets

1. Load the local environment:

   ~~~sh
   cp .env.example .envrc
   source .envrc
   ~~~

2. Start MongoDB, the importer, and the UMAP server:

   ~~~sh
   docker compose -f docker-compose.dev.yml up -d --build
   ~~~

3. Install dependencies and start the application:

   ~~~sh
   pnpm install --frozen-lockfile
   pnpm dev
   ~~~

4. Check importer progress:

   ~~~sh
   docker compose -f docker-compose.dev.yml logs -f cli
   ~~~

5. Open [the local portal](http://localhost:3000) after the importer finishes.

The importer downloads dataset files and reference annotations. The first run can take 30–60 minutes, depending on dataset size and network speed. MongoDB data persists in a Docker volume; downloaded datasets and generated UMAPs are stored in local directories.

The local database has no authentication. Use this setup on a trusted development machine.

Stop the services with:

~~~sh
docker compose -f docker-compose.dev.yml down
~~~

Add `-v` only when you intend to delete the local MongoDB volume.

## Configuration

| Variable | Purpose |
|---|---|
| `MONGODB_URI_READONLY` | Application database connection |
| `MONGODB_URI` | Importer database connection |
| `NEXT_PUBLIC_UMAP_BASE_URL` | Browser-accessible UMAP server URL, including the trailing slash |
| `USE_DB_FIXTURES` | Set to `true` to use sample fixtures |
| `EXTERNAL_APIS_PUBLIC` | Set to `true` to expose `/api/v1/` without an API key |

Next.js embeds `NEXT_PUBLIC_*` values in browser code at build time. Set them before `pnpm build`; never put secrets in these variables. Sentry and Plausible are optional and disabled when their configuration is absent.

To rebuild importer dependencies, run:

~~~sh
docker compose -f docker-compose.dev.yml up -d --build cli
~~~

To restart the importer after changing its mounted Python source, run:

~~~sh
docker compose -f docker-compose.dev.yml restart cli
~~~

See [the importer README](cli/proteinxlocation-cli/README.md) for manual imports.

## REST API

The REST API is served under `/api/v1/`.

| Endpoint | Purpose |
|---|---|
| `/datasets` and `/datasets/:datasetId` | Search datasets or retrieve dataset details |
| `/proteins?q=...` and `/proteins/:uniprotId` | Search proteins or retrieve protein details |
| `/proteins/:uniprotId/stats` | Protein annotation statistics |
| `/proteins/:uniprotId/localizations` | Protein localizations across datasets |
| `/filters` | Available filter values and ranges |

Set `EXTERNAL_APIS_PUBLIC=true` for local API exploration. Otherwise, configure `EXTERNAL_APIS_API_KEYS` and send an `Authorization: Bearer <api-key>` header. Without either configuration, the API returns 503.

~~~sh
curl 'http://localhost:3000/api/v1/proteins?q=TP53'
~~~

The MCP endpoint at `/mcp` (also served at `/api/mcp/mcp`) needs `Authorization: Bearer <MCP_API_TOKEN>` while Basic Auth is on. Without Basic Auth, it needs no token for `get_sample_data` and `run_aggregation`. `query_and_post` also needs `Authorization: Bearer <MCP_API_TOKEN>`. API-key configuration for `/api/v1/` does not configure MCP authentication.

## Checks

1. Run formatting and type checks:

   ~~~sh
   pnpm lint
   ~~~

2. Run the UMAP behavior tests:

   ~~~sh
   pnpm test
   ~~~

3. Build with fixtures:

   ~~~sh
   USE_DB_FIXTURES=true pnpm build
   ~~~

4. Start the fixture-backed build:

   ~~~sh
   USE_DB_FIXTURES=true pnpm start
   ~~~

5. In another terminal, run the browser tests:

   ~~~sh
   pnpm e2e
   ~~~

Browser tests require an installed Playwright Chromium browser. CI builds and tests the application with fixtures.

To use an existing Chrome installation for local tests, run `PLAYWRIGHT_CHANNEL=chrome pnpm e2e`.

## Citation

If you use the grassp portal in your research, please cite our preprint:

> Frank M, Vaid S, Bhave M, Awayan K, Clark M, McCarthy F, Truong J, DeFelice BC, Lima L, Januel C, Baltazar-Nunez R, Yu Z, Vangipuram M, Njoya L, Savy L, Itzhak DN, Elias JE, Leonetti MD, Peng D. **grassp: A graph-based framework unifies subcellular proteomics across assays and studies.** *bioRxiv* (2026). doi: [10.64898/2026.11.23.768756](https://doi.org/10.64898/2026.11.23.768756)

A BibTeX entry is in the [grassp README](https://github.com/czbiohub-sf/grassp#citation).

## Contributions and reporting

Read [CONTRIBUTING.md](CONTRIBUTING.md) before proposing changes to a publication snapshot.

This project follows the [Contributor Covenant](https://www.contributor-covenant.org/version/2/1/code_of_conduct/). See [the code of conduct](CODE_OF_CONDUCT.md) for reporting information.

Report vulnerabilities through the private channel described in [SECURITY.md](SECURITY.md). Do not disclose vulnerability details in public issues.

## License

The portal is licensed under the [MIT License](LICENSE.md).

Included dependencies have separate license obligations; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
