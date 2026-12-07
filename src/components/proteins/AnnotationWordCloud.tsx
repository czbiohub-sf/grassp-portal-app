import * as d3 from "d3";
import cloud from "d3-cloud";
import { useEffect, useRef, useState } from "react";
import { compartmentColor } from "../../lib/compartment-colors";
import { useThemeMode } from "../../theme-context";
import type { AnnotationCount } from "../../types/proteins";

interface AnnotationWordCloudProps {
	data: AnnotationCount[];
	width?: number;
	height?: number;
}

interface Word {
	text: string;
	size: number;
	count: number;
	datasetCount: number;
	x?: number;
	y?: number;
	rotate?: number;
}

export function AnnotationWordCloud({
	data,
	width = 500,
	height = 300,
}: AnnotationWordCloudProps) {
	const svgRef = useRef<SVGSVGElement>(null);
	const [words, setWords] = useState<Word[]>([]);
	const { isDarkMode: isDark } = useThemeMode();
	const [tooltipVisible, setTooltipVisible] = useState(false);
	const [tooltipContent, setTooltipContent] = useState({
		compartment: "",
		count: 0,
		datasetCount: 0,
	});
	const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
	const tooltipRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (data.length === 0) return;

		const maxCount = Math.max(...data.map((d) => d.datasetCount));
		const minCount = Math.min(...data.map((d) => d.datasetCount));
		const totalWords = data.length;

		const labels = data.map((d) =>
			d.compartment.toLowerCase() === "nan" ? "unannotated" : d.compartment,
		);

		function attemptLayout(maxFontSize: number) {
			// Square-root scale, so a word's *area* tracks its dataset count. A
			// steeper curve (this used to square the count) collapses everything
			// below the top term onto the floor as soon as one compartment
			// dominates: with counts 28/9/7/5/1 it sized 5 and 1 a pixel apart.
			const sizeScale = d3
				.scaleSqrt()
				.domain([minCount, maxCount])
				.range([Math.min(12, maxFontSize), maxFontSize]);

			const wordData: Word[] = data.map((d, i) => ({
				text: labels[i],
				size: sizeScale(d.datasetCount),
				count: d.count,
				datasetCount: d.datasetCount,
			}));

			const layout = cloud<Word>()
				.size([width, height])
				.words(wordData)
				.padding(4)
				.rotate(() => 0)
				.random(() => 0.5)
				.font("system-ui")
				.fontSize((d) => d.size)
				.on("end", (computedWords) => {
					if (computedWords.length < totalWords && maxFontSize > 16) {
						attemptLayout(maxFontSize * 0.8);
					} else {
						setWords(computedWords);
					}
				});

			layout.start();
		}

		attemptLayout(48);
	}, [data, width, height]);

	useEffect(() => {
		const svgElement = svgRef.current;
		if (!svgElement || words.length === 0) return;

		d3.select(svgElement).selectAll("*").remove();

		const svg = d3.select(svgElement);

		const color = (compartment: string) =>
			compartmentColor(compartment, isDark);

		const wordBounds = words.map((d) => {
			const x = d.x ?? 0;
			const y = d.y ?? 0;
			const estimatedWidth = d.size * d.text.length * 0.5;
			return {
				left: x - estimatedWidth / 2,
				right: x + estimatedWidth / 2,
				top: y - d.size * 0.8,
				bottom: y + d.size * 0.2,
			};
		});
		const minX = Math.min(...wordBounds.map((b) => b.left));
		const maxX = Math.max(...wordBounds.map((b) => b.right));
		const minY = Math.min(...wordBounds.map((b) => b.top));
		const maxY = Math.max(...wordBounds.map((b) => b.bottom));
		const centerX = (minX + maxX) / 2;
		const centerY = (minY + maxY) / 2;

		const g = svg
			.append("g")
			.attr(
				"transform",
				`translate(${width / 2 - centerX}, ${height / 2 - centerY})`,
			);

		g.selectAll("text")
			.data(words)
			.enter()
			.append("text")
			.style("font-size", (d) => `${d.size}px`)
			.style("font-family", "system-ui")
			.style("font-weight", "500")
			.style("fill", (d) => color(d.text))
			.style("cursor", "default")
			.attr("text-anchor", "middle")
			.attr("transform", (d) => `translate(${d.x}, ${d.y}) rotate(${d.rotate})`)
			.text((d) => d.text)
			.style("opacity", 1)
			.on("mouseover", function (_event, d) {
				d3.select(this).style("opacity", 0.7);

				setTooltipContent({
					compartment: d.text,
					count: d.count,
					datasetCount: d.datasetCount,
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
				d3.select(this).style("opacity", 1);
				setTooltipVisible(false);
			});

		return () => {
			d3.select(svgElement).selectAll("*").remove();
		};
	}, [words, width, height, isDark]);

	if (data.length === 0) {
		return (
			<div className="flex items-center justify-center h-full text-light-sds-color-semantic-base-text-tertiary dark:text-dark-sds-color-semantic-base-text-tertiary">
				No annotation data
			</div>
		);
	}

	return (
		<div className="flex flex-col items-center">
			<div className="relative">
				<svg ref={svgRef} width={width} height={height} />

				{tooltipVisible && (
					<div
						ref={tooltipRef}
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
		</div>
	);
}
