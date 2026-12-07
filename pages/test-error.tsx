import type { GetServerSideProps } from "next";

interface TestErrorProps {
	type?: string;
}

export const getServerSideProps: GetServerSideProps<TestErrorProps> = async (
	ctx,
) => {
	const type = typeof ctx.query.type === "string" ? ctx.query.type : undefined;
	if (type === "server") {
		throw new Error(
			"Simulated server error: MongoDB connection failed at mongodb://internal-host:27017/grassp",
		);
	}
	return { props: { type: type ?? null } as TestErrorProps };
};

export default function TestErrorPage() {
	throw new Error("Test client-side render error");
}
