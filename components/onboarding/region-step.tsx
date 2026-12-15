import {
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import RegionFields, { type RegionFieldsProps } from "./region-fields";

export default function RegionStep(props: RegionFieldsProps) {
	return (
		<>
			<DialogHeader>
				<DialogTitle className="text-2xl font-semibold">
					Where do you live?
				</DialogTitle>
				<DialogDescription className="text-base">
					We use this to show the right currency and examples.
				</DialogDescription>
			</DialogHeader>
			<RegionFields {...props} />
		</>
	);
}
