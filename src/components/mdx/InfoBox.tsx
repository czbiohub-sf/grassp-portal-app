import {
	Button,
	ContentCard,
	ContentCardActions,
	ContentCardBody,
	Icon,
} from "@czi-sds/components";
import type { ReactNode } from "react";

interface InfoBoxProps {
	title: string;
	subtitle: string;
	category: string;
	image: ReactNode;
	linkTitle: string;
	linkUrl: string;
}

export default function InfoBox({
	title,
	subtitle,
	category,
	image,
	linkTitle,
	linkUrl,
}: InfoBoxProps) {
	return (
		<ContentCard
			classes={{ cardPaper: "w-full" }}
			titleText={title}
			overlineText={category}
			sdsType="narrow"
			visualElementType="image"
			imageSize={256}
			clickableCard
			clickableCardProps={{
				component: "a",
				href: linkUrl,
				target: "_blank",
				rel: "noopener noreferrer",
			}}
			image={image}
		>
			<ContentCardBody>{subtitle}</ContentCardBody>
			<ContentCardActions>
				<Button
					sdsType="primary"
					sdsStyle="minimal"
					endIcon={<Icon sdsIcon="ChevronRight" sdsSize="xs" />}
				>
					{linkTitle}
				</Button>
			</ContentCardActions>
		</ContentCard>
	);
}
