#!/usr/bin/env python3
"""
MongoDB H5AD metadata importer for extracting data from AnnData objects into MongoDB documents.
"""

import logging
import re
from datetime import datetime
from typing import Any, Optional, List, Dict, Tuple
import anndata as ad
import pandas as pd

from .models import DatasetDocument, PublicationData, ProteinData, SampleData, MongoRepository, UniProtMetadata
from .integrated_maps_config import IntegratedMapAnnotationConfig, IntegratedMapConfig
from .telemetry import capture


logger = logging.getLogger(__name__)

# Obs columns that can fill a protein's `universal_compartment`, as
# (label column, confidence column) in priority order. The first label column
# an object carries wins.
UNIVERSAL_ANNOTATION_COLUMNS = [
    # grassp >= 0.8.0, every species: independent diffusion seeded with the
    # coarse UniProt vocabulary. The portal's wordcloud and tissue dot plot show
    # the same annotation.
    ('ind_diff_uniprot_coarse', 'ind_diff_uniprot_coarse_probability'),
    # Objects built before grassp 0.8.0.
    ('harmonized_annotation_propagated', 'harmonized_annotation_propagated_probability'),
    ('consensus_annotation', 'universal_compartment_confidence'),
]

# Compartments are separated by these characters (comma / slash / underscore, or a
# spaced hyphen); a plain hyphen or space inside a compartment does not start a new one.
_COMPARTMENT_SEP = re.compile(r'[,/_]| -|- ')
_TOKEN = re.compile(r'[A-Za-z0-9]+|[^A-Za-z0-9]+')


def harmonize_author_compartment(value: str) -> str:
    """Unify the capitalization of author-supplied compartment annotations.

    Structural, no hardcoded vocabulary: each compartment (split on the separators
    above) is rendered in sentence case, except tokens that are <=3 letters AND written
    all-caps in the source, which are treated as acronyms/subunits and kept uppercase
    (e.g. ``ER``, ``PM``, ``RNA``, ``40S``, ``60S``). Punctuation and structure are
    preserved; only letter case changes. Examples::

        "Endoplasmic Reticulum"  -> "Endoplasmic reticulum"
        "NUCLEUS/CHROMATIN"      -> "Nucleus/Chromatin"
        "Er"                     -> "ER"
        "40S/60S Ribosome"       -> "40S/60S ribosome"
    """
    out: List[str] = []
    first = True
    for part in _TOKEN.findall(value):
        if part.isalnum():
            if len(part) <= 3 and part.isupper():  # short + all-caps => acronym / subunit
                out.append(part)
            else:
                low = part.lower()
                out.append(low[:1].upper() + low[1:] if first else low)
            first = False
        else:
            out.append(part)
            if _COMPARTMENT_SEP.search(part):
                first = True
    return ''.join(out)


class UniProtLoader:
    """Loads UniProt data (parsed from the UniProt JSON API) for protein enrichment."""

    # Feature type -> TSV-style abbreviation used when serialising features
    _FEATURE_ABBREV = {
        "Transmembrane": "TRANSMEM",
        "Topological domain": "TOPO_DOM",
        "Intramembrane": "INTRAMEM",
    }

    def __init__(self, entries: Optional[List[Dict[str, Any]]] = None):
        self.uniprot_data: Dict[str, UniProtMetadata] = {}
        self.logger = logging.getLogger(self.__class__.__name__)

        if entries is not None:
            self._load_from_entries(entries)
        else:
            self.logger.warning("No UniProt data source provided, proteins will not have UniProt metadata")

    def _load_from_entries(self, entries: List[Dict[str, Any]]):
        """Load UniProt data from a list of JSON entry dicts (from the UniProt JSON API)."""
        try:
            self.logger.info(f"Loading UniProt data from JSON ({len(entries)} entries)")

            for entry in entries:
                accession = entry.get("primaryAccession")
                if not accession:
                    continue

                organism = entry.get("organism") or {}
                sequence = entry.get("sequence") or {}
                genes = entry.get("genes") or []

                metadata: UniProtMetadata = {
                    "protein_name": self._format_protein_name(entry.get("proteinDescription")),
                    "gene_names": self._format_gene_names(genes),
                    "gene_primary": self._format_gene_primary(genes),
                    "organism_name": organism.get("scientificName"),
                    "organism_id": organism.get("taxonId"),
                    "length": sequence.get("length"),
                    "mass": sequence.get("molWeight"),
                    "sequence": sequence.get("value"),
                    "cc_subcellular_location": self._format_subcellular_location(entry.get("comments") or []),
                    "subcellular_locations": self._extract_subcellular_locations(entry.get("comments") or []),
                    "function": self._format_function(entry.get("comments") or []),
                    "ft_transmem": self._format_features(entry.get("features") or [], "Transmembrane"),
                    "ft_topo_dom": self._format_features(entry.get("features") or [], "Topological domain"),
                    "ft_intramem": self._format_features(entry.get("features") or [], "Intramembrane"),
                    "reviewed": self._reviewed_from_entry_type(entry.get("entryType")),
                    "entry_name": entry.get("uniProtkbId"),
                    "ensembl_gene_id": self._extract_ensembl_gene_id(entry.get("uniProtKBCrossReferences") or []),
                }

                self.uniprot_data[accession] = metadata

            self.logger.info(f"Loaded {len(self.uniprot_data)} UniProt entries")

        except Exception as e:
            self.logger.error(f"Failed to load UniProt data from JSON entries: {e}")

    @staticmethod
    def _reviewed_from_entry_type(entry_type: Optional[str]) -> Optional[bool]:
        if not entry_type:
            return None
        et = entry_type.lower()
        if "unreviewed" in et:
            return False
        if "reviewed" in et:
            return True
        return None

    @staticmethod
    def _format_function(comments: List[Dict[str, Any]]) -> Optional[str]:
        """Join all FUNCTION comment texts into a single paragraph."""
        parts: List[str] = []
        for c in comments:
            if c.get("commentType") != "FUNCTION":
                continue
            for t in c.get("texts") or []:
                v = t.get("value")
                if v:
                    parts.append(v)
        if not parts:
            return None
        return " ".join(parts)

    @staticmethod
    def _format_protein_name(desc: Optional[Dict[str, Any]]) -> Optional[str]:
        """Return only the recommended full name from proteinDescription."""
        if not desc:
            return None
        rec = desc.get("recommendedName") or {}
        return (rec.get("fullName") or {}).get("value")

    @staticmethod
    def _format_gene_primary(genes: List[Dict[str, Any]]) -> Optional[str]:
        """Mirror TSV "Gene Names (primary)" — semicolon-separated primary gene names."""
        primaries = []
        for g in genes:
            name = (g.get("geneName") or {}).get("value")
            if name:
                primaries.append(name)
        if not primaries:
            return None
        return "; ".join(primaries)

    @staticmethod
    def _format_gene_names(genes: List[Dict[str, Any]]) -> Optional[str]:
        """Mirror TSV "Gene Names" — space-separated primary name + synonyms + ordered loci + ORF names."""
        parts: List[str] = []
        for g in genes:
            name = (g.get("geneName") or {}).get("value")
            if name:
                parts.append(name)
            for bucket in ("synonyms", "orderedLocusNames", "orfNames"):
                for item in g.get(bucket) or []:
                    v = item.get("value")
                    if v:
                        parts.append(v)
        if not parts:
            return None
        return " ".join(parts)

    @classmethod
    def _format_features(cls, features: List[Dict[str, Any]], feature_type: str) -> Optional[str]:
        """Serialize features of a given type into a TSV-like string."""
        abbrev = cls._FEATURE_ABBREV.get(feature_type, feature_type.upper().replace(" ", "_"))
        chunks: List[str] = []
        for f in features:
            if f.get("type") != feature_type:
                continue
            loc = f.get("location") or {}
            start = (loc.get("start") or {}).get("value")
            end = (loc.get("end") or {}).get("value")
            if start is not None and end is not None:
                span = f"{start}..{end}"
            elif start is not None:
                span = str(start)
            else:
                span = ""
            piece = f"{abbrev} {span}".strip()
            description = f.get("description")
            if description:
                piece += f'; /note="{description}"'
            chunks.append(piece)
        if not chunks:
            return None
        return "; ".join(chunks)

    @staticmethod
    def _extract_subcellular_locations(comments: List[Dict[str, Any]]) -> Optional[List[str]]:
        """Distinct subcellular location values from SUBCELLULAR LOCATION comments."""
        seen = set()
        result: List[str] = []
        for c in comments:
            if c.get("commentType") != "SUBCELLULAR LOCATION":
                continue
            for loc_entry in c.get("subcellularLocations") or []:
                v = (loc_entry.get("location") or {}).get("value")
                if v and v not in seen:
                    seen.add(v)
                    result.append(v)
        return result or None

    @staticmethod
    def _extract_ensembl_gene_id(xrefs: List[Dict[str, Any]]) -> Optional[str]:
        """First Ensembl GeneId xref, version suffix stripped."""
        for x in xrefs:
            if x.get("database") != "Ensembl":
                continue
            for p in x.get("properties") or []:
                if p.get("key") == "GeneId":
                    v = p.get("value")
                    if v:
                        return v.split(".", 1)[0]
        return None

    @staticmethod
    def _format_subcellular_location(comments: List[Dict[str, Any]]) -> Optional[str]:
        """Serialize SUBCELLULAR LOCATION comments into a TSV-like string."""
        chunks: List[str] = []
        for c in comments:
            if c.get("commentType") != "SUBCELLULAR LOCATION":
                continue
            locs: List[str] = []
            for loc_entry in c.get("subcellularLocations") or []:
                parts = []
                for key in ("location", "topology", "orientation"):
                    sub = loc_entry.get(key) or {}
                    v = sub.get("value")
                    if v:
                        parts.append(v)
                if parts:
                    locs.append("; ".join(parts))
            note = (c.get("note") or {}).get("texts") or []
            note_str = "; ".join(t.get("value", "") for t in note if t.get("value"))
            piece = "SUBCELLULAR LOCATION: " + ". ".join(locs) if locs else "SUBCELLULAR LOCATION:"
            if note_str:
                piece += f". Note={note_str}"
            chunks.append(piece)
        if not chunks:
            return None
        return " ".join(chunks)

    def get_metadata(self, uniprot_id: str) -> Optional[UniProtMetadata]:
        """Get UniProt metadata for a given accession."""
        return self.uniprot_data.get(uniprot_id)


class H5adImporter:
    """Imports metadata from h5ad files into MongoDB documents."""

    def __init__(self, repository: MongoRepository, uniprot_loader: Optional[UniProtLoader] = None):
        self.repository = repository
        self.uniprot_loader = uniprot_loader
        self.logger = logging.getLogger(self.__class__.__name__)

    def _convert_to_python_types(self, obj):
        """Recursively convert numpy/pandas types to Python native types for MongoDB."""
        import numpy as np

        if pd.isna(obj):
            return None
        elif isinstance(obj, (np.integer, np.floating)):
            return obj.item()
        elif isinstance(obj, np.ndarray):
            return obj.tolist()
        elif isinstance(obj, (np.bool_,)):
            return bool(obj)
        elif isinstance(obj, dict):
            return {key: self._convert_to_python_types(val) for key, val in obj.items()}
        elif isinstance(obj, (list, tuple)):
            return [self._convert_to_python_types(item) for item in obj]
        else:
            return obj

    def import_all_metadata(self, adata: ad.AnnData, h5ad_name: str, remote_mod_time: Optional[datetime] = None) -> bool:
        """
        Import all metadata from AnnData object to MongoDB atomically.

        Args:
            adata: Loaded AnnData object
            h5ad_name: Name of the h5ad file
            remote_mod_time: Remote modification time for sync tracking

        Returns:
            True if successful, False otherwise
        """
        try:
            # Collect all uns columns
            all_uns_cols = {}
            if hasattr(adata, 'uns') and adata.uns:
                for key, val in adata.uns.items():
                    try:
                        # Recursively convert numpy types to Python types
                        converted = self._convert_to_python_types(val)
                        if converted is not None:
                            all_uns_cols[key] = converted
                    except Exception as e:
                        # Skip values that can't be converted
                        logger.debug(f"Skipping uns key '{key}': {e}")
                        continue

            # Explicit boolean flag (defaults to False if absent) that gates whether
            # this dataset is included in the protein tissue dotplot.
            serves_as_reference = bool(
                self._convert_to_python_types(
                    self._safe_get_uns_value(adata, 'serves_as_reference', False)
                )
            )

            # Create dataset document
            dataset_doc: DatasetDocument = {
                '_id': h5ad_name,
                'h5ad_name': h5ad_name,
                'protein_count': adata.n_obs,
                'sample_count': adata.n_vars,
                'remote_mod_time': remote_mod_time,
                'publication': None,
                'samples': [],
                'serves_as_reference': serves_as_reference,
                'all_uns_columns': all_uns_cols,
            }

            # Import publication metadata
            publication = self._import_publication_metadata(adata, h5ad_name)
            if publication:
                dataset_doc['publication'] = publication

            # Import protein localization metadata (goes to separate collection)
            proteins = self._import_protein_localization_metadata(adata, h5ad_name)

            # Import sample metadata (stays in dataset document)
            samples = self._import_sample_metadata(adata, h5ad_name)
            dataset_doc['samples'] = samples

            # Save to MongoDB - dataset with samples, proteins in separate collection
            self.repository.upsert_dataset(dataset_doc, proteins)

            logger.info(f"Successfully imported all metadata for {h5ad_name}")
            return True

        except Exception as e:
            logger.error(f"Failed to import metadata for {h5ad_name}: {e}")
            capture(e, phase="import", dataset=h5ad_name)
            return False

    def _import_publication_metadata(self, adata: ad.AnnData, h5ad_name: str) -> Optional[PublicationData]:
        """Import publication metadata from adata.uns."""
        try:
            # Convert to strings immediately to handle numpy arrays/scalars
            doi_raw = self._safe_get_uns_value(adata, 'publication_doi')
            title_raw = self._safe_get_uns_value(adata, 'publication_title')
            date_raw = self._safe_get_uns_value(adata, 'publication_date')

            # Convert to strings and check validity
            doi = str(doi_raw) if doi_raw is not None else None
            title = str(title_raw) if title_raw is not None else None
            date_str = str(date_raw) if date_raw is not None else None

            def is_meaningful(val):
                if val is None:
                    return False
                return val and val.lower() not in ['none', 'nan', '']

            if not is_meaningful(doi) or not is_meaningful(title) or not is_meaningful(date_str):
                logger.warning(f"Missing required publication fields for {h5ad_name}")
                return None

            # Parse date (assuming it's a year or datetime string)
            try:
                if isinstance(date_str, str) and len(date_str) == 4:
                    # Year only
                    pub_date = datetime(int(date_str), 1, 1)
                else:
                    # Try to parse as full date
                    pub_date = pd.to_datetime(date_str)
            except:
                logger.warning(f"Could not parse publication date '{date_str}' for {h5ad_name}")
                return None

            # Convert numpy array to Python list
            authors_raw = self._safe_get_uns_value(adata, 'publication_authors')
            publication_authors = list(authors_raw) if authors_raw is not None else []

            publication: PublicationData = {
                'publication_doi': doi,
                'publication_date': pub_date,
                'publication_title': title,
                'publication_authors': publication_authors,  # Now an array!
                'publication_journal': self._safe_get_uns_value(adata, 'publication_journal')
            }

            logger.info(f"Imported publication metadata for {h5ad_name}: {doi}")
            return publication

        except Exception as e:
            logger.error(f"Failed to import publication metadata for {h5ad_name}: {e}")
            raise

    def _read_map_probability_matrix(
        self,
        adata: ad.AnnData,
        map_id: str,
        annotation: pd.Series,
        ann_config: IntegratedMapAnnotationConfig,
    ) -> Tuple[Optional[Any], Optional[List[str]]]:
        """Read one annotation's per-compartment score matrix and its labels.

        The matrix rows align positionally with obs rows. Its columns are named
        by, in order of preference: the ``categories_uns`` label array in uns (the
        map's full label vocabulary — usually wider than the labels actually
        assigned), a DataFrame's own columns, or the annotation column's
        categories. Returns (None, None) when unavailable or the widths disagree.
        """
        probabilities_obsm = ann_config.get('probabilities_obsm')
        if not probabilities_obsm or probabilities_obsm not in adata.obsm:
            logger.warning(
                f"Integrated map '{map_id}' has no obsm '{probabilities_obsm}'"
            )
            return None, None

        prob_matrix = None
        prob_labels: Optional[List[str]] = None
        try:
            obsm_val = adata.obsm[probabilities_obsm]
            uns_key = ann_config.get('categories_uns')
            uns_labels = adata.uns.get(uns_key) if uns_key else None
            if uns_labels is not None and len(uns_labels):
                prob_labels = [str(c) for c in uns_labels]
                prob_matrix = (
                    obsm_val.to_numpy()
                    if isinstance(obsm_val, pd.DataFrame)
                    else obsm_val
                )
            elif isinstance(obsm_val, pd.DataFrame):
                prob_labels = [str(c) for c in obsm_val.columns]
                prob_matrix = obsm_val.to_numpy()
            elif isinstance(annotation.dtype, pd.CategoricalDtype):
                prob_labels = [str(c) for c in annotation.cat.categories]
                prob_matrix = obsm_val
            if prob_matrix is not None and prob_labels is not None and (
                prob_matrix.shape[1] != len(prob_labels)
            ):
                logger.warning(
                    f"Integrated map '{map_id}': obsm '{probabilities_obsm}' columns "
                    f"({prob_matrix.shape[1]}) != labels ({len(prob_labels)}); "
                    "skipping probability distribution"
                )
                return None, None
        except Exception as e:
            logger.warning(
                f"Integrated map '{map_id}': could not read obsm "
                f"'{probabilities_obsm}': {e}"
            )
            return None, None

        return prob_matrix, prob_labels

    @staticmethod
    def _distribution_for_row(
        prob_matrix: Any, prob_labels: Optional[List[str]], i: int
    ) -> List[Dict[str, Any]]:
        """Per-compartment distribution for one protein: non-negligible entries
        (< 0.001 are dropped as noise), sorted by probability descending."""
        if prob_matrix is None or prob_labels is None:
            return []
        row = prob_matrix[i]
        return sorted(
            (
                {'compartment': prob_labels[j], 'probability': float(row[j])}
                for j in range(len(prob_labels))
                if float(row[j]) >= 0.001
            ),
            key=lambda d: d['probability'],
            reverse=True,
        )

    def import_integrated_map(
        self,
        adata: ad.AnnData,
        config: IntegratedMapConfig,
        source_mod_time: Optional[datetime] = None,
    ) -> List[Dict[str, Any]]:
        """Read the per-protein annotations from an integrated-map h5ad.

        Reads adata.obs (uniprot_id from obs_names, gene_symbol, and the
        annotation / probability columns of every annotation in the map config)
        plus each annotation's full per-compartment score distribution from its
        obsm matrix. Every annotation the map actually carries is stored under
        `annotations`, so the UI can offer them as a choice; the first configured
        annotation also fills the top-level fields and decides which proteins the
        map covers (rows without it are skipped). Labels are kept verbatim
        (curated high-confidence — no capitalization harmonization).
        """
        organism_id = config['organism_id']
        uniprot_ids = adata.obs_names

        # Resolve every configured annotation that this map file actually has.
        resolved = []
        for ann_config in config['annotations']:
            annotation = self._safe_get_obs_column(
                adata, ann_config['annotation_column']
            )
            if annotation is None:
                logger.warning(
                    f"Integrated map '{config['map_id']}' missing "
                    f"'{ann_config['annotation_column']}' column, skipping it"
                )
                continue
            prob_matrix, prob_labels = self._read_map_probability_matrix(
                adata, config['map_id'], annotation, ann_config
            )
            resolved.append({
                'config': ann_config,
                'annotation': annotation,
                'probability': self._safe_get_obs_column(
                    adata, ann_config['probability_column']
                ),
                'prob_matrix': prob_matrix,
                'prob_labels': prob_labels,
            })

        if not resolved:
            logger.warning(
                f"Integrated map '{config['map_id']}' has none of its configured "
                "annotation columns"
            )
            return []
        if resolved[0]['config'] != config['annotations'][0]:
            logger.warning(
                f"Integrated map '{config['map_id']}': default annotation "
                f"'{config['annotations'][0]['annotation_column']}' is missing; "
                f"falling back to '{resolved[0]['config']['annotation_column']}'"
            )

        gene_symbols = self._safe_get_obs_column(adata, 'gene_symbol')
        default = resolved[0]

        docs: Dict[str, Dict[str, Any]] = {}
        for i in range(len(uniprot_ids)):
            annotation_val = default['annotation'].iloc[i]
            if pd.isna(annotation_val):
                continue

            uniprot_str = str(uniprot_ids[i])
            gene_val = gene_symbols.iloc[i] if gene_symbols is not None else None

            annotations: List[Dict[str, Any]] = []
            for entry in resolved:
                value = entry['annotation'].iloc[i]
                label = None if pd.isna(value) else str(value)
                distribution = self._distribution_for_row(
                    entry['prob_matrix'], entry['prob_labels'], i
                )
                # The resolved label is not always the argmax (resolution prefers
                # specific terms), and the map's probability column holds the row
                # maximum — so score the resolved label from the matrix when we
                # can, and only fall back to that column otherwise.
                score = next(
                    (d['probability'] for d in distribution
                     if d['compartment'] == label),
                    None,
                )
                if score is None and entry['probability'] is not None:
                    prob_val = entry['probability'].iloc[i]
                    score = None if pd.isna(prob_val) else float(prob_val)
                annotations.append({
                    'key': entry['config']['key'],
                    'label': entry['config']['label'],
                    # grasspViz obs column to color by for this annotation
                    'color_by': entry['config']['annotation_column'],
                    'annotation': label,
                    'probability': score,
                    'probabilities': distribution,
                })

            # Deterministic _id dedups repeated obs rows and keeps organism maps
            # from colliding on shared accessions.
            doc_id = f"{organism_id}:{uniprot_str}"
            docs[doc_id] = {
                '_id': doc_id,
                'map_id': config['map_id'],
                'organism_id': organism_id,
                'organism_adjective': config['organism_adjective'],
                'organism_name': config['organism_name'],
                'grasspviz_dataset': config['grasspviz_dataset'],
                # Top-level fields mirror the default (first) annotation.
                'color_by': annotations[0]['color_by'],
                'uniprot_id': uniprot_str,
                'gene_symbol': self._convert_to_python_types(gene_val),
                'harmonized_annotation': annotations[0]['annotation'],
                'harmonized_annotation_probability': annotations[0]['probability'],
                'annotation_probabilities': annotations[0]['probabilities'],
                'annotations': annotations,
                'source_mod_time': source_mod_time,
            }

        logger.info(
            f"Parsed {len(docs)} integrated-map annotations for '{config['map_id']}' "
            f"({', '.join(e['config']['key'] for e in resolved)})"
        )
        return list(docs.values())

    def _import_protein_localization_metadata(self, adata: ad.AnnData, h5ad_name: str) -> List[Dict[str, Any]]:
        """Import protein localization metadata from adata.obs, enriched with UniProt data."""
        proteins: List[Dict[str, Any]] = []

        try:
            # Get uniprot_ids from obs_names
            uniprot_ids = adata.obs_names

            # Extract standardized columns with fallbacks for author_compartment
            author_compartments = self._safe_get_obs_column(adata, 'author_compartment')
            if author_compartments is None:
                # Try alternative column names
                author_compartments = self._safe_get_obs_column(adata, 'author_annotation')
            if author_compartments is None:
                author_compartments = self._safe_get_obs_column(adata, 'hein2024_component')

            universal_compartments, universal_confidences = self._resolve_universal_annotation(
                adata, h5ad_name
            )
            author_confidences = self._safe_get_obs_column(adata, 'author_compartment_confidence')

            # Author compartment is optional. Proteins without one are still
            # imported (author_compartment = None) so the dataset reflects every
            # measured protein — not only those the authors annotated.
            if author_compartments is None:
                logger.info(
                    f"No author compartment column for {h5ad_name}; "
                    "importing measured proteins without author annotations"
                )

            # Pre-convert the obs dataframe to per-row dicts in a single pass.
            # Scalar `adata.obs[col].iloc[i]` access per cell is ~6x slower on
            # large datasets (thousands of proteins x dozens of columns).
            obs_records = adata.obs.to_dict('records')

            # Group by uniprot_id and collect all data per protein
            protein_data = {}
            for i in range(len(uniprot_ids)):
                uniprot_val = uniprot_ids[i]
                author_comp_val = author_compartments.iloc[i] if author_compartments is not None else None

                uniprot_str = str(uniprot_val)
                # Keep every measured protein: those without an author compartment
                # are stored with author_compartment = None (they still carry a
                # universal/harmonized annotation and their obs data). Harmonize
                # capitalization otherwise so case-variants collapse before dedup.
                author_comp_str = (
                    None
                    if pd.isna(author_comp_val)
                    else harmonize_author_compartment(str(author_comp_val))
                )

                # Store unique combinations of uniprot_id + compartment; skip
                # duplicates early so we don't do the per-row work below twice.
                key = (uniprot_str, author_comp_str)
                if key in protein_data:
                    continue

                # Extract other standardized fields
                universal_comp_val = universal_compartments.iloc[i] if universal_compartments is not None else None
                author_conf_val = author_confidences.iloc[i] if author_confidences is not None else None
                universal_conf_val = universal_confidences.iloc[i] if universal_confidences is not None else None

                # Convert to appropriate types
                universal_comp_str = str(universal_comp_val) if not pd.isna(universal_comp_val) else None
                author_conf_float = float(author_conf_val) if not pd.isna(author_conf_val) else None
                universal_conf_float = float(universal_conf_val) if not pd.isna(universal_conf_val) else None

                # Collect all obs columns for this protein (from the pre-built record)
                all_obs_cols = {}
                for col, val in obs_records[i].items():
                    converted = self._convert_to_python_types(val)
                    if converted is not None:
                        all_obs_cols[col] = converted

                protein_data[key] = {
                    'uniprot_id': uniprot_str,
                    'author_compartment': author_comp_str,
                    'universal_compartment': universal_comp_str,
                    'author_compartment_confidence': author_conf_float,
                    'universal_compartment_confidence': universal_conf_float,
                    'all_obs_columns': all_obs_cols,
                }

            # Create protein documents
            for protein_info in protein_data.values():
                # Get UniProt metadata if available
                uniprot_metadata = None
                if self.uniprot_loader:
                    uniprot_metadata = self.uniprot_loader.get_metadata(protein_info['uniprot_id'])

                protein = {
                    'uniprot_id': protein_info['uniprot_id'],
                    'author_compartment': protein_info['author_compartment'],
                    'universal_compartment': protein_info['universal_compartment'],
                    'author_compartment_confidence': protein_info['author_compartment_confidence'],
                    'universal_compartment_confidence': protein_info['universal_compartment_confidence'],
                    'uniprot_metadata': uniprot_metadata,
                    'all_obs_columns': protein_info['all_obs_columns'],
                }
                proteins.append(protein)

            logger.info(f"Imported {len(proteins)} protein localization records for {h5ad_name}")
            return proteins

        except Exception as e:
            logger.error(f"Failed to import protein localization metadata for {h5ad_name}: {e}")
            raise

    def _import_sample_metadata(self, adata: ad.AnnData, h5ad_name: str) -> List[SampleData]:
        """Import sample metadata from adata.var."""
        samples: List[SampleData] = []

        try:
            # Pre-convert the var dataframe to per-row dicts in a single pass
            # (same reason as the obs loop: scalar .iloc per cell is slow).
            var_records = adata.var.to_dict('records')

            for i, sample_id in enumerate(adata.var_names):
                try:
                    sample_id_str = str(sample_id)

                    # Collect all var columns for this sample (from the pre-built record)
                    all_var_cols = {}
                    for col, val in var_records[i].items():
                        converted = self._convert_to_python_types(val)
                        if converted is not None:
                            all_var_cols[col] = converted

                    # Extract standardized fields from var dataframe
                    sample: SampleData = {
                        'sample_id': sample_id_str,
                        'biological_replicate': self._get_var_value(adata.var, i, 'biological_replicate', 1),
                        'subcellular_enrichment': self._get_var_value(adata.var, i, 'subcellular_enrichment', 'unknown'),
                        'organism_ontology_term_id': self._get_var_value(adata.var, i, 'organism_ontology_term_id', 'unknown'),
                        'development_stage_ontology_term_id': self._get_var_value(adata.var, i, 'development_stage_ontology_term_id', 'unknown'),
                        'sex_ontology_term_id': self._get_var_value(adata.var, i, 'sex_ontology_term_id', 'unknown'),
                        'disease_ontology_term_id': self._get_var_value(adata.var, i, 'disease_ontology_term_id', 'unknown'),
                        'tissue_type': self._get_var_value(adata.var, i, 'tissue_type', 'unknown'),
                        'cell_type_ontology_term_id': self._get_var_value(adata.var, i, 'cell_type_ontology_term_id', 'unknown'),
                        'subcellular_enrichment_strategy': self._get_var_value(adata.var, i, 'enrichment_strategy', None),
                        'covariate_disease': self._get_var_value(adata.var, i, 'covariate_disease', None),
                        'covariate_cell_type': self._get_var_value(adata.var, i, 'covariate_cell_type', None),
                        'covariate_condition': self._get_var_value(adata.var, i, 'covariate_condition', None),
                        'organism': self._get_var_value(adata.var, i, 'organism', None),
                        'sex': self._get_var_value(adata.var, i, 'sex', None),
                        'development_stage': self._get_var_value(adata.var, i, 'development_stage', None),
                        'disease': self._get_var_value(adata.var, i, 'disease', None),
                        'cell_type': self._get_var_value(adata.var, i, 'cell_type', None),
                        'tissue': self._get_var_value(adata.var, i, 'tissue', None),
                        'organ': self._get_var_value(adata.var, i, 'organ', None),
                        'organ_ontology_term_id': self._get_var_value(adata.var, i, 'organ_ontology_term_id', None),
                        'system': self._get_var_value(adata.var, i, 'system', None),
                        'system_ontology_term_id': self._get_var_value(adata.var, i, 'system_ontology_term_id', None),
                        'tissue_general': self._get_var_value(adata.var, i, 'tissue_general', None),
                        'tissue_general_ontology_term_id': self._get_var_value(adata.var, i, 'tissue_general_ontology_term_id', None),
                        'cell_line': self._get_var_value(adata.var, i, 'cell_line', None),
                        'cell_line_ontology_term_id': self._get_var_value(adata.var, i, 'cell_line_ontology_term_id', None),
                        'mass_spec_method': self._get_var_value(adata.var, i, 'mass_spectrometry_method', None),
                        'experimental_perturbation': self._get_var_value(adata.var, i, 'perturbation', None),
                        'all_var_columns': all_var_cols,
                    }
                    samples.append(sample)

                except Exception as e:
                    logger.warning(f"Failed to import sample {sample_id} for {h5ad_name}: {e}")
                    continue

            logger.info(f"Imported {len(samples)} sample records for {h5ad_name}")
            return samples

        except Exception as e:
            logger.error(f"Failed to import sample metadata for {h5ad_name}: {e}")
            raise

    def _safe_get_uns_value(self, adata: ad.AnnData, key: str, default=None) -> Any:
        """Safely get value from adata.uns dictionary."""
        try:
            return adata.uns.get(key, default)
        except (KeyError, AttributeError):
            return default

    def _resolve_universal_annotation(self, adata: ad.AnnData, h5ad_name: str) -> tuple[Any, Any]:
        """Pick the obs column that fills `universal_compartment`, with its confidence.

        Returns the first (label, confidence) pair of UNIVERSAL_ANNOTATION_COLUMNS
        whose label column the object carries. The two always come from the same
        annotation, so a label is never paired with another annotation's score.
        """
        for label_column, confidence_column in UNIVERSAL_ANNOTATION_COLUMNS:
            labels = self._safe_get_obs_column(adata, label_column)
            if labels is None:
                continue
            logger.info(f"Universal compartment for {h5ad_name}: '{label_column}'")
            return labels, self._safe_get_obs_column(adata, confidence_column)

        logger.warning(
            f"No universal compartment column for {h5ad_name} (looked for "
            f"{', '.join(label for label, _ in UNIVERSAL_ANNOTATION_COLUMNS)})"
        )
        return None, None

    def _safe_get_obs_column(self, adata: ad.AnnData, column: str, default=None) -> Any:
        """Safely get column from adata.obs dataframe."""
        try:
            if column in adata.obs.columns:
                return adata.obs[column]
            return default
        except (KeyError, AttributeError):
            return default

    def _safe_get_var_column(self, adata: ad.AnnData, column: str, default=None) -> Any:
        """Safely get column from adata.var dataframe."""
        try:
            if column in adata.var.columns:
                return adata.var[column]
            return default
        except (KeyError, AttributeError):
            return default

    def _get_var_value(self, var_df: pd.DataFrame, index: int, column: str, default) -> Any:
        """Get value from var dataframe at specific index and column."""
        try:
            if column in var_df.columns:
                value = var_df[column].iloc[index]
                if pd.isna(value):
                    return default
                return value
            return default
        except (KeyError, IndexError):
            return default

