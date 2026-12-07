import { interpolateTurbo, rgb, scaleSequential } from "d3";

const GREYED_COLOR = [3, 3, 3];
export const DEFAULT_DIM_FACTOR = 0.02;
function convertIntTypedArrayToCategoryColors(
	intTypedArray: Int32Array,
	highlightMode: boolean,
	colorHighlightMaxValue: number,
	colorHighlightIndex?: number,
	originalData?: Int32Array,
	dimFactor: number = DEFAULT_DIM_FACTOR,
	pinnedIndices?: Set<number>,
	categoryColorLookup?: [number, number, number][],
): Uint8Array {
	const colorScale = scaleSequential(interpolateTurbo);
	const getColor = categoryColorLookup
		? (index: number) => ({
				r: categoryColorLookup[index][0],
				g: categoryColorLookup[index][1],
				b: categoryColorLookup[index][2],
			})
		: (index: number) => rgb(colorScale(index / colorHighlightMaxValue));
	const categoryColors = new Uint8Array(intTypedArray.length * 3);
	for (let i = 0; i < intTypedArray.length; i++) {
		const value = intTypedArray[i];
		if (value === -1) {
			if (pinnedIndices?.has(i) && originalData && originalData[i] !== -1) {
				const color = getColor(originalData[i]);
				categoryColors[i * 3] = color.r;
				categoryColors[i * 3 + 1] = color.g;
				categoryColors[i * 3 + 2] = color.b;
			} else if (originalData && originalData[i] !== -1) {
				const color = getColor(originalData[i]);
				categoryColors[i * 3] = Math.round(color.r * dimFactor);
				categoryColors[i * 3 + 1] = Math.round(color.g * dimFactor);
				categoryColors[i * 3 + 2] = Math.round(color.b * dimFactor);
			} else {
				categoryColors[i * 3] = GREYED_COLOR[0];
				categoryColors[i * 3 + 1] = GREYED_COLOR[1];
				categoryColors[i * 3 + 2] = GREYED_COLOR[2];
			}
			continue;
		}
		if (highlightMode) {
			if (colorHighlightIndex === undefined) {
				throw new Error("colorHighlightIndex is required in highlight mode");
			}
			const color = getColor(colorHighlightIndex);
			categoryColors[i * 3] = color.r;
			categoryColors[i * 3 + 1] = color.g;
			categoryColors[i * 3 + 2] = color.b;
			continue;
		}
		const color = getColor(value);
		categoryColors[i * 3] = color.r;
		categoryColors[i * 3 + 1] = color.g;
		categoryColors[i * 3 + 2] = color.b;
	}
	return categoryColors;
}
export { convertIntTypedArrayToCategoryColors };
