#!/usr/bin/env python3
"""
Registry of "integrated maps" — per-organism consensus maps built from all
unperturbed datasets of that organism (e.g. the pan-human map).

Each map is a standalone h5ad at a fixed key in the datasets bucket, outside the
`datasets/` prefix that DatasetScanner lists. Adding a new organism's map is a
config-only change here: no schema or code change is required.
"""

from typing import TypedDict, List


class IntegratedMapAnnotationConfig(TypedDict):
    key: str                  # stable slug the frontend selects on
    label: str                # UI label in the annotation picker
    annotation_column: str    # obs column holding the resolved compartment label
    probability_column: str   # obs column holding that annotation's 0–1 score
    probabilities_obsm: str   # obsm key: per-compartment score matrix
    # uns key naming the obsm columns. The map's label vocabulary is wider than
    # the labels actually assigned, so the obs categories can't name them.
    categories_uns: str


class IntegratedMapConfig(TypedDict):
    map_id: str               # stable slug, e.g. "panhuman"
    organism_id: int          # NCBI taxon id, e.g. 9606 (join key with UniProt metadata)
    organism_adjective: str   # "human" — used in the UI label "Integrated {adjective} map ..."
    organism_name: str        # "Homo sapiens"
    s3_key: str               # object key in DATASETS_BUCKET; grasspViz reads the same object via CloudFront
    grasspviz_dataset: str    # dataset param value for the grasspViz "Explore" link
    # Selectable annotations, each with its own probability distribution. The
    # first entry is the default: it decides which proteins the map covers and
    # fills the top-level (legacy) annotation fields on each document.
    annotations: List[IntegratedMapAnnotationConfig]


INTEGRATED_MAPS: List[IntegratedMapConfig] = [
    {
        "map_id": "panhuman",
        "organism_id": 9606,
        "organism_adjective": "human",
        "organism_name": "Homo sapiens",
        "s3_key": "grasspViz/panhuman_map.h5ad",
        "grasspviz_dataset": "panhuman_map.h5ad",
        "annotations": [
            # Same column names as the per-dataset maps (grassp >= 0.8.0):
            # independent diffusion per vocabulary, `<column>_probability` for the
            # label's score and `<column>_probabilities` / `<column>_categories`
            # for the full distribution.
            {
                "key": "ind_diff_uniprot_coarse",
                "label": "UniProt",
                "annotation_column": "ind_diff_uniprot_coarse",
                "probability_column": "ind_diff_uniprot_coarse_probability",
                "probabilities_obsm": "ind_diff_uniprot_coarse_probabilities",
                "categories_uns": "ind_diff_uniprot_coarse_categories",
            },
            {
                "key": "ind_diff_uniprot_fine",
                "label": "UniProt fine",
                "annotation_column": "ind_diff_uniprot_fine",
                "probability_column": "ind_diff_uniprot_fine_probability",
                "probabilities_obsm": "ind_diff_uniprot_fine_probabilities",
                "categories_uns": "ind_diff_uniprot_fine_categories",
            },
            {
                "key": "ind_diff_compartments",
                "label": "COMPARTMENTS",
                "annotation_column": "ind_diff_compartments",
                "probability_column": "ind_diff_compartments_probability",
                "probabilities_obsm": "ind_diff_compartments_probabilities",
                "categories_uns": "ind_diff_compartments_categories",
            },
            {
                "key": "ind_diff_gocc",
                "label": "GO CC",
                "annotation_column": "ind_diff_gocc",
                "probability_column": "ind_diff_gocc_probability",
                "probabilities_obsm": "ind_diff_gocc_probabilities",
                "categories_uns": "ind_diff_gocc_categories",
            },
            # Legacy fallbacks: the same four annotations under the names the map
            # carried before it was aligned with the per-dataset maps. Entries
            # whose columns are absent are skipped, so both map versions import
            # cleanly during the switch-over.
            {
                "key": "ann_uniprot_resolved",
                "label": "UniProt",
                "annotation_column": "ann_uniprot_resolved",
                "probability_column": "ann_uniprot_maxp",
                "probabilities_obsm": "ann_uniprot_probabilities",
                "categories_uns": "ann_uniprot_categories",
            },
            {
                "key": "ann_uniprot_fine_resolved",
                "label": "UniProt fine",
                "annotation_column": "ann_uniprot_fine_resolved",
                "probability_column": "ann_uniprot_fine_maxp",
                "probabilities_obsm": "ann_uniprot_fine_probabilities",
                "categories_uns": "ann_uniprot_fine_categories",
            },
            {
                "key": "ann_compartments_resolved",
                "label": "COMPARTMENTS",
                "annotation_column": "ann_compartments_resolved",
                "probability_column": "ann_compartments_maxp",
                "probabilities_obsm": "ann_compartments_probabilities",
                "categories_uns": "ann_compartments_categories",
            },
            {
                "key": "ann_gocc_resolved",
                "label": "GO CC",
                "annotation_column": "ann_gocc_resolved",
                "probability_column": "ann_gocc_maxp",
                "probabilities_obsm": "ann_gocc_probabilities",
                "categories_uns": "ann_gocc_categories",
            },
            # Older still: the first published map carried these instead.
            {
                "key": "unsupervised_annotation_propagated",
                "label": "Unsupervised (propagated)",
                "annotation_column": "unsupervised_annotation_propagated",
                "probability_column": "unsupervised_annotation_propagated_probability",
                "probabilities_obsm": "unsupervised_annotation_propagated_probabilities",
                "categories_uns": "",
            },
            {
                "key": "unsupervised_annotation_fine_propagated",
                "label": "Unsupervised fine (propagated)",
                "annotation_column": "unsupervised_annotation_fine_propagated",
                "probability_column": "unsupervised_annotation_fine_propagated_probability",
                "probabilities_obsm": "unsupervised_annotation_fine_propagated_probabilities",
                "categories_uns": "",
            },
        ],
    },
]
