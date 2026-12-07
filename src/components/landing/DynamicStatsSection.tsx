import type { PortalStats } from "../../../lib/data/portal-stats";
import StatsSection from "./StatsSection";

interface DynamicStatsSectionProps
	extends Omit<React.ComponentProps<typeof StatsSection>, "stats"> {
	portalStats: PortalStats;
}

export default function DynamicStatsSection({
	portalStats,
	...props
}: DynamicStatsSectionProps) {
	const stats = [
		{ value: portalStats.datasets.toLocaleString(), label: "Datasets" },
		{
			value: portalStats.massSpecRuns.toLocaleString(),
			label: "Mass-Spec Runs",
		},
		{ value: portalStats.species.toLocaleString(), label: "Species" },
		{ value: portalStats.proteins.toLocaleString(), label: "Proteins" },
	];
	return <StatsSection {...props} stats={stats} />;
}
