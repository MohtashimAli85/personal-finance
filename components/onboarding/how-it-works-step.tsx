import {
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { REGION_EXAMPLES, type Region } from "@/lib/region";

export default function HowItWorksStep({ region }: { region?: Region }) {
	const examples = REGION_EXAMPLES[region ?? "pk"];
	return (
		<>
			<DialogHeader>
				<DialogTitle className="text-2xl font-semibold">
					How it works
				</DialogTitle>
			</DialogHeader>
			<DialogDescription asChild className="text-base text-foreground">
				<ol className="flex list-decimal flex-col gap-4 pl-5">
					<li>
						<strong>Add your accounts.</strong> Your bank, the cash in your
						wallet, and apps like {examples.wallet}.
					</li>
					<li>
						<strong>Plan your money.</strong> Decide how much goes to food,
						rent, bills and savings.
					</li>
					<li>
						<strong>Write down what you spend.</strong> Tap + and type the
						amount and a category name, like &quot;{examples.quickAddByName}
						&quot;.
					</li>
					<li>
						<strong>Let AI pick the category (optional).</strong> Then &quot;
						{examples.quickAdd}&quot; goes to the right place on its own. Turn
						it on in Settings under AI providers: download an AI that runs on
						this device, or add a key for an online AI. An online AI sees what
						you type.
					</li>
				</ol>
			</DialogDescription>
		</>
	);
}
