import {
	Button,
	ContentCard,
	ContentCardActions,
	ContentCardBody,
	Icon,
	Link,
} from "@czi-sds/components";

type EcosystemCard = {
	title: string;
	category: string;
	subtitle: string;
	image: string;
	imageAlt: string;
	linkTitle: string;
	linkUrl: string;
};

interface EcosystemSectionProps {
	heading: string;
	description: string;
	descriptionLinkText?: string;
	descriptionLinkUrl?: string;
	cards: EcosystemCard[];
}

const SECTION_ID = "explore-the-ecosystem";

export default function EcosystemSection({
	heading,
	description,
	descriptionLinkText,
	descriptionLinkUrl,
	cards,
}: EcosystemSectionProps) {
	return (
		<div
			id={SECTION_ID}
			className="page-wrap mb-sds-xxl py-[calc(var(--spacing-sds-xl)*5)]"
		>
			<h2 className="prose-sds-title-s-700-wide mb-sds-m">{heading}</h2>
			<p className="prose-sds-body-m-400-wide mb-sds-xl max-w-150">
				{descriptionLinkText && descriptionLinkUrl && (
					<>
						<Link
							href={descriptionLinkUrl}
							sdsStyle="default"
							fontWeight="bold"
							style={{ fontSize: "inherit" }}
						>
							{descriptionLinkText}
						</Link>{" "}
					</>
				)}
				{description}
			</p>
			<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-sds-l">
				{cards.map((card) => (
					<div className="flex" key={card.title}>
						<ContentCard
							classes={{ cardPaper: "w-full" }}
							titleText={card.title}
							overlineText={card.category}
							sdsType="narrow"
							visualElementType="image"
							imageSize={256}
							clickableCard
							clickableCardProps={{
								component: "a",
								href: card.linkUrl,
								target: "_blank",
								rel: "noopener noreferrer",
							}}
							image={
								<img
									src={card.image}
									alt={card.imageAlt}
									style={{
										objectFit: "cover",
										height: "100%",
										width: "100%",
										aspectRatio: "1/1",
									}}
								/>
							}
						>
							<ContentCardBody>{card.subtitle}</ContentCardBody>
							<ContentCardActions>
								<Button
									sdsType="primary"
									sdsStyle="minimal"
									endIcon={<Icon sdsIcon="ChevronRight" sdsSize="xs" />}
								>
									{card.linkTitle}
								</Button>
							</ContentCardActions>
						</ContentCard>
					</div>
				))}
			</div>
		</div>
	);
}
