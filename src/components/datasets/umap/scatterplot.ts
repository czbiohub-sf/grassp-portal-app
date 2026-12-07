import { interpolateTurbo, rgb, scaleSequential } from "d3";
import * as THREE from "three";
import { ArcballControls } from "three/examples/jsm/controls/ArcballControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { HTTPStore, openArray } from "zarr";
import {
	convertIntTypedArrayToCategoryColors,
	DEFAULT_DIM_FACTOR,
} from "./colors";
import { LayerManager } from "./layer";
import { Logger } from "./logger";
import {
	clearThrottle,
	createThrottleState,
	type ThrottleState,
	throttledExecute,
	WCAG_MIN_INTERVAL_MS,
} from "./throttle";

const vertexShader = `
uniform float size;
uniform float colorBlend;
uniform float animationTime;
uniform float animationMaxScale;
uniform float pixelRatio;
attribute vec3 color;
attribute vec3 colorNext;
attribute float animationPhase;
varying vec3 vColor;

void main() {
    vColor = mix(color, colorNext, colorBlend);

    // Calculate animation scale multiplier
    float scaleFactor = 1.0;
    if (animationPhase > 0.0) {
        // Single pulse: 1.0 → 1.5 → 1.0
        float pulse = sin(animationTime * 3.14159);
        scaleFactor = 1.0 + pulse * (animationMaxScale - 1.0);
    }

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scaleFactor * pixelRatio * (200.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
}
`;
const fragmentShader = `
varying vec3 vColor;

void main() {
    // A circle mask
    if (length(gl_PointCoord - vec2(0.5, 0.5)) > 0.5) {
        discard;
    }

    gl_FragColor = vec4(vColor, 1.0);
}
`;
export interface ScatterPlotConfig {
	pointSize: number;
	camera: {
		fov: number;
		near: number;
		far: number;
		position: {
			x: number;
			y: number;
			z: number;
		};
	};
	bloom: {
		threshold: number;
		strength: number;
		radius: number;
	};
	autoRotate?: {
		enabled?: boolean;
		speed?: number;
	};
	dimFactor?: number;
}
export interface PointHoverEventDetail {
	pointIndex: number | null;
	position: {
		x: number;
		y: number;
		z: number;
	} | null;
	screenPosition: {
		x: number;
		y: number;
	} | null;
	category: string | null;
	source?: "mouse" | "touch";
}
export interface PointClickEventDetail {
	pointIndex: number;
	position: {
		x: number;
		y: number;
		z: number;
	};
	category: string | null;
}
export interface HighlightChangeEventDetail {
	category: string | null;
}
export interface LayersChangedEventDetail {
	colorLayers: {
		label: string;
		id: number;
	}[];
}
export interface PointData {
	index: number;
	position: {
		x: number;
		y: number;
		z: number;
	};
	category: string | null;
}
export interface SearchResults {
	pointIndices: number[];
	matchedCategories: string[];
	pointCount: number;
}
export interface AnimationOptions {
	duration?: number;
	maxScale?: number;
}
export class ThreeDimScatterPlot extends EventTarget {
	private scene: THREE.Scene;
	private camera: THREE.PerspectiveCamera;
	private renderer: THREE.WebGLRenderer;
	private controls: ArcballControls;
	private shaderMaterial: THREE.ShaderMaterial;
	private particleSystem: THREE.Points | null;
	private layerManager: LayerManager;
	private geometry: THREE.BufferGeometry | null = null;
	private composer: EffectComposer;
	private config: ScatterPlotConfig;
	private raycaster: THREE.Raycaster;
	private mouse: THREE.Vector2;
	private hoveredPointIndex: number | null = null;
	private containerElement: HTMLDivElement;
	private animationFrameId: number | null = null;
	private boundOnPointerDown: (event: PointerEvent) => void;
	private boundOnPointerUp: (event: PointerEvent) => void;
	private boundOnPointerMove: (event: PointerEvent) => void;
	private boundOnPointerLeave: (event: PointerEvent) => void;
	private pointerDownTime: number = 0;
	private pointerDownPosition: {
		x: number;
		y: number;
	} | null = null;
	private activePointerId: number | null = null;
	private touchTooltipLocked: boolean = false;
	private highlightMesh: THREE.Mesh;
	private highlightRingGeometry: THREE.RingGeometry;
	private highlightMaterial: THREE.MeshBasicMaterial;
	private highlightTargetPosition: THREE.Vector3 = new THREE.Vector3();
	private highlightTargetOpacity: number = 0;
	private highlightHasEverTargeted: boolean = false;
	private readonly HIGHLIGHT_LERP_FACTOR = 0.12;
	private readonly HIGHLIGHT_OPACITY_SPEED = 0.12;
	private colorBlendStartTime: number | null = null;
	private colorTransitionDuration: number = 200;
	private isColorTransitioning: boolean = false;
	private autoRotate: boolean = false;
	private autoRotateSpeed: number = 2;
	private lastAutoRotateTime: number = 0;
	private autoRotateRampStartTime: number = 0;
	private readonly AUTO_ROTATE_RAMP_DURATION: number = 500;
	private readonly _autoRotateOffset = new THREE.Vector3();
	private readonly _autoRotateSpherical = new THREE.Spherical();
	private colorThrottleState: ThrottleState = createThrottleState();
	private prefersReducedMotion: boolean = false;
	private reducedMotionQuery: MediaQueryList | null = null;
	private readonly HIGHLIGHT_SIZE_SCALE = 1.3;
	private currentHighlightedIndices: Set<number> = new Set();
	private baseColors: Uint8Array | null = null;
	private _dimFactor: number = DEFAULT_DIM_FACTOR;
	private pinnedPointIndices: Set<number> = new Set();
	private ringsInstancedMesh: THREE.InstancedMesh | null = null;
	private ringsMaterial: THREE.MeshBasicMaterial | null = null;
	private ringsTargetOpacity: number = 0;
	private ringsFadeStartTime: number = 0;
	private ringsFadeStartOpacity: number = 0;
	private readonly RINGS_FADE_DURATION_MS = 1000;
	constructor(element: HTMLDivElement, config: ScatterPlotConfig) {
		super();
		this.config = config;
		this.autoRotate = config.autoRotate?.enabled ?? false;
		this.autoRotateSpeed = config.autoRotate?.speed ?? 2;
		this._dimFactor = config.dimFactor ?? DEFAULT_DIM_FACTOR;
		this.particleSystem = null;
		this.layerManager = new LayerManager();
		this.containerElement = element;
		this.raycaster = new THREE.Raycaster();
		this.raycaster.params.Points.threshold = 0.5;
		this.mouse = new THREE.Vector2();
		this.shaderMaterial = new THREE.ShaderMaterial({
			uniforms: {
				size: { value: this.config.pointSize },
				colorBlend: { value: 0.0 },
				animationTime: { value: 0.0 },
				animationMaxScale: { value: 1.5 },
				pixelRatio: { value: window.devicePixelRatio },
			},
			vertexShader: vertexShader,
			fragmentShader: fragmentShader,
			transparent: true,
			blending: THREE.NormalBlending,
		});
		const ringInnerRadius = this.config.pointSize * 0.8;
		const ringOuterRadius = this.config.pointSize * 1.2;
		this.highlightRingGeometry = new THREE.RingGeometry(
			ringInnerRadius,
			ringOuterRadius,
			32,
		);
		this.highlightMaterial = new THREE.MeshBasicMaterial({
			color: new THREE.Color(3, 3, 3),
			side: THREE.DoubleSide,
			transparent: true,
			opacity: 0,
			depthTest: false,
			blending: THREE.AdditiveBlending,
		});
		this.highlightMesh = new THREE.Mesh(
			this.highlightRingGeometry,
			this.highlightMaterial,
		);
		this.highlightMesh.visible = false;
		this.scene = new THREE.Scene();
		this.scene.add(this.highlightMesh);
		this.camera = new THREE.PerspectiveCamera(
			this.config.camera.fov,
			window.innerWidth / window.innerHeight,
			this.config.camera.near,
			this.config.camera.far,
		);
		this.camera.position.set(
			this.config.camera.position.x,
			this.config.camera.position.y,
			this.config.camera.position.z,
		);
		this.controls = new ArcballControls(this.camera, element, this.scene);
		this.controls.enableAnimations = true;
		this.controls.dampingFactor = 8;
		this.controls.enableGizmos = false;
		this.controls.setGizmosVisible(false);
		this.controls.enableGrid = false;
		this.renderer = new THREE.WebGLRenderer({
			powerPreference: "high-performance",
			antialias: false,
			stencil: false,
		});
		const pixelRatio = window.devicePixelRatio;
		this.renderer.setPixelRatio(pixelRatio);
		this.renderer.setSize(element.clientWidth, element.clientHeight);
		this.renderer.toneMapping = THREE.NoToneMapping;
		element.appendChild(this.renderer.domElement);
		const renderScene = new RenderPass(this.scene, this.camera);
		const bloomPass = new UnrealBloomPass(
			new THREE.Vector2(element.clientWidth, element.clientHeight),
			this.config.bloom.strength,
			this.config.bloom.radius,
			this.config.bloom.threshold,
		);
		const outputPass = new OutputPass();
		this.composer = new EffectComposer(this.renderer);
		this.composer.addPass(renderScene);
		this.composer.addPass(bloomPass);
		this.composer.addPass(outputPass);
		this.boundOnPointerDown = this.onPointerDown.bind(this);
		this.boundOnPointerUp = this.onPointerUp.bind(this);
		this.boundOnPointerMove = this.onPointerMove.bind(this);
		this.boundOnPointerLeave = this.onPointerLeave.bind(this);
		element.addEventListener("pointerdown", this.boundOnPointerDown);
		element.addEventListener("pointerup", this.boundOnPointerUp);
		element.addEventListener("pointermove", this.boundOnPointerMove);
		element.addEventListener("pointerleave", this.boundOnPointerLeave);
		if (typeof window !== "undefined") {
			this.reducedMotionQuery = window.matchMedia(
				"(prefers-reduced-motion: reduce)",
			);
			this.prefersReducedMotion = this.reducedMotionQuery.matches;
			this.reducedMotionQuery.addEventListener("change", (e) => {
				this.prefersReducedMotion = e.matches;
				Logger.debug(
					"ThreeDimScatterPlot",
					"Reduced motion preference changed",
					{
						prefersReducedMotion: this.prefersReducedMotion,
					},
				);
			});
		}
		this.animate();
	}
	private animate() {
		this.animationFrameId = requestAnimationFrame(this.animate.bind(this));
		this.updateColorTransition();
		this.updateHighlightRing();
		this.updateRings();
		this.updateAutoRotation();
		this.controls.update();
		this.composer.render();
	}
	private updateAutoRotation() {
		if (!this.autoRotate || this.prefersReducedMotion) {
			return;
		}
		const now = performance.now();
		if (this.lastAutoRotateTime === 0) {
			this.lastAutoRotateTime = now;
			this.autoRotateRampStartTime = now;
			return;
		}
		const delta = (now - this.lastAutoRotateTime) / 1000;
		this.lastAutoRotateTime = now;
		const rampElapsed = now - this.autoRotateRampStartTime;
		const rampT = Math.min(rampElapsed / this.AUTO_ROTATE_RAMP_DURATION, 1);
		const rampFactor = rampT * rampT;
		const angle =
			THREE.MathUtils.degToRad(this.autoRotateSpeed) * delta * rampFactor;
		this._autoRotateOffset.subVectors(
			this.camera.position,
			this.controls.target,
		);
		this._autoRotateSpherical.setFromVector3(this._autoRotateOffset);
		this._autoRotateSpherical.theta += angle;
		this._autoRotateOffset.setFromSpherical(this._autoRotateSpherical);
		this.camera.position.copy(this.controls.target).add(this._autoRotateOffset);
		this.camera.lookAt(this.controls.target);
		this.camera.updateMatrix();
	}
	updateViewportSize(width: number, height: number) {
		this.renderer.setSize(width, height);
		this.composer.setSize(width, height);
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
	}
	async loadZarr(
		store: string,
		path: string,
		name: string,
		displayType: "positions" | "colors",
		label: string,
		autoActivate: boolean = false,
		colorMap?: Record<string, string>,
	) {
		Logger.debug("ThreeDimScatterPlot", "Loading new zarr", { path });
		const zarrToLoad = await openArray({
			store: new HTTPStore(store),
			path: path,
			mode: "r",
		});
		let layerId: number = -1;
		const currentPositionsLayerId = this.layerManager.soloedLayers.positions;
		if (displayType === "positions" && currentPositionsLayerId !== -1) {
			Logger.debug("ThreeDimScatterPlot", "Replacing positions layer");
			layerId = this.layerManager.replaceLayer(
				name,
				displayType,
				label,
				currentPositionsLayerId,
			);
		} else {
			Logger.debug("ThreeDimScatterPlot", "Adding layer normally");
			layerId = this.layerManager.addLayer(name, displayType, label);
		}
		if (layerId === -1) {
			throw new Error("Layer ID is -1.");
		}
		const layer = this.layerManager.getLayer(layerId);
		layer.zarrArray = zarrToLoad;
		layer.colorMap = colorMap ?? null;
		if (displayType === "positions") {
			await this.drawPoints(layerId);
			this.layerManager.soloLayer("positions", layerId);
			const currentColorLayerId = this.layerManager.soloedLayers.colors;
			if (currentColorLayerId !== -1) {
				this.colorPoints(currentColorLayerId);
			}
		}
		if (displayType === "colors") {
			await layer.getAttributes();
			if (autoActivate) {
				this.layerManager.soloLayer("colors", layerId);
				await this.colorPoints(layerId);
			}
			layer.addEventListener("enabled", () => {
				Logger.debug("ThreeDimScatterPlot", "Enabled colors event", {
					layerId,
				});
				this.colorPoints(layerId);
			});
			layer.addEventListener("disabled", () => {
				Logger.debug("ThreeDimScatterPlot", "Disabled colors event");
				if (this.layerManager.soloedLayers.colors === -1) {
					this.disableColor();
				}
			});
			layer.addEventListener("newAttributeSelected", () => {
				Logger.debug("ThreeDimScatterPlot", "New attribute selected", {
					attribute: layer.selectedAttribute,
				});
				this.colorPoints(layerId);
			});
		}
		this.dispatchEvent(
			new CustomEvent<LayersChangedEventDetail>("layersChanged", {
				detail: { colorLayers: this.getColorLayers() },
			}),
		);
	}
	async drawPoints(layerId: number) {
		Logger.debug("ThreeDimScatterPlot", "Drawing points", { layerId });
		this.geometry = new THREE.BufferGeometry();
		const positions = await this.layerManager.getLayer(layerId).getTypedArray();
		this.geometry.setAttribute(
			"position",
			new THREE.BufferAttribute(positions, 3),
		);
		const pointCount = positions.length / 3;
		const initialColors = new Uint8Array(pointCount * 3).fill(255);
		this.geometry.setAttribute(
			"color",
			new THREE.BufferAttribute(initialColors, 3, true),
		);
		this.geometry.setAttribute(
			"colorNext",
			new THREE.BufferAttribute(new Uint8Array(initialColors), 3, true),
		);
		const animationPhases = new Float32Array(pointCount).fill(0.0);
		this.geometry.setAttribute(
			"animationPhase",
			new THREE.BufferAttribute(animationPhases, 1),
		);
		this.particleSystem = new THREE.Points(this.geometry, this.shaderMaterial);
		this.particleSystem.frustumCulled = false;
		this.scene.add(this.particleSystem);
	}
	async colorPoints(layerId: number) {
		Logger.debug("ThreeDimScatterPlot", "colorPoints called", { layerId });
		if (!this.geometry) {
			throw new Error("Geometry is not initialized. Call drawPoints first.");
		}
		const layer = this.layerManager.getLayer(layerId);
		const currentActiveLayer = this.layerManager.soloedLayers.colors;
		if (currentActiveLayer !== layerId) {
			Logger.debug("ThreeDimScatterPlot", "colorPoints SKIPPED: not active", {
				layerId,
				activeLayerId: currentActiveLayer,
			});
			return;
		}
		const {
			filteredData: colorCategories,
			originalData,
			selectedAttributeIndex,
			attributesLength,
		} = await layer.getTypedArrayWithSelectedAttributeFiltered();
		Logger.debug("ThreeDimScatterPlot", "Loaded color data", {
			attributesLength,
		});
		const inHighlightMode = layer.selectedAttribute !== "None";
		if (colorCategories instanceof Float32Array) {
			throw new Error("Color categories must be an Int32Array");
		}
		if (inHighlightMode) {
			Logger.debug("ThreeDimScatterPlot", "Highlighting mode", {
				attribute: layer.selectedAttribute,
				selectedAttributeIndex,
				attributesLength,
			});
		}
		const currentActiveLayerAfterLoad = this.layerManager.soloedLayers.colors;
		if (currentActiveLayerAfterLoad !== layerId) {
			Logger.debug(
				"ThreeDimScatterPlot",
				"colorPoints SKIPPED (after load): not active",
				{
					layerId,
					activeLayerId: currentActiveLayerAfterLoad,
				},
			);
			return;
		}
		let categoryColorLookup: [number, number, number][] | undefined;
		if (layer.colorMap && layer.attributesCache) {
			const fallbackScale = scaleSequential(interpolateTurbo);
			categoryColorLookup = layer.attributesCache.map((name, idx) => {
				const hex = layer.colorMap![name];
				if (hex && /^#[0-9A-Fa-f]{6}$/.test(hex)) {
					return [
						parseInt(hex.slice(1, 3), 16),
						parseInt(hex.slice(3, 5), 16),
						parseInt(hex.slice(5, 7), 16),
					] as [number, number, number];
				}
				const fallback = rgb(fallbackScale(idx / attributesLength));
				return [fallback.r, fallback.g, fallback.b] as [number, number, number];
			});
		}
		const colors = convertIntTypedArrayToCategoryColors(
			colorCategories,
			inHighlightMode,
			attributesLength,
			selectedAttributeIndex,
			originalData,
			this._dimFactor,
			this.pinnedPointIndices.size > 0 ? this.pinnedPointIndices : undefined,
			categoryColorLookup,
		);
		if (!inHighlightMode) {
			this.baseColors = colors.slice();
		}
		Logger.debug("ThreeDimScatterPlot", "colorPoints APPLYING colors", {
			layerId,
		});
		this.applyColorsThrottled(colors);
	}
	disableColor() {
		if (!this.geometry) {
			throw new Error("Geometry is not initialized. Call drawPoints first.");
		}
		const pointCount = this.geometry.getAttribute("position").count;
		const defaultColors = new Uint8Array(pointCount * 3).fill(255);
		this.applyColorsThrottled(defaultColors);
	}
	private applyColorsThrottled(colors: Uint8Array): void {
		throttledExecute(
			this.colorThrottleState,
			() => {
				if (this.prefersReducedMotion) {
					this.applyColorsImmediateUnthrottled(colors);
				} else {
					this.startColorTransitionUnthrottled(colors);
				}
			},
			WCAG_MIN_INTERVAL_MS,
		);
	}
	private applyColorsImmediateUnthrottled(colors: Uint8Array): void {
		if (!this.geometry) return;
		const colorAttr = this.geometry.getAttribute(
			"color",
		) as THREE.BufferAttribute;
		if (!colorAttr) return;
		for (let i = 0; i < colors.length; i++) {
			colorAttr.array[i] = colors[i];
		}
		colorAttr.needsUpdate = true;
		Logger.debug(
			"ThreeDimScatterPlot",
			"Colors applied immediately (reduced motion)",
			{
				colorCount: colors.length / 3,
			},
		);
	}
	private startColorTransitionUnthrottled(targetColors: Uint8Array) {
		if (!this.geometry) return;
		Logger.debug("ThreeDimScatterPlot", "Starting color transition");
		this.geometry.setAttribute(
			"colorNext",
			new THREE.BufferAttribute(targetColors, 3, true),
		);
		this.shaderMaterial.uniforms.colorBlend.value = 0.0;
		this.colorBlendStartTime = performance.now();
		this.isColorTransitioning = true;
	}
	private finalizeColorTransition() {
		if (!this.geometry) return;
		Logger.debug("ThreeDimScatterPlot", "Finalizing color transition");
		const colorNextAttr = this.geometry.getAttribute(
			"colorNext",
		) as THREE.BufferAttribute;
		const colorNextCopy = new Uint8Array(colorNextAttr.array as Uint8Array);
		this.geometry.setAttribute(
			"color",
			new THREE.BufferAttribute(colorNextCopy, 3, true),
		);
		this.shaderMaterial.uniforms.colorBlend.value = 0.0;
		this.isColorTransitioning = false;
		this.colorBlendStartTime = null;
	}
	private updateColorTransition() {
		if (!this.isColorTransitioning || this.colorBlendStartTime === null) {
			return;
		}
		const elapsed = performance.now() - this.colorBlendStartTime;
		const progress = Math.min(elapsed / this.colorTransitionDuration, 1.0);
		const easedProgress = 1 - (1 - progress) ** 5;
		this.shaderMaterial.uniforms.colorBlend.value = easedProgress;
		if (progress >= 1.0) {
			this.finalizeColorTransition();
		}
	}
	private updateHighlightRing(): void {
		const targetVisible = this.highlightTargetOpacity > 0;
		if (targetVisible) {
			if (!this.highlightHasEverTargeted) {
				this.highlightMesh.position.copy(this.highlightTargetPosition);
				this.highlightHasEverTargeted = true;
			} else {
				this.highlightMesh.position.lerp(
					this.highlightTargetPosition,
					this.HIGHLIGHT_LERP_FACTOR,
				);
			}
			this.highlightMaterial.opacity = Math.min(
				1.0,
				this.highlightMaterial.opacity + this.HIGHLIGHT_OPACITY_SPEED,
			);
			this.highlightMesh.visible = true;
			this.highlightMesh.lookAt(this.camera.position);
		} else {
			this.highlightMaterial.opacity = Math.max(
				0,
				this.highlightMaterial.opacity - this.HIGHLIGHT_OPACITY_SPEED,
			);
			if (this.highlightMaterial.opacity <= 0) {
				this.highlightMesh.visible = false;
			}
		}
	}
	showRings(pointIndices: number[]): void {
		this.pinnedPointIndices = new Set(pointIndices);
		if (pointIndices.length === 0 || !this.geometry) {
			this.clearRings();
			return;
		}
		const positions = this.geometry.getAttribute("position");
		if (!this.ringsMaterial) {
			this.ringsMaterial = new THREE.MeshBasicMaterial({
				color: new THREE.Color(3, 3, 3),
				side: THREE.DoubleSide,
				transparent: true,
				opacity: 0,
				depthTest: false,
				blending: THREE.AdditiveBlending,
			});
		} else {
			this.ringsMaterial.opacity = 0;
		}
		this.ringsTargetOpacity = 1;
		this.ringsFadeStartOpacity = 0;
		this.ringsFadeStartTime = performance.now();
		if (this.ringsInstancedMesh) {
			this.scene.remove(this.ringsInstancedMesh);
			this.ringsInstancedMesh.dispose();
		}
		this.ringsInstancedMesh = new THREE.InstancedMesh(
			this.highlightRingGeometry,
			this.ringsMaterial,
			pointIndices.length,
		);
		const matrix = new THREE.Matrix4();
		for (let i = 0; i < pointIndices.length; i++) {
			const idx = pointIndices[i];
			matrix.setPosition(
				positions.getX(idx),
				positions.getY(idx),
				positions.getZ(idx),
			);
			this.ringsInstancedMesh.setMatrixAt(i, matrix);
		}
		this.ringsInstancedMesh.instanceMatrix.needsUpdate = true;
		this.scene.add(this.ringsInstancedMesh);
	}
	clearRings(): void {
		this.pinnedPointIndices.clear();
		this.ringsTargetOpacity = 0;
		if (this.ringsInstancedMesh) {
			this.scene.remove(this.ringsInstancedMesh);
			this.ringsInstancedMesh.dispose();
			this.ringsInstancedMesh = null;
		}
		if (this.ringsMaterial) {
			this.ringsMaterial.dispose();
			this.ringsMaterial = null;
		}
	}
	private updateRings(): void {
		if (!this.ringsInstancedMesh || !this.ringsMaterial) return;
		if (this.ringsMaterial.opacity !== this.ringsTargetOpacity) {
			const elapsed = performance.now() - this.ringsFadeStartTime;
			const t = Math.min(1, elapsed / this.RINGS_FADE_DURATION_MS);
			this.ringsMaterial.opacity =
				this.ringsFadeStartOpacity +
				(this.ringsTargetOpacity - this.ringsFadeStartOpacity) * t;
		}
		const count = this.ringsInstancedMesh.count;
		const matrix = new THREE.Matrix4();
		const position = new THREE.Vector3();
		const quaternion = new THREE.Quaternion();
		const scale = new THREE.Vector3(1, 1, 1);
		const lookMatrix = new THREE.Matrix4();
		lookMatrix.lookAt(
			this.camera.position,
			new THREE.Vector3(0, 0, 0),
			this.camera.up,
		);
		quaternion.setFromRotationMatrix(lookMatrix);
		for (let i = 0; i < count; i++) {
			this.ringsInstancedMesh.getMatrixAt(i, matrix);
			position.setFromMatrixPosition(matrix);
			matrix.compose(position, quaternion, scale);
			this.ringsInstancedMesh.setMatrixAt(i, matrix);
		}
		this.ringsInstancedMesh.instanceMatrix.needsUpdate = true;
	}
	private applySearchColors(matchedPointIndices: number[]): void {
		if (!this.geometry) return;
		const positions = this.geometry.getAttribute("position");
		const pointCount = positions.count;
		const matchedSet = new Set(matchedPointIndices);
		const YELLOW = [255, 255, 0];
		const GREYED = [3, 3, 3];
		const colors = new Uint8Array(pointCount * 3);
		for (let i = 0; i < pointCount; i++) {
			if (matchedSet.has(i)) {
				colors[i * 3] = YELLOW[0];
				colors[i * 3 + 1] = YELLOW[1];
				colors[i * 3 + 2] = YELLOW[2];
			} else if (this.baseColors) {
				colors[i * 3] = Math.round(this.baseColors[i * 3] * this._dimFactor);
				colors[i * 3 + 1] = Math.round(
					this.baseColors[i * 3 + 1] * this._dimFactor,
				);
				colors[i * 3 + 2] = Math.round(
					this.baseColors[i * 3 + 2] * this._dimFactor,
				);
			} else {
				colors[i * 3] = GREYED[0];
				colors[i * 3 + 1] = GREYED[1];
				colors[i * 3 + 2] = GREYED[2];
			}
		}
		this.applyColorsThrottled(colors);
	}
	private applyHighlightSizeScaling(matchedPointIndices: number[]): void {
		if (!this.geometry) return;
		const animationPhaseAttr = this.geometry.getAttribute(
			"animationPhase",
		) as THREE.BufferAttribute;
		if (!animationPhaseAttr) return;
		const matchedSet = new Set(matchedPointIndices);
		this.currentHighlightedIndices = matchedSet;
		this.shaderMaterial.uniforms.animationMaxScale.value =
			this.HIGHLIGHT_SIZE_SCALE;
		this.shaderMaterial.uniforms.animationTime.value = 0.5;
		for (let i = 0; i < animationPhaseAttr.count; i++) {
			animationPhaseAttr.setX(i, matchedSet.has(i) ? 1.0 : 0.0);
		}
		animationPhaseAttr.needsUpdate = true;
		Logger.debug("ThreeDimScatterPlot", "Applied highlight size scaling", {
			highlightedCount: matchedSet.size,
			scale: this.HIGHLIGHT_SIZE_SCALE,
		});
	}
	setControlsTarget(x: number, y: number, z: number) {
		this.controls.target.set(x, y, z);
	}
	setAutoRotate(enabled: boolean) {
		this.autoRotate = enabled;
		this.lastAutoRotateTime = 0;
	}
	getAutoRotate(): boolean {
		return this.autoRotate;
	}
	setAutoRotateSpeed(speed: number) {
		this.autoRotateSpeed = speed;
	}
	private onPointerDown(event: PointerEvent) {
		if (!event.isPrimary) return;
		if (this.autoRotate) {
			this.autoRotate = false;
			this.lastAutoRotateTime = 0;
			this.dispatchEvent(
				new CustomEvent("autoRotateChanged", {
					detail: { enabled: false },
				}),
			);
		}
		this.activePointerId = event.pointerId;
		this.pointerDownTime = performance.now();
		this.pointerDownPosition = { x: event.clientX, y: event.clientY };
	}
	private onPointerMove(event: PointerEvent) {
		if (event.pointerType === "touch") {
			return;
		}
		this.updateHoverFromPointer(event);
	}
	private onPointerUp(event: PointerEvent) {
		if (event.pointerId !== this.activePointerId) return;
		const tapDuration = performance.now() - this.pointerDownTime;
		const movement = this.pointerDownPosition
			? Math.hypot(
					event.clientX - this.pointerDownPosition.x,
					event.clientY - this.pointerDownPosition.y,
				)
			: 0;
		const MAX_TAP_DURATION = 200;
		const MAX_TAP_MOVEMENT = 10;
		const isTap = tapDuration < MAX_TAP_DURATION && movement < MAX_TAP_MOVEMENT;
		if (event.pointerType === "touch" && isTap) {
			this.handleTouchTap(event);
		} else if (event.pointerType !== "touch" && isTap) {
			this.handleClick(event);
		}
		this.activePointerId = null;
		this.pointerDownPosition = null;
	}
	private onPointerLeave(event: PointerEvent) {
		if (this.touchTooltipLocked) return;
		if (event.pointerType !== "touch") {
			this.hoveredPointIndex = null;
			this.highlightTargetOpacity = 0;
			this.dispatchEvent(
				new CustomEvent<PointHoverEventDetail>("pointHover", {
					detail: {
						pointIndex: null,
						position: null,
						screenPosition: null,
						category: null,
						source: "mouse",
					},
				}),
			);
		}
	}
	private updateHoverFromPointer(event: PointerEvent) {
		const rect = this.renderer.domElement.getBoundingClientRect();
		this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
		this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
		if (!this.particleSystem) return;
		this.raycaster.setFromCamera(this.mouse, this.camera);
		const intersects = this.raycaster.intersectObject(this.particleSystem);
		intersects.sort((a, b) => (a.distanceToRay ?? 0) - (b.distanceToRay ?? 0));
		const newIndex =
			intersects.length > 0 ? (intersects[0].index ?? null) : null;
		if (newIndex !== null && this.geometry) {
			const positions = this.geometry.getAttribute("position");
			this.highlightTargetPosition.set(
				positions.getX(newIndex),
				positions.getY(newIndex),
				positions.getZ(newIndex),
			);
			this.highlightTargetOpacity = 1;
		} else {
			this.highlightTargetOpacity = 0;
		}
		if (newIndex !== null || newIndex !== this.hoveredPointIndex) {
			this.hoveredPointIndex = newIndex;
			this.dispatchEvent(
				new CustomEvent<PointHoverEventDetail>("pointHover", {
					detail: this.getPointEventDetail(newIndex, event),
				}),
			);
		}
	}
	private handleTouchTap(event: PointerEvent) {
		const rect = this.renderer.domElement.getBoundingClientRect();
		this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
		this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
		if (!this.particleSystem) return;
		this.raycaster.setFromCamera(this.mouse, this.camera);
		const intersects = this.raycaster.intersectObject(this.particleSystem);
		intersects.sort((a, b) => (a.distanceToRay ?? 0) - (b.distanceToRay ?? 0));
		const tappedIndex =
			intersects.length > 0 ? (intersects[0].index ?? null) : null;
		if (tappedIndex !== null) {
			this.hoveredPointIndex = tappedIndex;
			this.touchTooltipLocked = true;
			if (this.geometry) {
				const positions = this.geometry.getAttribute("position");
				this.highlightTargetPosition.set(
					positions.getX(tappedIndex),
					positions.getY(tappedIndex),
					positions.getZ(tappedIndex),
				);
				this.highlightTargetOpacity = 1;
			}
			this.dispatchEvent(
				new CustomEvent<PointHoverEventDetail>("pointHover", {
					detail: this.getPointEventDetail(tappedIndex, event, "touch"),
				}),
			);
			const pointData = this.getPointData(tappedIndex);
			if (pointData) {
				this.dispatchEvent(
					new CustomEvent<PointClickEventDetail>("pointClick", {
						detail: {
							pointIndex: tappedIndex,
							position: pointData.position,
							category: pointData.category,
						},
					}),
				);
			}
		} else {
			if (this.touchTooltipLocked) {
				this.touchTooltipLocked = false;
				this.hoveredPointIndex = null;
				this.highlightTargetOpacity = 0;
				this.dispatchEvent(
					new CustomEvent<PointHoverEventDetail>("pointHover", {
						detail: {
							pointIndex: null,
							position: null,
							screenPosition: null,
							category: null,
							source: "touch",
						},
					}),
				);
			}
		}
	}
	private handleClick(event: PointerEvent) {
		const rect = this.renderer.domElement.getBoundingClientRect();
		this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
		this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
		if (!this.particleSystem) return;
		this.raycaster.setFromCamera(this.mouse, this.camera);
		const intersects = this.raycaster.intersectObject(this.particleSystem);
		intersects.sort((a, b) => (a.distanceToRay ?? 0) - (b.distanceToRay ?? 0));
		if (intersects.length > 0 && intersects[0].index !== undefined) {
			const pointIndex = intersects[0].index;
			const pointData = this.getPointData(pointIndex);
			if (pointData) {
				this.dispatchEvent(
					new CustomEvent<PointClickEventDetail>("pointClick", {
						detail: {
							pointIndex,
							position: pointData.position,
							category: pointData.category,
						},
					}),
				);
			}
		}
	}
	private getPointEventDetail(
		pointIndex: number | null,
		event: PointerEvent,
		source: "mouse" | "touch" = "mouse",
	): PointHoverEventDetail {
		if (pointIndex === null) {
			return {
				pointIndex: null,
				position: null,
				screenPosition: null,
				category: null,
				source,
			};
		}
		const pointData = this.getPointData(pointIndex);
		return {
			pointIndex,
			position: pointData?.position ?? null,
			screenPosition: { x: event.clientX, y: event.clientY },
			category: pointData?.category ?? null,
			source,
		};
	}
	projectToScreen(position: { x: number; y: number; z: number }): {
		x: number;
		y: number;
	} | null {
		const vector = new THREE.Vector3(position.x, position.y, position.z);
		vector.project(this.camera);
		if (vector.z > 1) return null;
		const rect = this.renderer.domElement.getBoundingClientRect();
		return {
			x: (vector.x * 0.5 + 0.5) * rect.width + rect.left,
			y: (-vector.y * 0.5 + 0.5) * rect.height + rect.top,
		};
	}
	getCategories(): string[] {
		const colorLayerId = this.layerManager.soloedLayers.colors;
		if (colorLayerId === -1) return [];
		const layer = this.layerManager.getLayer(colorLayerId);
		const categories = layer.attributesCache ?? [];
		return [...categories].sort((a, b) =>
			a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
		);
	}
	getCategoryColors(): Record<string, string> {
		const colorLayerId = this.layerManager.soloedLayers.colors;
		if (colorLayerId === -1) return {};
		const layer = this.layerManager.getLayer(colorLayerId);
		const categories = layer.attributesCache ?? [];
		if (layer.colorMap) {
			const colorScale = scaleSequential(interpolateTurbo);
			const result: Record<string, string> = {};
			for (let i = 0; i < categories.length; i++) {
				result[categories[i]] =
					layer.colorMap[categories[i]] ??
					rgb(colorScale(i / categories.length)).formatHex();
			}
			return result;
		}
		const colorScale = scaleSequential(interpolateTurbo);
		const result: Record<string, string> = {};
		for (let i = 0; i < categories.length; i++) {
			result[categories[i]] = rgb(
				colorScale(i / categories.length),
			).formatHex();
		}
		return result;
	}
	getPointData(pointIndex: number): PointData | null {
		if (!this.geometry || pointIndex < 0) return null;
		const positions = this.geometry.getAttribute("position");
		if (pointIndex >= positions.count) return null;
		return {
			index: pointIndex,
			position: {
				x: positions.getX(pointIndex),
				y: positions.getY(pointIndex),
				z: positions.getZ(pointIndex),
			},
			category: this.getCategoryForPoint(pointIndex),
		};
	}
	private getCategoryForPoint(pointIndex: number): string | null {
		const colorLayerId = this.layerManager.soloedLayers.colors;
		if (colorLayerId === -1) return null;
		const layer = this.layerManager.getLayer(colorLayerId);
		const categoryIndex = layer.typedArrayCache?.[pointIndex];
		if (categoryIndex === undefined || categoryIndex === null) return null;
		return layer.attributesCache?.[categoryIndex] ?? null;
	}
	getPointIndicesForCategory(category: string): number[] {
		const colorLayerId = this.layerManager.soloedLayers.colors;
		if (colorLayerId === -1) return [];
		const layer = this.layerManager.getLayer(colorLayerId);
		if (!layer.attributesCache || !layer.typedArrayCache) return [];
		const categoryIndex = layer.attributesCache.indexOf(category);
		if (categoryIndex === -1) return [];
		const matchedIndices: number[] = [];
		for (let i = 0; i < layer.typedArrayCache.length; i++) {
			if (layer.typedArrayCache[i] === categoryIndex) {
				matchedIndices.push(i);
			}
		}
		return matchedIndices;
	}
	setDimFactor(factor: number) {
		this._dimFactor = factor;
	}
	getDimFactor(): number {
		return this._dimFactor;
	}
	highlightByCategory(category: string | null) {
		const colorLayerId = this.layerManager.soloedLayers.colors;
		if (colorLayerId === -1) return;
		const layer = this.layerManager.getLayer(colorLayerId);
		layer.selectAttribute(category ?? "None");
		this.dispatchEvent(
			new CustomEvent<HighlightChangeEventDetail>("highlightChange", {
				detail: { category },
			}),
		);
	}
	clearHighlight() {
		clearThrottle(this.colorThrottleState);
		if (this.geometry && this.currentHighlightedIndices.size > 0) {
			const animationPhaseAttr = this.geometry.getAttribute(
				"animationPhase",
			) as THREE.BufferAttribute;
			if (animationPhaseAttr) {
				for (const index of this.currentHighlightedIndices) {
					animationPhaseAttr.setX(index, 0.0);
				}
				animationPhaseAttr.needsUpdate = true;
			}
			this.currentHighlightedIndices.clear();
		}
		const colorLayerId = this.layerManager.soloedLayers.colors;
		if (colorLayerId !== -1) {
			this.colorPoints(colorLayerId);
		}
	}
	searchCategories(query: string): SearchResults {
		const categories = this.getCategories();
		const lowerQuery = query.toLowerCase();
		const matchedCategories = categories.filter((cat) =>
			cat.toLowerCase().includes(lowerQuery),
		);
		const allPointIndices: number[] = [];
		for (const category of matchedCategories) {
			allPointIndices.push(...this.getPointIndicesForCategory(category));
		}
		return {
			pointIndices: allPointIndices,
			matchedCategories,
			pointCount: allPointIndices.length,
		};
	}
	highlightPoints(indices: number[], _options?: AnimationOptions): void {
		this.applySearchColors(indices);
		this.applyHighlightSizeScaling(indices);
		this.dispatchEvent(
			new CustomEvent("highlightPoints", {
				detail: {
					pointIndices: indices,
					pointCount: indices.length,
				},
			}),
		);
	}
	setPointSize(value: number) {
		this.shaderMaterial.uniforms.size.value = value;
		this.config.pointSize = value;
	}
	setBloomThreshold(value: number) {
		const bloomPass = this.composer.passes.find(
			(pass) => pass instanceof UnrealBloomPass,
		) as UnrealBloomPass;
		if (bloomPass) bloomPass.threshold = value;
		this.config.bloom.threshold = value;
	}
	setBloomStrength(value: number) {
		const bloomPass = this.composer.passes.find(
			(pass) => pass instanceof UnrealBloomPass,
		) as UnrealBloomPass;
		if (bloomPass) bloomPass.strength = value;
		this.config.bloom.strength = value;
	}
	setBloomRadius(value: number) {
		const bloomPass = this.composer.passes.find(
			(pass) => pass instanceof UnrealBloomPass,
		) as UnrealBloomPass;
		if (bloomPass) bloomPass.radius = value;
		this.config.bloom.radius = value;
	}
	getConfig(): ScatterPlotConfig {
		return { ...this.config };
	}
	getColorLayers(): {
		label: string;
		id: number;
	}[] {
		return Object.entries(
			this.layerManager.getLayerLabelIdLookup("colors"),
		).map(([label, id]) => ({ label, id: id as number }));
	}
	getPointCount(): number {
		const positions = this.geometry?.getAttribute("position");
		return positions?.count ?? 0;
	}
	setActiveColorLayer(layerId: number) {
		Logger.debug("ThreeDimScatterPlot", "setActiveColorLayer", { layerId });
		const previousLayerId = this.layerManager.soloedLayers.colors;
		if (layerId !== -1 && layerId !== previousLayerId) {
			this.clearHighlight();
		}
		this.layerManager.soloLayer("colors", layerId);
		if (layerId !== -1) {
			Logger.debug(
				"ThreeDimScatterPlot",
				"setActiveColorLayer calling colorPoints",
				{ layerId },
			);
			this.colorPoints(layerId);
		}
	}
	dispose() {
		if (this.animationFrameId !== null) {
			cancelAnimationFrame(this.animationFrameId);
			this.animationFrameId = null;
		}
		clearThrottle(this.colorThrottleState);
		this.currentHighlightedIndices.clear();
		if (this.reducedMotionQuery) {
			this.reducedMotionQuery = null;
		}
		this.containerElement.removeEventListener(
			"pointerdown",
			this.boundOnPointerDown,
		);
		this.containerElement.removeEventListener(
			"pointerup",
			this.boundOnPointerUp,
		);
		this.containerElement.removeEventListener(
			"pointermove",
			this.boundOnPointerMove,
		);
		this.containerElement.removeEventListener(
			"pointerleave",
			this.boundOnPointerLeave,
		);
		this.geometry?.dispose();
		this.shaderMaterial.dispose();
		this.renderer.dispose();
		this.controls.dispose();
		this.scene.remove(this.highlightMesh);
		this.highlightRingGeometry.dispose();
		this.highlightMaterial.dispose();
		this.clearRings();
		if (this.particleSystem) {
			this.scene.remove(this.particleSystem);
		}
		this.renderer.domElement.remove();
	}
}
