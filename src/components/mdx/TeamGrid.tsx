const members = [
	{ name: "Max Frank", image: "Max_Frank.png" },
	{ name: "Duo Peng", image: "Duo_Peng.png" },
	{ name: "Kyle Awayan", image: "Kyle_Awayan.png" },
	{ name: "Manuel Leonetti", image: "Manuel_Leonetti.png" },
	{ name: "Marika Clark", image: "Marika_Clark.png" },
	{ name: "Shivanshi Vaid", image: "Shivanshi_Vaid.png" },
	{ name: "Madhura Bhave", image: "Madhura_Bhave.png" },
	{ name: "Brian DeFelice", image: "Brian_DeFelice.png" },
	{ name: "Carlos Gonzales", image: "Carlos_Gonzales.png" },
	{ name: "Frank McCarthy", image: "Frank_McCarthy.png" },
	{ name: "Sarah Lin", image: "Sarah_Lin.png" },
	{ name: "Johnson Truong", image: "Johnson_Turong.png" },
	{ name: "Josh Elias", image: "Josh_Elias.png" },
	{ name: "Leandro Lima", image: "Leandro_Lima.png" },
];

export default function TeamGrid() {
	return (
		<div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-sds-l mb-sds-m">
			{members.map((member) => (
				<div key={member.name} className="flex flex-col items-center gap-sds-s">
					<img
						src={`/about/square_crops/${member.image}`}
						alt={`Headshot of ${member.name}`}
						loading="lazy"
						className="w-full aspect-square rounded-full object-cover"
					/>
					<span className="prose-sds-body-s-400-wide text-center">
						{member.name}
					</span>
				</div>
			))}
		</div>
	);
}
