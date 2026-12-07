import * as d3 from "d3";
import { useEffect, useRef, useState } from "react";
import { compartmentColor } from "../../lib/compartment-colors";
import { useThemeMode } from "../../theme-context";
import type { AnnotationCount } from "../../types/proteins";

interface AnnotationPieChartProps {
	data: AnnotationCount[];
	width?: number;
	height?: number;
}

export function AnnotationPieChart({
	data,
	width = 300,
	height = 300,
}: AnnotationPieChartProps) {
	const svgRef = useRef<SVGSVGElement>(null);
	const { isDarkMode: isDark } = useThemeMode();
	const [tooltipVisible, setTooltipVisible] = useState(false);
	const [tooltipContent, setTooltipContent] = useState({
		compartment: "",
		count: 0,
		datasetCount: 0,
	});
	const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });

	useEffect(() => {
		const svgElement = svgRef.current;
		if (!svgElement || data.length === 0) return;

		d3.select(svgElement).selectAll("*").remove();

		const svg = d3.select(svgElement);
		const radius = Math.min(width, height) / 2 - 40;

		const pie = d3
			.pie<AnnotationCount>()
			.value((d) => d.count)
			.sort(null);

		const arc = d3
			.arc<d3.PieArcDatum<AnnotationCount>>()
			.innerRadius(radius * 0.4)
			.outerRadius(radius);

		const g = svg
			.append("g")
			.attr("transform", `translate(${width / 2}, ${height / 2})`);

		const color = (compartment: string) =>
			compartmentColor(compartment, isDark);

		const total = d3.sum(data, (d) => d.count);

		const slices = g
			.selectAll("path")
			.data(pie(data))
			.enter()
			.append("path")
			.attr("d", arc)
			.attr("fill", (d) => color(d.data.compartment))
			.attr("stroke", "white")
			.attr("stroke-width", 2)
			.style("opacity", 0.9)
			.style("cursor", "default");

		slices
			.on("mouseover", function (_event, d) {
				d3.select(this).style("opacity", 1);
				setTooltipContent({
					compartment: d.data.compartment || "Unknown",
					count: d.data.count,
					datasetCount: d.data.datasetCount,
				});
				setTooltipVisible(true);
			})
			.on("mousemove", (event) => {
				const svgRect = svgRef.current?.getBoundingClientRect();
				if (svgRect) {
					setTooltipPosition({
						x: event.clientX - svgRect.left,
						y: event.clientY - svgRect.top,
					});
				}
			})
			.on("mouseout", function () {
				d3.select(this).style("opacity", 0.9);
				setTooltipVisible(false);
			});

		g.append("text")
			.attr("text-anchor", "middle")
			.attr("dy", "-0.2em")
			.attr(
				"class",
				"fill-current text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary",
			)
			.style("font-size", "12px")
			.text("Total");

		g.append("text")
			.attr("text-anchor", "middle")
			.attr("dy", "1em")
			.attr(
				"class",
				"fill-current text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary",
			)
			.style("font-size", "20px")
			.style("font-weight", "600")
			.text(total.toLocaleString());

		return () => {
			d3.select(svgElement).selectAll("*").remove();
		};
	}, [data, width, height, isDark]);

	if (data.length === 0) {
		return (
			<div className="flex items-center justify-center h-full text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
				No annotation data
			</div>
		);
	}

	const total = d3.sum(data, (d) => d.count);

	return (
		<div className="flex flex-col items-center">
			<div className="relative">
				<svg ref={svgRef} width={width} height={height} />
				{tooltipVisible && (
					<div
						className="absolute pointer-events-none z-10 px-sds-s py-sds-xs rounded-md shadow-lg border
                       bg-white dark:bg-gray-800
                       border-light-sds-color-semantic-base-border-default
                       dark:border-dark-sds-color-semantic-base-border-default"
						style={{
							left: `${tooltipPosition.x + 10}px`,
							top: `${tooltipPosition.y - 10}px`,
							transform: "translate(0, -100%)",
						}}
					>
						<div className="prose-sds-body-xs-600-wide text-light-sds-color-semantic-base-text-primary dark:text-dark-sds-color-semantic-base-text-primary mb-sds-xxxs">
							{tooltipContent.compartment}
						</div>
						<div className="prose-sds-body-xxs-400-wide text-light-sds-color-semantic-base-text-secondary dark:text-dark-sds-color-semantic-base-text-secondary">
							{tooltipContent.datasetCount} dataset
							{tooltipContent.datasetCount !== 1 ? "s" : ""}
						</div>
					</div>
				)}
			</div>
			<div className="mt-sds-m flex flex-wrap justify-center gap-x-sds-l gap-y-sds-xs">
				{data.slice(0, 8).map((item) => (
					<div key={item.compartment} className="flex items-center gap-sds-xs">
						<div
							className="w-3 h-3 rounded-sm flex-shrink-0"
							style={{
								backgroundColor: compartmentColor(item.compartment, isDark),
							}}
						/>
						<span className="text-xs text-gray-700 dark:text-white">
							{item.compartment || "Unknown"}
						</span>
						<span className="text-xs text-gray-500 dark:text-gray-300 whitespace-nowrap ml-1">
							({((item.count / total) * 100).toFixed(0)}%)
						</span>
					</div>
				))}
				{data.length > 8 && (
					<div className="prose-sds-body-xs-400-wide text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
						+{data.length - 8} more
					</div>
				)}
			</div>
		</div>
	);
}
