import { Button } from "@czi-sds/components";

interface ChatbotSectionProps {
	heading: string;
	paragraphs: string[];
	ctaText: string;
	ctaUrl: string;
	screenshotSrc: string;
	screenshotAlt: string;
}

export default function ChatbotSection({
	heading,
	paragraphs,
	ctaText,
	ctaUrl,
	screenshotSrc,
	screenshotAlt,
}: ChatbotSectionProps) {
	return (
		<div className="w-full py-[calc(var(--spacing-sds-xl)*5)] bg-black">
			<div className="page-wrap max-w-6xl">
				<div className="grid grid-cols-1 md:grid-cols-2 gap-sds-xxl items-center">
					<div>
						<h2 className="prose-sds-title-s-700-wide mb-sds-l text-white">
							{heading}
						</h2>

						{paragraphs.map((paragraph, index) => (
							<p
								key={paragraph}
								className={`prose-sds-body-l-400-wide text-neutral-300 ${
									index < paragraphs.length - 1 ? "mb-sds-m" : "mb-sds-xl"
								}`}
							>
								{paragraph}
							</p>
						))}

						<a href={ctaUrl} target="_blank" rel="noopener noreferrer">
							<Button sdsType="primary" sdsStyle="solid">
								{ctaText}
							</Button>
						</a>
					</div>

					<img
						src={screenshotSrc}
						alt={screenshotAlt}
						className="rounded-2xl w-full h-auto"
					/>
				</div>
			</div>
		</div>
	);
}
