import { InputSearch } from "@czi-sds/components";
import { useId, useState } from "react";
import type {
	DatasetWithProteinInfo,
	GrasspAnnotationKey,
} from "../../types/proteins";
import { ProteinDatasetsTable } from "./ProteinDatasetsTable";

interface ProteinDatasetsSectionProps {
	datasets: DatasetWithProteinInfo[];
	highlightProteinId: string;
	organismName?: string;
	organismDatasetCount: number | null;
	// TEMPORARY: mirrors the grassp Annotations chart's column picker.
	annotationColumn: GrasspAnnotationKey;
}

export function ProteinDatasetsSection({
	datasets,
	highlightProteinId,
	organismName,
	organismDatasetCount,
	annotationColumn,
}: ProteinDatasetsSectionProps) {
	const searchId = useId();
	const [searchQuery, setSearchQuery] = useState("");

	return (
		// biome-ignore lint: anchor target needs a stable predictable ID for hash links
		<section id="datasets" className="rounded-lg">
			<div className="flex items-end justify-between mb-sds-m">
				<div>
					<h2 className="prose-sds-header-xl-600-wide mb-sds-s mt-sds-xxl text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary">
						All Datasets Containing This Protein
					</h2>
					<p className="prose-sds-body-s-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary">
						Found in {datasets.length} out of {organismDatasetCount ?? "?"}
						{organismName ? ` (${organismName})` : ""} dataset
						{organismDatasetCount === 1 ? "" : "s"}. Click on a dataset row to
						explore it with grasspViz.
					</p>
				</div>
				<div className="w-[300px]">
					<InputSearch
						id={searchId}
						placeholder="Filter datasets..."
						label="Search datasets"
						sdsStyle="square"
						value={searchQuery}
						onChange={(e) => setSearchQuery(e.target.value)}
					/>
				</div>
			</div>

			<ProteinDatasetsTable
				datasets={datasets}
				highlightProteinId={highlightProteinId}
				searchQuery={searchQuery}
				annotationColumn={annotationColumn}
			/>
		</section>
	);
}
