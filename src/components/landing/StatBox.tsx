export default function StatBox({
	value,
	label,
}: {
	value: string;
	label: string;
}) {
	return (
		<div className="rounded-sds-l p-sds-xl text-center border border-sds-color-primitive-gray-200">
			<div className="prose-sds-title-s-700-wide mb-sds-xs">{value}</div>
			<div className="prose-sds-body-m-400-wide text-sds-color-primitive-gray-600">
				{label}
			</div>
		</div>
	);
}
