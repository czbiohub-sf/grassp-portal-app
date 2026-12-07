import { CellBasic } from "@czi-sds/components";

interface MiniTableProps {
	metadata: Array<{
		_key: string;
		key?: string;
		value?: string;
	}>;
}

export default function MiniTable({ metadata }: MiniTableProps) {
	return (
		<table className="w-full border-collapse">
			<tbody>
				{metadata
					.filter((item) => item.value !== undefined)
					.map((item) => (
						<tr
							key={item._key}
							className="border-y border-light-sds-color-semantic-base-border-table"
						>
							<CellBasic
								primaryText={item.key ?? ""}
								shouldShowTooltipOnHover={false}
								shouldTextWrap
								horizontalAlign="left"
								verticalAlign="top"
								className="w-1/2 !py-sds-xs [&>div>div>div>div]:font-semibold"
							/>
							<CellBasic
								primaryText={String(item.value)}
								shouldShowTooltipOnHover={false}
								shouldTextWrap
								horizontalAlign="left"
								verticalAlign="top"
								className="w-1/2 !py-sds-xs tabular-nums"
							/>
						</tr>
					))}
			</tbody>
		</table>
	);
}
