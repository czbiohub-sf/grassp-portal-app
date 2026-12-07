import { Button, NavigationHeader } from "@czi-sds/components";
import { useRouter } from "next/router";
import { useState } from "react";
import { NextLink } from "./NextLink";
import { ProteinSearchBox } from "./proteins/ProteinSearchBox";

const PATH_TO_KEY: Record<string, string> = {
	"/": "home",
	"/proteins/search": "proteins",
	"/datasets": "datasets",
	"/special_maps/panhuman": "panhuman",
	"/ecosystem": "ecosystem",
	"/about": "about",
};

const EXTERNAL_NAV: Record<string, string> = {
	grasspviz: "https://grasspviz.apps.biohub.org/",
};

export default function Header() {
	const router = useRouter();
	const activeKey = PATH_TO_KEY[router.pathname] ?? "";
	const [drawerOpen, setDrawerOpen] = useState(false);
	// A protein page has no search of its own, so the header carries one there.
	const showProteinSearch = router.pathname === "/proteins/[id]";

	return (
		<NavigationHeader
			title=""
			logo={
				<img
					src="/landing/grassp-logo-no-margin.svg"
					alt="grassp logo"
					width={80}
				/>
			}
			logoLinkComponent={NextLink}
			logoUrl="/"
			showSearch={false}
			activePrimaryNavKey={activeKey}
			backgroundAppearance="dark"
			drawerOpen={drawerOpen}
			setDrawerOpen={setDrawerOpen}
			setActivePrimaryNavKey={(key) => {
				setDrawerOpen(false);
				const externalUrl = EXTERNAL_NAV[key];
				if (externalUrl) {
					window.open(externalUrl, "_blank", "noopener,noreferrer");
					return;
				}
				const path = Object.entries(PATH_TO_KEY).find(
					([, v]) => v === key,
				)?.[0];
				if (path) router.push(path);
			}}
			primaryNavItems={[
				{ key: "home", label: "Home", itemType: "text" },
				{ key: "proteins", label: "Proteins", itemType: "text" },
				{ key: "datasets", label: "Datasets", itemType: "text" },
				{ key: "panhuman", label: "Pan-Human Map", itemType: "text" },
				{ key: "ecosystem", label: "Ecosystem", itemType: "text" },
				{ key: "grasspviz", label: "grasspViz", itemType: "text" },
				{ key: "about", label: "About", itemType: "text" },
			]}
			buttons={[
				...(showProteinSearch
					? [
							// Wide windows only: any narrower and the extra width would push
							// the whole navigation into the menu. The protein page shows its
							// own search row below that width.
							<ProteinSearchBox
								key="protein-search"
								className="hidden min-[1440px]:block w-[384px]"
								placeholder="Gene, UniProt ID, or protein name"
								showSearchButton
								clearOnNavigate
								floatingSuggestions
							/>,
						]
					: []),
				<Button
					key="chatbot"
					sdsStyle="solid"
					sdsType="primary"
					href="https://chatbot.apps.czbiohub.org/?agent=grassp-agent&utm_source=grassp"
					target="_blank"
					rel="noopener noreferrer"
					startIcon={
						<img
							src="/landing/biohub-chatbot-icon.svg"
							alt="Biohub logo"
							width={16}
							className="invert"
						/>
					}
				>
					Biohub Chatbot
				</Button>,
			]}
		/>
	);
}
