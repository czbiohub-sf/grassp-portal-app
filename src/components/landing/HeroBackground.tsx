import { useEffect, useMemo, useRef, useState } from "react";

interface NetworkNode {
	x: number;
	y: number;
	color: string;
	baseX: number;
	baseY: number;
	floatOffsetX: number;
	floatOffsetY: number;
	floatSpeed: number;
}

interface Cluster {
	centerX: number;
	centerY: number;
	color: string;
	count: number;
	points?: {
		x: number;
		y: number;
		baseX: number;
		baseY: number;
		phase: number;
	}[];
}

const COLORS = [
	"rgba(138, 127, 255, 0.3)",
	"rgba(138, 127, 255, 0.4)",
	"rgba(91, 48, 255, 0.35)",
	"rgba(91, 48, 255, 0.3)",
	"rgba(61, 0, 76, 0.4)",
];

const WIDTH = 1920;
const HEIGHT = 600;

function HeroBackgroundInner() {
	const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
	const [animationFrame, setAnimationFrame] = useState(0);
	const containerRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const handleMouseMove = (e: MouseEvent) => {
			if (containerRef.current) {
				const rect = containerRef.current.getBoundingClientRect();
				setMousePos({
					x: (e.clientX - rect.left) / rect.width,
					y: (e.clientY - rect.top) / rect.height,
				});
			}
		};

		window.addEventListener("mousemove", handleMouseMove);
		return () => window.removeEventListener("mousemove", handleMouseMove);
	}, []);

	useEffect(() => {
		let rafId: number;
		const startTime = Date.now();

		const animate = () => {
			const elapsed = Date.now() - startTime;
			setAnimationFrame(elapsed / 1000);
			rafId = requestAnimationFrame(animate);
		};

		rafId = requestAnimationFrame(animate);
		return () => cancelAnimationFrame(rafId);
	}, []);

	const { networkNodes, clusters, transitionParticles } = useMemo(() => {
		const networkNodes: NetworkNode[] = [];
		for (let i = 0; i < 25; i++) {
			const baseX = Math.random() * (WIDTH * 0.35) + 50;
			const baseY = Math.random() * HEIGHT;
			networkNodes.push({
				x: baseX,
				y: baseY,
				baseX,
				baseY,
				color: COLORS[Math.floor(Math.random() * COLORS.length)],
				floatOffsetX: Math.random() * Math.PI * 2,
				floatOffsetY: Math.random() * Math.PI * 2,
				floatSpeed: 0.5 + Math.random() * 0.5,
			});
		}

		const clusterDefs: Cluster[] = [
			{
				centerX: WIDTH * 0.7,
				centerY: HEIGHT * 0.3,
				color: COLORS[0],
				count: 30,
			},
			{
				centerX: WIDTH * 0.75,
				centerY: HEIGHT * 0.6,
				color: COLORS[1],
				count: 25,
			},
			{
				centerX: WIDTH * 0.85,
				centerY: HEIGHT * 0.45,
				color: COLORS[2],
				count: 20,
			},
			{
				centerX: WIDTH * 0.65,
				centerY: HEIGHT * 0.7,
				color: COLORS[3],
				count: 22,
			},
			{
				centerX: WIDTH * 0.8,
				centerY: HEIGHT * 0.2,
				color: COLORS[4],
				count: 18,
			},
		];

		const clusters = clusterDefs.map((cluster) => {
			const points: {
				x: number;
				y: number;
				baseX: number;
				baseY: number;
				phase: number;
			}[] = [];
			for (let i = 0; i < cluster.count; i++) {
				const angle = Math.random() * Math.PI * 2;
				const radius = Math.random() * 60 + 20;
				const x = cluster.centerX + Math.cos(angle) * radius;
				const y = cluster.centerY + Math.sin(angle) * radius;
				if (x >= WIDTH * 0.5 && x <= WIDTH - 50 && y >= 0 && y <= HEIGHT) {
					points.push({
						x,
						y,
						baseX: x,
						baseY: y,
						phase: Math.random() * Math.PI * 2,
					});
				}
			}
			return { ...cluster, points };
		});

		const transitionParticles: {
			x: number;
			y: number;
			size: number;
			color: string;
			baseX: number;
			phase: number;
		}[] = [];
		for (let i = 0; i < 40; i++) {
			const progress = i / 40;
			const baseX = WIDTH * 0.35 + progress * (WIDTH * 0.3);
			const y = HEIGHT * (0.2 + Math.sin(progress * Math.PI * 3 + i) * 0.3);
			const size = 2 + Math.sin(progress * Math.PI) * 2;
			const colorIndex = Math.floor(progress * COLORS.length) % COLORS.length;
			transitionParticles.push({
				x: baseX,
				y,
				size,
				color: COLORS[colorIndex],
				baseX,
				phase: progress * Math.PI * 2,
			});
		}

		return { networkNodes, clusters, transitionParticles };
	}, []);

	const animatedNetworkNodes = useMemo(() => {
		return networkNodes.map((node) => {
			const floatX =
				Math.sin(animationFrame * node.floatSpeed + node.floatOffsetX) * 8;
			const floatY =
				Math.cos(animationFrame * node.floatSpeed * 0.7 + node.floatOffsetY) *
				8;
			const parallaxX = (mousePos.x - 0.5) * 30;
			const parallaxY = (mousePos.y - 0.5) * 30;
			return {
				...node,
				x: node.baseX + floatX + parallaxX * 0.3,
				y: node.baseY + floatY + parallaxY * 0.3,
			};
		});
	}, [networkNodes, animationFrame, mousePos]);

	const animatedEdges = useMemo(() => {
		const edges: {
			x1: number;
			y1: number;
			x2: number;
			y2: number;
			opacity: number;
		}[] = [];
		for (let i = 0; i < animatedNetworkNodes.length; i++) {
			for (let j = i + 1; j < animatedNetworkNodes.length; j++) {
				const dx = animatedNetworkNodes[j].x - animatedNetworkNodes[i].x;
				const dy = animatedNetworkNodes[j].y - animatedNetworkNodes[i].y;
				const distance = Math.sqrt(dx * dx + dy * dy);
				if (distance < 150) {
					edges.push({
						x1: animatedNetworkNodes[i].x,
						y1: animatedNetworkNodes[i].y,
						x2: animatedNetworkNodes[j].x,
						y2: animatedNetworkNodes[j].y,
						opacity: 0.6 * (1 - distance / 150),
					});
				}
			}
		}
		return edges;
	}, [animatedNetworkNodes]);

	const animatedParticles = useMemo(() => {
		return transitionParticles.map((particle) => ({
			...particle,
			x: particle.baseX + Math.sin(animationFrame * 0.5 + particle.phase) * 15,
			y: particle.y + Math.cos(animationFrame * 0.3 + particle.phase) * 10,
		}));
	}, [transitionParticles, animationFrame]);

	const animatedClusters = useMemo(() => {
		return clusters.map((cluster) => ({
			...cluster,
			points: cluster.points?.map((point) => {
				const pulse = Math.sin(animationFrame * 2 + point.phase) * 2;
				const parallaxX = (mousePos.x - 0.5) * 15;
				const parallaxY = (mousePos.y - 0.5) * 15;
				return {
					...point,
					x: point.baseX + pulse + parallaxX * 0.2,
					y: point.baseY + pulse + parallaxY * 0.2,
				};
			}),
		}));
	}, [clusters, animationFrame, mousePos]);

	return (
		<div ref={containerRef} className="absolute inset-0 w-full h-full">
			<svg
				viewBox="0 0 1920 600"
				preserveAspectRatio="xMidYMid slice"
				className="w-full h-full"
				style={{ opacity: 0.6 }}
				aria-hidden="true"
			>
				<defs>
					{COLORS.map((_, index) => (
						<filter
							// biome-ignore lint/suspicious/noArrayIndexKey: static COLORS array
							key={`glow-${index}`}
							id={`glow-${index}`}
							x="-50%"
							y="-50%"
							width="200%"
							height="200%"
						>
							<feGaussianBlur stdDeviation="3" result="coloredBlur" />
							<feMerge>
								<feMergeNode in="coloredBlur" />
								<feMergeNode in="SourceGraphic" />
							</feMerge>
						</filter>
					))}
				</defs>

				<g>
					{animatedEdges.map((edge, index) => (
						<line
							// biome-ignore lint/suspicious/noArrayIndexKey: animation frame array
							key={`edge-${index}`}
							x1={edge.x1}
							y1={edge.y1}
							x2={edge.x2}
							y2={edge.y2}
							stroke="rgba(148, 163, 184, 0.3)"
							strokeWidth="1.5"
							opacity={edge.opacity}
						/>
					))}
				</g>

				<g>
					{animatedNetworkNodes.map((node, index) => (
						<circle
							// biome-ignore lint/suspicious/noArrayIndexKey: animation frame array
							key={`node-${index}`}
							cx={node.x}
							cy={node.y}
							r="4"
							fill={node.color}
							filter={`url(#glow-${COLORS.indexOf(node.color)})`}
						/>
					))}
				</g>

				<g>
					{animatedParticles.map((particle) => (
						<circle
							key={`particle-${particle.baseX}-${particle.phase}`}
							cx={particle.x}
							cy={particle.y}
							r={particle.size}
							fill={particle.color}
							opacity="0.5"
						/>
					))}
				</g>

				<g>
					{animatedClusters.map((cluster) => (
						<g key={`cluster-${cluster.centerX}-${cluster.centerY}`}>
							{cluster.points?.map((point) => (
								<circle
									key={`cp-${point.baseX}-${point.baseY}`}
									cx={point.x}
									cy={point.y}
									r="3"
									fill={cluster.color}
								/>
							))}
							<circle
								cx={cluster.centerX}
								cy={cluster.centerY}
								r="8"
								fill={cluster.color}
								filter={`url(#glow-${COLORS.indexOf(cluster.color)})`}
							/>
						</g>
					))}
				</g>
			</svg>
		</div>
	);
}

// Client-only wrapper (replaces Next.js dynamic(..., { ssr: false }))
export default function HeroBackground() {
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);
	if (!mounted) return <div className="absolute inset-0 w-full h-full" />;
	return <HeroBackgroundInner />;
}
