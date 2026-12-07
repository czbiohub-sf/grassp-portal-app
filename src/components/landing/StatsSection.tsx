import { Link } from "@czi-sds/components";
import StatBox from "./StatBox";

type Stat = {
	value: string;
	label: string;
};

interface StatsSectionProps {
	heading: string;
	description: string;
	descriptionLinkText?: string;
	descriptionLinkUrl?: string;
	stats: Stat[];
}

const SECTION_ID = "stats-section";

export default function StatsSection({
	heading,
	description,
	descriptionLinkText,
	descriptionLinkUrl,
	stats,
}: StatsSectionProps) {
	return (
		<div id={SECTION_ID} className="w-full py-[calc(var(--spacing-sds-xl)*5)]">
			<div className="page-wrap">
				<h2 className="prose-sds-title-s-700-wide text-center mb-sds-l">
					{heading}
				</h2>

				<p className="prose-sds-body-l-400-wide text-sds-color-primitive-gray-600 text-center mb-sds-xxl max-w-4xl mx-auto">
					{description}
					{descriptionLinkText && descriptionLinkUrl && (
						<>
							{" "}
							<Link
								href={descriptionLinkUrl}
								sdsStyle="default"
								target="_blank"
								rel="noopener noreferrer"
								style={{ fontSize: "inherit" }}
							>
								{descriptionLinkText}
							</Link>
							.
						</>
					)}
				</p>

				<div className="grid grid-cols-2 lg:grid-cols-4 gap-sds-l">
					{stats.map((stat) => (
						<StatBox key={stat.label} value={stat.value} label={stat.label} />
					))}
				</div>
			</div>
		</div>
	);
}
