// The package's exports hide its bundled declarations from bundler resolution.
declare module "zarr" {
	export const openArray: typeof import("../../node_modules/zarr/types/zarr").openArray;
	export const HTTPStore: typeof import("../../node_modules/zarr/types/zarr").HTTPStore;
	export type ZarrArray =
		import("../../node_modules/zarr/types/zarr").ZarrArray;
	export type TypedArray =
		import("../../node_modules/zarr/types/zarr").TypedArray;
	export type NestedArray<T extends TypedArray> =
		import("../../node_modules/zarr/types/zarr").NestedArray<T>;
}
