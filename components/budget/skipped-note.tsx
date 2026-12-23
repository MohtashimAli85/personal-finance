export default function SkippedNote({ count }: { count?: number }) {
	if (!count) return null;

	return (
		<p className="text-sm text-muted-foreground">
			{count === 1
				? "1 message skipped. Couldn't find a payment in it."
				: `${count} messages skipped. Couldn't find a payment in them.`}
		</p>
	);
}
