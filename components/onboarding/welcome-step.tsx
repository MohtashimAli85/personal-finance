import {
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";

export default function WelcomeStep() {
	return (
		<>
			<DialogHeader>
				<DialogTitle className="text-2xl font-semibold">Welcome</DialogTitle>
				<DialogDescription className="text-base">
					This app helps you see where your money goes and plan what to do with
					it.
				</DialogDescription>
			</DialogHeader>
			<p className="text-base text-muted-foreground">
				Everything stays on this device. No sign-up, no internet needed.
			</p>
		</>
	);
}
