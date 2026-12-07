import { Button, Icon } from "@czi-sds/components";
import { MdxA } from "../mdx-components";

interface LinkButtonProps {
	href: string;
	children: React.ReactNode;
}

export default function LinkButton({ href, children }: LinkButtonProps) {
	return (
		<Button
			component={MdxA}
			href={href}
			sdsType="secondary"
			endIcon={<Icon sdsIcon="ChevronRight" sdsSize="xs" />}
		>
			{children}
		</Button>
	);
}
