import { Button, Icon, Link } from "@czi-sds/components";
import NextLinkBase from "next/link";
import { ProteinSearchBox } from "../proteins/ProteinSearchBox";
import {
	PROTEIN_SEARCH_EXAMPLES,
	ProteinSearchExamples,
} from "../proteins/ProteinSearchExamples";
import HeroBackground from "./HeroBackground";
import ScrollReminder from "./ScrollReminder";

type Suggestion = {
	label: string;
	href: string;
};

interface HeroSectionProps {
	title: string;
	subtitle: string;
	searchPlaceholder?: string;
	suggestions?: Suggestion[];
	chatbotUrl?: string;
	warehouseUrl?: string;
}

export default function HeroSection({
	title,
	subtitle,
	searchPlaceholder = "Find your protein...",
	suggestions = PROTEIN_SEARCH_EXAMPLES,
	chatbotUrl,
	warehouseUrl,
}: HeroSectionProps) {
	return (
		<div className="relative w-full pt-[calc(var(--spacing-sds-xl)*5)]">
			<HeroBackground />

			<div className="relative z-10 mx-auto max-w-4xl text-center">
				<h1 className="prose-sds-title-m-700-wide sm:prose-sds-title-l-700-wide mb-sds-l">
					{title}
				</h1>

				<p className="prose-sds-body-l-400-wide text-sds-color-primitive-gray-600 mb-sds-xxl">
					{subtitle}
				</p>

				<div className="flex justify-center mb-sds-m px-sds-l sm:px-0">
					<ProteinSearchBox
						placeholder={searchPlaceholder}
						showSearchButton
						className="w-full max-w-xl"
						formClassName="backdrop-blur-sm bg-white/10 rounded-sds-m [&_.MuiTextField-root]:w-full [&_.MuiInputBase-root]:!py-3 [&_.MuiInputBase-input]:!text-xl [&_.MuiInputBase-input]:!py-0 [&_.MuiInputBase-input::placeholder]:!text-xl"
					/>
				</div>

				<ProteinSearchExamples
					examples={suggestions}
					className="prose-sds-body-s-400-wide text-sds-color-primitive-gray-500 mb-sds-m"
				/>

				{(warehouseUrl || chatbotUrl) && (
					<div className="flex flex-col sm:flex-row gap-sds-m justify-center items-center mb-sds-m">
						{warehouseUrl && (
							<NextLinkBase href={warehouseUrl}>
								<Button
									sdsType="secondary"
									sdsStyle="solid"
									startIcon={<Icon sdsIcon="Table" sdsSize="xs" />}
								>
									Browse the Datasets
								</Button>
							</NextLinkBase>
						)}
						{chatbotUrl && (
							<a href={chatbotUrl} target="_blank" rel="noopener noreferrer">
								<Button
									sdsType="secondary"
									sdsStyle="solid"
									startIcon={
										<img
											src="/landing/biohub-chatbot-icon.svg"
											alt="Biohub logo"
											width={16}
											height={20}
											className="dark:invert"
										/>
									}
								>
									Ask AI with the Biohub Chatbot
								</Button>
							</a>
						)}
					</div>
				)}

				<div className="prose-sds-body-s-400-wide text-sds-color-primitive-gray-500">
					<Link
						href="#explore-the-ecosystem"
						sdsStyle="default"
						style={{ fontSize: "inherit" }}
					>
						Explore the grassp ecosystem
					</Link>
				</div>
			</div>

			<ScrollReminder />
		</div>
	);
}
